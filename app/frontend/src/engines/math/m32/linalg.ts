// Algevia 3.5 Release O (D-77): C36 linear algebra II — rank, an entry of the inverse, eigenvectors, projections and
// matrix powers with small integer matrices; exact answers (answer form "num" for one number, "tuple" of numbers for
// a vector or the entries of a matrix).
// Purpose: the second course in matrices after determinants and systems. Levels: 1 the rank of a 3×3 or 3×4 matrix
// (fraction-free row reduction), 2 one entry of A⁻¹ for a 3×3 matrix (cofactor over determinant), 3 the eigenvector of
// a 2×2 matrix for a given integer eigenvalue, scaled so that its first nonzero component is 1 (tuple), 4 the vector
// projection of u onto v in R³ (tuple), 5 A^k for a 2×2 matrix, 3 ≤ k ≤ 7, by repeated squaring (tuple of the four
// entries row by row).
// Prerequisites: matrix multiplication, 2×2 and 3×3 determinants, the dot product, linear equations.
// Independent check (TypeScript): the rank as the size of the largest nonzero minor (Leibniz determinants); the
// inverse by Gauss–Jordan elimination with A·A⁻¹ = I; Av = λv by substitution and the characteristic polynomial;
// u − proj orthogonal to v and proj × v = 0; A^k by k − 1 plain multiplications and by the Cayley–Hamilton recurrence.
// scripts/verify/m32/c36.py re-derives every step and checks the answer again with SymPy (rank, inv, eigenvects, **).
import { Rat } from '../../../core/rational.ts';
import { QN } from '../../../core/qfield.ts';
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import { leibnizDet, runChecks, type CategoryEngine, type Draft } from '../common.ts';
import type { Form } from '../../../learning/forms.ts';
import { numForm } from '../algebra.ts';
import { equal, identity, mat, mul, pow, rref, type Mat } from '../../../core/matrix.ts';

export interface LinData {
  kind: 'rank' | 'inverseEntry' | 'eigenvector' | 'projection' | 'power';
  /** the matrix (rank, inverseEntry, eigenvector, power) */
  A?: number[][];
  /** inverseEntry: the entry (A⁻¹)_{ij}, 1-based */
  i?: number;
  j?: number;
  /** eigenvector: the eigenvalue */
  lambda?: number;
  /** projection of u onto v */
  u?: number[];
  v?: number[];
  /** power: the exponent */
  k?: number;
}
const SUB: Record<Difficulty, LinData['kind']> = {
  1: 'rank',
  2: 'inverseEntry',
  3: 'eigenvector',
  4: 'projection',
  5: 'power',
};
const INSTRUCTION: Record<LinData['kind'], string> = {
  rank: 'q.linalg.rank',
  inverseEntry: 'q.linalg.inverseEntry',
  eigenvector: 'q.linalg.eigenvector',
  projection: 'q.linalg.projection',
  power: 'q.linalg.power',
};

const rt = (r: Rat) => r.tex();
const pi = (x: number) => (x < 0 ? `\\left(${x}\\right)` : `${x}`);
const texMat = (m: number[][], env = 'bmatrix') =>
  `\\begin{${env}} ${m.map((r) => r.join(' & ')).join(' \\\\ ')} \\end{${env}}`;
const tup = (xs: Rat[]) => `\\left(${xs.map(rt).join(', ')}\\right)`;
const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));
const mm = (X: number[][], Y: number[][]) =>
  X.map((r) => Y[0].map((_, j) => r.reduce((s, x, k) => s + x * Y[k][j], 0)));
const minor2 = (A: number[][], r: number, c: number) =>
  A.filter((_, i) => i !== r).map((row) => row.filter((_, j) => j !== c));
const det2 = (m: number[][]) => m[0][0] * m[1][1] - m[0][1] * m[1][0];
const cof = (A: number[][], r: number, c: number) => ((r + c) % 2 ? -1 : 1) * det2(minor2(A, r, c));
const dot = (x: number[], y: number[]) => x.reduce((s, a, i) => s + a * y[i], 0);

// ---------------------------------------------------------------- rank by fraction-free elimination
interface Elim {
  c: number;
  ops: string[];
  M: number[][];
}
const coefR = (a: number, i: number) => `${a === 1 ? '' : a}R_{${i}}`;
/** Row echelon form: in each column the pivot is the row (from the current one down) with the smallest nonzero
 *  absolute value; each row below becomes (a·R_i − b·R_r)/g with integers a > 0, b and g the content of the result. */
