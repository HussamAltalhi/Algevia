// Algevia 3.1 Release J (D-72): a safe reader for typed mathematical answers — tokenizer and recursive-descent parser
// into a small AST, exact evaluation in Q(i, √d) or in the rationals, and a bounded numeric evaluation. Never eval,
// Function or dynamic code: anything outside the grammar is "malformed". See docs/ANSWER_FORMS.md.
import { Rat } from './rational.ts';
import { QN } from './qfield.ts';

export type Node =
  | { k: 'num'; v: Rat }
  | { k: 'var'; name: string }
  | { k: 'const'; name: 'i' | 'pi' | 'e' }
  | { k: 'neg'; a: Node }
  | { k: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: Node; b: Node }
  | { k: 'fn'; name: Fn; args: Node[] };
export type Fn = 'sqrt' | 'abs' | 'ln' | 'log' | 'exp' | 'sin' | 'cos' | 'tan';
const FNS: readonly Fn[] = ['sqrt', 'abs', 'ln', 'log', 'exp', 'sin', 'cos', 'tan'];
const ARITY: Record<Fn, [number, number]> = {
  sqrt: [1, 1],
  abs: [1, 1],
  ln: [1, 1],
  log: [1, 2], // log(x) = log₁₀ x; log(x, b) = log_b x
  exp: [1, 1],
  sin: [1, 1],
  cos: [1, 1],
  tan: [1, 1],
};

export const MAX_INPUT = 200;
const MAX_DEPTH = 40;
const MAX_DIGITS = 40;

export class ParseError extends Error {}

type Tok =
  | { t: 'num'; v: Rat }
  | { t: 'id'; v: string }
  | { t: 'op'; v: '+' | '-' | '*' | '/' | '^' | '(' | ')' | ',' | '|' | '√' };

const DIGITS: Record<string, string> = {};
'٠١٢٣٤٥٦٧٨٩'.split('').forEach((d, i) => (DIGITS[d] = String(i)));
'۰۱۲۳۴۵۶۷۸۹'.split('').forEach((d, i) => (DIGITS[d] = String(i)));
const SUPER: Record<string, string> = { '²': '^2', '³': '^3', '⁻¹': '^(-1)' };
const SYMBOL: Record<string, string> = {
  '−': '-',
  '–': '-',
  '‒': '-',
  '×': '*',
  '·': '*',
  '∙': '*',
  '÷': '/',
  '٫': '.',
  π: 'pi',
  '（': '(',
  '）': ')',
};

/** Normalise digits, signs and symbols; keeps everything else for the tokenizer to accept or refuse. */
export function normalizeInput(raw: string): string {
  let s = raw.replace(/[‎‏؜]/g, '');
  for (const [k, v] of Object.entries(SUPER)) s = s.split(k).join(v);
  return [...s].map((ch) => DIGITS[ch] ?? SYMBOL[ch] ?? ch).join('');
}

export function tokenize(raw: string, vars: readonly string[] = []): Tok[] {
  const s = normalizeInput(raw);
  if (s.length > MAX_INPUT) throw new ParseError('too long');
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i));
      if (!m) throw new ParseError('number');
      const txt = m[1];
      if (txt.replace('.', '').length > MAX_DIGITS) throw new ParseError('number too long');
      // "1e5" would read as 1·e·5: scientific notation is refused rather than misread
      if (/^[eE][+-]?\d/.test(s.slice(i + txt.length))) throw new ParseError('scientific notation');
      const [int, frac = ''] = txt.split('.');
      out.push({ t: 'num', v: Rat.of(BigInt((int || '0') + frac), 10n ** BigInt(frac.length)) });
      i += txt.length;
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      const m = /^[a-zA-Z]+/.exec(s.slice(i))!;
      for (const id of splitIdentifier(m[0], vars)) out.push({ t: 'id', v: id });
      i += m[0].length;
      continue;
    }
    if ('+-*/^(),|√'.includes(ch)) {
      out.push({ t: 'op', v: ch as Tok['v'] & string } as Tok);
      i++;
      continue;
    }
    throw new ParseError(`character ${ch}`);
  }
  return out;
}

/** "sqrt", "pi", "xy" (two declared variables), "ix" → known names, longest first; anything else is refused. */
function splitIdentifier(word: string, vars: readonly string[]): string[] {
  const names = [...FNS, 'pi', 'i', 'e', ...vars].sort((a, b) => b.length - a.length);
  const out: string[] = [];
  let rest = word;
  while (rest) {
    const n = names.find((x) => rest.startsWith(x));
    if (!n) throw new ParseError(`unknown name ${word}`);
    out.push(n);
    rest = rest.slice(n.length);
  }
  return out;
}

