// C09 matrix polynomials, C10 cofactor matrix, C11 vector triple product, C12 Gauss-Seidel,
// C13 matrix equations, C14 matrix equality.
import { Rat, lcmBig } from '../../core/rational.ts';
import type { Rng } from '../../core/rng.ts';
import * as M from '../../core/matrix.ts';
import type { Mat } from '../../core/matrix.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../core/types.ts';
import { texMatrix, plainMatrix, texParen, texVec, plainVec, texLinear } from '../../core/tex.ts';
import { leibnizDet, randIntMatrix, runChecks, unimodular, type CategoryEngine, type Draft } from './common.ts';
import { gaussianSteps, type SysData } from './linsys.ts';

const I = (n: number) => M.identity(n);
const m = (a: number[][]) => M.mat(a);
const ti = (a: Mat) => M.toInts(a);

// =============================================================== C09 Matrix polynomials
interface PolyData {
  A: number[][];
  coefs: number[]; // c0 + c1 A + c2 A^2 + c3 A^3
}
function polyTex(coefs: number[], sym = 'A'): string {
  const parts: string[] = [];
  for (let k = coefs.length - 1; k >= 0; k--) {
    const c = coefs[k];
    if (c === 0) continue;
    const base = k === 0 ? 'I' : k === 1 ? sym : `${sym}^{${k}}`;
    const a = Math.abs(c);
    parts.push(`${c < 0 ? '-' : '+'} ${a === 1 ? '' : a}${base}`);
  }
  const s = parts.join(' ');
  return s.startsWith('+ ') ? s.slice(2) : '-' + s.slice(2);
}
function polyGen(rng: Rng, L: Difficulty): Draft | null {
  const cfg: Record<Difficulty, [number, number, number, string]> = {
    1: [2, 0, 3, 'square_plus_identity_2x2'],
    2: [2, -4, 4, 'quadratic_2x2'],
    3: [3, -3, 3, 'quadratic_3x3'],
    4: [2, -3, 3, 'cubic_2x2'],
    5: [3, -2, 2, 'cubic_3x3'],
  };
  const [n, lo, hi, sub] = cfg[L];
  const A = randIntMatrix(rng, n, n, lo, hi);
  if (A.flat().filter((v) => v !== 0).length < n + 1) return null;
  const coefs =
    L === 1
      ? [rng.nonzero(-5, 5), 0, 1]
      : L <= 3
        ? [rng.int(-6, 6), rng.nonzero(-4, 4), rng.pick([1, 1, 2, -1])]
        : [rng.int(-5, 5), rng.int(-3, 3), rng.nonzero(-2, 2), 1];
  const Am = m(A);
  const powers: Mat[] = [I(n), Am];
  for (let k = 2; k < coefs.length; k++) powers.push(M.mul(powers[k - 1], Am));
  let P = M.zeros(n, n);
  const steps: Step[] = [{ k: 'poly.define', tex: `p(A) = ${polyTex(coefs)}` }];
  for (let k = 2; k < coefs.length; k++)
    steps.push({
      k: 'poly.power',
      p: { k },
      tex: `A^{${k}} = ${k === 2 ? 'A\\cdot A' : `A^{${k - 1}}\\cdot A`} = ${texMatrix(powers[k])}`,
    });
  for (let k = coefs.length - 1; k >= 0; k--) {
    if (coefs[k] === 0) continue;
    const term = M.scale(coefs[k], powers[k]);
    P = M.add(P, term);
    steps.push({
      k: 'poly.term',
      p: { k },
      tex: `${texParen(coefs[k])}${k === 0 ? 'I' : k === 1 ? 'A' : `A^{${k}}`} = ${texMatrix(term)}`,
    });
  }
  steps.push({ k: 'poly.sum', tex: `p(A) = ${texMatrix(P)}` });
  const ans = ti(P);
  return {
    subcategory: sub,
    difficulty: L,
    question: {
      latex: `A = ${texMatrix(A)},\\quad p(A) = ${polyTex(coefs)}`,
      plainText: `A = ${plainMatrix(A)}; p(A) = ${polyTex(coefs).replace(/\^\{(\d)\}/g, '^$1')}`,
      instructionKey: 'q.poly.evaluate',
    },
    data: { A, coefs } satisfies PolyData,
    answer: { latex: `p(A) = ${texMatrix(ans)}`, plainText: plainMatrix(ans), value: { P: ans } },
    solutionSteps: steps,
    canonical: JSON.stringify([A, coefs]),
    handwritingCells: n * n * coefs.length,
  };
}
function polyVerify(ex: Exercise) {
  const d = ex.data as PolyData;
  const ans = (ex.answer.value as { P: number[][] }).P;
  return runChecks('matpoly-horner@1', [
    ['square_dimensions', () => d.A.length === d.A[0].length && ans.length === d.A.length],
    [
      'horner_evaluation',
      () => {
        const n = d.A.length;
        let H = M.scale(d.coefs[d.coefs.length - 1], I(n));
        for (let k = d.coefs.length - 2; k >= 0; k--) H = M.add(M.mul(H, m(d.A)), M.scale(d.coefs[k], I(n)));
        return M.equal(H, m(ans));
      },
    ],
    ['integer_entries', () => ans.every((r) => r.every(Number.isSafeInteger))],
  ]);
}
export const matrixPolyEngine: CategoryEngine = {
  id: 'C09',
  version: '2.0.0',
  subcategories: ['square_plus_identity_2x2', 'quadratic_2x2', 'quadratic_3x3', 'cubic_2x2', 'cubic_3x3'],
  generate: (rng, o) => polyGen(rng, o.difficulty),
  verify: polyVerify,
};

