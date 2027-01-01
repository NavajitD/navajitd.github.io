// The AI proxy: it holds the providers' keys, so it answers only signed-in
// users of the two apps, only so much, and only so often.
//
// POST { prompt, system, model, isJson, base64Image, max_tokens }
//      Authorization: Bearer <Firebase ID token>
//   → { content } or { error }

export const APPS = ['expense-tracker-navajitd', 'healthee-7e468'];

// What the apps call a model → the kind of model it stands for. The names are
// of models since retired: which one answers is decided in providers.js, so an
// app somebody opened a year ago still works.
const KIND_OF = {
  'llama-3.3-70b-versatile': 'large',
  'gpt-oss-120b': 'large',
  'llama-3.1-8b-instant': 'small',
  'meta-llama/llama-4-scout-17b-16e-instruct': 'image',
};
export const MAX_PER_HOUR = 150;       // for one user; logging one food takes up to 4
const MAX_TEXT = 60_000;               // characters, prompt and instructions together
const MAX_IMAGE = 6_000_000;           // characters of base64; the apps send under 1.5 million
const MAX_TOKENS = 4096;

export class Refusal extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// Which project a token says it is for. Not trusted: verify() checks it.
function audienceOf(token) {
  try { return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).aud; } catch { return null; }
}

function checkedRequest({ prompt, system = '', model, isJson, base64Image, max_tokens }) {
  const isText = v => typeof v === 'string';
  if (!isText(prompt) || !prompt || !isText(system)) throw new Refusal(400, 'prompt is required');
  if (prompt.length + system.length > MAX_TEXT) throw new Refusal(413, 'That is too long');
  if (base64Image && (!isText(base64Image) || !/^data:image\/[\w.+-]+;base64,/.test(base64Image))) throw new Refusal(400, 'base64Image must be an image data URL');
  if (base64Image && base64Image.length > MAX_IMAGE) throw new Refusal(413, 'That image is too large');
  if (!Object.hasOwn(KIND_OF, model ?? '')) throw new Refusal(400, 'Unknown model');

  return {
    kind: base64Image ? 'image' : KIND_OF[model], isJson: !!isJson,
    messages: [
      ...(system ? [{ role: 'system', content: system }] : []),
      { role: 'user', content: base64Image ? [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: base64Image } }] : prompt },
    ],
    ...(max_tokens > 0 && { maxTokens: Math.min(Math.floor(max_tokens), MAX_TOKENS) }),
  };
}

// `complete` asks the AI (providers.js); `verify` checks a token of an app.
export function createHandler({ verify, complete, apps = APPS, now = Date.now }) {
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
      const request = checkedRequest(req.body || {});
      const content = await complete(request).catch(err => {
        // The apps try another model on these; anything else is a fault here.
        if ([404, 413, 429, 503].includes(err.status)) throw new Refusal(err.status, err.message);
        throw new Refusal(502, 'The AI did not answer');
      });
      res.json({ content });
    } catch (err) {
      if (!(err instanceof Refusal)) console.error('AI request failed:', err);
      res.status(err.status || 500).json({ error: err instanceof Refusal ? err.message : 'The AI request failed' });
    }
  };
}
