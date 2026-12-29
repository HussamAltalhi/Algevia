// FB-07 (owner feedback, D-62): learning results are saved on this device first, in their own IndexedDB database
// "algevia-results" (one store, "sessions", keyPath "id"). It works without sign-in, without network and in builds
// without the cloud layer; nothing here sends data anywhere. When the owner has turned on cloud sync, the cloud layer
// registers a hook (setResultsSyncHook) and every local save or deletion is also queued to its durable outbox —
// the same opt-in, owner-only synchronisation as favourites and settings (src/cloud/sync.ts).
// Release A (D-63): version 2 adds the store "items" — small personal records the owner sets by hand (review marks:
// flag, postponement, removal from review; learning goals; Smart Practice settings). Everything else the mistake bank,
// the review schedule and mastery show is derived from the sessions, so nothing derivable is stored twice. Items stay on
// this device in Release A; Release B syncs them (generic personal-item entity).
// Algevia 3.5.1 (D-80): version 3 adds the store "play": the exact puzzle and the detailed play state (pencil marks,
// found words, tile arrangement, …) of an unfinished puzzle session, keyed by the session id (learning/puzzleplay.ts). It
// is never passed to the sync hook. Since Release Z (G06, D-89) the owner can choose, as a separate consent, to continue
// unfinished puzzles on other devices; the cloud layer then reads and replaces them through listPuzzles, replacePuzzle
// and addAwayTime below, which compare before they write (docs/cloud/OFFLINE_SYNC.md §18).
//
// When the browser does not store something (storage full, IndexedDB not available), exactly that record stays in the
// memory of this tab and lies over what is stored in everything the tab reads. The app says so in its frame (useUnsaved),
// and every later write, a return to the tab and "Try again" store it. Notes, imports and kept puzzles are `strict`: they
// report the failure to their caller instead, which still has the text or the file (Release Z, docs/ASSESSMENT.md §5).
import { useMemo, useState, useSyncExternalStore } from 'react';
import { isCustom } from './custom.ts';
import { summarize } from './scoring.ts';
import { endRank, isOpenPuzzle, type LearningSession } from './types.ts';

export const RESULTS_DB = 'algevia-results';
const VERSION = 3;
const STORE = 'sessions';
const ITEMS = 'items';
const PLAY = 'play';

/** Without IndexedDB (unit tests) memory is the store. */
const inMemory = () => typeof indexedDB === 'undefined';

let connection: Promise<IDBDatabase> | null = null;
/** When the database refused to open: pages that read do not ask again for a moment. */
let refusedAt: number | null = null;
const REFUSED_MS = 5_000;

function open(): Promise<IDBDatabase> {
  if (connection) return connection;
  connection = new Promise<IDBDatabase>((resolve, reject) => {
    let r: IDBOpenDBRequest;
    try {
      r = indexedDB.open(RESULTS_DB, VERSION);
    } catch (e) {
      reject(e instanceof Error ? e : new Error(String(e)));
      return;
    }
    r.onupgradeneeded = (e) => {
      // non-destructive: version 1 databases keep their sessions and gain the items store
      if (e.oldVersion < 1) {
        const s = r.result.createObjectStore(STORE, { keyPath: 'id' });
        s.createIndex('startedAt', 'startedAt', { unique: false });
      }
      if (e.oldVersion < 2) r.result.createObjectStore(ITEMS, { keyPath: 'id' });
      // 3.5.1: additive, nothing existing is touched
      if (e.oldVersion < 3) r.result.createObjectStore(PLAY, { keyPath: 'id' });
    };
    r.onsuccess = () => {
      const db = r.result;
      db.onversionchange = () => {
        db.close();
        connection = null;
      };
      db.onclose = () => {
        connection = null; // the browser closed it, for example because the site's data was deleted
      };
      refusedAt = null;
      resolve(db);
    };
    r.onerror = () => reject(r.error ?? new Error('IndexedDB unavailable'));
  }).catch((e: unknown) => {
    connection = null;
    refusedAt = Date.now();
    throw e;
  });
  return connection;
}

/** Reading never creates the database: until the first result is saved, reads see an empty history. */
let exists = false;
async function stored(): Promise<boolean> {
  if (exists || connection) return true;
  try {
    if (inMemory()) return false;
    if (typeof indexedDB.databases !== 'function') return true;
    exists = (await indexedDB.databases()).some((d) => d.name === RESULTS_DB);
    return exists;
  } catch {
    return true;
  }
}