function echelon(A: number[][]): { steps: Elim[]; rank: number } {
  const M = A.map((r) => [...r]);
  const rows = M.length;
  const steps: Elim[] = [];
  let r = 0;
  for (let c = 0; c < M[0].length && r < rows; c++) {
    let p = -1;
    for (let i = r; i < rows; i++) if (M[i][c] !== 0 && (p < 0 || Math.abs(M[i][c]) < Math.abs(M[p][c]))) p = i;
    if (p < 0) continue;
    const ops: string[] = [];
    if (p !== r) {
      [M[p], M[r]] = [M[r], M[p]];
      ops.push(`R_{${r + 1}} \\leftrightarrow R_{${p + 1}}`);
    }
    for (let i = r + 1; i < rows; i++) {
      if (M[i][c] === 0) continue;
      const g0 = gcd(M[r][c], M[i][c]);
      let a = M[r][c] / g0;
      let b = M[i][c] / g0;
      if (a < 0) [a, b] = [-a, -b];
      const row = M[i].map((x, j) => a * x - b * M[r][j]);
      const g = row.reduce((s, x) => gcd(s, x), 0);
      M[i] = g > 1 ? row.map((x) => x / g) : row;
      const comb = `${coefR(a, i + 1)} ${b > 0 ? '-' : '+'} ${coefR(Math.abs(b), r + 1)}`;
      ops.push(`R_{${i + 1}} \\to ${g > 1 ? `\\frac{1}{${g}}\\left(${comb}\\right)` : comb}`);
    }
    r++;
    if (ops.length) steps.push({ c: c + 1, ops, M: M.map((row) => [...row]) });
  }
  return { steps, rank: r };
}

/** the rank as the size of the largest square submatrix with a nonzero (Leibniz) determinant */
function rankByMinors(A: number[][]): number {
  const choose = (n: number, k: number): number[][] =>
    k === 0 ? [[]] : n < k ? [] : [...choose(n - 1, k), ...choose(n - 1, k - 1).map((s) => [...s, n - 1])];
  for (let k = Math.min(A.length, A[0].length); k > 0; k--)
    for (const rs of choose(A.length, k))
      for (const cs of choose(A[0].length, k))
        if (!leibnizDet(mat(rs.map((i) => cs.map((j) => A[i][j])))).isZero()) return k;
  return 0;
}

// ---------------------------------------------------------------- eigenvector
/** the equation of the first nonzero row of A − λI, and the eigenvector with first nonzero component 1 */
function eigen(A: number[][], lam: number) {
  const S = [
    [A[0][0] - lam, A[0][1]],
    [A[1][0], A[1][1] - lam],
  ];
  const [p, q] = S[0][0] !== 0 || S[0][1] !== 0 ? S[0] : S[1];
  const v = q === 0 ? [Rat.ZERO, Rat.ONE] : p === 0 ? [Rat.ONE, Rat.ZERO] : [Rat.ONE, Rat.of(-p, q)];
  return { S, p, q, v };
}
const linTex = (p: number, q: number) => {
  const t = (c: number, x: string, first: boolean) => {
    const a = Math.abs(c) === 1 ? x : `${Math.abs(c)}${x}`;
    return first ? `${c < 0 ? '-' : ''}${a}` : ` ${c < 0 ? '-' : '+'} ${a}`;
  };
  return p === 0 ? t(q, 'y', true) : `${t(p, 'x', true)}${q === 0 ? '' : t(q, 'y', false)}`;
};

// ---------------------------------------------------------------- powers by repeated squaring
const powTex = (e: number) => (e === 1 ? 'A' : `A^{${e}}`);
function squaring(A: number[][], k: number) {
  const parts: number[] = [];
  for (let b = 1 << 4; b >= 1; b >>= 1) if (k & b) parts.push(b);
  const sq = new Map<number, number[][]>([[1, A]]);
  const out: { k: string; p: Record<string, number>; tex: string }[] = [];
  for (let e = 2; e <= parts[0]; e *= 2) {
    sq.set(e, mm(sq.get(e / 2)!, sq.get(e / 2)!));
    out.push({
      k: 'linalg.square',
      p: { e },
      tex: `A^{${e}} = ${powTex(e / 2)}\\,${powTex(e / 2)} = ${texMat(sq.get(e)!)}`,
    });
  }
  let acc = sq.get(parts[0])!;
  let accE = parts[0];
  for (const p of parts.slice(1)) {
    acc = mm(acc, sq.get(p)!);
    out.push({
      k: 'linalg.combine',
      p: { e: accE + p },
      tex: `A^{${accE + p}} = A^{${accE}}\\,${powTex(p)} = ${texMat(acc)}`,
    });
    accE += p;
  }
  return { parts, steps: out, M: acc };
}

