// A one-shot hand-over from Results History to the Mathematics page: "retry incorrect" (a practice batch) or
// "repeat test" (a new test session with the same exercises). Held in memory only; consumed once.
import type { Exercise } from '../core/types.ts';
import type { TestConfig } from './types.ts';

export interface Launch {
  activity: 'practice' | 'test';
  exercises: Exercise[];
  repeatOf?: string;
  config?: TestConfig;
}
let pending: Launch | null = null;
export const setLaunch = (l: Launch) => void (pending = l);
export function takeLaunch(): Launch | null {
  const l = pending;
  pending = null;
  return l;
}
