// Solo se conserva la pantalla pública sin conexión y su logotipo.
const CACHE = 'mimo-offline-v1';
const FALLBACK = '/offline.html';
const LOGO = '/brand/mimo.svg';

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll([FALLBACK, LOGO])));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('mimo-offline-') && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname === LOGO) {
    event.respondWith(caches.match(LOGO, {cacheName: CACHE}).then(hit => hit || fetch(request)));
    return;
  }
  if (request.mode !== 'navigate' || !['/', '/index.html', '/adoptar.html', FALLBACK].includes(url.pathname)) return;
  event.respondWith(fetch(request).catch(() => caches.match(FALLBACK, {cacheName: CACHE})));
});