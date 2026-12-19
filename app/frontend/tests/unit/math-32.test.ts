// Algevia 3.5 Release O (D-77): the mathematics extension dataset 3.2.0 — thirteen new subjects (C24–C36) whose
// answers are answer forms; engines, independent verifiers, assessment, published data. Datasets 2.1.0, 3.0.0 and
// 3.1.0 are untouched.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Difficulty, Exercise } from '../../src/core/types.ts';
import { Rat } from '../../src/core/rational.ts';
import {
  CATEGORIES,
  EXT_CATEGORIES,
  M31_CATEGORIES,
  M32_CATEGORIES,
  M32_DATASET,
  M32_TOTAL_TARGET,
  MATH_CATEGORIES,
  extraDatasetOf,
  generateBatch,
  isM31Category,
  isM32Category,
} from '../../src/engines/math/registry.ts';
import { answerSpec, assess, expectedAnswer, type AnswerSpec } from '../../src/learning/assess.ts';
import { mathRef } from '../../src/learning/record.ts';
import type { Form } from '../../src/learning/forms.ts';
import { STRINGS } from '../../src/i18n/strings.ts';

const DATA = join(import.meta.dirname, '..', '..', 'public', 'data');
const json = (p: string) => JSON.parse(readFileSync(join(DATA, p), 'utf8'));
const LEVELS = [1, 2, 3, 4, 5] as Difficulty[];
const batch = (cat: string, L: Difficulty, n = 40, seed = 'unit-32') =>
  generateBatch({ categoryId: cat, difficulty: L, quantity: n, seed }).exercises;
const formOf = (ex: Exercise) => (ex.answer.value as { form: Form }).form;

/** A different answer of the same form: a number + 1, a set or tuple with its first item changed, another choice. */
function wrong(f: Form): Form {
  if (f.t === 'num') return { ...f, c: [Rat.parse(f.c[0]).add(1).toString(), f.c[1], f.c[2], f.c[3]] };
  if (f.t === 'set' || f.t === 'multiset' || f.t === 'tuple') {
    const first = wrong(f.items[0]);
    // a set must stay a set of distinct numbers: if the changed item collides, drop the first item instead
    const clash = f.items.slice(1).some((x) => JSON.stringify(x) === JSON.stringify(first));
    return { ...f, items: clash ? f.items.slice(1) : [first, ...f.items.slice(1)] };
  }
  if (f.t === 'choice') return { ...f, k: (f.k + 1) % f.options.length };
  return f;
}

describe('registry: dataset 3.2.0 stays apart from 2.1.0, 3.0.0 and 3.1.0', () => {
  it('thirteen categories C24–C36, 32,500, own dataset id and version; earlier datasets unchanged', () => {
    expect(M32_CATEGORIES.map((c) => c.id)).toEqual(Array.from({ length: 13 }, (_, i) => `C${24 + i}`));
    expect(M32_TOTAL_TARGET).toBe(32500);
    expect(M32_DATASET).toMatchObject({ id: 'algevia-math-32', version: '3.2.0', dir: 'mathematics-32' });
    expect(CATEGORIES).toHaveLength(15);
    expect(EXT_CATEGORIES).toHaveLength(6);
    expect(M31_CATEGORIES).toHaveLength(3);
    expect(MATH_CATEGORIES).toHaveLength(37);
    expect(M32_CATEGORIES.every((c) => c.dataset === 'm32' && isM32Category(c.id) && !isM31Category(c.id))).toBe(true);
    expect(new Set(M32_CATEGORIES.map((c) => c.slug)).size).toBe(13);
    expect(extraDatasetOf('C30')).toBe(M32_DATASET);
  });
  it('a learning record of a 3.2.0 exercise carries dataset version 3.2.0', () => {
    const ex = batch('C24', 3, 1)[0];
    expect(mathRef({ ...ex, id: 'C24-L3-000001' }, '2.1.0')).toMatchObject({ datasetVersion: '3.2.0' });
  });
});

