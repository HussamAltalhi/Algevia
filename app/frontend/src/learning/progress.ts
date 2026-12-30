// Algevia 3.5 Release N (D-76): Performance Dashboard 3.0 — trends, calendar, study time, coverage, personal records
// and test-score history, computed from the same local learning sessions and the same per-question rules as the FB-08
// metrics (metrics.ts). Definitions and denominators (also in docs/ASSESSMENT.md §18):
//   question record = one mathematics or Computer Science item of a matched, non-abandoned session; items of a test
//                     count only after it was submitted (a running test is never graded); sessions are de-duplicated
//                     by id, so a synchronised copy is never counted twice;
//   answered        = scored outcome correct or incorrect (metrics.ts `scoredOutcome`: a test's submitted answer, a
//                     practice question's FIRST check); unanswered and unassessable questions are never answered;
//   first-attempt accuracy = correct scored outcomes / answered;
//   final accuracy  = answered questions that ended correct (practice: any check correct, so a retry counts; test: the
//                     submitted answer) / answered;
//   independent     = answered with no hint or solution before the scored answer; assisted = the others;
//                     independent accuracy = correct independent / independent answered (assisted likewise);
//   a rate is shown only when its denominator reaches MIN_RATE; below that only the counts are shown;
//   answer time     = active time of answered questions / answered questions;
//   mean level      = mean difficulty of answered questions;
//   study time      = active time of sessions (every activity), by the day the session started;
//   coverage        = categories with at least one answered question / categories published in the domain;
//   puzzle records  = completed puzzles with no hint or reveal; times are compared only within one kind and level
//                     (puzzle scores of different kinds are never averaged together).
import { finalOutcome } from './scoring.ts';
import { addDays, DAY, dayOf, itemMatches, scoredOutcome, sessionMatches, timeOf, type Filters } from './metrics.ts';
import { studyDays } from './review.ts';
import { isCustom } from './custom.ts';
import type { LearningSession, MathItem, PuzzleItem, TestConfig } from './types.ts';

/** Smallest denominator for which a percentage is shown. */
export const MIN_RATE = 5;

export interface Rate {
  correct: number;
  n: number;
  /** correct / n × 100 (one decimal), or null when n < MIN_RATE */
  pct: number | null;
}
const rate = (correct: number, n: number): Rate => ({
  correct,
  n,
  pct: n >= MIN_RATE ? Math.round((correct / n) * 1000) / 10 : null,
});

export interface QuestionRecord {
  session: LearningSession;
  item: MathItem;
  /** the scored outcome is correct (first check or submitted answer) */
  correct: boolean;
  /** ended correct (a practice retry counts) */
  finalCorrect: boolean;
  assisted: boolean;
  domain: 'math' | 'cs';
}

const isCs = (category: string) => /^CS\d/.test(category);

/** De-duplicated, matching sessions (abandoned ones never count). Under a filter for a subject, a category or a level a
 *  session counts with its matching questions and their share of its time; a test that holds other questions too is no
 *  test of that area, and puzzles do not count. */
export function matchedSessions(all: LearningSession[], f: Filters): LearningSession[] {
  const seen = new Set<string>();
  const list = all.filter((s) => {
    if (seen.has(s.id)) return false;
    seen.add(s.id);
    return !isCustom(s) && sessionMatches(s, f);
  });
  if (f.category === 'all' && f.difficulty === 'all' && !f.domain) return list;
  return list.flatMap((s) => {
    const items = s.items.filter((i): i is MathItem => i.kind === 'math' && itemMatches(i, f));
    if (!items.length) return [];
    if (items.length === s.items.length) return [s];
    const summary = s.summary.kind === 'math' ? { ...s.summary, percent: null } : s.summary;
    return [{ ...s, items, activeMs: timeOf(s, items), summary }];
  });
}