const rq = <T>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error('request failed'));
  });
type Stores = (name: string) => IDBObjectStore;
/** Several requests in one transaction: all of them, or none. `body` waits for IndexedDB requests only. `durable`: it is on
 *  the disk when this returns. A write is ended at once instead of a turn later, so it also counts when the page is closed
 *  right after a click. */
async function atomic<T>(
  stores: string[],
  mode: IDBTransactionMode,
  body: (store: Stores) => Promise<T>,
  durable = false,
): Promise<T> {
  const begin = async () => (await open()).transaction(stores, mode, durable ? { durability: 'strict' } : undefined);
  let t: IDBTransaction;
  try {
    t = await begin();
  } catch (e) {
    if ((e as { name?: string } | null)?.name !== 'InvalidStateError') throw e;
    connection = null; // it was closed under this page: once more with a new one
    t = await begin();
  }
  const done = new Promise<void>((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error ?? new Error('transaction failed'));
    t.onabort = () => reject(t.error ?? new Error('transaction aborted'));
  });
  done.catch(() => undefined); // reported below
  let out: T;
  try {
    out = await body((name) => t.objectStore(name));
  } catch (e) {
    const why = t.error; // the browser ended it, for example because the storage is full
    try {
      t.abort();
    } catch {
      /* already over */
    }
    throw why ?? e;
  }
  if (mode === 'readwrite')
    try {
      t.commit();
    } catch {
      /* it is already over */
    }
  await done;
  return out;
}
/** What the pages read. It does not fail and does not create the database: what cannot be read is `empty`. */
async function read<T>(store: string, body: (s: IDBObjectStore) => IDBRequest<T>, empty: T): Promise<T> {
  if (!(await stored()) || (refusedAt !== null && Math.abs(Date.now() - refusedAt) < REFUSED_MS)) return empty;
  try {
    return await atomic([store], 'readonly', (s) => rq(body(s(store))));
  } catch {
    return empty;
  }
}

// ---------- change notification (pages re-read on change; other tabs via BroadcastChannel)

