// Algevia 3.1 Release J (D-72): exact numbers in Q(i, √d) — a + b√d + i(c + e√d), with rational a, b, c, e and one
// squarefree d ≥ 1 per number. Rationals, real quadratic surds, Gaussian rationals and the roots of every quadratic
// equation with rational coefficients are elements of such a field, so their answers are compared exactly — never
// by rounding. Arithmetic is closed: +, −, ×, ÷ (by the conjugate norm) and integer powers.
import { Rat } from './rational.ts';

/** The squarefree part of n ≥ 1 and the square root of the rest: n = r²·s. */
export function squarefree(n: bigint): { s: bigint; r: bigint } {
  if (n < 1n) throw new RangeError('squarefree: n ≥ 1');
  let s = 1n;
  let r = 1n;
  let m = n;
  for (let p = 2n; p * p <= m; p++) {
    while (m % (p * p) === 0n) {
      m /= p * p;
      r *= p;
    }
    if (m % p === 0n) {
      m /= p;
      s *= p;
    }
  }
  return { s: s * m, r };
}

/** Largest integer whose square is ≤ n (n ≥ 0). */
export function isqrt(n: bigint): bigint {
  if (n < 0n) throw new RangeError('isqrt: n ≥ 0');
  if (n < 2n) return n;
  let x = BigInt(Math.floor(Math.sqrt(Number(n))));
  while (x * x > n) x--;
  while ((x + 1n) * (x + 1n) <= n) x++;
  return x;
}

/** √q for a rational q ≥ 0 as r·√s (r rational, s squarefree integer ≥ 1). */
export function sqrtRat(q: Rat): { r: Rat; s: bigint } {
  if (q.sign() < 0) throw new RangeError('sqrtRat: q ≥ 0');
  if (q.isZero()) return { r: Rat.ZERO, s: 1n };
  // √(n/d) = √(n·d)/d
  const { s, r } = squarefree(q.n * q.d);
  return { r: Rat.of(r, q.d), s };
}

export class QN {
  /** squarefree, ≥ 1 (1 when there is no surd part) */
  readonly d: bigint;
  readonly a: Rat;
  readonly b: Rat;
  readonly c: Rat;
  readonly e: Rat;

  private constructor(d: bigint, a: Rat, b: Rat, c: Rat, e: Rat) {
    if (d === 1n) {
      // √1 = 1: fold the surd parts into the rational parts
      this.d = 1n;
      this.a = a.add(b);
      this.b = Rat.ZERO;
      this.c = c.add(e);
      this.e = Rat.ZERO;
    } else if (b.isZero() && e.isZero()) {
      this.d = 1n; // no surd part: d is irrelevant, normalise it
      this.a = a;
      this.b = Rat.ZERO;
      this.c = c;
      this.e = Rat.ZERO;
    } else {
      this.d = d;
      this.a = a;
      this.b = b;
      this.c = c;
      this.e = e;
    }
  }

  static of(a: Rat | number, b: Rat | number = 0, d: bigint | number = 1n, c: Rat | number = 0, e: Rat | number = 0) {
    const dd = BigInt(d);
    if (dd < 1n || squarefree(dd).r !== 1n) throw new RangeError(`QN: d must be squarefree ≥ 1, got ${d}`);
    const R = (x: Rat | number) => (x instanceof Rat ? x : Rat.of(x));
    return new QN(dd, R(a), R(b), R(c), R(e));
  }
  static rat(q: Rat | number) {
    return QN.of(q);
  }
  static readonly I = QN.of(0, 0, 1, 1);
  /** √q for a rational q (negative q gives i√|q|). */
  static sqrt(q: Rat): QN {
    const neg = q.sign() < 0;
    const { r, s } = sqrtRat(q.abs());
    return neg ? QN.of(0, 0, s, s === 1n ? r : 0, s === 1n ? 0 : r) : QN.of(s === 1n ? r : 0, s === 1n ? 0 : r, s);
  }

