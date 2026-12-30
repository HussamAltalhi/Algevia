// Scientific calculator (E01): reads an expression with core/expr.ts, evaluates it exactly in Q(i, √d) as long as possible
// (with special angles, multiples of π, powers of e and logarithms added) and otherwise in floating point with a bound of
// the rounding error, so that only reliable digits are shown. Nothing is ever run as code.
import { evalNumeric, normalizeInput, parse, ParseError, type Fn, type Node } from '../core/expr.ts';
import { QN } from '../core/qfield.ts';
import { Rat } from '../core/rational.ts';
import { trigValue } from '../engines/math/m32/trigonometry.ts';
import type { Bi } from '../learn/types.ts';
import { binom, ratPow } from '../viz/distributions.ts';
import { bad, say, type Read } from './read.ts';
import { doubleOf, doubleText, joined, rootOf, surdDecimal, surdValue } from './numbers.ts';

export type Unit = 'deg' | 'rad';
export const MAX_CALC = 200;
export const MAX_FACTORIAL = 170;
export const MAX_CHOOSE = 1000;
/** Exact values with more digits are given up; the rounded value stays. */
const MAX_DIGITS = 2000;
/** Largest number under a root that stays exact: the field tests it for square factors at every operation. */
const MAX_RADICAND = 10n ** 8n;
const MAX_SPECIAL = 20;
/** Digits of a value from floating point, if so many are reliable. */
const DIGITS = 10;

export type Remark = 'zeroPower' | 'precision';
export const REMARKS: Record<Remark, Bi> = {
  zeroPower: { en: '$0^0$ is taken as $1$, as usual in algebra.', ar: 'نعدّ $0^0$ مساويًا $1$ كما هو معتاد في الجبر.' },
  precision: {
    en: 'Rounding errors grow in this calculation, so only the reliable digits are shown.',
    ar: 'تكبر أخطاء التقريب في هذا الحساب، ولذلك لا تُعرض إلا الأرقام الموثوقة.',
  },
};
export interface Calc {
  /** the expression as it was read */
  tex: string;
  /** null when this calculator has no exact form */
  exact: { tex: string; text: string } | null;
  /** the decimal, as TeX; null when the exact value is a short whole number */
  decimal: { tex: string; rounded: boolean } | null;
  remarks: Remark[];
}

/** The value as text that this calculator reads back. */
export const copyText = ({ exact, decimal }: Calc) =>
  exact?.text ?? decimal!.tex.replace(/ \\cdot 10\^\{(-?\d+)\}/g, '*10^$1').replaceAll('\\,', '');

// ---------------------------------------------------------------- undefined results
class Undefined extends Error {
  readonly why: Bi;
  constructor(en: string, ar: string) {
    super(en);
    this.why = { en, ar };
  }
}
const stop = {
  zero: () => new Undefined('Division by zero has no value.', 'القسمة على صفر ليس لها قيمة.'),
  ln: () =>
    new Undefined(
      'A logarithm needs a number greater than 0: no power of the base gives 0 or a negative number.',
      'يحتاج اللوغاريتم إلى عدد أكبر من 0، فلا توجد قوة للأساس تعطي 0 أو عددًا سالبًا.',
    ),
  base: () =>
    new Undefined(
      'The base of a logarithm must be greater than 0 and different from 1.',
      'يجب أن يكون أساس اللوغاريتم أكبر من 0 ومختلفًا عن 1.',
    ),
  tan: () =>
    new Undefined(
      'The tangent has no value here, because the cosine of this angle is 0.',
      'ليس للظل قيمة هنا لأن جيب تمام هذه الزاوية 0.',
    ),
  big: () =>
    new Undefined(
      'A value in this calculation is too large for this calculator (above about 10 to the power 308).',
      'توجد في هذا الحساب قيمة أكبر مما تحسبه هذه الآلة (الحد نحو 10 للقوة 308).',
    ),
  small: () =>
    new Undefined(
      'A value in this calculation is not 0, but it is closer to 0 than this calculator can show.',
      'توجد في هذا الحساب قيمة ليست 0، لكنها أقرب إلى 0 مما تستطيع هذه الآلة عرضه.',
    ),
  hidden: () =>
    new Undefined(
      'Rounding errors are as large as a value in this calculation, so it cannot be determined here. That value may be 0.',
      'أخطاء التقريب في هذا الحساب كبيرة بقدر إحدى قيمه، فلا يمكن تحديد هذه القيمة هنا، وقد تكون 0.',
    ),
  power: () =>
    new Undefined(
      'A power of a negative or complex number is calculated only for whole exponents.',
      'لا تُحسب قوة عدد سالب أو مركب إلا إذا كان الأس عددًا صحيحًا.',
    ),
  exponent: () =>
    new Undefined('Exponents that are not real are not calculated here.', 'لا تُحسب هنا الأسس التي ليست أعدادًا حقيقية.'),
  complexPower: () =>
    new Undefined(
      'Powers of complex numbers are calculated up to the exponent 64.',
      'تُحسب قوى الأعداد المركبة حتى الأس 64.',
    ),
  complex: () =>
    new Undefined(
      'This function is calculated only for real numbers here.',
      'لا تُحسب هذه الدالة هنا إلا للأعداد الحقيقية.',
    ),
};

