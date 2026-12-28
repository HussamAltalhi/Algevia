// Algevia 4.0 Release X (D04, D-87): the concepts name exercise types that are really published, at the right levels.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from '../../scripts/evidence.ts';
import { checkEvidence, readExerciseTypes, UNTIED } from '../../scripts/learn/exercise-types.ts';
import { loadContent } from '../../scripts/learn/model.ts';
import { ALL_CATEGORIES } from '../../src/engines/math/registry.ts';
import type { Concept, DomainReference, LearnIndex } from '../../src/learn/types.ts';

const DATA = join(REPO_ROOT, 'app/frontend/public/data');
const types = readExerciseTypes(DATA);
const { content } = loadContent(join(REPO_ROOT, 'data/source/learn'));
const index = JSON.parse(readFileSync(join(DATA, 'learn/manifest.json'), 'utf8')) as LearnIndex;
const concepts = index.domains.flatMap(
  (d) => (JSON.parse(readFileSync(join(DATA, `learn/${d.id}/reference.json`), 'utf8')) as DomainReference).concepts,
);
const as = (id: string, evidence: string[]) => ({ id, evidence }) as unknown as Concept;

describe('exercise types of the concepts', () => {
  it('are read from every category of the seven datasets', () =>
    expect([...types.keys()].sort()).toEqual(ALL_CATEGORIES.map((c) => c.id).sort()));
  it('every named type is published, and every type is tied to a concept or excused', () => {
    expect(checkEvidence(content.concepts, types)).toEqual([]);
    for (const k of Object.keys(UNTIED)) expect(types.get(k.split('/')[0])?.has(k.split('/')[1]), k).toBe(true);
  });
  it('reports an unknown type, an unknown category and a type nobody claims', () => {
    expect(checkEvidence([as('a', ['C35/nope']), as('b', ['C99'])], types)).toEqual([
      'a: evidence C35/nope is no published exercise type',
      'b: evidence C99 is no published exercise type',
    ]);
    const left = checkEvidence([as('a', ['C35/walks'])], types);
    expect(left.length).toBe(types.get('C35')!.size - 1);
  });
  it('the published form lists each type with the levels it is asked at', () => {
    for (const c of concepts) {
      expect(!!c.tests, c.id).toBe(!!c.evidence);
      for (const [category, type, levels] of c.tests ?? []) {
        expect(c.evidence, c.id).toContain(category);
        const known = types.get(category)!;
        const want = type === '*' ? [...new Set([...known.values()].flat())].sort() : known.get(type);
        expect(levels, `${c.id} ${category}/${type}`).toEqual(want);
      }
    }
  });
});
