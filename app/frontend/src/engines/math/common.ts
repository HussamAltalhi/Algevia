import { Rat } from '../../core/rational.ts';
import { Rng, fnv1a64 } from '../../core/rng.ts';
import type {
  Difficulty,
  Exercise,
  GenOptions,
  Handwriting,
  Provenance,
  Step,
  TexText,
  Verification,
} from '../../core/types.ts';
import { SCHEMA_VERSION, handwritingFromSteps } from '../../core/types.ts';

export interface Draft {
  subcategory: string;
  difficulty: Difficulty;
  question: TexText & { instructionKey: string };
  data: unknown;
  answer: TexText & { value: unknown };
  solutionSteps: Step[];
  /** Canonical representation used for duplicate detection (category-documented). */
  canonical: string;
  /** Optional cross-category canonical key (e.g. the underlying linear system). */
  crossKey?: string;
  handwritingCells?: number;
  handwriting?: Handwriting;
}

export interface CategoryEngine {
  id: string;
  version: string;
  subcategories: string[];
  /** Map level -> subcategories used at that level (documentation/UI). */
  generate(rng: Rng, opts: GenOptions): Draft | null;
  /** Independent verification of a finished exercise. Must not reuse generator-side answers blindly. */
  verify(ex: Exercise): Verification;
}

export function finalize(
  engine: CategoryEngine,
  d: Draft,
  id: string,
  seed: string,
  provenance: Provenance = { source: 'generated' },
): Exercise {
  const ex: Exercise = {
    id,
    schemaVersion: SCHEMA_VERSION,
    category: engine.id,
    subcategory: d.subcategory,
    difficulty: d.difficulty,
    handwritingIntensity: d.handwriting ?? handwritingFromSteps(d.solutionSteps.length, d.handwritingCells ?? 0),
    question: d.question,
    data: d.data,
    answer: d.answer,
    solutionSteps: d.solutionSteps,
    verification: { checks: [], passed: false, verifier: '' },
    seed,
    generatorVersion: `${engine.id}@${engine.version}`,
    fingerprint: fnv1a64(`${engine.id}|${d.canonical}`),
    ...(d.crossKey ? { crossFingerprint: fnv1a64(d.crossKey) } : {}),
    provenance,
  };
  ex.verification = engine.verify(ex);
  return ex;
}

/** Independent determinant by the Leibniz permutation formula (no elimination, no cofactors). */
export function leibnizDet(m: Rat[][]): Rat {
  const n = m.length;
  const perm = Array.from({ length: n }, (_, i) => i);
  let total = Rat.ZERO;
  const permute = (k: number, sign: number) => {
    if (k === n) {
      let p = Rat.of(sign);
      for (let i = 0; i < n; i++) p = p.mul(m[i][perm[i]]);
      total = total.add(p);
      return;
    }
    for (let i = k; i < n; i++) {
      [perm[k], perm[i]] = [perm[i], perm[k]];
      permute(k + 1, i === k ? sign : -sign);
      [perm[k], perm[i]] = [perm[i], perm[k]];
    }
  };
  permute(0, 1);
  return total;
}

export function randIntMatrix(rng: Rng, r: number, c: number, lo: number, hi: number): number[][] {
  return Array.from({ length: r }, () => Array.from({ length: c }, () => rng.int(lo, hi)));
}

/** Random integer matrix with determinant ±1 (unimodular) built from elementary operations. */
export function unimodular(rng: Rng, n: number, ops: number, maxEntry: number): number[][] {
  for (let attempt = 0; attempt < 200; attempt++) {
    const m: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
    for (let t = 0; t < ops; t++) {
      const i = rng.int(0, n - 1);
      let j = rng.int(0, n - 1);
      if (i === j) j = (j + 1) % n;
      const k = rng.nonzero(-2, 2);
      for (let c = 0; c < n; c++) m[i][c] += k * m[j][c];
    }
    if (rng.bool()) {
      const i = rng.int(0, n - 1);
      m[i] = m[i].map((x) => -x);
    }
    rng.shuffle(m);
    if (m.every((r) => r.every((x) => Math.abs(x) <= maxEntry)) && m.flat().filter((x) => x !== 0).length >= n * n - 2)
      return m;
  }
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
}

export function intVec(rng: Rng, n: number, range: number, allowZero = true): number[] {
  return Array.from({ length: n }, () => (allowZero ? rng.int(-range, range) : rng.nonzero(-range, range)));
}

export const ok = (verifier: string, checks: string[]): Verification => ({ checks, passed: true, verifier });
export const fail = (verifier: string, checks: string[], why: string): Verification => ({
  checks: [...checks, `FAILED:${why}`],
  passed: false,
  verifier,
});

/** Run named checks; stops at the first failure. */
export function runChecks(verifier: string, checks: [string, () => boolean][]): Verification {
  const done: string[] = [];
  for (const [name, fn] of checks) {
    let res: boolean;
    try {
      res = fn();
    } catch {
      res = false;
    }
    if (!res) return fail(verifier, done, name);
    done.push(name);
  }
  return ok(verifier, done);
}

export const VARS3 = ['x', 'y', 'z'];
export const VARS2 = ['x', 'y'];
export const VARS4 = ['x', 'y', 'z', 'w'];
export const varsFor = (n: number) => (n === 2 ? VARS2 : n === 3 ? VARS3 : VARS4);

export const allInts = (v: Rat[]) => v.every((x) => x.isInt());
export const ints = (v: Rat[]) => v.map((x) => x.toInt());