// ---------------------------------------------------------------- the value of a part
const bin = (op: '+' | '-' | '*' | '/' | '^', a: Node, b: Node): Node => ({ k: 'bin', op, a, b });
type C = [number, number];
interface Val {
  q: QN | null;
  /** the value is exactly pi·π, or e^pow */
  pi: Rat | null;
  pow: Rat | null;
  /** the value in floating point, and a bound of its error */
  x: C;
  err: number;
}
const ULP = 2 ** -52;
/** Smaller doubles have fewer digits. */
const TINY = 2 ** -1022;
const abs = (z: C) => Math.hypot(z[0], z[1]);
/** a + b√d in floating point */
const near = (a: Rat, b: Rat, d: bigint) => doubleOf(surdValue(a, b, d));
const none = { q: null, pi: null, pow: null };
function exactVal(q: QN): Val {
  const x: C = [near(q.a, q.b, q.d), near(q.c, q.e, q.d)];
  const same = q.isRational() && Number.isInteger(x[0]) && BigInt(x[0]) === q.a.n && q.a.isInt();
  return { ...none, q, x, err: same ? 0 : ULP * abs(x) };
}
const ratVal = (r: Rat | number) => exactVal(QN.rat(r));
function piVal(r: Rat): Val {
  if (r.isZero()) return ratVal(0);
  const x = doubleOf(r) * Math.PI;
  return { ...none, pi: r, x: [x, 0], err: 3 * ULP * Math.abs(x) };
}
function powVal(r: Rat): Val {
  if (r.isZero()) return ratVal(1);
  const k = doubleOf(r);
  const x = Math.exp(k);
  return { ...none, pow: r, x: [x, 0], err: (Math.abs(k) + 1) * ULP * x };
}
/** A rounded value; `err` is what the errors of its parts make of it. */
function approx(x: C, err: number): Val {
  if (!x.every(Number.isFinite)) throw stop.big();
  if (abs(x) > 0 && abs(x) < TINY) throw stop.small();
  return { ...none, x, err: err + 3 * ULP * abs(x) };
}
/** The double of a value that has one. */
function need(v: Val): C {
  if (!v.x.every(Number.isFinite)) throw stop.big();
  if (abs(v.x) < TINY && (v.pi || v.pow || (v.q && !v.q.isZero()))) throw stop.small();
  return v.x;
}
/** The same where the error must be small: a divisor, a base, the argument of a root or a logarithm. */
function sure(v: Val): C {
  const x = need(v);
  if (v.err > 1e-3 * abs(x)) throw stop.hidden();
  return x;
}
const isReal = (v: Val) => (v.q ? v.q.isReal() : Math.abs(v.x[1]) <= v.err);
/** One operation on complex doubles, by the evaluator of core/expr.ts. */
const complexNode = (re: string, im: string): Node =>
  bin('+', { k: 'var', name: re }, bin('*', { k: 'var', name: im }, { k: 'const', name: 'i' }));
