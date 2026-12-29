importScripts('../shared/offline.js');

serveOffline({
  app: 'healthee',
  page: './health.html',
  assets: [
    './manifest.json',
    './gamification/index.js',
    './gamification/core.js',
    './gamification/store.js',
    './gamification/ui.js',
    'https://fonts.googleapis.com/css2?family=Inconsolata:wght@300;400;500;600;700&display=swap',
    'https://unpkg.com/lucide@0.475.0/dist/umd/lucide.min.js',
    'https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js',
    'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js',
    'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-compat.js',
  ],
  oldCaches: ['healthee-v10', 'healthee-cdn-v3'],
});

// Reminders: the page decides when, the worker shows them.
self.addEventListener('message', event => {
  if (event.data?.type !== 'SHOW_NOTIFICATION') return;
  const { title, body, tag } = event.data;
  event.waitUntil(self.registration.showNotification(title, { body, tag, data: { tag } }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const app = open.find(client => client.url.includes('health.html'));
    return app ? app.focus() : self.clients.openWindow('./health.html');
  })());
});
