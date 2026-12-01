// Linear systems: C02 Cramer's rule, C03 systems (elimination in equation form), C07 Gauss-Jordan, C08 Gaussian.
// Constructive: pick integer solution x*, build A with det(A) ≠ 0, set b = A x*.
import { Rat, gcdBig } from '../../core/rational.ts';
import type { Rng } from '../../core/rng.ts';
import { mat, det as detM, rref, type Mat } from '../../core/matrix.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../core/types.ts';
import {
  texAugmented,
  texMatrix,
  texParen,
  texSystem,
  plainSystem,
  texAssign,
  plainAssign,
  texLinear,
} from '../../core/tex.ts';
import { leibnizDet, runChecks, varsFor, type CategoryEngine, type Draft } from './common.ts';

export interface SysData {
  A: number[][];
  b: number[];
  vars: string[];
  /** Optional non-standard display: per equation, which variable indices were moved to the right side. */
  moved?: number[][];
}

/** Canonical key of the underlying system (row scaling/sign and row order invariant). */
export function systemKey(A: number[][], b: number[]): string {
  const rows = A.map((r, i) => {
    const row = [...r, b[i]];
    const g = row.reduce((a, v) => gcd(a, Math.abs(v)), 0) || 1;
    let s = row.map((v) => v / g);
    const firstNz = s.find((v) => v !== 0) ?? 1;
    if (firstNz < 0) s = s.map((v) => -v);
    return s.join(',');
  });
  return rows.sort().join(';');
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

export function buildSystem(
  rng: Rng,
  n: number,
  coefLo: number,
  coefHi: number,
  solRange: number,
  opts: { zeros?: number; allowZeroSolution?: boolean; maxB?: number } = {},
): SysData | null {
  const vars = varsFor(n);
  for (let attempt = 0; attempt < 60; attempt++) {
    const A = Array.from({ length: n }, () => Array.from({ length: n }, () => rng.int(coefLo, coefHi)));
    for (let z = 0; z < (opts.zeros ?? 0); z++) A[rng.int(0, n - 1)][rng.int(0, n - 1)] = 0;
    if (A.some((r) => r.filter((v) => v !== 0).length < (n === 2 ? 1 : 2))) continue;
    if (A.every((r) => r.every((v) => v >= 0)) && coefLo < 0) continue;
    const D = detM(mat(A));
    if (D.isZero()) continue;
    const x = Array.from({ length: n }, () =>
      opts.allowZeroSolution === false ? rng.nonzero(-solRange, solRange) : rng.int(-solRange, solRange),
    );
    if (x.every((v) => v === 0)) continue;
    const b = A.map((r) => r.reduce((s, v, j) => s + v * x[j], 0));
    if (opts.maxB && b.some((v) => Math.abs(v) > opts.maxB!)) continue;
    return { A, b, vars };
  }
  return null;
}

export function solutionOf(d: SysData): number[] {
  const n = d.vars.length;
  const aug = d.A.map((r, i) => [...r, d.b[i]]);
  const { m } = rref(mat(aug), n);
  return m.map((r) => r[n].toInt());
}

// ---------------------------------------------------------------- presentation helpers
function texEq(row: number[], rhs: number | Rat, vars: string[]): string {
  return `${texLinear(row, vars)} = ${Rat.of(0)
    .add(typeof rhs === 'number' ? Rat.of(rhs) : rhs)
    .tex()}`;
}

export function texSystemMoved(d: SysData): string {
  if (!d.moved) return texSystem(d.A, d.b, d.vars);
  const lines = d.A.map((row, i) => {
    const mv = d.moved![i] ?? [];
    const left = row.map((c, j) => (mv.includes(j) ? 0 : c));
    const right = row.map((c, j) => (mv.includes(j) ? -c : 0));
    return `${texLinear(left, d.vars)} &=& ${texLinear(right, d.vars, d.b[i])}`;
  });
  return `\\left\\{\\begin{array}{rcl} ${lines.join(' \\\\ ')} \\end{array}\\right.`;
}

const rowOp = (target: number, p: Rat, src: number, q: Rat): string => {
  // R_t ← p R_t − q R_s
  const pp = p.eq(1) ? '' : `${texParen(p)}`;
  if (q.isZero()) return `R_{${target + 1}} \\leftarrow ${pp}R_{${target + 1}}`;
  const sign = q.sign() < 0 ? '+' : '-';
  const qq = q.abs().eq(1) ? '' : q.abs().tex();
  return `R_{${target + 1}} \\leftarrow ${pp}R_{${target + 1}} ${sign} ${qq}R_{${src + 1}}`;
};

/** Fraction-free forward elimination to upper-triangular form, then back substitution. */
export function gaussianSteps(d: SysData, equationForm = false): { steps: Step[]; upper: Mat } {
  const n = d.vars.length;
  const m: Mat = mat(d.A.map((r, i) => [...r, d.b[i]]));
  const steps: Step[] = [];
  const show = () =>
    equationForm
      ? texSystem(
          m.map((r) => r.slice(0, n)),
          m.map((r) => r[n]),
          d.vars,
        )
      : texAugmented(m, n);
  steps.push({ k: equationForm ? 'sys.start' : 'gauss.augmented', tex: show() });
  for (let c = 0; c < n - 1; c++) {
    if (m[c][c].isZero()) {
      let p = c + 1;
      while (p < n && m[p][c].isZero()) p++;
      if (p === n) continue;
      [m[c], m[p]] = [m[p], m[c]];
      steps.push({ k: 'gauss.swap', tex: `R_{${c + 1}} \\leftrightarrow R_{${p + 1}}` });
      steps.push({ k: 'gauss.matrix', tex: show() });
    }
    const ops: string[] = [];
    for (let r = c + 1; r < n; r++) {
      if (m[r][c].isZero()) continue;
      const piv = m[c][c];
      const a = m[r][c];
      // integer-friendly multipliers: R_r ← (piv/g) R_r − (a/g) R_c
      const g = Rat.of(gcdBig(piv.n * a.d, a.n * piv.d), piv.d * a.d);
      const p = piv.div(g);
      const q = a.div(g);
      const pp = p.sign() < 0 ? p.neg() : p;
      const qq = p.sign() < 0 ? q.neg() : q;
      m[r] = m[r].map((v, k) => v.mul(pp).sub(m[c][k].mul(qq)));
      ops.push(rowOp(r, pp, c, qq));
    }
    if (ops.length) {
      steps.push({ k: 'gauss.eliminate', p: { col: c + 1 }, tex: ops.join(',\\quad ') });
      steps.push({ k: 'gauss.matrix', tex: show() });
    }
  }
  steps.push({ k: 'gauss.upper' });
  // back substitution
  const x: Rat[] = new Array(n).fill(Rat.ZERO);
  for (let i = n - 1; i >= 0; i--) {
    let s = m[i][n];
    const known: string[] = [];
    for (let j = i + 1; j < n; j++) {
      s = s.sub(m[i][j].mul(x[j]));
      if (!m[i][j].isZero()) known.push(`${texParen(m[i][j])}\\cdot${texParen(x[j])}`);
    }
    x[i] = s.div(m[i][i]);
    const lhs = texLinear([m[i][i]], [d.vars[i]]);
    const tex = known.length
      ? `${lhs} + ${known.join(' + ')} = ${m[i][n].tex()} \\;\\Rightarrow\\; ${d.vars[i]} = ${x[i].tex()}`
      : `${lhs} = ${m[i][n].tex()} \\;\\Rightarrow\\; ${d.vars[i]} = ${x[i].tex()}`;
    steps.push({ k: 'gauss.back', p: { v: d.vars[i] }, tex });
  }
  return { steps, upper: m };
}

/** Gauss-Jordan to RREF with explicit normalization and elimination steps. */
export function gaussJordanSteps(d: SysData): Step[] {
  const n = d.vars.length;
  const m: Mat = mat(d.A.map((r, i) => [...r, d.b[i]]));
  const steps: Step[] = [{ k: 'gauss.augmented', tex: texAugmented(m, n) }];
  for (let c = 0; c < n; c++) {
    let p = c;
    while (p < n && m[p][c].isZero()) p++;
    if (p === n) continue;
    if (p !== c) {
      [m[c], m[p]] = [m[p], m[c]];
      steps.push({ k: 'gauss.swap', tex: `R_{${c + 1}} \\leftrightarrow R_{${p + 1}}` });
    }
    const piv = m[c][c];
    if (!piv.eq(1)) {
      m[c] = m[c].map((v) => v.div(piv));
      steps.push({
        k: 'gj.normalize',
        p: { row: c + 1 },
        tex: `R_{${c + 1}} \\leftarrow ${Rat.ONE.div(piv).tex()}\\,R_{${c + 1}}`,
      });
    }
    const ops: string[] = [];
    for (let r = 0; r < n; r++) {
      if (r === c || m[r][c].isZero()) continue;
      const f = m[r][c];
      m[r] = m[r].map((v, k) => v.sub(f.mul(m[c][k])));
      ops.push(rowOp(r, Rat.ONE, c, f));
    }
    if (ops.length) steps.push({ k: 'gj.eliminate', p: { col: c + 1 }, tex: ops.join(',\\quad ') });
    steps.push({ k: 'gauss.matrix', tex: texAugmented(m, n) });
  }
  steps.push({ k: 'gj.rref', tex: texAugmented(m, n) });
  return steps;
}

export function cramerSteps(d: SysData): { steps: Step[]; D: number; Ds: number[] } {
  const n = d.vars.length;
  const A = mat(d.A);
  const D = detM(A).toInt();
  const steps: Step[] = [{ k: 'cramer.main', tex: `D = ${texMatrix(d.A, 'vmatrix')} = ${D}` }];
  steps.push({ k: 'cramer.nonzero', tex: `D = ${D} \\neq 0` });
  const Ds: number[] = [];
  for (let j = 0; j < n; j++) {
    const Aj = d.A.map((r, i) => r.map((v, k) => (k === j ? d.b[i] : v)));
    const Dj = detM(mat(Aj)).toInt();
    Ds.push(Dj);
    steps.push({
      k: 'cramer.replace',
      p: { v: d.vars[j] },
      tex: `D_{${d.vars[j]}} = ${texMatrix(Aj, 'vmatrix')} = ${Dj}`,
    });
  }
  const ratios = d.vars.map(
    (v, j) => `${v} = \\dfrac{D_{${v}}}{D} = \\dfrac{${Ds[j]}}{${D}} = ${Rat.of(Ds[j], D).tex()}`,
  );
  steps.push({ k: 'cramer.ratios', tex: ratios.join(',\\quad ') });
  return { steps, D, Ds };
}

export function substitutionStep(d: SysData, x: number[]): Step {
  const lines = d.A.map((row, i) => {
    const terms = row.map((c, j) => `${texParen(c)}\\cdot${texParen(x[j])}`).join(' + ');
    return `${terms} = ${d.b[i]}`;
  });
  return { k: 'verify.substitute', tex: lines.join(' \\\\ ') + ' \\;\\checkmark' };
}

function sysQuestion(d: SysData, instructionKey: string, withAug = false) {
  const sysTex = texSystemMoved(d);
  const latex = withAug ? sysTex : sysTex;
  return { latex, plainText: plainSystem(d.A, d.b, d.vars), instructionKey };
}

function answerOf(d: SysData, x: number[]) {
  return {
    latex: texAssign(d.vars, x),
    plainText: plainAssign(d.vars, x),
    value: Object.fromEntries(d.vars.map((v, i) => [v, x[i]])),
  };
}

// ---------------------------------------------------------------- independent verification
export function verifySystem(ex: Exercise, verifier: string, extra: [string, () => boolean][] = []) {
  const d = ex.data as SysData;
  const n = d.vars.length;
  const v = ex.answer.value as Record<string, number>;
  const x = d.vars.map((k) => v[k]);
  return runChecks(verifier, [
    ['dimensions', () => d.A.length === n && d.A.every((r) => r.length === n) && d.b.length === n],
    ['integer_solution', () => x.every((t) => Number.isSafeInteger(t))],
    ['determinant_nonzero_leibniz', () => !leibnizDet(mat(d.A)).isZero()],
    [
      'rank_full_and_consistent',
      () => {
        const ra = rref(mat(d.A)).pivots.length;
        const rb = rref(mat(d.A.map((r, i) => [...r, d.b[i]]))).pivots.length;
        return ra === n && rb === n;
      },
    ],
    ['substitution', () => d.A.every((r, i) => r.reduce((s, c, j) => s + c * x[j], 0) === d.b[i])],
    ...extra,
  ]);
}

// ---------------------------------------------------------------- engines
function cramerGen(rng: Rng, L: Difficulty): Draft | null {
  const cfg: Record<Difficulty, [number, number, number, number, string]> = {
    1: [2, 1, 6, 6, 'cramer_2x2_small'],
    2: [2, -9, 9, 9, 'cramer_2x2_signed'],
    3: [3, -5, 5, 6, 'cramer_3x3_small'],
    4: [3, -7, 7, 8, 'cramer_3x3_missing_variables'],
    5: [3, -12, 12, 10, 'cramer_3x3_large'],
  };
  const [n, lo, hi, sr, sub] = cfg[L];
  const d = buildSystem(rng, n, lo, hi, sr, { zeros: L === 4 ? 2 : 0 });
  if (!d) return null;
  const x = solutionOf(d);
  const { steps, D, Ds } = cramerSteps(d);
  steps.push({ k: 'result', tex: texAssign(d.vars, x) });
  steps.push(substitutionStep(d, x));
  return {
    subcategory: sub,
    difficulty: L,
    question: sysQuestion(d, 'q.sys.cramer'),
    data: { ...d, D, Ds },
    answer: answerOf(d, x),
    solutionSteps: steps,
    canonical: systemKey(d.A, d.b),
    crossKey: 'linsys:' + systemKey(d.A, d.b),
    handwritingCells: (n + 1) * n * n,
  };
}

function systemsGen(rng: Rng, L: Difficulty): Draft | null {
  const cfg: Record<Difficulty, [number, number, number, number, string, number]> = {
    1: [2, -6, 6, 6, 'two_equations_two_unknowns', 0],
    2: [3, -4, 4, 5, 'three_unknowns_missing_terms', 2],
    3: [3, -7, 7, 7, 'three_unknowns_signed', 0],
    4: [3, -10, 10, 9, 'three_unknowns_large', 0],
    5: [3, -7, 7, 8, 'three_unknowns_rearrange_first', 0],
  };
  const [n, lo, hi, sr, sub, zeros] = cfg[L];
  const d = buildSystem(rng, n, lo, hi, sr, { zeros });
  if (!d) return null;
  if (L === 5)
    d.moved = d.A.map(() => (rng.bool(0.7) ? [rng.int(0, n - 1)] : [])).map((mv, i) =>
      mv.filter((j) => d.A[i][j] !== 0),
    );
  if (L === 5 && d.moved!.every((m) => m.length === 0)) d.moved![0] = [d.A[0].findIndex((v) => v !== 0)];
  const x = solutionOf(d);
  const steps: Step[] = [];
  if (d.moved) steps.push({ k: 'sys.rearrange', tex: texSystem(d.A, d.b, d.vars) });
  const g = gaussianSteps(d, true);
  steps.push(...g.steps.slice(d.moved ? 1 : 0));
  steps.push({ k: 'result', tex: texAssign(d.vars, x) });
  steps.push(substitutionStep(d, x));
  return {
    subcategory: sub,
    difficulty: L,
    question: sysQuestion(d, 'q.sys.solve'),
    data: d,
    answer: answerOf(d, x),
    solutionSteps: steps,
    canonical: systemKey(d.A, d.b),
    crossKey: 'linsys:' + systemKey(d.A, d.b),
    handwritingCells: n * (n + 1) * 2,
  };
}

function gaussianGen(rng: Rng, L: Difficulty): Draft | null {
  const cfg: Record<Difficulty, [number, number, number, number, string]> = {
    1: [3, -4, 4, 5, 'gaussian_3x3_small'],
    2: [3, -7, 7, 7, 'gaussian_3x3_signed'],
    3: [3, -7, 7, 7, 'gaussian_3x3_zero_pivot_swap'],
    4: [3, -12, 12, 9, 'gaussian_3x3_large'],
    5: [4, -5, 5, 5, 'gaussian_4x4'],
  };
  const [n, lo, hi, sr, sub] = cfg[L];
  const d = buildSystem(rng, n, lo, hi, sr);
  if (!d) return null;
  if (L === 3) {
    // force a zero pivot in position (1,1) so a row swap is required
    if (d.A[0][0] !== 0) {
      const r = d.A.findIndex((row) => row[0] === 0);
      if (r < 0) {
        const x0 = solutionOf(d);
        d.A[0][0] = 0;
        if (detM(mat(d.A)).isZero() || d.A[0].filter((v) => v !== 0).length < 2) return null;
        d.b[0] = d.A[0].reduce((s, v, j) => s + v * x0[j], 0);
      } else {
        [d.A[0], d.A[r]] = [d.A[r], d.A[0]];
        [d.b[0], d.b[r]] = [d.b[r], d.b[0]];
      }
    }
  }
  const x = solutionOf(d);
  const g = gaussianSteps(d, false);
  const steps = [...g.steps, { k: 'result', tex: texAssign(d.vars, x) }, substitutionStep(d, x)];
  return {
    subcategory: sub,
    difficulty: L,
    question: {
      latex: `${texSystem(d.A, d.b, d.vars)} \\qquad ${texAugmented(
        d.A.map((r, i) => [...r, d.b[i]]),
        n,
      )}`,
      plainText: plainSystem(d.A, d.b, d.vars),
      instructionKey: 'q.sys.gaussian',
    },
    data: d,
    answer: answerOf(d, x),
    solutionSteps: steps,
    canonical: systemKey(d.A, d.b),
    crossKey: 'linsys:' + systemKey(d.A, d.b),
    handwritingCells: n * (n + 1) * 3,
  };
}

function gaussJordanGen(rng: Rng, L: Difficulty): Draft | null {
  const cfg: Record<Difficulty, [number, number, number, number, string]> = {
    1: [2, -6, 6, 6, 'gauss_jordan_2x2'],
    2: [3, -4, 4, 5, 'gauss_jordan_3x3_small'],
    3: [3, -7, 7, 7, 'gauss_jordan_3x3_signed'],
    4: [3, -10, 10, 9, 'gauss_jordan_3x3_large'],
    5: [4, -4, 4, 5, 'gauss_jordan_4x4'],
  };
  const [n, lo, hi, sr, sub] = cfg[L];
  const d = buildSystem(rng, n, lo, hi, sr);
  if (!d) return null;
  const x = solutionOf(d);
  const steps = [...gaussJordanSteps(d), { k: 'result', tex: texAssign(d.vars, x) }, substitutionStep(d, x)];
  return {
    subcategory: sub,
    difficulty: L,
    question: {
      latex: `${texSystem(d.A, d.b, d.vars)} \\qquad ${texAugmented(
        d.A.map((r, i) => [...r, d.b[i]]),
        n,
      )}`,
      plainText: plainSystem(d.A, d.b, d.vars),
      instructionKey: 'q.sys.gaussJordan',
    },
    data: d,
    answer: answerOf(d, x),
    solutionSteps: steps,
    canonical: systemKey(d.A, d.b),
    crossKey: 'linsys:' + systemKey(d.A, d.b),
    handwritingCells: n * (n + 1) * (n + 1),
  };
}

const wrap = (f: (rng: Rng, L: Difficulty) => Draft | null) => (rng: Rng, o: GenOptions) => f(rng, o.difficulty);

export const cramerEngine: CategoryEngine = {
  id: 'C02',
  version: '2.0.0',
  subcategories: [
    'cramer_2x2_small',
    'cramer_2x2_signed',
    'cramer_3x3_small',
    'cramer_3x3_missing_variables',
    'cramer_3x3_large',
  ],
  generate: wrap(cramerGen),
  verify: (ex) => {
    const d = ex.data as SysData & { D: number; Ds: number[] };
    return verifySystem(ex, 'linsys-cramer@1', [
      ['cramer_main_determinant', () => leibnizDet(mat(d.A)).eq(d.D)],
      [
        'cramer_replacement_determinants',
        () => d.Ds.every((Dj, j) => leibnizDet(mat(d.A.map((r, i) => r.map((v, k) => (k === j ? d.b[i] : v))))).eq(Dj)),
      ],
      ['cramer_ratios_integer', () => d.Ds.every((Dj) => Dj % d.D === 0)],
    ]);
  },
};
export const systemsEngine: CategoryEngine = {
  id: 'C03',
  version: '2.0.0',
  subcategories: [
    'two_equations_two_unknowns',
    'three_unknowns_missing_terms',
    'three_unknowns_signed',
    'three_unknowns_large',
    'three_unknowns_rearrange_first',
  ],
  generate: wrap(systemsGen),
  verify: (ex) => verifySystem(ex, 'linsys@1'),
};
export const gaussianEngine: CategoryEngine = {
  id: 'C08',
  version: '2.0.0',
  subcategories: [
    'gaussian_3x3_small',
    'gaussian_3x3_signed',
    'gaussian_3x3_zero_pivot_swap',
    'gaussian_3x3_large',
    'gaussian_4x4',
  ],
  generate: wrap(gaussianGen),
  verify: (ex) =>
    verifySystem(ex, 'linsys-gauss@1', [
      [
        'endpoint_is_upper_triangular_not_rref',
        () => ex.solutionSteps.some((s) => s.k === 'gauss.upper') && !ex.solutionSteps.some((s) => s.k === 'gj.rref'),
      ],
    ]),
};
export const gaussJordanEngine: CategoryEngine = {
  id: 'C07',
  version: '2.0.0',
  subcategories: [
    'gauss_jordan_2x2',
    'gauss_jordan_3x3_small',
    'gauss_jordan_3x3_signed',
    'gauss_jordan_3x3_large',
    'gauss_jordan_4x4',
  ],
  generate: wrap(gaussJordanGen),
  verify: (ex) =>
    verifySystem(ex, 'linsys-gj@1', [
      [
        'rref_identity_with_solution',
        () => {
          const d = ex.data as SysData;
          const n = d.vars.length;
          const { m } = rref(mat(d.A.map((r, i) => [...r, d.b[i]])), n);
          const v = ex.answer.value as Record<string, number>;
          return m.every((r, i) => r.slice(0, n).every((c, j) => c.eq(i === j ? 1 : 0)) && r[n].eq(v[d.vars[i]]));
        },
      ],
    ]),
};

/** Legacy import helpers: build drafts from a legacy (A, b) with known-integer unique solution. */
export function systemDraftFromLegacy(
  kind: 'C02' | 'C03' | 'C07' | 'C08',
  A: number[][],
  b: number[],
  L: Difficulty,
): Draft | null {
  const d: SysData = { A, b, vars: varsFor(A.length) };
  if (detM(mat(A)).isZero()) return null;
  const x = solutionOf(d);
  if (kind === 'C02') {
    const { steps, D, Ds } = cramerSteps(d);
    steps.push({ k: 'result', tex: texAssign(d.vars, x) }, substitutionStep(d, x));
    return {
      subcategory: A.length === 3 ? 'cramer_3x3_legacy' : 'cramer_2x2_legacy',
      difficulty: L,
      question: sysQuestion(d, 'q.sys.cramer'),
      data: { ...d, D, Ds },
      answer: answerOf(d, x),
      solutionSteps: steps,
      canonical: systemKey(A, b),
      crossKey: 'linsys:' + systemKey(A, b),
      handwritingCells: 36,
    };
  }
  if (kind === 'C03') {
    const g = gaussianSteps(d, true);
    return {
      subcategory: 'three_unknowns_legacy',
      difficulty: L,
      question: sysQuestion(d, 'q.sys.solve'),
      data: d,
      answer: answerOf(d, x),
      solutionSteps: [...g.steps, { k: 'result', tex: texAssign(d.vars, x) }, substitutionStep(d, x)],
      canonical: systemKey(A, b),
      crossKey: 'linsys:' + systemKey(A, b),
      handwritingCells: 24,
    };
  }
  const n = A.length;
  const q = {
    latex: `${texSystem(A, b, d.vars)} \\qquad ${texAugmented(
      A.map((r, i) => [...r, b[i]]),
      n,
    )}`,
    plainText: plainSystem(A, b, d.vars),
  };
  if (kind === 'C08') {
    const g = gaussianSteps(d, false);
    return {
      subcategory: `gaussian_${n}x${n}_legacy`,
      difficulty: L,
      question: { ...q, instructionKey: 'q.sys.gaussian' },
      data: d,
      answer: answerOf(d, x),
      solutionSteps: [...g.steps, { k: 'result', tex: texAssign(d.vars, x) }, substitutionStep(d, x)],
      canonical: systemKey(A, b),
      crossKey: 'linsys:' + systemKey(A, b),
      handwritingCells: n * (n + 1) * 3,
    };
  }
  return {
    subcategory: `gauss_jordan_${n}x${n}_legacy`,
    difficulty: L,
    question: { ...q, instructionKey: 'q.sys.gaussJordan' },
    data: d,
    answer: answerOf(d, x),
    solutionSteps: [...gaussJordanSteps(d), { k: 'result', tex: texAssign(d.vars, x) }, substitutionStep(d, x)],
    canonical: systemKey(A, b),
    crossKey: 'linsys:' + systemKey(A, b),
    handwritingCells: n * (n + 1) * (n + 1),
  };
}

export { texEq };
