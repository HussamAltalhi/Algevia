// Algevia 3.1 Release J (D-72): the extension dataset 3.1.0 — C21 quadratic equations, C22 complex numbers,
// C23 probability — whose answers are answer forms; engines, independent verifiers, assessment, published data.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Difficulty, Exercise } from '../../src/core/types.ts';
import { Rat } from '../../src/core/rational.ts';
import { QN } from '../../src/core/qfield.ts';
import {
  CATEGORIES,
  EXT_CATEGORIES,
  M31_CATEGORIES,
  M31_DATASET,
  M31_TOTAL_TARGET,
  MATH_CATEGORIES,
  extraDatasetOf,
  generateBatch,
  isExtCategory,
  isM31Category,
} from '../../src/engines/math/registry.ts';
import { polyTex, quadRoots, cxValue, type CxData } from '../../src/engines/math/algebra.ts';
import { probByEnumeration, probValue, type ProbData } from '../../src/engines/math/probability.ts';
import { answerSpec, assess, expectedAnswer, type AnswerSpec } from '../../src/learning/assess.ts';
import { mathRef } from '../../src/learning/record.ts';
import { formText, type Form } from '../../src/learning/forms.ts';

const DATA = join(import.meta.dirname, '..', '..', 'public', 'data');
const json = (p: string) => JSON.parse(readFileSync(join(DATA, p), 'utf8'));
const LEVELS = [1, 2, 3, 4, 5] as Difficulty[];
const batch = (cat: string, L: Difficulty, n = 60, seed = 'unit-31') =>
  generateBatch({ categoryId: cat, difficulty: L, quantity: n, seed }).exercises;
const formOf = (ex: Exercise) => (ex.answer.value as { form: Form }).form;
type ListForm = Extract<Form, { items: Form[] }>;

describe('registry: dataset 3.1.0 stays apart from 2.1.0 and 3.0.0', () => {
  it('three categories, 6,000, own dataset id and version; earlier datasets unchanged', () => {
    expect(M31_CATEGORIES.map((c) => c.id)).toEqual(['C21', 'C22', 'C23']);
    expect(M31_TOTAL_TARGET).toBe(6000);
    expect(M31_DATASET).toMatchObject({ id: 'algevia-math-31', version: '3.1.0', dir: 'mathematics-31' });
    expect(CATEGORIES).toHaveLength(15);
    expect(EXT_CATEGORIES).toHaveLength(6);
    expect(MATH_CATEGORIES).toHaveLength(37); // + C24–C36 of dataset 3.2.0 (Release O, D-77)
    expect(M31_CATEGORIES.every((c) => c.dataset === 'm31' && isM31Category(c.id) && !isExtCategory(c.id))).toBe(true);
    expect(extraDatasetOf('C22')).toBe(M31_DATASET);
  });
  it('a learning record of a 3.1.0 exercise carries dataset version 3.1.0', () => {
    const ex = batch('C21', 3, 1)[0];
    expect(mathRef({ ...ex, id: 'C21-L3-000001' }, '2.1.0')).toMatchObject({ datasetVersion: '3.1.0' });
  });
});

describe('engines: every generated exercise is verified, deterministic and assessable', () => {
  for (const c of M31_CATEGORIES)
    it(`${c.id}: five levels, verified, same seed → same exercises, displayed answer accepted`, () => {
      for (const L of LEVELS) {
        const a = batch(c.id, L);
        expect(a).toHaveLength(60);
        expect(a.every((e) => e.verification.passed && c.engine.verify(e).passed)).toBe(true);
        expect(batch(c.id, L).map((e) => e.fingerprint)).toEqual(a.map((e) => e.fingerprint));
        for (const ex of a.slice(0, 15)) {
          const spec = answerSpec(ex) as AnswerSpec;
          expect(spec.assessable).toBe(true);
          expect(assess(spec, expectedAnswer(spec)).outcome).toBe('correct');
        }
      }
    });
  it('verification rejects a wrong answer of every category', () => {
    for (const c of M31_CATEGORIES)
      for (const ex of batch(c.id, 3, 20)) {
        const f = formOf(ex);
        const bump = (x: Form): Form =>
          x.t === 'num' ? { ...x, c: [Rat.parse(x.c[0]).add(1).toString(), x.c[1], x.c[2], x.c[3]] } : x;
        const wrong: Form = f.t === 'set' ? { ...f, items: [bump(f.items[0]), ...f.items.slice(1)] } : bump(f);
        const bad = { ...ex, answer: { ...ex.answer, value: { form: wrong } } };
        expect(c.engine.verify(bad).passed, ex.id).toBe(false);
      }
  });
});

