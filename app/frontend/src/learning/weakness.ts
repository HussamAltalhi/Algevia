// Algevia 4.0 Release X (D06, D-87): weak areas with their evidence (docs/ASSESSMENT.md §25). Weak = "developing": five or
// more independent answers and less than 70 % right. A missed knowledge question is one answer, so it is listed apart and
// never called weak. Nothing is listed below that evidence.
import { prerequisitesOf, type ConceptMap } from '../learn/graph.ts';
import { testedBy, type ConceptState, type ConceptStatus } from './concepts.ts';
import type { ReviewEntry } from './review.ts';

export interface Gap {
  id: string;
  status: ConceptStatus;
}
export interface Weakness {
  id: string;
  correct: number;
  n: number;
  accuracy: number;
  lastAt: number | null;
  levels: number[];
  /** exercises of the concept in the Mistake Bank that are not mastered there yet */
  openMistakes: number;
  /** required concepts, foundations first, that are weak, were missed or have too little evidence */
  gaps: Gap[];
  /** what to work on first: the deepest required concept that is itself weak or was missed, else the concept itself */
  root: string;
  /** other weak concepts that rest on this one */
  supports: number;
}
const GAP: readonly ConceptStatus[] = ['developing', 'missed', 'insufficient', 'none'];

export function weaknesses(m: ConceptMap, states: ReadonlyMap<string, ConceptState>, bank: ReviewEntry[]): Weakness[] {
  const weak = [...m.values()].filter((c) => states.get(c.id)?.status === 'developing');
  const needs = new Map(weak.map((c) => [c.id, prerequisitesOf(m, [c.id])] as const));
  const active = bank.filter((e) => !e.removed && e.status !== 'mastered');
  return weak
    .map((c): Weakness => {
      const x = states.get(c.id)!.exercises!;
      const gaps = needs.get(c.id)!.flatMap((p): Gap[] => {
        const status = states.get(p.id)?.status;
        return status && GAP.includes(status) ? [{ id: p.id, status }] : [];
      });
      return {
        id: c.id,
        correct: x.correct,
        n: x.n,
        accuracy: x.accuracy!,
        lastAt: x.lastAt,
        levels: x.levels,
        openMistakes: active.filter((e) => testedBy(c.tests, e.ref)).length,
        gaps,
        root: gaps.find((g) => g.status === 'developing' || g.status === 'missed')?.id ?? c.id,
        supports: weak.filter((o) => o.id !== c.id && needs.get(o.id)!.some((p) => p.id === c.id)).length,
      };
    })
    .sort((a, b) => b.supports - a.supports || a.accuracy - b.accuracy || (a.id < b.id ? -1 : 1));
}

/** Concepts without exercise evidence whose lesson question was answered wrongly last time. */
export const missedConcepts = (m: ConceptMap, states: ReadonlyMap<string, ConceptState>): string[] =>
  [...m.keys()].filter((id) => states.get(id)?.status === 'missed');