/** Every answered question of the matching sessions, oldest session first. */
export function answeredRecords(sessions: LearningSession[], f: Filters): QuestionRecord[] {
  const out: QuestionRecord[] = [];
  for (const s of [...sessions].sort((a, b) => a.startedAt - b.startedAt)) {
    if (s.activity !== 'math') continue;
    if (s.mode === 'test' && s.status !== 'completed') continue;
    for (const it of s.items) {
      if (it.kind !== 'math' || !itemMatches(it, f)) continue;
      const o = scoredOutcome(it, s.mode);
      if (o !== 'correct' && o !== 'incorrect') continue;
      const first = it.attempts[0];
      const assisted =
        s.mode === 'test' ? false : first ? first.hints > 0 || first.revealed : it.hints > 0 || it.revealed;
      out.push({
        session: s,
        item: it,
        correct: o === 'correct',
        finalCorrect: finalOutcome(it, s.mode) === 'correct',
        assisted,
        domain: isCs(it.ref.category) ? 'cs' : 'math',
      });
    }
  }
  return out;
}

export interface AccuracySplit {
  firstAttempt: Rate;
  final: Rate;
  independent: Rate;
  assisted: Rate;
}
export function accuracySplit(recs: QuestionRecord[]): AccuracySplit {
  const ind = recs.filter((r) => !r.assisted);
  const ast = recs.filter((r) => r.assisted);
  const count = (xs: QuestionRecord[], k: 'correct' | 'finalCorrect') => xs.filter((r) => r[k]).length;
  return {
    firstAttempt: rate(count(recs, 'correct'), recs.length),
    final: rate(count(recs, 'finalCorrect'), recs.length),
    independent: rate(count(ind, 'correct'), ind.length),
    assisted: rate(count(ast, 'correct'), ast.length),
  };
}

export type Grain = 'day' | 'week' | 'month';
/** Start of the day, ISO week (Monday) or calendar month containing `ms`, in local time. */
export function periodStart(ms: number, grain: Grain): number {
  const d = new Date(dayOf(ms));
  if (grain === 'week') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (grain === 'month') d.setDate(1);
  return d.getTime();
}

export interface PeriodRow {
  start: number;
  answered: number;
  accuracy: Rate;
  /** active time of answered questions / answered, ms; null when nothing was answered */
  msPerAnswer: number | null;
  /** mean difficulty of answered questions (one decimal), null when nothing was answered */
  meanLevel: number | null;
  studyMs: number;
  sessions: number;
}
/** Activity and results per day, week or month (only periods with activity), oldest first. */
export function periodSeries(sessions: LearningSession[], recs: QuestionRecord[], grain: Grain): PeriodRow[] {
  const rows = new Map<number, PeriodRow & { _c: number; _ms: number; _lv: number }>();
  const row = (start: number) => {
    let r = rows.get(start);
    if (!r) {
      r = {
        start,
        answered: 0,
        accuracy: rate(0, 0),
        msPerAnswer: null,
        meanLevel: null,
        studyMs: 0,
        sessions: 0,
        _c: 0,
        _ms: 0,
        _lv: 0,
      };
      rows.set(start, r);
    }
    return r;
  };
  for (const s of sessions) {
    const r = row(periodStart(s.startedAt, grain));
    r.studyMs += s.activeMs;
    r.sessions++;
  }
  for (const q of recs) {
    const r = row(periodStart(q.session.startedAt, grain));
    r.answered++;
    if (q.correct) r._c++;
    r._ms += q.item.activeMs;
    r._lv += q.item.ref.difficulty;
  }
  return [...rows.values()]
    .sort((a, b) => a.start - b.start)
    .map(({ _c, _ms, _lv, ...r }) => ({
      ...r,
      accuracy: rate(_c, r.answered),
      msPerAnswer: r.answered ? Math.round(_ms / r.answered) : null,
      meanLevel: r.answered ? Math.round((_lv / r.answered) * 10) / 10 : null,
    }));
}

