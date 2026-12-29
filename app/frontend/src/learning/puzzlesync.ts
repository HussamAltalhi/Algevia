// Algevia 4.0 Release Z (G06, D-89): what the pages know about puzzles that the owner continues on several devices, and which
// puzzles are open. It belongs to the first load, so it is small and holds no cloud code: src/cloud/puzzles.ts fills it in
// while the owner's sync is on (docs/cloud/OFFLINE_SYNC.md §18).
import { useSyncExternalStore } from 'react';
import type { CopyReason, PuzzleInfo } from '../cloud/puzzle-rules.ts';
import type { LearningSession } from './types.ts';

/** A version of a puzzle that was not continued (kept for 30 days). */
export interface KeptPuzzle {
  id: string;
  session: LearningSession;
  why: CopyReason;
  at: number;
}
export interface PuzzleSync {
  /** the owner chose to continue unfinished puzzles on other devices */
  on: boolean;
  /** unfinished puzzles of this device by session id */
  info: ReadonlyMap<string, PuzzleInfo>;
  kept: readonly KeptPuzzle[];
  /** puzzles of the account that this version of the app cannot continue */
  unreadable: number;
  /** Continue one of two versions; the other one is kept. The result is the session to go on with (null: it is over), or
   *  "open": the puzzle is open in another tab, which has to be closed first. */
  choose(id: string, which: 'mine' | 'theirs'): Promise<LearningSession | null | 'open'>;
  /** Opens a kept version as a new attempt. */
  openKept(id: string): Promise<LearningSession | null>;
  deleteKept(id: string): Promise<void>;
  /** the puzzle was left or hidden, and its state is stored */
  left(): void;
}

let sync: PuzzleSync | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export function setPuzzleSync(s: PuzzleSync | null): void {
  sync = s;
  tell();
}
export const puzzleSync = () => sync;
export const usePuzzleSync = (): PuzzleSync | null => useSyncExternalStore(subscribe, puzzleSync);
/** The account has another version of this puzzle, and the owner says how to go on. */
export const needsChoice = (i: PuzzleInfo | undefined): boolean =>
  i?.state === 'newer' || i?.state === 'conflict' || i?.state === 'ended';

// ---------- open puzzles

const LOCK = 'algevia-puzzle:';
const open = new Map<string, () => Promise<void>>();
let openIds: readonly string[] = [];
const changed = () => {
  openIds = [...open.keys()];
  tell();
};

/** A page shows this unfinished puzzle: its board is not replaced under the player's hands, in any tab. `drop`: the page
 *  stores its state a last time and writes no more. The result ends it. */
export function holdPuzzle(id: string, drop: () => Promise<void>): () => void {
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  if (typeof navigator !== 'undefined')
    void navigator.locks?.request(LOCK + id, { mode: 'shared' }, () => held).catch(() => undefined);
  open.set(id, drop);
  changed();
  return () => {
    release();
    if (open.get(id) !== drop) return;
    open.delete(id);
    changed();
  };
}
/** The puzzles that are open in this tab. */
export const openHere = (): readonly string[] => openIds;
export const useOpenHere = (): readonly string[] => useSyncExternalStore(subscribe, openHere);
/** The puzzles that are open in any tab. */
export async function openPuzzles(): Promise<Set<string>> {
  const ids = new Set(open.keys());
  const locks = await navigator.locks?.query().catch(() => null);
  for (const l of locks?.held ?? []) if (l.name?.startsWith(LOCK)) ids.add(l.name.slice(LOCK.length));
  return ids;
}
/** Another tab shows this puzzle: it would go on with it, so it is not ended or replaced from here. */
export async function openElsewhere(id: string): Promise<boolean> {
  const locks = await navigator.locks?.query().catch(() => null);
  const pages = (locks?.held ?? []).filter((l) => l.name === LOCK + id).length;
  return pages > (open.has(id) ? 1 : 0);
}
export const dropPuzzle = async (id: string): Promise<void> => open.get(id)?.();
