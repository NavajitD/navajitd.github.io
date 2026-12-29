// The AI proxy (server/llm): who may use it, for what, and how often.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { APPS, createHandler, MAX_PER_HOUR } from '../../server/llm/functions/handler.js';

const tokenFor = (aud, uid = 'u1') => `h.${Buffer.from(JSON.stringify({ aud, uid })).toString('base64url')}.s`;
const GOOD = { prompt: 'hi', provider: 'groq', model: 'llama-3.1-8b-instant' };

// A proxy whose provider answers `answer`; ask() resolves to { status, body }.
function proxy({ answer = { choices: [{ message: { content: 'yes' } }] }, status = 200, verify, now } = {}) {
  const sent = [], verified = [];
  const handler = createHandler({
    verify: verify || (async (app, token) => { verified.push(app); return JSON.parse(Buffer.from(token.split('.')[1], 'base64url')); }),
    fetch: async (url, options) => { sent.push({ url, key: options.headers.Authorization, ...JSON.parse(options.body) }); return new Response(typeof answer === 'string' ? answer : JSON.stringify(answer), { status }); },
    env: { GROQ_API_KEY: 'groq-key', CEREBRAS_API_KEY: 'cerebras-key' },
    ...(now && { now }),
  });
  const ask = async (body = GOOD, { authorization = `Bearer ${tokenFor(APPS[0])}`, method = 'POST' } = {}) => {
    const got = { status: 200 };
    await handler({ method, body, get: name => ({ authorization })[name] }, {
      status(code) { got.status = code; return this; },
      json(reply) { got.body = reply; return this; },
    });
    return got;
  };
  return { ask, sent, verified };
}

const quiet = fn => async () => {
  const { warn, error } = console;
  console.warn = console.error = () => {};
  try { await fn(); } finally { Object.assign(console, { warn, error }); }
};

describe('who may ask', () => {
  test('a signed-in user of either app', async () => {
    for (const app of APPS) {
      const { ask, verified } = proxy();
      assert.deepEqual(await ask(GOOD, { authorization: `Bearer ${tokenFor(app)}` }), { status: 200, body: { content: 'yes' } });
      assert.deepEqual(verified, [app]);
    }
  });

  test('nobody else, and nothing reaches the provider', quiet(async () => {
    const { ask, sent } = proxy();
    for (const authorization of ['', 'Bearer', 'Bearer nonsense', 'Basic abc', `Bearer ${tokenFor('someone-elses-project')}`, `Bearer ${tokenFor(undefined)}`]) {
      assert.equal((await ask(GOOD, { authorization })).status, 401, authorization);
    }
    assert.equal(sent.length, 0);
  }));

  test('a forged or expired token is refused', quiet(async () => {
    const { ask, sent } = proxy({ verify: async () => { throw Object.assign(new Error('bad'), { code: 'auth/argument-error' }); } });
    assert.equal((await ask()).status, 401);
    assert.equal(sent.length, 0);
  }));

  test('only with POST', async () => { assert.equal((await proxy().ask(GOOD, { method: 'GET' })).status, 405); });
});

describe('what may be asked', () => {
  test('only the models the apps use', async () => {
    const { ask, sent } = proxy();
    for (const wrong of [{ provider: 'openrouter' }, { provider: undefined }, { provider: 'constructor' }, { provider: '__proto__' }, { model: 'gpt-oss-120b' }, { model: undefined }]) {
      assert.equal((await ask({ ...GOOD, ...wrong })).status, 400, JSON.stringify(wrong));
    }
    assert.equal(sent.length, 0);
  });

  test('every model named in the apps is allowed', async () => {
    const { readFileSync } = await import('node:fs');
    const code = ['shared/kit.js', 'MyExpenses/expenses.js', 'HealThee/health.js'].map(f => readFileSync(new URL(`../../Projects/${f}`, import.meta.url), 'utf8')).join('\n');
    const models = new Set([...code.matchAll(/'((?:meta-llama\/)?llama-[\w./-]+|gpt-oss-[\w-]+)'/g)].map(m => m[1]));
    assert.equal(models.size, 4);
    for (const model of models) {
      const { ask, sent } = proxy();
      const provider = model.startsWith('gpt') ? 'cerebras' : 'groq';
      assert.equal((await ask({ ...GOOD, provider, model })).status, 200, model);
      assert.equal(sent[0].key, `Bearer ${provider}-key`);
    }
  });

  test('a prompt that is missing, too long, or with something else than an image', async () => {
    const { ask, sent } = proxy();
    assert.equal((await ask({ ...GOOD, prompt: '' })).status, 400);
    assert.equal((await ask({ ...GOOD, prompt: { a: 1 } })).status, 400);
    assert.equal((await ask(null)).status, 400);
    assert.equal((await ask({ ...GOOD, prompt: 'x'.repeat(40_000), system: 'x'.repeat(40_000) })).status, 413);
    assert.equal((await ask({ ...GOOD, base64Image: 'https://example.com/a.png' })).status, 400);
    assert.equal((await ask({ ...GOOD, base64Image: 'data:image/png;base64,' + 'A'.repeat(7_000_000) })).status, 413);
    assert.equal(sent.length, 0);
  });

  test('the request the provider gets', async () => {
    const { ask, sent } = proxy();
    await ask({ ...GOOD, system: 'be brief', isJson: true, max_tokens: 1e6 });
    assert.deepEqual(sent[0], {
      url: 'https://api.groq.com/openai/v1/chat/completions', key: 'Bearer groq-key', model: GOOD.model, temperature: 0.1, max_tokens: 4096,
      messages: [{ role: 'system', content: 'be brief' }, { role: 'user', content: 'hi' }], response_format: { type: 'json_object' },
    });
    await ask({ ...GOOD, base64Image: 'data:image/jpeg;base64,AAAA' });
    assert.deepEqual(sent[1].messages, [{ role: 'user', content: [{ type: 'text', text: 'hi' }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAAA' } }] }]);
    assert.ok(!('max_tokens' in sent[1]) && !('response_format' in sent[1]));
  });
});

test('each user has a limit per hour of their own', async () => {
  let time = 0;
  const { ask, sent } = proxy({ now: () => time });
  for (let i = 0; i < MAX_PER_HOUR; i++) assert.equal((await ask()).status, 200);
  assert.equal((await ask()).status, 429);
  assert.equal(sent.length, MAX_PER_HOUR);
  assert.equal((await ask(GOOD, { authorization: `Bearer ${tokenFor(APPS[0], 'u2')}` })).status, 200);
  assert.equal((await ask(GOOD, { authorization: `Bearer ${tokenFor(APPS[1])}` })).status, 200);
  time = 3_600_001;
  assert.equal((await ask()).status, 200);
});

test('a provider\'s failure keeps the status the apps act on', quiet(async () => {
  for (const [status, expected] of [[429, 429], [404, 404], [503, 503], [401, 502], [500, 502]]) {
    assert.deepEqual(await proxy({ status, answer: { error: { message: 'no' } } }).ask(), { status: expected, body: { error: 'no' } });
  }
  assert.equal((await proxy({ status: 400, answer: { error: { message: 'bad json', code: 'json_validate_failed' } } }).ask()).status, 400);
  assert.equal((await proxy({ status: 502, answer: '<html>' }).ask()).status, 502);
  const strange = await proxy({ answer: {} }).ask();
  assert.deepEqual(strange, { status: 500, body: { error: 'The AI request failed' } }, 'no internals in the answer');
}));
