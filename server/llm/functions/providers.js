// Asks an AI provider, and does not give up at the first failure.
//
// Each provider has a pool of keys, in a secret, separated by commas or lines.
// One key is used until its share of a minute is spent or the provider refuses
// it, then the next. When no key works, the next provider is asked, with its
// closest model.

// In the order they are tried after the one that was asked for.
const PROVIDERS = {
  groq: {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    keys: 'GROQ_API_KEYS', perMinute: 25, jsonMode: true,
    text: 'llama-3.3-70b-versatile', image: 'meta-llama/llama-4-scout-17b-16e-instruct',
  },
  openrouter: {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    keys: 'OPENROUTER_API_KEYS', perMinute: 40,
    text: 'meta-llama/llama-3.3-70b-instruct', image: 'meta-llama/llama-3.2-11b-vision-instruct',
    headers: { 'HTTP-Referer': 'https://navajitd.github.io' },
  },
  cerebras: {
    url: 'https://api.cerebras.ai/v1/chat/completions',
    keys: 'CEREBRAS_API_KEYS', perMinute: 25,
    text: 'gpt-oss-120b',
  },
};
export const SECRETS = Object.values(PROVIDERS).map(p => p.keys);

const MINUTE = 60_000;
const PATIENCE = 40_000; // ms for one answer; the function itself has 120 s

// Another key may do better: no such key, no right to it, too many requests,
// or a fault or silence at the provider (no status).
const isWorthAnotherKey = ({ status }) => !status || [401, 403, 429].includes(status) || status >= 500;

export function createProviders({ fetch = globalThis.fetch, env = process.env, now = Date.now } = {}) {
  const turns = {}; // provider → the key in use, and what it has answered this minute
  const keysOf = name => (env[PROVIDERS[name].keys] || '').split(/[\n,]+/).map(key => key.trim()).filter(Boolean);

  async function askOnce({ url, headers }, key, body) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers, Authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(PATIENCE),
    });
    const data = await res.json().catch(() => ({}));
    const content = data.choices?.[0]?.message?.content;
    if (res.ok && typeof content === 'string') return content;
    throw Object.assign(new Error(data.error?.message || 'No answer in the reply'), { status: res.ok ? 502 : res.status });
  }

  async function askProvider(name, body) {
    const provider = PROVIDERS[name], keys = keysOf(name);
    const turn = turns[name] ??= { index: 0, count: 0, since: now() };
    const next = () => Object.assign(turn, { index: (turn.index + 1) % keys.length, count: 0, since: now() });
    if (now() - turn.since > MINUTE) Object.assign(turn, { count: 0, since: now() });
    if (turn.count >= provider.perMinute) next();

    for (let left = keys.length; ; left--) {
      try {
        const content = await askOnce(provider, keys[turn.index], body);
        turn.count++;
        return content;
      } catch (err) {
        console.warn(`${name} ${body.model}:`, err.status || err.name, err.message);
        if (!isWorthAnotherKey(err)) throw err;
        next();
        if (left <= 1) throw err;
      }
    }
  }

  // Resolves to the answer's text, or rejects with the last provider's error.
  return async function complete({ provider, model, messages, isJson, hasImage, maxTokens }) {
    const others = Object.keys(PROVIDERS).filter(name => name !== provider);
    const attempts = [[provider, model], ...others.map(name => [name, PROVIDERS[name][hasImage ? 'image' : 'text']])];
    let failure = new Error('No provider has a key');
    for (const [name, model] of attempts) {
      if (!model || !keysOf(name).length) continue;
      try {
        return await askProvider(name, {
          model, messages, temperature: 0.1,
          ...(maxTokens && { max_tokens: maxTokens }),
          ...(isJson && PROVIDERS[name].jsonMode && { response_format: { type: 'json_object' } }),
        });
      } catch (err) { failure = err; }
    }
    throw failure;
  };
}
