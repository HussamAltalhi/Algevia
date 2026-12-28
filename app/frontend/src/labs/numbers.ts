// Numbers of the laboratories: exact square roots in bounded time and decimals that are rounded correctly, with the
// knowledge whether anything was rounded at all.
import { isqrt } from '../core/qfield.ts';
import { Rat } from '../core/rational.ts';
import type { Surd } from '../viz/distributions.ts';

// ---------------------------------------------------------------- roots
const ROOT_STEPS = 100_000;
let primes: bigint[] | null = null;
function smallPrimes(): bigint[] {
  if (primes) return primes;
  const composite = new Uint8Array(ROOT_STEPS + 1);
  primes = [];
  for (let p = 2; p <= ROOT_STEPS; p++) {
    if (composite[p]) continue;
    primes.push(BigInt(p));
    for (let k = p * p; k <= ROOT_STEPS; k += p) composite[k] = 1;
  }
  return primes;
}
/** √r = coef·√rad exactly. Square factors are taken out up to 100 000², so that the work is bounded for every r ≥ 0. */
export function rootOf(r: Rat): Surd {
  if (r.sign() < 0) throw new RangeError('rootOf: r ≥ 0');
  if (r.isZero()) return { coef: Rat.ZERO, rad: 1n };
  let m = r.n * r.d;
  let root = 1n;
  let bound = newtonRoot(m);
  if (bound * bound === m) return { coef: Rat.of(bound, r.d), rad: 1n };
  for (const p of smallPrimes()) {
    if (p > bound) break;
    if (m % p === 0n) {
      while (m % (p * p) === 0n) {
        m /= p * p;
        root *= p;
      }
      bound = newtonRoot(m);
      if (bound * bound === m) return { coef: Rat.of(root * bound, r.d), rad: 1n };
    }
  }
  return { coef: Rat.of(root, r.d), rad: m };
}
/** Largest integer with square ≤ n for n of any size (isqrt of core/qfield.ts starts from a double). */
export function newtonRoot(n: bigint): bigint {
  if (n < 1n << 50n) return isqrt(n);
  let x = 1n << BigInt(Math.ceil(n.toString(2).length / 2));
  for (;;) {
    const y = (x + n / x) >> 1n;
    if (y >= x) return x;
    x = y;
  }
}

// ---------------------------------------------------------------- decimals
const SIG = 12;
/** A decimal with at most 12 significant digits, correctly rounded from the exact fraction. */
export function decimalOf(r: Rat): { text: string; rounded: boolean } {
  if (r.isZero()) return { text: '0', rounded: false };
  const [n, d] = [r.n < 0n ? -r.n : r.n, r.d];
  let e = n.toString().length - d.toString().length;
  const pow = (k: number) => 10n ** BigInt(k);
  if (e >= 0 ? n < d * pow(e) : n * pow(-e) < d) e--;
  const s = SIG - 1 - e;
  const [a, b] = s >= 0 ? [n * pow(s), d] : [n, d * pow(-s)];
  let m = (2n * a + b) / (2n * b);
  if (m >= pow(SIG)) {
    m /= 10n;
    e++;
  }
  const rounded = a % b !== 0n;
  return { text: place(r.n < 0n, m.toString(), e, rounded ? SIG : 15), rounded };
}
/** Digits with the point after the first one times 10^e. Written plainly where that is readable, and only below 10^plain:
 *  a zero that fills the place of an unknown digit would look like a known one. */
function place(negative: boolean, all: string, e: number, plain: number): string {
  const ds = all.replace(/0+$/, '') || '0';
  const sign = negative ? '-' : '';
  if (e >= 0 && e < plain)
    return sign + ds.slice(0, e + 1).padEnd(e + 1, '0') + (ds.length > e + 1 ? `.${ds.slice(e + 1)}` : '');
  if (e < 0 && e >= -5) return `${sign}0.${'0'.repeat(-e - 1)}${ds}`;
  return `${sign}${ds[0]}${ds.length > 1 ? `.${ds.slice(1)}` : ''} \\cdot 10^{${e}}`;
}
/** a + b√d for a d that is no square, as a fraction near it: more places are taken while the two parts cancel. */
export function surdValue(a: Rat, b: Rat, d: bigint): Rat {
  if (b.isZero()) return a;
  const sq = b.mul(b).mul(Rat.of(d));
  for (let k = 40; ; k *= 2) {
    const s = 10n ** BigInt(k);
    const root = Rat.of(newtonRoot((sq.n * s * s) / sq.d), s);
    const v = a.add(b.sign() < 0 ? root.neg() : root);
    if (v.abs().cmp(Rat.of(10n ** BigInt(SIG + 8), s)) > 0) return v;
  }
}
export const surdDecimal = (a: Rat, b: Rat, d: bigint) => ({
  ...decimalOf(surdValue(a, b, d)),
  ...(b.isZero() ? {} : { rounded: true }),
});
/** The double next to a fraction of any size; Infinity or 0 beyond the range of doubles. */
export function doubleOf(r: Rat): number {
  const n = r.n < 0n ? -r.n : r.n;
  const s = 64 - n.toString(2).length + r.d.toString(2).length;
  const m = s >= 0 ? (n << BigInt(s)) / r.d : n / (r.d << BigInt(-s));
  const half = Math.trunc(s / 2);
  return r.sign() * Number(m) * 2 ** -half * 2 ** (half - s);
}
/** A double with `sig` significant digits. */
export function doubleText(x: number, sig = 10): string {
  const [m, e] = x.toExponential(sig - 1).split('e');
  return place(x < 0, m.replace(/[-.]/g, ''), Number(e), sig);
}
export function joined(re: string, im: string): string {
  if (im === '0') return re;
  const i = im === '1' ? 'i' : im === '-1' ? '-i' : `${im}\\,i`;
  if (re === '0') return i;
  return i.startsWith('-') ? `${re} - ${i.slice(1)}` : `${re} + ${i}`;
}
