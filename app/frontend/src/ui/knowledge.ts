// Release X: everything the personal-learning pages are computed from, read once and kept current. Nothing derived is
// stored; the rules live in src/learning/.
import { useMemo } from 'react';
import { conceptMap, type ConceptMap } from '../learn/graph.ts';
import { lessonAnswers, useCardRecords, useLessonRecords, type LessonRecords } from '../learn/records.ts';
import type { GraphConcept } from '../learn/types.ts';
import { checkStates, conceptStates, type CheckAnswer, type ConceptState } from '../learning/concepts.ts';
import { DIAGNOSTIC_KIND, readRun, runAnswers, type DiagnosticRun } from '../learning/placement.ts';
import { readRevision, REVISION_KIND, revisionAnswers, type RevisionRun } from '../learning/revision.ts';
import { useItems } from '../learning/store.ts';
import { useLearning } from './learning.tsx';

/** Null while loading. */
export function useDiagnosticRuns(): DiagnosticRun[] | null {
  const items = useItems(DIAGNOSTIC_KIND);
  return useMemo(() => items && items.flatMap((i) => readRun(i.data) ?? []), [items]);
}
export function useRevisions(): (RevisionRun & { id: string })[] | null {
  const items = useItems(REVISION_KIND);
  return useMemo(
    () =>
      items &&
      items
        .flatMap((i) => {
          const r = readRevision(i.data);
          return r ? [{ ...r, id: i.id }] : [];
        })
        .sort((a, b) => b.at - a.at),
    [items],
  );
}
/** Every answer to a knowledge question: in lessons, diagnostics and revision sessions. */
export function useCheckAnswers(lessons: LessonRecords | null): CheckAnswer[] | null {
  const runs = useDiagnosticRuns();
  const revisions = useRevisions();
  return useMemo(
    () =>
      lessons && runs && revisions
        ? [...lessonAnswers(lessons), ...runAnswers(runs), ...revisionAnswers(revisions)]
        : null,
    [lessons, runs, revisions],
  );
}

export function useKnowledge() {
  const data = useLearning();
  const lessons = useLessonRecords();
  const cards = useCardRecords();
  const runs = useDiagnosticRuns();
  const revisions = useRevisions();
  const answers = useCheckAnswers(lessons);
  return useMemo(
    () =>
      data && lessons && cards && runs && revisions && answers
        ? { ...data, lessons, cards, runs, revisions, answers, checks: checkStates(answers) }
        : null,
    [data, lessons, cards, runs, revisions, answers],
  );
}
export type Knowledge = NonNullable<ReturnType<typeof useKnowledge>>;
export const isFinished = (k: Pick<Knowledge, 'lessons'>) => (lesson: string) => !!k.lessons.get(lesson)?.finishedAt;

export function useConceptStates<C extends GraphConcept>(
  k: Knowledge | null,
  all: { concepts: C[] }[] | null,
): { map: ConceptMap<C>; states: Map<string, ConceptState> } | null {
  const map = useMemo(() => all && conceptMap(all), [all]);
  return useMemo(
    () => (k && map ? { map, states: conceptStates(map.values(), k.events, k.checks, isFinished(k)) } : null),
    [k, map],
  );
}
