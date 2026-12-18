// O-09 / CL-004: starts the sync engine for this tab. Imported (lazily) by App only in a build with an API origin and
// only after the owner turned cloud sign-in on; a default build contains none of this.
// Triggers (docs/cloud/OFFLINE_SYNC.md §5): app start, regained connectivity, a sign-in or sign-out (D-56), 30 s after
// the last local change, every 5 minutes while the page is visible, and "Sync now". Nothing runs while the app is closed.
import { reloadPersonalFromStorage, subscribeFavorites, subscribeSettings } from '../settings/store.ts';
import { setResultsSyncHook } from '../learning/store.ts';
import { pruneTrash } from './local.ts';
import { onSessionChange } from './session.ts';
import { itemDeleted, localChanged, onBroadcast, refreshCounts, runSync, schedule, sessionDeleted } from './sync.ts';

const VISIBLE_INTERVAL_MS = 5 * 60_000;
let started = false;

export function startSync(): void {
  if (started) return;
  started = true;
  let debounce: ReturnType<typeof setTimeout> | null = null;
  const changed = () => {
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(() => void localChanged(), 400);
  };
  subscribeFavorites(changed);
  subscribeSettings(changed);
  // D-62: a saved learning session is picked up by the next mirror (only when the owner chose to sync results);
  // a deletion in Results History is queued as a deletion of the account's copy. Never blocks the save itself.
  setResultsSyncHook({
    saved: () => changed(),
    deleted: (id) => void sessionDeleted(id).catch(() => undefined),
    // Release B: personal items the same way (only when the owner chose to sync them)
    itemSaved: () => changed(),
    itemDeleted: (id, kind) => void itemDeleted(id, kind).catch(() => undefined),
  });
  // another tab wrote LocalStorage or finished a sync: re-read, so this tab never writes back a stale list
  window.addEventListener('storage', (e) => {
    if (e.key === null || e.key.startsWith('algevia:v2:')) reloadPersonalFromStorage();
  });
  onBroadcast(() => {
    reloadPersonalFromStorage();
    void refreshCounts();
  });
  addEventListener('online', () => schedule(500, 'online'));
  // a sign-in or sign-out in this tab or another one: sync now (or report "Sign in to sync" at once)
  onSessionChange(() => schedule(0, 'session'));
  addEventListener('offline', () => void refreshCounts());
  setInterval(() => {
    if (document.visibilityState === 'visible') void runSync('interval');
  }, VISIBLE_INTERVAL_MS);
  void pruneTrash().catch(() => undefined);
  void refreshCounts().then(() => runSync('start'));
}
