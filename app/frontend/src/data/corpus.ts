// File-based corpus access: manifests are discovered lazily and only the needed chunks are fetched.
import type { Exercise } from '../core/types.ts';
import { Rng } from '../core/rng.ts';
import { PUBLISHED_ID } from './ids.ts';
import { isNetworkFailure } from './network.ts';
import { cacheBytes, DATA_CACHE, NOTHING, type PackState, type Step } from './packs.ts';

const BASE = import.meta.env.BASE_URL;
export const dataUrl = (p: string) => `${BASE}data/${p}`;

export interface RootManifest {
  schemaVersion: string;
  datasetVersion: string;
  /** extension datasets only (Release C, D-65): id, kind 'extension' and the baseline version it sits beside */
  datasetId?: string;
  kind?: 'extension' | 'domain';
  domain?: 'cs';
  baseline?: string;
  created: string;
  categories: {
    id: string;
    slug: string;
    nameEn: string;
    nameAr: string;
    target: number;
    count: number;
    manifest: string;
    bytes: number;
  }[];
  totals: { target: number; count: number; bytes: number };
}
export interface FileEntry {
  path: string;
  difficulty: number;
  count: number;
  bytes: number;
  sha256: string;
  firstId: string;
  lastId: string;
}
export interface CategoryManifest {
  datasetId: string;
  categoryId: string;
  slug: string;
  exerciseCount: number;
  target: number;
  version: string;
  generatorVersion: string;
  validation: { typescriptIndependent: string; sympy: string };
  levels: { level: number; count: number; imported: number; generated: number }[];
  files: FileEntry[];
}