const listeners = new Set<() => void>();
let channel: BroadcastChannel | null = null;
try {
  channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('algevia-results') : null;
  if (channel) channel.onmessage = () => listeners.forEach((l) => l());
} catch {
  channel = null;
}
function changed() {
  listeners.forEach((l) => l());
  try {
    channel?.postMessage('changed');
  } catch {
    /* another tab simply refreshes later */
  }
}
export function subscribeResults(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

// ---------- what could not be stored (see the top of this file)

/** A deletion that could not be stored, and its time. */
interface Gone {
  gone: number;
}
type Unsaved<T> = Map<string, T | Gone>;
const unsaved = {
  sessions: new Map() as Unsaved<LearningSession>,
  play: new Map() as Unsaved<PlayRecord>,
  items: new Map() as Unsaved<PersonalItem>,
};
const isGone = (x: object | undefined): x is Gone => x !== undefined && 'gone' in x;
/** The record as this tab sees it, given the stored one. */
const seen = <T extends object>(over: Unsaved<T>, id: string, here: T | undefined): T | undefined => {
  const mine = over.get(id);
  return mine === undefined ? here : isGone(mine) ? undefined : mine;
};
const seenAll = <T extends { id: string }>(over: Unsaved<T>, here: T[]): T[] =>
  over.size === 0
    ? here
    : [...here.filter((x) => !over.has(x.id)), ...[...over.values()].filter((x): x is T => !isGone(x))];

/** How many results and personal records this tab holds that are not stored. */
export const unsavedCount = (): number => unsaved.sessions.size + unsaved.items.size;
export const useUnsaved = (): number => useSyncExternalStore(subscribeResults, unsavedCount, () => 0);
export const isUnsaved = (id: string): boolean => unsaved.sessions.has(id) || unsaved.items.has(id);

let trying: Promise<number> | null = null;
/** Tries to store it again. The result is how much is left. */
export function saveAgain(): Promise<number> {
  trying ??= (unsavedCount() > 0 && !inMemory() ? again() : Promise.resolve(unsavedCount())).finally(
    () => (trying = null),
  );
  return trying;
}
async function again(): Promise<number> {
  const before = unsavedCount();
  // (perhaps the account could not be told of a deletion either, so it is told again)
  const told = async (id: string, gone: number) => {
    await announce(id, gone);
    hook?.deleted();
  };
  for (const [id, mine] of [...unsaved.sessions]) {
    const play = unsaved.play.get(id);
    try {
      await atomic([STORE, PLAY], 'readwrite', async (store) => {
        const here = (await rq(store(STORE).get(id))) as LearningSession | undefined;
        if (isGone(mine)) {
          if (!here || here.updatedAt <= mine.gone) drop(store, id);
          return;
        }
        // another tab may have gone on: of two unfinished states the later one stays
        const open = here && here.status !== 'completed' && mine.status !== 'completed';
        const next = open && here.updatedAt > mine.updatedAt ? null : savedOver(here, mine);
        if (next) putSession(store, next, isGone(play) ? undefined : play);
      });
      if (unsaved.sessions.get(id) !== mine) continue; // changed meanwhile: its own save decides
      unsaved.sessions.delete(id);
      unsaved.play.delete(id);
      if (isGone(mine)) await told(id, mine.gone);
    } catch {
      /* it stays */
    }
  }
  if (unsaved.items.size > 0) {
    // loaded only now: records of learning progress are joined with what another tab stored meanwhile
    const join = await import('./itemmerge.ts').then(
      (m) => m.joinItem,
      () => null,
    );
    for (const [id, mine] of join ? [...unsaved.items] : [])
      try {
        await atomic([ITEMS], 'readwrite', async (store) => {
          const here = (await rq(store(ITEMS).get(id))) as PersonalItem | undefined;
          if (isGone(mine)) {
            if (here && here.updatedAt <= mine.gone) store(ITEMS).delete(id);
            return;
          }
          const next = join!(here, mine);
          if (next !== here) store(ITEMS).put({ ...next, updatedAt: Math.max(next.updatedAt, after(here)) });
        });
        if (unsaved.items.get(id) !== mine) continue;
        unsaved.items.delete(id);
        if (isGone(mine)) await told(id, mine.gone);
      } catch {
        /* it stays */
      }
  }
  if (unsavedCount() !== before) changed();
  return unsavedCount();
}
/** Something was stored, or the tab is looked at again: perhaps the rest can be stored now. */
const tryRest = () => {
  if (unsavedCount() > 0) void saveAgain();
};
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') tryRest();
  });

// ---------- sync hook (registered by the cloud layer only while the owner's sync is on)

export type SyncHook = {
  saved: (s: LearningSession) => void | Promise<void>;
  /** Release B (D-63): a personal item was written on this device */
  itemSaved?: (item: PersonalItem) => void | Promise<void>;
  /** The owner deletes a session or an item: this is remembered before it is gone, because the page can be closed any moment */
  deleting: (id: string, at: number) => Promise<void>;
  /** and now it is gone */
  deleted: () => void;
};
let hook: SyncHook | null = null;
export const setResultsSyncHook = (h: SyncHook | null) => void (hook = h);
/** A deletion waits a second at most to be remembered. */
const announce = async (id: string, at: number): Promise<void> => {
  if (hook) await Promise.race([hook.deleting(id, at), new Promise((r) => setTimeout(r, 1000))]).catch(() => undefined);
};

// ---------- API

/** The least time of a change that follows `prev`: a clock can be behind, and a change is never older than what it changes. */
const after = (prev: { updatedAt: number } | undefined) => (prev ? prev.updatedAt + 1 : 0);

/**
 * What a save writes over the stored session (null: the stored one stays). The summary is always recomputed from the
 * items. Completed sessions are final: a later save of a completed session id is ignored, so history is never overwritten.
 * Release Z: the one exception is a better end of the same puzzle (types.ts, endRank): it was only closed in one place and
 * solved in another. Active time of other devices that was added while a page had the puzzle open is not lost with the
 * page's own count (`cloud.added`), unless the page continues another line; an ended puzzle keeps no such bookkeeping.
 * `remote`: it comes from the account, which decides between two ends of the same rank.
 */
