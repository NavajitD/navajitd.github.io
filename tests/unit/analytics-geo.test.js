// analytics.js asks free geo services where a visit comes from. It asks one at
// a time: the next only when the last failed or is slow.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const code = readFileSync(new URL('../../analytics.js', import.meta.url), 'utf8');
const GEO = {
  'ipwho.is': { success: true, ip: '192.0.2.1', country: 'India', country_code: 'IN', city: 'Bengaluru', region: 'Karnataka' },
  'get.geojs.io': { ip: '192.0.2.1', country: 'India', country_code: 'IN', city: 'Bengaluru', region: 'Karnataka' },
  'ipapi.co': { ip: '192.0.2.1', country_name: 'India', country_code: 'IN', city: 'Bengaluru', region: 'Karnataka' },
  'api.ipify.org': { ip: '192.0.2.1' },
};

/** Load the page's analytics. `answers[host]`: 'fail', 'hang', or a body to answer with. */
async function visit(answers = {}) {
  const asked = [], events = [];
  const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
  const started = Date.now();
  let sent;
  const done = new Promise((r) => { sent = r; });
  const window = { addEventListener() {}, requestIdleCallback: (f) => f() };
  vm.runInNewContext(code, {
    window, URL, URLSearchParams, setTimeout, clearTimeout, Date, console,
    requestIdleCallback: window.requestIdleCallback,
    navigator: { userAgent: 'test' }, localStorage: store(), sessionStorage: store(),
    location: { search: '', pathname: '/' },
    document: { readyState: 'complete', referrer: '', addEventListener() {}, getElementById: () => null },
    fetch: async (url, opts) => {
      const { hostname } = new URL(url);
      if (hostname === 'firestore.googleapis.com') {
        events.push({ ms: Date.now() - started, fields: JSON.parse(opts.body).fields });
        sent();
        return { ok: true };
      }
      asked.push(hostname);
      const a = answers[hostname] ?? GEO[hostname];
      if (a === 'hang') return new Promise(() => {});
      if (a === 'fail') return { ok: false, status: 429 };
      return { ok: true, json: async () => a };
    },
  });
  await done;
  return { asked, event: events[0] };
}

test('one service is asked when it answers', async () => {
  const { asked, event } = await visit();
  assert.deepEqual(asked, ['ipwho.is']);
  assert.equal(event.fields.country.stringValue, 'India');
  assert.equal(event.fields.ip.stringValue, '192.0.2.1');
});

test('the next is asked when one is rate limited or has no country', async () => {
  const { asked, event } = await visit({ 'ipwho.is': { success: false }, 'get.geojs.io': 'fail' });
  assert.deepEqual(asked, ['ipwho.is', 'get.geojs.io', 'ipapi.co']);
  assert.equal(event.fields.country.stringValue, 'India');
});

test('a service that hangs does not hold the visit up', async () => {
  const { asked, event } = await visit({ 'ipwho.is': 'hang' });
  assert.deepEqual(asked, ['ipwho.is', 'get.geojs.io']);
  assert.equal(event.fields.country.stringValue, 'India');
  assert.ok(event.ms < 2000, `${event.ms} ms`);
});

test('with every country lookup failing, the address alone is kept', async () => {
  const { asked, event } = await visit({ 'ipwho.is': 'fail', 'get.geojs.io': 'fail', 'ipapi.co': 'fail' });
  assert.equal(asked.length, 4);
  assert.equal(event.fields.country, undefined);
  assert.equal(event.fields.ip.stringValue, '192.0.2.1');
});

test('with every service hanging, the visit is still logged within the cap', async () => {
  const hang = Object.fromEntries(Object.keys(GEO).map((h) => [h, 'hang']));
  const { event } = await visit(hang);
  assert.equal(event.fields.type.stringValue, 'page_view');
  assert.ok(event.ms < 3000, `${event.ms} ms`);
});