export interface CalendarDay {
  day: number;
  studyMs: number;
  answered: number;
}
/** One cell per day of the `weeks` weeks ending with the week of `now` (Monday first), oldest first. */
export function learningCalendar(
  sessions: LearningSession[],
  recs: QuestionRecord[],
  now = Date.now(),
  weeks = 26,
): CalendarDay[] {
  const first = addDays(periodStart(now, 'week'), -(weeks - 1) * 7);
  const days: CalendarDay[] = [];
  const index = new Map<number, CalendarDay>();
  for (let i = 0; i < weeks * 7; i++) {
    // whole calendar days, so a daylight-saving change cannot shift a day
    const c = { day: addDays(first, i), studyMs: 0, answered: 0 };
    days.push(c);
    index.set(c.day, c);
  }
  for (const s of sessions) {
    const c = index.get(dayOf(s.startedAt));
    if (c) c.studyMs += s.activeMs;
  }
  for (const q of recs) {
    const c = index.get(dayOf(q.session.startedAt));
    if (c) c.answered++;
  }
  return days;
}

export interface StudySplit {
  math: number;
  cs: number;
  puzzles: number;
  byMode: { practice: number; test: number; play: number };
}
/** Active time by domain (a mixed session's time is split as in `timeOf`) and by mode. */
export function studySplit(sessions: LearningSession[]): StudySplit {
  const out: StudySplit = { math: 0, cs: 0, puzzles: 0, byMode: { practice: 0, test: 0, play: 0 } };
  for (const s of sessions) {
    out.byMode[s.mode] += s.activeMs;
    if (s.activity !== 'math') {
      out.puzzles += s.activeMs;
      continue;
    }
    const cs = s.items.filter((i): i is MathItem => i.kind === 'math' && isCs(i.ref.category));
    const ms = cs.length ? timeOf(s, cs) : 0;
    out.cs += ms;
    out.math += s.activeMs - ms;
  }
  return out;
}

export interface Coverage {
  domain: 'math' | 'cs';
  practised: number;
  total: number;
  /** category id → levels with at least one answered question */
  levels: Record<string, number[]>;
  unpractised: string[];
}
export function coverage(recs: QuestionRecord[], categories: readonly { id: string }[]): Coverage[] {
  return (['math', 'cs'] as const).map((domain) => {
    const ids = categories.map((c) => c.id).filter((id) => isCs(id) === (domain === 'cs'));
    const levels: Record<string, Set<number>> = {};
    for (const q of recs)
      if (q.domain === domain) (levels[q.item.ref.category] ??= new Set()).add(q.item.ref.difficulty);
    const practised = ids.filter((id) => levels[id]);
    return {
      domain,
      practised: practised.length,
      total: ids.length,
      levels: Object.fromEntries(practised.map((id) => [id, [...levels[id]].sort()])),
      unpractised: ids.filter((id) => !levels[id]),
    };
  });
}

export interface Records {
  bestTest: { pct: number; at: number; questions: number } | null;
  bestDay: { day: number; answered: number } | null;
  longestStreak: number;
  currentStreak: number;
  /** longest run of consecutive independent correct answers (scored outcome, in time order) */
  longestRun: number;
  /** fastest puzzle solved alone, per kind and level ("kind|level"); mental arithmetic also per options of the round */
  fastest: { key: string; kind: PuzzleItem['kind']; level: string; options?: string; ms: number; at: number }[];
}
/** Completed without a hint or reveal, and not as a second attempt right after the first. A round of mental arithmetic and
 *  a chess task can be finished with wrong answers on the way; these count only when every answer was right at once
 *  (docs/ASSESSMENT.md §33). */
export const solvedAlone = (it: PuzzleItem) =>
  it.completed &&
  !it.hints &&
  !it.revealed &&
  !it.again &&
  ((it.kind !== 'mental' && it.kind !== 'chess') || it.correct === it.total);
