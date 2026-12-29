// The offline cache behind MyExpenses and HealThee: each app's sw.js loads this
// with importScripts() and calls serveOffline().
//
//   app       cache name prefix; an app only ever deletes caches under its own.
//             CacheStorage belongs to the whole site, so "delete what I don't
//             know" used to wipe the other apps' caches too.
//   page      the app's page
//   assets    files the page loads that carry no ?v= stamp (own modules, CDN)
//   oldCaches names used before this file existed, to delete once
//   instant   true: open from the cache at once and pick up a new version for
//             next time. false: wait for the network, fall back to the cache.
//
// Stamped files (?v=<start of the content's SHA-256>) never change, so they come
// from the cache for good, once their content is checked against the stamp. A new
// page is stored only after every stamped file it names, so the cache never holds
// a page whose scripts are missing. Nothing here needs a version bump when the
// app changes.

function serveOffline({ app, page, assets, oldCaches = [], instant = false }) {
  const CACHE = `${app}-app`;
  const CDN = /(^|\.)(gstatic\.com|unpkg\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com)$/;
  const pageUrl = new URL(page, self.location).href;
  const stamped = html => [...html.matchAll(/(?:src|href)="([^"]+\?v=[0-9a-f]+)"/g)].map(m => new URL(m[1], pageUrl).href);
  const find = async request => (await caches.open(CACHE)).match(request, { ignoreVary: true });

  // Right after a deploy the host can still answer a new stamp with old content.
  async function isGenuine(url, res) {
    const stamp = new URL(url).searchParams.get('v');
    if (!stamp) return true;
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await res.arrayBuffer()));
    return [...hash].map(b => b.toString(16).padStart(2, '0')).join('').startsWith(stamp);
  }

  // Stores the page once the stamped files it needs are stored; otherwise throws
  // and leaves the page that was there.
  async function storePage(res) {
    const cache = await caches.open(CACHE);
    const files = stamped(await res.clone().text());
    await Promise.all(files.map(async url => {
      await cacheFirst(url);
      if (!await find(url)) throw new Error('not available yet: ' + url);
    }));
    // The page being replaced may be loading right now: keep its files as well,
    // until the next version.
    const replaced = await find(pageUrl);
    if (replaced) files.push(...stamped(await replaced.text()));
    await cache.put(pageUrl, res);
    for (const { url } of await cache.keys()) if (/\?v=[0-9a-f]+$/.test(url) && !files.includes(url)) await cache.delete(url);
  }

  async function updatePage() {
    const res = await fetch(pageUrl, { cache: 'no-cache' });
    if (res.ok) await storePage(res);
  }

  async function cacheFirst(request) {
    const hit = await find(request);
    if (hit) return hit;
    const res = await fetch(request);
    // 'opaque': a <script> from a CDN, asked for without CORS. It can be replayed.
    if (res.type === 'opaque' || (res.ok && await isGenuine(res.url, res.clone()))) {
      await (await caches.open(CACHE)).put(request, res.clone());
    }
    return res;
  }

  // 'no-cache' asks the server whether the browser's own copy is still current.
  async function networkFirst(request) {
    try {
      const res = await fetch(request, { cache: 'no-cache' });
      if (res.ok) await (await caches.open(CACHE)).put(request, res.clone());
      return res;
    } catch (err) {
      const hit = await find(request);
      if (hit) return hit;
      throw err;
    }
  }

  async function openPage(event) {
    const cached = await find(pageUrl);
    if (instant && cached) {
      event.waitUntil(updatePage().catch(() => {}));
      return cached;
    }
    try {
      const res = await fetch(pageUrl, { cache: 'no-cache' });
      if (!res.ok) return cached || res;
      event.waitUntil(storePage(res.clone()).catch(() => {}));
      return res;
    } catch (err) {
      if (cached) return cached;
      throw err;
    }
  }

  self.addEventListener('install', event => {
    event.waitUntil((async () => {
      const cache = await caches.open(CACHE);
      // One file that can't be reached must not block the rest.
      await Promise.all([
        updatePage().catch(() => {}),
        ...assets.map(url => cache.add(url).catch(err => console.warn('[SW] not cached:', url, err.message))),
      ]);
      self.skipWaiting();
    })());
  });

  self.addEventListener('activate', event => {
    event.waitUntil((async () => {
      const deleted = await Promise.all(oldCaches.map(name => caches.delete(name)));
      // CDN files this version no longer lists, such as an earlier SDK. Font
      // files aren't listed: the stylesheet names them.
      const cache = await caches.open(CACHE);
      for (const { url } of await cache.keys()) {
        const { origin, hostname } = new URL(url);
        if (origin !== self.location.origin && hostname !== 'fonts.gstatic.com' && !assets.includes(url)) await cache.delete(url);
      }
      await self.clients.claim();
      // The page open now came from the worker before this one, and is out of
      // date. Not awaited: the new page waits for this to finish. One opened with
      // something shared (?incoming-share) is left to deal with it.
      if (deleted.includes(true) && await find(pageUrl)) {
        for (const client of await self.clients.matchAll({ type: 'window' })) if (client.url === pageUrl) client.navigate(pageUrl).catch(() => {});
      }
    })());
  });

  self.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin === self.location.origin) {
      if (request.mode === 'navigate') event.respondWith(openPage(event));
      else event.respondWith(url.searchParams.has('v') ? cacheFirst(request) : networkFirst(request));
    } else if (CDN.test(url.hostname)) {
      event.respondWith(cacheFirst(request));
    }
    // Everything else (Firestore, sign-in, AI calls) goes straight to the network.
  });
}