const OPERANDS = [complexNode('a', 'b'), complexNode('c', 'd')] as const;
const compute = (op: '+' | '-' | '*' | '/' | '^', x: C, y: C) =>
  evalNumeric(bin(op, ...OPERANDS), { a: x[0], b: x[1], c: y[0], d: y[1] });
/** x / y with both moved near 1 first: the square of a divisor below 1e-154 has lost its digits. */
function quotient(x: C, y: C): C {
  const [k, m] = [x, y].map((z) => (abs(z) ? Math.floor(Math.log2(abs(z))) : 0));
  const times = (z: C, e: number): C => {
    const half = Math.trunc(e / 2);
    return [z[0] * 2 ** half * 2 ** (e - half), z[1] * 2 ** half * 2 ** (e - half)];
  };
  return times(compute('/', times(x, -k), times(y, -m)), k - m);
}

const digits = (r: Rat) => r.n.toString().length + r.d.toString().length;
/** Digits, weighted by how much longer an operation makes the parts of an irrational or complex number. */
const size = (q: QN, inverse = false) =>
  Math.max(...[q.a, q.b, q.c, q.e].map(digits)) * (q.isRational() ? 1 : inverse ? 8 : 4);
const rational = (v: Val): Rat | null => (v.q?.isRational() ? v.q.a : null);
const isZero = (v: Val) => !!v.q?.isZero();

/** The k-th root of a fraction when it is a fraction. */
function wholeRoot(r: Rat, k: number): Rat | null {
  const root = (n: bigint): bigint | null => {
    if (n < 2n) return n;
    let x = 1n << BigInt(Math.ceil(n.toString(2).length / k));
    for (;;) {
      const y = (BigInt(k - 1) * x + n / x ** BigInt(k - 1)) / BigInt(k);
      if (y >= x) return x ** BigInt(k) === n ? x : null;
      x = y;
    }
  };
  const [n, d] = [root(r.n), root(r.d)];
  return n === null || d === null ? null : Rat.of(n, d);
}
function exactRoot(r: Rat): QN | null {
  const s = rootOf(r.abs());
  if (s.rad > MAX_RADICAND) return null;
  const real = r.sign() >= 0;
  if (s.rad === 1n) return real ? QN.rat(s.coef) : QN.of(0, 0, 1, s.coef);
  return real ? QN.of(0, s.coef, s.rad) : QN.of(0, 0, s.rad, 0, s.coef);
}
function exactPower(a: Val, b: Val, remarks: Set<Remark>): Val | null {
  const k = rational(b);
  if (!k) return null;
  if (a.pow) return powVal(a.pow.mul(k));
  if (!a.q) return null;
  if (a.q.isZero()) {
    if (k.sign() < 0) throw stop.zero();
    if (k.isZero()) remarks.add('zeroPower');
    return ratVal(k.isZero() ? 1 : 0);
  }
  const base = rational(a);
  const e = Math.abs(doubleOf(k));
  if (!k.isInt()) {
    // x^(p/r) of a positive fraction: the root first
    if (!base || base.sign() < 0 || k.d > 12n) return null;
    const root = k.d === 2n ? exactRoot(base) : wholeRoot(base, Number(k.d));
    return root && exactPower(root instanceof Rat ? ratVal(root) : exactVal(root), ratVal(Rat.of(k.n)), remarks);
  }
  if (base && (base.eq(1) || base.eq(-1))) return ratVal(base.eq(-1) && k.n % 2n !== 0n ? -1 : 1);
  if (!(e * size(a.q, k.sign() < 0) <= MAX_DIGITS)) return null;
  if (base && e > 64) {
    const p = ratPow(base, e);
    return ratVal(k.sign() < 0 ? Rat.ONE.div(p) : p);
  }
  const q = a.q.pow(Number(k.n));
  return q && exactVal(q);
}
/** ln r in floating point for fractions of any size. */
function lnOf(r: Rat): number {
  const ln = (n: bigint) => {
    const s = Math.max(0, n.toString(2).length - 1000);
    return Math.log(Number(n >> BigInt(s))) + s * Math.LN2;
  };
  return ln(r.n) - ln(r.d);
}
/** log_b x when it is a fraction with a denominator up to 6, proved by b^p = x^r. */
function exactLog(x: Rat, b: Rat): Rat | null {
  if (x.eq(1)) return Rat.ZERO;
  const k = lnOf(x) / lnOf(b);
  for (let r = 1; r <= 6; r++) {
    const p = Math.round(k * r);
    if (!(Math.abs(k * r - p) < 1e-6) || !p || Math.max(Math.abs(p) * digits(b), r * digits(x)) > 4 * MAX_DIGITS)
      continue;
    const power = ratPow(b, Math.abs(p));
    if (ratPow(x, r).eq(p < 0 ? Rat.ONE.div(power) : power)) return Rat.of(p, r);
  }
  return null;
}

