// Algevia 4.0 Release X (D02, D09, D-87): the study plan and the learning goals (docs/ASSESSMENT.md §28). Only the
// owner's choices are stored (personal items of kind "pref", synchronised under the existing workspace consent); the
// schedule, the progress and the dates are recomputed from the records whenever the page is opened. A target date is
// information: nothing is ever marked as overdue, and a missed day changes nothing but the next schedule.
import { dateKey } from './daily.ts';
import type { MasteryLevel, MasteryMap } from './mastery.ts';
import { masteryOf } from './mastery.ts';
import { dayOf } from './metrics.ts';
import type { NextStep } from './nextsteps.ts';
import { addDays } from './review.ts';
import type { LearningSession } from './types.ts';

export const PLAN_ID = 'study-plan';
export const LEARNING_GOALS_ID = 'learning-goals';

export interface StudyPlan {
  /** domains the plan may draw paths from when there is no path goal; empty = all */
  domains: string[];
  /** days of the week, 0 = Sunday */
  days: number[];
  minutes: number;
  /** what the review part contains, and its largest share of a day in percent */
  mistakes: boolean;
  cards: boolean;
  share: number;
}
export const DEFAULT_PLAN: StudyPlan = {
  domains: [],
  days: [0, 1, 2, 3, 4],
  minutes: 30,
  mistakes: true,
  cards: true,
  share: 30,
};
export const MINUTES = { min: 5, max: 480 } as const;
/** Stored or typed values are untrusted: anything invalid falls back to the default. */
export function normalizePlan(p: unknown): StudyPlan {
  const o = (p && typeof p === 'object' ? p : {}) as Partial<StudyPlan>;
  const num = (v: unknown, d: number, lo: number, hi: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d;
  return {
    domains: Array.isArray(o.domains)
      ? [...new Set(o.domains.filter((x) => typeof x === 'string' && /^dom-[a-z-]+$/.test(x)))].sort()
      : [],
    days: Array.isArray(o.days)
      ? [...new Set(o.days.filter((x) => Number.isInteger(x) && x >= 0 && x <= 6))].sort((a, b) => a - b)
      : DEFAULT_PLAN.days,
    minutes: num(o.minutes, DEFAULT_PLAN.minutes, MINUTES.min, MINUTES.max),
    mistakes: o.mistakes !== false,
    cards: o.cards !== false,
    share: num(o.share, DEFAULT_PLAN.share, 0, 100),
  };
}

export type GoalKind = 'lessons' | 'understanding' | 'category';
export interface LearningGoal {
  id: string;
  kind: GoalKind;
  /** a path (lessons, understanding) or an exercise category */
  target: string;
  /** category goals */
  level?: 'proficient' | 'strong';
  /** optional target date, YYYY-MM-DD */
  date?: string;
  createdAt: number;
}
export const MAX_GOALS = 20;
const isDate = (x: unknown): x is string => {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
  const d = new Date(`${x}T00:00:00`);
  return !Number.isNaN(d.getTime()) && dateKey(d.getTime()) === x;
};
export function normalizeLearningGoals(x: unknown): LearningGoal[] {
  const list = (x as { goals?: unknown } | null)?.goals;
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  return (list as Partial<LearningGoal>[])
    .flatMap((g): LearningGoal[] => {
      if (!g || typeof g.id !== 'string' || seen.has(g.id) || typeof g.target !== 'string') return [];
      const kinds: readonly unknown[] = ['lessons', 'understanding', 'category'];
      if (!kinds.includes(g.kind) || !Number.isFinite(g.createdAt)) return [];
      if (!(g.kind === 'category' ? /^CS?\d/ : /^pth-/).test(g.target)) return [];
      seen.add(g.id);
      return [
        {
          id: g.id,
          kind: g.kind!,
          target: g.target,
          ...(g.kind === 'category'
            ? { level: g.level === 'strong' ? ('strong' as const) : ('proficient' as const) }
            : {}),
          ...(isDate(g.date) ? { date: g.date } : {}),
          createdAt: g.createdAt!,
        },
      ];
    })
    .slice(0, MAX_GOALS);
}
/** Goals with a date first, the nearest date first; then the others as they were added. */
export const goalOrder = (goals: readonly LearningGoal[]): LearningGoal[] =>
  [...goals].sort(
    (a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1),
  );

const RANK: Record<MasteryLevel, number> = { none: 0, insufficient: 0, developing: 0, proficient: 1, strong: 2 };
export const categoryReached = (m: MasteryMap, g: LearningGoal) =>
  RANK[masteryOf(m, g.target).level] >= RANK[g.level ?? 'proficient'];

// ------------------------------------------------------------------ how long things take

export const DEFAULT_QUESTION_MINUTES = 2;
export const CARD_MINUTES = 0.5;
/** The owner's mean active time per answered question, kept between half a minute and 15; null below five answers. */
export function measuredPace(sessions: readonly LearningSession[]): number | null {
  let n = 0;
  let ms = 0;
  const seen = new Set<string>();
  for (const s of sessions) {
    if (seen.has(s.id) || s.activity !== 'math' || s.status === 'abandoned') continue;
    seen.add(s.id);
    for (const it of s.items) {
      if (it.kind !== 'math' || it.activeMs <= 0 || !(it.attempts.length || it.final?.outcome.match(/^(in)?correct$/)))
        continue;
      n++;
      ms += it.activeMs;
    }
  }
  return n < 5 ? null : Math.min(15, Math.max(0.5, Math.round((ms / n / 60_000) * 10) / 10));
}
export const minutesPerQuestion = (sessions: readonly LearningSession[]) =>
  measuredPace(sessions) ?? DEFAULT_QUESTION_MINUTES;
/** Minutes already used today: active time of practice and tests, finished lessons and cards at their estimated length.
 *  Puzzles are no part of the plan, so they use none of it. */
export function usedToday(
  sessions: readonly LearningSession[],
  lessonsToday: readonly number[],
  cardsToday: number,
  now: number,
): number {
  const today = dayOf(now);
  const seen = new Set<string>();
  let ms = 0;
  for (const s of sessions) {
    if (seen.has(s.id) || s.activity !== 'math' || s.status === 'abandoned' || dayOf(s.startedAt) !== today) continue;
    seen.add(s.id);
    ms += s.activeMs;
  }
  return Math.round(ms / 60_000 + lessonsToday.reduce((a, b) => a + b, 0) + cardsToday * CARD_MINUTES);
}

// ------------------------------------------------------------------ the schedule

export interface QueueStep extends NextStep {
  path: string;
  /** the goals it serves; empty = proposed from the chosen domains */
  goals: string[];
}
/** The steps of several goals in one list: goal after goal, a step that two goals share appears once. */
export function buildQueue(parts: readonly { goal: string | null; path: string; steps: readonly NextStep[] }[]) {
  const out = new Map<string, QueueStep>();
  for (const { goal, path, steps } of parts)
    for (const s of steps) {
      const known = out.get(s.id);
      if (!known) out.set(s.id, { ...s, path, goals: goal ? [goal] : [] });
      else if (goal && !known.goals.includes(goal)) known.goals.push(goal);
    }
  return [...out.values()];
}
export interface CategoryWork {
  goal: string;
  category: string;
  /** latest independent answer in the category: the one practised longest ago comes first */
  lastAt: number | null;
  /** questions of one turn */
  n: number;
}
export type PlanItem =
  | { kind: 'mistakes' | 'cards'; n: number; minutes: number }
  /** `n`: the questions that fit, at most those of a turn */
  | { kind: 'category'; work: CategoryWork; n: number; minutes: number }
  /** `part`: this day holds only a part of the step; `rest`: minutes left for later days */
  | { kind: 'step'; step: QueueStep; minutes: number; part: boolean; rest: number };
export interface PlanDay {
  day: number;
  study: boolean;
  /** minutes available (today: what is left of them) */
  budget: number;
  items: PlanItem[];
}
export interface ScheduleInput {
  plan: StudyPlan;
  now: number;
  used: number;
  /** done today: minutes of reviews, and whether a turn of a category goal was practised */
  today: { reviews: number; category: boolean };
  /** due days (local midnights) of the Mistake Bank and of the flashcards */
  mistakes: readonly number[];
  cards: readonly number[];
  minutesPerQuestion: number;
  categories: readonly CategoryWork[];
  queue: readonly QueueStep[];
}
/** A longer step may be split; a part is never shorter than this (or half a day's minutes, when that is less), except for
 *  the end of a step. */
export const MIN_PART = 10;
export const HORIZON = 366;
const shortest = (plan: StudyPlan) => Math.min(MIN_PART, Math.max(1, Math.floor(plan.minutes / 2)));
/** Questions of a category goal that count as its turn of the day. */
export const categoryTurn = (plan: StudyPlan, minutesPerQuestion: number, n: number) =>
  Math.max(1, Math.min(n, Math.floor((plan.minutes * (1 - plan.share / 100)) / minutesPerQuestion + 1e-9)));
/** Every second calendar day. A week has seven days, so each weekday changes sides from week to week. */
const everySecond = (day: number) => {
  const d = new Date(day);
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000) % 2 === 0;
};

