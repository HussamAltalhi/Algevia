/* Algevia service worker — static, no IndexedDB. Caches:
 *  - algevia-shell-<version>: app shell listed in precache-manifest.json (installed on first visit)
 *  - algevia-fonts: font files, cached when first used (cache-first)
 *  - algevia-data-v2: datasets, ONLY when the owner explicitly downloads a category (Settings) — read cache-first
 * Old shell caches are deleted on activate; data and font caches are kept (user-managed). */
const SHELL_PREFIX = 'algevia-shell-';
const FONT_CACHE = 'algevia-fonts';
const DATA_CACHE = 'algevia-data-v2';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const res = await fetch('precache-manifest.json', { cache: 'no-store' });
    const { version, files } = await res.json();
    const cache = await caches.open(SHELL_PREFIX + version);
    await cache.addAll(files);
    await self.registration; // keep waiting state until the page asks to activate (update prompt)
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const res = await fetch('precache-manifest.json', { cache: 'no-store' }).catch(() => null);
    const current = res ? SHELL_PREFIX + (await res.json()).version : null;
    for (const k of await caches.keys()) if (k.startsWith(SHELL_PREFIX) && k !== current) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const path = url.pathname;
  if (/\.(woff2?|ttf)$/.test(path)) {
    event.respondWith((async () => {
      const c = await caches.open(FONT_CACHE);
      const hit = await c.match(req, { ignoreVary: true });
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    })());
    return;
  }
  if (path.includes('/data/')) {
    event.respondWith((async () => {
      const hit = await caches.match(req, { ignoreVary: true });
      if (hit) return hit;
      return fetch(req);
    })());
    return;
  }
  // app shell: network-first for navigations (fresh index), cache fallback offline
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(async () => (await caches.match('index.html', { ignoreSearch: true, ignoreVary: true })) || (await caches.match('./'))));
    return;
  }
  event.respondWith((async () => (await caches.match(req, { ignoreVary: true })) || fetch(req))());
});
