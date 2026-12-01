// Deterministic seeded PRNG (sfc32 seeded by cyrb128 string hash).
// Same seed string => identical sequence on every JS engine (32-bit integer ops only).

export function cyrb128(str: string): [number, number, number, number] {
  let h1 = 1779033703,
    h2 = 3144134277,
    h3 = 1013904242,
    h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

export class Rng {
  private a: number;
  private b: number;
  private c: number;
  private d: number;
  readonly seed: string;

  constructor(seed: string) {
    this.seed = seed;
    [this.a, this.b, this.c, this.d] = cyrb128(seed);
    for (let i = 0; i < 12; i++) this.next();
  }

  /** Uniform 32-bit unsigned integer. */
  nextU32(): number {
    let { a, b, c, d } = this;
    a >>>= 0;
    b >>>= 0;
    c >>>= 0;
    d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    this.a = a;
    this.b = b;
    this.c = c;
    this.d = d;
    return t >>> 0;
  }

  next(): number {
    return this.nextU32() / 4294967296;
  }

  /** Integer in [lo, hi] inclusive, unbiased (rejection sampling). */
  int(lo: number, hi: number): number {
    if (hi < lo) throw new RangeError(`Rng.int: empty range [${lo}, ${hi}]`);
    const span = hi - lo + 1;
    const limit = Math.floor(4294967296 / span) * span;
    // more than 2^32 values: every 32-bit draw would be rejected, forever (AUD-031)
    if (limit === 0) throw new RangeError(`Rng.int: [${lo}, ${hi}] has more than 2^32 values`);
    let x: number;
    do x = this.nextU32();
    while (x >= limit);
    return lo + (x % span);
  }

  /** Nonzero integer in [-m, m] (or [lo,hi] without 0). */
  nonzero(lo: number, hi: number): number {
    // only 0 to draw: retrying would never end (AUD-031)
    if (lo === 0 && hi === 0) throw new RangeError('Rng.nonzero: [0, 0] has no nonzero integer');
    for (;;) {
      const v = this.int(lo, hi);
      if (v !== 0) return v;
    }
  }

  pick<T>(arr: readonly T[]): T {
    if (arr.length === 0) throw new RangeError('Rng.pick: empty array');
    return arr[this.int(0, arr.length - 1)];
  }

  bool(p = 0.5): boolean {
    return this.next() < p;
  }

  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /** Derive an independent child stream. */
  fork(label: string): Rng {
    return new Rng(`${this.seed}/${label}`);
  }
}

/** Stable 64-bit FNV-1a hash as 16 hex chars (used for fingerprints and checksums of strings). */
export function fnv1a64(str: string): string {
  let h = 0xcbf29ce484222325n;
  const p = 0x100000001b3n;
  const bytes = new TextEncoder().encode(str);
  for (const b of bytes) {
    h ^= BigInt(b);
    h = (h * p) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, '0');
}