describe('C21 quadratic equations', () => {
  it('roots satisfy the equation exactly (random a, b, c)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 9 }),
        fc.integer({ min: -30, max: 30 }),
        fc.integer({ min: -30, max: 30 }),
        (a, b, c) => {
          const xs = quadRoots(a, b, c);
          expect(xs).toHaveLength(b * b === 4 * a * c ? 1 : 2);
          for (const x of xs) {
            const v = QN.rat(a).mul(x.pow(2)!)!.add(QN.rat(b).mul(x)!)!.add(QN.rat(c))!;
            expect(v.isZero()).toBe(true);
          }
        },
      ),
      { numRuns: 400 },
    );
  });
  it('typed answers: any order, any equivalent writing; wrong or missing roots are not accepted', () => {
    const ex = batch('C21', 3, 1)[0];
    const spec = answerSpec(ex) as AnswerSpec;
    const [r1, r2] = (formOf(ex) as ListForm).items.map((x) => formText(x)[0]);
    const say = (s: string) => assess(spec, { form: [s] }).outcome;
    expect(say(`${r2}, ${r1}`)).toBe('correct');
    expect(say(r1)).toBe('incorrect');
    expect(say(`${r1}, ${r1}`)).toBe('incorrect');
    expect(say('1, 2')).toBe('incorrect');
    expect(say('1, 2 +')).toBe('malformed');
    const qe = batch('C21', 1, 30).find((e) => (formOf(e) as ListForm).items.length === 2)!;
    const [p, q] = (formOf(qe) as ListForm).items.map((x) => formText(x)[0]);
    expect(assess(answerSpec(qe) as AnswerSpec, { form: [`{${q}; ${p}}`] }).outcome).toBe('correct');
  });
  it('polynomial TeX has no zero terms or unit coefficients', () => {
    expect(
      polyTex([
        [1, 'x^{2}'],
        [-1, 'x'],
        [0, ''],
      ]),
    ).toBe('x^{2} - x');
    expect(polyTex([[0, 'x']])).toBe('0');
  });
});

describe('C22 complex numbers', () => {
  it('values agree with floating-point complex arithmetic', () => {
    const pair = fc.tuple(fc.integer({ min: -9, max: 9 }), fc.integer({ min: -9, max: 9 }));
    fc.assert(
      fc.property(pair, pair, fc.constantFrom('add', 'sub', 'mul', 'div'), (z, w, kind) => {
        if (w[0] === 0 && w[1] === 0) return;
        const v = cxValue({ kind, z, w } as CxData).toComplex();
        const [a, b] = z;
        const [c, d] = w;
        const n = c * c + d * d;
        const exp =
          kind === 'add'
            ? [a + c, b + d]
            : kind === 'sub'
              ? [a - c, b - d]
              : kind === 'mul'
                ? [a * c - b * d, a * d + b * c]
                : [(a * c + b * d) / n, (b * c - a * d) / n];
        expect(Math.abs(v[0] - exp[0]) + Math.abs(v[1] - exp[1])).toBeLessThan(1e-9);
      }),
      { numRuns: 400 },
    );
  });
  it('|z/w| is exact and simplified', () => {
    // |3 + 4i| / |1 + i| = 5/√2 = 5√2/2
    expect(cxValue({ kind: 'modQuot', z: [3, 4], w: [1, 1] }).toText()).toBe('5√2/2');
  });
  it('typed answers: a + bi in any order or form', () => {
    const ex = batch('C22', 2, 1)[0];
    const spec = answerSpec(ex) as AnswerSpec;
    const v = QN.fromJSON(formOf(ex) as Extract<Form, { t: 'num' }>);
    const [re, im] = v.toComplex();
    expect(assess(spec, { form: [`${im}i + ${re}`] }).outcome).toBe('correct');
    expect(assess(spec, { form: [`${re} - ${im}i`] }).outcome).toBe(im === 0 ? 'correct' : 'incorrect');
  });
});

