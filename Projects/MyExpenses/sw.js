importScripts('../shared/offline.js');

serveOffline({
  app: 'expenses',
  page: './expenses.html',
  instant: true, // logging an expense shouldn't wait for the network
  assets: [
    './manifest.json',
    'https://fonts.googleapis.com/css2?family=Inconsolata:wght@300;400;500;600;700&display=swap',
    'https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js',
    'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js',
    'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-compat.js',
    'https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js',
  ],
  oldCaches: ['expense-tracker-v16'],
});

// The phone's share sheet posts here. Keep what was shared, then open the app,
// which picks it up (checkIncomingShare).
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'POST' || !new URL(request.url).pathname.endsWith('expenses.html')) return;
  event.respondWith((async () => {
    const form = await request.formData();
    const cache = await caches.open('share-incoming-v1');
    const image = form.get('share_image');
    const text = ['share_title', 'share_text', 'share_url'].map(name => form.get(name)).filter(Boolean).join(' ').trim();
    await Promise.all([cache.delete('shared-image'), cache.delete('shared-text')]);
    if (image && image.size > 0) await cache.put('shared-image', new Response(image, { headers: { 'Content-Type': image.type } }));
    else if (text) await cache.put('shared-text', new Response(text));
    return Response.redirect('./expenses.html?incoming-share=1', 303);
  })());
});
