// Algevia 4.0 Release X (D05, D-87): the learning report of a period beside the same number of days before it
// (docs/ASSESSMENT.md §31). It has no calculations of its own: every value comes from the functions behind the Performance
// page, so a number means the same in both places. Mathematics, Computer Science, puzzles, reviews and reading stay in
// sections of their own; there is no overall score. Screen, Markdown and JSON show the same rows.
import type { ConceptMap } from '../learn/graph.ts';
import type { CardRecords, LessonRecords } from '../learn/records.ts';
import { conceptStates, checkStates, firstOfDay, STATUSES, type CheckAnswer, type ConceptStatus } from './concepts.ts';
import { dateKey } from './daily.ts';
import { CATEGORY_WINDOW, classify, evidence, type MasteryLevel } from './mastery.ts';
import { ALL_FILTERS, computeMetrics, type Filters } from './metrics.ts';
import { accuracySplit, answeredRecords, matchedSessions, MIN_RATE, studySplit } from './progress.ts';
import {
  addDays,
  collectEvents,
  completedReviews,
  reviewCompletion,
  type ReviewEntry,
  type ReviewEvent,
} from './review.ts';
import type { LearningSession } from './types.ts';

export type Value =
  | { k: 'count'; v: number }
  | { k: 'time'; ms: number }
  /** pct is null below the minimum of answers (progress.ts MIN_RATE) */
  | { k: 'rate'; correct: number; n: number; pct: number | null }
  /** the mean of `n` test scores */
  | { k: 'score'; pct: number | null; n: number };
export interface ReportRow {
  key: string;
  now: Value;
  before: Value;
}
export type SectionKey = 'time' | 'math' | 'cs' | 'reviews' | 'reading' | 'puzzles';
export interface ReportSection {
  key: SectionKey;
  rows: ReportRow[];
}
export interface Change<L extends string> {
  id: string;
  from: L;
  to: L;
}
export interface LearningReport {
  createdAt: number;
  /** local midnights: from inclusive, to exclusive */
  from: number;
  to: number;
  days: number;
  previousFrom: number;
  sections: ReportSection[];
  /** exercise categories whose level at the end of the period differs from the level at its start */
  categories: Change<MasteryLevel>[];
  /** the same for concepts; null when the lessons are not available on this device */
  concepts: Change<ConceptStatus>[] | null;
}
export interface ReportInput {
  sessions: LearningSession[];
  bank: ReviewEntry[];
  lessons: LessonRecords;
  cards: CardRecords;
  answers: readonly CheckAnswer[];
  map: ConceptMap | null;
  from: number;
  /** number of calendar days */
  days: number;
  now: number;
}

const count = (v: number): Value => ({ k: 'count', v });
function side(x: ReportInput, from: number, to: number): Record<SectionKey, Record<string, Value>> {
  const f: Filters = { ...ALL_FILTERS, from, to };
  const within = (at: number | undefined) => at !== undefined && at >= from && at < to;
  const matched = matchedSessions(x.sessions, f);
  const split = studySplit(matched);
  const domain = (d: 'math' | 'cs') => {
    const df = { ...f, domain: d };
    const m = computeMetrics(x.sessions, df);
    const a = accuracySplit(answeredRecords(matched, df));
    return {
      answered: count(m.answered),
      unique: count(m.uniqueSolved),
      first: { k: 'rate', ...a.firstAttempt },
      independent: { k: 'rate', ...a.independent },
      assisted: { k: 'rate', ...a.assisted },
      tests: { k: 'score', pct: m.averageScore, n: m.testsCompleted },
    } satisfies Record<string, Value>;
  };
  const done = completedReviews(x.bank, from).filter((r) => r.event.at < to);
  const right = done.filter((r) => r.event.result === 'correct').length;
  const c = reviewCompletion(x.bank, from, to, x.now);
  const cards = [...x.cards.values()].flat().filter((r) => within(r.at));
  const checks = firstOfDay(x.answers).filter((a) => within(a.at));
  const all = computeMetrics(x.sessions, f);
  const played = Object.values(all.puzzles);
  const rate = (correct: number, n: number): Value => ({
    k: 'rate',
    correct,
    n,
    pct: n >= MIN_RATE ? Math.round((correct / n) * 1000) / 10 : null,
  });
  return {
    time: {
      total: { k: 'time', ms: all.studyMs },
      math: { k: 'time', ms: split.math },
      cs: { k: 'time', ms: split.cs },
      puzzles: { k: 'time', ms: split.puzzles },
    },
    math: domain('math'),
    cs: domain('cs'),
    reviews: {
      reviewed: count(done.length),
      remembered: rate(right, done.length),
      onTime: rate(c.onTime, c.scheduled),
      late: count(c.late),
      open: count(c.open),
    },
    reading: {
      lessons: count([...x.lessons.values()].filter((l) => within(l.finishedAt)).length),
      checks: rate(checks.filter((a) => a.ok).length, checks.length),
      cards: count(cards.length),
      known: rate(cards.filter((r) => r.g === 'good').length, cards.length),
    },
    puzzles: {
      played: count(played.reduce((n, p) => n + p.played, 0)),
      completed: count(played.reduce((n, p) => n + p.completed, 0)),
    },
  };
}

