// Asks an AI provider, and does not give up at the first failure.
//
// Each provider has a pool of keys, in a secret, separated by commas or lines.
// One key is used until its share of a minute is spent or the provider refuses
// it, then the next. When no key works, the next provider is asked.
//
// Providers retire models, some within a year. ../check.mjs asks each one named
// here, and server/deploy.sh runs it first.

// In the order they are asked, unless a caller has an `order` of its own. `extra` is
// what it adds to its requests, by provider. `models` has one for each kind of request.
const PROVIDERS = {
  groq: {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    keys: 'GROQ_API_KEYS', perMinute: 25,
    models: { large: 'openai/gpt-oss-120b', small: 'openai/gpt-oss-20b', image: 'qwen/qwen3.8-27b' },
    thinking: (effort, kind) => kind !== 'image' && { reasoning_effort: effort }, // for images, not at all is the default
  },
  openrouter: {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    keys: 'OPENROUTER_API_KEYS', perMinute: 40,
    models: { large: 'openai/gpt-oss-120b', small: 'openai/gpt-oss-20b', image: 'qwen/qwen3.8-27b' },
    thinking: effort => ({ reasoning: { effort } }),
    headers: { 'HTTP-Referer': 'https://navajitd.github.io' },
  },
  cerebras: {
    url: 'https://api.cerebras.ai/v1/chat/completions',
    keys: 'CEREBRAS_API_KEYS', perMinute: 25,
    models: { large: 'gpt-oss-120b', small: 'gpt-oss-120b' },
    thinking: effort => ({ reasoning_effort: effort }),
  },
};
export const KINDS = ['large', 'small', 'image'];
export const SECRETS = Object.values(PROVIDERS).map(p => p.keys);

const MINUTE = 60_000;
const PATIENCE = 40_000; // ms for one answer; the function itself has 120 s
const DEFAULT_TOKENS = 4096;
const THINKING_TOKENS = 1024; // what a model thinks counts as part of its answer

// Another key may do better: no such key, nothing left to pay with, no right to
// it, too many requests, or a fault or silence at the provider (no status).
const isWorthAnotherKey = ({ status }) => !status || [401, 402, 403, 429].includes(status) || status >= 500;

// An answer sent in pieces: lines of `data: {…}`. Once a piece has been passed on
// nobody else may start the answer again, so an error after that says hasBegun.
async function readPieces(body, onText) {
  let content = '', rest = '';
  try {
    for await (const text of body.pipeThrough(new TextDecoderStream())) {
      const lines = (rest + text).split('\n');
      rest = lines.pop();
      for (const line of lines) {
        const data = /^data: *(\{.*)/.exec(line)?.[1]; // not [DONE], not a comment
        if (!data) continue;
        const { error, choices } = JSON.parse(data);
        if (error) throw Object.assign(new Error(error.message || 'The answer broke off'), { status: 502 });
        const piece = choices?.[0]?.delta?.content;
        if (!piece) continue; // a thought, or the end
        content += piece;
        onText(piece);
      }
    }
  } catch (err) { throw Object.assign(err, { hasBegun: !!content }); }
  if (content.trim()) return content;
  throw Object.assign(new Error('No answer in the reply'), { status: 502, hasBegun: !!content });
}

export function createProviders({ fetch = globalThis.fetch, env = process.env, now = Date.now, order = Object.keys(PROVIDERS), extra = {} } = {}) {
  const turns = {}; // provider → the key in use, and what it has answered this minute
  const keysOf = name => (env[PROVIDERS[name].keys] || '').split(/[\n,]+/).map(key => key.trim()).filter(Boolean);

  async function askOnce({ url, headers }, key, body, onText) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers, Authorization: `Bearer ${key}` },
      body: JSON.stringify(onText ? { ...body, stream: true } : body),
      signal: AbortSignal.timeout(PATIENCE),
    });
    if (onText && res.ok) return readPieces(res.body, onText);
    const data = await res.json().catch(() => ({}));
    const content = data.choices?.[0]?.message?.content;
    if (res.ok && typeof content === 'string' && content.trim()) return content;
    throw Object.assign(new Error(data.error?.message || 'No answer in the reply'), { status: res.ok ? 502 : res.status });
  }

  async function askProvider(name, body, onText) {
    const provider = PROVIDERS[name], keys = keysOf(name);
    const turn = turns[name] ??= { index: 0, count: 0, since: now() };
    const next = () => Object.assign(turn, { index: (turn.index + 1) % keys.length, count: 0, since: now() });
    if (now() - turn.since > MINUTE) Object.assign(turn, { count: 0, since: now() });
    if (turn.count >= provider.perMinute) next();

    for (let left = keys.length; ; left--) {
      try {
        const content = await askOnce(provider, keys[turn.index], body, onText);
        turn.count++;
        return content;
      } catch (err) {
        console.warn(`${name} ${body.model}:`, err.status || err.name, err.message);
        if (err.hasBegun || !isWorthAnotherKey(err)) throw err;
        next();
        if (left <= 1) throw err;
      }
    }
  }

  // Resolves to the answer's text, or rejects with the first provider's error.
  // With `onText`, each piece of the answer is also passed on as it is written.
  return async function complete({ kind, messages, isJson, maxTokens = DEFAULT_TOKENS, effort = 'low', onText }) {
    let failure;
    for (const name of order) {
      const { models, thinking } = PROVIDERS[name];
      if (!models[kind] || !keysOf(name).length) continue;
      try {
        return await askProvider(name, {
          model: models[kind], messages, temperature: 0.1,
          max_tokens: maxTokens + THINKING_TOKENS,
          ...thinking(effort, kind),
          ...extra[name],
          ...(isJson && { response_format: { type: 'json_object' } }),
        }, onText);
      } catch (err) {
        if (err.hasBegun) throw err;
        failure ??= err;
      }
    }
    throw failure || new Error('No key, or no model, for this');
  };
}
