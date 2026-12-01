// C01-A (2×2) and C01-B (3×3) determinants.
// Difficulty is driven by method and structure (direct formula → Sarrus → cofactor expansion along a chosen
// line → singular detection → determinant equations with an unknown), not only number size.
import { Rat } from '../../core/rational.ts';
import type { Rng } from '../../core/rng.ts';
import { mat, minorMatrix, det as detM } from '../../core/matrix.ts';
import type { Exercise, GenOptions } from '../../core/types.ts';
import { texMatrix, texParen, texNum } from '../../core/tex.ts';
import { leibnizDet, randIntMatrix, runChecks, type CategoryEngine, type Draft } from './common.ts';

type Cell = number | 'x';
export interface DetData {
  n: 2 | 3;
  /** Matrix; when kind = equation, entries may be "x" or linear "a*x+b" encoded as [a,b]. */
  A: (number | [number, number])[][];
  kind: 'evaluate' | 'equation';
  rhs?: number;
  method: 'formula' | 'sarrus' | 'cofactor';
  line?: { type: 'row' | 'col'; index: number };
}

const cellTex = (c: number | [number, number]): string => {
  if (typeof c === 'number') return texNum(c);
  const [a, b] = c;
  const ax = a === 1 ? 'x' : a === -1 ? '-x' : `${a}x`;
  return b === 0 ? ax : `${ax} ${b < 0 ? '-' : '+'} ${Math.abs(b)}`;
};
const cellPlain = (c: number | [number, number]): string => (typeof c === 'number' ? String(c) : cellTex(c));

/** Evaluate a matrix with linear entries at x (exact). */
function at(A: (number | [number, number])[][], x: Rat): Rat[][] {
  return A.map((r) => r.map((c) => (typeof c === 'number' ? Rat.of(c) : x.mul(c[0]).add(c[1]))));
}

/** det as linear function of x: returns [slope, intercept] via two evaluations + check at a third point. */
function detLinear(A: (number | [number, number])[][]): [Rat, Rat] | null {
  const d0 = detM(at(A, Rat.ZERO));
  const d1 = detM(at(A, Rat.ONE));
  const d2 = detM(at(A, Rat.of(2)));
  const slope = d1.sub(d0);
  if (!d2.sub(d1).eq(slope)) return null; // not linear in x
  return [slope, d0];
}

function texDet(A: (number | [number, number])[][]): string {
  const rows = A.map((r) => r.map(cellTex).join(' & ')).join(' \\\\ ');
  return `\\begin{vmatrix} ${rows} \\end{vmatrix}`;
}

function steps2(A: number[][]) {
  const [[a, b], [c, d]] = A;
  return [
    { k: 'det2.formula', tex: `\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix} = ad - bc` },
    { k: 'det2.substitute', tex: `= ${texParen(a)}\\cdot${texParen(d)} - ${texParen(b)}\\cdot${texParen(c)}` },
    { k: 'det2.products', tex: `= ${texParen(a * d)} - ${texParen(b * c)}` },
    { k: 'result', tex: `= ${a * d - b * c}` },
  ];
}

function sarrusSteps(A: number[][]) {
  const p = (i: number[]) => A[0][i[0]] * A[1][i[1]] * A[2][i[2]];
  const plus = [
    [0, 1, 2],
    [1, 2, 0],
    [2, 0, 1],
  ];
  const minus = [
    [2, 1, 0],
    [0, 2, 1],
    [1, 0, 2],
  ];
  const show = (i: number[]) => `${texParen(A[0][i[0]])}${texParen(A[1][i[1]])}${texParen(A[2][i[2]])}`;
  const P = plus.map(p);
  const M = minus.map(p);
  const sp = P.reduce((s, v) => s + v, 0);
  const sm = M.reduce((s, v) => s + v, 0);
  return [
    { k: 'det3.sarrus', tex: `\\text{Sarrus}` },
    { k: 'det3.diagDown', tex: `${plus.map(show).join(' + ')} = ${P.map(texParen).join(' + ')} = ${sp}` },
    { k: 'det3.diagUp', tex: `${minus.map(show).join(' + ')} = ${M.map(texParen).join(' + ')} = ${sm}` },
    { k: 'result', tex: `\\det A = ${texParen(sp)} - ${texParen(sm)} = ${sp - sm}` },
  ];
}

