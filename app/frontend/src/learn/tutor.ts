// Algevia 4.0 Release T (A10): the step-by-step tutor. The learner writes the next line; a line is accepted when it means
// the same as the line before, decided exactly (rational arithmetic, solution sets, truth tables), never by comparing
// texts and never by guessing. It covers five declared kinds of work; everything else is "not supported", which is a
// different answer from "wrong". Nothing typed is executed. Rules: docs/ASSESSMENT.md §23.
import { MAX_INPUT, ParseError, evalExact, parse, type Node } from '../core/expr.ts';
import { Rat, lcmBig } from '../core/rational.ts';
import { Rng } from '../core/rng.ts';
import { exprTex } from '../learning/forms.ts';
import { BoolError, boolVars, evalBool, MAX_BOOL, parseBool, type BExpr } from '../viz/models.ts';

export const TUTOR_KINDS = ['arithmetic', 'equation', 'system', 'boolean', 'table'] as const;
export type TutorKind = (typeof TUTOR_KINDS)[number];
type P = Record<string, string>;
export interface Said {
  /** i18n key without its prefix (tutor.step.* or tutor.wrong.*) */
  code: string;
  p?: P;
}
export interface TutorStep extends Said {
  lines: string[];
}
export interface TutorProblem {
  kind: TutorKind;
  lines: string[];
  /** boolean: the worked reduction, law by law */
  chain?: TutorStep[];
}
export type Verdict =
  | { state: 'accepted'; done: boolean }
  /** nothing changed: neither right nor wrong */
  | { state: 'same' }
  | ({ state: 'wrong' } & Said)
  /** outside what this tutor can decide: said as such, never called wrong */
  | { state: 'unsupported'; code: string };

const squeeze = (s: string) => s.replace(/\s+/g, '').replace(/[−–]/g, '-').replace(/[·×]/g, '*');
const sameText = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => squeeze(x) === squeeze(b[i]));
const tryParse = (s: string, vars: readonly string[] = []): Node | null => {
  try {
    return parse(s, vars);
  } catch (e) {
    if (e instanceof ParseError) return null;
    throw e;
  }
};

// ------------------------------------------------------------------ arithmetic

const ratOf = (n: Node): Rat | null => {
  try {
    const v = evalExact(n);
    return v && v.isRational() ? v.a : null;
  } catch {
    return null; // division by zero
  }
};
/** A finished number: 5, −5, 3/4, −3/4 in lowest terms. */
function literal(n: Node): Rat | null {
  if (n.k === 'num') return n.v.isInt() ? n.v : null;
  if (n.k === 'neg') {
    const v = n.a.k === 'neg' ? null : literal(n.a);
    return v && !v.isZero() ? v.neg() : null;
  }
  if (n.k === 'bin' && n.op === '/' && n.b.k === 'num' && n.b.v.isInt() && n.b.v.n > 1n) {
    const top = n.a.k === 'neg' ? literal(n.a) : n.a.k === 'num' && n.a.v.isInt() ? n.a.v : null;
    if (!top || !top.isInt()) return null;
    const v = top.div(n.b.v);
    return v.d === n.b.v.n ? v : null;
  }
  return null;
}
const numNode = (v: Rat): Node => {
  const a: Node = { k: 'num', v: Rat.of(v.n < 0n ? -v.n : v.n) };
  const f: Node = v.d === 1n ? a : { k: 'bin', op: '/', a, b: { k: 'num', v: Rat.of(v.d) } };
  return v.n < 0n ? { k: 'neg', a: f } : f;
};
const PREC = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 } as const;
/** The expression as it can be typed again. */
export function exprText(n: Node, parent = 0, right = false): string {
  const wrap = (s: string, p: number) => (p < parent || (p === parent && right) ? `(${s})` : s);
  switch (n.k) {
    case 'num':
      return n.v.isInt() ? wrap(n.v.toString(), 9) : `(${n.v.toString()})`;
    case 'var':
    case 'const':
      return n.name;
    case 'neg': {
      const s = `-${exprText(n.a, 3)}`;
      return parent > 0 ? `(${s})` : s;
    }
    case 'fn':
      return `${n.name}(${n.args.map((a) => exprText(a)).join(', ')})`;
    case 'bin': {
      const p = PREC[n.op];
      const a = exprText(n.a, n.op === '^' ? p + 1 : p);
      const b = exprText(n.b, p, n.op !== '+' && n.op !== '*');
      return wrap(n.op === '^' || n.op === '/' ? `${a}${n.op}${b}` : `${a} ${n.op} ${b}`, p);
    }
  }
}
const OPS = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '^': 'pow' } as const;
/** Carries out the first operation whose operands are finished numbers (inner brackets first, then left to right). */
function reduceOnce(n: Node): { node: Node; code: string; p: P } | null {
  if (literal(n)) return null;
  if (n.k === 'neg') {
    const r = reduceOnce(n.a);
    if (r) return { ...r, node: { k: 'neg', a: r.node } };
    const v = ratOf(n);
    return v && { node: numNode(v), code: 'neg', p: { a: exprText(n), r: exprText(numNode(v)) } };
  }
  if (n.k !== 'bin') return null;
  const a = reduceOnce(n.a);
  if (a) return { ...a, node: { ...n, a: a.node } };
  const b = reduceOnce(n.b);
  if (b) return { ...b, node: { ...n, b: b.node } };
  const v = ratOf(n);
  if (!v) return null;
  const fraction = n.op === '/' && n.a.k === 'num' && n.b.k === 'num' && !v.isInt();
  return {
    node: numNode(v),
    code: fraction ? 'reduce' : OPS[n.op],
    p: { a: exprText(n), r: exprText(numNode(v)) },
  };
}
const plainArithmetic = (n: Node): boolean =>
  n.k === 'num'
    ? n.v.isInt()
    : n.k === 'neg'
      ? plainArithmetic(n.a)
      : n.k === 'bin' && plainArithmetic(n.a) && plainArithmetic(n.b);
