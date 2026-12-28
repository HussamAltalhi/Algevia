// Algevia 4.0 Release X (D07, D-87): the exam simulator adds sections, instructions, breaks and a review rule to the
// standard test (docs/ASSESSMENT.md §30). Runner, answers, storage and scoring are those of every other test; this module
// only says which section is open at a given moment. The clock is wall time and keeps running while the app is closed.
import type { Difficulty } from '../core/types.ts';
import type { ExamSection, ExamSpec, LearningSession, MathItem } from './types.ts';
import { finalOutcome } from './scoring.ts';

export const MAX_SECTIONS = 6;
export const SECTION_MINUTES = [0, 5, 10, 15, 20, 30, 45, 60, 90] as const;
export const BREAK_MINUTES = [0, 1, 5, 10, 15] as const;

export type ExamPhase =
  | { phase: 'section'; section: number; startedAt: number; deadline: number | null }
  | { phase: 'break'; next: number; endedAt: number; until: number }
  | { phase: 'over'; endedAt: number; timeUp: boolean };

type Marks = NonNullable<LearningSession['exam']>;
/** The exam of a stored session; null when its parts do not fit its questions, so that it is read as an ordinary test. */
export function examOf(s: LearningSession): { spec: ExamSpec; marks: Marks } | null {
  const spec = s.config?.exam;
  const m = s.exam as Partial<Marks> | undefined;
  if (!spec || !Array.isArray(spec.sections) || !spec.sections.length || spec.sections.some((x) => !x)) return null;
  if (!m || !Array.isArray(m.counts) || m.counts.length !== spec.sections.length) return null;
  if (m.counts.some((n) => !Number.isInteger(n) || n < 1)) return null;
  if (m.counts.reduce((a, b) => a + b, 0) !== s.items.length) return null;
  const times = (x: unknown) =>
    Array.isArray(x) ? x.map((v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)) : [];
  return { spec, marks: { ...m, counts: m.counts, ended: times(m.ended), started: times(m.started) } };
}

/** Where the exam stands. A section ends when the learner ends it or its time is up; the next one starts when the break is
 *  over or the learner starts it earlier. What was recorded stays: a clock that is set back reopens nothing. */
export function examPhase(spec: ExamSpec, marks: Marks, startedAt: number, now: number): ExamPhase {
  let start = startedAt;
  for (let i = 0; i < spec.sections.length; i++) {
    const m = spec.sections[i].minutes;
    const deadline = m > 0 ? start + m * 60_000 : null;
    const chosen = marks.ended[i] ?? Infinity;
    const end = Math.min(chosen, deadline ?? Infinity);
    if (chosen === Infinity && now < end) return { phase: 'section', section: i, startedAt: start, deadline };
    if (i === spec.sections.length - 1) return { phase: 'over', endedAt: end, timeUp: chosen > end };
    const until = end + spec.breakMin * 60_000;
    const started = marks.started[i + 1] ?? Infinity;
    const next = Math.min(started, until);
    if (started === Infinity && now < next) return { phase: 'break', next: i + 1, endedAt: end, until };
    start = Math.max(end, next);
  }
  return { phase: 'over', endedAt: start, timeUp: false };
}

/** First and last index (exclusive) of each section's questions. */
export function sectionRanges(counts: readonly number[]): [number, number][] {
  let at = 0;
  return counts.map((n) => [at, (at += n)]);
}
/** Minutes from start to end when every section is timed; 0 = no overall limit. */
export const examMinutes = (e: ExamSpec) =>
  e.sections.every((s) => s.minutes > 0)
    ? e.sections.reduce((n, s) => n + s.minutes, 0) + e.breakMin * (e.sections.length - 1)
    : 0;
export const examQuestions = (e: ExamSpec) => e.sections.reduce((n, s) => n + s.quantity, 0);

export type ExamError = 'sections' | 'categories' | 'quantity' | 'total';
/** A specification the page may start; everything else is explained, never corrected silently. */
export function examError(e: ExamSpec): ExamError | null {
  if (!e.sections.length || e.sections.length > MAX_SECTIONS) return 'sections';
  if (e.sections.some((s) => !s.categories.length)) return 'categories';
  if (e.sections.some((s) => !Number.isInteger(s.quantity) || s.quantity < 1)) return 'quantity';
  return examQuestions(e) > 100 ? 'total' : null;
}
/** A stored specification (template, session of another device); null when it is not usable. */
export function readExam(x: unknown, known: readonly string[]): ExamSpec | null {
  const o = x as Partial<ExamSpec> | null | undefined;
  if (!o || typeof o !== 'object' || !Array.isArray(o.sections)) return null;
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
  const sections = (o.sections as Partial<ExamSection>[]).map((s): ExamSection => ({
    title: text(s?.title, 80),
    categories: Array.isArray(s?.categories) ? s.categories.filter((c) => known.includes(c)) : [],
    level: ([1, 2, 3, 4, 5] as unknown[]).includes(s?.level) ? (s!.level as Difficulty) : 'mixed',
    quantity: Number(s?.quantity),
    minutes: (SECTION_MINUTES as readonly unknown[]).includes(s?.minutes) ? s!.minutes! : 0,
  }));
  const e: ExamSpec = {
    title: text(o.title, 80),
    instructions: text(o.instructions, 2000),
    sections,
    breakMin: (BREAK_MINUTES as readonly unknown[]).includes(o.breakMin) ? o.breakMin! : 0,
    review: o.review === 'forward' ? 'forward' : 'section',
  };
  return examError(e) ? null : e;
}

export interface SectionResult {
  title: string;
  questions: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  /** assessable questions (scoring.ts) */
  assessable: number;
  percent: number | null;
}
/** The same outcomes and the same denominator as the score of the whole test, per section. */
export function sectionResults(s: LearningSession): SectionResult[] {
  const e = examOf(s);
  if (!e) return [];
  const items = s.items.filter((i): i is MathItem => i.kind === 'math');
  return sectionRanges(e.marks.counts).map(([from, to], i) => {
    const o = items.slice(from, to).map((it) => finalOutcome(it, 'test'));
    const count = (k: string) => o.filter((v) => v === k).length;
    const assessable = o.length - count('unassessable');
    return {
      title: e.spec.sections[i].title ?? '',
      questions: o.length,
      correct: count('correct'),
      incorrect: count('incorrect'),
      unanswered: count('unanswered'),
      assessable,
      percent: assessable ? Math.round((count('correct') / assessable) * 1000) / 10 : null,
    };
  });
}
/** Working time of a submitted exam: its sections without the breaks. Null when a section has no limit: then nobody knows how
 *  long it was worked on, and the active time counts as in every untimed test. */
export function examUsedMs(s: LearningSession): number | null {
  const x = examOf(s);
  if (!x || s.endedAt === null || !examMinutes(x.spec)) return null;
  const { spec: e, marks } = x;
  let used = 0;
  let start = s.startedAt;
  for (let i = 0; i < e.sections.length; i++) {
    const m = e.sections[i].minutes;
    const end = Math.min(marks.ended[i] ?? Infinity, m > 0 ? start + m * 60_000 : Infinity, s.endedAt);
    used += Math.max(0, end - start);
    if (end >= s.endedAt) break;
    start = Math.min(marks.started[i + 1] ?? Infinity, end + e.breakMin * 60_000);
  }
  return used;
}
