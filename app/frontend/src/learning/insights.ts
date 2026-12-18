// Algevia 3.0 Release B (D-63): Performance Dashboard 2.0 — learning insights beside the FB-09 metrics
// (docs/ASSESSMENT.md §16). Every figure states its denominator; nothing here changes a score.
import { ALL_CATEGORIES } from '../engines/math/registry.ts';
import { computeMastery, masteryOf, type MasteryLevel } from './mastery.ts';
import { completedReviews, queueCounts, type QueueCounts, type ReviewEntry } from './review.ts';
import { kindOf, pace, deadlineOf } from './tests.ts';
import type { LearningSession, MathSummary, TestKind } from './types.ts';

export interface TestRow {
  kind: TestKind;
  timed: boolean;
  /** completed tests of this kind */
  tests: number;
  /** mean of the tests' percentages (tests with nothing assessable are left out of the mean) */
  meanPercent: number | null;
  /** answered questions per minute over all these tests together */
  perMinute: number | null;
  /** tests the clock submitted */
  timeUp: number;
}

/** Completed math tests grouped by kind and by timed/untimed. */
export function testBreakdown(sessions: LearningSession[]): TestRow[] {
  const rows = new Map<string, TestRow & { pcts: number[]; answered: number; ms: number }>();
  for (const s of sessions) {
    if (s.activity !== 'math' || s.mode !== 'test' || s.status !== 'completed') continue;
    const kind = kindOf(s.config);
    const timed = deadlineOf(s) !== null;
    const k = `${kind}|${timed}`;
    const r = rows.get(k) ?? {
      kind,
      timed,
      tests: 0,
      meanPercent: null,
      perMinute: null,
      timeUp: 0,
      pcts: [],
      answered: 0,
      ms: 0,
    };
    r.tests++;
    const pct = (s.summary as MathSummary).percent;
    if (pct !== null) r.pcts.push(pct);
    const p = pace(s);
    r.answered += p.answered;
    r.ms += p.usedMs;
    if (s.endReason === 'timeUp') r.timeUp++;
    rows.set(k, r);
  }
  const order: TestKind[] = ['standard', 'diagnostic', 'speed'];
  return [...rows.values()]
    .map(({ pcts, answered, ms, ...r }) => ({
      ...r,
      meanPercent: pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null,
      perMinute: ms > 0 ? Math.round((answered / (ms / 60_000)) * 10) / 10 : null,
    }))
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || Number(a.timed) - Number(b.timed));
}

export interface ReviewInsight extends QueueCounts {
  /** reviews (answers to Mistake Bank exercises) completed since `since` */
  reviews: number;
  /** of those, answered correctly without help */
  remembered: number;
  /** remembered / reviews × 100, or null when there were none */
  retention: number | null;
}

/** The Mistake Bank workload now, and how well reviews were remembered since `since`. */
export function reviewInsight(bank: ReviewEntry[], since: number, now = Date.now()): ReviewInsight {
  const done = completedReviews(bank, since);
  const remembered = done.filter((d) => d.event.result === 'correct').length;
  return {
    ...queueCounts(bank, now),
    reviews: done.length,
    remembered,
    retention: done.length ? Math.round((remembered / done.length) * 100) : null,
  };
}

export interface MapCell {
  level: number;
  mastery: MasteryLevel;
  n: number;
  percent: number | null;
}
export interface MapRow {
  category: string;
  overall: MasteryLevel;
  cells: MapCell[];
}

/** Mastery map: every tracked category × level 1–5 (mastery.ts rules; assisted answers never count). */
export function masteryMap(sessions: LearningSession[]): MapRow[] {
  const m = computeMastery(sessions);
  return ALL_CATEGORIES.map((c) => ({
    category: c.id,
    overall: masteryOf(m, c.id).level,
    cells: [1, 2, 3, 4, 5].map((level) => {
      const x = masteryOf(m, c.id, level);
      return { level, mastery: x.level, n: x.n, percent: x.accuracy === null ? null : Math.round(x.accuracy) };
    }),
  }));
}
