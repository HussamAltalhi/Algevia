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

/** Release N (D-76): a paused logic puzzle to continue on the Logic page (memory only, consumed once). */
let puzzle: LearningSession | null = null;
export const setPuzzleResume = (s: LearningSession) => void (puzzle = s);
export function takePuzzleResume(): LearningSession | null {
  const s = puzzle;
  puzzle = null;
  return s;
}
