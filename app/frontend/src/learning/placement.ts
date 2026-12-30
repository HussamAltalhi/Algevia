// Algevia 4.0 Release X (D01, D-87): the diagnostic of a learning path (docs/ASSESSMENT.md §26). Topics with exercises are
// asked through the diagnostic test of §15 (two questions per category, levels 2 and 4: same runner, same scoring); topics
// without exercises through a knowledge question of their lesson, another one each time. The placement is read from the answers alone:
// the same answers give the same suggestion, and no answer gives "not enough evidence".
import { conceptMap, prerequisitesOf, type ConceptMap } from '../learn/graph.ts';
import type { GraphConcept, LearnIndex } from '../learn/types.ts';
import { allPlaces } from '../learn/places.ts';
import type { CheckAnswer } from './concepts.ts';
import { dayOf } from './metrics.ts';
import { diagnosticReport, kindOf } from './tests.ts';
import type { LearningSession } from './types.ts';

export const DIAGNOSTIC_KIND = 'diagnostic';
/** The knowledge questions answered in a diagnostic (a personal item, synchronised only with the lesson records). */
export interface DiagnosticRun {
  path: string;
  at: number;
  /** `at`: when it was answered; absent in the first records, which stand at the time of the run */
  answers: { lesson: string; check: string; ok: boolean; at?: number }[];
}
/** Stored values are untrusted. */
export function readRun(x: unknown): DiagnosticRun | null {
  const o = x as Partial<DiagnosticRun> | null;
  if (!o || typeof o !== 'object' || typeof o.path !== 'string' || !Number.isFinite(o.at) || !Array.isArray(o.answers))
    return null;
  const answers = o.answers.filter(
    (a) =>
      !!a &&
      typeof a.lesson === 'string' &&
      typeof a.check === 'string' &&
      typeof a.ok === 'boolean' &&
      (a.at === undefined || Number.isFinite(a.at)),
  );
  return { path: o.path, at: o.at!, answers };
}
/** When each path was last asked about by a diagnostic of its own. A question can belong to several paths, so an answer
 *  given for one of them also places lessons of another, but that is no diagnostic of the other one. */
export function askedPaths(
  sessions: readonly LearningSession[],
  runs: readonly DiagnosticRun[],
): ReadonlyMap<string, number> {
  const last = new Map<string, number>();
  const at = (path: string, time: number) => last.set(path, Math.max(time, last.get(path) ?? 0));
  for (const r of runs) for (const a of r.answers) at(r.path, a.at ?? r.at);
  for (const s of sessions) if (s.status === 'completed' && s.config?.path) at(s.config.path, s.endedAt ?? s.updatedAt);
  return last;
}
export const runAnswers = (runs: readonly DiagnosticRun[]): CheckAnswer[] =>
  runs.flatMap((r) => r.answers.map((a) => ({ ...a, at: a.at ?? r.at })));

export interface DiagnosticPlan {
  /** what the path builds on: lessons of directly required concepts outside the path, foundations first */
  before: string[];
  lessons: string[];
  /** exercise categories of the topics, in lesson order: two questions each */
  categories: string[];
  /** lessons without exercises: one knowledge question each */
  checks: string[];
}
const isCategory = (x: string) => /^CS?\d/.test(x);
/** The exercise categories of the topic a lesson belongs to. */
export const lessonCategories = (x: LearnIndex): Map<string, string[]> =>
  new Map(allPlaces(x).map((p) => [p.entry.id, (p.topic.covers ?? []).filter(isCategory)]));

export function lessonsBefore(path: readonly string[], m: ConceptMap): string[] {
  const own = new Set(path);
  const taught = [...m.values()].filter((c) => c.lesson && own.has(c.lesson));
  const direct = new Set(taught.flatMap((c) => c.requires).flatMap((r) => m.get(r)?.lesson ?? []));
  // foundations first: the order of the whole prerequisite walk
  const order = prerequisitesOf(
    m,
    taught.map((c) => c.id),
  ).flatMap((c) => c.lesson ?? []);
  return [...new Set(order)].filter((l) => direct.has(l) && !own.has(l));
}
export function diagnosticPlan(
  path: readonly string[],
  x: LearnIndex,
  all: readonly { concepts: GraphConcept[] }[],
): DiagnosticPlan {
  const categories = lessonCategories(x);
  const before = lessonsBefore(path, conceptMap(all));
  const every = [...before, ...path];
  return {
    before,
    lessons: [...path],
    categories: [...new Set(every.flatMap((l) => categories.get(l) ?? []))],
    checks: every.filter((l) => !categories.get(l)?.length),
  };
}