/** The value that results from working strictly left to right, for an expression without brackets or powers. */
function leftToRight(s: string): Rat | null {
  const t = squeeze(s);
  if (!/^\d+([-+*/]\d+)+$/.test(t)) return null;
  const nums = t.split(/[-+*/]/).map((x) => Rat.parse(x));
  const ops = t.replace(/\d/g, '');
  let v = nums[0];
  for (let i = 0; i < ops.length; i++) {
    const x = nums[i + 1];
    if (ops[i] === '/' && x.isZero()) return null;
    v = ops[i] === '+' ? v.add(x) : ops[i] === '-' ? v.sub(x) : ops[i] === '*' ? v.mul(x) : v.div(x);
  }
  return v;
}

// ------------------------------------------------------------------ linear equations

/** a₁x₁ + … + aₙxₙ + b with rational numbers, or null when the text is not of this form. */
export interface Linear {
  a: Rat[];
  b: Rat;
}
function linear(n: Node, vars: readonly string[]): Linear | null {
  const zero = () => vars.map(() => Rat.ZERO);
  const join = (x: Linear, y: Linear, f: (p: Rat, q: Rat) => Rat): Linear => ({
    a: x.a.map((v, i) => f(v, y.a[i])),
    b: f(x.b, y.b),
  });
  const constant = (x: Linear) => x.a.every((v) => v.isZero());
  switch (n.k) {
    case 'num':
      return { a: zero(), b: n.v };
    case 'var':
      return vars.includes(n.name) ? { a: vars.map((v) => (v === n.name ? Rat.ONE : Rat.ZERO)), b: Rat.ZERO } : null;
    case 'neg': {
      const x = linear(n.a, vars);
      return x && { a: x.a.map((v) => v.neg()), b: x.b.neg() };
    }
    case 'bin': {
      if (n.op === '^') {
        const v = ratOf(n);
        return v && { a: zero(), b: v };
      }
      const x = linear(n.a, vars);
      const y = linear(n.b, vars);
      if (!x || !y) return null;
      if (n.op === '+') return join(x, y, (p, q) => p.add(q));
      if (n.op === '-') return join(x, y, (p, q) => p.sub(q));
      const [k, f] = n.op === '/' || constant(y) ? [y, x] : [x, y];
      if (!constant(k) || (n.op === '/' && k.b.isZero())) return null;
      const m = n.op === '/' ? Rat.ONE.div(k.b) : k.b;
      return { a: f.a.map((v) => v.mul(m)), b: f.b.mul(m) };
    }
    default:
      return null;
  }
}
/** "2x − 3y + 5" */
export function linearText(l: Linear, vars: readonly string[]): string {
  let s = '';
  const put = (v: Rat, name: string) => {
    if (v.isZero()) return;
    const abs = v.abs();
    const size = name && abs.eq(Rat.ONE) ? '' : abs.isInt() || !name ? abs.toString() : `(${abs.toString()})`;
    s += s ? (v.sign() < 0 ? ' - ' : ' + ') : v.sign() < 0 ? '-' : '';
    s += size + name;
  };
  l.a.forEach((v, i) => put(v, vars[i]));
  put(l.b, '');
  return s || '0';
}
interface Equation {
  l: Linear;
  r: Linear;
}
function equation(s: string, vars: readonly string[]): Equation | null {
  const side = s.split('=');
  if (side.length !== 2 || s.length > MAX_INPUT) return null;
  const [l, r] = side.map((x) => {
    const n = tryParse(x, vars);
    return n && linear(n, vars);
  });
  return l && r ? { l, r } : null;
}
const eqLin = (x: Linear, y: Linear) => x.b.eq(y.b) && x.a.every((v, i) => v.eq(y.a[i]));
const minus = (x: Linear, y: Linear): Linear => ({ a: x.a.map((v, i) => v.sub(y.a[i])), b: x.b.sub(y.b) });
const scaled = (x: Linear, k: Rat): Linear => ({ a: x.a.map((v) => v.mul(k)), b: x.b.mul(k) });
const isZeroLin = (x: Linear) => x.b.isZero() && x.a.every((v) => v.isZero());
/** The factor k with y = k·x (k ≠ 0), or null. */
function factor(x: Linear, y: Linear): Rat | null {
  const xs = [...x.a, x.b];
  const ys = [...y.a, y.b];
  const i = xs.findIndex((v) => !v.isZero());
  if (i < 0 || ys[i].isZero()) return null;
  const k = ys[i].div(xs[i]);
  return eqLin(scaled(x, k), y) ? k : null;
}
const X = ['x'];
const solve1 = (e: Equation): Rat | null => {
  const d = minus(e.l, e.r);
  return d.a[0].isZero() ? null : d.b.neg().div(d.a[0]);
};
const eqText = (e: Equation, vars: readonly string[]) => `${linearText(e.l, vars)} = ${linearText(e.r, vars)}`;
const only = (vars: readonly string[], i: number, k: Rat): Linear => ({
  a: vars.map((_, j) => (j === i ? k : Rat.ZERO)),
  b: Rat.ZERO,
});
const constantLin = (vars: readonly string[], b: Rat): Linear => ({ a: vars.map(() => Rat.ZERO), b });