  isRational(): boolean {
    return this.b.isZero() && this.c.isZero() && this.e.isZero();
  }
  isReal(): boolean {
    return this.c.isZero() && this.e.isZero();
  }
  isZero(): boolean {
    return this.a.isZero() && this.b.isZero() && this.c.isZero() && this.e.isZero();
  }

  /** The common field of two numbers, or null when their surds differ (√2 and √3 need a larger field). */
  private static join(x: QN, y: QN): bigint | null {
    if (x.d === 1n) return y.d;
    if (y.d === 1n || y.d === x.d) return x.d;
    return null;
  }

  add(o: QN): QN | null {
    const d = QN.join(this, o);
    return d === null ? null : new QN(d, this.a.add(o.a), this.b.add(o.b), this.c.add(o.c), this.e.add(o.e));
  }
  neg(): QN {
    return new QN(this.d, this.a.neg(), this.b.neg(), this.c.neg(), this.e.neg());
  }
  sub(o: QN): QN | null {
    return this.add(o.neg());
  }
  mul(o: QN): QN | null {
    const d = QN.join(this, o);
    if (d === null) return null;
    const D = Rat.of(d);
    // (p + iq)(p' + iq') with p = a + b√d, q = c + e√d; (x + y√d)(x' + y'√d) = xx' + yy'd + (xy' + x'y)√d
    const m = (x: Rat, y: Rat, x2: Rat, y2: Rat): [Rat, Rat] => [
      x.mul(x2).add(y.mul(y2).mul(D)),
      x.mul(y2).add(x2.mul(y)),
    ];
    const [pp0, pp1] = m(this.a, this.b, o.a, o.b);
    const [qq0, qq1] = m(this.c, this.e, o.c, o.e);
    const [pq0, pq1] = m(this.a, this.b, o.c, o.e);
    const [qp0, qp1] = m(this.c, this.e, o.a, o.b);
    return new QN(d, pp0.sub(qq0), pp1.sub(qq1), pq0.add(qp0), pq1.add(qp1));
  }
  /** 1/x; null for 0. */
  inv(): QN | null {
    if (this.isZero()) return null;
    const D = Rat.of(this.d);
    // 1/(p + iq) = (p − iq)/(p² + q²); p² + q² = x + y√d; 1/(x + y√d) = (x − y√d)/(x² − y²d)
    const sq = (x: Rat, y: Rat): [Rat, Rat] => [x.mul(x).add(y.mul(y).mul(D)), x.mul(y).mul(2)];
    const [p0, p1] = sq(this.a, this.b);
    const [q0, q1] = sq(this.c, this.e);
    const x = p0.add(q0);
    const y = p1.add(q1);
    const norm = x.mul(x).sub(y.mul(y).mul(D)); // ≠ 0: √d is irrational, or d = 1 and y = 0
    const u = x.div(norm);
    const v = y.neg().div(norm);
    // (p − iq)(u + v√d)
    const conj = new QN(this.d, this.a, this.b, this.c.neg(), this.e.neg());
    return conj.mul(new QN(this.d, u, v, Rat.ZERO, Rat.ZERO));
  }
  div(o: QN): QN | null {
    const inv = o.inv();
    return inv === null ? null : this.mul(inv);
  }
  /** x^k for an integer k (|k| ≤ 64); null for 0^negative. */
  pow(k: number): QN | null {
    if (!Number.isSafeInteger(k) || Math.abs(k) > 64) return null;
    if (k < 0) {
      const inv = this.inv();
      return inv === null ? null : inv.pow(-k);
    }
    let result: QN = QN.rat(1);
    let base: QN = this.mul(QN.rat(1))!; // a copy (same value)
    let n = k;
    while (n > 0) {
      if (n & 1) result = result.mul(base)!;
      base = base.mul(base)!;
      n >>= 1;
    }
    return result;
  }
  eq(o: QN): boolean {
    const diff = this.sub(o);
    return diff !== null && diff.isZero();
  }
  /** [real, imaginary] in floating point (display and the numeric fallback only). */
  toComplex(): [number, number] {
    const s = Math.sqrt(Number(this.d));
    return [this.a.toNumber() + this.b.toNumber() * s, this.c.toNumber() + this.e.toNumber() * s];
  }
  /** The stored form: rationals as "p/q" strings, [a, b, c, e]. */
  toJSON(): { d: number; c: [string, string, string, string] } {
    return {
      d: Number(this.d),
      c: [this.a, this.b, this.c, this.e].map((x) => x.toString()) as [string, string, string, string],
    };
  }
  static fromJSON(j: { d: number; c: string[] }): QN {
    const [a, b, c, e] = j.c.map((s) => Rat.parse(s));
    return QN.of(a, b, j.d, c, e);
  }

