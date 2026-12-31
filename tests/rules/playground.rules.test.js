// The Playground's counts: its own code (shared/crowd.js) against the site's
// rules (firestore.rules) in the emulator.
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, increment, setDoc, updateDoc } from 'firebase/firestore';

const PROJECT = 'playground-tests'; // its own, because the test files run side by side
const rules = readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8');
let env, visitor, crowd;

before(async () => {
  env = await initializeTestEnvironment({ projectId: PROJECT, firestore: { host: '127.0.0.1', port: 8085, rules } });
  visitor = env.unauthenticatedContext().firestore();
  // The page as it is on the live site, with the emulator in place of Google's address
  globalThis.location = { hostname: 'navajitd.github.io', search: '' };
  const real = globalThis.fetch;
  const here = (text) => text.replace('https://firestore.googleapis.com', 'http://127.0.0.1:8085').replaceAll('recipes-7dc22', PROJECT);
  globalThis.fetch = (url, options) => (String(url).startsWith('https://firestore.googleapis.com')
    ? real(here(url), { ...options, body: options.body && here(options.body) }) : real(url, options));
  crowd = await import('../../Projects/Playground/shared/crowd.js');
});
beforeEach(() => env.clearFirestore());
after(() => env.cleanup());

test('every answer adds one, and everyone sees the counts', async () => {
  assert.equal(await crowd.results('betaal-lion'), null);
  assert.deepEqual(await crowd.vote('betaal-lion', 1), [0, 1, 0, 0, 0, 0, 0, 0, 0, 0]);
  await crowd.vote('betaal-lion', 1);
  await crowd.vote('betaal-lion', 9);
  assert.deepEqual(await crowd.results('betaal-lion'), [0, 2, 0, 0, 0, 0, 0, 0, 0, 1]);
  assert.deepEqual(await crowd.vote('kumir-12', 6), [0, 0, 0, 0, 0, 0, 1, 0, 0, 0]);
  assert.deepEqual(await crowd.vote('barsega-365', 5), [0, 0, 0, 0, 0, 1, 0, 0, 0, 0]);
  assert.deepEqual(await crowd.vote('sakhi-30', 9), [0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
});

test('many answers at once are all counted', async () => {
  await Promise.all(Array.from({ length: 20 }, (_, i) => crowd.vote('betaal-ashes', i % 4)));
  assert.deepEqual((await crowd.results('betaal-ashes')).slice(0, 4), [5, 5, 5, 5]);
});

test('nobody can do more than add one to one answer', async () => {
  const lion = doc(visitor, 'playground/betaal-lion');
  await assertSucceeds(setDoc(lion, { b: increment(1) }, { merge: true }));
  await assertFails(setDoc(lion, { b: increment(2) }, { merge: true }));
  await assertFails(setDoc(lion, { b: increment(-1) }, { merge: true }));
  await assertFails(setDoc(lion, { a: increment(1), b: increment(1) }, { merge: true }));
  await assertFails(setDoc(lion, { b: 500 }, { merge: true }));
  await assertFails(setDoc(lion, { b: 1.5 }, { merge: true }));
  await assertFails(setDoc(lion, { a: 1 }));                      // would wipe b
  await assertFails(setDoc(lion, { name: 'spam' }, { merge: true }));
  await assertFails(updateDoc(lion, { k: 1 }));
  await assertFails(deleteDoc(lion));
  await assertFails(getDocs(collection(visitor, 'playground')));
  assert.deepEqual((await getDoc(lion)).data(), { b: 1 });
});

test('only the games’ own questions exist', async () => {
  for (const id of ['spam', 'betaal-', 'betaal-Lion', 'betaal-lion-2', 'kumir-0', 'kumir-123456', 'varjit-1', 'barsega-1x', 'sakhi-0', 'sakhi-thorn']) {
    await assertFails(setDoc(doc(visitor, 'playground', id), { a: increment(1) }, { merge: true }));
    assert.equal(await crowd.vote(id, 0), null);
  }
});

test('a player who said no is not counted', async () => {
  globalThis.location = { hostname: 'navajitd.github.io', search: '?embed=1&crowd=off' };
  const off = await import('../../Projects/Playground/shared/crowd.js?off');
  assert.equal(await off.vote('betaal-lion', 1), null);
  assert.equal(await crowd.results('betaal-lion'), null);
});