describe('C23 probability', () => {
  it('the formula agrees with enumerating the sample space', () => {
    for (const L of LEVELS)
      for (const ex of batch('C23', L, 40)) {
        const d = ex.data as ProbData;
        expect(probValue(d).eq(probByEnumeration(d)), ex.id).toBe(true);
      }
  });
  it('an equivalent fraction or exact decimal is accepted; another value is not', () => {
    // a probability with a terminating decimal: the denominator has no prime factor other than 2 and 5
    const terminating = (d: bigint) => {
      while (d % 2n === 0n) d /= 2n;
      while (d % 5n === 0n) d /= 5n;
      return d === 1n;
    };
    const ex = batch('C23', 1, 200).find((e) =>
      terminating(QN.fromJSON(formOf(e) as Extract<Form, { t: 'num' }>).a.d),
    )!;
    const v = QN.fromJSON(formOf(ex) as Extract<Form, { t: 'num' }>).a;
    const spec = answerSpec(ex) as AnswerSpec;
    expect(assess(spec, { form: [`${v.n * 3n}/${v.d * 3n}`] }).outcome).toBe('correct');
    expect(assess(spec, { form: [String(v.toNumber())] }).outcome).toBe('correct');
    expect(assess(spec, { form: [`${v.n + 1n}/${v.d * 7n}`] }).outcome).toBe('incorrect');
  });
});

describe('published dataset 3.1.0', () => {
  const root = json('mathematics-31/manifest.json');
  it('root manifest: own id and version, beside baseline 2.1.0, 6,000 records; earlier roots unchanged', () => {
    expect(root).toMatchObject({
      datasetId: 'algevia-math-31',
      datasetVersion: '3.1.0',
      kind: 'extension',
      baseline: '2.1.0',
      answerForms: true,
    });
    expect(root.categories.map((c: { id: string }) => c.id)).toEqual(['C21', 'C22', 'C23']);
    expect(root.totals).toMatchObject({ target: 6000, count: 6000 });
    expect(json('manifest.json').totals.count).toBe(51000);
    expect(json('mathematics-ext/manifest.json').totals.count).toBe(10500);
  });
  it('every chunk matches its checksum; ids and fingerprints unique; every record verified; stamped by SymPy', () => {
    const ids = new Set<string>();
    const fps = new Set<string>();
    let n = 0;
    for (const c of root.categories) {
      const man = json(c.manifest);
      expect(man.validation.sympy).toMatch(/^passed \(/);
      expect(man.version).toBe('3.1.0');
      for (const f of man.files) {
        const buf = readFileSync(join(DATA, c.manifest, '..', f.path));
        expect(createHash('sha256').update(buf).digest('hex')).toBe(f.sha256);
        const chunk = JSON.parse(buf.toString('utf8')) as { exercises: Exercise[] };
        for (const ex of chunk.exercises) {
          n++;
          ids.add(ex.id);
          fps.add(`${ex.category}|${ex.fingerprint}`);
          expect(ex.verification.passed).toBe(true);
          expect(Object.keys(ex.answer.value as object)).toEqual(['form']);
        }
      }
    }
    expect(n).toBe(6000);
    expect(ids.size).toBe(6000);
    expect(fps.size).toBe(6000);
  });
});