function nextEquation(line: string): TutorStep | null {
  const e = equation(line, X);
  if (!e || !solve1(e)) return null;
  const tidy = (x: Equation) => [eqText(x, X)];
  const all = [e.l.a[0], e.l.b, e.r.a[0], e.r.b];
  const den = all.reduce((m, v) => lcmBig(m, v.d), 1n);
  const [a, b, c] = all;
  const alone = b.isZero() && c.isZero();
  if (den > 1n && !(alone && a.isInt())) {
    const k = Rat.of(den);
    return { code: 'clear', p: { k: k.toString() }, lines: tidy({ l: scaled(e.l, k), r: scaled(e.r, k) }) };
  }
  if (squeeze(line) !== squeeze(eqText(e, X)) && !/^x=/.test(squeeze(line))) return { code: 'expand', lines: tidy(e) };
  if (!c.isZero()) {
    const t = only(X, 0, c);
    return { code: 'moveX', p: { t: linearText(t, X) }, lines: tidy({ l: minus(e.l, t), r: minus(e.r, t) }) };
  }
  if (!b.isZero()) {
    const t = constantLin(X, b);
    return { code: 'moveC', p: { t: linearText(t, X) }, lines: tidy({ l: minus(e.l, t), r: minus(e.r, t) }) };
  }
  if (!a.eq(Rat.ONE)) {
    const k = Rat.ONE.div(a);
    return { code: 'divide', p: { k: a.toString() }, lines: tidy({ l: scaled(e.l, k), r: scaled(e.r, k) }) };
  }
  const r = numNode(e.r.b);
  return finishedValue(line, 'x') ? null : { code: 'reduceFraction', lines: [`x = ${exprText(r)}`] };
}
/** "x = 3" or "3 = x", the number in lowest terms */
function finishedValue(line: string, name: string): Rat | null {
  const [l, r] = line.split('=').map((s) => s.trim());
  const v = l === name ? r : r === name ? l : null;
  const n = v ? tryParse(v) : null;
  return n && literal(n);
}

// ------------------------------------------------------------------ systems (elimination)

