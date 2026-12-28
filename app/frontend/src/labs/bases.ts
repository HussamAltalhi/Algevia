// Number systems (E03): exact conversion between bases 2 to 36 with repeating digits, two's complement, and the binary
// floating-point formats of IEEE 754. Whole numbers are BigInt and fractions Rat: nothing here is rounded unless the
// format itself rounds.
import { Rat } from '../core/rational.ts';
import { bad, latinDigits, ok, say, type Reader } from './read.ts';

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const digitValue = (c: string) => DIGITS.indexOf(c.toUpperCase());
export const digitChar = (v: number) => DIGITS[v];
export const MAX_IN = 64;

export interface Numeral {
  neg: boolean;
  /** digits before the point, after it, and the group that repeats */
  int: string;
  frac: string;
  rep: string;
  value: Rat;
}
/** A numeral in base b: "101.01", "-7F", and "0.1(6)" for repeating digits. */
export const numeralReader =
  (b: number): Reader<Numeral> =>
  (text) => {
    if (text.length > 200) return bad('labs.err.long', { n: 200 });
    const s = latinDigits(text).replace(/\s+/g, '').toUpperCase();
    if (!s) return bad('labs.err.empty');
    const m = /^([+-]?)([0-9A-Z]+)(?:\.([0-9A-Z]*)(?:\(([0-9A-Z]+)\))?)?$/.exec(s);
    if (!m)
      return say(
        'Write digits, at most one point, and repeating digits in brackets at the end, for example 0.1(6).',
        'اكتب أرقامًا مع فاصلة عشرية (نقطة) واحدة على الأكثر، والأرقام المتكررة بين قوسين في الآخر، مثل \u20660.1(6)\u2069.',
      );
    const [int, frac, rep] = [m[2], m[3] ?? '', m[4] ?? ''];
    const digits = int + frac + rep;
    if (digits.length > MAX_IN)
      return say(
        `At most ${MAX_IN} digits; there are ${digits.length}.`,
        `الحد الأقصى ${MAX_IN} رقمًا، والموجود ${digits.length}.`,
      );
    const wrong = [...digits].find((c) => digitValue(c) >= b);
    if (wrong)
      return say(
        `${wrong} is not a digit of base ${b}. The largest digit there is ${digitChar(b - 1)}.`,
        `${wrong} ليس رقمًا في الأساس ${b}، وأكبر رقم فيه هو ${digitChar(b - 1)}.`,
      );
    const whole = (x: string) => [...x].reduce((v, c) => v * BigInt(b) + BigInt(digitValue(c)), 0n);
    const scale = BigInt(b) ** BigInt(frac.length);
    let value = Rat.of(whole(int + frac), scale);
    if (rep) value = value.add(Rat.of(whole(rep), scale * (BigInt(b) ** BigInt(rep.length) - 1n)));
    return ok({ neg: m[1] === '-', int, frac, rep, value: m[1] === '-' ? value.neg() : value });
  };

export const MAX_OUT = 400;
export interface Expansion {
  neg: boolean;
  int: string;
  /** digits after the point before the repetition begins, and the repeating group */
  pre: string;
  rep: string;
  /** the digits stop here although the number goes on: its repeating group is longer than the limit */
  cut: boolean;
  /** value = quotient · base + digit */
  divisions: { value: bigint; quotient: bigint; digit: number }[];
  /** part · base = digit + rest, all below 1 */
  products: { part: Rat; digit: number; rest: Rat }[];
}
export function expand(x: Rat, base: number, limit = MAX_OUT): Expansion {
  const b = BigInt(base);
  const a = x.abs();
  const divisions: Expansion['divisions'] = [];
  for (let v = a.n / a.d; v > 0n; v /= b) divisions.push({ value: v, quotient: v / b, digit: Number(v % b) });
  const int = divisions.length
    ? divisions
        .map((d) => digitChar(d.digit))
        .reverse()
        .join('')
    : '0';
  const products: Expansion['products'] = [];
  const seen = new Map<bigint, number>();
  let r = a.n % a.d;
  let from = -1;
  while (r > 0n && products.length < limit) {
    if (seen.has(r)) {
      from = seen.get(r)!;
      break;
    }
    seen.set(r, products.length);
    const up = r * b;
    products.push({ part: Rat.of(r, a.d), digit: Number(up / a.d), rest: Rat.of(up % a.d, a.d) });
    r = up % a.d;
  }
  if (r > 0n && from < 0 && seen.has(r)) from = seen.get(r)!;
  const digits = products.map((p) => digitChar(p.digit)).join('');
  return {
    neg: x.sign() < 0,
    int,
    pre: from < 0 ? digits : digits.slice(0, from),
    rep: from < 0 ? '' : digits.slice(from),
    cut: r > 0n && from < 0,
    divisions,
    products,
  };
}
export const expansionText = (e: Expansion) =>
  `${e.neg ? '-' : ''}${e.int}${e.pre || e.rep ? '.' : ''}${e.pre}${e.rep ? `(${e.rep})` : ''}${e.cut ? '…' : ''}`;
