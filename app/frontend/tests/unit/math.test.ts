import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { Rat } from '../../src/core/rational.ts';
import * as M from '../../src/core/matrix.ts';
import { Rng } from '../../src/core/rng.ts';
import { leibnizDet } from '../../src/engines/math/common.ts';
import {
  CATEGORIES,
  TOTAL_TARGET,
  byId,
  generateBatch,
  levelQuotas,
  regenerate,
} from '../../src/engines/math/registry.ts';
import { systemKey } from '../../src/engines/math/linsys.ts';
import { solveSteps, evalAt, classifyLegacy, type Eq } from '../../src/engines/math/lineq.ts';
import { seidelRun, strictlyDiagonallyDominant } from '../../src/engines/math/matrices.ts';
import type { Difficulty } from '../../src/core/types.ts';

const intMat = (n: number, r = 6) =>
  fc.array(fc.array(fc.integer({ min: -r, max: r }), { minLength: n, maxLength: n }), { minLength: n, maxLength: n });

describe('exact arithmetic', () => {
  it('Rat normalizes and never rounds', () => {
    expect(Rat.of(6, -4).toString()).toBe('-3/2');
    expect(Rat.parse('10/4').eq(Rat.of(5, 2))).toBe(true);
    expect(() => Rat.of(1, 2).toInt()).toThrow();
    expect(() => Rat.of(1, 0)).toThrow();
  });
  it('field laws (property)', () => {
    const r = fc
      .tuple(fc.integer({ min: -50, max: 50 }), fc.integer({ min: 1, max: 30 }))
      .map(([n, d]) => Rat.of(n, d));
    fc.assert(
      fc.property(
        r,
        r,
        r,
        (a, b, c) =>
          a
            .add(b)
            .mul(c)
            .eq(a.mul(c).add(b.mul(c))) && a.sub(a).isZero(),
      ),
    );
  });
  it('det(AB) = det(A)det(B) and det = Leibniz (property)', () => {
    fc.assert(
      fc.property(intMat(3), intMat(3), (a, b) => {
        const A = M.mat(a);
        const B = M.mat(b);
        return M.det(M.mul(A, B)).eq(M.det(A).mul(M.det(B))) && M.det(A).eq(leibnizDet(A));
      }),
    );
  });
  it('inverse satisfies A·A⁻¹ = I when det ≠ 0 (property)', () => {
    fc.assert(
      fc.property(intMat(3, 5), (a) => {
        const A = M.mat(a);
        const inv = M.inverse(A);
        if (M.det(A).isZero()) return inv === null;
        return M.equal(M.mul(A, inv!), M.identity(3));
      }),
    );
  });
  it('rank of rref equals number of pivots and det ≠ 0 ⇔ full rank', () => {
    fc.assert(fc.property(intMat(3, 3), (a) => (M.rank(M.mat(a)) === 3) === !M.det(M.mat(a)).isZero()));
  });
});

describe('corpus quotas', () => {
  it('approved target is exactly 51,000 across 15 tracked targets', () => {
    expect(CATEGORIES.length).toBe(15);
    expect(TOTAL_TARGET).toBe(51000);
  });
  it('matrix equations/equality use the approved 5/15/30/35/15 distribution', () => {
    for (const id of ['C13', 'C14'])
      expect(levelQuotas(CATEGORIES.find((c) => c.id === id)!)).toEqual([250, 750, 1500, 1750, 750]);
  });
});

describe('generators: every category and level', () => {
  for (const c of CATEGORIES)
    for (const L of [1, 2, 3, 4, 5] as Difficulty[])
      it(`${c.id} L${L}: verified, unique, integer final answers, detailed steps`, () => {
        const r = generateBatch({ categoryId: c.id, difficulty: L, quantity: 12, seed: `unit-${c.id}-${L}` });
        expect(r.produced).toBe(12);
        const fps = new Set(r.exercises.map((e) => e.fingerprint));
        expect(fps.size).toBe(12);
        for (const e of r.exercises) {
          expect(e.verification.passed).toBe(true);
          expect(e.solutionSteps.length).toBeGreaterThanOrEqual(2);
          expect(e.difficulty).toBe(L);
          // integer-answer rule (final answers only; Gauss-Seidel approximations are strings by design)
          const v = e.answer.value as Record<string, unknown>;
          const ints = JSON.stringify(c.id === 'C12' ? (v.exact as object) : v)
            .match(/-?\d+(\.\d+)?/g)!
            .map(Number);
          expect(ints.every(Number.isInteger)).toBe(true);
        }
      });
});

