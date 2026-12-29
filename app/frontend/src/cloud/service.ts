// O-09 / CL-004: starts the sync engine for this tab. Imported (lazily) by App only in a build with an API origin and
// only after the owner turned cloud sign-in on; a default build contains none of this.
// Triggers (docs/cloud/OFFLINE_SYNC.md §5): app start, regained connectivity, a sign-in or sign-out (D-56), 30 s after
// the last local change, every 5 minutes while the page is visible, and "Sync now". For unfinished puzzles (Release Z, D-89)
// also: a second after one is left, hidden or ended, two minutes after a move (at most), and when the page is looked at
// again. Nothing runs while the app is closed.
import { reloadPersonalFromStorage, subscribeFavorites, subscribeSettings } from '../settings/store.ts';
import { openHere } from '../learning/puzzlesync.ts';
import { setResultsSyncHook } from '../learning/store.ts';
import { isOpenPuzzle } from '../learning/types.ts';
import { hasDatabase } from './idb.ts';
import { pruneTrash } from './local.ts';
import { PLAY_INTERVAL_MS } from './puzzle-rules.ts';
import { onPuzzleWork, showPuzzles } from './puzzles.ts';
import { onSessionChange } from './session.ts';
import {
  deleted,
  deleting,
  localChanged,
  onBroadcast,
  puzzleCycle,
  puzzlesOn,
  refreshCounts,
  runSync,
  schedule,
} from './sync.ts';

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
  const soon = () => puzzleCycle(Date.now() + 1000);
  onPuzzleWork(soon);
  // the state shown beside an open puzzle follows its saves
  const showing = new Map<string, ReturnType<typeof setTimeout>>();
  const show = (id: string) => {
    clearTimeout(showing.get(id));
    showing.set(
      id,
      setTimeout(() => {
        showing.delete(id);
        void showPuzzles(puzzlesOn(), id).catch(() => undefined);
      }, 300),
    );
  };
  // D-62: a saved learning session is picked up by the next mirror (only when the owner chose to sync results);
  // a deletion in Results History is queued as a deletion of the account's copy. Never blocks the save itself.
  setResultsSyncHook({
    saved: (s) => {
      if (!isOpenPuzzle(s)) changed();
      if (s.mode !== 'play' || !puzzlesOn()) return;
      show(s.id);
      if (isOpenPuzzle(s)) puzzleCycle(Date.now() + PLAY_INTERVAL_MS);
      else soon();
    },
    // Release B: personal items the same way (only when the owner chose to sync them)
    itemSaved: () => changed(),
    deleting,
    deleted: () => void deleted().catch(() => undefined),
  });
  // another tab wrote LocalStorage or finished a sync: re-read, so this tab never writes back a stale list
  window.addEventListener('storage', (e) => {
    if (e.key === null || e.key.startsWith('algevia:v2:')) reloadPersonalFromStorage();
  });
  onBroadcast(() => {
    reloadPersonalFromStorage();
    void refreshCounts().then(() => showPuzzles(puzzlesOn()));
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') puzzleCycle(Date.now());
    else if (openHere().length > 0) soon();
  });
  addEventListener('online', () => schedule(500, 'online'));
  // a sign-in or sign-out in this tab or another one: sync now (or report "Sign in to sync" at once)
  onSessionChange(() => schedule(0, 'session'));
  addEventListener('offline', () => void refreshCounts());
  setInterval(() => {
    if (document.visibilityState === 'visible') void runSync('interval');
  }, VISIBLE_INTERVAL_MS);
  void hasDatabase()
    .then((has) => (has ? pruneTrash() : undefined))
    .catch(() => undefined);
  void refreshCounts()
    .then(() => showPuzzles(puzzlesOn()))
    .catch(() => undefined)
    .then(() => runSync('start'));
}
