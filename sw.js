/* PokéBinder DEX · Service Worker
   Guarda la app, las librerías y los sprites para que abra sin internet en el card show. */
const APP = 'pbd-app-v3';
const LIB = 'pbd-lib-v1';
const SPRITES = 'pbd-sprites';
const CORE = ['./', './index.html'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(APP)
      .then(cache => Promise.all(CORE.map(url => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => ![APP, LIB, SPRITES].includes(k)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request, {ignoreVary: true});
  if (hit) return hit;
  const response = await fetch(request);
  if (response && (response.ok || response.type === 'opaque')) cache.put(request, response.clone()).catch(() => {});
  return response;
}

/* La app: primero intenta la versión nueva (máx. 2.5 s); si no hay señal, abre la guardada. */
async function networkFirst(request) {
  const cache = await caches.open(APP);
  const network = fetch(request).then(response => {
    if (response && response.ok) cache.put(request, response.clone()).catch(() => {});
    return response;
  });
  network.catch(() => {});
  const timeout = new Promise(resolve => setTimeout(() => resolve(null), 2500));
  try {
    const fast = await Promise.race([network, timeout]);
    if (fast && fast.ok) return fast;
  } catch (e) {}
  const hit = await cache.match(request, {ignoreSearch: true}) || await cache.match('./index.html') || await cache.match('./');
  if (hit) return hit;
  try { return await network; } catch (e) {
    return new Response('Sin conexión', {status: 503, headers: {'Content-Type': 'text/plain; charset=utf-8'}});
  }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (request.mode === 'navigate') { event.respondWith(networkFirst(request)); return; }
  if (url.hostname === 'raw.githubusercontent.com' && url.pathname.includes('/sprites/')) { event.respondWith(cacheFirst(request, SPRITES)); return; }
  if (url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'tessdata.projectnaptha.com') { event.respondWith(cacheFirst(request, LIB)); return; }
  if (url.hostname === 'pokeapi.co') {
    event.respondWith(fetch(request).then(r => { const c = r.clone(); caches.open(LIB).then(x => x.put(request, c)); return r; }).catch(() => caches.match(request)));
    return;
  }
  if (url.origin === self.location.origin) event.respondWith(cacheFirst(request, APP));
});
