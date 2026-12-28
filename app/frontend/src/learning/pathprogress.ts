// Algevia 4.0 Release X (D05, D09, D-87): how far a learning path is, on two scales that are shown side by side and never
// added (docs/ASSESSMENT.md §28): lessons finished (reading) and concepts shown (evidence).
import type { ConceptMap } from '../learn/graph.ts';
import { shown, understood, type ConceptState } from './concepts.ts';
import { masteryOf, type Mastery, type MasteryMap } from './mastery.ts';
import { categoryReached, type LearningGoal } from './plan.ts';

export interface PathProgress {
  lessons: number;
  /** marked as finished by the learner */
  finished: number;
  /** finished, or every concept of the lesson is shown */
  done: number;
  concepts: number;
  shown: number;
}
export function pathProgress(
  path: readonly string[],
  m: ConceptMap,
  states: ReadonlyMap<string, ConceptState>,
  finished: (lesson: string) => boolean,
): PathProgress {
  const taught = new Map(path.map((l) => [l, [] as (ConceptState | undefined)[]]));
  for (const c of m.values()) if (c.lesson) taught.get(c.lesson)?.push(states.get(c.id));
  const all = [...taught.values()].flat();
  return {
    lessons: path.length,
    finished: path.filter(finished).length,
    done: path.filter((l) => finished(l) || understood(taught.get(l)!)).length,
    concepts: all.length,
    shown: all.filter(shown).length,
  };
}

export type GoalProgress =
  | { unit: 'lessons' | 'concepts'; done: number; total: number; reached: boolean }
  | { unit: 'category'; mastery: Mastery; reached: boolean };
export function goalProgress(g: LearningGoal, mastery: MasteryMap, path: PathProgress | null): GoalProgress | null {
  if (g.kind === 'category')
    return { unit: 'category', mastery: masteryOf(mastery, g.target), reached: categoryReached(mastery, g) };
  if (!path) return null;
  const [unit, done, total] =
    g.kind === 'lessons'
      ? (['lessons', path.done, path.lessons] as const)
      : (['concepts', path.shown, path.concepts] as const);
  return { unit, done, total, reached: total > 0 && done >= total };
}