// R-004 — dataset versioning. Chunk paths (level-3/part-001.json) are the same in every dataset version, so a cache
// keyed by path answered a corpus update with the old file forever. Now:
//   - manifests are revalidated (`no-cache`; the service worker serves them network-first, its copy only offline);
//   - chunk URLs carry their content version (`?v=` + SHA-256 prefix from the manifest), so a cached chunk is
//     immutable and a new dataset asks for new URLs;
//   - a chunk is used only if its SHA-256 equals the manifest's, so a manifest and a chunk from different versions
//     can never be combined, whatever any cache returns.
const memo = new Map<string, Promise<unknown>>();
function remember<T>(key: string, load: () => Promise<T>): Promise<T> {
  if (!memo.has(key))
    memo.set(
      key,
      load().catch((e) => {
        memo.delete(key);
        throw e;
      }),
    );
  return memo.get(key) as Promise<T>;
}
const getManifest = <T>(path: string) =>
  remember<T>(path, () =>
    fetch(dataUrl(path), { cache: 'no-cache' }).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${path}`);
      return r.json() as Promise<T>;
    }),
  );

const absolute = (u: string) => new URL(u, location.href).href;
const categoryDir = (manifestPath: string) => manifestPath.replace(/manifest\.json$/, '');
/** Versioned URL path of a chunk (relative to data/). */
export const chunkPath = (dir: string, f: FileEntry) => `${dir}${f.path}?v=${f.sha256.slice(0, 16)}`;

async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}
const mismatch = (dir: string, f: FileEntry) =>
  new Error(
    `Dataset file ${dir}${f.path} is unavailable or does not match its manifest (sha256 ${f.sha256.slice(0, 12)}…)`,
  );

/** The chunk's bytes, proven to be the file the manifest describes. The unversioned URL is tried only when the
 * versioned one fails or does not match: downloads made before R-004 are stored under it, and an older service worker
 * still in control during an update answers it from its cache. The hash decides either way. */
async function fetchVerified(dir: string, f: FileEntry, signal?: AbortSignal): Promise<ArrayBuffer> {
  let unreachable: unknown;
  for (const p of [chunkPath(dir, f), dir + f.path]) {
    try {
      const r = await fetch(dataUrl(p), { signal });
      if (!r.ok) continue;
      const buf = await r.arrayBuffer();
      if ((await sha256Hex(buf)) === f.sha256) return buf;
    } catch (e) {
      if (isNetworkFailure(e)) unreachable = e; // try the next form
    }
  }
  throw unreachable ?? mismatch(dir, f);
}

/** Root manifest of the baseline dataset 2.1.0 (its 220 chunks stay byte-identical). */
export const ROOT_MANIFEST = 'manifest.json';
/** Root manifest of the extension dataset 3.0.0 (Algevia 3.0 Release C, D-65): new verified categories C15–C20. */
export const EXT_ROOT_MANIFEST = 'mathematics-ext/manifest.json';
export const loadRootManifest = () => getManifest<RootManifest>(ROOT_MANIFEST);
export const loadExtManifest = () => getManifest<RootManifest>(EXT_ROOT_MANIFEST);
/** Algevia 3.0 Release D (D-66): the Computer Science dataset 1.0.0 — a domain of its own, never mathematics. */
export const CS_ROOT_MANIFEST = 'cs/manifest.json';
export const loadCsManifest = () => getManifest<RootManifest>(CS_ROOT_MANIFEST);
/** Algevia 3.1 Release J (D-72): the mathematics extension 3.1.0 — C21–C23, answers as answer forms. */
export const M31_ROOT_MANIFEST = 'mathematics-31/manifest.json';
export const loadM31Manifest = () => getManifest<RootManifest>(M31_ROOT_MANIFEST);
/** Algevia 3.5 Release O (D-77): the mathematics extension 3.2.0 — C24 onwards, answers as answer forms. */
export const M32_ROOT_MANIFEST = 'mathematics-32/manifest.json';
export const loadM32Manifest = () => getManifest<RootManifest>(M32_ROOT_MANIFEST);
/** Algevia 3.1 Release K (D-73): the Computer Science dataset 1.1.0 — CS10–CS16, a second CS dataset (not mathematics). */
export const CS11_ROOT_MANIFEST = 'cs-11/manifest.json';
export const loadCs11Manifest = () => getManifest<RootManifest>(CS11_ROOT_MANIFEST);
export const CS12_ROOT_MANIFEST = 'cs-12/manifest.json';
export const loadCs12Manifest = () => getManifest<RootManifest>(CS12_ROOT_MANIFEST);
const ROOTS = [
  [ROOT_MANIFEST, loadRootManifest],
  [EXT_ROOT_MANIFEST, loadExtManifest],
  [M31_ROOT_MANIFEST, loadM31Manifest],
  [M32_ROOT_MANIFEST, loadM32Manifest],
  [CS_ROOT_MANIFEST, loadCsManifest],
  [CS11_ROOT_MANIFEST, loadCs11Manifest],
  [CS12_ROOT_MANIFEST, loadCs12Manifest],
] as const;
/** How many datasets are published. */
export const DATASETS = ROOTS.length;
/** How many of them belong to mathematics or to Computer Science: fewer in hand means that a list could not be read. */
export const datasetsOf = (domain: 'math' | 'cs') =>
  ROOTS.filter(([path]) => /^cs\b/.test(path) === (domain === 'cs')).length;
/** Every published dataset that can be read now, the baseline first. Offline these are the ones a download stored, so
 * the baseline may be missing (kind undefined = the baseline). Fails only when none can be read. */
export async function loadAllRoots(): Promise<RootManifest[]> {
  let error: unknown;
  const got = await Promise.all(
    ROOTS.map(([, load]) =>
      load().catch((e: unknown) => {
        error ??= e;
        return null;
      }),
    ),
  );
  const roots = got.filter((r): r is RootManifest => r !== null);
  if (!roots.length) throw error;
  return roots;
}
/** A category's entry and the root manifest that lists it. A manifest that cannot be read matters only when no other one
 * lists the category: offline, a download of one extension category stores the manifest of its own dataset alone. */
async function categoryLocation(catId: string): Promise<{ entry: RootManifest['categories'][number]; root: string }> {
  let error: unknown;
  for (const [path, load] of ROOTS) {
    const r = await load().catch((e: unknown) => {
      error ??= e;
      return null;
    });
    const entry = r?.categories.find((x) => x.id === catId);
    if (entry) return { entry, root: path };
  }
  throw error ?? new Error(`Unknown category ${catId}`);
}
const categoryEntry = async (catId: string) => (await categoryLocation(catId)).entry;
export async function loadCategoryManifest(catId: string): Promise<CategoryManifest> {
  return getManifest<CategoryManifest>((await categoryEntry(catId)).manifest);
}
async function loadChunk(catId: string, file: FileEntry): Promise<Exercise[]> {
  const dir = categoryDir((await categoryEntry(catId)).manifest);
  return remember(chunkPath(dir, file), async () => {
    const doc = JSON.parse(new TextDecoder().decode(await fetchVerified(dir, file))) as {
      exercises?: Exercise[];
    } | null;
    if (!doc || !Array.isArray(doc.exercises)) throw new Error('Malformed chunk');
    return doc.exercises;
  });
}

/** Load `quantity` verified exercises for a category and level (or mixed), choosing chunks by seed. */
export async function loadFromCorpus(
  catId: string,
  level: number | 'mixed',
  quantity: number,
  seed: string,
  /** only these exercise types (4.0 Release X); a single level only */
  types: readonly string[] | null = null,
): Promise<Exercise[]> {
  const man = await loadCategoryManifest(catId);
  const rng = new Rng(`corpus-pick|${catId}|${level}|${seed}`);
  if (level === 'mixed') return loadMixed(catId, man, quantity, rng);
  return pickFromFiles(
    catId,
    man.files.filter((f) => f.difficulty === level),
    quantity,
    rng,
    types,
  );
}

/** Take up to `quantity` exercises from `files`: chunks in seeded order, a seeded sample of each chunk. */
async function pickFromFiles(
  catId: string,
  files: FileEntry[],
  quantity: number,
  rng: Rng,
  types: readonly string[] | null = null,
): Promise<Exercise[]> {
  const order = rng.shuffle(files.slice());
  const out: Exercise[] = [];
  for (const f of order) {
    if (out.length >= quantity) break;
    const ex = await loadChunk(catId, f);
    const fit = types ? ex.filter((e) => types.includes(e.subcategory)) : ex.slice();
    out.push(...rng.shuffle(fit).slice(0, quantity - out.length));
  }
  return out;
}

/** Split `quantity` over the levels in proportion to what each level publishes (largest remainders), never asking
 * a level for more than it has; any shortfall goes to the levels that still have exercises. */
export function mixedAllocation(available: Map<number, number>, quantity: number): Map<number, number> {
  const levels = [...available.keys()].sort((a, b) => a - b);
  const alloc = new Map(levels.map((l) => [l, 0]));
  let left = Math.min(
    quantity,
    levels.reduce((s, l) => s + available.get(l)!, 0),
  );
  while (left > 0) {
    const open = levels.filter((l) => alloc.get(l)! < available.get(l)!);
    const weight = open.reduce((s, l) => s + available.get(l)!, 0);
    const share = open.map((l) => ({ l, exact: (left * available.get(l)!) / weight }));
    let given = 0;
    for (const s of share) {
      const n = Math.min(Math.floor(s.exact), available.get(s.l)! - alloc.get(s.l)!);
      alloc.set(s.l, alloc.get(s.l)! + n);
      given += n;
    }
    // remainders: one each to the largest fractional parts (ties → lower level), within capacity
    for (const s of share.sort(
      (a, b) => b.exact - Math.floor(b.exact) - (a.exact - Math.floor(a.exact)) || a.l - b.l,
    )) {
      if (given >= left) break;
      if (alloc.get(s.l)! < available.get(s.l)!) {
        alloc.set(s.l, alloc.get(s.l)! + 1);
        given++;
      }
    }
    left -= given;
  }
  return alloc;
}

/** AUD-007: a mixed batch draws from every level (chunks hold a single level, so taking whole chunks in turn gave
 * a one-level batch up to 250 exercises), then interleaves the levels with a seeded shuffle. */
async function loadMixed(catId: string, man: CategoryManifest, quantity: number, rng: Rng): Promise<Exercise[]> {
  const available = new Map<number, number>();
  for (const f of man.files) available.set(f.difficulty, (available.get(f.difficulty) ?? 0) + f.count);
  const alloc = mixedAllocation(available, quantity);
  const out: Exercise[] = [];
  for (const [l, n] of alloc)
    if (n > 0)
      out.push(
        ...(await pickFromFiles(
          catId,
          man.files.filter((f) => f.difficulty === l),
          n,
          rng,
        )),
      );
  return rng.shuffle(out);
}

/** Locate an exercise by its stable id (e.g. C04-L3-000123) using the manifest's id ranges. */
export async function loadById(id: string): Promise<Exercise | null> {
  const m = PUBLISHED_ID.exec(id);
  if (!m) return null;
  const man = await loadCategoryManifest(m[1]);
  const f = man.files.find((x) => x.difficulty === Number(m[2]) && x.firstId <= id && id <= x.lastId);
  if (!f) return null;
  return (await loadChunk(m[1], f)).find((e) => e.id === id) ?? null;
}

// Offline availability via Cache API. Chunk keys are versioned, so the cache name does not change with the dataset.
export { DATA_CACHE };

const freshJson = async (path: string, signal?: AbortSignal): Promise<{ res: Response; json: unknown }> => {
  const res = await fetch(dataUrl(path), { cache: 'no-cache', signal });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
  return { res, json: await res.clone().json() };
};

/** Download a category for offline use: every chunk is checked against the manifest before it is stored, the manifests
 * are stored last (an interrupted download is never "current"), and entries of earlier dataset versions — or made
 * before versioned URLs — are removed. Chunks already stored at their current version are not fetched again. The
 * manifests it read replace those in memory: they may be newer than the open page. */
export async function cacheCategory(catId: string, onProgress?: Step, signal?: AbortSignal) {
  const rootPath = (await categoryLocation(catId)).root;
  const root = await freshJson(rootPath, signal);
  const c = (root.json as RootManifest).categories.find((x) => x.id === catId);
  if (!c) throw new Error(`Unknown category ${catId}`);
  const manifest = await freshJson(c.manifest, signal);
  const man = manifest.json as CategoryManifest;
  const dir = categoryDir(c.manifest);
  const cache = await caches.open(DATA_CACHE);
  const total = man.files.length + 2;
  let done = 0;
  for (const f of man.files) {
    signal?.throwIfAborted();
    const url = dataUrl(chunkPath(dir, f));
    if (!(await cache.match(absolute(url)))) {
      const buf = await fetchVerified(dir, f, signal);
      await cache.put(url, new Response(buf, { headers: { 'content-type': 'application/json' } }));
    }
    onProgress?.(++done, total);
  }
  await cache.put(dataUrl(c.manifest), manifest.res);
  onProgress?.(++done, total);
  await cache.put(dataUrl(rootPath), root.res);
  memo.set(c.manifest, Promise.resolve(man));
  memo.set(rootPath, Promise.resolve(root.json));
  onProgress?.(done + 1, total);
  const keep = new Set([absolute(dataUrl(c.manifest)), ...man.files.map((f) => absolute(dataUrl(chunkPath(dir, f))))]);
  const prefix = absolute(dataUrl(dir));
  for (const k of await cache.keys()) if (k.url.startsWith(prefix) && !keep.has(k.url)) await cache.delete(k);
}

/** Remove every stored file of a category, whatever its dataset version (the shared root manifest stays). */
export async function uncacheCategory(catId: string) {
  const prefix = absolute(dataUrl(categoryDir((await categoryEntry(catId)).manifest)));
  const cache = await caches.open(DATA_CACHE);
  for (const k of await cache.keys()) if (k.url.startsWith(prefix)) await cache.delete(k);
}

/** "current": the stored manifest equals the published one and every chunk is stored at its version; "outdated":
 * a download of another version is stored (offline, the stored manifest is the only one available, so a complete
 * download counts as current); "part": a first download that did not finish, its manifest is stored last. The manifest
 * of a category is asked for only when something of the category is stored. */
export async function categoryStates(catIds: readonly string[]): Promise<Record<string, PackState>> {
  const cache = typeof caches === 'undefined' ? null : await caches.open(DATA_CACHE).catch(() => null);
  const keys = ((await cache?.keys()) ?? []).map((k) => k.url);
  const state = async (catId: string): Promise<PackState> => {
    const c = await categoryEntry(catId).catch(() => null);
    const dir = c && categoryDir(c.manifest);
    const mine = new Set(dir ? keys.filter((k) => k.startsWith(absolute(dataUrl(dir)))) : []);
    if (!cache || !c || !dir || !mine.size) return NOTHING;
    const man = await loadCategoryManifest(catId).catch(() => null);
    if (!man) return { ...NOTHING, status: 'part', stored: mine.size };
    const kept = (await (await cache.match(absolute(dataUrl(c.manifest))))?.json().catch(() => null)) as
      CategoryManifest | null | undefined;
    const have = man.files.filter((f) => mine.has(absolute(dataUrl(chunkPath(dir, f)))));
    const same =
      kept?.version === man.version &&
      kept.files.length === man.files.length &&
      kept.files.every((f, i) => f.sha256 === man.files[i].sha256 && f.path === man.files[i].path);
    return {
      status: !kept ? 'part' : same && have.length === man.files.length ? 'current' : 'outdated',
      stored: have.length,
      files: man.files.length,
      bytes: have.reduce((n, f) => n + f.bytes, 0),
    };
  };
  return Object.fromEntries(await Promise.all(catIds.map(async (id) => [id, await state(id)] as const)));
}

/** Size of all stored exercise files, whatever their edition. The stored manifests name most of them. */
export const storedExerciseBytes = () =>
  cacheBytes(DATA_CACHE, async (cache) => {
    const known = new Map<string, number>();
    for (const k of await cache.keys())
      if (/\/manifest\.json$/.test(k.url)) {
        const m = (await (await cache.match(k, { ignoreVary: true }))?.json().catch(() => null)) as
          Partial<CategoryManifest> | null | undefined;
        for (const f of m?.files ?? []) known.set(`${categoryDir(k.url)}${f.path}?v=${f.sha256.slice(0, 16)}`, f.bytes);
      }
    return known;
  });
