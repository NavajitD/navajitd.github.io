// The AI proxy (server/llm): who may use it, for what, and how often.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { APPS, createHandler, MAX_PER_HOUR } from '../../server/llm/functions/handler.js';
import { createProviders, KINDS } from '../../server/llm/functions/providers.js';

const tokenFor = (aud, uid = 'u1') => `h.${Buffer.from(JSON.stringify({ aud, uid })).toString('base64url')}.s`;
const GOOD = { prompt: 'hi', model: 'llama-3.1-8b-instant' };

// A proxy whose provider answers `answer`; ask() resolves to { status, body }.
function proxy({ answer = { choices: [{ message: { content: 'yes' } }] }, status = 200, verify, now } = {}) {
  const sent = [], verified = [];
  const handler = createHandler({
    verify: verify || (async (app, token) => { verified.push(app); return JSON.parse(Buffer.from(token.split('.')[1], 'base64url')); }),
    complete: createProviders({
      fetch: async (url, options) => { sent.push({ url, key: options.headers.Authorization, ...JSON.parse(options.body) }); return new Response(typeof answer === 'string' ? answer : JSON.stringify(answer), { status }); },
      env: { GROQ_API_KEYS: 'groq-key', CEREBRAS_API_KEYS: 'cerebras-key', OPENROUTER_API_KEYS: 'openrouter-key' },
    }),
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
    for (const wrong of [{ model: 'openai/gpt-6' }, { model: undefined }, { model: 'constructor' }, { model: '__proto__' }, { model: { a: 1 } }]) {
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
      assert.equal((await ask({ ...GOOD, model })).status, 200, model);
      assert.equal(sent[0].key, 'Bearer groq-key');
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
      url: 'https://api.groq.com/openai/v1/chat/completions', key: 'Bearer groq-key', model: 'openai/gpt-oss-20b', temperature: 0.1, max_tokens: 5120, reasoning_effort: 'low',
      messages: [{ role: 'system', content: 'be brief' }, { role: 'user', content: 'hi' }], response_format: { type: 'json_object' },
    });
    await ask({ ...GOOD, base64Image: 'data:image/jpeg;base64,AAAA' });
    assert.deepEqual(sent[1].messages, [{ role: 'user', content: [{ type: 'text', text: 'hi' }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAAA' } }] }]);
    assert.equal(sent[1].model, 'qwen/qwen3.8-27b');
    assert.ok(!('response_format' in sent[1]));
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

test('when nobody answers, the apps get a status they act on and no internals', quiet(async () => {
  for (const [status, expected] of [[429, 429], [404, 404], [503, 503]]) {
    assert.deepEqual(await proxy({ status, answer: { error: { message: 'no' } } }).ask(), { status: expected, body: { error: 'no' } });
  }
  for (const reply of [{ status: 401, answer: { error: { message: 'Bad key gsk_12' } } }, { status: 500 }, { status: 502, answer: '<html>' }, { answer: {} }]) {
    assert.deepEqual(await proxy(reply).ask(), { status: 502, body: { error: 'The AI did not answer' } });
  }
}));

describe('asking the providers', () => {
  const REQUEST = { kind: 'small', messages: [{ role: 'user', content: 'hi' }], isJson: true };
  // `replies(name, key, model)` gives a status, or throws. Resolves to who was asked.
  const providers = (replies, { now, blank, env = { GROQ_API_KEYS: 'g1, g2\ng3', OPENROUTER_API_KEYS: 'o1', CEREBRAS_API_KEYS: 'c1' } } = {}) => {
    let asked = [], bodies = [];
    const complete = createProviders({
      env, ...(now && { now }),
      fetch: async (url, { headers, body }) => {
        const key = headers.Authorization.slice(7), { model } = JSON.parse(body);
        asked.push(key); bodies.push(JSON.parse(body));
        const status = replies(key, model);
        return Response.json(status === 200 ? { choices: [{ message: { content: key === blank ? ' ' : key } }] } : { error: { message: `no from ${key}` } }, { status });
      },
    });
    return async request => {
      asked = []; bodies = [];
      const answer = await complete({ ...REQUEST, ...request }).catch(err => err);
      return { answer, asked, bodies };
    };
  };

  test('one key is kept while it works', async () => {
    const ask = providers(() => 200);
    for (let i = 0; i < 3; i++) assert.deepEqual((await ask()).asked, ['g1']);
  });

  test('a refused, busy or silent key gives way to the next, which is then kept', quiet(async () => {
    for (const refusal of [401, 402, 403, 429, 500, 'silence']) {
      const ask = providers(key => { if (key !== 'g1') return 200; if (refusal === 'silence') throw new TypeError('fetch failed'); return refusal; });
      assert.deepEqual((await ask()).asked, ['g1', 'g2'], String(refusal));
      assert.deepEqual((await ask()).asked, ['g2'], String(refusal));
    }
  }));

  test('a key rests once it has answered its share of a minute', async () => {
    let time = 0;
    const ask = providers(() => 200, { now: () => time });
    for (let i = 0; i < 25; i++) assert.deepEqual((await ask()).asked, ['g1']);
    assert.deepEqual((await ask()).asked, ['g2']);
    time = 60_001;
    for (let i = 0; i < 25; i++) assert.deepEqual((await ask()).asked, ['g2']);
  });

  test('with no key left, the next provider answers with its own model', quiet(async () => {
    const { answer, asked, bodies } = await providers(key => key.startsWith('g') ? 429 : 200)();
    assert.equal(answer, 'o1');
    assert.deepEqual(asked, ['g1', 'g2', 'g3', 'o1']);
    assert.equal(bodies.at(-1).model, 'openai/gpt-oss-20b');
    assert.deepEqual(bodies.at(-1).reasoning, { effort: 'low' });
  }));

  test('a model that only thought, and answered nothing, gives way to the next', quiet(async () => {
    assert.equal((await providers(() => 200, { blank: 'g1' })()).answer, 'g2');
  }));

  // In 2026 Groq and OpenRouter shut these down, and Cerebras began to charge.
  test('no retired model is asked for, whatever the apps call it', quiet(async () => {
    const RETIRED = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'meta-llama/llama-4-scout-17b-16e-instruct', 'meta-llama/llama-3.2-11b-vision-instruct'];
    for (const kind of KINDS) {
      const { bodies } = await providers(() => 503)({ kind });
      assert.ok(bodies.length >= 4, kind);
      for (const { model } of bodies) assert.ok(!RETIRED.includes(model), model);
    }
    const { ask, sent } = proxy();
    for (const model of RETIRED.slice(0, 3)) assert.equal((await ask({ ...GOOD, model })).status, 200, model);
    assert.deepEqual(sent.map(request => request.model), ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b']);
  }));

  test('a request no key can help goes to the next provider at once', quiet(async () => {
    assert.deepEqual((await providers(key => key.startsWith('g') ? 400 : 200)()).asked, ['g1', 'o1']);
  }));

  test('a photo goes only to models that see', quiet(async () => {
    const { answer, bodies } = await providers(() => 404)({ kind: 'image' });
    assert.equal(answer.status, 404);
    assert.deepEqual(bodies.map(b => b.model), ['qwen/qwen3.8-27b', 'qwen/qwen3.8-27b']);
  }));

  test('a provider without keys is passed over, and the first failure is the one told', quiet(async () => {
    const { answer, asked } = await providers(key => key === 'c1' ? 402 : 429)();
    assert.deepEqual(asked, ['g1', 'g2', 'g3', 'o1', 'c1']);
    assert.equal(answer.status, 429);
    assert.deepEqual((await providers(() => 503, { env: { CEREBRAS_API_KEYS: 'c1' } })()).asked, ['c1']);
    assert.match((await providers(() => 200, { env: {} })()).answer.message, /No key/);
  }));
});

describe('an answer in pieces', () => {
  const REQUEST = { kind: 'large', messages: [{ role: 'user', content: 'hi' }] };
  const piece = content => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`;
  // `replies(name)` gives what each provider streams, in chunks of bytes or text, or a status.
  const streaming = (replies, options) => {
    const asked = [], heard = [];
    const complete = createProviders({
      env: { GROQ_API_KEYS: 'g1', OPENROUTER_API_KEYS: 'o1' },
      fetch: async (url, { body }) => {
        const name = /groq/.test(url) ? 'groq' : 'openrouter', reply = replies(name);
        asked.push({ name, ...JSON.parse(body) });
        if (typeof reply === 'number') return Response.json({ error: { message: 'no' } }, { status: reply });
        return new Response(new ReadableStream({
          start(stream) { for (const chunk of reply) chunk instanceof Error ? stream.error(chunk) : stream.enqueue(typeof chunk === 'string' ? new TextEncoder().encode(chunk) : chunk); stream.close?.(); },
        }));
      },
      ...options,
    });
    return { asked, heard, ask: () => complete({ ...REQUEST, onText: text => heard.push(text) }) };
  };

  test('is passed on as it comes, without thoughts and comments, however the lines are cut', async () => {
    const hindi = new TextEncoder().encode(piece('नमस्ते'));
    const { ask, asked, heard } = streaming(() => [': waiting\n\n', 'data: {"choices":[{"delta":{"reasoning":"hm"}}]}\n\n', piece('a').slice(0, 20), `${piece('a').slice(20)}${piece(' b')}`, hindi.slice(0, 41), hindi.slice(41), 'data: {"choices":[]}\n\ndata: [DONE]\n\n']);
    assert.equal(await ask(), 'a bनमस्ते');
    assert.deepEqual(heard, ['a', ' b', 'नमस्ते']);
    assert.equal(asked[0].stream, true);
  });

  test('comes from the next provider if the first says nothing, but never from two', quiet(async () => {
    for (const silence of [503, [], [new Error('reset')], ['data: {"error":{"message":"busy"}}\n\n']]) {
      const { ask, asked, heard } = streaming(name => name === 'groq' ? silence : [piece('yes')]);
      assert.equal(await ask(), 'yes', JSON.stringify(silence));
      assert.deepEqual(asked.map(a => a.name), ['groq', 'openrouter']);
      assert.deepEqual(heard, ['yes']);
    }
    const broken = streaming(name => name === 'groq' ? [piece('half'), 'data: {"error":{"message":"gone"}}\n\n'] : [piece('yes')]);
    await assert.rejects(broken.ask(), /gone/);
    assert.deepEqual([broken.asked.length, broken.heard], [1, ['half']]);
  }));

  test('a caller may have an order of its own, and add to the requests of one provider', async () => {
    const { ask, asked } = streaming(() => [piece('yes')], { order: ['openrouter', 'groq'], extra: { openrouter: { provider: { data_collection: 'deny' } } } });
    await ask();
    assert.deepEqual(asked.map(a => [a.name, a.provider]), [['openrouter', { data_collection: 'deny' }]]);
  });
});