// ---------------------------------------------------------------- values
/** The answer as the steps derive it: one number or a tuple. */
export function linValue(d: LinData): Rat[] {
  if (d.kind === 'rank') return [Rat.of(echelon(d.A!).rank)];
  if (d.kind === 'inverseEntry') {
    const A = d.A!;
    const D = A[0].reduce((s, a, c) => s + a * cof(A, 0, c), 0);
    return [Rat.of(cof(A, d.j! - 1, d.i! - 1), D)];
  }
  if (d.kind === 'eigenvector') return eigen(d.A!, d.lambda!).v;
  if (d.kind === 'projection') {
    const f = Rat.of(dot(d.u!, d.v!), dot(d.v!, d.v!));
    return d.v!.map((x) => f.mul(x));
  }
  return squaring(d.A!, d.k!)
    .M.flat()
    .map((x) => Rat.of(x));
}

export function linIndependent(d: LinData, v: Rat[]): [string, () => boolean][] {
  if (d.kind === 'rank') return [['rankByMinors', () => v.length === 1 && v[0].eq(rankByMinors(d.A!))]];
  if (d.kind === 'inverseEntry') {
    const A = mat(d.A!);
    const aug = mat(d.A!.map((r, i) => [...r, ...[0, 1, 2].map((j) => (i === j ? 1 : 0))]));
    const inv: Mat = rref(aug, 3).m.map((r) => r.slice(3));
    return [
      ['invertible', () => !leibnizDet(A).isZero()],
      ['gaussJordanInverse', () => equal(mul(A, inv), identity(3))],
      ['entry', () => v.length === 1 && inv[d.i! - 1][d.j! - 1].eq(v[0])],
    ];
  }
  if (d.kind === 'eigenvector') {
    const A = d.A!;
    const lam = d.lambda!;
    return [
      ['characteristicRoot', () => lam * lam - (A[0][0] + A[1][1]) * lam + det2(A) === 0],
      ['simpleEigenvalue', () => (A[0][0] - A[1][1]) ** 2 + 4 * A[0][1] * A[1][0] > 0],
      [
        'substitution',
        () => v.length === 2 && [0, 1].every((r) => v[0].mul(A[r][0]).add(v[1].mul(A[r][1])).eq(v[r].mul(lam))),
      ],
      ['normalised', () => (v[0].isZero() ? v[1].eq(1) : v[0].eq(1))],
    ];
  }
  if (d.kind === 'projection') {
    const [u, w] = [d.u!.map((x) => Rat.of(x)), d.v!.map((x) => Rat.of(x))];
    const rest = u.map((x, i) => x.sub(v[i] ?? Rat.ZERO));
    const dotR = (x: Rat[], y: Rat[]) => x.reduce((s, a, i) => s.add(a.mul(y[i])), Rat.ZERO);
    return [
      ['threeComponents', () => v.length === 3],
      ['orthogonalRemainder', () => dotR(rest, w).isZero()],
      [
        'parallelToV',
        () => [0, 1, 2].every((i) => v[(i + 1) % 3].mul(w[(i + 2) % 3]).eq(v[(i + 2) % 3].mul(w[(i + 1) % 3]))),
      ],
      ['nonzero', () => v.some((x) => !x.isZero())],
    ];
  }
  const A = d.A!;
  const k = d.k!;
  const naive = pow(mat(A), k).flat();
  // Cayley–Hamilton: A² = tA − dI, so A^k = α_k A + β_k I with α_{k+1} = tα_k + β_k, β_{k+1} = −dα_k
  const [t, dt] = [A[0][0] + A[1][1], det2(A)];
  let [al, be] = [1, 0];
  for (let e = 1; e < k; e++) [al, be] = [t * al + be, -dt * al];
  const ch = [al * A[0][0] + be, al * A[0][1], al * A[1][0], al * A[1][1] + be];
  return [
    ['fourEntries', () => v.length === 4],
    ['plainMultiplication', () => naive.every((x, i) => x.eq(v[i]))],
    ['cayleyHamilton', () => ch.every((x, i) => v[i].eq(x))],
  ];
}

export function linQuestion(d: LinData): string {
  if (d.kind === 'rank') return `A = ${texMat(d.A!)}`;
  if (d.kind === 'inverseEntry') return `A = ${texMat(d.A!)},\\qquad \\left(A^{-1}\\right)_{${d.i}${d.j}}`;
  if (d.kind === 'eigenvector') return `A = ${texMat(d.A!)},\\qquad \\lambda = ${d.lambda}`;
  if (d.kind === 'projection')
    return `\\mathbf{u} = \\left(${d.u!.join(', ')}\\right),\\quad \\mathbf{v} = \\left(${d.v!.join(', ')}\\right)`;
  return `A = ${texMat(d.A!)},\\qquad k = ${d.k}`;
}