// =============================================================== C10 Cofactor matrix
function cofGen(rng: Rng, L: Difficulty): Draft | null {
  const cfg: Record<Difficulty, [number, number, number, string]> = {
    1: [2, -9, 9, 'cofactor_2x2'],
    2: [3, 0, 5, 'cofactor_3x3_nonnegative'],
    3: [3, -5, 5, 'cofactor_3x3_signed'],
    4: [3, -9, 9, 'cofactor_3x3_large'],
    5: [3, -7, 7, 'cofactor_and_adjugate_3x3'],
  };
  const [n, lo, hi, sub] = cfg[L];
  const A = randIntMatrix(rng, n, n, lo, hi);
  if (A.flat().filter((v) => v !== 0).length < n * n - 2) return null;
  const Am = m(A);
  const steps: Step[] = [{ k: 'cof.definition', tex: `C_{ij} = (-1)^{i+j} M_{ij}` }];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const sub = M.minorMatrix(Am, i, j);
      const mij = M.det(sub);
      const cij = M.cofactor(Am, i, j);
      steps.push({
        k: 'cof.entry',
        p: { i: i + 1, j: j + 1 },
        tex: `M_{${i + 1}${j + 1}} = ${n === 2 ? `|${mij.tex()}|` : texMatrix(sub, 'vmatrix')} = ${mij.tex()},\\quad C_{${i + 1}${j + 1}} = ${(i + j) % 2 ? '-' : '+'}(${mij.tex()}) = ${cij.tex()}`,
      });
    }
  const C = ti(M.cofactorMatrix(Am));
  steps.push({ k: 'cof.matrix', tex: `C = ${texMatrix(C)}` });
  let value: Record<string, unknown> = { C };
  let latex = `C = ${texMatrix(C)}`;
  if (L === 5) {
    const adj = ti(M.transpose(m(C)));
    steps.push({ k: 'cof.adjugate', tex: `\\operatorname{adj}(A) = C^{T} = ${texMatrix(adj)}` });
    value = { C, adj };
    latex += `,\\quad \\operatorname{adj}(A) = ${texMatrix(adj)}`;
  }
  const d = leibnizDet(Am);
  steps.push({ k: 'cof.check', tex: `A\\,C^{T} = ${d.tex()}\\,I \\;\\checkmark` });
  return {
    subcategory: sub,
    difficulty: L,
    question: {
      latex: `A = ${texMatrix(A)}`,
      plainText: `A = ${plainMatrix(A)}`,
      instructionKey: L === 5 ? 'q.cof.adjugate' : 'q.cof.matrix',
    },
    data: { A, withAdjugate: L === 5 },
    answer: { latex, plainText: plainMatrix(C), value },
    solutionSteps: steps,
    canonical: JSON.stringify([A, L === 5]),
    handwritingCells: n * n * 4,
  };
}
export const cofactorEngine: CategoryEngine = {
  id: 'C10',
  version: '2.0.0',
  subcategories: [
    'cofactor_2x2',
    'cofactor_3x3_nonnegative',
    'cofactor_3x3_signed',
    'cofactor_3x3_large',
    'cofactor_and_adjugate_3x3',
  ],
  generate: (rng, o) => cofGen(rng, o.difficulty),
  verify: (ex) => {
    const A = m((ex.data as { A: number[][] }).A);
    const v = ex.answer.value as { C: number[][]; adj?: number[][] };
    const n = A.length;
    return runChecks('cofactor-identity@1', [
      ['dimensions', () => v.C.length === n && v.C.every((r) => r.length === n)],
      ['identity_A_CT_equals_detA_I', () => M.equal(M.mul(A, M.transpose(m(v.C))), M.scale(leibnizDet(A), I(n)))],
      [
        'each_entry_signed_minor_leibniz',
        () =>
          v.C.every((r, i) =>
            r.every((c, j) =>
              leibnizDet(M.minorMatrix(A, i, j))
                .mul((i + j) % 2 ? -1 : 1)
                .eq(c),
            ),
          ),
      ],
      ['adjugate_is_transpose', () => !v.adj || M.equal(m(v.adj), M.transpose(m(v.C)))],
    ]);
  },
};

// =============================================================== C11 Vector triple product
type V3 = [number, number, number];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crossTex = (a: V3, b: V3, an: string, bn: string) =>
  `${an}\\times ${bn} = \\begin{vmatrix} \\mathbf{i} & \\mathbf{j} & \\mathbf{k} \\\\ ${a.join(' & ')} \\\\ ${b.join(' & ')} \\end{vmatrix} = ${texVec(cross(a, b))}`;
function tripleGen(rng: Rng, L: Difficulty): Draft | null {
  const cfg: Record<Difficulty, [number, number, 'left' | 'right' | 'both', string]> = {
    1: [0, 3, 'left', 'a_cross_bc_small'],
    2: [-4, 4, 'left', 'a_cross_bc_signed'],
    3: [-4, 4, 'right', 'ab_cross_c_signed'],
    4: [-7, 7, rng.bool() ? 'left' : 'right', 'triple_large'],
    5: [-5, 5, 'both', 'both_orders_compare'],
  };
  const [lo, hi, form, sub] = cfg[L];
  const v = (): V3 => [rng.int(lo, hi), rng.int(lo, hi), rng.int(lo, hi)];
  const a = v(),
    b = v(),
    c = v();
  if ([a, b, c].some((x) => x.every((t) => t === 0))) return null;
  if (cross(b, c).every((t) => t === 0) || cross(a, b).every((t) => t === 0)) return null;
  const steps: Step[] = [];
  const left = cross(a, cross(b, c));
  const right = cross(cross(a, b), c);
  const value: Record<string, V3> = {};
  if (form !== 'right') {
    const bc = cross(b, c);
    steps.push({ k: 'vec.inner', tex: crossTex(b, c, '\\mathbf{b}', '\\mathbf{c}') });
    steps.push({
      k: 'vec.outer',
      tex: `\\mathbf{a}\\times(\\mathbf{b}\\times\\mathbf{c}) = ${crossTex(a, bc, '', '').replace(/^\\times\s*=\s*/, '')}`,
    });
    value.left = left;
  }
  if (form !== 'left') {
    const ab = cross(a, b);
    steps.push({ k: 'vec.inner', tex: crossTex(a, b, '\\mathbf{a}', '\\mathbf{b}') });
    steps.push({
      k: 'vec.outer',
      tex: `(\\mathbf{a}\\times\\mathbf{b})\\times\\mathbf{c} = ${crossTex(ab, c, '', '').replace(/^\\times\s*=\s*/, '')}`,
    });
    value.right = right;
  }
  if (form === 'both') steps.push({ k: 'vec.compare', p: { equal: String(left.every((t, i) => t === right[i])) } });
  steps.push({
    k: 'vec.identity',
    tex:
      form === 'right'
        ? `(\\mathbf{a}\\cdot\\mathbf{c})\\mathbf{b} - (\\mathbf{b}\\cdot\\mathbf{c})\\mathbf{a} = ${texParen(dot(a, c))}${texVec(b)} - ${texParen(dot(b, c))}${texVec(a)} = ${texVec(right)}\\ \\checkmark`
        : `(\\mathbf{a}\\cdot\\mathbf{c})\\mathbf{b} - (\\mathbf{a}\\cdot\\mathbf{b})\\mathbf{c} = ${texParen(dot(a, c))}${texVec(b)} - ${texParen(dot(a, b))}${texVec(c)} = ${texVec(left)}\\ \\checkmark`,
  });
  const qExpr =
    form === 'left'
      ? '\\mathbf{a}\\times(\\mathbf{b}\\times\\mathbf{c})'
      : form === 'right'
        ? '(\\mathbf{a}\\times\\mathbf{b})\\times\\mathbf{c}'
        : '\\mathbf{a}\\times(\\mathbf{b}\\times\\mathbf{c}),\\; (\\mathbf{a}\\times\\mathbf{b})\\times\\mathbf{c}';
  const ansTex = [
    value.left && `\\mathbf{a}\\times(\\mathbf{b}\\times\\mathbf{c}) = ${texVec(value.left)}`,
    value.right && `(\\mathbf{a}\\times\\mathbf{b})\\times\\mathbf{c} = ${texVec(value.right)}`,
  ]
    .filter(Boolean)
    .join(',\\; ');
  return {
    subcategory: sub,
    difficulty: L,
    question: {
      latex: `${qExpr} \\text{ for } \\mathbf{a} = ${texVec(a)},\\; \\mathbf{b} = ${texVec(b)},\\; \\mathbf{c} = ${texVec(c)}`,
      plainText: `${form}: a=${plainVec(a)}, b=${plainVec(b)}, c=${plainVec(c)}`,
      instructionKey: 'q.vec.triple',
    },
    data: { a, b, c, form },
    answer: { latex: ansTex, plainText: Object.values(value).map(plainVec).join(' ; '), value },
    solutionSteps: steps,
    canonical: JSON.stringify([a, b, c, form]),
    handwritingCells: 24,
  };
}
export const tripleEngine: CategoryEngine = {
  id: 'C11',
  version: '2.0.0',
  subcategories: ['a_cross_bc_small', 'a_cross_bc_signed', 'ab_cross_c_signed', 'triple_large', 'both_orders_compare'],
  generate: (rng, o) => tripleGen(rng, o.difficulty),
  verify: (ex) => {
    const { a, b, c } = ex.data as { a: V3; b: V3; c: V3 };
    const v = ex.answer.value as { left?: V3; right?: V3 };
    const sc = (k: number, x: V3): V3 => [k * x[0], k * x[1], k * x[2]];
    const subv = (x: V3, y: V3): V3 => [x[0] - y[0], x[1] - y[1], x[2] - y[2]];
    return runChecks('triple-identity@1', [
      ['has_answer', () => !!(v.left || v.right)],
      [
        'bac_cab_identity_left',
        () => !v.left || subv(sc(dot(a, c), b), sc(dot(a, b), c)).every((t, i) => t === v.left![i]),
      ],
      ['identity_right', () => !v.right || subv(sc(dot(a, c), b), sc(dot(b, c), a)).every((t, i) => t === v.right![i])],
      ['orthogonality_left', () => !v.left || dot(v.left, a) === 0],
      ['orthogonality_right', () => !v.right || dot(v.right, c) === 0],
    ]);
  },
};

