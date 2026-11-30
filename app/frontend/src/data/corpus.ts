// File-based corpus access: manifests are discovered lazily and only the needed chunks are fetched.
import type { Exercise } from '../core/types.ts';
import { Rng } from '../core/rng.ts';

const BASE = import.meta.env.BASE_URL;
export const dataUrl = (p: string) => `${BASE}data/${p}`;

export interface RootManifest {
  schemaVersion: string;
  datasetVersion: string;
  created: string;
  categories: { id: string; slug: string; nameEn: string; nameAr: string; target: number; count: number; manifest: string; bytes: number }[];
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

const jsonCache = new Map<string, Promise<unknown>>();
async function getJson<T>(path: string): Promise<T> {
  if (!jsonCache.has(path))
    jsonCache.set(
      path,
      fetch(dataUrl(path)).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status} for ${path}`);
        return r.json();
      }),
    );
  try {
    return (await jsonCache.get(path)) as T;
  } catch (e) {
    jsonCache.delete(path);
    throw e;
  }
}

export const loadRootManifest = () => getJson<RootManifest>('manifest.json');
export async function loadCategoryManifest(catId: string): Promise<CategoryManifest> {
  const root = await loadRootManifest();
  const c = root.categories.find((x) => x.id === catId);
  if (!c) throw new Error(`Unknown category ${catId}`);
  return getJson<CategoryManifest>(c.manifest);
}
async function loadChunk(catId: string, file: FileEntry): Promise<Exercise[]> {
  const root = await loadRootManifest();
  const c = root.categories.find((x) => x.id === catId)!;
  const dir = c.manifest.replace(/manifest\.json$/, '');
  const doc = await getJson<{ exercises: Exercise[] }>(dir + file.path);
  if (!doc || !Array.isArray(doc.exercises)) throw new Error('Malformed chunk');
  return doc.exercises;
}

/** Load `quantity` verified exercises for a category and level (or mixed), choosing chunks by seed. */
export async function loadFromCorpus(catId: string, level: number | 'mixed', quantity: number, seed: string): Promise<Exercise[]> {
  const man = await loadCategoryManifest(catId);
  const rng = new Rng(`corpus-pick|${catId}|${level}|${seed}`);
  if (level === 'mixed') return loadMixed(catId, man, quantity, rng);
  return pickFromFiles(catId, man.files.filter((f) => f.difficulty === level), quantity, rng);
}

/** Take up to `quantity` exercises from `files`: chunks in seeded order, a seeded sample of each chunk. */
async function pickFromFiles(catId: string, files: FileEntry[], quantity: number, rng: Rng): Promise<Exercise[]> {
  const order = rng.shuffle(files.slice());
  const out: Exercise[] = [];
  for (const f of order) {
    if (out.length >= quantity) break;
    const ex = await loadChunk(catId, f);
    out.push(...rng.shuffle(ex.slice()).slice(0, quantity - out.length));
  }
  return out;
}

/** Split `quantity` over the levels in proportion to what each level publishes (largest remainders), never asking
 * a level for more than it has; any shortfall goes to the levels that still have exercises. */
export function mixedAllocation(available: Map<number, number>, quantity: number): Map<number, number> {
  const levels = [...available.keys()].sort((a, b) => a - b);
  const alloc = new Map(levels.map((l) => [l, 0]));
  let left = Math.min(quantity, levels.reduce((s, l) => s + available.get(l)!, 0));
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
    for (const s of share.sort((a, b) => b.exact - Math.floor(b.exact) - (a.exact - Math.floor(a.exact)) || a.l - b.l)) {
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
    if (n > 0) out.push(...(await pickFromFiles(catId, man.files.filter((f) => f.difficulty === l), n, rng)));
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

/** Offline availability via Cache API (data cache name shared with the service worker). */
export const DATA_CACHE = 'algevia-data-v2';
export async function cacheCategory(catId: string, onProgress?: (done: number, total: number) => void) {
  const man = await loadCategoryManifest(catId);
  const root = await loadRootManifest();
  const c = root.categories.find((x) => x.id === catId)!;
  const dir = c.manifest.replace(/manifest\.json$/, '');
  const cache = await caches.open(DATA_CACHE);
  const urls = [dataUrl('manifest.json'), dataUrl(c.manifest), ...man.files.map((f) => dataUrl(dir + f.path))];
  let done = 0;
  for (const u of urls) {
    await cache.add(u);
    onProgress?.(++done, urls.length);
  }
}
export async function uncacheCategory(catId: string) {
  const man = await loadCategoryManifest(catId);
  const root = await loadRootManifest();
  const c = root.categories.find((x) => x.id === catId)!;
  const dir = c.manifest.replace(/manifest\.json$/, '');
  const cache = await caches.open(DATA_CACHE);
  await Promise.all(man.files.map((f) => cache.delete(new URL(dataUrl(dir + f.path), location.href).href)));
}
export async function isCategoryCached(catId: string): Promise<boolean> {
  try {
    if (!('caches' in window)) return false;
    const man = await loadCategoryManifest(catId);
    const root = await loadRootManifest();
    const c = root.categories.find((x) => x.id === catId)!;
    const dir = c.manifest.replace(/manifest\.json$/, '');
    const cache = await caches.open(DATA_CACHE);
    for (const f of man.files) if (!(await cache.match(new URL(dataUrl(dir + f.path), location.href).href))) return false;
    return true;
  } catch {
    return false;
  }
}