export function savedOver(
  prev: LearningSession | undefined,
  s: LearningSession,
  remote = false,
): LearningSession | null {
  if (prev?.status === 'completed' && endRank(s) < endRank(prev) + (remote ? 0 : 1)) return null;
  if (remote && prev && prev.status !== 'completed') {
    // it never replaces an unfinished puzzle: src/cloud/puzzles.ts compares the two first
    if (isOpenPuzzle(prev)) return null;
    if (s.status !== 'completed' && prev.updatedAt > s.updatedAt) return null;
  }
  const full: LearningSession = { ...s, summary: summarize(s) };
  if (!remote) full.updatedAt = Math.max(s.updatedAt, after(prev));
  if (!remote && prev?.cloud && prev.cloud.line === (s.cloud?.line ?? 0)) {
    const gain = prev.cloud.added - (s.cloud?.added ?? 0);
    if (gain > 0) {
      full.activeMs += gain;
      full.items = full.items.map((i) => ({ ...i, activeMs: i.activeMs + gain }));
    }
    full.cloud = prev.cloud;
  }
  if (full.status !== 'active') delete full.cloud;
  return full;
}

/** A session that is over has no play record. */
function putSession(store: Stores, s: LearningSession, play: PlayRecord | undefined): void {
  store(STORE).put(s);
  if (s.status !== 'active') store(PLAY).delete(s.id);
  else if (play) store(PLAY).put(play);
}
function drop(store: Stores, id: string): void {
  store(STORE).delete(id);
  store(PLAY).delete(id);
}

/** Save (insert or update) a session, in one transaction with the play record of an unfinished puzzle (`play`). */
export async function saveSession(
  s: LearningSession,
  opts: { play?: PlayRecord; strict?: boolean } = {},
): Promise<LearningSession> {
  let here: LearningSession | undefined; // as far as it can be read
  /** what this tab knows about it: its own last state, unless another tab finished it */
  const known = () => {
    const mine = unsaved.sessions.get(s.id);
    return mine === undefined ? here : isGone(mine) ? undefined : (savedOver(here, mine) ?? here);
  };
  let next: LearningSession | null;
  try {
    next = await atomic(
      [STORE, PLAY],
      'readwrite',
      async (store) => {
        here = (await rq(store(STORE).get(s.id))) as LearningSession | undefined;
        const full = savedOver(known(), s);
        const play = opts.play ?? unsaved.play.get(s.id);
        if (full) putSession(store, full, isGone(play) ? undefined : play);
        return full;
      },
      opts.strict,
    );
    if (next) {
      unsaved.sessions.delete(s.id);
      unsaved.play.delete(s.id);
    }
  } catch (e) {
    if (opts.strict && !inMemory()) throw e;
    next = savedOver(known(), s);
    if (next) {
      unsaved.sessions.set(next.id, next);
      if (next.status !== 'active') unsaved.play.set(next.id, { gone: next.updatedAt });
      else if (opts.play) unsaved.play.set(next.id, opts.play);
    }
  }
  if (!next) return known()!;
  changed();
  // the result of a puzzle of the owner's own stays on this device, like the puzzle itself (D-88)
  if (!isCustom(next)) await hook?.saved(next);
  if (!isUnsaved(next.id)) tryRest();
  return next;
}

export const getSession = async (id: string): Promise<LearningSession | undefined> =>
  seen(unsaved.sessions, id, await read(STORE, (s) => s.get(id) as IDBRequest<LearningSession | undefined>, undefined));

/** Every session, newest first. */
export async function listSessions(): Promise<LearningSession[]> {
  const all = seenAll(unsaved.sessions, await read(STORE, (s) => s.getAll() as IDBRequest<LearningSession[]>, []));
  return all.sort((a, b) => b.startedAt - a.startedAt || (a.id < b.id ? 1 : -1));
}

export async function deleteSession(id: string): Promise<void> {
  const gone = Date.now();
  await announce(id, gone);
  unsaved.sessions.delete(id);
  unsaved.play.delete(id);
  if (await stored())
    try {
      await atomic([STORE, PLAY], 'readwrite', (store) => Promise.resolve(drop(store, id)));
    } catch {
      unsaved.sessions.set(id, { gone });
      unsaved.play.set(id, { gone });
    }
  changed();
  hook?.deleted();
}

// ---------- puzzle play state (3.5.1, D-80), keyed by the session id; written by saveSession

export interface PlayRecord<P = unknown, S = unknown> {
  /** the session id */
  id: string;
  schema: number;
  kind: string;
  puzzleId: string;
  updatedAt: number;
  /** the generated puzzle itself, so resuming never depends on regenerating it */
  puzzle: P;
  /** the puzzle-specific play state (learning/puzzleplay.ts) */
  state: S;
}

