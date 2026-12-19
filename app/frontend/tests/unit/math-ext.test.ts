// Algevia 3.0 Release C (D-65): the extension dataset 3.0.0 — categories C15–C20, their engines and independent
// verifiers, the published manifests, the answer forms and the dataset version a learning record carries.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Difficulty, Exercise } from '../../src/core/types.ts';
import {
  ALL_CATEGORIES,
  MATH_CATEGORIES,
  CATEGORIES,
  EXT_CATEGORIES,
  EXT_DATASET,
  EXT_TOTAL_TARGET,
  TOTAL_TARGET,
  byId,
  generateBatch,
  isExtCategory,
  levelQuotas,
  regenerate,
} from '../../src/engines/math/registry.ts';
import { bezout, euclid, gcd, mod } from '../../src/engines/math/numbers.ts';
import { binom, charPolyTex } from '../../src/engines/math/discrete.ts';
import { answerSpec, assess, type AnswerSpec } from '../../src/learning/assess.ts';
import { mathRef } from '../../src/learning/record.ts';

const DATA = join(import.meta.dirname, '..', '..', 'public', 'data');
const json = (p: string) => JSON.parse(readFileSync(join(DATA, p), 'utf8'));
const LEVELS = [1, 2, 3, 4, 5] as Difficulty[];

describe('registry: the extension stays apart from the baseline', () => {
  it('baseline unchanged (15 targets, 51,000); extension 6 categories, 10,500; ids unique', () => {
    expect(CATEGORIES).toHaveLength(15);
    expect(TOTAL_TARGET).toBe(51000);
    expect(EXT_CATEGORIES.map((c) => c.id)).toEqual(['C15', 'C16', 'C17', 'C18', 'C19', 'C20']);
    expect(EXT_TOTAL_TARGET).toBe(10500);
    expect(new Set(MATH_CATEGORIES.map((c) => c.id)).size).toBe(37); // + C21–C23 of 3.1.0 (Release J, D-72) and C24–C36 of 3.2.0 (Release O, D-77)
    expect(new Set(ALL_CATEGORIES.map((c) => c.id)).size).toBe(66); // + 9 + 7 + 13 computer science (Release D, K, P)
    expect(new Set(ALL_CATEGORIES.map((c) => c.slug)).size).toBe(66);
    expect(EXT_CATEGORIES.every((c) => c.dataset === 'ext' && isExtCategory(c.id))).toBe(true);
    expect(CATEGORIES.some((c) => isExtCategory(c.id))).toBe(false);
    expect(byId('C19').engine.id).toBe('C19');
    expect(EXT_CATEGORIES.map((c) => levelQuotas(c))).toEqual([
      [400, 400, 400, 400, 400],
      [400, 400, 400, 400, 400],
      [400, 400, 400, 400, 400],
      [100, 100, 100, 100, 100],
      [400, 400, 400, 400, 400],
      [400, 400, 400, 400, 400],
    ]);
  });
});

describe('extension generators: every category and level', () => {
  for (const c of EXT_CATEGORIES)
    for (const L of LEVELS)
      it(`${c.id} L${L}: verified, unique, exact integer answers, steps, reproducible`, () => {
        const r = generateBatch({ categoryId: c.id, difficulty: L, quantity: 15, seed: `ext-${c.id}-${L}` });
        expect(r.produced).toBe(15);
        expect(new Set(r.exercises.map((e) => e.fingerprint)).size).toBe(15);
        for (const e of r.exercises) {
          expect(e.verification.passed).toBe(true);
          expect(e.solutionSteps.length).toBeGreaterThanOrEqual(2);
          expect(e.solutionSteps.at(-1)!.k).toBe('result');
          expect(byId(c.id).engine.subcategories).toContain(e.subcategory);
          const v = e.answer.value as { value?: number; values?: number[] };
          const ints = v.values ?? [v.value!];
          expect(ints.every(Number.isSafeInteger)).toBe(true);
          if (v.values) expect([...v.values].sort((a, b) => a - b)).toEqual(v.values);
        }
        const again = regenerate(c.id, r.exercises[3].seed, L)!;
        expect(again.fingerprint).toBe(r.exercises[3].fingerprint);
        expect(again.answer).toEqual(r.exercises[3].answer);
      });
});

/** A wrong answer of the same shape. */
function tamper(e: Exercise): Exercise {
  const v = e.answer.value as { value?: number; values?: number[] };
  const value = v.values ? { values: [v.values[0] - 1, ...v.values.slice(1)] } : { value: v.value! + 1 };
  return { ...e, answer: { ...e.answer, value } };
}

describe('extension verifiers reject wrong answers', () => {
  for (const c of EXT_CATEGORIES)
    it(`${c.id}: every level, an answer off by one fails verification`, () => {
      for (const L of LEVELS)
        for (const e of generateBatch({ categoryId: c.id, difficulty: L, quantity: 8, seed: `bad-${c.id}-${L}` })
          .exercises)
          expect(c.engine.verify(tamper(e)).passed).toBe(false);
    });
});

