// Content for use without a connection (Algevia 4.0 Release Z, G07): how complete a download is, and the downloads that
// are running. Only published content is kept this way (Cache API). Notes, results and puzzles are records in IndexedDB:
// nothing here can reach them. A download belongs to the app, not to a page: leaving the page does not stop it, and what
// was complete when it ended stays stored.
import { useSyncExternalStore } from 'react';
import { isNetworkFailure } from './network.ts';

/** none: nothing of its own is stored (a file it shares may be) · part: an interrupted download, or single lessons that
 *  were read · outdated: a newer edition is published */
export type PackStatus = 'none' | 'part' | 'current' | 'outdated';
export interface PackState {
  status: PackStatus;
  /** files stored at their published edition, of how many, and their size: the rest is what a download would fetch */
  stored: number;
  files: number;
  bytes: number;
}
export const NOTHING: PackState = { status: 'none', stored: 0, files: 0, bytes: 0 };
/** A group is outdated when all of it was downloaded and some of it has a newer edition. With a part that was never
 *  downloaded it stays "partly downloaded": an update must not fetch what nobody asked for. */
export function sumStates(list: readonly PackState[]): PackState {
  const all = (...s: PackStatus[]) => list.every((x) => s.includes(x.status));
  const sum = (k: 'stored' | 'files' | 'bytes') => list.reduce((n, x) => n + x[k], 0);
  return {
    status: all('none') ? 'none' : all('current') ? 'current' : all('current', 'outdated') ? 'outdated' : 'part',
    stored: sum('stored'),
    files: sum('files'),
    bytes: sum('bytes'),
  };
}

export type Step = (done: number, total: number) => void;
export interface Pack {
  id: string;
  name: string;
  bytes: number;
  /** ids of the packs it contains: the subjects of a domain, the categories of a group */
  parts?: readonly string[];
  /** stores what is missing; what is stored already is not fetched again */
  store: (step: Step, signal: AbortSignal) => Promise<void>;
  remove: () => Promise<void>;
}
/** The browser gave no room for the content. */
export class StorageFullError extends Error {
  override name = 'StorageFullError';
}
/** none: this browser window stores nothing */
export type Outcome = 'done' | 'stopped' | 'offline' | 'space' | 'none' | 'failed';
const outcomeOf = (e: unknown, signal: AbortSignal): Outcome => {
  const name = (e as { name?: string } | null)?.name;
  if (signal.aborted) return 'stopped';
  if (name === 'QuotaExceededError' || name === 'StorageFullError') return 'space';
  return name === 'OfflineError' || isNetworkFailure(e) ? 'offline' : 'failed';
};

interface Downloads {
  /** id → the part that is done, 0 to 1 */
  running: ReadonlyMap<string, number>;
  /** changes whenever stored content may have changed */
  revision: number;
}
let now: Downloads = { running: new Map(), revision: 0 };
interface Job {
  abort: AbortController;
  end: Promise<Outcome>;
  /** the pack and all its parts */
  ids: readonly string[];
}
const jobs = new Map<string, Job>();
const idsOf = (p: Pack) => [p.id, ...(p.parts ?? [])];
const subs = new Set<() => void>();
function set(change: Partial<Downloads>) {
  now = { ...now, ...change };
  subs.forEach((f) => f());
}
const share = (id: string, part: number | null) => {
  const running = new Map(now.running);
  if (part === null) running.delete(id);
  else running.set(id, part);
  return running;
};
const changed = () => set({ revision: now.revision + 1 });

/** Exercise files, written only by an explicit download (the name is shared with the service worker). */
export const DATA_CACHE = 'algevia-data-v2';
/** Some browsers refuse the cache, for example in a private window. */
export async function canStore(): Promise<boolean> {
  try {
    await caches.open(DATA_CACHE);
    return true;
  } catch {
    return false;
  }
}
/** Size of everything in a cache. Known sizes are given by address; only the other entries are read. */
export async function cacheBytes(name: string, known: (cache: Cache) => Promise<ReadonlyMap<string, number>>) {
  const cache = await caches.open(name).catch(() => null);
  if (!cache) return 0;
  const sizes = await known(cache);
  let bytes = 0;
  for (const k of await cache.keys())
    bytes += sizes.get(k.url) ?? (await (await cache.match(k, { ignoreVary: true }))?.blob())?.size ?? 0;
  return bytes;
}
/** No room is known before the first byte is loaded, when the browser says how much it gives. */
async function roomFor(bytes: number): Promise<boolean> {
  const e = await navigator.storage?.estimate?.().catch(() => null);
  return !e?.quota || e.quota - (e.usage ?? 0) > bytes;
}
export function download(p: Pack, missing = p.bytes): Promise<Outcome> {
  const going = jobs.get(p.id);
  if (going) return going.end;
  const abort = new AbortController();
  const { signal } = abort;
  const before = removing;
  set({ running: share(p.id, 0) });
  const end = (async (): Promise<Outcome> => {
    try {
      await before;
      if (!(await canStore())) return 'none';
      if (!(await roomFor(missing))) return 'space';
      await p.store((done, total) => set({ running: share(p.id, total > 0 ? done / total : 0) }), signal);
      return 'done';
    } catch (e) {
      return outcomeOf(e, signal);
    } finally {
      jobs.delete(p.id);
      set({ running: share(p.id, null), revision: now.revision + 1 });
    }
  })();
  jobs.set(p.id, { abort, end, ids: idsOf(p) });
  return end;
}
export const stopDownload = (id: string) => jobs.get(id)?.abort.abort();
/** Removals run one after the other, and a download that is asked for meanwhile waits for them. */
let removing: Promise<unknown> = Promise.resolve();
/** Removes stored content. Every running download that contains some of it is stopped first, so none puts it back: that
 *  of a part, and that of a larger pack. */
export function removePack(p: Pack): Promise<void> {
  const ids = new Set(idsOf(p));
  const running = [...jobs.values()].filter((j) => j.ids.some((id) => ids.has(id)));
  for (const j of running) j.abort.abort();
  const before = removing;
  const end = (async () => {
    await before;
    for (const j of running) await j.end;
    await p.remove();
  })().finally(changed);
  removing = end.catch(() => undefined);
  return end;
}
/** Several packs as one download, one after the other. */
export function together(id: string, name: string, packs: readonly Pack[]): Pack {
  const bytes = packs.reduce((n, p) => n + p.bytes, 0);
  return {
    id,
    name,
    bytes,
    parts: packs.flatMap(idsOf),
    store: async (step, signal) => {
      let before = 0;
      for (const p of packs) {
        signal.throwIfAborted();
        await p.store((done, total) => step(before + (total > 0 ? (p.bytes * done) / total : 0), bytes), signal);
        before += p.bytes;
        changed();
      }
    },
    remove: async () => {
      for (const p of packs) await p.remove();
    },
  };
}
export const running = () => now.running;
export const useDownloads = (): Downloads =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    () => now,
  );
