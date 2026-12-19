// AUD-014 (Release C, D-65): generation options for every category. Options choose among verified exercises; they
// never reach the engine (so every exercise regenerates from its seed alone) and never relax anything.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { Difficulty } from '../../src/core/types.ts';
import { ALL_CATEGORIES, generateBatch, regenerate } from '../../src/engines/math/registry.ts';
import {
  answerEntries,
  dimensionOf,
  hasConstraints,
  optionSpace,
  satisfies,
  unknownsOf,
  type GenConstraints,
} from '../../src/engines/math/options.ts';
import { applicable, spaceOf } from '../../src/ui/GenOptions.tsx';
import { OPTION_TABLE } from '../../src/engines/math/option-table.ts';

const LEVELS = [1, 2, 3, 4, 5] as Difficulty[];
const probe = (id: string, L: Difficulty) =>
  optionSpace(generateBatch({ categoryId: id, difficulty: L, quantity: 60, seed: 'options-probe' }).exercises);

describe('generation options: every category (property)', () => {
  for (const c of ALL_CATEGORIES)
    it(`${c.id}: random options from the offered space ⇒ every exercise verified, meets them, regenerates`, () => {
      fc.assert(
        fc.property(
          fc.constantFrom(...LEVELS),
          fc.nat(),
          fc.nat(),
          fc.nat(),
          fc.boolean(),
          fc.boolean(),
          (L, a, b, s, neg, zero) => {
            const space = probe(c.id, L);
            const opts: GenConstraints = {};
            if (a % 3 === 0) opts.subcategory = space.subcategories[a % space.subcategories.length];
            if (space.dimensions.length > 1 && b % 2 === 0)
              opts.dimension = space.dimensions[b % space.dimensions.length];
            if (space.unknowns.length > 1 && s % 2 === 1) opts.unknowns = space.unknowns[s % space.unknowns.length];
            if (space.answer && b % 3 === 1) {
              const [lo, hi] = space.answer;
              opts.answerMin = lo + Math.floor(((hi - lo) * (a % 40)) / 100);
              opts.answerMax = hi - Math.floor(((hi - lo) * (s % 40)) / 100);
            }
            if (!neg) opts.allowNegative = false;
            if (!zero) opts.allowZero = false;
            const r = generateBatch({
              categoryId: c.id,
              difficulty: L,
              quantity: 4,
              seed: `opt-${a}-${b}`,
              constraints: opts,
            });
            expect(r.produced + (r.exhausted ? 1 : 0)).toBeGreaterThan(0); // filled, or stopped short and said so
            for (const e of r.exercises) {
              expect(e.verification.passed).toBe(true);
              expect(satisfies(e, opts)).toBe(true);
              if (opts.subcategory) expect(e.subcategory).toBe(opts.subcategory);
              if (opts.dimension) expect(dimensionOf(e)).toBe(opts.dimension);
              if (opts.unknowns) expect(unknownsOf(e)).toBe(opts.unknowns);
              const v = answerEntries(e);
              if (opts.answerMin !== undefined) expect(Math.min(...v)).toBeGreaterThanOrEqual(opts.answerMin);
              if (opts.answerMax !== undefined) expect(Math.max(...v)).toBeLessThanOrEqual(opts.answerMax);
              if (opts.allowNegative === false) expect(v.every((x) => x >= 0)).toBe(true);
              if (opts.allowZero === false) expect(v.every((x) => x !== 0)).toBe(true);
              // options never reach the engine: the stored seed alone reproduces the exercise
              expect(regenerate(e.category, e.seed, e.difficulty)!.fingerprint).toBe(e.fingerprint);
            }
            return true;
          },
        ),
        { numRuns: 12 },
      );
    });
});

