import { hasDatabase } from './idb.ts';

/** One sync runner per browser: everything that changes the personal database for the account runs under this Web Lock. */
export async function withLock<T>(run: () => Promise<T>): Promise<T> {
  return navigator.locks ? (navigator.locks.request('algevia-sync', run) as Promise<T>) : run();
}

/** The same for work on data that exists: once "Delete this device's sync data" is done, nothing that waited for the lock
 *  creates the database again (the result is `gone` then). */
export const withData = <T>(run: () => Promise<T>, gone: T): Promise<T> =>
  withLock(async () => ((await hasDatabase()) ? run() : gone));
