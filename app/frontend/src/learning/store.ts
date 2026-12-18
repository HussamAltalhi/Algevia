// FB-07 (owner feedback, D-62): learning results are saved on this device first, in their own IndexedDB database
// "algevia-results" (one store, "sessions", keyPath "id"). It works without sign-in, without network and in builds
// without the cloud layer; nothing here sends data anywhere. When the owner has turned on cloud sync, the cloud layer
// registers a hook (setResultsSyncHook) and every local save or deletion is also queued to its durable outbox —
// the same opt-in, owner-only synchronisation as favourites and settings (src/cloud/results.ts).
// If IndexedDB is unavailable (private window, storage disabled) results are kept in memory for the open tab and
// the pages say so.
// Release A (D-63): version 2 adds the store "items" — small personal records the owner sets by hand (review marks:
// flag, postponement, removal from review; learning goals; Smart Practice settings). Everything else the mistake bank,
// the review schedule and mastery show is derived from the sessions, so nothing derivable is stored twice. Items stay on
// this device in Release A; Release B syncs them (generic personal-item entity).
import { useEffect, useState } from 'react';
import { summarize } from './scoring.ts';
import type { LearningSession } from './types.ts';

export const RESULTS_DB = 'algevia-results';
const VERSION = 2;
const STORE = 'sessions';
const ITEMS = 'items';

let connection: Promise<IDBDatabase> | null = null;
let memoryOnly = false;
const memory = new Map<string, LearningSession>();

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
    };
    r.onsuccess = () => {
      const db = r.result;
      db.onversionchange = () => {
        db.close();
        connection = null;
      };
      resolve(db);
    };
    r.onerror = () => reject(r.error ?? new Error('IndexedDB unavailable'));
  }).catch((e: unknown) => {
    connection = null;
    memoryOnly = true;
    throw e;
  });
  return connection;
}

/** Reading never creates the database: until the first result is saved, reads see an empty history. */
let exists = false;
async function stored(): Promise<boolean> {
  if (exists || connection) return true;
  try {
    if (typeof indexedDB === 'undefined') return false;
    if (typeof indexedDB.databases !== 'function') return true;
    exists = (await indexedDB.databases()).some((d) => d.name === RESULTS_DB);
    return exists;
  } catch {
    return true;
  }
}

async function run<T>(
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
  store: string = STORE,
): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const rq = fn(t.objectStore(store));
    t.oncomplete = () => resolve(rq.result);
    t.onerror = () => reject(t.error ?? rq.error ?? new Error('transaction failed'));
    t.onabort = () => reject(t.error ?? new Error('transaction aborted'));
  });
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

// ---------- sync hook (registered by the cloud layer only while the owner's sync is on)

export type SyncHook = {
  saved: (s: LearningSession) => void | Promise<void>;
  deleted: (id: string, at: number) => void | Promise<void>;
  /** Release B (D-63): a personal item was written or deleted on this device */
  itemSaved?: (item: PersonalItem) => void | Promise<void>;
  itemDeleted?: (id: string, kind: string) => void | Promise<void>;
};
let hook: SyncHook | null = null;
export const setResultsSyncHook = (h: SyncHook | null) => void (hook = h);

// ---------- API

export const resultsMemoryOnly = () => memoryOnly;

/** Save (insert or update) a session; the summary is always recomputed from its items. Completed sessions are
 * final: a later save of a completed session id is ignored, so history is never overwritten. */
export async function saveSession(s: LearningSession, opts: { remote?: boolean } = {}): Promise<LearningSession> {
  const full: LearningSession = { ...s, summary: summarize(s) };
  const prev = await getSession(s.id);
  if (prev?.status === 'completed' && !opts.remote) return prev;
  if (prev?.status === 'completed' && opts.remote && full.status !== 'completed') return prev;
  try {
    if (memoryOnly) throw new Error('memory');
    await run('readwrite', (st) => st.put(full));
  } catch {
    memoryOnly = true;
    memory.set(full.id, full);
  }
  changed();
  if (!opts.remote) await hook?.saved(full);
  return full;
}

