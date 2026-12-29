// The two apps' Firestore rules, against the Firestore emulator:
//   npm run test:rules
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, runTransaction, setDoc, updateDoc, writeBatch } from 'firebase/firestore';

for (const [app, projectId, max, records] of [
  ['myexpenses', 'expense-tracker-navajitd', 15, 'expenses'],
  ['healthee', 'healthee-7e468', 25, 'days'],
]) {
  describe(`${app} rules`, () => {
    let env, me, other, visitor;
    const stats = db => doc(db, 'metadata/stats');
    // As kit.js does it.
    const join = (db, uid, count) => runTransaction(db, async tx => {
      await tx.get(stats(db));
      tx.set(doc(db, 'users', uid), { profile: {} });
      tx.set(stats(db), { userCount: count }, { merge: true });
    });
    const leave = (db, uid, count) => runTransaction(db, async tx => {
      await tx.get(stats(db));
      tx.delete(doc(db, 'users', uid));
      tx.set(stats(db), { userCount: count }, { merge: true });
    });
    const given = data => env.withSecurityRulesDisabled(async admin => {
      const db = admin.firestore();
      for (const [path, value] of Object.entries(data)) await setDoc(doc(db, path), value);
    });

    before(async () => {
      env = await initializeTestEnvironment({
        projectId, firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync(new URL(`../../server/${app}/firestore.rules`, import.meta.url), 'utf8') },
      });
      me = env.authenticatedContext('me').firestore();
      other = env.authenticatedContext('other').firestore();
      visitor = env.unauthenticatedContext().firestore();
    });
    beforeEach(() => env.clearFirestore());
    after(() => env.cleanup());

    test('a user reads and changes their own records', async () => {
      await given({ 'users/me': { a: 1 } });
      const mine = doc(me, `users/me/${records}/r1`);
      await assertSucceeds(setDoc(mine, { x: 1 }));
      await assertSucceeds(updateDoc(mine, { x: 2 }));
      await assertSucceeds(getDocs(collection(me, `users/me/${records}`)));
      await assertSucceeds(updateDoc(doc(me, 'users/me'), { a: 2 }));
      await assertSucceeds(getDoc(doc(me, 'users/me')));
      await assertSucceeds(deleteDoc(mine));
    });

    test('nobody else can, signed in or not', async () => {
      await given({ 'users/me': { a: 1 }, [`users/me/${records}/r1`]: { x: 1 } });
      for (const db of [other, visitor]) {
        await assertFails(getDoc(doc(db, 'users/me')));
        await assertFails(updateDoc(doc(db, 'users/me'), { a: 2 }));
        await assertFails(deleteDoc(doc(db, 'users/me')));
        await assertFails(getDoc(doc(db, `users/me/${records}/r1`)));
        await assertFails(getDocs(collection(db, `users/me/${records}`)));
        await assertFails(setDoc(doc(db, `users/me/${records}/r2`), { x: 1 }));
        await assertFails(getDocs(collection(db, 'users')));
        await assertFails(getDocs(collectionGroup(db, records)));
      }
    });

    test('a new account is counted', async () => {
      await assertSucceeds(join(me, 'me', 1));
      await assertSucceeds(join(other, 'other', 2));
    });

    test('an account can\'t be made uncounted, miscounted or for someone else', async () => {
      await assertFails(setDoc(doc(me, 'users/me'), { profile: {} }));
      await assertFails(join(me, 'me', 0));
      await assertFails(join(me, 'me', 2));
      await assertFails(join(me, 'other', 1));
      await assertFails(join(visitor, 'x', 1));
    });

    test(`no more than ${max} accounts`, async () => {
      await given({ 'metadata/stats': { userCount: max - 1 } });
      await assertSucceeds(join(me, 'me', max));
      await assertFails(join(other, 'other', max + 1));
    });

    test('deleting an account frees its place, once', async () => {
      await given({ 'metadata/stats': { userCount: 2 }, 'users/me': { a: 1 } });
      await assertSucceeds(leave(me, 'me', 1));
      await assertFails(leave(me, 'me', 0));
    });

    test('the count can be read when signed in, and never set by itself', async () => {
      await given({ 'metadata/stats': { userCount: 3 }, 'users/me': { a: 1 } });
      await assertSucceeds(getDoc(stats(me)));
      await assertFails(getDoc(stats(visitor)));
      for (const db of [me, other]) for (const userCount of [0, 2, 3, 4]) await assertFails(setDoc(stats(db), { userCount }));
      await assertFails(deleteDoc(stats(me)));
    });

    test('other fields beside the count don\'t get in the way, and can\'t be changed', async () => {
      await given({ 'metadata/stats': { userCount: 1, note: 'x' } });
      await assertFails(runTransaction(me, async tx => { await tx.get(stats(me)); tx.set(doc(me, 'users/me'), {}); tx.set(stats(me), { userCount: 2, note: 'y' }, { merge: true }); }));
      await assertSucceeds(join(me, 'me', 2));
    });

    test('nothing exists outside those paths', async () => {
      await assertFails(getDoc(doc(me, 'metadata/other')));
      await assertFails(setDoc(doc(me, 'anything/else'), { a: 1 }));
    });

    if (app === 'myexpenses') test('an expense and its month\'s count are stored together', async () => {
      await given({ 'users/me': { a: 1 } });
      const batch = writeBatch(me);
      batch.set(doc(me, 'users/me/expenses/e1'), { amount: 1 });
      batch.set(doc(me, 'users/me'), { expenseRevs: { '2026-12': 1 } }, { merge: true });
      await assertSucceeds(batch.commit());
    });
  });
}