// =============================================================== C12 Gauss-Seidel
export interface SeidelData {
  A: number[][];
  b: number[];
  x0: number[];
  iterations: number;
  tolerance: string; // decimal string, e.g. "0.0001"
  digits: number;
}
export function decimal(r: Rat, digits: number): string {
  const neg = r.sign() < 0;
  const a = r.abs();
  const scale = 10n ** BigInt(digits);
  const q = (a.n * scale * 2n + a.d) / (a.d * 2n); // round half up
  const ip = q / scale;
  const fp = (q % scale).toString().padStart(digits, '0');
  const s = digits > 0 ? `${ip}.${fp}` : `${ip}`;
  return neg && s.replace(/[0.]/g, '') !== '' ? '-' + s : s;
}
export function seidelRun(d: SeidelData) {
  const n = d.A.length;
  const A = m(d.A);
  const x = d.x0.map((v) => Rat.of(v));
  const tol = Rat.parse(decToRat(d.tolerance));
  const rows: { k: number; x: Rat[]; change: Rat; residual: Rat }[] = [];
  let converged = false;
  for (let k = 1; k <= d.iterations; k++) {
    let change = Rat.ZERO;
    for (let i = 0; i < n; i++) {
      let s = Rat.of(d.b[i]);
      for (let j = 0; j < n; j++) if (j !== i) s = s.sub(A[i][j].mul(x[j]));
      const nx = s.div(A[i][i]);
      const dlt = nx.sub(x[i]).abs();
      if (dlt.cmp(change) > 0) change = dlt;
      x[i] = nx;
    }
    const res = M.matVec(A, x)
      .map((v, i) => v.sub(d.b[i]).abs())
      .reduce((p, q) => (q.cmp(p) > 0 ? q : p), Rat.ZERO);
    rows.push({ k, x: x.slice(), change, residual: res });
    if (change.cmp(tol) < 0) {
      converged = true;
      break;
    }
  }
  return { rows, converged };
}
function decToRat(s: string): string {
  const [ip, fp = ''] = s.split('.');
  return `${ip}${fp}/${10n ** BigInt(fp.length)}`;
}
export const strictlyDiagonallyDominant = (A: number[][]) =>
  A.every((r, i) => Math.abs(r[i]) > r.reduce((s, v, j) => (j === i ? s : s + Math.abs(v)), 0));