const levelOf = (it: PuzzleItem) => String(it.ref.params.level ?? it.ref.params.difficulty ?? it.ref.params.size ?? '');

export function personalRecords(sessions: LearningSession[], recs: QuestionRecord[], now = Date.now()): Records {
  let bestTest: Records['bestTest'] = null;
  for (const s of sessions)
    if (s.mode === 'test' && s.status === 'completed' && s.summary.kind === 'math' && s.summary.percent !== null)
      if (!bestTest || s.summary.percent > bestTest.pct)
        bestTest = { pct: s.summary.percent, at: s.startedAt, questions: s.summary.questions };
  const perDay = new Map<number, number>();
  for (const q of recs) perDay.set(dayOf(q.session.startedAt), (perDay.get(dayOf(q.session.startedAt)) ?? 0) + 1);
  let bestDay: Records['bestDay'] = null;
  for (const [day, answered] of perDay) if (!bestDay || answered > bestDay.answered) bestDay = { day, answered };
  // study streaks: consecutive study days, the same days as on Home (docs/ASSESSMENT.md §14)
  const active = [...studyDays(sessions)].sort((a, b) => a - b);
  let longestStreak = 0;
  let run = 0;
  let prev: number | null = null;
  for (const d of active) {
    run = prev !== null && Math.round((d - prev) / DAY) === 1 ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
    prev = d;
  }
  const today = dayOf(now);
  const last = active[active.length - 1];
  const currentStreak = last !== undefined && Math.round((today - last) / DAY) <= 1 ? run : 0;
  let longestRun = 0;
  let r = 0;
  for (const q of recs) {
    r = q.correct && !q.assisted ? r + 1 : 0;
    longestRun = Math.max(longestRun, r);
  }
  const fast = new Map<string, Records['fastest'][number]>();
  for (const s of sessions) {
    if (s.activity === 'math' || isCustom(s)) continue;
    const it = s.items[0] as PuzzleItem | undefined;
    if (!it || !solvedAlone(it) || s.activeMs <= 0) continue;
    const level = levelOf(it);
    const options = it.kind === 'mental' ? String(it.ref.params.options ?? '') : '';
    const key = `${it.kind}|${level}${options && `|${options}`}`;
    const cur = fast.get(key);
    if (!cur || s.activeMs < cur.ms)
      fast.set(key, { key, kind: it.kind, level, ...(options ? { options } : {}), ms: s.activeMs, at: s.startedAt });
  }
  return {
    bestTest,
    bestDay,
    longestStreak,
    currentStreak,
    longestRun,
    fastest: [...fast.values()].sort((a, b) => a.key.localeCompare(b.key)),
  };
}

export interface TestPoint {
  id: string;
  at: number;
  pct: number;
  questions: number;
  kind: string;
  timed: boolean;
  activeMs: number;
  /** the first test of its repeat chain (repeatOf links), so repeated tests can be compared */
  chain: string;
  /** change from the previous test of the same chain, in percentage points */
  delta: number | null;
}
/** Submitted tests with a score, oldest first (a running or abandoned test never appears). */
export function testTrend(sessions: LearningSession[]): TestPoint[] {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const rootOf = (s: LearningSession) => {
    let cur = s;
    for (let i = 0; i < 100 && cur.repeatOf && byId.has(cur.repeatOf); i++) cur = byId.get(cur.repeatOf)!;
    return cur.repeatOf ?? cur.id;
  };
  const tests = sessions
    .filter(
      (s) => s.mode === 'test' && s.status === 'completed' && s.summary.kind === 'math' && s.summary.percent !== null,
    )
    .sort((a, b) => a.startedAt - b.startedAt);
  const lastOf = new Map<string, number>();
  return tests.map((s) => {
    const chain = rootOf(s);
    const pct = (s.summary as { percent: number }).percent;
    const prev = lastOf.get(chain);
    lastOf.set(chain, pct);
    return {
      id: s.id,
      at: s.startedAt,
      pct,
      questions: s.summary.kind === 'math' ? s.summary.questions : 0,
      kind: s.config?.kind ?? 'standard',
      timed: !!s.config?.timeLimitMin,
      activeMs: s.activeMs,
      chain,
      delta: prev === undefined ? null : Math.round((pct - prev) * 10) / 10,
    };
  });
}

