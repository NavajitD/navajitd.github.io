// The blog's Firestore rules (firestore.rules), against the emulator.
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';

const rules = readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8');
const OWNER = /token\.email == '([^']+)'/.exec(rules)[1];
let env, owner, others;

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'recipes-7dc22', firestore: { host: '127.0.0.1', port: 8085, rules } });
  owner = env.authenticatedContext('o', { email: OWNER, email_verified: true }).firestore();
  others = [
    env.unauthenticatedContext().firestore(),
    env.authenticatedContext('x', { email: 'x@example.com', email_verified: true }).firestore(),
    env.authenticatedContext('y', { email: OWNER, email_verified: false }).firestore(),
  ];
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async admin => {
    const db = admin.firestore();
    await setDoc(doc(db, 'posts/p1'), { title: 'Dal' });
    await setDoc(doc(db, 'analytics_events/e1'), { page: '/' });
  });
});
after(() => env.cleanup());

test('visitors open one post by its id; only the owner lists or changes them', async () => {
  for (const db of others) {
    await assertSucceeds(getDoc(doc(db, 'posts/p1')));
    await assertFails(getDocs(collection(db, 'posts')));
    await assertFails(setDoc(doc(db, 'posts/p2'), { title: 'spam' }));
    await assertFails(updateDoc(doc(db, 'posts/p1'), { title: 'spam' }));
    await assertFails(deleteDoc(doc(db, 'posts/p1')));
  }
  await assertSucceeds(getDocs(collection(owner, 'posts')));
  await assertSucceeds(setDoc(doc(owner, 'posts/p2'), { title: 'Khichdi' }));
  await assertSucceeds(deleteDoc(doc(owner, 'posts/p2')));
});

test('visits are logged by anyone and read by the owner', async () => {
  for (const db of others) {
    await assertSucceeds(addDoc(collection(db, 'analytics_events'), { page: '/blog.html' }));
    await assertFails(getDocs(collection(db, 'analytics_events')));
    await assertFails(updateDoc(doc(db, 'analytics_events/e1'), { page: '/x' }));
  }
  await assertSucceeds(getDocs(collection(owner, 'analytics_events')));
  await assertFails(deleteDoc(doc(owner, 'analytics_events/e1')));
});

test('nothing else is open to anyone', async () => {
  for (const db of [...others, owner]) await assertFails(getDoc(doc(db, 'anything/else')));
});