function seidelGen(rng: Rng, L: Difficulty, o: GenOptions): Draft | null {
  const cfg: Record<Difficulty, [number, number, string, string]> = {
    1: [2, 3, '0.01', 'gs_2x2_three_iterations'],
    2: [2, 6, '0.001', 'gs_2x2_tolerance'],
    3: [3, 3, '0.01', 'gs_3x3_three_iterations'],
    4: [3, 6, '0.001', 'gs_3x3_tolerance'],
    5: [3, 12, '0.0001', 'gs_3x3_until_tolerance'],
  };
  const [n, iterations, tolerance, sub] = cfg[L];
  const A = randIntMatrix(rng, n, n, -3, 3);
  for (let i = 0; i < n; i++) {
    const off = A[i].reduce((s, v, j) => (j === i ? s : s + Math.abs(v)), 0);
    A[i][i] = (off + rng.int(2, 6)) * rng.pick([1, 1, 1, -1]);
  }
  if (!strictlyDiagonallyDominant(A)) return null;
  const xs = Array.from({ length: n }, () => rng.int(-(o.answerRange ?? 6), o.answerRange ?? 6));
  const b = A.map((r) => r.reduce((s, v, j) => s + v * xs[j], 0));
  const data: SeidelData = { A, b, x0: new Array(n).fill(0), iterations, tolerance, digits: L >= 4 ? 5 : 4 };
  const { rows, converged } = seidelRun(data);
  const vars = ['x', 'y', 'z'].slice(0, n);
  const steps: Step[] = [
    {
      k: 'gs.dominance',
      tex: A.map(
        (r, i) =>
          `|${r[i]}| > ${r
            .filter((_, j) => j !== i)
            .map((v) => `|${v}|`)
            .join(' + ')}`,
      ).join(',\\quad '),
    },
    {
      k: 'gs.formulas',
      tex: A.map(
        (r, i) =>
          `${vars[i]}^{(k+1)} = \\dfrac{1}{${r[i]}}\\left(${b[i]} ${r.map((v, j) => (j === i || v === 0 ? '' : `${v > 0 ? '-' : '+'} ${Math.abs(v) === 1 ? '' : Math.abs(v)}${vars[j]}^{(${j < i ? 'k+1' : 'k'})}`)).join(' ')}\\right)`,
      ).join(' \\\\ '),
    },
    { k: 'gs.initial', tex: `${vars.map((v) => `${v}^{(0)}`).join(', ')} = ${data.x0.join(', ')}` },
  ];
  for (const r of rows)
    steps.push({
      k: 'gs.iteration',
      p: { k: r.k },
      tex: `k=${r.k}:\\; ${vars.map((v, i) => `${v} \\approx ${decimal(r.x[i], data.digits)}`).join(',\\; ')};\\;\\; \\max|\\Delta| \\approx ${decimal(r.change, data.digits + 1)},\\; \\|r\\|_\\infty \\approx ${decimal(r.residual, data.digits)}`,
    });
  steps.push({ k: converged ? 'gs.converged' : 'gs.notConverged', p: { tol: tolerance, k: rows.length } });
  steps.push({ k: 'gs.exact', tex: `\\text{exact: } ${vars.map((v, i) => `${v} = ${xs[i]}`).join(',\\; ')}` });
  const last = rows[rows.length - 1];
  return {
    subcategory: sub,
    difficulty: L,
    question: {
      latex: `${A.map((r, i) => `${texLinear(r, vars)} = ${b[i]}`).join(' \\\\ ')}`
        .replace(/^/, '\\begin{cases} ')
        .concat(' \\end{cases}'),
      plainText:
        A.map((r, i) => `${r.join(',')} | ${b[i]}`).join('; ') + ` (x0=0, iterations≤${iterations}, tol=${tolerance})`,
      instructionKey: 'q.gs.iterate',
    },
    data,
    answer: {
      latex: `${vars.map((v, i) => `${v} = ${xs[i]}`).join(',\\; ')}\\quad (k=${last.k}:\\ ${vars.map((v, i) => `${v}\\approx ${decimal(last.x[i], data.digits)}`).join(',\\ ')})`,
      plainText: `${vars.map((v, i) => `${v} = ${xs[i]}`).join(', ')} | k=${last.k}: ${last.x.map((t) => decimal(t, data.digits)).join(', ')}`,
      value: {
        exact: Object.fromEntries(vars.map((v, i) => [v, xs[i]])),
        iterationsPerformed: rows.length,
        converged,
        approximation: last.x.map((t) => decimal(t, data.digits)),
      },
    },
    solutionSteps: steps,
    canonical: JSON.stringify([A, b, iterations]),
    handwritingCells: rows.length * n * 3,
  };
}
export const seidelEngine: CategoryEngine = {
  id: 'C12',
  version: '2.0.0',
  subcategories: [
    'gs_2x2_three_iterations',
    'gs_2x2_tolerance',
    'gs_3x3_three_iterations',
    'gs_3x3_tolerance',
    'gs_3x3_until_tolerance',
  ],
  generate: (rng, o) => seidelGen(rng, o.difficulty, o),
  verify: (ex) => {
    const d = ex.data as SeidelData;
    const v = ex.answer.value as {
      exact: Record<string, number>;
      iterationsPerformed: number;
      converged: boolean;
      approximation: string[];
    };
    const x = Object.values(v.exact);
    return runChecks('gauss-seidel@1', [
      ['strict_diagonal_dominance', () => strictlyDiagonallyDominant(d.A)],
      ['exact_solution_integer', () => x.every(Number.isSafeInteger)],
      ['exact_solution_substitution', () => d.A.every((r, i) => r.reduce((s, c, j) => s + c * x[j], 0) === d.b[i])],
      ['unique_exact_solution', () => !leibnizDet(m(d.A)).isZero()],
      [
        'iterations_rerun_and_convergence_claim_honest',
        () => {
          const run = seidelRun(d);
          return (
            run.rows.length === v.iterationsPerformed &&
            run.converged === v.converged &&
            run.rows[run.rows.length - 1].x.every((t, i) => decimal(t, d.digits) === v.approximation[i])
          );
        },
      ],
      [
        'approximation_close_to_exact_when_converged',
        () => !v.converged || v.approximation.every((s, i) => Math.abs(Number(s) - x[i]) < 0.05),
      ],
    ]);
  },
};

// =============================================================== C13 Matrix equations
export type MEForm =
  | 'basic'
  | 'scalar'
  | 'both_sides'
  | 'transpose'
  | 'parentheses'
  | 'nested'
  | 'fractional'
  | 'AX'
  | 'XA'
  | 'AXB'
  | 'combined'
  | 'multiple_known';
