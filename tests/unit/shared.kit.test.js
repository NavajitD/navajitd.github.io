// shared/kit.js on its own: the parts both apps rely on.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SOURCE = readFileSync(new URL('../../Projects/shared/kit.js', import.meta.url), 'utf8');

function kit(globals = {}) {
  const elements = {};
  const el = id => elements[id] ??= {
    id, textContent: '', value: '', style: {}, listeners: {},
    classes: new Set(),
    set className(v) { this.classes = new Set(v.split(' ')); },
    get classList() { return { add: c => this.classes.add(c), remove: c => this.classes.delete(c) }; },
    addEventListener(type, fn) { this.listeners[type] = fn; },
  };
  const ctx = vm.createContext({
    document: { getElementById: el, querySelector: () => null },
    localStorage: { getItem: () => null, setItem() {} },
    navigator: {}, console, setTimeout, clearTimeout, requestAnimationFrame: fn => fn(), ...globals,
  });
  ctx.window = ctx;
  vm.runInContext(SOURCE, ctx);
  return { ctx, el };
}

test('esc is safe in text and in quoted attributes', () => {
  assert.equal(kit().ctx.esc(`<a href="x" title='y'>&`), '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;');
  assert.equal(kit().ctx.esc(null), '');
  assert.equal(kit().ctx.esc(0), '0');
});

test('localYmd is the local day, also just after midnight', () => {
  assert.equal(kit().ctx.localYmd(new Date(2026, 0, 5, 0, 30)), '2026-01-05');
});

test('a second toast gets its full time', () => {
  const timers = new Map();
  let id = 0;
  const { ctx, el } = kit({ setTimeout: fn => { timers.set(++id, fn); return id; }, clearTimeout: t => timers.delete(t) });
  ctx.toast('first');
  ctx.toast('second');
  assert.equal(timers.size, 1, 'the first toast’s timer must not hide the second');
  assert.equal(el('toast').textContent, 'second');
  assert.ok(el('toast').classes.has('show'));
});

describe('requestLLM', () => {
  const signedOut = { auth: () => ({ currentUser: null }) };
  const answer = res => kit({ fetch: async () => res, firebase: signedOut }).ctx;
  const ok = content => ({ ok: true, json: async () => ({ content }) });

  test('finds the JSON inside a fenced or chatty reply', async () => {
    const got = await answer(ok('Sure!\n```json\n{"a":1}\n```')).requestLLM({ prompt: 'x' });
    assert.equal(got.a, 1);
  });

  test('reports a reply that is not JSON', async () => {
    await assert.rejects(answer(ok('no idea')).requestLLM({ prompt: 'x' }), err => err.badJson === true);
  });

  test('says who is asking, and sends nothing in place of a token when signed out', async () => {
    const headers = [];
    const fetch = async (_, options) => { headers.push(options.headers.Authorization); return ok('{}'); };
    const as = currentUser => kit({ fetch, firebase: { auth: () => ({ currentUser }) } }).ctx;
    await as({ getIdToken: async () => 'my-token' }).requestLLM({ prompt: 'x' });
    await as(null).requestLLM({ prompt: 'x' });
    assert.deepEqual(headers, ['Bearer my-token', undefined]);
  });

  test('reports the proxy’s status and message, also when the body isn’t JSON', async () => {
    const fail = body => answer({ ok: false, status: 429, text: async () => body }).requestLLM({ prompt: 'x' });
    await assert.rejects(fail('{"error":"slow down"}'), { status: 429, message: 'slow down' });
    await assert.rejects(fail('<html>'), { status: 429, message: '<html>' });
    await assert.rejects(fail(''), { status: 429, message: 'HTTP 429' });
  });
});

describe('startDictation', () => {
  // A SpeechRecognition whose sessions the test drives by hand.
  function speech(globals = {}, options = {}) {
    const sessions = [];
    class SpeechRecognition {
      constructor() { sessions.push(this); }
      start() { this.onstart(); }
      stop() { this.stopped = true; }
      hear(...texts) { this.onresult({ results: texts.map(t => Object.assign([{ transcript: t }], { isFinal: true })) }); }
    }
    const heard = [], ends = [];
    const { ctx } = kit({ SpeechRecognition, ...globals });
    const dictation = ctx.startDictation({ lang: 'en-IN', onStart() {}, onText: t => heard.push(t), onEnd: (...a) => ends.push(a), ...options });
    return { sessions, heard, ends, dictation };
  }

  test('keeps the words when the browser ends a session early', () => {
    const { sessions, heard, ends, dictation } = speech();
    sessions[0].hear('two hundred');
    sessions[0].onend();
    assert.equal(sessions.length, 2, 'listens again');
    sessions[1].hear('groceries');
    assert.equal(heard.at(-1), 'two hundred groceries');
    dictation.stop();
    sessions[1].onend();
    assert.deepEqual(ends, [['two hundred groceries', null]]);
  });

  test('once: ends at the first pause', () => {
    const { sessions, ends } = speech({}, { once: true });
    assert.equal(sessions[0].continuous, false);
    sessions[0].hear('how much protein is left');
    sessions[0].onend();
    assert.deepEqual(ends, [['how much protein is left', null]]);
    assert.equal(sessions.length, 1);
  });

  test('ends once, even if the browser never says it did', () => {
    let giveUp;
    const { sessions, ends, dictation } = speech({ setTimeout: fn => { giveUp = fn; return 1; } });
    sessions[0].hear('chai');
    dictation.stop();
    giveUp();
    sessions[0].onend();
    assert.deepEqual(ends, [['chai', null]]);
  });

  test('a refused microphone ends it with the reason', () => {
    const { sessions, ends } = speech();
    sessions[0].onerror({ error: 'not-allowed' });
    sessions[0].onend();
    assert.deepEqual(ends, [['', 'not-allowed']]);
    assert.equal(sessions.length, 1, 'does not try again');
  });
});

test('deleting an account with more than 500 records takes several batches, the user last', async () => {
  const batches = [], steps = [];
  const db = {
    collection: name => ({ doc: id => ({ path: `${name}/${id}`, collection: sub => ({ get: async () => ({ docs: Array.from({ length: 1100 }, (_, i) => ({ ref: { path: `${sub}/${i}` } })) }) }) }) }),
    batch: () => { const b = []; batches.push(b); return { delete: ref => b.push(ref.path), commit: async () => { steps.push('batch'); } }; },
    runTransaction: run => run({ get: async () => ({ exists: true, data: () => ({ userCount: 3 }) }), delete: ref => steps.push(`delete ${ref.path}`), set: (ref, data) => steps.push(`${ref.path} ${data.userCount}`) }),
  };
  await kit({ firebase: { firestore: () => db } }).ctx.deleteUserData('u1', ['expenses']);
  assert.deepEqual(batches.map(b => b.length), [500, 500, 100]);
  assert.deepEqual(steps, ['batch', 'batch', 'batch', 'delete users/u1', 'metadata/stats 2']);
});