export function parse(raw: string, vars: readonly string[] = []): Node {
  const toks = tokenize(raw, vars);
  if (!toks.length) throw new ParseError('empty');
  let p = 0;
  let depth = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek()?.t === 'op' && peek()!.v === v;
  const take = (v: string) => {
    if (!isOp(v)) throw new ParseError(`expected ${v}`);
    p++;
  };
  const enter = () => {
    if (++depth > MAX_DEPTH) throw new ParseError('too deep');
  };
  // starts an operand: a number, a name, "(", "√" or "|" — used for implicit multiplication
  const startsAtom = () => {
    const t = peek();
    return !!t && (t.t === 'num' || t.t === 'id' || (t.t === 'op' && (t.v === '(' || t.v === '√')));
  };

  function expr(): Node {
    enter();
    let n = term();
    while (isOp('+') || isOp('-')) {
      const op = (toks[p++] as { v: '+' | '-' }).v;
      n = { k: 'bin', op, a: n, b: term() };
    }
    depth--;
    return n;
  }
  function term(): Node {
    let n = unary();
    for (;;) {
      if (isOp('*') || isOp('/')) {
        const op = (toks[p++] as { v: '*' | '/' }).v;
        n = { k: 'bin', op, a: n, b: unary() };
      } else if (startsAtom()) {
        n = { k: 'bin', op: '*', a: n, b: power() }; // implicit multiplication: 2x, 3√5, (x+1)(x−1), 2i
      } else return n;
    }
  }
  function unary(): Node {
    if (isOp('-')) {
      p++;
      enter();
      const a = unary();
      depth--;
      return { k: 'neg', a };
    }
    if (isOp('+')) {
      p++;
      return unary();
    }
    return power();
  }
  function power(): Node {
    const base = atom();
    if (isOp('^')) {
      p++;
      enter();
      const e = unary(); // right-associative, and 2^-1 is allowed
      depth--;
      return { k: 'bin', op: '^', a: base, b: e };
    }
    return base;
  }
  function atom(): Node {
    const t = peek();
    if (!t) throw new ParseError('unexpected end');
    if (t.t === 'num') {
      p++;
      return { k: 'num', v: t.v };
    }
    if (t.t === 'op' && t.v === '(') {
      p++;
      const n = expr();
      take(')');
      return n;
    }
    if (t.t === 'op' && t.v === '|') {
      p++;
      const n = expr();
      take('|');
      return { k: 'fn', name: 'abs', args: [n] };
    }
    if (t.t === 'op' && t.v === '√') {
      p++;
      enter();
      const a = isOp('(') ? atom() : power(); // √5, √(x+1), √x²
      depth--;
      return { k: 'fn', name: 'sqrt', args: [a] };
    }
    if (t.t === 'id') {
      p++;
      if ((FNS as readonly string[]).includes(t.v)) {
        const name = t.v as Fn;
        take('(');
        const args = [expr()];
        while (isOp(',')) {
          p++;
          args.push(expr());
        }
        take(')');
        const [lo, hi] = ARITY[name];
        if (args.length < lo || args.length > hi) throw new ParseError(`${name}: arguments`);
        return { k: 'fn', name, args };
      }
      if (t.v === 'i' || t.v === 'pi' || t.v === 'e') return { k: 'const', name: t.v };
      return { k: 'var', name: t.v };
    }
    throw new ParseError('unexpected symbol');
  }

  const n = expr();
  if (p !== toks.length) throw new ParseError('trailing input');
  return n;
}

// ------------------------------------------------------------------ exact evaluation