export interface MEData {
  form: MEForm;
  n: 2 | 3;
  k: string[]; // scalar coefficients (rational strings)
  mats: Record<string, number[][]>; // known matrices
}
/** Residual function F(X) = LHS(X) - RHS(X). Linear (affine) in X for every supported form. */
export function meResidual(d: MEData, X: Mat): Mat {
  const k = d.k.map((s) => Rat.parse(s));
  const A = d.mats.A ? m(d.mats.A) : (undefined as unknown as Mat);
  const B = d.mats.B ? m(d.mats.B) : (undefined as unknown as Mat);
  const C = d.mats.C ? m(d.mats.C) : (undefined as unknown as Mat);
  switch (d.form) {
    case 'basic': // X + A = B
      return M.sub(M.add(X, A), B);
    case 'scalar': // k0 X - A = B
      return M.sub(M.sub(M.scale(k[0], X), A), B);
    case 'both_sides': // k0 X + A = k1 X + B
      return M.sub(M.add(M.scale(k[0], X), A), M.add(M.scale(k[1], X), B));
    case 'transpose': // k0 X + A^T = B
      return M.sub(M.add(M.scale(k[0], X), M.transpose(A)), B);
    case 'parentheses': // k0 (X - A) + B = C
      return M.sub(M.add(M.scale(k[0], M.sub(X, A)), B), C);
    case 'nested': // k0 [ k1 (X + A) - B ] = C
      return M.sub(M.scale(k[0], M.sub(M.scale(k[1], M.add(X, A)), B)), C);
    case 'fractional': // k0 (X + A) = B with fractional k0
      return M.sub(M.scale(k[0], M.add(X, A)), B);
    case 'multiple_known': // k0 X + A - B = k1 C + X^?  → k0 X + A - B = C
      return M.sub(M.sub(M.add(M.scale(k[0], X), A), B), C);
    case 'AX':
      return M.sub(M.mul(A, X), B);
    case 'XA':
      return M.sub(M.mul(X, A), B);
    case 'AXB':
      return M.sub(M.mul(M.mul(A, X), B), C);
    case 'combined': // A X + k0 X = B  → (A + k0 I) X = B
      return M.sub(M.add(M.mul(A, X), M.scale(k[0], X)), B);
  }
}
/** Operator matrix of X ↦ F(X) − F(0), via basis matrices (independent of form-specific solving). */
export function meOperator(d: MEData): Mat {
  const n = d.n;
  const F0 = M.vec(meResidual(d, M.zeros(n, n)));
  const cols: Rat[][] = [];
  for (let p = 0; p < n * n; p++) {
    const E = M.zeros(n, n);
    E[Math.floor(p / n)][p % n] = Rat.ONE;
    cols.push(M.vec(meResidual(d, E)).map((v, i) => v.sub(F0[i])));
  }
  return M.transpose(cols);
}
const kTex = (s: string, first = true) => {
  const r = Rat.parse(s);
  if (r.eq(1)) return first ? '' : '+';
  if (r.eq(-1)) return '-';
  return r.tex();
};
function meTex(d: MEData): string {
  const k = d.k;
  switch (d.form) {
    case 'basic':
      return `X + A = B`;
    case 'scalar':
      return `${kTex(k[0])}X - A = B`;
    case 'both_sides':
      return `${kTex(k[0])}X + A = ${kTex(k[1])}X + B`;
    case 'transpose':
      return `${kTex(k[0])}X + A^{T} = B`;
    case 'parentheses':
      return `${kTex(k[0])}\\left(X - A\\right) + B = C`;
    case 'nested':
      return `${kTex(k[0])}\\left[${kTex(k[1])}\\left(X + A\\right) - B\\right] = C`;
    case 'fractional':
      return `${kTex(k[0])}\\left(X + A\\right) = B`;
    case 'multiple_known':
      return `${kTex(k[0])}X + A - B = C`;
    case 'AX':
      return `AX = B`;
    case 'XA':
      return `XA = B`;
    case 'AXB':
      return `AXB = C`;
    case 'combined':
      return `AX ${Rat.parse(k[0]).sign() < 0 ? '-' : '+'} ${Rat.parse(k[0]).abs().eq(1) ? '' : Rat.parse(k[0]).abs().tex()}X = B`;
  }
}
function meSteps(d: MEData, X: Mat): Step[] {
  const s: Step[] = [];
  const k = d.k.map((t) => Rat.parse(t));
  const mt = (a: Mat) => texMatrix(a);
  const A = d.mats.A && m(d.mats.A);
  const B = d.mats.B && m(d.mats.B);
  const C = d.mats.C && m(d.mats.C);
  switch (d.form) {
    case 'basic':
      s.push({ k: 'me.isolate', tex: `X = B - A = ${mt(M.sub(B!, A!))}` });
      break;
    case 'scalar': {
      const r = M.add(B!, A!);
      s.push({ k: 'me.isolate', tex: `${kTex(d.k[0])}X = B + A = ${mt(r)}` });
      if (!k[0].eq(1)) s.push({ k: 'me.divideScalar', tex: `X = ${Rat.ONE.div(k[0]).tex()}${mt(r)}` });
      break;
    }
    case 'both_sides': {
      const c = k[0].sub(k[1]);
      const r = M.sub(B!, A!);
      s.push({
        k: 'me.collectX',
        tex: `${texParen(k[0])}X - ${texParen(k[1])}X = B - A \\Rightarrow ${c.tex()}X = ${mt(r)}`,
      });
      if (!c.eq(1)) s.push({ k: 'me.divideScalar', tex: `X = ${Rat.ONE.div(c).tex()}${mt(r)}` });
      break;
    }
    case 'transpose': {
      const At = M.transpose(A!);
      s.push({ k: 'me.transpose', tex: `A^{T} = ${mt(At)}` });
      const r = M.sub(B!, At);
      s.push({ k: 'me.isolate', tex: `${kTex(d.k[0])}X = B - A^{T} = ${mt(r)}` });
      if (!k[0].eq(1)) s.push({ k: 'me.divideScalar', tex: `X = ${Rat.ONE.div(k[0]).tex()}${mt(r)}` });
      break;
    }
    case 'parentheses': {
      const r = M.sub(C!, B!);
      s.push({ k: 'me.isolate', tex: `${kTex(d.k[0])}(X - A) = C - B = ${mt(r)}` });
      const r2 = M.scale(Rat.ONE.div(k[0]), r);
      s.push({ k: 'me.divideScalar', tex: `X - A = ${mt(r2)}` });
      s.push({ k: 'me.isolate', tex: `X = ${mt(r2)} + A` });
      break;
    }
    case 'nested': {
      const r1 = M.scale(Rat.ONE.div(k[0]), C!);
      s.push({ k: 'me.outerDivide', tex: `${kTex(d.k[1])}(X + A) - B = ${Rat.ONE.div(k[0]).tex()}C = ${mt(r1)}` });
      const r2 = M.add(r1, B!);
      s.push({ k: 'me.isolate', tex: `${kTex(d.k[1])}(X + A) = ${mt(r2)}` });
      const r3 = M.scale(Rat.ONE.div(k[1]), r2);
      s.push({ k: 'me.divideScalar', tex: `X + A = ${mt(r3)}` });
      s.push({ k: 'me.isolate', tex: `X = ${mt(r3)} - A` });
      break;
    }
    case 'fractional': {
      const r = M.scale(Rat.ONE.div(k[0]), B!);
      s.push({ k: 'me.multiplyReciprocal', tex: `X + A = ${Rat.ONE.div(k[0]).tex()}B = ${mt(r)}` });
      s.push({ k: 'me.isolate', tex: `X = ${mt(r)} - A` });
      break;
    }
    case 'multiple_known': {
      const r = M.add(M.sub(C!, A!), B!);
      s.push({ k: 'me.isolate', tex: `${kTex(d.k[0])}X = C - A + B = ${mt(r)}` });
      if (!k[0].eq(1)) s.push({ k: 'me.divideScalar', tex: `X = ${Rat.ONE.div(k[0]).tex()}${mt(r)}` });
      break;
    }
    case 'AX':
    case 'XA':
    case 'combined': {
      const Mx = d.form === 'combined' ? M.add(A!, M.scale(k[0], I(d.n))) : A!;
      const lbl =
        d.form === 'combined' ? `(A ${k[0].sign() < 0 ? '-' : '+'} ${k[0].abs().eq(1) ? '' : k[0].abs().tex()}I)` : 'A';
      if (d.form === 'combined')
        s.push({
          k: 'me.factor',
          tex: `(A ${k[0].sign() < 0 ? '-' : '+'} ${k[0].abs().eq(1) ? '' : k[0].abs().tex()}I)X = B,\\quad A ${k[0].sign() < 0 ? '-' : '+'} ${k[0].abs().eq(1) ? '' : k[0].abs().tex()}I = ${mt(Mx)}`,
        });
      const dt = M.det(Mx);
      s.push({ k: 'me.det', tex: `\\det = ${dt.tex()} \\neq 0` });
      const inv = M.inverse(Mx)!;
      s.push({ k: 'me.inverse', tex: `${lbl}^{-1} = \\dfrac{1}{${dt.tex()}}\\operatorname{adj} = ${mt(inv)}` });
      s.push({
        k: d.form === 'XA' ? 'me.rightMultiply' : 'me.leftMultiply',
        tex: d.form === 'XA' ? `X = BA^{-1} = ${mt(M.mul(B!, inv))}` : `X = ${lbl}^{-1}B = ${mt(M.mul(inv, B!))}`,
      });
      break;
    }
    case 'AXB': {
      const Bm = B!;
      const ia = M.inverse(A!)!;
      const ib = M.inverse(Bm)!;
      s.push({ k: 'me.det', tex: `\\det A = ${M.det(A!).tex()},\\; \\det B = ${M.det(Bm).tex()}` });
      s.push({ k: 'me.inverse', tex: `A^{-1} = ${mt(ia)},\\quad B^{-1} = ${mt(ib)}` });
      s.push({ k: 'me.bothSides', tex: `X = A^{-1}CB^{-1} = ${mt(M.mul(M.mul(ia, C!), ib))}` });
      break;
    }
  }
  s.push({ k: 'result', tex: `X = ${mt(X)}` });
  s.push({ k: 'verify.substitute', tex: `F(X) = ${mt(meResidual(d, X))} \\;\\checkmark` });
  return s;
}
const ME_BY_LEVEL: Record<Difficulty, MEForm[]> = {
  1: ['basic', 'scalar'],
  2: ['both_sides', 'transpose', 'multiple_known'],
  3: ['parentheses', 'fractional', 'AX'],
  4: ['nested', 'XA', 'AX'],
  5: ['AXB', 'combined', 'nested'],
};
function meGen(rng: Rng, L: Difficulty, o: GenOptions): Draft | null {
  const n: 2 | 3 = o.dimension ?? (rng.bool(0.7) ? 3 : 2);
  const form = (o.subcategory as MEForm) ?? rng.pick(ME_BY_LEVEL[L]);
  const R = (lo = -6, hi = 6) => randIntMatrix(rng, n, n, lo, hi);
  const X = m(R(-5, 5));
  const d: MEData = { form, n, k: [], mats: {} };
  const kk = (v: number) => String(v);
  switch (form) {
    case 'basic':
      d.mats.A = R();
      break;
    case 'scalar':
      d.k = [kk(rng.pick([2, 3, -2, 4, -3]))];
      d.mats.A = R();
      break;
    case 'both_sides': {
      const a = rng.int(-5, 5);
      let b = rng.int(-5, 5);
      if (a === b) b = a + rng.pick([1, -1, 2, -2]);
      d.k = [kk(a), kk(b)];
      d.mats.A = R();
      break;
    }
    case 'transpose':
      d.k = [kk(rng.pick([1, 2, -1, 3]))];
      d.mats.A = R();
      break;
    case 'parentheses':
      d.k = [kk(rng.pick([2, 3, -2, -3, 4]))];
      d.mats.A = R();
      d.mats.B = R();
      break;
    case 'nested':
      d.k = [kk(rng.pick([2, -2, 3, -1])), kk(rng.pick([2, 3, -2, -3]))];
      d.mats.A = R(-4, 4);
      d.mats.B = R(-4, 4);
      break;
    case 'fractional':
      d.k = [rng.pick(['1/2', '1/3', '2/3', '-1/2', '3/2', '3/4'])];
      d.mats.A = R();
      break;
    case 'multiple_known':
      d.k = [kk(rng.pick([2, 3, -2, -1]))];
      d.mats.A = R();
      d.mats.B = R();
      break;
    case 'AX':
    case 'XA':
      d.mats.A =
        L <= 3
          ? unimodular(rng, n, n + 2, 6)
          : (() => {
              const A = R(-4, 4);
              return A;
            })();
      break;
    case 'AXB':
      d.mats.A = unimodular(rng, n, n + 1, 5);
      d.mats.B = unimodular(rng, n, n + 1, 5);
      break;
    case 'combined':
      d.k = [kk(rng.pick([1, 2, -1, -2, 3]))];
      d.mats.A = R(-4, 4);
      break;
  }
  // Constructive: compute the remaining known matrix so that the chosen integer X is the solution.
  const target =
    form === 'basic' ||
    form === 'scalar' ||
    form === 'both_sides' ||
    form === 'transpose' ||
    form === 'fractional' ||
    form === 'AX' ||
    form === 'XA' ||
    form === 'combined'
      ? 'B'
      : 'C';
  d.mats[target] = M.toInts(M.zeros(n, n));
  const F = meResidual(d, X); // = LHS - RHS with target = 0, so target must equal LHS - (RHS without target)
  const T = F;
  if (!M.isIntMat(T)) return null;
  d.mats[target] = M.toInts(T);
  if (T.flat().some((v) => Math.abs(v.toInt()) > 99)) return null;
  // uniqueness: operator rank must be n²
  const op = meOperator(d);
  if (M.rank(op) !== n * n) return null;
  if (!M.equal(meResidual(d, X), M.zeros(n, n))) return null;
  const Xi = ti(X);
  const mats = Object.entries(d.mats)
    .sort()
    .map(([name, v]) => `${name} = ${texMatrix(v)}`)
    .join(',\\quad ');
  return {
    subcategory: `${form}_${n}x${n}`,
    difficulty: L,
    question: {
      latex: `${meTex(d)},\\qquad ${mats}`,
      plainText: `${meTex(d)}; ${Object.entries(d.mats)
        .sort()
        .map(([k2, v]) => `${k2}=${plainMatrix(v)}`)
        .join('; ')}`,
      instructionKey: 'q.me.solve',
    },
    data: d,
    answer: { latex: `X = ${texMatrix(Xi)}`, plainText: plainMatrix(Xi), value: { X: Xi } },
    solutionSteps: meSteps(d, X),
    canonical: JSON.stringify([d.form, d.k, d.mats]),
    handwritingCells: n * n * (Object.keys(d.mats).length + 3),
  };
}
/** C13/C14 exercises name their subcategory with the matrix size: `<form>_2x2`, `<form>_3x3` (R-006). */
const sized = (forms: string[]) => forms.flatMap((f) => [`${f}_2x2`, `${f}_3x3`]);
export const matrixEquationEngine: CategoryEngine = {
  id: 'C13',
  version: '2.0.0',
  subcategories: sized([
    'basic',
    'scalar',
    'both_sides',
    'transpose',
    'parentheses',
    'nested',
    'fractional',
    'multiple_known',
    'AX',
    'XA',
    'AXB',
    'combined',
  ]),
  generate: (rng, o) => meGen(rng, o.difficulty, o),
  verify: (ex) => {
    const d = ex.data as MEData;
    const X = (ex.answer.value as { X: number[][] }).X;
    return runChecks('matrix-equation-operator@1', [
      ['dimensions', () => X.length === d.n && X.every((r) => r.length === d.n)],
      ['integer_solution', () => X.every((r) => r.every(Number.isSafeInteger))],
      ['substitution', () => M.equal(meResidual(d, m(X)), M.zeros(d.n, d.n))],
      ['operator_full_rank_unique', () => M.rank(meOperator(d)) === d.n * d.n],
      [
        'linear_in_X',
        () => {
          // F(X) - F(0) must be additive: F(2X) - F(0) = 2 (F(X) - F(0))
          const F0 = meResidual(d, M.zeros(d.n, d.n));
          const a = M.sub(meResidual(d, M.scale(2, m(X))), F0);
          const b = M.scale(2, M.sub(meResidual(d, m(X)), F0));
          return M.equal(a, b);
        },
      ],
    ]);
  },
};