/** The question a diagnostic asks of a lesson: the first one not answered yet, wherever; when all were, the one answered
 *  longest ago (D-90: before, it was always the first question, which the learner had seen by then). */
export function nextCheck<C extends { id: string }>(
  lesson: string,
  checks: readonly C[],
  answers: readonly CheckAnswer[],
): C {
  const last = (c: C) =>
    Math.max(0, ...answers.filter((a) => a.lesson === lesson && a.check === c.id).map((a) => a.at));
  return checks.reduce((best, c) => (last(c) < last(best) ? c : best));
}

/**
 * known       the question of level 4, or the lesson's question, was answered correctly
 * partly      only the question of level 2 was
 * start       there were answers and none was right
 * unanswered  asked, but nothing was answered
 * notAsked    no diagnostic asked about it
 */
export type Placement = 'known' | 'partly' | 'start' | 'unanswered' | 'notAsked';
export interface LessonPlacement {
  lesson: string;
  /** before the path: something it builds on */
  before: boolean;
  placement: Placement;
  /** the answers it was read from; level null = a knowledge question */
  asked: { level: number | null; ok: boolean | null }[];
  /** where to continue practising (§15): 1, 3 or 5; null for a knowledge question */
  level: number | null;
  at: number | null;
}

/** The latest diagnostic answers for a category (submitted diagnostic tests only). */
function latestRow(category: string, sessions: readonly LearningSession[]) {
  const done = sessions
    .filter((s) => s.activity === 'math' && s.mode === 'test' && s.status === 'completed')
    .filter((s) => kindOf(s.config) === 'diagnostic')
    .sort((a, b) => (b.endedAt ?? b.updatedAt) - (a.endedAt ?? a.updatedAt) || (a.id < b.id ? 1 : -1));
  for (const s of done) {
    const row = diagnosticReport(s).find((r) => r.category === category);
    if (row) return { row, at: s.endedAt ?? s.updatedAt };
  }
  return null;
}

export function placeLessons(
  plan: DiagnosticPlan,
  x: LearnIndex,
  sessions: readonly LearningSession[],
  runs: readonly DiagnosticRun[],
): LessonPlacement[] {
  const categories = lessonCategories(x);
  const answers = runAnswers(runs).sort((a, b) => a.at - b.at);
  return [...plan.before, ...plan.lessons].map((lesson): LessonPlacement => {
    const before = plan.before.includes(lesson);
    const none: LessonPlacement = { lesson, before, placement: 'notAsked', asked: [], level: null, at: null };
    const category = categories.get(lesson)?.[0];
    if (!category) {
      // the latest day decides, and on it the first answer, whichever question was asked (§26)
      const own = answers.filter((q) => q.lesson === lesson);
      const a = own.find((q) => dayOf(q.at) === dayOf(own.at(-1)!.at));
      return a
        ? {
            lesson,
            before,
            placement: a.ok ? 'known' : 'start',
            asked: [{ level: null, ok: a.ok }],
            level: null,
            at: a.at,
          }
        : none;
    }
    const got = latestRow(category, sessions);
    if (!got) return none;
    const asked = got.row.results.map((r) => ({
      level: r.level,
      ok: r.outcome === 'correct' ? true : r.outcome === 'incorrect' ? false : null,
    }));
    const placement: Placement = asked.every((a) => a.ok === null)
      ? 'unanswered'
      : got.row.placement === 'level4'
        ? 'known'
        : got.row.placement === 'level2'
          ? 'partly'
          : 'start';
    return { lesson, before, placement, asked, level: got.row.suggestedLevel, at: got.at };
  });
}

export interface StartingPoint {
  /** null: every question was solved, or there is not enough evidence */
  lesson: string | null;
  why: 'start' | 'partly' | 'solved' | 'noEvidence';
}
/** Where to begin: the first topic with no right answer, else the first that was solved only at level 2. */
export function startingPoint(list: readonly LessonPlacement[]): StartingPoint {
  for (const why of ['start', 'partly'] as const) {
    const hit = list.find((p) => p.placement === why);
    if (hit) return { lesson: hit.lesson, why };
  }
  return { lesson: null, why: list.some((p) => p.placement === 'known') ? 'solved' : 'noEvidence' };
}
