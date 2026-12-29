/* Algevia service worker — static, no IndexedDB. Caches:
 *  - algevia-shell-<version>: the app shell, every file named in BUILD (installed on the first visit)
 *  - algevia-fonts: font files, cached when first used (cache-first)
 *  - algevia-data-v2: datasets, ONLY when the owner explicitly downloads a category (Settings). Manifests are read
 *    network-first (the stored copy answers only offline), chunks cache-first by their versioned URL (R-004)
 *  - algevia-dictionaries: an older crossword/word-search dictionary version, stored when first used (replays of
 *    puzzles made with it); the current version is part of the shell (Release I, D-71)
 * Each version uses its own shell and deletes the older ones when it takes over; the other caches are kept.
 * The build stamps the shell version on the first line, so every release is a service-worker update (D-71). */

// Written by the build (vite.config.ts): the version, its files, and the SHA-256 of those with the same name in every
// version (the scripts and styles have their content in the name).
const BUILD = { version: '', files: [], sums: {} };
const SHELL_PREFIX = 'algevia-shell-';
const SHELL = SHELL_PREFIX + BUILD.version;
const FONT_CACHE = 'algevia-fonts';
const DICTIONARY_CACHE = 'algevia-dictionaries';

const sha256 = async (bytes) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

// For some minutes after a release a browser, or a server in between, may still answer with a file of the release before
// (GitHub Pages: ten minutes, whatever the request says). Until 4.0 Release Z an old start page got into the new shell
// that way, and the app no longer opened without a connection. So nothing is stored unless it belongs to this version:
// otherwise the installation ends here, the version in use stays, and the browser tries again at the next start.
async function part(file) {
  const res = await fetch(file, { cache: 'reload' });
  let own;
  if (file === './') {
    const names = (await res.clone().text()).match(/assets\/[^"']+/g);
    own = names?.every((f) => BUILD.files.includes(f));
  } else own = (await sha256(await res.clone().arrayBuffer())) === BUILD.sums[file];
  if (!res.ok || !own) throw new Error(`${file} does not belong to version ${BUILD.version}`);
  return [file, res];
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const [[, page], ...others] = await Promise.all(['./', ...Object.keys(BUILD.sums)].map(part));
      const cache = await caches.open(SHELL);
      await cache.addAll(BUILD.files.filter((f) => f.startsWith('assets/')));
      for (const [file, res] of others) await cache.put(file, res);
      await cache.put('./', page.clone());
      await cache.put('index.html', page); // last: a shell without it is not complete
    })(),
  ); // then it waits until the page asks for it (the update notice) or no page is open
});

self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const shells = (await caches.keys()).filter((k) => k.startsWith(SHELL_PREFIX)); // in the order they were made
      // a later one may be the shell of a version that is being installed at this moment
      if (await caches.match('index.html', { cacheName: SHELL, ignoreVary: true }))
        for (const k of shells.slice(0, shells.indexOf(SHELL))) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

/** When a start page was built; 0 when it is not one of ours. */
const built = (html) => Number(/name="built" content="(\d+)"/.exec(html)?.[1] ?? 0);

// The start page comes from the network, so that a new version is there at once. The stored one is used without a
// connection, when no answer comes within four seconds, and when the answer is older (see above): the scripts of an
// older page are gone.
async function startPage(req) {
  const own =
    (await caches.match('index.html', { cacheName: SHELL, ignoreVary: true })) ||
    (await caches.match('index.html', { ignoreVary: true }));
  if (!own) return fetch(req);
  const network = (async () => {
    const page = await fetch(req);
    const isPage = (page.headers.get('content-type') ?? '').includes('text/html');
    return isPage && built(await page.clone().text()) < built(await own.clone().text()) ? own : page;
  })();
  const late = new Promise((done) => setTimeout(done, 4000, own));
  return Promise.race([network, late]).catch(() => own);
}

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
  if (req.mode === 'navigate') {
    event.respondWith(startPage(req));
    return;
  }
  event.respondWith((async () => (await caches.match(req, { ignoreVary: true })) || fetch(req))());
});