export const SYSTEM_VARS = ['x', 'y', 'z'] as const;
type Row = Rat[]; // coefficients, then the right side
const rowOf = (e: Equation): Row => {
  const d = minus(e.l, e.r);
  return [...d.a, d.b.neg()];
};
/** Reduced row echelon form: two systems have the same solutions exactly when these are equal (for solvable ones). */
function rref(rows: Row[]): Row[] {
  const m = rows.map((r) => r.slice());
  let at = 0;
  for (let c = 0; c < (m[0]?.length ?? 0) && at < m.length; c++) {
    const p = m.findIndex((r, i) => i >= at && !r[c].isZero());
    if (p < 0) continue;
    [m[at], m[p]] = [m[p], m[at]];
    const k = m[at][c];
    m[at] = m[at].map((v) => v.div(k));
    for (let i = 0; i < m.length; i++) {
      const f = m[i][c];
      if (i !== at && !f.isZero()) m[i] = m[i].map((v, j) => v.sub(f.mul(m[at][j])));
    }
    at++;
  }
  return m.filter((r) => r.some((v) => !v.isZero()));
}
const sameRows = (x: Row[], y: Row[]) => x.length === y.length && x.every((r, i) => r.every((v, j) => v.eq(y[i][j])));
const rowText = (r: Row, vars: readonly string[]) =>
  `${linearText({ a: r.slice(0, -1), b: Rat.ZERO }, vars)} = ${r[r.length - 1].toString()}`;
/** Whole coefficients without a common factor. */
function primitive(r: Row): Row {
  const l = r.reduce((m, v) => lcmBig(m, v.d), 1n);
  const ints = r.map((v) => v.mul(Rat.of(l)));
  let g = 0n;
  for (const v of ints) {
    let [a, b] = [g, v.n < 0n ? -v.n : v.n];
    while (b) [a, b] = [b, a % b];
    g = a;
  }
  return g > 1n ? ints.map((v) => v.div(Rat.of(g))) : ints;
}
function nextSystem(lines: string[], vars: readonly string[]): TutorStep | null {
  const eqs = lines.map((l) => equation(l, vars));
  if (eqs.some((e) => !e)) return null;
  const rows = eqs.map((e) => rowOf(e!));
  const n = vars.length;
  if (rref(rows).length !== n || rref(rows.map((r) => r.slice(0, -1))).length !== n) return null;
  const say = (m: Row[], code: string, p?: P): TutorStep => ({ code, p, lines: m.map((r) => rowText(r, vars)) });
  if (
    !sameText(
      lines,
      rows.map((r) => rowText(r, vars)),
    )
  )
    return say(rows, 'arrange');
  const nth = (i: number) => String(i + 1);
  for (let c = 0; c < n; c++) {
    if (rows[c][c].isZero()) {
      const j = rows.findIndex((r, i) => i > c && !r[c].isZero());
      if (j < 0) break; // already in another order: the back substitution below handles it
      const m = rows.slice();
      [m[c], m[j]] = [m[j], m[c]];
      return say(m, 'swap', { i: nth(c), j: nth(j) });
    }
    for (let j = c + 1; j < n; j++) {
      if (rows[j][c].isZero()) continue;
      const f = rows[j][c].div(rows[c][c]);
      const m = rows.slice();
      // (denominator)·row j − (numerator)·row c keeps the numbers whole
      m[j] = primitive(rows[j].map((v, k) => v.mul(Rat.of(f.d)).sub(rows[c][k].mul(Rat.of(f.n)))));
      return say(m, 'eliminate', { v: vars[c], i: nth(c), j: nth(j) });
    }
  }
  for (let c = n - 1; c >= 0; c--) {
    if (!rows[c][c].eq(Rat.ONE)) {
      const k = rows[c][c];
      if (rows[c].slice(0, -1).every((v, j) => j === c || v.isZero())) {
        const m = rows.slice();
        m[c] = rows[c].map((v) => v.div(k));
        return say(m, 'divideRow', { i: nth(c), k: k.toString() });
      }
    }
    for (let j = c - 1; j >= 0; j--) {
      if (rows[j][c].isZero()) continue;
      const f = rows[j][c];
      const m = rows.slice();
      m[j] = rows[j].map((v, k) => v.sub(f.mul(rows[c][k])));
      return say(m, 'substitute', { v: vars[c], i: nth(c), j: nth(j) });
    }
  }
  return null;
}

// ------------------------------------------------------------------ Boolean algebra and truth tables