export async function getSession(id: string): Promise<LearningSession | undefined> {
  if (memoryOnly || !(await stored())) return memory.get(id);
  try {
    return await run('readonly', (st) => st.get(id) as IDBRequest<LearningSession | undefined>);
  } catch {
    return memory.get(id);
  }
}

/** Every session, newest first. */
export async function listSessions(): Promise<LearningSession[]> {
  let all: LearningSession[];
  if (memoryOnly || !(await stored())) all = [...memory.values()];
  else
    try {
      all = await run('readonly', (st) => st.getAll() as IDBRequest<LearningSession[]>);
    } catch {
      all = [...memory.values()];
    }
  return all.sort((a, b) => b.startedAt - a.startedAt || (a.id < b.id ? 1 : -1));
}

export async function deleteSession(id: string, opts: { remote?: boolean } = {}): Promise<void> {
  memory.delete(id);
  if (!memoryOnly && (await stored()))
    try {
      await run('readwrite', (st) => st.delete(id));
    } catch {
      /* memory copy already gone */
    }
  changed();
  if (!opts.remote) await hook?.deleted(id, Date.now());
}

/** Removes every result on this device only (synced copies stay in the owner's account). */
export async function clearLocalResults(): Promise<void> {
  memory.clear();
  if (!memoryOnly && (await stored()))
    try {
      await run('readwrite', (st) => st.clear());
    } catch {
      /* nothing stored */
    }
  changed();
}

/** All sessions, kept current while mounted (null while loading). */
export function useSessions(): LearningSession[] | null {
  const [list, setList] = useState<LearningSession[] | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      void listSessions().then((l) => {
        if (alive) setList(l);
      });
    load();
    const off = subscribeResults(load);
    return () => {
      alive = false;
      off();
    };
  }, []);
  return list;
}

// ---------- personal items (Release A, D-63): review marks, goals, Smart Practice settings

export interface PersonalItem<T = unknown> {
  /** "<kind>:<key>", e.g. "review:C04-L3-000123|<fingerprint>", "goals", "smart" */
  id: string;
  kind: string;
  updatedAt: number;
  data: T;
}
const itemMemory = new Map<string, PersonalItem>();

export async function listItems(kind?: string): Promise<PersonalItem[]> {
  let all: PersonalItem[];
  if (memoryOnly || !(await stored())) all = [...itemMemory.values()];
  else
    try {
      all = await run('readonly', (st) => st.getAll() as IDBRequest<PersonalItem[]>, ITEMS);
    } catch {
      all = [...itemMemory.values()];
    }
  return kind ? all.filter((i) => i.kind === kind) : all;
}

export async function getItem<T>(id: string): Promise<PersonalItem<T> | undefined> {
  return (await listItems()).find((i) => i.id === id) as PersonalItem<T> | undefined;
}

/** Writes an item; `remote` marks one received from the account (never sent back). */
export async function putItem<T>(item: PersonalItem<T>, opts: { remote?: boolean } = {}): Promise<void> {
  try {
    if (memoryOnly) throw new Error('memory');
    await run('readwrite', (st) => st.put(item), ITEMS);
  } catch {
    memoryOnly = true;
    itemMemory.set(item.id, item);
  }
  changed();
  if (!opts.remote) await hook?.itemSaved?.(item as PersonalItem);
}

export async function deleteItem(id: string, opts: { remote?: boolean } = {}): Promise<void> {
  const kind = (await getItem(id))?.kind;
  itemMemory.delete(id);
  if (!memoryOnly && (await stored()))
    try {
      await run('readwrite', (st) => st.delete(id), ITEMS);
    } catch {
      /* memory copy already gone */
    }
  changed();
  if (!opts.remote && kind) await hook?.itemDeleted?.(id, kind);
}

/** Personal items (optionally of one kind), kept current while mounted (null while loading). */
export function useItems(kind?: string): PersonalItem[] | null {
  const [list, setList] = useState<PersonalItem[] | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      void listItems(kind).then((l) => {
        if (alive) setList(l);
      });
    load();
    const off = subscribeResults(load);
    return () => {
      alive = false;
      off();
    };
  }, [kind]);
  return list;
}