function* walk(x: ScheduleInput, days: number): Generator<PlanDay> {
  const today = dayOf(x.now);
  const rest = { mistakes: [...x.mistakes].sort((a, b) => a - b), cards: [...x.cards].sort((a, b) => a - b) };
  const cost = { mistakes: x.minutesPerQuestion, cards: CARD_MINUTES };
  const order = [...x.categories].sort((a, b) => (a.lastAt ?? 0) - (b.lastAt ?? 0));
  const part = shortest(x.plan);
  let turn = 0;
  let at = 0;
  let left = x.queue[0]?.minutes ?? 0;
  for (let i = 0; i < days; i++) {
    const day = addDays(today, i);
    const study = x.plan.days.includes(new Date(day).getDay());
    if (!study) {
      yield { day, study, budget: 0, items: [] };
      continue;
    }
    const budget = Math.max(0, x.plan.minutes - (i === 0 ? x.used : 0));
    const items: PlanItem[] = [];
    let free = budget;
    // 1. reviews due by this day, up to their share, but at least one
    const spent = i === 0 ? x.today.reviews : 0;
    let share = Math.min(free, Math.max(0, (x.plan.minutes * x.plan.share) / 100 - spent));
    for (const kind of ['mistakes', 'cards'] as const) {
      if (!x.plan[kind]) continue;
      const due = rest[kind].filter((d) => d <= day).length;
      const least = share > 0 && !spent && !items.length && cost[kind] <= free ? 1 : 0;
      const n = Math.min(due, Math.max(least, Math.floor(share / cost[kind] + 1e-9)));
      if (!n) continue;
      rest[kind].splice(0, n);
      share = Math.max(0, share - n * cost[kind]);
      free -= n * cost[kind];
      items.push({ kind, n, minutes: n * cost[kind] });
    }
    // 2. one category goal a day, in turn, with as many of its questions as fit. On a day too short for both, the goal and
    //    the paths take turns by the calendar, so that neither waits for ever
    const work = order.length && !(i === 0 && x.today.category) ? order[turn % order.length] : undefined;
    const n = work ? Math.min(work.n, Math.floor(free / x.minutesPerQuestion + 1e-9)) : 0;
    if (work && n) {
      const need = at < x.queue.length ? Math.min(left, part) : 0;
      const minutes = n * x.minutesPerQuestion;
      if (free < need || free - minutes >= need || everySecond(day)) {
        items.push({ kind: 'category', work, n, minutes });
        free -= minutes;
        turn++;
      }
    }
    // 3. the steps of the paths, in order
    while (at < x.queue.length && free > 0) {
      const minutes = Math.min(left, free);
      if (minutes < Math.min(left, part)) break;
      left -= minutes;
      free -= minutes;
      const step = x.queue[at];
      items.push({ kind: 'step', step, minutes, part: minutes < step.minutes, rest: left });
      if (left <= 0) left = x.queue[++at]?.minutes ?? 0;
    }
    yield { day, study, budget, items };
  }
}
export const schedule = (x: ScheduleInput, days = 14): PlanDay[] => [...walk(x, days)];

/** The day on which the last step of a goal ends at this pace; null = not within a year, or no study day is chosen. */
export function forecast(x: ScheduleInput): Map<string, number | null> {
  const last = new Map<string, string>();
  for (const s of x.queue) for (const g of s.goals) last.set(g, s.id);
  // without a study day there is no pace, so nothing is said about a date
  if (!x.plan.days.length) return new Map();
  const out = new Map<string, number | null>([...last.keys()].map((g) => [g, null]));
  let open = last.size;
  for (const d of walk(x, HORIZON)) {
    for (const it of d.items)
      if (it.kind === 'step' && it.rest <= 0)
        for (const g of it.step.goals)
          if (last.get(g) === it.step.id) {
            out.set(g, d.day);
            open--;
          }
    if (open <= 0) break;
  }
  return out;
}