export const getPlay = async (id: string): Promise<PlayRecord | undefined> =>
  seen(unsaved.play, id, await read(PLAY, (s) => s.get(id) as IDBRequest<PlayRecord | undefined>, undefined));

/** The ids of the sessions that have a stored play state. */
export async function listPlayIds(): Promise<Set<string>> {
  const ids = new Set((await read(PLAY, (s) => s.getAllKeys(), [])).map(String));
  for (const [id, p] of unsaved.play)
    if (isGone(p)) ids.delete(id);
    else ids.add(id);
  return ids;
}

// ---------- unfinished puzzles as the cloud layer sees them (Release Z, G06): only what is stored, and a failure to read
// it is reported

export interface StoredPuzzle {
  session: LearningSession;
  play: PlayRecord | null;
}
const isPuzzle = (s: LearningSession | undefined): s is LearningSession => s?.mode === 'play' && Array.isArray(s.items);

/** Every puzzle session, each with its play record if it has one, read in one transaction. */
export async function listPuzzles(): Promise<StoredPuzzle[]> {
  if (!(await stored())) return [];
  return atomic([STORE, PLAY], 'readonly', async (store) => {
    const all = rq(store(STORE).getAll()) as Promise<LearningSession[]>;
    const play = rq(store(PLAY).getAll()) as Promise<PlayRecord[]>;
    const found = (await all).filter(isPuzzle);
    const records = new Map((await play).map((r) => [r.id, r]));
    return found.map((session) => ({ session, play: records.get(session.id) ?? null }));
  });
}

export async function getPuzzle(id: string): Promise<StoredPuzzle | null> {
  if (!(await stored())) return null;
  return atomic([STORE, PLAY], 'readonly', async (store) => {
    const one = rq(store(STORE).get(id)) as Promise<LearningSession | undefined>;
    const play = rq(store(PLAY).get(id)) as Promise<PlayRecord | undefined>;
    const [session, record] = [await one, await play];
    return isPuzzle(session) ? { session, play: record ?? null } : null;
  });
}

/** The stored puzzle is still the one that was read: every save of a page changes one of these. */
const unchanged = (now: StoredPuzzle | null, was: StoredPuzzle | null) =>
  now === null || was === null
    ? now === was
    : now.session.status === was.session.status &&
      now.session.updatedAt === was.session.updatedAt &&
      now.session.activeMs === was.session.activeMs &&
      (now.session.cloud?.line ?? 0) === (was.session.cloud?.line ?? 0) &&
      now.play?.updatedAt === was.play?.updatedAt;

/** Changes a stored puzzle in one transaction. `f` gets what is stored and returns what replaces it (null: remove it), or
 *  undefined to leave it alone; the result says whether it was changed. */
async function changePuzzle(
  id: string,
  f: (now: StoredPuzzle | null) => StoredPuzzle | null | undefined,
): Promise<boolean> {
  const done = await atomic(
    [STORE, PLAY],
    'readwrite',
    async (store) => {
      const session = (await rq(store(STORE).get(id))) as LearningSession | undefined;
      const play = (await rq(store(PLAY).get(id))) as PlayRecord | undefined;
      const next = f(session ? { session, play: play ?? null } : null);
      if (next === undefined) return false;
      if (next) store(STORE).put({ ...next.session, summary: summarize(next.session) });
      else store(STORE).delete(id);
      if (next?.play) store(PLAY).put(next.play);
      else store(PLAY).delete(id);
      return true;
    },
    true,
  );
  if (done) changed();
  return done;
}

/** Compare and swap: replaces (or removes) an unfinished puzzle only while it is the one that was read. A completed one is
 *  never replaced. */
export const replacePuzzle = (id: string, was: StoredPuzzle | null, next: StoredPuzzle | null): Promise<boolean> =>
  changePuzzle(id, (now) => (now?.session.status !== 'completed' && unchanged(now, was) ? next : undefined));

/** Active time of other devices: `add` ms more, after which they have spent `times`. */
export interface AwayTime {
  add: number;
  times: Record<string, number>;
}
/** Adds active time of other devices to an unfinished puzzle while its bookkeeping is the one that was `seen`. A page may
 *  have saved the puzzle meanwhile: its board and its own time stay. */