/** ln of a positive real value with a bound of the error; fractions and powers of e may be of any size. */
function logOf(v: Val): { x: number; err: number } {
  const r = v.pow ? null : rational(v);
  if (v.pow || (r && (v.x[0] < TINY || !Number.isFinite(v.x[0])))) {
    const x = v.pow ? doubleOf(v.pow) : lnOf(r!);
    return { x, err: 8 * ULP * Math.abs(x) };
  }
  const x = sure(v)[0];
  return { x: Math.log(x), err: v.err / x + ULP * Math.abs(Math.log(x)) };
}

function evaluate(root: Node, special: Map<string, Rat>, unit: Unit, remarks: Set<Remark>): Val {
  const go = (n: Node): Val => {
    if (n.k === 'num') return ratVal(n.v);
    if (n.k === 'var') return ratVal(special.get(n.name)!);
    if (n.k === 'const') return n.name === 'i' ? exactVal(QN.I) : n.name === 'pi' ? piVal(Rat.ONE) : powVal(Rat.ONE);
    if (n.k === 'neg') {
      const a = go(n.a);
      return a.q ? exactVal(a.q.neg()) : a.pi ? piVal(a.pi.neg()) : { ...none, x: [-a.x[0], -a.x[1]], err: a.err };
    }
    return n.k === 'fn' ? fn(n.name, n.args.map(go)) : binary(n.op, go(n.a), go(n.b));
  };
  const binary = (op: '+' | '-' | '*' | '/' | '^', a: Val, b: Val): Val => {
    if (op === '/' && isZero(b)) throw stop.zero();
    if (op === '^') return exactPower(a, b, remarks) ?? numericPower(a, b);
    if (a.q && b.q && size(a.q) + size(b.q, op === '/') <= MAX_DIGITS) {
      const q = a.q[({ '+': 'add', '-': 'sub', '*': 'mul', '/': 'div' } as const)[op]](b.q);
      if (q) return exactVal(q);
    }
    // multiples of π: sums, and products or quotients with a fraction
    const pi = (v: Val) => (isZero(v) ? Rat.ZERO : v.pi);
    const [pa, pb, ra, rb] = [pi(a), pi(b), rational(a), rational(b)];
    if (pa && pb && (op === '+' || op === '-')) return piVal(op === '+' ? pa.add(pb) : pa.sub(pb));
    if (op === '*' && (isZero(a) || isZero(b))) return ratVal(0);
    if (op === '*' && a.pi && rb) return piVal(a.pi.mul(rb));
    if (op === '*' && b.pi && ra) return piVal(b.pi.mul(ra));
    if (op === '/' && a.pi && rb) return piVal(a.pi.div(rb));
    if (op === '/' && a.pi && b.pi) return ratVal(a.pi.div(b.pi));
    if (op === '/' && isZero(a)) return ratVal(0);
    const [x, y] = [need(a), op === '/' ? sure(b) : need(b)];
    const z = op === '/' ? quotient(x, y) : compute(op, x, y);
    if (op === '+' || op === '-') return approx(z, a.err + b.err);
    if (abs(z) === 0 && abs(x) > 0 && abs(y) > 0) throw stop.small();
    return approx(z, op === '*' ? abs(x) * b.err + abs(y) * a.err : (a.err + abs(z) * b.err) / abs(y));
  };
  const numericPower = (a: Val, b: Val): Val => {
    const y = need(b)[0];
    if (!isReal(b)) throw stop.exponent();
    if (isZero(a)) {
      if (sure(b)[0] <= 0) throw stop.zero();
      return ratVal(0);
    }
    const x = sure(a);
    const m = abs(x);
    const whole = rational(b)?.isInt();
    const positive = isReal(a) && x[0] > 0;
    if (!positive && !whole) throw stop.power();
    if (!isReal(a) && Math.abs(y) > 64) throw stop.complexPower();
    const s = m ** y;
    if (s === 0) throw stop.small();
    const turn = !positive && rational(b)!.n % 2n !== 0n ? -1 : 1;
    const z: C = isReal(a) ? [turn * s, 0] : compute('^', y < 0 ? quotient([1, 0], x) : x, [Math.abs(y), 0]);
    const share = Math.abs(y) * (a.err / m + (isReal(a) ? 0 : 4 * ULP)) + Math.abs(Math.log(m)) * b.err;
    if (Number.isFinite(s) && share > 0.1) throw stop.hidden();
    return approx(z, share * s);
  };
  const fn = (name: Fn, args: Val[]): Val => {
    const a = args[0];
    const r = rational(a);
    if (name === 'abs') {
      if (a.q?.isReal()) return surdValue(a.q.a, a.q.b, a.q.d).sign() < 0 ? exactVal(a.q.neg()) : a;
      const q = a.q && a.q.d === 1n && exactRoot(a.q.a.mul(a.q.a).add(a.q.c.mul(a.q.c)));
      if (q) return exactVal(q);
      if (a.pi) return piVal(a.pi.abs());
      return a.pow ? a : approx([abs(need(a)), 0], a.err);
    }
    if (name === 'sqrt') {
      const q = r && exactRoot(r);
      if (q) return exactVal(q);
    }
    if (!isReal(a)) throw stop.complex();
    if (name === 'sqrt') {
      const x = sure(a)[0];
      const z = Math.sqrt(Math.abs(x));
      return approx(x < 0 ? [0, z] : [z, 0], a.err / (2 * z));
    }
    if (name === 'exp') {
      if (r) return powVal(r);
      const z = Math.exp(need(a)[0]);
      if (z === 0) throw stop.small();
      if (Number.isFinite(z) && a.err > 0.1) throw stop.hidden();
      return approx([z, 0], z * a.err);
    }
    if (name === 'ln' || name === 'log') {
      if (r ? r.sign() <= 0 : !a.pow && sure(a)[0] <= 0) throw stop.ln();
      if (name === 'ln') {
        if (a.pow) return ratVal(a.pow);
        if (r?.eq(1)) return ratVal(0);
        const l = logOf(a);
        return approx([l.x, 0], l.err);
      }
      const b = args[1] ?? ratVal(10);
      const rb = rational(b);
      if (!isReal(b) || (rb ? rb.sign() <= 0 || rb.eq(1) : !b.pow && sure(b)[0] <= 0)) throw stop.base();
      const k = r && rb ? exactLog(r, rb) : a.pow && b.pow && a.pow.div(b.pow);
      if (k) return ratVal(k);
      const [l, base] = [logOf(a), logOf(b)];
      if (base.err > 1e-3 * Math.abs(base.x)) throw stop.hidden();
      const z = l.x / base.x;
      return approx([z, 0], (l.err + Math.abs(z) * base.err) / Math.abs(base.x));
    }
    // sin, cos, tan: exact at the multiples of 30° and 45°
    const trig = name as 'sin' | 'cos' | 'tan';
    const deg = isZero(a) ? Rat.ZERO : unit === 'deg' ? r : a.pi && a.pi.mul(180);
    if (deg) {
      if (deg.isInt() && (deg.n % 30n === 0n || deg.n % 45n === 0n)) {
        const v = trigValue(trig, Number(((deg.n % 360n) + 360n) % 360n));
        if (!v) throw stop.tan();
        return exactVal(v);
      }
      // deg = 90m + rest with |rest| ≤ 45: no digit is lost near the zeros
      const m = floor(deg.div(90).add(Rat.of(1, 2)));
      const left = deg.sub(Rat.of(90n * m));
      const rest = (doubleOf(left) * Math.PI) / 180;
      if (!left.isZero() && Math.abs(rest) < TINY) throw stop.small();
      const at = (q: bigint) =>
        [Math.sin(rest), Math.cos(rest), -Math.sin(rest), -Math.cos(rest)][Number(((q % 4n) + 4n) % 4n)];
      const z = trig === 'sin' ? at(m) : trig === 'cos' ? at(m + 1n) : at(m) / at(m + 1n);
      return approx([z, 0], 5 * ULP * Math.abs(z));
    }
    const scale = unit === 'deg' ? Math.PI / 180 : 1;
    const x = need(a)[0] * scale;
    const err = a.err * scale + (unit === 'deg' ? 3 * ULP * Math.abs(x) : 0);
    const z = Math[trig](x);
    const slope = trig === 'tan' ? 1 + z * z : 1;
    if (err * slope > 0.1 * Math.max(1, Math.abs(z))) throw stop.hidden();
    return approx([z, 0], err * slope);
  };
  return go(root);
}
const floor = (r: Rat) => (r.n >= 0n || r.n % r.d === 0n ? r.n / r.d : r.n / r.d - 1n);

