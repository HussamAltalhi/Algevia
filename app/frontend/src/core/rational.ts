// Exact rational arithmetic on BigInt. Always normalized: d > 0, gcd(|n|, d) = 1.
// No floating point is ever used for exact results.

export function gcdBig(a: bigint, b: bigint): bigint {
  if (a < 0n) a = -a;
  if (b < 0n) b = -b;
  while (b) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a;
}

export function lcmBig(a: bigint, b: bigint): bigint {
  if (a === 0n || b === 0n) return 0n;
  const g = gcdBig(a, b);
  const r = (a / g) * b;
  return r < 0n ? -r : r;
}

export class Rat {
  readonly n: bigint;
  readonly d: bigint;

  private constructor(n: bigint, d: bigint) {
    this.n = n;
    this.d = d;
  }

  static of(n: bigint | number, d: bigint | number = 1n): Rat {
    let nn = typeof n === 'number' ? BigInt(assertInt(n)) : n;
    let dd = typeof d === 'number' ? BigInt(assertInt(d)) : d;
    if (dd === 0n) throw new RangeError('Rat: zero denominator');
    if (dd < 0n) {
      nn = -nn;
      dd = -dd;
    }
    const g = gcdBig(nn, dd);
    return g > 1n ? new Rat(nn / g, dd / g) : new Rat(nn, dd);
  }

  /** Parse "a", "-a", "a/b". */
  static parse(s: string | number): Rat {
    if (typeof s === 'number') return Rat.of(s);
    const t = s.trim();
    if (!/^-?\d+(\/-?\d+)?$/.test(t)) throw new SyntaxError(`Rat.parse: invalid "${s}"`);
    const [a, b] = t.split('/');
    return Rat.of(BigInt(a), b === undefined ? 1n : BigInt(b));
  }

  static readonly ZERO = new Rat(0n, 1n);
  static readonly ONE = new Rat(1n, 1n);

  add(o: Rat | number): Rat {
    const r = toRat(o);
    return Rat.of(this.n * r.d + r.n * this.d, this.d * r.d);
  }
  sub(o: Rat | number): Rat {
    const r = toRat(o);
    return Rat.of(this.n * r.d - r.n * this.d, this.d * r.d);
  }
  mul(o: Rat | number): Rat {
    const r = toRat(o);
    return Rat.of(this.n * r.n, this.d * r.d);
  }
  div(o: Rat | number): Rat {
    const r = toRat(o);
    if (r.n === 0n) throw new RangeError('Rat: division by zero');
    return Rat.of(this.n * r.d, this.d * r.n);
  }
  neg(): Rat {
    return new Rat(-this.n, this.d);
  }
  abs(): Rat {
    return this.n < 0n ? this.neg() : this;
  }
  sign(): number {
    return this.n === 0n ? 0 : this.n < 0n ? -1 : 1;
  }
  isZero(): boolean {
    return this.n === 0n;
  }
  isInt(): boolean {
    return this.d === 1n;
  }
  eq(o: Rat | number): boolean {
    const r = toRat(o);
    return this.n === r.n && this.d === r.d;
  }
  cmp(o: Rat | number): number {
    const r = toRat(o);
    const x = this.n * r.d - r.n * this.d;
    return x === 0n ? 0 : x < 0n ? -1 : 1;
  }
  /** Exact integer value; throws if not an integer (never rounds). */
  toInt(): number {
    if (this.d !== 1n) throw new RangeError(`Rat.toInt: ${this.toString()} is not an integer`);
    const v = Number(this.n);
    if (!Number.isSafeInteger(v)) throw new RangeError('Rat.toInt: out of safe range');
    return v;
  }
  toNumber(): number {
    return Number(this.n) / Number(this.d);
  }
  toString(): string {
    return this.d === 1n ? this.n.toString() : `${this.n}/${this.d}`;
  }
  toJSON(): string | number {
    return this.d === 1n && Number.isSafeInteger(Number(this.n)) ? Number(this.n) : this.toString();
  }
  /** LaTeX, e.g. -\frac{3}{4}. */
  tex(): string {
    if (this.d === 1n) return this.n.toString();
    const s = this.n < 0n ? '-' : '';
    const a = this.n < 0n ? -this.n : this.n;
    return `${s}\\frac{${a}}{${this.d}}`;
  }
}

export function toRat(x: Rat | number | bigint | string): Rat {
  if (x instanceof Rat) return x;
  if (typeof x === 'string') return Rat.parse(x);
  return Rat.of(x);
}

function assertInt(n: number): number {
  if (!Number.isSafeInteger(n)) throw new RangeError(`Expected safe integer, got ${n}`);
  return n;
}

export const R = (n: number | bigint | string, d?: number | bigint): Rat =>
  typeof n === 'string' ? Rat.parse(n) : Rat.of(n, d ?? 1n);
