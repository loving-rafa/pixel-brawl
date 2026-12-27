// Keeps a copy of the game so single player works with no internet.
// Always tries the network first, so players get updates when they are online.
const CACHE = 'pixel-brawl';
const FILES = ['./', 'index.html', 'style.css', 'js/fighters.js', 'js/stages.js', 'js/sim.js', 'js/view.js', 'js/net.js', 'js/main.js'];
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request);
      if (res.ok) cache.put(e.request.url.split('?')[0], res.clone());
      return res;
    } catch (err) {
      return (await cache.match(e.request, { ignoreSearch: true })) || Response.error();
    }
  })());
});