export const addAwayTime = (id: string, was: LearningSession, away: AwayTime): Promise<boolean> =>
  changePuzzle(id, (now) => withAwayTime(now, was, away));

export function withAwayTime(now: StoredPuzzle | null, was: LearningSession, away: AwayTime): StoredPuzzle | undefined {
  const s = now?.session;
  const known = (x: LearningSession) => JSON.stringify(x.cloud ?? null);
  if (!now || s?.status !== 'active' || known(s) !== known(was)) return undefined;
  return {
    ...now,
    session: {
      ...s,
      activeMs: s.activeMs + away.add,
      items: s.items.map((i) => ({ ...i, activeMs: i.activeMs + away.add })),
      cloud: { line: s.cloud?.line ?? 0, added: (s.cloud?.added ?? 0) + away.add, times: away.times },
    },
  };
}

// ---------- personal items (Release A, D-63): review marks, goals, Smart Practice settings

export interface PersonalItem<T = unknown> {
  /** "<kind>:<key>", e.g. "review:C04-L3-000123|<fingerprint>", "goals", "smart" */
  id: string;
  kind: string;
  updatedAt: number;
  data: T;
}

export async function listItems(kind?: string): Promise<PersonalItem[]> {
  const all = seenAll(unsaved.items, await read(ITEMS, (s) => s.getAll() as IDBRequest<PersonalItem[]>, []));
  return kind ? all.filter((i) => i.kind === kind) : all;
}

export const getItem = async <T>(id: string): Promise<PersonalItem<T> | undefined> =>
  seen(unsaved.items, id, await read(ITEMS, (s) => s.get(id) as IDBRequest<PersonalItem | undefined>, undefined)) as
    PersonalItem<T> | undefined;

/** Changes an item in the transaction that reads it, so that nothing another tab or the account wrote meanwhile is lost.
 *  `f` gets its data (undefined: there is none) and returns the new data, or undefined to leave everything as it is; it
 *  may be called twice. The result is what is stored now. */
export async function changeItem<T>(
  id: string,
  kind: string,
  f: (data: unknown) => T | undefined,
  opts: { at?: number; strict?: boolean } = {},
): Promise<PersonalItem<T> | undefined> {
  const at = opts.at ?? Date.now();
  let here: PersonalItem | undefined; // as far as it can be read
  const made = (): PersonalItem<T> | undefined => {
    const prev = seen(unsaved.items, id, here);
    const data = f(prev?.data);
    return data === undefined ? undefined : { id, kind, updatedAt: Math.max(at, after(prev)), data };
  };
  let next: PersonalItem<T> | undefined;
  try {
    next = await atomic(
      [ITEMS],
      'readwrite',
      async (store) => {
        here = (await rq(store(ITEMS).get(id))) as PersonalItem | undefined;
        const item = made();
        if (item) store(ITEMS).put(item);
        return item;
      },
      opts.strict,
    );
    if (next) unsaved.items.delete(id);
  } catch (e) {
    if (opts.strict && !inMemory()) throw e;
    next = made();
    if (next) unsaved.items.set(id, next);
  }
  if (!next) return undefined;
  changed();
  await hook?.itemSaved?.(next);
  if (!isUnsaved(id)) tryRest();
  return next;
}

/** Writes an item. */
export const putItem = async <T>(item: PersonalItem<T>, opts: { strict?: boolean } = {}): Promise<PersonalItem<T>> =>
  (await changeItem(item.id, item.kind, () => item.data, { ...opts, at: item.updatedAt }))!;

/** Several items in one transaction (an import), with the time they carry: all of them, or none and an error. `items` can
 *  be what to write given what is stored. */
export async function putItems(
  items: readonly PersonalItem[] | ((here: PersonalItem[]) => readonly PersonalItem[]),
): Promise<void> {
  const given = typeof items === 'function' ? items : () => items;
  let put: readonly PersonalItem[];
  if (inMemory()) {
    put = given(seenAll(unsaved.items, []));
    for (const i of put) unsaved.items.set(i.id, i);
  } else {
    put = await atomic(
      [ITEMS],
      'readwrite',
      async (store) => {
        const list = given(seenAll(unsaved.items, (await rq(store(ITEMS).getAll())) as PersonalItem[]));
        for (const i of list) store(ITEMS).put(i);
        return list;
      },
      true,
    );
    for (const i of put) unsaved.items.delete(i.id);
  }
  if (!put.length) return;
  changed();
  for (const i of put) await hook?.itemSaved?.(i);
}