// ---------------------------------------------------------------- reading
class Refused extends Error {
  readonly problem: Bi;
  constructor(en: string, ar: string) {
    super(en);
    this.problem = { en, ar };
  }
}
/** The start of the operand that ends before position `end`: a number, a placeholder or a bracket with its function. */
function operandStart(s: string, end: number): number | null {
  if (/[0-9.]/.test(s[end - 1] ?? '')) return end - /[0-9.]+$/.exec(s.slice(0, end))![0].length;
  if (/[A-Z]/.test(s[end - 1] ?? '')) return end - 1;
  if (s[end - 1] !== ')') return null;
  let depth = 0;
  for (let i = end - 1; i >= 0; i--) {
    if (s[i] === ')') depth++;
    if (s[i] === '(' && --depth === 0)
      return i - (/(sqrt|abs|ln|log|exp|sin|cos|tan)$/.exec(s.slice(0, i))?.[0].length ?? 0);
  }
  return null;
}
/** Factorials and nCr are not part of the answer grammar: their values are put in as single capital letters. */
function readSpecial(text: string, unit: Unit) {
  const values = new Map<string, Rat>();
  const shown = new Map<string, string>();
  const whole = (part: string, max: number): { v: number; tex: string } => {
    const node = parse(part, [...values.keys()]);
    const r = rational(evaluate(node, values, unit, new Set()));
    if (!r?.isInt() || r.sign() < 0 || r.cmp(max) > 0)
      throw new Refused(
        `“!” and nCr need whole numbers from 0 to ${max}.`,
        `يحتاج المضروب \u2066!\u2069 والدالة \u2066nCr\u2069 إلى أعداد صحيحة من 0 إلى ${max}.`,
      );
    return { v: r.toInt(), tex: texOf(node, shown) };
  };
  const put = (v: bigint, tex: string) => {
    if (values.size >= MAX_SPECIAL)
      throw new Refused(
        `At most ${MAX_SPECIAL} factorials and nCr in one calculation.`,
        `الحد الأقصى ${MAX_SPECIAL} من المضاريب ومن \u2066nCr\u2069 في الحساب الواحد.`,
      );
    const name = String.fromCharCode(65 + values.size);
    values.set(name, Rat.of(v));
    shown.set(name, tex);
    return ` ${name}`;
  };
  let s = text;
  for (;;) {
    // the innermost or leftmost one first: its operand contains no other
    const bang = s.search(/\s*!/);
    const at = s.lastIndexOf('ncr(', bang < 0 ? undefined : bang);
    if (at >= 0) {
      let depth = 0;
      let comma = -1;
      let end = -1;
      for (let i = at + 3; i < s.length && end < 0; i++) {
        if (s[i] === '(') depth++;
        else if (s[i] === ')' && --depth === 0) end = i;
        else if (s[i] === ',' && depth === 1 && comma < 0) comma = i;
      }
      if (end >= 0 && (bang < 0 || end < bang)) {
        if (comma < 0)
          throw new Refused('Write nCr with two numbers: nCr(5, 2).', 'اكتب الدالة مع عددين: \u2066nCr(5, 2)\u2069.');
        const [n, k] = [whole(s.slice(at + 4, comma), MAX_CHOOSE), whole(s.slice(comma + 1, end), MAX_CHOOSE)];
        s = `${s.slice(0, at)}${put(binom(n.v, k.v), `\\binom{${n.tex}}{${k.tex}}`)}${s.slice(end + 1)}`;
        continue;
      }
      if (bang < 0) throw new ParseError('expected )');
    }
    if (bang < 0) return { s, values, shown };
    const from = operandStart(s, bang);
    if (from === null)
      throw new Refused('Put a number or a bracket before “!”.', 'اكتب عددًا أو قوسًا قبل علامة المضروب \u2066!\u2069.');
    const n = whole(s.slice(from, bang), MAX_FACTORIAL);
    let f = 1n;
    for (let i = 2n; i <= BigInt(n.v); i++) f *= i;
    const simple = /^(\d+|\(.*\)|\\left\(.*\\right\))$/.test(n.tex);
    s = `${s.slice(0, from)}${put(f, `${simple ? n.tex : `\\left(${n.tex}\\right)`}!`)}${s.slice(s.indexOf('!', bang) + 1)}`;
  }
}