describe('generation options: no relaxation, no leaks', () => {
  it('impossible options produce nothing and say so (never an exercise outside them)', () => {
    const r = generateBatch({
      categoryId: 'C04',
      difficulty: 2,
      quantity: 5,
      seed: 'none',
      constraints: { answerMin: 5, answerMax: 4 },
    });
    expect(r).toMatchObject({ produced: 0, exhausted: true });
    expect(r.rejectedByOptions).toBeGreaterThan(0);
  });
  it('a size or unknown count asked of a category without one accepts nothing', () => {
    const r = generateBatch({
      categoryId: 'C15',
      difficulty: 1,
      quantity: 2,
      seed: 'x',
      constraints: { dimension: 2 },
    });
    expect(r.produced).toBe(0);
  });
  it('no options ⇒ the same batch as before (byte-identical)', () => {
    const a = generateBatch({ categoryId: 'C13', difficulty: 3, quantity: 6, seed: 'same' });
    const b = generateBatch({ categoryId: 'C13', difficulty: 3, quantity: 6, seed: 'same', constraints: {} });
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    expect(hasConstraints({ allowNegative: true, allowZero: true })).toBe(false);
  });
  it('options the new category or level cannot produce are dropped, not applied', () => {
    const space = probe('C04', 1);
    expect(applicable({ subcategory: 'nope', dimension: 3, unknowns: 2, answerMax: 4 }, space)).toEqual({
      answerMax: 4,
    });
    const c15 = probe('C15', 1);
    expect(c15.negatives).toBe(false);
    expect(applicable({ allowNegative: false }, c15)).toEqual({});
  });
  it('the Gauss–Seidel answer range uses the exact solution; a determinant ignores its singular flag', () => {
    const gs = generateBatch({ categoryId: 'C12', difficulty: 2, quantity: 1, seed: 'gs' }).exercises[0];
    expect(answerEntries(gs)).toEqual(Object.values((gs.answer.value as { exact: Record<string, number> }).exact));
    const det = generateBatch({ categoryId: 'C01-A', difficulty: 1, quantity: 1, seed: 'd' }).exercises[0];
    expect(answerEntries(det)).toHaveLength(1);
  });
});

// Release M (D-75): the options panel reads what a category and level can produce from a table measured on many
// draws (scripts/build-option-table.ts), not from the 60 exercises it used to sample, so rare subcategories are offered.
describe('generation-options table (D-75)', () => {
  it('has an entry for every category, measured on the engine version in use, with every declared subcategory', () => {
    for (const c of ALL_CATEGORIES) {
      const e = OPTION_TABLE[c.id];
      expect(e, c.id).toBeDefined();
      // an engine change makes the entry stale: rebuild the table (the panel falls back to a sample meanwhile)
      expect(e.version, `${c.id}: rebuild the option table`).toBe(c.engine.version);
      const seen = new Set(Object.values(e.levels).flatMap((l) => Object.keys(l.subs)));
      expect([...seen].sort(), c.id).toEqual([...new Set(c.engine.subcategories)].sort());
      for (const L of LEVELS) expect(e.levels[L].draws, `${c.id} L${L}`).toBeGreaterThan(0);
    }
  });

  for (const c of ALL_CATEGORIES)
    it(`${c.id}: everything a sample of 60 finds is in the table`, () => {
      for (const L of LEVELS) {
        const live = probe(c.id, L);
        const table = spaceOf(c.id, L);
        for (const s of live.subcategories) expect(table.subcategories, `${c.id} L${L}`).toContain(s);
        for (const d of live.dimensions) expect(table.dimensions).toContain(d);
        for (const u of live.unknowns) expect(table.unknowns).toContain(u);
        if (live.answer) {
          expect(table.answer![0]).toBeLessThanOrEqual(live.answer[0]);
          expect(table.answer![1]).toBeGreaterThanOrEqual(live.answer[1]);
        }
      }
    });

  it('C13 level 3 offers its rare fractional forms, marked rare, and a batch of one gives exactly that form', () => {
    const space = spaceOf('C13', 3);
    expect(space.subcategories).toEqual(expect.arrayContaining(['fractional_2x2', 'fractional_3x3']));
    expect(space.rare).toEqual(expect.arrayContaining(['fractional_2x2', 'fractional_3x3']));
    expect(space.rare).not.toContain('AX_3x3');
    // the sample of 60 the panel used before missed them
    expect(probe('C13', 3).subcategories).not.toContain('fractional_3x3');
    const r = generateBatch({
      categoryId: 'C13',
      difficulty: 3,
      quantity: 3,
      seed: 'rare',
      constraints: { subcategory: 'fractional_2x2' },
    });
    expect(r.exercises.length).toBe(3);
    for (const e of r.exercises) {
      expect(e.subcategory).toBe('fractional_2x2');
      expect(e.verification.passed).toBe(true);
    }
  });

  it('"mixed" offers the union of the five levels', () => {
    const mixed = spaceOf('C13', 'mixed');
    for (const L of LEVELS) for (const s of spaceOf('C13', L).subcategories) expect(mixed.subcategories).toContain(s);
  });
});