function cofactorSteps(A: number[][], line: { type: 'row' | 'col'; index: number }) {
  const M = mat(A);
  const terms: string[] = [];
  const vals: string[] = [];
  const steps = [
    { k: line.type === 'row' ? 'det3.expandRow' : 'det3.expandCol', p: { n: line.index + 1 } },
  ] as Draft['solutionSteps'];
  let total = 0;
  for (let t = 0; t < 3; t++) {
    const i = line.type === 'row' ? line.index : t;
    const j = line.type === 'row' ? t : line.index;
    const a = A[i][j];
    const sign = (i + j) % 2 === 0 ? 1 : -1;
    if (a === 0) {
      steps.push({ k: 'det3.zeroTerm', p: { i: i + 1, j: j + 1 } });
      continue;
    }
    const sub = minorMatrix(M, i, j);
    const m = detM(sub).toInt();
    const c = sign * m;
    total += a * c;
    steps.push({
      k: 'det3.cofactor',
      p: { i: i + 1, j: j + 1 },
      tex: `C_{${i + 1}${j + 1}} = ${sign < 0 ? '-' : '+'}${texMatrix(sub, 'vmatrix')} = ${sign < 0 ? '-' : '+'}${texParen(m)} = ${c}`,
    });
    terms.push(`${texParen(a)}\\cdot${texParen(c)}`);
    vals.push(texParen(a * c));
  }
  steps.push({ k: 'det3.sum', tex: `\\det A = ${terms.join(' + ') || '0'} = ${vals.join(' + ') || '0'}` });
  steps.push({ k: 'result', tex: `\\det A = ${total}` });
  return { steps, total };
}

function bestLine(A: number[][]): { type: 'row' | 'col'; index: number } {
  let best = { type: 'row' as 'row' | 'col', index: 0, zeros: -1 };
  for (let i = 0; i < 3; i++) {
    const zr = A[i].filter((x) => x === 0).length;
    const zc = A.map((r) => r[i]).filter((x) => x === 0).length;
    if (zr > best.zeros) best = { type: 'row', index: i, zeros: zr };
    if (zc > best.zeros) best = { type: 'col', index: i, zeros: zc };
  }
  return { type: best.type, index: best.index };
}

function evalDraft(
  n: 2 | 3,
  A: number[][],
  difficulty: Draft['difficulty'],
  subcategory: string,
  method: DetData['method'],
): Draft {
  const value = detM(mat(A)).toInt();
  let steps: Draft['solutionSteps'];
  let line: DetData['line'];
  if (n === 2) steps = steps2(A);
  else if (method === 'sarrus') steps = sarrusSteps(A);
  else {
    line = bestLine(A);
    steps = cofactorSteps(A, line).steps;
  }
  if (value === 0) steps.push({ k: 'det.singular' });
  const tex = texMatrix(A, 'vmatrix');
  return {
    subcategory,
    difficulty,
    question: { latex: tex, plainText: `det ${JSON.stringify(A)}`, instructionKey: 'q.det.evaluate' },
    data: { n, A, kind: 'evaluate', method, line } satisfies DetData,
    answer: { latex: `\\det = ${value}`, plainText: String(value), value: { det: value, singular: value === 0 } },
    solutionSteps: steps,
    canonical: JSON.stringify(A),
    handwritingCells: n * n,
  };
}

// ---- determinant equations: the expansion with x is written out (R-008) before its linear form ----
type LinCell = number | [number, number];

/** A factor in a written product: numbers as in the evaluation steps, x bare, other entries with x in parentheses. */
const factorTex = (c: LinCell): string =>
  typeof c === 'number' ? texParen(c) : c[0] === 1 && c[1] === 0 ? 'x' : `\\left(${cellTex(c)}\\right)`;