const tryBool = (s: string): BExpr | null => {
  try {
    return parseBool(s);
  } catch (e) {
    if (e instanceof BoolError) return null;
    throw e;
  }
};
export const literals = (e: BExpr): number =>
  e.t === 'var' || e.t === 'const' ? 1 : e.t === 'not' ? literals(e.a) : literals(e.a) + literals(e.b);
export const negations = (e: BExpr): number =>
  e.t === 'var' || e.t === 'const' ? 0 : e.t === 'not' ? 1 + negations(e.a) : negations(e.a) + negations(e.b);
const BOOL_PREC = { or: 1, xor: 2, and: 3 } as const;
export function boolText(e: BExpr, parent = 0, sym = { not: '¬', and: ' ∧ ', or: ' ∨ ', xor: ' ⊕ ' }): string {
  if (e.t === 'var') return e.v;
  if (e.t === 'const') return String(e.v);
  if (e.t === 'not') return `${sym.not}${boolText(e.a, 4, sym)}`;
  const p = BOOL_PREC[e.t];
  const s = `${boolText(e.a, p, sym)}${sym[e.t]}${boolText(e.b, p, sym)}`;
  return p < parent ? `(${s})` : s;
}
const boolTex = (e: BExpr) => boolText(e, 0, { not: '\\lnot ', and: ' \\land ', or: ' \\lor ', xor: ' \\oplus ' });
const rowsFor = (vars: readonly string[]): Record<string, number>[] =>
  Array.from({ length: 2 ** vars.length }, (_, i) =>
    Object.fromEntries(vars.map((v, j) => [v, (i >> (vars.length - 1 - j)) & 1])),
  );
/** Columns to fill in: every part of the formula that is not a single variable, inner parts first. */
export function tableParts(src: string): { vars: string[]; rows: Record<string, number>[]; parts: BExpr[] } {
  const e = parseBool(src);
  const parts: BExpr[] = [];
  const visit = (x: BExpr) => {
    if (x.t === 'var' || x.t === 'const') return;
    if (x.t === 'not') visit(x.a);
    else {
      visit(x.a);
      visit(x.b);
    }
    if (!parts.some((p) => boolText(p) === boolText(x))) parts.push(x);
  };
  visit(e);
  const vars = boolVars(e);
  return { vars, rows: rowsFor(vars), parts };
}
/** The first wrong row of a column and why, or null when the column is right. */
export function wrongRow(
  part: BExpr,
  rows: Record<string, number>[],
  bits: readonly (0 | 1)[],
): (Said & { row: number }) | null {
  const row = rows.findIndex((r, i) => evalBool(part, r) !== bits[i]);
  if (row < 0) return null;
  const v = (e: BExpr) => String(evalBool(e, rows[row]));
  const p: P =
    part.t === 'not'
      ? { a: boolText(part.a), va: v(part.a) }
      : part.t === 'var' || part.t === 'const'
        ? {}
        : { a: boolText(part.a), va: v(part.a), b: boolText(part.b), vb: v(part.b) };
  return { row, code: `row.${part.t}`, p: { n: String(row + 1), ...p } };
}

/** Reductions written law by law; tests/unit/tutor.test.ts proves every line equal to the one before. */
const REDUCTIONS: [number, string, [string, string][]][] = [
  [1, 'A & (A | B)', [['absorption', 'A']]],
  [
    1,
    '!(!A & B)',
    [
      ['deMorgan', '!!A | !B'],
      ['doubleNot', 'A | !B'],
    ],
  ],
  [
    1,
    'A & B | A & !B',
    [
      ['factor', 'A & (B | !B)'],
      ['complement', 'A & 1'],
      ['identity', 'A'],
    ],
  ],
  [
    1,
    '(A | B) & (A | !B)',
    [
      ['factor', 'A | B & !B'],
      ['complement', 'A | 0'],
      ['identity', 'A'],
    ],
  ],
  [
    2,
    'A | !A & B',
    [
      ['distribute', '(A | !A) & (A | B)'],
      ['complement', '1 & (A | B)'],
      ['identity', 'A | B'],
    ],
  ],
  [
    2,
    '!(A | B) | !A & B',
    [
      ['deMorgan', '!A & !B | !A & B'],
      ['factor', '!A & (!B | B)'],
      ['complement', '!A & 1'],
      ['identity', '!A'],
    ],
  ],
  [
    2,
    'A & B | A & C | A',
    [
      ['absorption', 'A & C | A'],
      ['absorption', 'A'],
    ],
  ],
  [
    2,
    '!(!A | !B) & (B | C)',
    [
      ['deMorgan', 'A & B & (B | C)'],
      ['absorption', 'A & B'],
    ],
  ],
  [3, 'A & B | !A & C | B & C', [['consensus', 'A & B | !A & C']]],
  [
    3,
    'A & B & C | A & B & !C | A & !B',
    [
      ['factor', 'A & B & (C | !C) | A & !B'],
      ['complement', 'A & B | A & !B'],
      ['factor', 'A & (B | !B)'],
      ['complement', 'A'],
    ],
  ],
  [
    3,
    '!(A & !B) & (A | B)',
    [
      ['deMorgan', '(!A | B) & (A | B)'],
      ['factor', '!A & A | B'],
      ['complement', '0 | B'],
      ['identity', 'B'],
    ],
  ],
];
const TABLES: [number, string][] = [
  [1, '!A | B'],
  [1, 'A & !B'],
  [1, '!(A & B)'],
  [2, '(A | B) & !A'],
  [2, 'A ^ !B'],
  [2, '!A & !B | A & B'],
  [3, '(A | B) & !C'],
  [3, 'A & B | !C'],
  [3, '!(A | B) ^ C'],
];

