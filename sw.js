const C = 'zombie-moabit-v74-stability-5';
const PREFIX = 'zombie-moabit-';
const ASSETS = ['./', './index.html', './account.js', './realtime.js', './beta.js', './beta-map.json', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k.startsWith(PREFIX) && k !== C).map(k => caches.delete(k))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.pathname === '/api' || u.pathname.startsWith('/api/')) return;
  if (e.request.method !== 'GET' || u.origin !== location.origin ||
      !u.href.startsWith(self.registration.scope) || e.request.headers.has('range')) return;
  const network = fetch(e.request);
  const cacheWrite = network.then(r => {
    if (!r.ok || r.status === 206 || r.type !== 'basic' || /no-store|private/i.test(r.headers.get('Cache-Control') || '')) return;
    const copy = r.clone();
    return caches.open(C).then(c => c.put(e.request, copy));
  }).catch(() => {});
  e.waitUntil(cacheWrite);
  e.respondWith(network.catch(async () => {
    const cache = await caches.open(C);
    const cached = await cache.match(e.request);
    if (cached) return cached;
    if (e.request.mode === 'navigate') {
      const page = await cache.match('./index.html');
      if (page) return page;
    }
    return new Response('Offline', {status: 503, headers: {'Content-Type': 'text/plain; charset=utf-8'}});
  }));
});