/** A number of the input: it was typed with a finite number of decimal places. */
function typedNumber(v: Rat): string {
  let places = 0;
  while (10n ** BigInt(places) % v.d !== 0n) places++;
  const all = ((v.n * 10n ** BigInt(places)) / v.d).toString().padStart(places + 1, '0');
  return places ? `${all.slice(0, -places)}.${all.slice(-places)}` : all;
}
/** The expression as it was understood, with the brackets that matter. */
function texOf(n: Node, shown: Map<string, string>): string {
  const level = (x: Node): number =>
    x.k === 'neg' ? 1 : x.k !== 'bin' || x.op === '/' ? 4 : x.op === '^' ? 3 : x.op === '*' ? 2 : 1;
  const t = (x: Node, least = 0): string => {
    const s = one(x);
    return level(x) < least ? `\\left(${s}\\right)` : s;
  };
  const one = (x: Node): string => {
    switch (x.k) {
      case 'num':
        return typedNumber(x.v);
      case 'var':
        return shown.get(x.name) ?? x.name;
      case 'const':
        return x.name === 'pi' ? '\\pi' : x.name;
      case 'neg':
        return `-${t(x.a, 2)}`;
      case 'fn': {
        const args = x.args.map((y) => t(y));
        if (x.name === 'sqrt') return `\\sqrt{${args[0]}}`;
        if (x.name === 'abs') return `\\left|${args[0]}\\right|`;
        if (x.name === 'log') return `\\log_{${args[1] ?? '10'}}\\left(${args[0]}\\right)`;
        return `\\${x.name}\\left(${args[0]}\\right)`;
      }
      case 'bin':
        if (x.op === '/') return `\\frac{${t(x.a)}}{${t(x.b)}}`;
        if (x.op === '^') return `{${x.a.k === 'bin' ? `\\left(${t(x.a)}\\right)` : t(x.a, 3)}}^{${t(x.b)}}`;
        if (x.op === '*') return `${t(x.a, 2)} \\cdot ${t(x.b, 2)}`;
        return `${t(x.a)} ${x.op} ${t(x.b, 2)}`;
    }
  };
  return t(n);
}