/** Exact value in Q(i, √d), or null when the input is not such a number (π, ln 2, √2 + √3, a variable…). */
export function evalExact(n: Node): QN | null {
  switch (n.k) {
    case 'num':
      return QN.rat(n.v);
    case 'const':
      return n.name === 'i' ? QN.I : null;
    case 'var':
      return null;
    case 'neg': {
      const a = evalExact(n.a);
      return a && a.neg();
    }
    case 'bin': {
      const a = evalExact(n.a);
      if (!a) return null;
      if (n.op === '^') {
        const b = evalExact(n.b);
        if (!b || !b.isRational() || !b.a.isInt()) return null; // only integer powers are exact
        const k = Number(b.a.n);
        return a.pow(k);
      }
      const b = evalExact(n.b);
      if (!b) return null;
      if (n.op === '+') return a.add(b);
      if (n.op === '-') return a.sub(b);
      if (n.op === '*') return a.mul(b);
      return a.div(b);
    }
    case 'fn': {
      if (n.name !== 'sqrt' && n.name !== 'abs') return null;
      const a = evalExact(n.args[0]);
      if (!a) return null;
      if (n.name === 'sqrt') return a.isRational() ? QN.sqrt(a.a) : null;
      if (a.isRational()) return QN.rat(a.a.abs());
      return null;
    }
  }
}

// ------------------------------------------------------------------ numeric evaluation (complex, bounded)

type C = [number, number];
const cAdd = (x: C, y: C): C => [x[0] + y[0], x[1] + y[1]];
const cSub = (x: C, y: C): C => [x[0] - y[0], x[1] - y[1]];
const cMul = (x: C, y: C): C => [x[0] * y[0] - x[1] * y[1], x[0] * y[1] + x[1] * y[0]];
const cDiv = (x: C, y: C): C => {
  const n = y[0] * y[0] + y[1] * y[1];
  return [(x[0] * y[0] + x[1] * y[1]) / n, (x[1] * y[0] - x[0] * y[1]) / n];
};
const real = (x: number): C => [x, 0];
const isReal = (x: C) => Math.abs(x[1]) <= 1e-15 * Math.max(1, Math.abs(x[0]));

/** Numeric value at the given variable values; NaN parts when undefined (division by 0, log of a negative…). */
export function evalNumeric(n: Node, env: Record<string, number> = {}): C {
  switch (n.k) {
    case 'num':
      return real(n.v.toNumber());
    case 'const':
      return n.name === 'i' ? [0, 1] : real(n.name === 'pi' ? Math.PI : Math.E);
    case 'var':
      return real(env[n.name] ?? NaN);
    case 'neg': {
      const a = evalNumeric(n.a, env);
      return [-a[0], -a[1]];
    }
    case 'bin': {
      const a = evalNumeric(n.a, env);
      const b = evalNumeric(n.b, env);
      if (n.op === '+') return cAdd(a, b);
      if (n.op === '-') return cSub(a, b);
      if (n.op === '*') return cMul(a, b);
      if (n.op === '/') return b[0] === 0 && b[1] === 0 ? [NaN, NaN] : cDiv(a, b);
      // power: integer exponents exactly by repeated multiplication (also for complex bases); real otherwise
      if (isReal(b) && Number.isInteger(b[0]) && Math.abs(b[0]) <= 64) {
        let r: C = [1, 0];
        for (let k = 0; k < Math.abs(b[0]); k++) r = cMul(r, a);
        return b[0] < 0 ? cDiv([1, 0], r) : r;
      }
      if (isReal(a) && isReal(b) && a[0] > 0) return real(Math.pow(a[0], b[0]));
      return [NaN, NaN];
    }
    case 'fn': {
      const x = evalNumeric(n.args[0], env);
      switch (n.name) {
        case 'sqrt':
          if (!isReal(x)) return [NaN, NaN];
          return x[0] >= 0 ? real(Math.sqrt(x[0])) : [0, Math.sqrt(-x[0])];
        case 'abs':
          return real(Math.hypot(x[0], x[1]));
        default: {
          if (!isReal(x)) return [NaN, NaN];
          const v = x[0];
          if (n.name === 'ln') return real(v > 0 ? Math.log(v) : NaN);
          if (n.name === 'log') {
            if (n.args.length === 2) {
              const b = evalNumeric(n.args[1], env);
              return real(v > 0 && isReal(b) && b[0] > 0 && b[0] !== 1 ? Math.log(v) / Math.log(b[0]) : NaN);
            }
            return real(v > 0 ? Math.log10(v) : NaN);
          }
          if (n.name === 'exp') return real(Math.exp(v));
          if (n.name === 'sin') return real(Math.sin(v));
          if (n.name === 'cos') return real(Math.cos(v));
          return real(Math.tan(v));
        }
      }
    }
  }
}

/** |x − y| ≤ rel·max(1, |y|), both parts; NaN never matches. */
export function closeC(x: C, y: C, rel: number): boolean {
  if (![...x, ...y].every(Number.isFinite)) return false;
  const scale = Math.max(1, Math.hypot(y[0], y[1]));
  return Math.hypot(x[0] - y[0], x[1] - y[1]) <= rel * scale;
}