/** s·x + k as a term of a sum: bare when it is a positive multiple of x, otherwise in parentheses like a negative number. */
function linTermTex(s: number, k: number): string {
  if (s === 0) return texParen(k);
  const ax = s === 1 ? 'x' : s === -1 ? '-x' : `${s}x`;
  return k === 0 && s > 0 ? ax : `\\left(${k === 0 ? ax : `${ax} ${k < 0 ? '-' : '+'} ${Math.abs(k)}`}\\right)`;
}

/** Product of two entries as [slope, intercept]; a determinant linear in x never multiplies two entries with x. */
function cellProduct(p: LinCell, q: LinCell): [number, number] {
  const [a, b] = typeof p === 'number' ? [0, p] : p;
  const [c, d] = typeof q === 'number' ? [0, q] : q;
  if (a !== 0 && c !== 0) throw new Error('product of two entries with x');
  return [a * d + c * b, b * d];
}

/** 2×2: the formula ad − bc with the entries (some containing x) substituted, then the two products. */
function deteq2Steps(A: LinCell[][]): Draft['solutionSteps'] {
  const [[a, b], [c, d]] = A;
  return [
    { k: 'det2.formula', tex: `\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix} = ad - bc` },
    { k: 'det2.substitute', tex: `= ${factorTex(a)}\\cdot ${factorTex(d)} - ${factorTex(b)}\\cdot ${factorTex(c)}` },
    { k: 'det2.products', tex: `= ${linTermTex(...cellProduct(a, d))} - ${linTermTex(...cellProduct(b, c))}` },
  ];
}

/** 3×3 with one unknown entry: expand along its row or column (the one with more zeros), so every minor is numeric. */
function lineThroughUnknown(A: LinCell[][]): { type: 'row' | 'col'; index: number } {
  const i = A.findIndex((r) => r.some((c) => typeof c !== 'number'));
  const j = A[i].findIndex((c) => typeof c !== 'number');
  const zerosRow = A[i].filter((c) => c === 0).length;
  const zerosCol = A.filter((r) => r[j] === 0).length;
  return zerosCol > zerosRow ? { type: 'col', index: j } : { type: 'row', index: i };
}

function deteq3Steps(A: LinCell[][], line: { type: 'row' | 'col'; index: number }): Draft['solutionSteps'] {
  const steps: Draft['solutionSteps'] = [
    { k: line.type === 'row' ? 'det3.expandRow' : 'det3.expandCol', p: { n: line.index + 1 } },
  ];
  const terms: string[] = [];
  const vals: string[] = [];
  for (let t = 0; t < 3; t++) {
    const i = line.type === 'row' ? line.index : t;
    const j = line.type === 'row' ? t : line.index;
    const a = A[i][j];
    if (a === 0) {
      steps.push({ k: 'det3.zeroTerm', p: { i: i + 1, j: j + 1 } });
      continue;
    }
    const sub = A.filter((_, r) => r !== i).map((row) => row.filter((_, col) => col !== j));
    if (sub.some((row) => row.some((v) => typeof v !== 'number'))) throw new Error('expansion line does not contain x');
    const sign = (i + j) % 2 === 0 ? 1 : -1;
    const m = detM(mat(sub as number[][])).toInt();
    const c = sign * m;
    steps.push({
      k: 'det3.cofactor',
      p: { i: i + 1, j: j + 1 },
      tex: `C_{${i + 1}${j + 1}} = ${sign < 0 ? '-' : '+'}${texMatrix(sub as number[][], 'vmatrix')} = ${sign < 0 ? '-' : '+'}${texParen(m)} = ${c}`,
    });
    terms.push(`${factorTex(a)}\\cdot ${texParen(c)}`);
    vals.push(linTermTex(...cellProduct(a, c)));
  }
  steps.push({ k: 'det3.sum', tex: `\\det = ${terms.join(' + ')} = ${vals.join(' + ')}` });
  return steps;
}

