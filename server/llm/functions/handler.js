// The AI proxy: it holds the providers' keys, so it answers only signed-in
// users of the two apps, only for the models they use, and only so often.
//
// POST { prompt, system, provider, model, isJson, base64Image, max_tokens }
//      Authorization: Bearer <Firebase ID token>
//   → { content } or { error }

export const APPS = ['expense-tracker-navajitd', 'healthee-7e468'];

const PROVIDERS = {
  groq: {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    key: 'GROQ_API_KEY',
    models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'meta-llama/llama-4-scout-17b-16e-instruct'],
  },
  cerebras: {
    url: 'https://api.cerebras.ai/v1/chat/completions',
    key: 'CEREBRAS_API_KEY',
    models: ['gpt-oss-120b'],
  },
};
export const MAX_PER_HOUR = 150;       // for one user; logging one food takes up to 4
const MAX_TEXT = 60_000;               // characters, prompt and instructions together
const MAX_IMAGE = 6_000_000;           // characters of base64; the apps send under 1.5 million
const MAX_TOKENS = 4096;

class Refusal extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// Which project a token says it is for. Not trusted: verify() checks it.
function audienceOf(token) {
  try { return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).aud; } catch { return null; }
}

function checkedRequest({ prompt, system = '', provider, model, isJson, base64Image, max_tokens }) {
  const isText = v => typeof v === 'string';
  if (!isText(prompt) || !prompt || !isText(system)) throw new Refusal(400, 'prompt is required');
  if (prompt.length + system.length > MAX_TEXT) throw new Refusal(413, 'That is too long');
  if (base64Image && (!isText(base64Image) || !/^data:image\/[\w.+-]+;base64,/.test(base64Image))) throw new Refusal(400, 'base64Image must be an image data URL');
  if (base64Image && base64Image.length > MAX_IMAGE) throw new Refusal(413, 'That image is too large');
  const target = Object.hasOwn(PROVIDERS, provider ?? '') && PROVIDERS[provider];
  if (!target || !target.models.includes(model)) throw new Refusal(400, 'Unknown provider or model');

  return {
    target,
    body: {
      model,
      messages: [
        ...(system ? [{ role: 'system', content: system }] : []),
        { role: 'user', content: base64Image ? [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: base64Image } }] : prompt },
      ],
      temperature: 0.1,
      ...(max_tokens > 0 && { max_tokens: Math.min(Math.floor(max_tokens), MAX_TOKENS) }),
      ...(isJson && { response_format: { type: 'json_object' } }),
    },
  };
}

export function createHandler({ verify, apps = APPS, fetch = globalThis.fetch, env = process.env, now = Date.now }) {
  const recent = new Map(); // user → times of their requests in the last hour

  async function signedInUser(req) {
    const token = /^Bearer (\S+)$/.exec(req.get('authorization') || '')?.[1];
    const app = token && audienceOf(token);
    if (!apps.includes(app)) throw new Refusal(401, 'Sign in to use the AI');
    try {
      return `${app}/${(await verify(app, token)).uid}`;
    } catch (err) {
      console.warn('Token refused:', err.code || err.message);
      throw new Refusal(401, 'Sign in again to use the AI');
    }
  }

  function countRequest(user) {
    const hourAgo = now() - 3_600_000;
    for (const [other, times] of recent) if (times.at(-1) <= hourAgo) recent.delete(other);
    const times = (recent.get(user) || []).filter(t => t > hourAgo);
    if (times.length >= MAX_PER_HOUR) throw new Refusal(429, 'Too many AI requests this hour. Try again later.');
    recent.set(user, [...times, now()]);
  }

  return async (req, res) => {
    try {
      if (req.method !== 'POST') throw new Refusal(405, 'Method not allowed');
      countRequest(await signedInUser(req));
      const { target, body } = checkedRequest(req.body || {});
      const answer = await fetch(target.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env[target.key]}` },
        body: JSON.stringify(body),
      });
      const data = await answer.json().catch(() => ({}));
      if (!answer.ok) {
        console.error('Provider error:', answer.status, data.error?.message);
        // The apps try another model on these; anything else is a fault here.
        const passOn = [404, 413, 429, 503].includes(answer.status) || data.error?.code === 'json_validate_failed';
        throw new Refusal(passOn ? answer.status : 502, data.error?.message || 'The AI did not answer');
      }
      res.json({ content: data.choices[0].message.content });
    } catch (err) {
      if (!(err instanceof Refusal)) console.error('AI request failed:', err);
      res.status(err.status || 500).json({ error: err instanceof Refusal ? err.message : 'The AI request failed' });
    }
  };
}