describe('number theory helpers (property)', () => {
  it('Euclid: every line is a = q·b + r with 0 ≤ r < b, and the last divisor is the gcd', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 100000 }), fc.integer({ min: 1, max: 100000 }), (x, y) => {
        const [a, b] = x >= y ? [x, y] : [y, x];
        const ds = euclid(a, b);
        const okLines = ds.every((d) => d.a === d.q * d.b + d.r && d.r >= 0 && d.r < d.b);
        let g = 0;
        for (let k = 1; k <= b; k++) if (a % k === 0 && b % k === 0) g = k;
        return okLines && ds.at(-1)!.b === g && gcd(a, b) === g;
      }),
    );
  });
  it('Bézout: s·a + t·n = 1 whenever gcd(a, n) = 1, and s mod n is the inverse', () => {
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 5000 }), fc.integer({ min: 1, max: 5000 }), (n, a0) => {
        const a = (a0 % (n - 1)) + 1;
        if (gcd(a, n) !== 1) return true;
        const [s, t] = bezout(a, n);
        return s * a + t * n === 1 && (a * mod(s, n)) % n === 1;
      }),
    );
  });
  it('binomial coefficients agree with Pascal’s rule', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 50 }), fc.integer({ min: 1, max: 50 }), (n, r0) => {
        const r = r0 % (n + 1);
        return binom(n, r) === binom(n - 1, r - 1) + binom(n - 1, r) || r === 0 || r === n;
      }),
    );
  });
  it('characteristic polynomial text has no zero term and no unit coefficient', () => {
    expect(charPolyTex(5, 6)).toBe('\\lambda^{2} - 5\\lambda + 6 = 0');
    expect(charPolyTex(-1, -6)).toBe('\\lambda^{2} + \\lambda - 6 = 0');
    expect(charPolyTex(0, -4)).toBe('\\lambda^{2} - 4 = 0');
    expect(charPolyTex(3, 0)).toBe('\\lambda^{2} - 3\\lambda = 0');
  });
  it('random seeds: every generated exercise of every extension category verifies (property)', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...EXT_CATEGORIES),
        fc.constantFrom(...LEVELS),
        fc.string({ minLength: 1, maxLength: 12 }),
        (c, L, seed) => {
          const r = generateBatch({ categoryId: c.id, difficulty: L, quantity: 1, seed });
          const e = r.exercises[0];
          return r.produced === 1 && e.verification.passed && c.engine.verify(e).passed;
        },
      ),
      { numRuns: 300 },
    );
  });
});

describe('published extension dataset 3.0.0', () => {
  const root = json('mathematics-ext/manifest.json');
  it('root manifest: separate id and version, beside baseline 2.1.0, 10,500 records', () => {
    expect(root).toMatchObject({
      datasetId: EXT_DATASET.id,
      datasetVersion: '3.0.0',
      kind: 'extension',
      baseline: '2.1.0',
    });
    expect(root.categories.map((c: { id: string }) => c.id)).toEqual(EXT_CATEGORIES.map((c) => c.id));
    expect(root.totals).toMatchObject({ target: 10500, count: 10500 });
    const base = json('manifest.json');
    expect(base.datasetVersion).toBe('2.1.0');
    expect(base.categories).toHaveLength(15);
    expect(base.totals.count).toBe(51000);
  });
  it('every chunk matches its checksum; ids and fingerprints unique; manifests stamped by SymPy', () => {
    const ids = new Set<string>();
    const fps = new Set<string>();
    let n = 0;
    for (const c of root.categories) {
      const man = json(c.manifest);
      expect(man.validation.sympy).toMatch(/^passed \(/);
      expect(man.version).toBe('3.0.0');
      for (const f of man.files) {
        const buf = readFileSync(join(DATA, c.manifest, '..', f.path));
        expect(createHash('sha256').update(buf).digest('hex')).toBe(f.sha256);
        for (const e of JSON.parse(buf.toString('utf8')).exercises as Exercise[]) {
          ids.add(e.id);
          fps.add(`${e.category}|${e.fingerprint}`);
          n++;
        }
      }
    }
    expect(n).toBe(10500);
    expect(ids.size).toBe(10500);
    expect(fps.size).toBe(10500);
  });
});

describe('answer forms and learning records', () => {
  const one = generateBatch({ categoryId: 'C16', difficulty: 4, quantity: 1, seed: 'form-1' }).exercises[0];
  const eig = generateBatch({ categoryId: 'C19', difficulty: 5, quantity: 1, seed: 'form-2' }).exercises[0];
  it('{value}: one field, exact comparison (12/2 = 6, Arabic-Indic digits accepted)', () => {
    const s = answerSpec(one) as AnswerSpec;
    expect(s.assessable).toBe(true);
    expect(s.parts.map((p) => [p.id, p.layout, p.cols])).toEqual([['value', 'fields', 1]]);
    const v = (one.answer.value as { value: number }).value;
    const arabic = String(v).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
    expect(assess(s, { value: [String(v)] }).outcome).toBe('correct');
    expect(assess(s, { value: [`${2 * v}/2`] }).outcome).toBe('correct');
    expect(assess(s, { value: [arabic] }).outcome).toBe('correct');
    expect(assess(s, { value: [String(v + 1)] }).outcome).toBe('incorrect');
  });
  it('{values}: one row of the eigenvalues in ascending order', () => {
    const s = answerSpec(eig) as AnswerSpec;
    const vals = (eig.answer.value as { values: number[] }).values;
    expect(s.parts.map((p) => [p.id, p.layout, p.cols])).toEqual([['values', 'vector', 3]]);
    expect(assess(s, { values: vals.map(String) }).outcome).toBe('correct');
    expect(assess(s, { values: [String(vals[0] + 1), ...vals.slice(1).map(String)] }).outcome).not.toBe('correct');
  });
  it('a published extension exercise records dataset 3.0.0; a baseline one keeps the baseline version', () => {
    const pub = { ...one, id: 'C16-L4-000001' };
    expect(mathRef(pub, '2.1.0').datasetVersion).toBe('3.0.0');
    const base = generateBatch({ categoryId: 'C04', difficulty: 1, quantity: 1, seed: 'b' }).exercises[0];
    expect(mathRef({ ...base, id: 'C04-L1-000001' }, '2.1.0').datasetVersion).toBe('2.1.0');
  });
});