function equationDraft(
  n: 2 | 3,
  A: (number | [number, number])[][],
  difficulty: Draft['difficulty'],
  subcategory: string,
  x: number,
): Draft | null {
  const lin = detLinear(A);
  if (!lin) return null;
  const [slope, intercept] = lin;
  if (slope.isZero()) return null;
  const rhs = slope.mul(x).add(intercept);
  if (!rhs.isInt()) return null;
  const sol = rhs.sub(intercept).div(slope);
  if (!sol.eq(x)) return null;
  const tex = `${texDet(A)} = ${rhs.tex()}`;
  const plainA = A.map((r) => r.map(cellPlain));
  const line = n === 3 ? lineThroughUnknown(A) : undefined;
  const steps: Draft['solutionSteps'] = [
    ...(n === 2 ? deteq2Steps(A) : deteq3Steps(A, line!)),
    {
      k: 'deteq.expand',
      tex: `\\det = ${slope.eq(1) ? '' : slope.eq(-1) ? '-' : slope.tex()}x ${intercept.sign() < 0 ? '-' : '+'} ${intercept.abs().tex()}`,
    },
    {
      k: 'deteq.setEqual',
      tex: `${slope.tex()}x ${intercept.sign() < 0 ? '-' : '+'} ${intercept.abs().tex()} = ${rhs.tex()}`,
    },
    { k: 'deteq.isolate', tex: `${slope.tex()}x = ${rhs.sub(intercept).tex()}` },
    { k: 'result', tex: `x = ${x}` },
    {
      k: 'verify.substitute',
      tex: `\\det\\big|_{x=${x}} = ${detM(at(A, Rat.of(x))).tex()} = ${rhs.tex()}\\ \\checkmark`,
    },
  ];
  return {
    subcategory,
    difficulty,
    question: { latex: tex, plainText: `det ${JSON.stringify(plainA)} = ${rhs}`, instructionKey: 'q.det.solveX' },
    data: {
      n,
      A,
      kind: 'equation',
      rhs: rhs.toInt(),
      method: n === 2 ? 'formula' : 'cofactor',
      line,
    } satisfies DetData,
    answer: { latex: `x = ${x}`, plainText: `x = ${x}`, value: { x } },
    solutionSteps: steps,
    canonical: JSON.stringify([A, rhs.toString()]),
    handwritingCells: n * n + 4,
  };
}

function placeUnknown(rng: Rng, A: number[][], count: number): (number | [number, number])[][] {
  const out: (number | [number, number])[][] = A.map((r) => r.slice());
  const n = A.length;
  const cells = rng.shuffle(Array.from({ length: n * n }, (_, i) => i)).slice(0, count);
  for (const c of cells) {
    const i = Math.floor(c / n);
    const j = c % n;
    const a = count === 1 ? 1 : rng.pick([1, 1, 2, -1]);
    out[i][j] = [a, count === 1 ? 0 : rng.int(-5, 5)];
  }
  return out;
}