// ------------------------------------------------------------------ problems

export function makeProblem(kind: TutorKind, level: 1 | 2 | 3, seed: string): TutorProblem {
  const r = new Rng(`tutor|${kind}|${level}|${seed}`);
  const nz = (lo: number, hi: number) => {
    for (;;) {
      const v = r.int(lo, hi);
      if (v) return v;
    }
  };
  const pick = <T>(l: readonly T[]) => l[r.int(0, l.length - 1)];
  if (kind === 'arithmetic') {
    const n = () => r.int(2, 9);
    const line = [
      () => pick([`${n()} + ${n()} * ${n()}`, `(${n()} + ${n()}) * ${n()}`, `${n() + 20} - ${n()} * ${pick([2, 3])}`]),
      () => {
        const d = r.int(2, 6);
        return pick([
          `${n()}^2 - ${d * n()}/${d} * ${n()}`,
          `(${n()} - ${n() + 9}) * ${n()} + ${n()}`,
          `${n()} * (${n()} + ${d * n()}/${d}) - ${n()}`,
        ]);
      },
      () => {
        const [a, b] = r.shuffle([2, 3, 4, 5, 6]);
        return pick([
          `${r.int(1, a)}/${a} + ${r.int(1, b)}/${b} * ${n()}`,
          `(${r.int(1, 5)}/${a} - ${r.int(1, 5)}/${b}) * ${a * b}`,
          `${n()} - (${r.int(1, 5)}/${a} + ${r.int(1, 5)}/${b})`,
        ]);
      },
    ][level - 1]();
    return { kind, lines: [line] };
  }
  if (kind === 'equation') {
    const x = nz(-9, 9);
    const a = nz(2, 9);
    const line = [
      () => {
        const b = nz(-9, 9);
        return `${linearText({ a: [Rat.of(a)], b: Rat.of(b) }, X)} = ${a * x + b}`;
      },
      () => {
        let c = nz(-6, 6);
        if (c === a) c = -c;
        const b = nz(-9, 9);
        return eqText({ l: { a: [Rat.of(a)], b: Rat.of(b) }, r: { a: [Rat.of(c)], b: Rat.of(a * x + b - c * x) } }, X);
      },
      () => {
        const p = nz(-5, 5);
        const d = pick([2, 3, 4].filter((k) => k !== a)); // otherwise x would cancel in the first form
        const right = Rat.of(x, d)
          .add(Rat.of(a * (x + p)))
          .sub(Rat.of(x, d));
        return pick([
          `${a}(${linearText({ a: [Rat.ONE], b: Rat.of(p) }, X)}) - ${d}x = ${a * (x + p) - d * x}`,
          `x/${d} + ${a}(${linearText({ a: [Rat.ONE], b: Rat.of(p) }, X)}) = ${linearText({ a: [Rat.of(1, d)], b: right }, X)}`,
        ]);
      },
    ][level - 1]();
    return { kind, lines: [line] };
  }
  if (kind === 'system') {
    const vars = level === 3 ? SYSTEM_VARS : SYSTEM_VARS.slice(0, 2);
    const lim = level === 1 ? 3 : 5;
    for (;;) {
      const v = vars.map(() => r.int(-lim, lim));
      const m = vars.map((_, i) => vars.map((__, j) => (level === 1 && i === 0 && j === 0 ? 1 : r.int(-lim, lim))));
      const rows = m.map((row) => [...row, row.reduce((s, k, j) => s + k * v[j], 0)].map((k) => Rat.of(k)));
      if (rows.some((row) => row.slice(0, -1).filter((k) => !k.isZero()).length < 2)) continue;
      if (rref(rows.map((row) => row.slice(0, -1))).length < vars.length) continue;
      return { kind, lines: rows.map((row) => rowText(row, vars)) };
    }
  }
  if (kind === 'table') return { kind, lines: [boolText(parseBool(pick(TABLES.filter(([l]) => l === level))[1]))] };
  const [, start, steps] = pick(REDUCTIONS.filter(([l]) => l === level));
  // the same reduction with other letters
  const names = ['A', 'B', 'C'];
  const used = boolVars(parseBool(start));
  const to = r.shuffle(names.slice(0, used.length));
  const show = (s: string) => boolText(parseBool(s.replace(/[A-C]/g, (c) => to[names.indexOf(c)])));
  return { kind, lines: [show(start)], chain: steps.map(([code, s]) => ({ code: `law.${code}`, lines: [show(s)] })) };
}
export const reductionLevels = REDUCTIONS;