  /** Plain text that the answer parser reads back to the same number, e.g. "(1 + 3√5)/2", "-3/4 + 2i", "i√7/2". */
  toText(): string {
    const re = surdText(this.a, this.b, this.d);
    const im = surdText(this.c, this.e, this.d);
    if (im === '0') return re;
    // 3i, -3/4i are unambiguous; one surd term reads "√7 i", "-3√7/2 i"; a sum is bracketed: "(1 + √7)/2 i" → "((1 + √7)/2)i"
    const imPart =
      im === '1'
        ? 'i'
        : im === '-1'
          ? '-i'
          : /^[-\d/]+$/.test(im)
            ? `${im}i`
            : / [+-] /.test(im)
              ? `(${im})i`
              : `${im} i`;
    if (re === '0') return imPart;
    return imPart.startsWith('-') ? `${re} - ${imPart.slice(1)}` : `${re} + ${imPart}`;
  }
  /** LaTeX, e.g. \frac{1+3\sqrt{5}}{2}. */
  tex(): string {
    const re = surdTex(this.a, this.b, this.d);
    const im = surdTex(this.c, this.e, this.d);
    if (im === '0') return re;
    const simple = !/ [+-] /.test(im); // one term (surdTex writes binary signs with spaces)
    const imPart =
      im === '1'
        ? 'i'
        : im === '-1'
          ? '-i'
          : /^-?\d+$/.test(im)
            ? `${im}i`
            : simple
              ? `${im}\\,i`
              : `\\left(${im}\\right)i`;
    if (re === '0') return imPart;
    return imPart.startsWith('-') ? `${re} - ${imPart.slice(1)}` : `${re} + ${imPart}`;
  }
}

/** x + y√d as text over a common denominator. */
function surdText(x: Rat, y: Rat, d: bigint): string {
  if (y.isZero()) return x.toString();
  const L = lcm(x.d, y.d);
  const X = x.n * (L / x.d);
  const Y = y.n * (L / y.d);
  const ay = Y < 0n ? -Y : Y;
  const rad = `${ay === 1n ? '' : ay}√${d}`;
  const num = X === 0n ? (Y < 0n ? `-${rad}` : rad) : `${X} ${Y < 0n ? '-' : '+'} ${rad}`;
  if (L === 1n) return num;
  return X === 0n ? `${num}/${L}` : `(${num})/${L}`;
}
function surdTex(x: Rat, y: Rat, d: bigint): string {
  if (y.isZero()) return x.tex();
  const L = lcm(x.d, y.d);
  const X = x.n * (L / x.d);
  const Y = y.n * (L / y.d);
  const ay = Y < 0n ? -Y : Y;
  const rad = `${ay === 1n ? '' : ay}\\sqrt{${d}}`;
  if (L === 1n) return X === 0n ? (Y < 0n ? `-${rad}` : rad) : `${X} ${Y < 0n ? '-' : '+'} ${rad}`;
  if (X === 0n) return `${Y < 0n ? '-' : ''}\\frac{${rad}}{${L}}`;
  return `\\frac{${X} ${Y < 0n ? '-' : '+'} ${rad}}{${L}}`;
}
function gcd(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a;
}
function lcm(a: bigint, b: bigint): bigint {
  return (a / gcd(a, b)) * b;
}
