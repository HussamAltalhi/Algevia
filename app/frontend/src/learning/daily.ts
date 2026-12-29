// Release A (D-63): daily learning — the Daily Challenge, learning goals and the optional study streak. All of it is
// derived from the sessions; only the goal settings are stored (a personal item, kind "goals"). Rules:
// docs/ASSESSMENT.md §14.
//   Daily Challenge: 5 published exercises chosen by the date alone (the same challenge on every device): categories
//     rotate through the 15 in registry order, 5 a day (all 15 every 3 days), levels 2, 3, 3, 4, 4. Offline without the
//     category downloaded, the exercise is generated in the browser from the same date seed instead. Done = every one
//     of the 5 answered (checked) in practice sessions started from the challenge of that date.
//   Goals (off by default): questions answered today (one per question per session, assisted included) and active
//     study minutes over the last 7 days (all activities).
//   Streak (off by default): consecutive days, ending today or yesterday, with at least one answered mathematics
//     question or one completed puzzle.
import type { Exercise } from '../core/types.ts';
import { CATEGORIES } from '../engines/math/registry.ts';
// The Daily Challenge rotates over the 15 baseline categories only (Release C, D-65): adding the extension categories
// would change the plan of every date already played.
import { pickExercises } from './adaptive.ts';
import { dayOf } from './metrics.ts';
import { addDays, collectEvents, DAY } from './review.ts';
import { isCustom } from './custom.ts';
import type { LearningSession, PuzzleItem } from './types.ts';

export const DAILY_LEVELS = [2, 3, 3, 4, 4] as const;
export const DAILY_SIZE = DAILY_LEVELS.length;

/** Local calendar date YYYY-MM-DD. */
export function dateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** Day number of a date key (days since 1970-01-01, independent of time zone). */
export const dayNumber = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY);
};

export function dailyPlan(date: string): { category: string; level: number }[] {
  const n = dayNumber(date);
  return DAILY_LEVELS.map((level, k) => ({
    category: CATEGORIES[(((n * DAILY_SIZE + k) % CATEGORIES.length) + CATEGORIES.length) % CATEGORIES.length].id,
    level,
  }));
}

export async function dailyExercises(date: string): Promise<Exercise[]> {
  const out: Exercise[] = [];
  for (const [k, s] of dailyPlan(date).entries()) {
    const got = await pickExercises(s.category, s.level, 1, `daily|${date}|${k}`, new Set(out.map((e) => e.id)));
    if (got[0]) out.push(got[0]);
  }
  return out;
}

export type DailyState = 'notStarted' | 'started' | 'done';
export function dailyStatus(sessions: LearningSession[], date: string): { state: DailyState; answered: number } {
  const answered = new Set<string>();
  let started = false;
  for (const s of sessions) {
    if (s.origin?.kind !== 'daily' || s.origin.date !== date || s.status === 'abandoned') continue;
    started = true;
    for (const it of s.items) if (it.kind === 'math' && it.attempts.length > 0) answered.add(it.ref.id);
  }
  const n = Math.min(DAILY_SIZE, answered.size);
  return { state: n >= DAILY_SIZE ? 'done' : started ? 'started' : 'notStarted', answered: n };
}

export interface Goals {
  enabled: boolean;
  dailyQuestions: number;
  weeklyMinutes: number;
  streak: boolean;
}
export const DEFAULT_GOALS: Goals = { enabled: false, dailyQuestions: 10, weeklyMinutes: 120, streak: false };
export const GOALS_ID = 'goals';
export function normalizeGoals(g: Partial<Goals> | undefined): Goals {
  const n = (v: unknown, d: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(1, Math.round(v))) : d;
  return {
    enabled: g?.enabled === true,
    dailyQuestions: n(g?.dailyQuestions, DEFAULT_GOALS.dailyQuestions, 500),
    weeklyMinutes: n(g?.weeklyMinutes, DEFAULT_GOALS.weeklyMinutes, 5000),
    streak: g?.streak === true,
  };
}

export interface Progress {
  questionsToday: number;
  /** active study time over the last 7 days, all activities */
  weekMs: number;
  /** consecutive active days ending today (or yesterday when nothing was done yet today) */
  streak: number;
  activeToday: boolean;
}

export function progress(sessions: LearningSession[], now = Date.now()): Progress {
  const today = dayOf(now);
  const active = new Set<number>();
  let questionsToday = 0;
  for (const e of collectEvents(sessions)) {
    const d = dayOf(e.at);
    active.add(d);
    if (d === today) questionsToday++;
  }
  let weekMs = 0;
  const seen = new Set<string>();
  for (const s of sessions) {
    if (seen.has(s.id) || s.status === 'abandoned' || isCustom(s)) continue;
    seen.add(s.id);
    if (s.startedAt >= addDays(today, -6)) weekMs += s.activeMs;
    if (s.activity !== 'math' && (s.items[0] as PuzzleItem | undefined)?.completed)
      active.add(dayOf(s.endedAt ?? s.updatedAt));
  }
  const activeToday = active.has(today);
  let streak = 0;
  for (let d = activeToday ? today : addDays(today, -1); active.has(d); d = addDays(d, -1)) streak++;
  return { questionsToday, weekMs, streak, activeToday };
}
