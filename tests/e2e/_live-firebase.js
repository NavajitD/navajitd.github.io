// The apps with the real Firebase SDK, signed in to the local emulators, under
// the real rules (server/*/firestore.rules) and with the real AI proxy
// (server/llm) in front of a pretend provider.
//
//   const app = await liveApp('myexpenses');       once per test: starts empty
//   const { page } = await app.device(browser, 'alice', { ai: prompt => … });
//   await app.store({ 'users/x/expenses/e1': {…} })
//   await app.stored('users/x/expenses')           what the server has
import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { createHandler } from '../../server/llm/functions/handler.js';
import { createProviders } from '../../server/llm/functions/providers.js';

const FIRESTORE = 'http://127.0.0.1:8085';
const APPS = {
  myexpenses: '/Projects/MyExpenses/expenses.html',
  healthee: '/Projects/HealThee/health.html',
};
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8085';
// The sign-in emulator has one project for both apps (playwright.config.js).
const SIGN_IN_PROJECT = 'demo-tests';
const adminAuth = getAuth(initializeApp({ projectId: SIGN_IN_PROJECT }));

/* Runs in the page, right after the SDK: sends it to the emulators, in this
   test's own project, and notes how many documents each collection read brought
   from the server. */
function useEmulators(projectId) {
  const start = firebase.initializeApp.bind(firebase);
  firebase.initializeApp = config => {
    const app = start({ ...config, projectId });
    firebase.auth().useEmulator('http://127.0.0.1:9099', { disableWarnings: true });
    firebase.firestore().useEmulator('127.0.0.1', 8085);
    return app;
  };
  window.__serverReads = 0;
  const { get } = firebase.firestore.Query.prototype;
  firebase.firestore.Query.prototype.get = async function (options) {
    const snap = await get.call(this, options);
    if (!snap.metadata.fromCache) window.__serverReads += snap.size;
    return snap;
  };
}

export async function liveApp(name) {
  const test = randomUUID().slice(0, 8);
  const projectId = `demo-${test}`; // a database of its own, so tests can run side by side
  const db = getFirestore(initializeApp({ projectId }, projectId));
  const rules = readFileSync(new URL(`../../server/${name}/firestore.rules`, import.meta.url), 'utf8');
  const loaded = await fetch(`${FIRESTORE}/emulator/v1/projects/${projectId}:securityRules`, {
    method: 'PUT', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content: rules }] } }),
  });
  if (!loaded.ok) throw new Error(`Rules not loaded: ${await loaded.text()}`);

  return {
    // Writes documents, by path, as if another device had.
    async store(docs) {
      const batch = db.batch();
      for (const [path, data] of Object.entries(docs)) batch.set(db.doc(path), data);
      await batch.commit();
    },

    // A document's data (null if there is none), or a collection's by id.
    async stored(path) {
      if (path.split('/').length % 2 === 0) return (await db.doc(path).get()).data() ?? null;
      return Object.fromEntries((await db.collection(path).get()).docs.map(d => [d.id, d.data()]));
    },

    // A browser of its own, signed in as `who`. Two for the same person are
    // two devices. `ai(request)` is the provider's answer to one request,
    // `init` runs in the page before it loads, `today` is the page's time.
    async device(browser, who, { ai = () => { throw new Error('no AI in this test'); }, signIn = true, init, today } = {}) {
      const context = await browser.newContext({ serviceWorkers: 'block' });
      const page = await context.newPage();
      const errors = [], aiStatuses = [];
      if (init) await page.addInitScript(init);
      if (today) await page.clock.setFixedTime(new Date(today));
      page.on('pageerror', e => errors.push(e.message));
      await page.route('**/firebase-firestore-compat.js', async route => {
        const response = await route.fetch();
        await route.fulfill({ response, body: `${await response.text()}\n;(${useEmulators})('${projectId}');` });
      });
      const handler = createHandler({
        apps: [SIGN_IN_PROJECT],
        verify: (_, token) => adminAuth.verifyIdToken(token),
        complete: createProviders({
          env: { GROQ_API_KEYS: 'k', CEREBRAS_API_KEYS: 'k' },
          async fetch(_, { body }) {
            const answer = await ai(JSON.parse(body));
            return Response.json({ choices: [{ message: { content: typeof answer === 'string' ? answer : JSON.stringify(answer) } }] });
          },
        }),
      });
      await page.route(/cloudfunctions\.net/, async route => {
        const request = route.request(), headers = await request.allHeaders();
        let status = 200;
        await handler({ method: request.method(), body: request.postDataJSON(), get: h => headers[h] }, {
          status(code) { status = code; return this; },
          json: body => { aiStatuses.push(status); return route.fulfill({ status, json: body }); },
        });
      });
      await page.goto(APPS[name]);
      await expect(page.locator('#loginScreen')).toBeVisible();
      const device = {
        page, context, errors, aiStatuses,
        // Resolves to the user's id. `before(uid)` runs once the account is
        // known and before the app sees it, to store what it should find.
        async signIn(as = who, before = async () => {}) {
          const token = JSON.stringify({ sub: `${as}-${test}`, email: `${as}-${test}@example.com`, email_verified: true, name: as });
          const answer = await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=any`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ postBody: new URLSearchParams({ id_token: token, providerId: 'google.com' }).toString(), requestUri: 'http://localhost', returnSecureToken: true }),
          });
          const { localId } = await answer.json();
          await before(localId);
          await page.evaluate(token => firebase.auth().signInWithCredential(firebase.auth.GoogleAuthProvider.credential(token)), token);
          return localId;
        },
      };
      if (signIn) device.uid = await device.signIn();
      return device;
    },
  };
}
