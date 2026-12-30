// A one-shot hand-over to the Mathematics page: "retry incorrect" (a practice batch) or "repeat test" (a new test
// session with the same exercises) from Results History; Smart Practice, mistake review and the Daily Challenge
// (a practice batch with its origin and reasons, Release A); "continue test" from Home (resume). Held in memory only;
// consumed once.
// React may throw away a page it is still building and start again. A page therefore only looks at the hand-over while it
// renders, and it is cleared when the page stands (Release X: before, a test to continue was lost now and then).
import { useEffect, useState } from 'react';
import type { Exercise } from '../core/types.ts';
import type { LearningSession, SessionOrigin, TestConfig } from './types.ts';

export interface Launch {
  activity: 'practice' | 'test';
  exercises: Exercise[];
  repeatOf?: string;
  config?: TestConfig;
  /** Release X, exam: questions per section */
  counts?: number[];
  /** practice: where the batch came from, recorded in its session */
  origin?: SessionOrigin;
  /** test: resume this unfinished test session instead of starting one */
  resume?: string;
  /** Release N (D-76), practice: the paused session these exercises (its batch) continue */
  resumeSession?: LearningSession;
}
let pending: Launch | null = null;
export const setLaunch = (l: Launch) => void (pending = l);
export const peekLaunch = () => pending;
/** Clears this hand-over; one that was set later stays. */
export const clearLaunch = (l: Launch | null) => void (pending === l && (pending = null));
/** The hand-over for the page that opens now. */
export function useLaunch(): Launch | null {
  const [l] = useState(peekLaunch);
  useEffect(() => clearLaunch(l), [l]);
  return l;
}

/** Release N (D-76): a paused logic puzzle to continue on the Logic page (memory only, consumed once).
 *  3.5.1 (D-80): any puzzle. `session` = the paused session to continue (absent = open this exact puzzle as a new
 *  play, e.g. "Restart"); `puzzle` and `state` = its checked play record (learning/puzzleplay.ts), absent for the
 *  twelve logic boards, which resume from the session's `progress`. */
export interface PuzzleHandover {
  kind: string;
  session?: LearningSession;
  puzzle?: unknown;
  state?: unknown;
}
/** Release Y: what the new attempt at a restarted puzzle takes over from the one before: its place in a daily pack, and that
 *  answers were already shown (then it is a second attempt, docs/ASSESSMENT.md §33). */
export interface Restarted {
  /** the puzzle */
  id: string;
  origin?: SessionOrigin;
  again?: true;
}
let restarted: Restarted | null = null;
export const setRestarted = (r: Restarted) => void (restarted = r);
/** Taken once, and only by this very puzzle. */
export function takeRestarted(id: string): Restarted | null {
  const r = restarted;
  restarted = null;
  return r?.id === id ? r : null;
}
/** Release Z: the page that is shown starts again (another version of the puzzle on it is continued, or it is over). */
export const REOPEN = 'algevia:reopen';
export const reopenPage = () => void dispatchEvent(new Event(REOPEN));

let puzzle: PuzzleHandover | null = null;
export const setPuzzleResume = (h: PuzzleHandover) => void (puzzle = h);
/** The hand-over, if it is for one of `kinds`; otherwise it stays for the right page. */
export const peekPuzzleResume = (kinds: readonly string[]) => (puzzle && kinds.includes(puzzle.kind) ? puzzle : null);
export const clearPuzzleResume = (h: PuzzleHandover | null) => void (puzzle === h && (puzzle = null));
export function usePuzzleResume(kinds: readonly string[]): PuzzleHandover | null {
  const [h] = useState(() => peekPuzzleResume(kinds));
  useEffect(() => clearPuzzleResume(h), [h]);
  return h;
}