export async function deleteItem(id: string): Promise<void> {
  const gone = Date.now();
  await announce(id, gone);
  unsaved.items.delete(id);
  if (await stored())
    try {
      await atomic([ITEMS], 'readwrite', (store) => Promise.resolve(void store(ITEMS).delete(id)));
    } catch {
      unsaved.items.set(id, { gone });
    }
  changed();
  hook?.deleted();
}

// ---------- what arrives from the account (Release Z; src/cloud/sync.ts)

export interface Received {
  id: string;
  doc: { item: PersonalItem } | { session: LearningSession } | { deleted: 'item' | 'session'; at: number };
}
/** Stores what arrived in one transaction: all of it, or none and an error. A deletion does not reach what was changed here
 *  after it. The result says whether this device now has something the account does not know. */
export async function receive(
  rows: readonly Received[],
  join: (here: PersonalItem | undefined, item: PersonalItem) => PersonalItem,
): Promise<boolean> {
  if (rows.every((r) => 'deleted' in r.doc) && !(await stored())) return false;
  const ahead = await atomic(
    [STORE, PLAY, ITEMS],
    'readwrite',
    async (store) => {
      let more = false;
      for (const { id, doc } of rows) {
        const items = 'item' in doc || ('deleted' in doc && doc.deleted === 'item');
        const here: unknown = await rq(store(items ? ITEMS : STORE).get(id));
        try {
          if ('item' in doc) {
            const next = join(here as PersonalItem | undefined, doc.item);
            if (next !== here) store(ITEMS).put(next);
            more ||= next.updatedAt > doc.item.updatedAt;
          } else if ('session' in doc) {
            const next = savedOver(here as LearningSession | undefined, doc.session, true);
            if (next) putSession(store, next, undefined);
            else more ||= !isOpenPuzzle(here as LearningSession);
          } else if (here) {
            // a puzzle that is still unfinished here is not the result that was deleted
            if (!items && isOpenPuzzle(here as LearningSession)) continue;
            if ((here as { updatedAt: number }).updatedAt > doc.at) more = true;
            else if (items) store(ITEMS).delete(id);
            else drop(store, id);
          }
        } catch {
          /* damaged: it cannot be shown either */
        }
      }
      return more;
    },
    true,
  );
  changed();
  return ahead;
}

// ---------- the same for React: one reading for all components that show it, repeated after a change

/** A value that is read once however many components use it (null while loading). A component that appears never starts
 *  with a value from before a change that was already made. */
function shared<T>(load: () => Promise<T>): () => T | null {
  const users = new Set<() => void>();
  let value: { reading: number; v: T } | null = null;
  let readings = 0; // begun so far
  let due = true; // something may have changed since the last one began
  let busy = false;
  let stop: (() => void) | null = null;
  const refresh = async () => {
    due = true;
    if (busy) return;
    busy = true;
    try {
      while (due && users.size > 0) {
        due = false;
        value = { reading: ++readings, v: await load() };
        users.forEach((u) => u());
      }
    } finally {
      busy = false;
    }
  };
  const subscribe = (u: () => void) => {
    users.add(u);
    if (!stop) {
      stop = subscribeResults(() => void refresh());
      void refresh();
    }
    return () => {
      users.delete(u);
      if (users.size > 0) return;
      stop?.();
      stop = null;
      due = true;
    };
  };
  return function useShared() {
    const got = useSyncExternalStore(
      subscribe,
      () => value,
      () => null,
    );
    const [least] = useState(() => (due ? readings + 1 : readings));
    return got && got.reading >= least ? got.v : null;
  };
}

/** All sessions, kept current while mounted (null while loading). */
export const useSessions = shared(listSessions);
/** The sessions and the ids of those with a stored play state. */
export const useSessionsWithPlay = shared(async () => {
  const [sessions, play] = await Promise.all([listSessions(), listPlayIds()]);
  return { sessions, play };
});
const useAllItems = shared(() => listItems());
/** Personal items (optionally of one kind). */
export function useItems(kind?: string): PersonalItem[] | null {
  const all = useAllItems();
  return useMemo(() => (kind && all ? all.filter((i) => i.kind === kind) : all), [all, kind]);
}