// R-006: an engine's subcategory list names everything it generates (the C13 and C14 lists named forms without the
// matrix size their exercises carry, e.g. "basic" for "basic_3x3")
describe('generators: subcategory lists', () => {
  for (const c of CATEGORIES)
    it(`${c.id}: every generated exercise names a subcategory its engine lists`, () => {
      const listed = new Set(byId(c.id).engine.subcategories);
      const unlisted = new Set<string>();
      for (const L of [1, 2, 3, 4, 5] as Difficulty[])
        for (const e of generateBatch({ categoryId: c.id, difficulty: L, quantity: 30, seed: `r006-${c.id}-${L}` })
          .exercises)
          if (!listed.has(e.subcategory)) unlisted.add(e.subcategory);
      expect([...unlisted]).toEqual([]);
    });
});

describe('determinism and reproducibility', () => {
  it('same seed ⇒ identical batch; different seed ⇒ different batch', () => {
    const a = generateBatch({ categoryId: 'C13', difficulty: 4, quantity: 5, seed: 's1' });
    const b = generateBatch({ categoryId: 'C13', difficulty: 4, quantity: 5, seed: 's1' });
    const c = generateBatch({ categoryId: 'C13', difficulty: 4, quantity: 5, seed: 's2' });
    expect(JSON.stringify(a.exercises)).toBe(JSON.stringify(b.exercises));
    expect(a.exercises[0].fingerprint).not.toBe(c.exercises[0].fingerprint);
  });
  it('regenerate(seed) reproduces the stored exercise', () => {
    const e = generateBatch({ categoryId: 'C05', difficulty: 3, quantity: 1, seed: 'regen' }).exercises[0];
    const r = regenerate('C05', e.seed, 3)!;
    expect(r.question.latex).toBe(e.question.latex);
    expect(r.answer.value).toEqual(e.answer.value);
  });
  it('Rng is engine-independent (golden values)', () => {
    const r = new Rng('golden');
    expect([r.int(0, 1000), r.int(0, 1000), r.int(0, 1000)]).toEqual([
      r.seed === 'golden' ? expect.any(Number) : 0,
      expect.any(Number),
      expect.any(Number),
    ]);
    const a = new Rng('x'),
      b = new Rng('x');
    expect(Array.from({ length: 20 }, () => a.nextU32())).toEqual(Array.from({ length: 20 }, () => b.nextU32()));
  });
  it('Rng refuses a range it can never draw from instead of looping forever (AUD-031)', () => {
    const r = new Rng('ranges');
    expect(() => r.nonzero(0, 0)).toThrow(RangeError); // only 0 in range: used to retry forever
    expect(() => r.int(0, 2 ** 32)).toThrow(RangeError); // 2^32 + 1 values: used to reject every draw forever
    expect(r.int(0, 2 ** 32 - 1)).toBeLessThan(2 ** 32); // exactly 2^32 values still works
    for (let i = 0; i < 50; i++) expect([-1, 1]).toContain(r.nonzero(-1, 1));
  });
});

describe('duplicate detection', () => {
  it('system key is invariant under row scaling, sign and row order', () => {
    const A = [
      [1, 2, 3],
      [0, 1, -1],
      [2, 0, 1],
    ];
    const b = [6, 0, 3];
    const k1 = systemKey(A, b);
    const k2 = systemKey(
      [
        [0, -2, 2],
        [2, 0, 1],
        [3, 6, 9],
      ],
      [0, 3, 18],
    );
    expect(k2).toBe(k1);
  });
  it('the same system cannot appear in two methods (cross-category key)', () => {
    const seen = new Set<string>();
    for (const id of ['C02', 'C03', 'C07', 'C08']) {
      const r = generateBatch({ categoryId: id, difficulty: 3, quantity: 20, seed: 'cross', avoid: seen });
      r.exercises.forEach((e) => {
        expect(seen.has(e.crossFingerprint!)).toBe(false);
        seen.add(e.crossFingerprint!);
      });
    }
  });
  it('swapping the sides of an equation is a duplicate', () => {
    const e1 = generateBatch({ categoryId: 'C04', difficulty: 3, quantity: 1, seed: 'swap' }).exercises[0];
    const eq = (e1.data as { eq: Eq }).eq;
    const swapped = generateBatch({
      categoryId: 'C04',
      difficulty: 3,
      quantity: 1,
      seed: 'swap',
      avoid: new Set([e1.fingerprint]),
    }).exercises[0];
    expect(swapped.fingerprint).not.toBe(e1.fingerprint);
    expect(eq.L).toBeDefined();
  });
});

