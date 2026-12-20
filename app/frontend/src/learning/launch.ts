// A one-shot hand-over to the Mathematics page: "retry incorrect" (a practice batch) or "repeat test" (a new test
// session with the same exercises) from Results History; Smart Practice, mistake review and the Daily Challenge
// (a practice batch with its origin and reasons, Release A); "continue test" from Home (resume). Held in memory only;
// consumed once.
import type { Exercise } from '../core/types.ts';
import type { LearningSession, SessionOrigin, TestConfig } from './types.ts';

export interface Launch {
  activity: 'practice' | 'test';
  exercises: Exercise[];
  repeatOf?: string;
  config?: TestConfig;
  /** practice: where the batch came from, recorded in its session */
  origin?: SessionOrigin;
  /** test: resume this unfinished test session instead of starting one */
  resume?: string;
  /** Release N (D-76), practice: the paused session these exercises (its batch) continue */
  resumeSession?: LearningSession;
}
let pending: Launch | null = null;
export const setLaunch = (l: Launch) => void (pending = l);
export function takeLaunch(): Launch | null {
  const l = pending;
  pending = null;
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
let puzzle: PuzzleHandover | null = null;
export const setPuzzleResume = (h: PuzzleHandover) => void (puzzle = h);
/** The hand-over, if it is for one of `kinds` (it is then consumed; otherwise it stays for the right page). */
export function takePuzzleResume(kinds?: readonly string[]): PuzzleHandover | null {
  const h = puzzle;
  if (!h || (kinds && !kinds.includes(h.kind))) return null;
  puzzle = null;
  return h;
}