function parseProblem(e: ParseError): Read<never> {
  const m = e.message;
  if (m === 'too long') return bad('labs.err.long', { n: MAX_CALC });
  if (m === 'empty') return bad('labs.err.empty');
  if (m === 'too deep') return say('Too many brackets inside each other.', 'الأقواس المتداخلة أكثر من المسموح.');
  if (m === 'number too long') return say('A number may have at most 40 digits.', 'لا يزيد العدد على 40 رقمًا.');
  if (m === 'scientific notation')
    return say('Write powers of ten as 2*10^5.', 'اكتب قوى العشرة هكذا: \u20662*10^5\u2069.');
  if (m.startsWith('character') || m.startsWith('unknown name')) {
    const x = m.replace(/^(character|unknown name) /, '').slice(0, 20);
    return say(`“${x}” is not known to the calculator.`, `«${x}» غير معروف للآلة الحاسبة.`);
  }
  if (m.endsWith('arguments'))
    return say(
      'Only log takes two numbers: log(8, 2) has the base 2.',
      'لا تأخذ عددين إلا \u2066log\u2069: ففي \u2066log(8, 2)\u2069 الأساس 2.',
    );
  if (m === 'expected )') return say('A closing bracket is missing.', 'ينقص قوس إغلاق.');
  if (m === 'expected (')
    return say(
      'Put the number of a function in brackets: sin(30).',
      'اكتب ما تُحسب له الدالة بين قوسين: \u2066sin(30)\u2069.',
    );
  if (m === 'unexpected end') return say('Something is missing at the end.', 'ينقص شيء في نهاية التعبير.');
  return say(
    'This cannot be read. Check the signs and brackets; the decimal sign is a point, and a comma only separates two numbers of a function.',
    'لا تمكن قراءة التعبير. راجع الإشارات والأقواس. الفاصلة العشرية نقطة، أما الفاصلة العادية فتفصل بين عددي دالة فقط.',
  );
}