/** "(1A.8)_{16}" with a line over repeating digits. */
export const expansionTex = (e: Expansion, base: number) =>
  `${e.neg ? '-' : ''}(\\mathtt{${e.int}${e.pre || e.rep ? '.' : ''}${e.pre}}${e.rep ? `\\overline{\\mathtt{${e.rep}}}` : ''}${e.cut ? '\\ldots' : ''})_{${base}}`;

// ---------------------------------------------------------------- two's complement
export const range = (w: number): [bigint, bigint] => [-(1n << BigInt(w - 1)), (1n << BigInt(w - 1)) - 1n];
export const pattern = (v: bigint, w: number) => BigInt.asUintN(w, v).toString(2).padStart(w, '0');
export const invert = (bits: string) => [...bits].map((b) => (b === '0' ? '1' : '0')).join('');
/** The first bit counts −2^(w−1), all others as usual. */
export const signedValue = (bits: string) => BigInt(`0b${bits}`) - (bits[0] === '1' ? 1n << BigInt(bits.length) : 0n);
export const signedReader =
  (w: number): Reader<bigint> =>
  (text) => {
    const s = latinDigits(text).trim();
    if (!s) return bad('labs.err.empty');
    if (!/^[+-]?\d{1,12}$/.test(s)) return bad('labs.err.int');
    const v = BigInt(s.replace('+', ''));
    const [lo, hi] = range(w);
    return v < lo || v > hi
      ? say(
          `${w} bits hold the numbers from ${lo} to ${hi}.`,
          `تتسع ${w} من البتات للأعداد من \u2066${lo}\u2069 إلى ${hi}.`,
        )
      : ok(v);
  };
export interface Sum {
  a: string;
  b: string;
  /** carry into each place, the first entry being the carry out of the top place */
  carries: string;
  bits: string;
  carryOut: boolean;
  overflow: boolean;
  true: bigint;
  stored: bigint;
}
export function addSigned(x: bigint, y: bigint, w: number): Sum {
  const [a, b] = [pattern(x, w), pattern(y, w)];
  let carry = 0;
  const carries = [0];
  let bits = '';
  for (let i = w - 1; i >= 0; i--) {
    const s = Number(a[i]) + Number(b[i]) + carry;
    bits = (s % 2) + bits;
    carry = s >> 1;
    carries.unshift(carry);
  }
  return {
    a,
    b,
    carries: carries.join(''),
    bits,
    carryOut: carry === 1,
    // two numbers with the same sign give one with the other sign
    overflow: a[0] === b[0] && bits[0] !== a[0],
    true: x + y,
    stored: signedValue(bits),
  };
}