/** The level of every category with evidence, from the answers given before `at`. */
export function levelsAt(events: ReviewEvent[], at: number): Map<string, MasteryLevel> {
  const by = new Map<string, ReviewEvent[]>();
  for (const e of evidence(events.filter((x) => x.at < at)))
    (by.get(e.ref.category) ?? by.set(e.ref.category, []).get(e.ref.category)!).push(e);
  return new Map([...by].map(([c, l]) => [c, classify(l, CATEGORY_WINDOW, 0).level] as const));
}

export function learningReport(x: ReportInput): LearningReport {
  const to = addDays(x.from, x.days);
  const previousFrom = addDays(x.from, -x.days);
  const now = side(x, x.from, to);
  const before = side(x, previousFrom, x.from);
  const events = collectEvents(x.sessions);
  const start = levelsAt(events, x.from);
  const categories = [...levelsAt(events, to)]
    .map(([id, level]) => ({ id, from: start.get(id) ?? ('none' as const), to: level }))
    .filter((c) => c.from !== c.to)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  let concepts: LearningReport['concepts'] = null;
  if (x.map) {
    const at = (t: number) =>
      conceptStates(
        x.map!.values(),
        events.filter((e) => e.at < t),
        checkStates(x.answers.filter((a) => a.at < t)),
        (l) => (x.lessons.get(l)?.finishedAt ?? Infinity) < t,
      );
    const first = at(x.from);
    // reading alone is not listed: only changes that rest on answers
    const silent: readonly ConceptStatus[] = ['read', 'assumed', 'none'];
    concepts = [...at(to).values()]
      .map((s) => ({ id: s.id, from: first.get(s.id)!.status, to: s.status }))
      .filter((c) => c.from !== c.to && !silent.includes(c.to))
      .sort((a, b) => STATUSES.indexOf(a.to) - STATUSES.indexOf(b.to) || (a.id < b.id ? -1 : 1));
  }
  return {
    createdAt: x.now,
    from: x.from,
    to,
    days: x.days,
    previousFrom,
    sections: (['time', 'math', 'cs', 'reviews', 'reading', 'puzzles'] as const).map((key) => ({
      key,
      rows: Object.keys(now[key]).map((r) => ({ key: r, now: now[key][r], before: before[key][r] })),
    })),
    categories,
    concepts,
  };
}

// ------------------------------------------------------------------ export

const iso = (ms: number) => dateKey(ms);
/** Dates are calendar days, times are milliseconds; the file holds no name, account or device. */
export const reportJson = (r: LearningReport): string =>
  `${JSON.stringify(
    {
      format: 'algevia-report',
      version: 1,
      createdAt: new Date(r.createdAt).toISOString(),
      period: { first: iso(r.from), last: iso(addDays(r.to, -1)), days: r.days },
      previous: { first: iso(r.previousFrom), last: iso(addDays(r.from, -1)), days: r.days },
      sections: Object.fromEntries(
        r.sections.map((s) => [
          s.key,
          Object.fromEntries(s.rows.map((x) => [x.key, { value: x.now, previous: x.before }])),
        ]),
      ),
      categories: r.categories,
      concepts: r.concepts,
    },
    null,
    2,
  )}\n`;

export interface ReportWords {
  title: string;
  period: string;
  /** head of the table: measure, this period, the period before */
  head: [string, string, string];
  section: (k: SectionKey) => string;
  row: (s: SectionKey, k: string) => string;
  note: (k: SectionKey) => string;
  value: (v: Value) => string;
  changes: { title: string; category: (id: string) => string; concept: (id: string) => string; none: string };
  level: (l: string) => string;
  /** between two levels, pointing in the reading direction */
  arrow: string;
}
const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
export function reportMarkdown(r: LearningReport, w: ReportWords): string {
  const out = [`# ${w.title}`, '', w.period, ''];
  for (const s of r.sections) {
    out.push(`## ${w.section(s.key)}`, '');
    out.push(`| ${w.head.map(cell).join(' | ')} |`, '|---|---|---|');
    for (const x of s.rows)
      out.push(`| ${[w.row(s.key, x.key), w.value(x.now), w.value(x.before)].map(cell).join(' | ')} |`);
    out.push('', w.note(s.key), '');
  }
  out.push(`## ${w.changes.title}`, '');
  const lines = [
    ...r.categories.map((c) => `- ${w.changes.category(c.id)}: ${w.level(c.from)} ${w.arrow} ${w.level(c.to)}`),
    ...(r.concepts ?? []).map((c) => `- ${w.changes.concept(c.id)}: ${w.level(c.from)} ${w.arrow} ${w.level(c.to)}`),
  ];
  out.push(...(lines.length ? lines : [w.changes.none]), '');
  return out.join('\n');
}
