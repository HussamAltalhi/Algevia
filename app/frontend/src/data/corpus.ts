// File-based corpus access: manifests are discovered lazily and only the needed chunks are fetched.
import type { Exercise } from '../core/types.ts';
import { Rng } from '../core/rng.ts';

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
async function fetchVerified(dir: string, f: FileEntry): Promise<ArrayBuffer> {
  for (const p of [chunkPath(dir, f), dir + f.path]) {
    try {
      const r = await fetch(dataUrl(p));
      if (!r.ok) continue;
      const buf = await r.arrayBuffer();
      if ((await sha256Hex(buf)) === f.sha256) return buf;
    } catch {
      // network failure: try the next form
    }
  }
  throw mismatch(dir, f);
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
/** Every published dataset: the baseline first, then the extension when it can be read (offline and never downloaded,
 * it is simply left out). */
export async function loadAllRoots(): Promise<RootManifest[]> {
  const [base, ext, m31, m32, cs, cs11, cs12] = await Promise.all([
    loadRootManifest(),
    loadExtManifest().catch(() => null),
    loadM31Manifest().catch(() => null),
    loadM32Manifest().catch(() => null),
    loadCsManifest().catch(() => null),
    loadCs11Manifest().catch(() => null),
    loadCs12Manifest().catch(() => null),
  ]);
  return [base, ext, m31, m32, cs, cs11, cs12].filter((r): r is RootManifest => r !== null);
}
/** A category's entry and the root manifest that lists it (baseline first, then the extension). */
async function categoryLocation(catId: string): Promise<{ entry: RootManifest['categories'][number]; root: string }> {
  for (const [path, load] of [
    [ROOT_MANIFEST, loadRootManifest],
    [EXT_ROOT_MANIFEST, loadExtManifest],
    [M31_ROOT_MANIFEST, loadM31Manifest],
    [M32_ROOT_MANIFEST, loadM32Manifest],
    [CS_ROOT_MANIFEST, loadCsManifest],
    [CS11_ROOT_MANIFEST, loadCs11Manifest],
    [CS12_ROOT_MANIFEST, loadCs12Manifest],
  ] as const) {
    const r = await load().catch((e: unknown) => {
      if (path === ROOT_MANIFEST) throw e;
      return null;
    });
    const entry = r?.categories.find((x) => x.id === catId);
    if (entry) return { entry, root: path };
  }
  throw new Error(`Unknown category ${catId}`);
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
  const m = /^(C\d{2}(?:-[AB])?)-L([1-5])-(\d{6})$/.exec(id);
  if (!m) return null;
  const man = await loadCategoryManifest(m[1]);
  const f = man.files.find((x) => x.difficulty === Number(m[2]) && x.firstId <= id && id <= x.lastId);
  if (!f) return null;
  return (await loadChunk(m[1], f)).find((e) => e.id === id) ?? null;
}

/** Offline availability via Cache API (data cache name shared with the service worker). Entries are written only by an
 * explicit download; chunk keys are versioned, so the cache name itself does not need to change with the dataset. */
export const DATA_CACHE = 'algevia-data-v2';
export type CacheStatus = 'none' | 'current' | 'outdated';

const freshJson = async (path: string): Promise<{ res: Response; json: unknown }> => {
  const res = await fetch(dataUrl(path), { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
  return { res, json: await res.clone().json() };
};

/** Download a category for offline use: every chunk is checked against the manifest before it is stored, the manifests
 * are stored last (an interrupted download is never "current"), and entries of earlier dataset versions — or made
 * before versioned URLs — are removed. Chunks already stored at their current version are not fetched again. */
export async function cacheCategory(catId: string, onProgress?: (done: number, total: number) => void) {
  const rootPath = (await categoryLocation(catId)).root;
  const root = await freshJson(rootPath);
  const c = (root.json as RootManifest).categories.find((x) => x.id === catId);
  if (!c) throw new Error(`Unknown category ${catId}`);
  const manifest = await freshJson(c.manifest);
  const man = manifest.json as CategoryManifest;
  const dir = categoryDir(c.manifest);
  const cache = await caches.open(DATA_CACHE);
  const total = man.files.length + 2;
  let done = 0;
  for (const f of man.files) {
    const url = dataUrl(chunkPath(dir, f));
    if (!(await cache.match(absolute(url)))) {
      const buf = await fetchVerified(dir, f);
      await cache.put(url, new Response(buf, { headers: { 'content-type': 'application/json' } }));
    }
    onProgress?.(++done, total);
  }
  await cache.put(dataUrl(c.manifest), manifest.res);
  onProgress?.(++done, total);
  await cache.put(dataUrl(rootPath), root.res);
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
 * something of the category is stored, but not the published version (offline, the stored manifest is the only one
 * available, so a complete download counts as current). */
export async function categoryCacheStatus(catId: string): Promise<CacheStatus> {
  try {
    if (typeof caches === 'undefined') return 'none';
    const c = await categoryEntry(catId);
    const man = await loadCategoryManifest(catId);
    const dir = categoryDir(c.manifest);
    const cache = await caches.open(DATA_CACHE);
    const keys = new Set((await cache.keys()).map((k) => k.url));
    const prefix = absolute(dataUrl(dir));
    if (![...keys].some((k) => k.startsWith(prefix))) return 'none';
    const stored = (await (
      await cache.match(absolute(dataUrl(c.manifest)))
    )
      ?.json()
      .catch(() => null)) as CategoryManifest | null;
    const sameVersion =
      !!stored &&
      stored.version === man.version &&
      stored.files.length === man.files.length &&
      stored.files.every((f, i) => f.sha256 === man.files[i].sha256 && f.path === man.files[i].path);
    return sameVersion && man.files.every((f) => keys.has(absolute(dataUrl(chunkPath(dir, f)))))
      ? 'current'
      : 'outdated';
  } catch {
    return 'none';
  }
}