// ------------------------------------------------------------------ rational functions: exact identity test

/** Upper bounds on the degrees of a formal numerator and denominator (one variable), or null when the expression is
 * not a rational function of `v` with rational coefficients. */
export function ratDegrees(n: Node, v: string): [number, number] | null {
  switch (n.k) {
    case 'num':
      return [0, 0];
    case 'var':
      return n.name === v ? [1, 0] : null;
    case 'const':
      return null;
    case 'neg':
      return ratDegrees(n.a, v);
    case 'fn':
      return null;
    case 'bin': {
      const a = ratDegrees(n.a, v);
      if (!a) return null;
      if (n.op === '^') {
        const e = evalExact(n.b);
        if (!e || !e.isRational() || !e.a.isInt()) return null;
        const k = Number(e.a.n);
        if (Math.abs(k) > 64) return null;
        return k >= 0 ? [a[0] * k, a[1] * k] : [a[1] * -k, a[0] * -k];
      }
      const b = ratDegrees(n.b, v);
      if (!b) return null;
      if (n.op === '+' || n.op === '-') return [Math.max(a[0] + b[1], b[0] + a[1]), a[1] + b[1]];
      if (n.op === '*') return [a[0] + b[0], a[1] + b[1]];
      return [a[0] + b[1], a[1] + b[0]];
    }
  }
}

/** Exact rational value at v = x; null when a division by zero (or an unsupported node) occurs. */
export function evalRatAt(n: Node, v: string, x: Rat): Rat | null {
  switch (n.k) {
    case 'num':
      return n.v;
    case 'var':
      return n.name === v ? x : null;
    case 'neg': {
      const a = evalRatAt(n.a, v, x);
      return a && a.neg();
    }
    case 'bin': {
      const a = evalRatAt(n.a, v, x);
      if (a === null) return null;
      if (n.op === '^') {
        const e = evalExact(n.b);
        if (!e || !e.isRational() || !e.a.isInt()) return null;
        let k = Number(e.a.n);
        if (k < 0 && a.isZero()) return null;
        let base = a;
        if (k < 0) {
          base = Rat.ONE.div(a);
          k = -k;
        }
        let r = Rat.ONE;
        for (let j = 0; j < k; j++) r = r.mul(base);
        return r;
      }
      const b = evalRatAt(n.b, v, x);
      if (b === null) return null;
      if (n.op === '+') return a.add(b);
      if (n.op === '-') return a.sub(b);
      if (n.op === '*') return a.mul(b);
      return b.isZero() ? null : a.div(b);
    }
    default:
      return null;
  }
}

/**
 * Are two expressions equal as functions of one variable? Exact when both are rational functions with rational
 * coefficients: f₁ − f₂ = (P₁Q₂ − P₂Q₁)/(Q₁Q₂) with a numerator of degree ≤ n, so agreement at n + 1 points where
 * both are defined proves equality (at most deg(Q₁Q₂) points are undefined, and they are skipped). Returns
 * 'exact-equal' | 'exact-different' | null (not rational functions: the caller uses the numeric rule).
 */
export function compareRational(f: Node, g: Node, v: string): 'exact-equal' | 'exact-different' | null {
  const df = ratDegrees(f, v);
  const dg = ratDegrees(g, v);
  if (!df || !dg) return null;
  const need = Math.max(df[0] + dg[1], dg[0] + df[1]) + 1;
  const bad = df[1] + dg[1];
  if (need + bad > 400) return null;
  let agreed = 0;
  // points 0, 1, −1, 2, −2, … then halves: distinct rationals
  for (let j = 0; agreed < need && j < need + bad + 1; j++) {
    const x = Rat.of(j % 2 ? (j + 1) / 2 : -(j / 2), 1).add(Rat.of(1, 3));
    const a = evalRatAt(f, v, x);
    const b = evalRatAt(g, v, x);
    if (a === null || b === null) continue;
    if (!a.eq(b)) return 'exact-different';
    agreed++;
  }
  return agreed >= need ? 'exact-equal' : null;
}

/** Fixed sample points for the numeric rule: a deterministic scatter inside [lo, hi]. */
export function samplePoints(lo: number, hi: number, k = 9): number[] {
  return Array.from({ length: k }, (_, j) => lo + ((hi - lo) * (j + 0.5 + 0.1234 * Math.sin(j + 1))) / k);
}