// ---------- Release N (D-76): repeated tests side by side (the Tests page)

export interface TestRun {
  id: string;
  at: number;
  /** the test's score (scoring.ts: correct / assessable × 100) */
  pct: number;
  correct: number;
  /** questions with a submitted answer (the denominator of `accuracy`) */
  answered: number;
  questions: number;
  /** correct / answered × 100, one decimal; null when nothing was answered */
  accuracy: number | null;
  activeMs: number;
  /** mean difficulty of the test's questions */
  meanLevel: number | null;
  timeUp: boolean;
  /** score change against the previous run of the same test, in percentage points */
  delta: number | null;
}
export interface TestGroup {
  key: string;
  config: TestConfig;
  runs: TestRun[];
}

/** What makes two tests "the same test": kind, categories, difficulty (level or distribution), size and timing. */
export function testSignature(c: TestConfig | undefined): string {
  if (!c) return 'unknown';
  const level = c.distribution ? `d${c.distribution.join('.')}` : String(c.level);
  const base = [c.kind ?? 'standard', [...c.categories].sort().join('+'), level, c.quantity, c.timeLimitMin ?? 0];
  // Release X: an exam is the same exam only with the same sections, breaks and review rule
  const exam = Array.isArray(c.exam?.sections) && [
    c.exam.sections
      .map((s) => [[...(s?.categories ?? [])].sort().join('+'), s?.level, s?.quantity, s?.minutes].join(','))
      .join(';'),
    c.exam.breakMin,
    c.exam.review,
  ];
  return [...base, ...(exam || [])].join('|');
}

/** Submitted tests grouped by signature, groups with the latest run first, runs in time order. */
export function testGroups(sessions: LearningSession[]): TestGroup[] {
  const seen = new Set<string>();
  const groups = new Map<string, TestGroup>();
  const tests = sessions
    .filter((s) => {
      if (seen.has(s.id)) return false;
      seen.add(s.id);
      return s.mode === 'test' && s.status === 'completed' && s.summary.kind === 'math' && s.summary.percent !== null;
    })
    .sort((a, b) => a.startedAt - b.startedAt);
  for (const s of tests) {
    const key = testSignature(s.config);
    const g = groups.get(key) ?? { key, config: s.config!, runs: [] };
    const items = s.items.filter((i): i is MathItem => i.kind === 'math');
    const outs = items.map((i) => finalOutcome(i, 'test'));
    const answered = outs.filter((o) => o === 'correct' || o === 'incorrect').length;
    const correct = outs.filter((o) => o === 'correct').length;
    const pct = (s.summary as { percent: number }).percent;
    const prev = g.runs[g.runs.length - 1];
    g.runs.push({
      id: s.id,
      at: s.startedAt,
      pct,
      correct,
      answered,
      questions: items.length,
      accuracy: answered ? Math.round((correct / answered) * 1000) / 10 : null,
      activeMs: s.activeMs,
      meanLevel: items.length
        ? Math.round((items.reduce((a, i) => a + i.ref.difficulty, 0) / items.length) * 10) / 10
        : null,
      timeUp: s.endReason === 'timeUp',
      delta: prev ? Math.round((pct - prev.pct) * 10) / 10 : null,
    });
    groups.set(key, g);
  }
  return [...groups.values()]
    .filter((g) => g.config)
    .sort((a, b) => b.runs[b.runs.length - 1].at - a.runs[a.runs.length - 1].at);
}
