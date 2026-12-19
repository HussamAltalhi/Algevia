// Algevia 3.5 Release Q: 3D vectors and the cross product. Every exact quantity is computed with integers: sums, dot
// and cross products, the scalar triple product, and lengths, areas and cos θ as simplified surds (n/d)·√r with r
// square-free. Only the angle θ in degrees and the drawing (an orthographic projection) use floating point.
import { gcd } from './models.ts';

export type V3 = readonly [number, number, number];

export const add3 = (u: V3, v: V3): V3 => [u[0] + v[0], u[1] + v[1], u[2] + v[2]];
export const sub3 = (u: V3, v: V3): V3 => [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
export const dot3 = (u: V3, v: V3): number => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
/** u × v by the cofactor expansion of |i j k; u1 u2 u3; v1 v2 v3| along the first row. */
export const cross3 = (u: V3, v: V3): V3 => [
  u[1] * v[2] - u[2] * v[1],
  u[2] * v[0] - u[0] * v[2], // −(u1v3 − u3v1), written without producing −0
  u[0] * v[1] - u[1] * v[0],
];
/** |u|², an integer for integer components */
export const norm2 = (u: V3): number => dot3(u, u);
export const isZero3 = (u: V3): boolean => u[0] === 0 && u[1] === 0 && u[2] === 0;

/** 3×3 determinant (rows a, b, c) by cofactor expansion along the first row. */
export const det3 = (a: V3, b: V3, c: V3): number =>
  a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
/** scalar triple product u · (v × w) */
export const triple = (u: V3, v: V3, w: V3): number => dot3(u, cross3(v, w));

// ------------------------------------------------------------------ surds
/** √n = k·√r with r square-free (n a non-negative integer); √0 = 0·√1. */
export interface Surd {
  k: number;
  r: number;
}
export function sqrtSurd(n: number): Surd {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`sqrtSurd: ${n}`);
  if (n === 0) return { k: 0, r: 1 };
  let k = 1;
  let r = n;
  for (let f = 2; f * f <= r; f++)
    while (r % (f * f) === 0) {
      r /= f * f;
      k *= f;
    }
  return { k, r };
}

/** (n/d)·√r with d > 0, gcd(n, d) = 1 and r ≥ 1 square-free; zero is 0/1·√1. */
export interface SurdFrac {
  n: number;
  d: number;
  r: number;
}
/** (num/den)·√rad, simplified. */
export function surdFrac(num: number, den: number, rad: number): SurdFrac {
  if (den === 0) throw new RangeError('surdFrac: zero denominator');
  const s = sqrtSurd(rad);
  let n = num * s.k;
  let d = den;
  if (n === 0) return { n: 0, d: 1, r: 1 };
  if (d < 0) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  return { n: n / g, d: d / g, r: s.r };
}
export const surdValue = (s: SurdFrac): number => (s.n / s.d) * Math.sqrt(s.r);

/** TeX of (n/d)·√r: 0, 3, \frac{3}{4}, \sqrt{5}, 2\sqrt{5}, \frac{\sqrt{2}}{5}, -\frac{3\sqrt{2}}{4}. */
export function surdTex(s: SurdFrac): string {
  if (s.n === 0) return '0';
  const sign = s.n < 0 ? '-' : '';
  const a = Math.abs(s.n);
  const top = s.r === 1 ? String(a) : `${a === 1 ? '' : a}\\sqrt{${s.r}}`;
  return sign + (s.d === 1 ? top : `\\frac{${top}}{${s.d}}`);
}
/** √n simplified, as TeX */
export const sqrtTex = (n: number): string => surdTex(surdFrac(1, 1, n));

// ------------------------------------------------------------------ everything the tool shows
export interface Vec3Facts {
  sum: V3;
  diff: V3;
  dot: number;
  cross: V3;
  /** |u|², |v|², |u × v|² */
  nu2: number;
  nv2: number;
  nc2: number;
  /** |u × v| = parallelogram area; triangle area = ½|u × v| */
  crossNorm: SurdFrac;
  triangle: SurdFrac;
  /** cos θ = (u·v)/(|u||v|), exact; null when u or v is the zero vector */
  cos: SurdFrac | null;
  /** θ in degrees (approximate), null when undefined */
  angleDeg: number | null;
  /** θ is exactly 0°, 90° or 180° (u ∥ v or u ⟂ v) */
  angleExact: boolean;
  perpendicular: boolean;
  parallel: boolean;
}

