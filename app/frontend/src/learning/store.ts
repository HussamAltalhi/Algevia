// FB-07 (owner feedback, D-62): learning results are saved on this device first, in their own IndexedDB database
// "algevia-results" (one store, "sessions", keyPath "id"). It works without sign-in, without network and in builds
// without the cloud layer; nothing here sends data anywhere. When the owner has turned on cloud sync, the cloud layer
// registers a hook (setResultsSyncHook) and every local save or deletion is also queued to its durable outbox —
// the same opt-in, owner-only synchronisation as favourites and settings (src/cloud/results.ts).
// If IndexedDB is unavailable (private window, storage disabled) results are kept in memory for the open tab and
// the pages say so.
import { useEffect, useState } from 'react';
import { summarize } from './scoring.ts';
import type { LearningSession } from './types.ts';

export const RESULTS_DB = 'algevia-results';
const VERSION = 1;
const STORE = 'sessions';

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
    r.onupgradeneeded = () => {
      const s = r.result.createObjectStore(STORE, { keyPath: 'id' });
      s.createIndex('startedAt', 'startedAt', { unique: false });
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

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const rq = fn(t.objectStore(STORE));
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