// ---------------------------------------------------------------- IEEE 754
export interface Format {
  e: number;
  m: number;
  bias: number;
}
export const FORMATS = { single: { e: 8, m: 23, bias: 127 }, double: { e: 11, m: 52, bias: 1023 } } as const;
export interface Decimal {
  neg: boolean;
  value: Rat;
}
const MAX_DECIMAL = 40;
/** "-0.1", "1e-45": at most 40 digits and an exponent up to ±400. */
export const readDecimal: Reader<Decimal> = (text) => {
  if (text.length > 200) return bad('labs.err.long', { n: 200 });
  const s = latinDigits(text).trim();
  if (!s) return bad('labs.err.empty');
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d{1,3}))?$/i.exec(s);
  const digits = m ? m[2] + (m[3] ?? '') : '';
  const exp = Number(m?.[4] ?? 0);
  if (!m || !digits || digits.length > MAX_DECIMAL || Math.abs(exp) > 400)
    return say(
      `Enter a decimal such as -0.1 or 6.5e-3: at most ${MAX_DECIMAL} digits, exponent from -400 to 400.`,
      `أدخل عددًا عشريًا مثل \u2066-0.1\u2069 أو \u20666.5e-3\u2069: ${MAX_DECIMAL} رقمًا على الأكثر، وأس من \u2066-400\u2069 إلى 400.`,
    );
  const shift = exp - (m[3] ?? '').length;
  const n = BigInt(digits) * (shift > 0 ? 10n ** BigInt(shift) : 1n);
  const value = Rat.of(m[1] === '-' ? -n : n, shift < 0 ? 10n ** BigInt(-shift) : 1n);
  return ok({ neg: m[1] === '-', value });
};
export interface Float {
  sign: 0 | 1;
  /** exponent field as stored */
  field: number;
  fraction: bigint;
  kind: 'zero' | 'subnormal' | 'normal' | 'infinity';
  /** power of two that belongs to the leading bit; meaningless for zero and infinity */
  exponent: number;
  /** null for infinity */
  stored: Rat | null;
}
const bitLength = (x: bigint) => x.toString(2).length;
const pow2 = (k: number) => (k >= 0 ? Rat.of(1n << BigInt(k)) : Rat.of(1n, 1n << BigInt(-k)));
/** The nearest number of the format; exactly in the middle, the one whose last bit is 0. */
export function toFloat({ neg, value }: Decimal, f: Format): Float {
  const sign = neg ? 1 : 0;
  const zero = (): Float => ({ sign, field: 0, fraction: 0n, kind: 'zero', exponent: 0, stored: Rat.ZERO });
  if (value.isZero()) return zero();
  const a = value.abs();
  let e = bitLength(a.n) - bitLength(a.d);
  if (a.cmp(pow2(e)) < 0) e--;
  e = Math.max(e, 1 - f.bias);
  // a / 2^(e − m), rounded to a whole number
  const scaled = a.mul(pow2(f.m - e));
  let q = scaled.n / scaled.d;
  const twice = 2n * (scaled.n % scaled.d);
  if (twice > scaled.d || (twice === scaled.d && q % 2n === 1n)) q++;
  if (q === 0n) return zero();
  if (q === 1n << BigInt(f.m + 1)) {
    q >>= 1n;
    e++;
  }
  if (e > f.bias)
    return { sign, field: 2 ** f.e - 1, fraction: 0n, kind: 'infinity', exponent: f.bias + 1, stored: null };
  const one = 1n << BigInt(f.m);
  const normal = q >= one;
  const size = Rat.of(q).mul(pow2(e - f.m));
  return {
    sign,
    field: normal ? e + f.bias : 0,
    fraction: normal ? q - one : q,
    kind: normal ? 'normal' : 'subnormal',
    exponent: e,
    stored: neg ? size.neg() : size,
  };
}
export const floatBits = (x: Float, f: Format) =>
  [String(x.sign), x.field.toString(2).padStart(f.e, '0'), x.fraction.toString(2).padStart(f.m, '0')] as const;

/** A fraction whose denominator has only the factors 2 and 5, written out as a decimal. */
export function decimalText(x: Rat): string {
  let [twos, fives, d] = [0, 0, x.d];
  for (; d % 2n === 0n; d /= 2n) twos++;
  for (; d % 5n === 0n; d /= 5n) fives++;
  if (d !== 1n) throw new RangeError('decimalText: not a finite decimal');
  const k = Math.max(twos, fives);
  const digits = ((x.abs().n * 10n ** BigInt(k)) / x.d).toString().padStart(k + 1, '0');
  const cut = digits.length - k;
  return `${x.sign() < 0 ? '-' : ''}${digits.slice(0, cut)}${k ? `.${digits.slice(cut)}` : ''}`;
}
/** "1.4901 · 10^{-9}": the first digits, rounded half up, for numbers of any size. */
export function scientificTex(x: Rat, places = 4): string {
  if (x.isZero()) return '0';
  const a = x.abs();
  const ten = (k: number) => (k >= 0 ? Rat.of(10n ** BigInt(k)) : Rat.of(1n, 10n ** BigInt(-k)));
  let e = a.n.toString().length - a.d.toString().length;
  if (a.cmp(ten(e)) < 0) e--;
  const s = a.mul(ten(places - e));
  let q = (2n * s.n + s.d) / (2n * s.d);
  if (q >= 10n ** BigInt(places + 1)) {
    q /= 10n;
    e++;
  }
  const t = q.toString();
  return `${x.sign() < 0 ? '-' : ''}${t[0]}${places ? `.${t.slice(1)}` : ''}${e ? ` \\cdot 10^{${e}}` : ''}`;
}