export function vec3Facts(u: V3, v: V3): Vec3Facts {
  const d = dot3(u, v);
  const c = cross3(u, v);
  const nu2 = norm2(u);
  const nv2 = norm2(v);
  const nc2 = norm2(c);
  const N = nu2 * nv2;
  // d / √N = d·√N / N
  const cos = N === 0 ? null : surdFrac(d, N, N);
  let angleDeg: number | null = null;
  if (N !== 0) {
    if (d === 0) angleDeg = 90;
    else if (nc2 === 0) angleDeg = d > 0 ? 0 : 180;
    else angleDeg = (Math.acos(Math.max(-1, Math.min(1, d / Math.sqrt(N)))) * 180) / Math.PI;
  }
  return {
    sum: add3(u, v),
    diff: sub3(u, v),
    dot: d,
    cross: c,
    nu2,
    nv2,
    nc2,
    crossNorm: surdFrac(1, 1, nc2),
    triangle: surdFrac(1, 2, nc2),
    cos,
    angleDeg,
    angleExact: N !== 0 && (d === 0 || nc2 === 0),
    perpendicular: d === 0,
    parallel: isZero3(c),
  };
}

// ------------------------------------------------------------------ TeX builders
/** an integer as a factor in a product: negatives in parentheses */
const fac = (x: number) => (x < 0 ? `(${x})` : String(x));
export const vecTex = (u: V3): string => `\\left(${u[0]},\\ ${u[1]},\\ ${u[2]}\\right)`;

/** u × v as a determinant, its cofactor expansion and the result. */
export function crossTex(u: V3, v: V3): { det: string; expansion: string; result: string } {
  const c = cross3(u, v);
  const minor = (a: number, b: number, p: number, q: number) => `${fac(a)}\\cdot ${fac(b)} - ${fac(p)}\\cdot ${fac(q)}`;
  return {
    det: `\\begin{vmatrix} \\mathbf{i} & \\mathbf{j} & \\mathbf{k} \\\\ ${u[0]} & ${u[1]} & ${u[2]} \\\\ ${v[0]} & ${v[1]} & ${v[2]} \\end{vmatrix}`,
    expansion:
      `(${minor(u[1], v[2], u[2], v[1])})\\,\\mathbf{i} - (${minor(u[0], v[2], u[2], v[0])})\\,\\mathbf{j}` +
      ` + (${minor(u[0], v[1], u[1], v[0])})\\,\\mathbf{k}`,
    result: vecTex(c),
  };
}

/** u · (v × w) as the 3×3 determinant with rows u, v, w. */
export const tripleDetTex = (u: V3, v: V3, w: V3): string =>
  `\\begin{vmatrix} ${u.join(' & ')} \\\\ ${v.join(' & ')} \\\\ ${w.join(' & ')} \\end{vmatrix}`;

// ------------------------------------------------------------------ orthographic projection
/**
 * Orthographic view from the direction (cos el·cos az, cos el·sin az, sin el), z up. Screen x runs along
 * (−sin az, cos az, 0), screen y (up) along (−sin el·cos az, −sin el·sin az, cos el); depth is the distance toward the
 * viewer. A linear map: the origin stays fixed and projected lengths never exceed the 3D length.
 */
export function project(p: V3, azDeg: number, elDeg: number): { x: number; y: number; depth: number } {
  const a = (azDeg * Math.PI) / 180;
  const e = (elDeg * Math.PI) / 180;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const ce = Math.cos(e);
  const se = Math.sin(e);
  return {
    x: -sa * p[0] + ca * p[1],
    y: -se * ca * p[0] - se * sa * p[1] + ce * p[2],
    depth: ce * ca * p[0] + ce * sa * p[1] + se * p[2],
  };
}

/** clamp a typed component to an integer in −9…9 (null when it is not a number) */
export function parseComponent(text: string): number | null {
  const s = text.trim();
  if (!/^[-−]?\d{1,3}$/.test(s)) return null;
  const n = Number(s.replace('−', '-'));
  return Math.max(-9, Math.min(9, n));
}
