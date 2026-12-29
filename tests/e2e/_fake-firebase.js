// A small in-memory Firebase, served in place of the three SDK scripts, so a
// test can sign in, read back what the app stored, and slow down or fail reads.
//
//   await useFakeFirebase(page, { user, docs, prefs })   before page.goto
//   window.__docs                       every document, by path
//   window.__reads = async path => …    awaited before each read; throw to fail it

/* Runs in the page. */
function fakeFirebase({ user, docs }) {
  const clone = x => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
  const isMap = x => x && typeof x === 'object' && !Array.isArray(x);
  const merge = (into, from) => {
    for (const [k, v] of Object.entries(from)) into[k] = v?.__op ? ops[v.__op](into[k], v.value) : isMap(v) && isMap(into[k]) ? merge(into[k], v) : v;
    return into;
  };
  const text = JSON.stringify, among = (list, x) => list.some(y => text(y) === text(x));
  const ops = {
    add: (old = [], items) => [...old, ...items.filter(x => !among(old, x))],
    remove: (old = [], items) => old.filter(x => !among(items, x)),
    increment: (old = 0, by) => old + by,
  };
  const op = (name, value) => ({ __op: name, value });
  window.__docs = clone(docs || {});
  window.__reads = async () => {};

  const snapshot = (path, data) => ({ id: path.split('/').pop(), exists: data !== undefined, metadata: { fromCache: false }, data: () => clone(data), ref: doc(path) });
  function doc(path) {
    return {
      path, id: path.split('/').pop(),
      collection: name => collection(`${path}/${name}`),
      async get() { await window.__reads(path); return snapshot(path, window.__docs[path]); },
      onSnapshot: () => () => {}, // the app only waits for the network with it
      async set(data, { merge: keep } = {}) { window.__docs[path] = keep ? merge(window.__docs[path] || {}, clone(data)) : clone(data); },
      async update(data) { merge(window.__docs[path], clone(data)); },
      async delete() { delete window.__docs[path]; },
    };
  }
  function collection(path, tests = []) {
    const holds = id => tests.every(([op, value]) => (op === '>=' ? id >= value : id <= value));
    return {
      doc: id => doc(`${path}/${id}`),
      where: (field, op, value) => collection(path, [...tests, [op, value]]), // document ids only
      async get() {
        await window.__reads(path);
        const found = Object.keys(window.__docs).filter(p => p.startsWith(path + '/') && !p.slice(path.length + 1).includes('/') && holds(p.split('/').pop()));
        return { empty: !found.length, size: found.length, docs: found.sort().map(p => snapshot(p, window.__docs[p])) };
      },
    };
  }
  const db = {
    collection,
    enablePersistence: async () => {},
    batch() {
      const jobs = [];
      return { delete: ref => jobs.push(() => ref.delete()), set: (ref, ...args) => jobs.push(() => ref.set(...args)), commit: async () => { for (const job of jobs) await job(); } };
    },
    async runTransaction(run) {
      const jobs = [];
      const result = await run({ get: ref => ref.get(), delete: ref => jobs.push(() => ref.delete()), set: (ref, ...args) => jobs.push(() => ref.set(...args)) });
      for (const job of jobs) await job();
      return result;
    },
  };

  const listeners = [];
  const auth = {
    onAuthStateChanged(listener) { listeners.push(listener); setTimeout(() => listener(user || null)); },
    signOut: async () => { listeners.forEach(listener => listener(null)); },
    signInWithPopup: async () => { listeners.forEach(listener => listener(user)); },
    signInWithRedirect: async () => {},
  };
  window.firebase = {
    initializeApp() {},
    auth: Object.assign(() => auth, { GoogleAuthProvider: class {} }),
    firestore: Object.assign(() => db, { FieldPath: { documentId: () => '__name__' }, FieldValue: { serverTimestamp: () => 'now', arrayUnion: (...items) => op('add', items), arrayRemove: (...items) => op('remove', items), increment: by => op('increment', by) } }),
  };
}

export async function useFakeFirebase(page, { user, docs } = {}) {
  await page.route(/firebase-(app|auth|firestore)-compat\.js/, route => route.fulfill({
    contentType: 'text/javascript',
    body: route.request().url().includes('-app-') ? `(${fakeFirebase})(${JSON.stringify({ user, docs })})` : '',
  }));
}