// =============================================================== C14 Matrix equality
/** Entry = linear expression: coefficients over vars + constant (rational strings). */
type Expr = { c: string[]; k: string };
interface MQData {
  n: 2 | 3;
  vars: string[];
  lhs: { s: string; M: Expr[][] }[]; // Σ s·M
  rhs: { s: string; M: Expr[][] }[];
}
const exprTex = (e: Expr, vars: string[]) =>
  texLinear(
    e.c.map((t) => Rat.parse(t)),
    vars,
    Rat.parse(e.k),
  ).replace(/^\+ /, '');
const exprPlain = (e: Expr, vars: string[]) => exprTex(e, vars).replace(/\\frac\{(\d+)\}\{(\d+)\}/g, '$1/$2');
const sidePlain = (side: { s: string; M: Expr[][] }[], vars: string[]) =>
  side
    .map(
      (t) =>
        `${t.s === '1' ? '' : t.s + '*'}[${t.M.map((r) => r.map((e) => exprPlain(e, vars)).join(', ')).join('; ')}]`,
    )
    .join(' + ');
function exprMatTex(Mx: Expr[][], vars: string[]): string {
  return `\\begin{bmatrix} ${Mx.map((r) => r.map((e) => exprTex(e, vars)).join(' & ')).join(' \\\\ ')} \\end{bmatrix}`;
}
function sideTex(side: MQData['lhs'], vars: string[]): string {
  return side
    .map((t, i) => {
      const s = Rat.parse(t.s);
      const pre =
        i === 0
          ? s.eq(1)
            ? ''
            : s.eq(-1)
              ? '-'
              : s.tex()
          : `${s.sign() < 0 ? '-' : '+'} ${s.abs().eq(1) ? '' : s.abs().tex()}`;
      return `${pre}${exprMatTex(t.M, vars)}`;
    })
    .join(' ');
}
/** Entry (i,j) equation as coefficient row and rhs: Σ coef·var = rhs. */
function entryEquations(d: MQData): { row: Rat[]; rhs: Rat; i: number; j: number }[] {
  const out: { row: Rat[]; rhs: Rat; i: number; j: number }[] = [];
  for (let i = 0; i < d.n; i++)
    for (let j = 0; j < d.n; j++) {
      const row = d.vars.map(() => Rat.ZERO);
      let konst = Rat.ZERO;
      const acc = (side: MQData['lhs'], sg: number) => {
        for (const t of side) {
          const s = Rat.parse(t.s).mul(sg);
          const e = t.M[i][j];
          e.c.forEach((c, v) => (row[v] = row[v].add(s.mul(Rat.parse(c)))));
          konst = konst.add(s.mul(Rat.parse(e.k)));
        }
      };
      acc(d.lhs, 1);
      acc(d.rhs, -1);
      out.push({ row, rhs: konst.neg(), i, j });
    }
  return out;
}
function mqGen(rng: Rng, L: Difficulty, o: GenOptions): Draft | null {
  const n: 2 | 3 = o.dimension ?? (rng.bool(0.7) ? 3 : 2);
  const nv = L === 1 ? rng.int(2, 3) : L === 2 ? 3 : L === 3 ? 3 : 4;
  const vars = ['x', 'y', 'z', 'w'].slice(0, Math.min(nv, n * n - 1));
  const vals = vars.map(() => rng.int(-(o.answerRange ?? 9), o.answerRange ?? 9));
  const cells = rng.shuffle(Array.from({ length: n * n }, (_, i) => i));
  const constE = (k: number): Expr => ({ c: vars.map(() => '0'), k: String(k) });
  const lin = (coefs: number[], k: number): Expr => ({ c: coefs.map(String), k: String(k) });
  const left: Expr[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => constE(rng.int(-9, 9))));
  const right2: Expr[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => constE(0)));
  let sub: string;
  let scal: string[] = ['1'];
  let extra: Expr[][] | null = null;
  const place = (ci: number, e: Expr) => (left[Math.floor(cells[ci] / n)][cells[ci] % n] = e);
  const unit = (v: number, a = 1) => vars.map((_, t) => (t === v ? a : 0));
  switch (L) {
    case 1:
      sub = 'direct_entries';
      vars.forEach((_, v) => place(v, lin(unit(v), 0)));
      break;
    case 2:
      sub = 'linear_entries';
      vars.forEach((_, v) => place(v, lin(unit(v, rng.nonzero(-4, 4)), rng.int(-9, 9))));
      break;
    case 3:
      sub = 'scalar_and_addition';
      vars.forEach((_, v) => place(v, lin(unit(v, rng.pick([1, 2, -1])), rng.int(-5, 5))));
      scal = [String(rng.pick([2, 3, -2, -1]))];
      extra = Array.from({ length: n }, () => Array.from({ length: n }, () => constE(rng.int(-6, 6))));
      break;
    case 4: {
      sub = 'coupled_unknowns';
      // pairs of unknowns appear together (e.g. x + y, x − y) — requires solving a small system
      for (let e = 0; e < vars.length; e++) {
        const coefs = vars.map(() => 0);
        coefs[e] = rng.nonzero(-3, 3);
        coefs[(e + 1) % vars.length] = rng.nonzero(-3, 3);
        place(e, lin(coefs, rng.int(-6, 6)));
      }
      break;
    }
    default: {
      sub = 'fractions_both_sides_coupled';
      for (let e = 0; e < vars.length; e++) {
        const coefs = vars.map(() => 0);
        coefs[e] = rng.nonzero(-3, 3);
        coefs[(e + 1) % vars.length] = rng.nonzero(-2, 2);
        place(e, lin(coefs, rng.int(-6, 6)));
      }
      scal = [rng.pick(['1/2', '3/2', '2', '-1/2'])];
      // unknown on the right-hand side as well
      const ci = cells[vars.length];
      right2[Math.floor(ci / n)][ci % n] = lin(unit(rng.int(0, vars.length - 1), rng.pick([1, -1, 2])), 0);
      break;
    }
  }
  const d: MQData = { n, vars, lhs: [{ s: scal[0], M: left }], rhs: [] };
  if (extra) d.lhs.push({ s: '1', M: extra });
  // RHS constant matrix chosen so the intended values satisfy every entry (constructive), plus optional unknown terms.
  const evalExpr = (e: Expr) => e.c.reduce((s, c, v) => s.add(Rat.parse(c).mul(vals[v])), Rat.parse(e.k));
  const rhsConst: Expr[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      let s = Rat.ZERO;
      for (const t of d.lhs) s = s.add(Rat.parse(t.s).mul(evalExpr(t.M[i][j])));
      const r2 = evalExpr(right2[i][j]).sub(Rat.parse(right2[i][j].k));
      const kk = s.sub(r2);
      return { c: right2[i][j].c, k: kk.toString() };
    }),
  );
  if (rhsConst.flat().some((e) => !Rat.parse(e.k).isInt())) return null;
  d.rhs = [{ s: '1', M: rhsConst }];
  const eqs = entryEquations(d).filter((e) => e.row.some((c) => !c.isZero()) || !e.rhs.isZero());
  // consistency: equations with zero row must have zero rhs
  if (eqs.some((e) => e.row.every((c) => c.isZero()) && !e.rhs.isZero())) return null;
  const nontrivial = eqs.filter((e) => e.row.some((c) => !c.isZero()));
  const Arows = nontrivial.map((e) => e.row);
  if (M.rank(Arows) !== vars.length) return null;
  // solve by choosing independent equations
  const chosen: typeof nontrivial = [];
  for (const e of nontrivial) {
    const test = [...chosen, e].map((t) => t.row);
    if (M.rank(test) > chosen.length) chosen.push(e);
    if (chosen.length === vars.length) break;
  }
  const sol = M.solve(
    chosen.map((e) => e.row),
    chosen.map((e) => e.rhs),
  )!;
  if (!sol.every((s, i) => s.eq(vals[i]))) return null;
  const steps: Step[] = [{ k: 'mq.entrywise' }];
  for (const e of nontrivial)
    steps.push({ k: 'mq.entry', p: { i: e.i + 1, j: e.j + 1 }, tex: `${texLinear(e.row, vars)} = ${e.rhs.tex()}` });
  if (L >= 4) {
    // integerize chosen equations and show elimination
    const intRows = chosen.map((e) => {
      const den = [...e.row, e.rhs].reduce((a, r) => lcmBig(a, r.d), 1n);
      return { row: e.row.map((r) => r.mul(Rat.of(den)).toInt()), rhs: e.rhs.mul(Rat.of(den)).toInt() };
    });
    const sd: SysData = { A: intRows.map((r) => r.row), b: intRows.map((r) => r.rhs), vars };
    steps.push(...gaussianSteps(sd, true).steps);
  } else {
    vars.forEach((v, i) => steps.push({ k: 'mq.solveEach', p: { v }, tex: `${v} = ${vals[i]}` }));
  }
  steps.push({ k: 'mq.checkAll', tex: `${nontrivial.length}\\ \\text{entries} \\checkmark` });
  const ansTex = vars.map((v, i) => `${v} = ${vals[i]}`).join(',\\; ');
  return {
    subcategory: `${sub}_${n}x${n}`,
    difficulty: L,
    question: {
      latex: `${sideTex(d.lhs, vars)} = ${sideTex(d.rhs, vars)}`,
      plainText: `${sidePlain(d.lhs, vars)} = ${sidePlain(d.rhs, vars)}`,
      instructionKey: 'q.mq.solve',
    },
    data: d,
    answer: {
      latex: ansTex,
      plainText: vars.map((v, i) => `${v} = ${vals[i]}`).join(', '),
      value: Object.fromEntries(vars.map((v, i) => [v, vals[i]])),
    },
    solutionSteps: steps,
    canonical: JSON.stringify(d),
    handwritingCells: n * n * 3,
  };
}
export const matrixEqualityEngine: CategoryEngine = {
  id: 'C14',
  version: '2.0.0',
  subcategories: sized([
    'direct_entries',
    'linear_entries',
    'scalar_and_addition',
    'coupled_unknowns',
    'fractions_both_sides_coupled',
  ]),
  generate: (rng, o) => mqGen(rng, o.difficulty, o),
  verify: (ex) => {
    const d = ex.data as MQData;
    const v = ex.answer.value as Record<string, number>;
    const x = d.vars.map((k) => v[k]);
    const eqs = entryEquations(d);
    return runChecks('matrix-equality@1', [
      ['integer_unknowns', () => x.every(Number.isSafeInteger)],
      [
        'every_entry_satisfied',
        () => eqs.every((e) => e.row.reduce((s, c, i) => s.add(c.mul(x[i])), Rat.ZERO).eq(e.rhs)),
      ],
      ['full_rank_unique', () => M.rank(eqs.map((e) => e.row)) === d.vars.length],
      ['consistent', () => M.rank(eqs.map((e) => [...e.row, e.rhs])) === d.vars.length],
    ]);
  },
};
