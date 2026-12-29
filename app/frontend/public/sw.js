/* Algevia service worker — static, no IndexedDB. Caches:
 *  - algevia-shell-<version>: app shell listed in precache-manifest.json (installed on first visit)
 *  - algevia-fonts: font files, cached when first used (cache-first)
 *  - algevia-data-v2: datasets, ONLY when the owner explicitly downloads a category (Settings). Manifests are read
 *    network-first (the stored copy answers only offline), chunks cache-first by their versioned URL (R-004)
 *  - algevia-dictionaries: an older crossword/word-search dictionary version, stored when first used (replays of
 *    puzzles made with it); the current version is part of the shell (Release I, D-71)
 * Older shell caches are deleted on activate, never the one that is used; data, dictionary and font caches are kept.
 * The build stamps the shell version on the first line, so every release is a service-worker update (D-71). */
const SHELL_PREFIX = 'algevia-shell-';
const FONT_CACHE = 'algevia-fonts';
const DICTIONARY_CACHE = 'algevia-dictionaries';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const res = await fetch('precache-manifest.json', { cache: 'no-store' });
      const { version, files } = await res.json();
      const cache = await caches.open(SHELL_PREFIX + version);
      await cache.addAll(files);
      await self.registration; // keep waiting state until the page asks to activate (update prompt)
    })(),
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

// The shell to use: the published one when it is stored here, otherwise the newest complete one. A new version often
// takes over without a connection, or while a still newer one is being published: until 4.0 Release Z every shell was
// deleted then, and the app no longer opened offline.
async function shellToUse(shells) {
  const published = await fetch('precache-manifest.json', { cache: 'no-store' })
    .then((r) => r.json())
    .then((m) => SHELL_PREFIX + m.version)
    .catch(() => '');
  for (const k of [published, ...[...shells].reverse()])
    if (shells.includes(k) && (await (await caches.open(k)).match('index.html'))) return k;
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const shells = (await caches.keys()).filter((k) => k.startsWith(SHELL_PREFIX)); // in the order they were made
      const used = await shellToUse(shells);
      // a later one may be the shell of a version that is being installed at this moment
      if (used) for (const k of shells.slice(0, shells.indexOf(used))) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

// R-004. Chunk paths (level-3/part-001.json) are the same in every dataset version, so reading /data/ cache-first
// answered a corpus update with the stored old files forever.
// Manifests say which version is current: ask the network; the stored copy (written only by an explicit download,
// together with its chunks) answers only when the network cannot.
async function manifestFirstFromNetwork(req) {
  try {
    const res = await fetch(req);
    if (res.ok) return res;
    return (await caches.match(req, { ignoreVary: true })) || res;
  } catch (e) {
    const stored = await caches.match(req, { ignoreVary: true, ignoreSearch: true });
    if (stored) return stored;
    throw e;
  }
}
// Chunk URLs carry their content version (?v=<sha256 prefix>), so a stored entry is immutable and cache-first is safe.
// Offline, an entry stored before URLs were versioned is offered instead; the app uses it only if its SHA-256 matches
// the manifest.
async function versionedFromCache(req) {
  const hit = await caches.match(req, { ignoreVary: true });
  if (hit) return hit;
  try {
    const res = await fetch(req);
    // dictionary files are frozen per version (ar.json is 2.0, ar-3.json is 3.0), so a stored copy stays valid
    if (res.ok && new URL(req.url).pathname.includes('/data/dictionaries/')) {
      const c = await caches.open(DICTIONARY_CACHE);
      await c.put(req, res.clone());
    }
    return res;
  } catch (e) {
    const older = await caches.match(req, { ignoreVary: true, ignoreSearch: true });
    if (older) return older;
    throw e;
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const path = url.pathname;
  if (/\.(woff2?|ttf)$/.test(path)) {
    event.respondWith(
      (async () => {
        const c = await caches.open(FONT_CACHE);
        const hit = await c.match(req, { ignoreVary: true });
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone());
        return res;
      })(),
    );
    return;
  }
  if (path.includes('/data/')) {
    event.respondWith(path.endsWith('manifest.json') ? manifestFirstFromNetwork(req) : versionedFromCache(req));
    return;
  }
  // app shell: network-first for navigations (fresh index), cache fallback offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(
        async () =>
          (await caches.match('index.html', { ignoreSearch: true, ignoreVary: true })) || (await caches.match('./')),
      ),
    );
    return;
  }
  event.respondWith((async () => (await caches.match(req, { ignoreVary: true })) || fetch(req))());
});