const varsOf = (lines: readonly string[]) => (lines.length === 3 ? SYSTEM_VARS : SYSTEM_VARS.slice(0, lines.length));

/** A problem typed by the learner, or why the tutor cannot take it. */
export function ownProblem(kind: TutorKind, lines: string[]): TutorProblem | { code: string } {
  const src = lines.map((l) => l.trim()).filter(Boolean);
  if (kind === 'arithmetic') {
    const n = src.length === 1 ? tryParse(src[0]) : null;
    if (!n || !plainArithmetic(n)) return { code: 'arithmetic' };
    if (!ratOf(n)) return { code: 'undefined' };
    return literal(n) ? { code: 'finished' } : { kind, lines: src };
  }
  if (kind === 'equation') {
    const e = src.length === 1 ? equation(src[0], X) : null;
    if (!e) return { code: 'equation' };
    if (!solve1(e)) return { code: 'noSingle' };
    return finishedValue(src[0], 'x') ? { code: 'finished' } : { kind, lines: src };
  }
  if (kind === 'system') {
    if (src.length < 2 || src.length > 3) return { code: 'system' };
    if (src.some((l) => !equation(l, varsOf(src)))) return { code: 'system' };
    return nextSystem(src, varsOf(src)) ? { kind, lines: src } : { code: 'noSingle' };
  }
  const e = src.length === 1 ? tryBool(src[0]) : null;
  if (!e || !boolVars(e).length) return { code: 'boolean' };
  const text = boolText(e); // ↔ and → are written out, so that a short line can become a long one
  return text.length > MAX_BOOL ? { code: 'long' } : { kind, lines: [text] };
}

// ------------------------------------------------------------------ checking a step