export type Outcome =
  { ok: true; value: Calc } | { ok: false; problem: Extract<Read<never>, { ok: false }>['problem']; undefined?: true };
export function calculate(raw: string, unit: Unit): Outcome {
  if (raw.length > MAX_CALC) return bad('labs.err.long', { n: MAX_CALC }) as Outcome;
  try {
    const text = normalizeInput(raw).toLowerCase();
    if (/[0-9.]\s+[0-9.]/.test(text))
      throw new Refused(
        'Two numbers stand side by side. Put an operation between them.',
        'يوجد عددان متجاوران. ضع بينهما عملية.',
      );
    if (/\.\d*\./.test(text))
      throw new Refused('A number has only one decimal point.', 'في العدد الواحد فاصلة عشرية واحدة فقط.');
    const remarks = new Set<Remark>();
    const { s, values, shown } = readSpecial(text, unit);
    const node = parse(s, [...values.keys()]);
    const v = evaluate(node, values, unit, remarks);
    return {
      ok: true,
      value: {
        tex: texOf(node, shown),
        ...show(v, remarks),
        remarks: [...remarks],
      },
    };
  } catch (e) {
    if (e instanceof Undefined) return { ok: false, undefined: true, problem: { say: e.why } };
    if (e instanceof Refused) return { ok: false, problem: { say: e.problem } };
    if (e instanceof ParseError) return parseProblem(e) as Outcome;
    throw e;
  }
}
function show(v: Val, remarks: Set<Remark>): Pick<Calc, 'exact' | 'decimal'> {
  if (v.q) {
    const { q } = v;
    const [re, im] = [surdDecimal(q.a, q.b, q.d), surdDecimal(q.c, q.e, q.d)];
    const text = q.toText();
    const short = q.d === 1n && q.a.isInt() && q.c.isInt() && text.length <= 16;
    return {
      exact: { tex: q.tex(), text },
      decimal: short ? null : { tex: joined(re.text, im.text), rounded: re.rounded || im.rounded },
    };
  }
  const z = need(v);
  if (v.err > 0.05 * abs(z)) throw stop.hidden();
  const part = (x: number) => {
    if (Math.abs(x) <= v.err) return '0';
    const reliable = Math.max(1, Math.min(DIGITS, Math.floor(-Math.log10((2 * v.err) / Math.abs(x)))));
    if (reliable < DIGITS) remarks.add('precision');
    return doubleText(x, reliable);
  };
  const decimal = { tex: joined(part(z[0]), part(z[1])), rounded: true };
  if (v.pi) {
    const { n, d } = v.pi;
    const top = `${n === 1n ? '' : n === -1n ? '-' : n}\\pi`;
    const text = `${n === 1n ? '' : n === -1n ? '-' : n}π`;
    return { exact: { tex: d === 1n ? top : `\\frac{${top}}{${d}}`, text: d === 1n ? text : `${text}/${d}` }, decimal };
  }
  if (v.pow)
    return {
      exact: { tex: v.pow.eq(1) ? 'e' : `e^{${v.pow.tex()}}`, text: v.pow.eq(1) ? 'e' : `e^(${v.pow})` },
      decimal,
    };
  return { exact: null, decimal };
}
