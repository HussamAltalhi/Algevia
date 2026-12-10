// O-09 / CL-004: the opt-in IndexedDB database "algevia-personal" (docs/cloud/OFFLINE_SYNC.md §2). Plain IndexedDB API,
// no storage library. Created only after the owner turns cloud sign-in on; never touched otherwise.
//
// Versions (upgrades never delete or rewrite personal data):
//   1 (CL-003)  auth        session id, refresh token, a non-extractable ECDSA key pair — REMOVED by version 3
//   2 (CL-004)  records     one row per personal record: favourites and synced settings (keyPath "id")
//               outbox      queued mutations, key = ULID "seq" (creation order); index "record" (non-unique)
//               attention   rejected mutations, conflict and trash copies, unresolved favourites (keyPath "id")
//               meta        device id, epoch, checkpoint, sync state, last sync, owner binding (out-of-line keys)
//   3 (D-56)    deletes "auth": the owner's credential-storage policy keeps no credential on the device (the session
//               lives in the tab's memory, src/cloud/session.ts). The only deletion an upgrade makes; it removes
//               credentials, never personal data.
// No store holds a token or key; the personal-data export never holds one either.

export const DB_NAME = 'algevia-personal';
export const DB_VERSION = 3;
export type StoreName = 'records' | 'outbox' | 'attention' | 'meta';
export const PERSONAL_STORES: StoreName[] = ['records', 'outbox', 'attention', 'meta'];

export type StorageProblem = 'quota' | 'unavailable' | 'version' | 'aborted';
/** A local storage failure, reported to the owner (never swallowed like the LocalStorage settings store does). */
export class StorageError extends Error {
  readonly problem: StorageProblem;
  constructor(problem: StorageProblem, message: string = problem) {
    super(message);
    this.problem = problem;
  }
}

function classify(e: unknown): StorageError {
  if (e instanceof StorageError) return e;
  const name = e instanceof DOMException || e instanceof Error ? e.name : '';
  if (name === 'QuotaExceededError') return new StorageError('quota', 'storage is full');
  if (name === 'VersionError') return new StorageError('version', 'created by a newer version of Algevia');
  if (name === 'AbortError') return new StorageError('aborted', 'write aborted');
  return new StorageError('unavailable', name || 'IndexedDB unavailable');
}

/** Upgrade step for an old version → this one. Exported for the upgrade test's documentation only. */
export function upgrade(db: IDBDatabase, oldVersion: number): void {
  if (oldVersion < 2) {
    db.createObjectStore('records', { keyPath: 'id' });
    const outbox = db.createObjectStore('outbox', { keyPath: 'seq' });
    outbox.createIndex('record', 'record_id', { unique: false });
    db.createObjectStore('attention', { keyPath: 'id' });
    db.createObjectStore('meta');
  }
  // version 1 and 2 databases may still hold a CL-003 refresh token and device key: delete them (D-56)
  if (oldVersion < 3 && db.objectStoreNames.contains('auth')) db.deleteObjectStore('auth');
}

let connection: Promise<IDBDatabase> | null = null;

/** Opens (and upgrades) the database once per page; another tab's upgrade closes this connection cleanly. */
export function openPersonalDb(): Promise<IDBDatabase> {
  if (connection) return connection;
  connection = new Promise<IDBDatabase>((resolve, reject) => {
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (e) {
      reject(classify(e));
      return;
    }
    req.onupgradeneeded = (ev) => upgrade(req.result, ev.oldVersion);
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        connection = null;
      };
      db.onclose = () => {
        connection = null;
      };
      resolve(db);
    };
    req.onerror = () => reject(classify(req.error));
    req.onblocked = () => undefined; // another tab still has the old version open; it closes on versionchange
  }).catch((e: unknown) => {
    connection = null;
    throw classify(e);
  });
  return connection;
}

/** Closes this page's connection (before deleting the database). */
export async function closePersonalDb(): Promise<void> {
  const c = connection;
  connection = null;
  if (c) (await c.catch(() => null))?.close();
}

/** A request as a promise. Awaiting it inside a transaction body keeps the transaction alive. */
export function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/**
 * Runs `body` in one transaction over `stores`; read-write transactions use `durability: 'strict'`, so a resolved
 * write is on disk. Either every write in the body is committed or none (the transaction aborts on any error, and
 * on a throw from `body`). Inside `body` await only IndexedDB requests (`req`), never the network or timers.
 */
export async function transact<T>(
  stores: StoreName[],
  mode: IDBTransactionMode,
  body: (t: IDBTransaction) => Promise<T>,
): Promise<T> {
  const db = await openPersonalDb();
  let t: IDBTransaction;
  try {
    t = mode === 'readwrite' ? db.transaction(stores, mode, { durability: 'strict' }) : db.transaction(stores, mode);
  } catch (e) {
    connection = null; // e.g. closed by another tab's upgrade: retry once with a fresh connection
    const again = await openPersonalDb();
    try {
      t =
        mode === 'readwrite'
          ? again.transaction(stores, mode, { durability: 'strict' })
          : again.transaction(stores, mode);
    } catch {
      throw classify(e);
    }
  }
  const done = new Promise<void>((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = () => reject(classify(t.error));
    t.onabort = () => reject(classify(t.error ?? new DOMException('aborted', 'AbortError')));
  });
  let result: T;
  try {
    result = await body(t);
  } catch (e) {
    try {
      t.abort();
    } catch {
      /* already finished */
    }
    await done.catch(() => undefined);
    throw e instanceof StorageError ? e : e instanceof DOMException ? classify(e) : e;
  }
  await done;
  return result;
}

/**
 * Removes credentials a CL-003 or CL-004 build left on this device (D-56): when the database exists at an older
 * version it is opened once, which runs the upgrade that deletes the "auth" store. Never creates a database.
 */
export async function purgeLegacyCredentials(): Promise<void> {
  if (!('databases' in indexedDB)) return; // cannot tell without creating one: the next real open upgrades it
  const found = (await indexedDB.databases()).find((d) => d.name === DB_NAME);
  if (found && (found.version ?? DB_VERSION) < DB_VERSION) await openPersonalDb();
}

export async function hasDatabase(): Promise<boolean> {
  if (!('databases' in indexedDB)) return true; // cannot tell: assume yes (only reached after opt-in)
  return (await indexedDB.databases()).some((d) => d.name === DB_NAME);
}

export async function deleteDatabase(): Promise<void> {
  await closePersonalDb();
  await new Promise<void>((resolve) => {
    const r = indexedDB.deleteDatabase(DB_NAME);
    r.onsuccess = r.onerror = r.onblocked = () => resolve();
  });
}