export function checkStep(pb: TutorProblem, prev: string[], next: string[]): Verdict {
  if (next.some((l) => !l.trim())) return { state: 'unsupported', code: 'empty' };
  if (sameText(prev, next)) return { state: 'same' };
  if (pb.kind === 'arithmetic') {
    const n = tryParse(next[0]);
    const v = n && plainArithmetic(n) ? ratOf(n) : null;
    if (!n || !v) return { state: 'unsupported', code: 'arithmetic' };
    const was = ratOf(tryParse(prev[0])!)!;
    if (v.eq(was)) return { state: 'accepted', done: !!literal(n) };
    const flat = leftToRight(prev[0]);
    if (flat && !flat.eq(was) && v.eq(flat)) return { state: 'wrong', code: 'precedence' };
    if (v.eq(was.neg())) return { state: 'wrong', code: 'sign' };
    return { state: 'wrong', code: 'value', p: { v: exprText(numNode(v)) } };
  }
  if (pb.kind === 'equation') {
    const e = equation(next[0], X);
    if (!e) return { state: 'unsupported', code: 'equation' };
    const was = equation(prev[0], X)!;
    const root = solve1(e);
    if (root?.eq(solve1(was)!)) return { state: 'accepted', done: !!finishedValue(next[0], 'x') };
    if (!root) return { state: 'wrong', code: 'lostX' };
    const dl = minus(e.l, was.l);
    const dr = minus(e.r, was.r);
    const show = (d: Linear) => linearText(d, X);
    const sides = { left: 'left', right: 'right' };
    if (isZeroLin(dl) || isZeroLin(dr))
      return {
        state: 'wrong',
        code: isZeroLin(dl) ? `only.${sides.right}` : `only.${sides.left}`,
        p: { d: show(isZeroLin(dl) ? dr : dl) },
      };
    if (isZeroLin(minus(scaled(dl, Rat.of(-1)), dr)))
      return { state: 'wrong', code: 'opposite', p: { l: show(dl), r: show(dr) } };
    const kl = factor(was.l, e.l);
    const kr = factor(was.r, e.r);
    if (kl && kr) return { state: 'wrong', code: 'factors', p: { l: kl.toString(), r: kr.toString() } };
    return { state: 'wrong', code: 'changes', p: { l: show(dl), r: show(dr) } };
  }
  if (pb.kind === 'system') {
    const vars = varsOf(pb.lines);
    const eqs = next.map((l) => equation(l, vars));
    if (next.length !== prev.length || eqs.some((e) => !e)) return { state: 'unsupported', code: 'system' };
    const was = rref(prev.map((l) => rowOf(equation(l, vars)!)));
    const rows = eqs.map((e) => rowOf(e!));
    // an equation is allowed when it follows from the lines before: adding it does not add anything new
    const odd = rows.findIndex((r) => !sameRows(rref([...was, r]), was));
    if (odd >= 0) return { state: 'wrong', code: 'notFollowing', p: { n: String(odd + 1) } };
    if (!sameRows(rref(rows), was)) return { state: 'wrong', code: 'lostEquation' };
    return { state: 'accepted', done: vars.every((v) => next.some((l) => finishedValue(l, v))) };
  }
  const e = tryBool(next[0]);
  const was = parseBool(prev[0]);
  if (!e || boolVars(e).some((v) => !boolVars(parseBool(pb.lines[0])).includes(v)))
    return { state: 'unsupported', code: 'boolean' };
  const vars = boolVars(parseBool(pb.lines[0]));
  const bad = rowsFor(vars).find((r) => evalBool(e, r) !== evalBool(was, r));
  if (bad)
    return {
      state: 'wrong',
      code: 'differs',
      p: {
        at: vars.map((v) => `${v} = ${bad[v]}`).join(', '),
        was: String(evalBool(was, bad)),
        now: String(evalBool(e, bad)),
      },
    };
  const goal = pb.chain ? parseBool(pb.chain[pb.chain.length - 1].lines[0]) : null;
  return {
    state: 'accepted',
    done: !!goal && literals(e) <= literals(goal) && negations(e) <= negations(goal),
  };
}

/** The next line of the worked solution from where the learner is (null: finished, or no worked reduction is known). */
export function nextStep(pb: TutorProblem, lines: string[]): TutorStep | null {
  if (pb.kind === 'arithmetic') {
    const n = tryParse(lines[0]);
    const r = n && reduceOnce(n);
    return r ? { code: r.code, p: r.p, lines: [exprText(r.node)] } : null;
  }
  if (pb.kind === 'equation') return nextEquation(lines[0]);
  if (pb.kind === 'system') return nextSystem(lines, varsOf(pb.lines));
  if (pb.kind === 'table' || !pb.chain) return null;
  const at = pb.chain.findIndex((s) => sameText(s.lines, lines));
  if (at >= 0) return pb.chain[at + 1] ?? null;
  if (sameText(lines, pb.lines)) return pb.chain[0];
  // the learner went another way: the first worked line that is shorter than theirs
  const size = (s: string) => literals(parseBool(s)) + negations(parseBool(s));
  return pb.chain.find((s) => size(s.lines[0]) < size(lines[0])) ?? null;
}
/** The worked solution from a line to the end. */
export function solutionFrom(pb: TutorProblem, lines: string[], max = 40): TutorStep[] {
  const out: TutorStep[] = [];
  let at = lines;
  for (let i = 0; i < max; i++) {
    const s = nextStep(pb, at);
    if (!s) break;
    out.push(s);
    at = s.lines;
  }
  return out;
}
/** A line for display; null when it cannot be read. */
export function lineTex(kind: TutorKind, line: string): string | null {
  if (kind === 'boolean' || kind === 'table') {
    const e = tryBool(line);
    return e && boolTex(e);
  }
  const sides = line.split('=').map((s) => tryParse(s, kind === 'arithmetic' ? [] : SYSTEM_VARS));
  if (sides.some((s) => !s) || sides.length > 2 || (kind === 'arithmetic') !== (sides.length === 1)) return null;
  return sides.map((s) => exprTex(s!, 0, true)).join(' = ');
}