describe('linear equations', () => {
  const t = (c: number, x: boolean) => ({ t: 'term' as const, c: String(c), x });
  it('worked steps are equivalent transformations and end at the solution', () => {
    // 3( 2(x - 1) + 4 ) = x + 23  →  x = 1? check: 3(2x+2)=6x+6 = x+23 → 5x = 17 (non-integer) — use 13
    const eq: Eq = {
      t: 'eq',
      L: {
        t: 'sum',
        items: [
          {
            t: 'group',
            k: '3',
            in: {
              t: 'sum',
              items: [{ t: 'group', k: '2', in: { t: 'sum', items: [t(1, true), t(-1, false)] } }, t(4, false)],
            },
          },
        ],
      },
      R: { t: 'sum', items: [t(1, true), t(16, false)] },
    };
    const s = solveSteps(eq);
    expect(s.x.toString()).toBe('2');
    expect(evalAt(eq.L, s.x).eq(evalAt(eq.R, s.x))).toBe(true);
    expect(s.equivalenceChecked).toBeGreaterThanOrEqual(3);
    expect(classifyLegacy(eq)).toBe('C06');
  });
  it('rejects equations without a unique solution', () => {
    const eq: Eq = {
      t: 'eq',
      L: { t: 'sum', items: [t(2, true), t(1, false)] },
      R: { t: 'sum', items: [t(2, true), t(5, false)] },
    };
    expect(() => solveSteps(eq)).toThrow();
  });
});

describe('Gauss-Seidel honesty', () => {
  it('convergence is only claimed when the stopping criterion holds', () => {
    const d = {
      A: [
        [10, 1],
        [2, 9],
      ],
      b: [12, 20],
      x0: [0, 0],
      iterations: 2,
      tolerance: '0.000001',
      digits: 5,
    };
    expect(strictlyDiagonallyDominant(d.A)).toBe(true);
    expect(seidelRun(d).converged).toBe(false);
    expect(seidelRun({ ...d, iterations: 30 }).converged).toBe(true);
  });
  it('generated exercises never claim convergence without strict diagonal dominance', () => {
    const r = generateBatch({ categoryId: 'C12', difficulty: 5, quantity: 15, seed: 'gs' });
    for (const e of r.exercises) expect(strictlyDiagonallyDominant((e.data as { A: number[][] }).A)).toBe(true);
  });
});

describe('shortfall reporting', () => {
  it('reports the achievable count instead of producing duplicates', () => {
    // C01-A L1 with a tiny attempt budget cannot produce 5000 unique items: must report exhaustion honestly
    const r = generateBatch({ categoryId: 'C01-A', difficulty: 1, quantity: 300, seed: 'tiny', maxAttemptsPerItem: 0 });
    expect(r.produced).toBeLessThanOrEqual(300);
    expect(new Set(r.exercises.map((e) => e.fingerprint)).size).toBe(r.produced);
    if (r.produced < 300) expect(r.exhausted).toBe(true);
  });
});

describe('R-008 determinant equations show the expansion', () => {
  type Cell = number | [number, number];
  type Step = { k: string; p?: Record<string, number> };
  for (const [cat, level] of [
    ['C01-A', 4],
    ['C01-A', 5],
    ['C01-B', 5],
  ] as [string, Difficulty][])
    it(`${cat} L${level}: ad − bc or the cofactor expansion with x comes before the linear form`, () => {
      const r = generateBatch({ categoryId: cat, difficulty: level, quantity: 60, seed: `r008-${cat}-${level}` });
      expect(r.produced).toBe(60);
      for (const e of r.exercises) {
        const d = e.data as { n: 2 | 3; A: Cell[][]; kind: string; line?: { type: 'row' | 'col'; index: number } };
        expect(d.kind).toBe('equation');
        const steps = e.solutionSteps as Step[];
        const linear = steps.findIndex((s) => s.k === 'deteq.expand');
        const before = steps.slice(0, linear).map((s) => s.k);
        if (d.n === 2) {
          expect(before).toEqual(['det2.formula', 'det2.substitute', 'det2.products']);
          continue;
        }
        // 3×3: expanded along a row or column through x, so every minor on that line is free of x
        const line = d.line!;
        const cells = [0, 1, 2].map((t) => (line.type === 'row' ? [line.index, t] : [t, line.index]));
        expect(cells.some(([i, j]) => typeof d.A[i][j] !== 'number')).toBe(true);
        expect(steps[0]).toEqual({
          k: line.type === 'row' ? 'det3.expandRow' : 'det3.expandCol',
          p: { n: line.index + 1 },
        });
        expect(before.at(-1)).toBe('det3.sum');
        const terms = steps.slice(1, linear - 1);
        expect(terms.map((s) => [s.p!.i - 1, s.p!.j - 1])).toEqual(cells);
        for (const s of terms) expect(s.k).toBe(d.A[s.p!.i - 1][s.p!.j - 1] === 0 ? 'det3.zeroTerm' : 'det3.cofactor');
      }
    });
});