function linSteps(d: LinData, v: Rat[]): Step[] {
  if (d.kind === 'rank') {
    const { steps, rank } = echelon(d.A!);
    return [
      ...steps.map((s): Step => ({
        k: 'linalg.eliminate',
        p: { c: s.c },
        tex: `${s.ops.join(',\\; ')}:\\quad ${texMat(s.M)}`,
      })),
      { k: 'result', tex: `\\operatorname{rank}(A) = ${rank}` },
    ];
  }
  if (d.kind === 'inverseEntry') {
    const A = d.A!;
    const [i, j] = [d.i!, d.j!];
    const C1 = A[0].map((_, c) => cof(A, 0, c));
    const D = A[0].reduce((s, a, c) => s + a * C1[c], 0);
    const m = det2(minor2(A, j - 1, i - 1));
    const C = cof(A, j - 1, i - 1);
    return [
      {
        k: 'linalg.det',
        tex: `\\det A = a_{11}C_{11} + a_{12}C_{12} + a_{13}C_{13} = ${A[0].map((a, c) => `${pi(a)}\\cdot ${pi(C1[c])}`).join(' + ')} = ${D}`,
      },
      {
        k: 'linalg.cofactor',
        p: { r: j, c: i },
        tex: `C_{${j}${i}} = (-1)^{${j}+${i}}${texMat(minor2(A, j - 1, i - 1), 'vmatrix')} = (-1)^{${i + j}}\\cdot ${pi(m)} = ${C}`,
      },
      {
        k: 'result',
        tex: `\\left(A^{-1}\\right)_{${i}${j}} = \\frac{C_{${j}${i}}}{\\det A} = \\frac{${C}}{${D}} = ${rt(v[0])}`,
      },
    ];
  }
  if (d.kind === 'eigenvector') {
    const A = d.A!;
    const { S, p, q } = eigen(A, d.lambda!);
    const Av = [0, 1].map((r) => v[0].mul(A[r][0]).add(v[1].mul(A[r][1])));
    return [
      { k: 'linalg.shift', tex: `A - \\lambda I = ${texMat(S)}` },
      { k: 'linalg.equation', tex: `${linTex(p, q)} = 0` },
      { k: 'linalg.check', tex: `A${tup(v)}^{T} = ${tup(Av)}^{T} = ${d.lambda}${tup(v)}^{T}` },
      { k: 'result', tex: `\\mathbf{v} = ${tup(v)}` },
    ];
  }
  if (d.kind === 'projection') {
    const [u, w] = [d.u!, d.v!];
    const s = dot(u, w);
    const q = dot(w, w);
    return [
      {
        k: 'linalg.dot',
        tex: `\\mathbf{u}\\cdot\\mathbf{v} = ${u.map((a, i) => `${pi(a)}\\cdot ${pi(w[i])}`).join(' + ')} = ${s}`,
      },
      { k: 'linalg.normSq', tex: `\\mathbf{v}\\cdot\\mathbf{v} = ${w.map((a) => `${pi(a)}^{2}`).join(' + ')} = ${q}` },
      {
        k: 'result',
        tex: `\\operatorname{proj}_{\\mathbf{v}}\\mathbf{u} = \\frac{${s}}{${q}}\\,\\mathbf{v} = ${rt(Rat.of(s, q))}\\left(${w.join(', ')}\\right) = ${tup(v)}`,
      },
    ];
  }
  const k = d.k!;
  const { parts, steps } = squaring(d.A!, k);
  const out: Step[] = parts.length > 1 ? [{ k: 'linalg.binary', p: { k }, tex: `${k} = ${parts.join(' + ')}` }] : [];
  out.push(...steps.slice(0, -1), { k: 'result', tex: steps.at(-1)!.tex });
  return out;
}

// ---------------------------------------------------------------- generation
const rndMat = (rng: Rng, r: number, c: number, lo: number, hi: number) =>
  Array.from({ length: r }, () => Array.from({ length: c }, () => rng.int(lo, hi)));
const maxAbs = (m: number[][]) => Math.max(...m.flat().map(Math.abs));

function linDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const kind = SUB[L];
  let d: LinData;
  if (L === 1) {
    // A = B·C with B 3×r and C r×cols has rank at most r (the minors decide the exact rank)
    const cols = rng.pick([3, 4]);
    const r = rng.pick([1, 2, 2, 3, 3]);
    const A = mm(rndMat(rng, 3, r, -2, 2), rndMat(rng, r, cols, -2, 2));
    if (maxAbs(A) > 9 || A.some((row) => row.every((x) => x === 0))) return null;
    const e = echelon(A);
    if (e.rank !== r || e.steps.length === 0 || e.steps.some((s) => maxAbs(s.M) > 99)) return null;
    d = { kind, A };
  } else if (L === 2) {
    const A = rndMat(rng, 3, 3, -3, 4);
    const D = A[0].reduce((s, a, c) => s + a * cof(A, 0, c), 0);
    const i = rng.int(1, 3);
    const j = rng.int(1, 3);
    const C = cof(A, j - 1, i - 1);
    // |(A⁻¹)ᵢⱼ| = |Cⱼᵢ|/|det A| ≤ 12: hand-sized, and the answer range the options table records is the real one
    if (D === 0 || Math.abs(D) > 40 || C === 0 || Math.abs(C) > 12 * Math.abs(D)) return null;
    d = { kind, A, i, j };
  } else if (L === 3) {
    // eigenvalues l1 ≠ l2 and a free: trace a + d = l1 + l2 and det ad − bc = l1·l2 force bc = −(a − l1)(a − l2)
    const l1 = rng.int(-5, 5);
    const l2o = rng.int(-5, 4);
    const l2 = l2o >= l1 ? l2o + 1 : l2o;
    const a = rng.int(Math.max(-6, l1 + l2 - 6), Math.min(6, l1 + l2 + 6));
    const dd = l1 + l2 - a;
    const N = -(a - l1) * (a - l2);
    const bs = Array.from({ length: 13 }, (_, i) => i - 6).filter(
      (b) => b !== 0 && N % b === 0 && Math.abs(N / b) <= 6,
    );
    let b: number;
    let c: number;
    if (N === 0) {
      // triangular: one off-diagonal entry zero, the other not (A is not diagonal)
      const x = rng.nonzero(-6, 6);
      [b, c] = rng.bool() ? [x, 0] : [0, x];
    } else {
      if (bs.length === 0) return null;
      b = rng.pick(bs);
      c = N / b;
    }
    d = {
      kind,
      A: [
        [a, b],
        [c, dd],
      ],
      lambda: rng.bool() ? l1 : l2,
    };
  } else if (L === 4) {
    const u = Array.from({ length: 3 }, () => rng.int(-5, 5));
    const v = Array.from({ length: 3 }, () => rng.int(-5, 5));
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    // u·v ≠ 0 (else the projection is 0) and u not parallel to v (else it is u itself)
    if (dot(u, v) === 0 || cross.every((x) => x === 0)) return null;
    d = { kind, u, v };
  } else {
    const A = rndMat(rng, 2, 2, -3, 3);
    const k = rng.int(3, 7);
    if (A[0][1] === 0 && A[1][0] === 0) return null;
    const M = squaring(A, k).M;
    if (maxAbs(M) > 999 || maxAbs(M) === 0) return null;
    d = { kind, A, k };
  }
  const v = linValue(d);
  const form: Form =
    v.length === 1 && L <= 2 ? numForm(QN.rat(v[0])) : { t: 'tuple', items: v.map((x) => numForm(QN.rat(x))) };
  const latex = linQuestion(d);
  const ansTex =
    L === 5
      ? texMat([v.slice(0, 2).map((x) => x.toInt()), v.slice(2).map((x) => x.toInt())])
      : L <= 2
        ? rt(v[0])
        : tup(v);
  return {
    subcategory: kind,
    difficulty: L,
    question: { latex, plainText: latex, instructionKey: INSTRUCTION[kind] },
    data: d,
    answer: {
      latex: ansTex,
      plainText: L <= 2 ? v[0].toString() : `(${v.map((x) => x.toString()).join(', ')})`,
      value: { form },
    },
    solutionSteps: linSteps(d, v),
    canonical: JSON.stringify(d),
  };
}

export const linalgEngine: CategoryEngine = {
  id: 'C36',
  version: '1.0.0',
  subcategories: Object.values(SUB),
  generate: (rng, opts) => linDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as LinData;
    const form = (ex.answer.value as { form: Form }).form;
    const items = form.t === 'tuple' ? form.items : [form];
    const qs = items.map((f) => (f.t === 'num' ? QN.fromJSON(f) : null));
    const ok = qs.every((q) => q !== null && q.isRational());
    const v = ok ? qs.map((q) => q!.a) : [];
    return runChecks('minors-gauss-jordan-substitution@1', [
      ['rationalForm', () => ok && (form.t === 'tuple') === (d.kind !== 'rank' && d.kind !== 'inverseEntry')],
      ...linIndependent(d, v),
    ]);
  },
};