describe('engines: every generated exercise is verified, deterministic, assessable and translated', () => {
  for (const c of M32_CATEGORIES)
    it(`${c.id} ${c.slug}: five levels, verified, same seed → same exercises, displayed answer accepted`, () => {
      for (const L of LEVELS) {
        const a = batch(c.id, L);
        expect(a, `${c.id} L${L}`).toHaveLength(40);
        expect(a.every((e) => e.difficulty === L && e.verification.passed && c.engine.verify(e).passed)).toBe(true);
        expect(batch(c.id, L).map((e) => e.fingerprint)).toEqual(a.map((e) => e.fingerprint));
        for (const ex of a.slice(0, 10)) {
          expect(Object.keys(ex.answer.value as object)).toEqual(['form']);
          const spec = answerSpec(ex) as AnswerSpec;
          expect(spec.assessable, ex.id).toBe(true);
          expect(assess(spec, expectedAnswer(spec)).outcome, ex.id).toBe('correct');
          // every instruction and step label exists in both languages
          for (const lang of ['en', 'ar'] as const) {
            expect(STRINGS[lang][ex.question.instructionKey as keyof (typeof STRINGS)['en']], ex.id).toBeTruthy();
            for (const s of ex.solutionSteps)
              expect(STRINGS[lang][`step.${s.k}` as keyof (typeof STRINGS)['en']], `${ex.id} ${s.k}`).toBeTruthy();
          }
          expect(ex.solutionSteps.at(-1)!.k).toBe('result');
        }
      }
    });
  it('verification rejects a wrong answer of every category and level', () => {
    for (const c of M32_CATEGORIES)
      for (const L of LEVELS)
        for (const ex of batch(c.id, L, 8)) {
          const bad = { ...ex, answer: { ...ex.answer, value: { form: wrong(formOf(ex)) } } };
          expect(c.engine.verify(bad).passed, `${ex.id} ${JSON.stringify(formOf(ex))}`).toBe(false);
        }
  });
});

describe('published dataset 3.2.0', () => {
  const root = json('mathematics-32/manifest.json');
  it('root manifest: own id and version, beside baseline 2.1.0, 32,500 records; earlier roots unchanged', () => {
    expect(root).toMatchObject({
      datasetId: 'algevia-math-32',
      datasetVersion: '3.2.0',
      kind: 'extension',
      baseline: '2.1.0',
      answerForms: true,
    });
    expect(root.categories.map((c: { id: string }) => c.id)).toEqual(M32_CATEGORIES.map((c) => c.id));
    expect(root.totals).toMatchObject({ target: 32500, count: 32500 });
    expect(json('manifest.json').totals.count).toBe(51000);
    expect(json('mathematics-ext/manifest.json').totals.count).toBe(10500);
    expect(json('mathematics-31/manifest.json').totals.count).toBe(6000);
  });
  it('every chunk matches its checksum; ids and fingerprints unique; every record verified; stamped by SymPy', () => {
    const ids = new Set<string>();
    const fps = new Set<string>();
    let n = 0;
    for (const c of root.categories) {
      const man = json(c.manifest);
      expect(man.validation.sympy, c.id).toMatch(/^passed \(/);
      expect(man.version).toBe('3.2.0');
      expect(man.exerciseCount).toBe(2500);
      for (const f of man.files) {
        const buf = readFileSync(join(DATA, c.manifest, '..', f.path));
        expect(createHash('sha256').update(buf).digest('hex')).toBe(f.sha256);
        const chunk = JSON.parse(buf.toString('utf8')) as { exercises: Exercise[] };
        for (const ex of chunk.exercises) {
          n++;
          ids.add(ex.id);
          fps.add(`${ex.category}|${ex.fingerprint}`);
          expect(ex.verification.passed).toBe(true);
        }
      }
    }
    expect(n).toBe(32500);
    expect(ids.size).toBe(32500);
    expect(fps.size).toBe(32500);
  });
});
