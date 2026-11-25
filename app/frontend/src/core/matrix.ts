// Exact rational matrices. Matrices are row-major arrays of Rat.
import { Rat, toRat } from './rational.ts';

export type Mat = Rat[][];
export type IntMat = number[][];

export const mat = (rows: (number | string | Rat)[][]): Mat => rows.map((r) => r.map((x) => toRat(x)));
export const toInts = (m: Mat): IntMat => m.map((r) => r.map((x) => x.toInt()));
export const isIntMat = (m: Mat): boolean => m.every((r) => r.every((x) => x.isInt()));
export const dims = (m: Mat | IntMat): [number, number] => [m.length, m.length ? m[0].length : 0];
export const clone = (m: Mat): Mat => m.map((r) => r.slice());

export function identity(n: number): Mat {
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? Rat.ONE : Rat.ZERO)));
}
export function zeros(r: number, c: number): Mat {
  return Array.from({ length: r }, () => Array.from({ length: c }, () => Rat.ZERO));
}

export function add(a: Mat, b: Mat): Mat {
  sameDims(a, b, 'add');
  return a.map((r, i) => r.map((x, j) => x.add(b[i][j])));
}
export function sub(a: Mat, b: Mat): Mat {
  sameDims(a, b, 'sub');
  return a.map((r, i) => r.map((x, j) => x.sub(b[i][j])));
}
export function scale(k: Rat | number, a: Mat): Mat {
  const kk = toRat(k);
  return a.map((r) => r.map((x) => x.mul(kk)));
}
export function mul(a: Mat, b: Mat): Mat {
  const [ar, ac] = dims(a);
  const [br, bc] = dims(b);
  if (ac !== br) throw new RangeError(`mul: incompatible ${ar}x${ac} · ${br}x${bc}`);
  const out = zeros(ar, bc);
  for (let i = 0; i < ar; i++)
    for (let j = 0; j < bc; j++) {
      let s = Rat.ZERO;
      for (let k = 0; k < ac; k++) s = s.add(a[i][k].mul(b[k][j]));
      out[i][j] = s;
    }
  return out;
}
export function transpose(a: Mat): Mat {
  const [r, c] = dims(a);
  return Array.from({ length: c }, (_, j) => Array.from({ length: r }, (_, i) => a[i][j]));
}
export function pow(a: Mat, k: number): Mat {
  let out = identity(a.length);
  for (let i = 0; i < k; i++) out = mul(out, a);
  return out;
}
export function equal(a: Mat, b: Mat): boolean {
  const [ar, ac] = dims(a);
  const [br, bc] = dims(b);
  return ar === br && ac === bc && a.every((r, i) => r.every((x, j) => x.eq(b[i][j])));
}

/** Determinant by fraction-free cofactor expansion for n ≤ 3, Gaussian elimination otherwise. */
export function det(a: Mat): Rat {
  const n = a.length;
  if (n === 0) return Rat.ONE;
  if (a.some((r) => r.length !== n)) throw new RangeError('det: non-square');
  if (n === 1) return a[0][0];
  if (n === 2) return a[0][0].mul(a[1][1]).sub(a[0][1].mul(a[1][0]));
  if (n === 3) {
    let s = Rat.ZERO;
    for (let j = 0; j < 3; j++) s = s.add(cofactor(a, 0, j).mul(a[0][j]));
    return s;
  }
  const m = clone(a);
  let d = Rat.ONE;
  for (let c = 0; c < n; c++) {
    let p = c;
    while (p < n && m[p][c].isZero()) p++;
    if (p === n) return Rat.ZERO;
    if (p !== c) {
      [m[p], m[c]] = [m[c], m[p]];
      d = d.neg();
    }
    d = d.mul(m[c][c]);
    for (let r = c + 1; r < n; r++) {
      const f = m[r][c].div(m[c][c]);
      for (let k = c; k < n; k++) m[r][k] = m[r][k].sub(f.mul(m[c][k]));
    }
  }
  return d;
}

export function minorMatrix(a: Mat, i: number, j: number): Mat {
  return a.filter((_, r) => r !== i).map((row) => row.filter((_, c) => c !== j));
}
export function minor(a: Mat, i: number, j: number): Rat {
  return det(minorMatrix(a, i, j));
}
export function cofactor(a: Mat, i: number, j: number): Rat {
  const m = minor(a, i, j);
  return (i + j) % 2 === 0 ? m : m.neg();
}
export function cofactorMatrix(a: Mat): Mat {
  return a.map((r, i) => r.map((_, j) => cofactor(a, i, j)));
}

export function rank(a: Mat): number {
  return rref(a).pivots.length;
}

export interface RrefResult {
  m: Mat;
  pivots: number[];
}
/** Reduced row-echelon form (exact). */
export function rref(a: Mat, cols = a[0]?.length ?? 0): RrefResult {
  const m = clone(a);
  const rows = m.length;
  const pivots: number[] = [];
  let r = 0;
  for (let c = 0; c < cols && r < rows; c++) {
    let p = r;
    while (p < rows && m[p][c].isZero()) p++;
    if (p === rows) continue;
    [m[p], m[r]] = [m[r], m[p]];
    const pv = m[r][c];
    m[r] = m[r].map((x) => x.div(pv));
    for (let i = 0; i < rows; i++) {
      if (i === r || m[i][c].isZero()) continue;
      const f = m[i][c];
      m[i] = m[i].map((x, k) => x.sub(f.mul(m[r][k])));
    }
    pivots.push(c);
    r++;
  }
  return { m, pivots };
}

export function inverse(a: Mat): Mat | null {
  const n = a.length;
  const aug = a.map((r, i) => [...r, ...identity(n)[i]]);
  const { m, pivots } = rref(aug, n);
  if (pivots.length < n) return null;
  return m.map((r) => r.slice(n));
}

/** Solve square system A x = b exactly; null if singular. */
export function solve(a: Mat, b: Rat[]): Rat[] | null {
  const n = a.length;
  const aug = a.map((r, i) => [...r, b[i]]);
  const { m, pivots } = rref(aug, n);
  if (pivots.length < n) return null;
  return m.map((r) => r[n]);
}

export function matVec(a: Mat, x: Rat[]): Rat[] {
  return a.map((r) => r.reduce((s, v, j) => s.add(v.mul(x[j])), Rat.ZERO));
}

/** Kronecker product (used to vectorize linear matrix operators). */
export function kron(a: Mat, b: Mat): Mat {
  const [ar, ac] = dims(a);
  const [br, bc] = dims(b);
  const out = zeros(ar * br, ac * bc);
  for (let i = 0; i < ar; i++)
    for (let j = 0; j < ac; j++)
      for (let k = 0; k < br; k++) for (let l = 0; l < bc; l++) out[i * br + k][j * bc + l] = a[i][j].mul(b[k][l]);
  return out;
}

/** Row-major vectorization. */
export const vec = (a: Mat): Rat[] => a.flat();
export const unvec = (v: Rat[], r: number, c: number): Mat =>
  Array.from({ length: r }, (_, i) => v.slice(i * c, i * c + c));

function sameDims(a: Mat, b: Mat, op: string) {
  const [ar, ac] = dims(a);
  const [br, bc] = dims(b);
  if (ar !== br || ac !== bc) throw new RangeError(`${op}: dimension mismatch ${ar}x${ac} vs ${br}x${bc}`);
}
