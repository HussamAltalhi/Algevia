// Algevia 4.0 Release X (D04, D-87): which exercise types the published datasets hold, and at which levels. Concepts name
// the types that test them ("C35/walks"), so that an answer is evidence only for what it needed; this reads the truth
// from the data (about 3 s for 129,000 exercises) and checks the names against it.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Concept, ConceptTest } from '../../src/learn/types.ts';

/** category → type → levels it is published at, ascending */
export type ExerciseTypes = Map<string, Map<string, number[]>>;

const THREE_UNKNOWNS = 'three unknowns; the concept is elimination with two equations';
const BY_ELIMINATION = 'the exact solution lies within the accepted tolerance, so elimination answers it';

/**
 * Types that prove no single concept of the curriculum, with the reason: they can be answered without the concept their
 * name suggests, or test something no lesson teaches as a concept. Their answers count for the category only.
 */
export const UNTIED: Record<string, string> = {
  'C03/three_unknowns_legacy': THREE_UNKNOWNS,
  'C03/three_unknowns_missing_terms': THREE_UNKNOWNS,
  'C03/three_unknowns_signed': THREE_UNKNOWNS,
  'C03/three_unknowns_large': THREE_UNKNOWNS,
  'C03/three_unknowns_rearrange_first': THREE_UNKNOWNS,
  'C12/gs_2x2_tolerance': BY_ELIMINATION,
  'C12/gs_3x3_tolerance': BY_ELIMINATION,
  'C12/gs_3x3_until_tolerance': BY_ELIMINATION,
  'C18/factorialQuotient': 'only cancels factors of two factorials; nothing is arranged',
  'C31/simpson': 'for the cubics asked, the exact integral gives the same number',
  'CS10/cteWindow': 'asks for a window function or a WITH query, never both, and the type does not say which',
  'CS15/goBackN': 'go-back-N is taught with error control, not as a concept of its own',
  'CS20/cycleVertices': 'vertices on a cycle; the vertices a topological order leaves over are not the same',
  'CS22/bankersNeed': 'one subtraction with the formula given',
  'CS28/classFacts': 'reads multiplicities in a class diagram, which no lesson teaches as a concept',
  'CS28/refactorChoice': 'names of refactorings, which mostly concern neither coupling nor the SOLID principles',
  'CS28/refactorMatch': 'names of refactorings, which mostly concern neither coupling nor the SOLID principles',
  'CS29/decisionTable': 'evaluates conditions as true or false; no equivalence class is formed',
  'CS29/ruleCount': 'counts rules of a decision table; no equivalence class is formed',
};

export function readExerciseTypes(dataDir: string): ExerciseTypes {
  const found = new Map<string, Map<string, Set<number>>>();
  for (const root of readdirSync(dataDir, { withFileTypes: true })) {
    if (!root.isDirectory() || root.name === 'learn' || root.name === 'dictionaries') continue;
    for (const e of readdirSync(join(dataDir, root.name), { withFileTypes: true, recursive: true })) {
      if (!e.isFile() || !/^part-\d+\.json$/.test(e.name)) continue;
      const list = (
        JSON.parse(readFileSync(join(e.parentPath, e.name), 'utf8')) as {
          exercises: { category: string; subcategory: string; difficulty: number }[];
        }
      ).exercises;
      for (const x of list) {
        const c = found.get(x.category) ?? found.set(x.category, new Map()).get(x.category)!;
        (c.get(x.subcategory) ?? c.set(x.subcategory, new Set()).get(x.subcategory)!).add(x.difficulty);
      }
    }
  }
  return new Map(
    [...found].map(
      ([c, m]) => [c, new Map([...m].map(([t, l]) => [t, [...l].sort((a, b) => a - b)] as const))] as const,
    ),
  );
}

/** "C35" (every type of the category) or "C35/walks" (one type). */
export const splitEvidence = (e: string): { category: string; type: string | null } => {
  const [category, type] = e.split('/');
  return { category, type: type ?? null };
};

/** Every named type exists, and every type of a category that concepts name is tied to one, or listed in UNTIED. */
export function checkEvidence(concepts: readonly Concept[], types: ExerciseTypes): string[] {
  const errors: string[] = [];
  const tied = new Map<string, Set<string>>();
  for (const c of concepts)
    for (const e of c.evidence ?? []) {
      const { category, type } = splitEvidence(e);
      const known = types.get(category);
      if (!known || (type && !known.has(type))) {
        errors.push(`${c.id}: evidence ${e} is no published exercise type`);
        continue;
      }
      const t = tied.get(category) ?? tied.set(category, new Set()).get(category)!;
      for (const x of type ? [type] : known.keys()) t.add(x);
    }
  for (const [category, t] of tied)
    for (const x of types.get(category)!.keys())
      if (!t.has(x) && !UNTIED[`${category}/${x}`])
        errors.push(
          `concepts: exercise type ${category}/${x} is evidence for no concept (tie it, or say why in UNTIED)`,
        );
  return errors;
}

/** The published form: category, type ("*" = every type) and the levels it is asked at. */
export function conceptTests(c: Concept, types: ExerciseTypes): ConceptTest[] {
  return (c.evidence ?? []).map((e) => {
    const { category, type } = splitEvidence(e);
    const known = types.get(category);
    const levels = type ? (known?.get(type) ?? []) : [...new Set([...(known?.values() ?? [])].flat())].sort();
    return [category, type ?? '*', levels];
  });
}