function gen(n: 2 | 3, rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  if (n === 2) {
    switch (L) {
      case 1:
        return evalDraft(2, randIntMatrix(rng, 2, 2, 0, 9), 1, 'direct_nonnegative', 'formula');
      case 2:
        return evalDraft(2, randIntMatrix(rng, 2, 2, -9, 9), 2, 'direct_signed', 'formula');
      case 3:
        return evalDraft(2, randIntMatrix(rng, 2, 2, -25, 25), 3, 'direct_large', 'formula');
      case 4: {
        const A = randIntMatrix(rng, 2, 2, -9, 9);
        return equationDraft(2, placeUnknown(rng, A, 1), 4, 'equation_one_unknown_entry', rng.int(-12, 12));
      }
      default: {
        const A = randIntMatrix(rng, 2, 2, -9, 9);
        return equationDraft(2, placeUnknown(rng, A, 2), 5, 'equation_unknown_in_two_entries', rng.int(-12, 12));
      }
    }
  }
  switch (L) {
    case 1: {
      const A = randIntMatrix(rng, 3, 3, 0, 5);
      for (let z = 0; z < 2; z++) A[rng.int(0, 2)][rng.int(0, 2)] = 0;
      return evalDraft(3, A, 1, 'sarrus_small_nonnegative', 'sarrus');
    }
    case 2:
      return evalDraft(3, randIntMatrix(rng, 3, 3, -5, 5), 2, 'sarrus_signed', 'sarrus');
    case 3: {
      const A = randIntMatrix(rng, 3, 3, -9, 9);
      const line = rng.int(0, 2);
      const byRow = rng.bool();
      const zi = rng.int(0, 2);
      if (byRow) A[line][zi] = 0;
      else A[zi][line] = 0;
      return evalDraft(3, A, 3, 'cofactor_expansion', 'cofactor');
    }
    case 4: {
      // Includes deliberately singular matrices (dependent rows) ~25% of the time.
      const A = randIntMatrix(rng, 3, 3, -12, 12);
      if (rng.bool(0.25)) {
        const k1 = rng.nonzero(-2, 2);
        const k2 = rng.int(-2, 2);
        A[2] = A[0].map((v, j) => k1 * v + k2 * A[1][j]);
        if (A[2].some((v) => Math.abs(v) > 30)) return null;
      }
      return evalDraft(3, A, 4, 'cofactor_signed_with_singular', 'cofactor');
    }
    default: {
      const A = randIntMatrix(rng, 3, 3, -6, 6);
      return equationDraft(3, placeUnknown(rng, A, 1), 5, 'equation_one_unknown_entry', rng.int(-10, 10));
    }
  }
}

function verify(ex: Exercise) {
  const d = ex.data as DetData;
  const v = ex.answer.value as { det?: number; x?: number };
  const verifier = 'det-leibniz@1';
  if (d.kind === 'evaluate') {
    const A = mat(d.A as number[][]);
    return runChecks(verifier, [
      ['dimensions', () => A.length === d.n && A.every((r) => r.length === d.n)],
      ['integer_entries', () => A.every((r) => r.every((x) => x.isInt()))],
      ['leibniz_determinant', () => leibnizDet(A).eq(v.det!)],
      ['integer_answer', () => Number.isSafeInteger(v.det)],
    ]);
  }
  return runChecks(verifier, [
    ['dimensions', () => d.A.length === d.n],
    ['integer_answer', () => Number.isSafeInteger(v.x)],
    ['substitution_leibniz', () => leibnizDet(at(d.A, Rat.of(v.x!))).eq(d.rhs!)],
    [
      'uniqueness_linear_nonzero_slope',
      () => {
        const a = leibnizDet(at(d.A, Rat.ZERO));
        const b = leibnizDet(at(d.A, Rat.ONE));
        const c = leibnizDet(at(d.A, Rat.of(-3)));
        const slope = b.sub(a);
        return !slope.isZero() && c.eq(a.sub(slope.mul(3)));
      },
    ],
  ]);
}

export const det2Engine: CategoryEngine = {
  id: 'C01-A',
  version: '2.1.0', // 2.1.0: determinant equations show ad − bc with x (R-008)
  subcategories: [
    'direct_nonnegative',
    'direct_signed',
    'direct_large',
    'equation_one_unknown_entry',
    'equation_unknown_in_two_entries',
  ],
  generate: (rng, opts) => gen(2, rng, opts),
  verify,
};

export const det3Engine: CategoryEngine = {
  id: 'C01-B',
  version: '2.1.0', // 2.1.0: determinant equations show the cofactor expansion along a line through x (R-008)
  subcategories: [
    'sarrus_small_nonnegative',
    'sarrus_signed',
    'cofactor_expansion',
    'cofactor_signed_with_singular',
    'equation_one_unknown_entry',
  ],
  generate: (rng, opts) => gen(3, rng, opts),
  verify,
};

/** Build a C01-B draft from a legacy integer 3×3 matrix (legacy import path). */
export function det3FromLegacy(A: number[][], level: Draft['difficulty']): Draft {
  const method = level <= 2 ? 'sarrus' : 'cofactor';
  const sub = level <= 2 ? 'sarrus_signed' : 'cofactor_expansion';
  return evalDraft(3, A, level, sub, method);
}

export type { Cell };
