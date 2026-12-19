// Algevia 3.1 Release J (D-72): answer forms of new mathematics datasets — exact numbers in Q(i, √d), stated-tolerance
// approximations, sets, multisets, tuples and symbolic expressions (docs/ANSWER_FORMS.md). A stored form is read
// strictly (anything unexpected → null, and the exercise is "unassessable", never scored); a typed answer is read by
// the safe parser in src/core/expr.ts.
import { Rat } from '../core/rational.ts';
import { QN } from '../core/qfield.ts';
import {
  ParseError,
  closeC,
  compareRational,
  evalExact,
  evalNumeric,
  parse,
  samplePoints,
  type Node,
} from '../core/expr.ts';

export type Form =
  | { t: 'num'; d: number; c: [string, string, string, string] }
  | { t: 'approx'; v: string; tol: string }
  | { t: 'set' | 'multiset' | 'tuple'; items: Form[] }
  | { t: 'expr'; v: string; vars: string[]; domain?: [number, number] }
  /** Release K (D-73): one option of several, chosen by index; options carry TeX for display and plain text */
  | { t: 'choice'; options: ChoiceOption[]; k: number };
export interface ChoiceOption {
  tex: string;
  text: string;
}
export const CHOICE_LETTERS = 'ABCDEF';

export type FieldResult = 'correct' | 'incorrect' | 'malformed';

const RAT = /^-?\d{1,40}(\/\d{1,40})?$/;
const DEC = /^-?\d{1,20}(\.\d{1,20})?$/;
const VAR = /^[a-z]$/;

/** The stored form, validated; null when it is not a well-formed form (the exercise is then unassessable). */
export function readForm(raw: unknown, depth = 0): Form | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || depth > 3) return null;
  const o = raw as Record<string, unknown>;
  try {
    if (o.t === 'num') {
      if (!Number.isSafeInteger(o.d) || (o.d as number) < 1) return null;
      if (!Array.isArray(o.c) || o.c.length !== 4 || !o.c.every((x) => typeof x === 'string' && RAT.test(x)))
        return null;
      QN.fromJSON({ d: o.d as number, c: o.c as string[] }); // throws when d is not squarefree or a denominator is 0
      return { t: 'num', d: o.d as number, c: o.c as [string, string, string, string] };
    }
    if (o.t === 'approx') {
      if (typeof o.v !== 'string' || !DEC.test(o.v) || typeof o.tol !== 'string' || !DEC.test(o.tol)) return null;
      if (Number(o.tol) <= 0) return null;
      return { t: 'approx', v: o.v, tol: o.tol };
    }
    if (o.t === 'set' || o.t === 'multiset' || o.t === 'tuple') {
      if (!Array.isArray(o.items) || o.items.length < 1 || o.items.length > 12) return null;
      const items = o.items.map((x) => readForm(x, depth + 1));
      if (items.some((x) => x === null || x.t === 'expr')) return null;
      return { t: o.t, items: items as Form[] };
    }
    if (o.t === 'choice') {
      const opts = o.options;
      if (!Array.isArray(opts) || opts.length < 2 || opts.length > CHOICE_LETTERS.length) return null;
      const ok = opts.every(
        (x) =>
          x &&
          typeof x === 'object' &&
          typeof x.tex === 'string' &&
          typeof x.text === 'string' &&
          x.tex.length > 0 &&
          x.text.length > 0 &&
          x.tex.length <= 400 &&
          x.text.length <= 200 &&
          Object.keys(x).length === 2,
      );
      if (!ok || new Set(opts.map((x) => x.text)).size !== opts.length) return null;
      if (!Number.isSafeInteger(o.k) || (o.k as number) < 0 || (o.k as number) >= opts.length) return null;
      return { t: 'choice', options: opts.map((x) => ({ tex: x.tex, text: x.text })), k: o.k as number };
    }
    if (o.t === 'expr') {
      if (
        typeof o.v !== 'string' ||
        !Array.isArray(o.vars) ||
        !o.vars.every((x) => typeof x === 'string' && VAR.test(x))
      )
        return null;
      const domain =
        Array.isArray(o.domain) && o.domain.length === 2 && o.domain.every(Number.isFinite)
          ? (o.domain as [number, number])
          : undefined;
      parse(o.v, o.vars as string[]); // the stored expression itself must parse
      return { t: 'expr', v: o.v, vars: o.vars as string[], ...(domain ? { domain } : {}) };
    }
  } catch {
    return null;
  }
  return null;
}

/** How many typed fields a form takes: a tuple one per item, everything else one. */
export const fieldCount = (f: Form) => (f.t === 'tuple' ? f.items.length : 1);

const numOf = (f: Extract<Form, { t: 'num' }>) => QN.fromJSON(f);

/** Compare one typed value with a scalar form (num or approx). */
function matchScalar(node: Node, f: Form): boolean {
  if (f.t === 'num') {
    const want = numOf(f);
    const got = evalExact(node);
    if (got) {
      const same = got.eq(want);
      if (same || got.sub(want) !== null) return same; // both in one field: the exact answer decides
    }
    // outside the field (e.g. √3 − √3 + 2): numeric, tight relative tolerance
    return closeC(evalNumeric(node), want.toComplex(), 1e-12);
  }
  if (f.t === 'approx') {
    const v = Rat.parse(decToFraction(f.v));
    const tol = Rat.parse(decToFraction(f.tol));
    const exact = evalExact(node);
    if (exact && exact.isRational()) return exact.a.sub(v).abs().cmp(tol) <= 0;
    const x = evalNumeric(node);
    return (
      Number.isFinite(x[0]) && Math.abs(x[1]) < 1e-12 && Math.abs(x[0] - v.toNumber()) <= tol.toNumber() * (1 + 1e-12)
    );
  }
  return false;
}

function decToFraction(s: string): string {
  const neg = s.startsWith('-');
  const [i, f = ''] = s.replace('-', '').split('.');
  const n = BigInt(i + f);
  const d = 10n ** BigInt(f.length);
  return `${neg ? '-' : ''}${n}/${d}`;
}

/** Split "{a, b; c}" / "a، b" at top-level separators. */
export function splitList(raw: string): string[] {
  let s = raw.trim();
  if ((s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'))) s = s.slice(1, -1);
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (depth === 0 && (ch === ',' || ch === ';' || ch === '،' || ch === '؛')) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}

/**
 * Assess the typed text of one field against a form. For a tuple, `index` names the item; set and multiset take the
 * whole list in one field. Never throws.
 */
export function assessField(f: Form, typed: string, index = 0): FieldResult {
  try {
    if (f.t === 'choice') {
      // the typed value is the chosen option's index
      const s = typed.trim();
      if (!/^\d$/.test(s) || Number(s) >= f.options.length) return 'malformed';
      return Number(s) === f.k ? 'correct' : 'incorrect';
    }
    if (f.t === 'tuple') return assessField(f.items[index], typed);
    if (f.t === 'set' || f.t === 'multiset') {
      const parts = splitList(typed);
      if (parts.some((p) => !p)) return 'malformed';
      const nodes = parts.map((p) => parse(p));
      if (f.t === 'set') {
        // set equality: every typed value is a solution and every solution was typed ({1, 1} = {1}; the stored items
        // are distinct, checked when the data is verified)
        const hit = nodes.map((n) => f.items.findIndex((it) => matchScalar(n, it)));
        return hit.every((j) => j >= 0) && f.items.every((_, k) => hit.includes(k)) ? 'correct' : 'incorrect';
      }
      if (nodes.length !== f.items.length) return 'incorrect';
      // multiset: match every typed value to a distinct expected value
      const used = new Set<number>();
      for (const n of nodes) {
        const j = f.items.findIndex((it, k) => !used.has(k) && matchScalar(n, it));
        if (j < 0) return 'incorrect';
        used.add(j);
      }
      return 'correct';
    }
    if (f.t === 'expr') return matchExpr(parse(typed, f.vars), f) ? 'correct' : 'incorrect';
    return matchScalar(parse(typed), f) ? 'correct' : 'incorrect';
  } catch (e) {
    if (e instanceof ParseError || e instanceof RangeError) return 'malformed';
    return 'malformed';
  }
}

function matchExpr(got: Node, f: Extract<Form, { t: 'expr' }>): boolean {
  const want = parse(f.v, f.vars);
  if (f.vars.length === 1) {
    const r = compareRational(got, want, f.vars[0]);
    if (r) return r === 'exact-equal';
  }
  // numeric rule: 9 fixed points per variable inside the domain, relative tolerance 1e-9; points where the expected
  // expression is undefined are skipped; at least 5 must be compared
  const [lo, hi] = f.domain ?? [0.3, 2.7];
  const pts = samplePoints(lo, hi);
  let compared = 0;
  for (let j = 0; j < pts.length; j++) {
    const env: Record<string, number> = {};
    f.vars.forEach((v, k) => (env[v] = pts[(j + 3 * k) % pts.length]));
    const w = evalNumeric(want, env);
    if (!w.every(Number.isFinite)) continue;
    if (!closeC(evalNumeric(got, env), w, 1e-9)) return false;
    compared++;
  }
  return compared >= 5;
}

/** Display text the parser reads back to an equal answer (shown after checking, used by the round-trip test). */
export function formText(f: Form): string[] {
  if (f.t === 'num') return [numOf(f).toText()];
  if (f.t === 'choice') return [choiceText(f, f.k)];
  if (f.t === 'approx') return [f.v];
  if (f.t === 'expr') return [f.v];
  if (f.t === 'tuple') return f.items.map((x) => formText(x)[0]);
  return [`{${f.items.map((x) => formText(x)[0]).join(', ')}}`];
}

/** LaTeX of the expected answer. */
export function formTex(f: Form): string {
  if (f.t === 'num') return numOf(f).tex();
  if (f.t === 'choice') return `\\mathrm{(${CHOICE_LETTERS[f.k]})}\\; ${f.options[f.k].tex}`;
  if (f.t === 'approx') return `\\approx ${f.v}`;
  if (f.t === 'expr') return exprTex(parse(f.v, f.vars));
  const inner = f.items.map(formTex).join(',\\ ');
  return f.t === 'tuple' ? `\\left(${inner}\\right)` : `\\left\\{${inner}\\right\\}`;
}

/** "(B) O(n)": the letter and plain text of option i. */
export const choiceText = (f: Extract<Form, { t: 'choice' }>, i: number) =>
  `(${CHOICE_LETTERS[i]}) ${f.options[i].text}`;

const PREC: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 3 };
/** LaTeX of a parsed expression (preview of what the learner typed, and of expected expressions). */
export function exprTex(n: Node, parent = 0): string {
  switch (n.k) {
    case 'num':
      return n.v.tex();
    case 'var':
      return n.name;
    case 'const':
      return n.name === 'pi' ? '\\pi' : n.name;
    case 'neg':
      return wrap(`-${exprTex(n.a, 2)}`, parent > 1);
    case 'fn': {
      const a = n.args.map((x) => exprTex(x));
      if (n.name === 'sqrt') return `\\sqrt{${a[0]}}`;
      if (n.name === 'abs') return `\\left|${a[0]}\\right|`;
      if (n.name === 'log' && a.length === 2) return `\\log_{${a[1]}}\\left(${a[0]}\\right)`;
      if (n.name === 'exp') return `e^{${a[0]}}`;
      return `\\${n.name}\\left(${a[0]}\\right)`;
    }
    case 'bin': {
      const p = PREC[n.op];
      if (n.op === '/') return `\\frac{${exprTex(n.a)}}{${exprTex(n.b)}}`;
      if (n.op === '^') return `{${exprTex(n.a, 4)}}^{${exprTex(n.b)}}`;
      const op = n.op === '*' ? (n.b.k === 'num' ? ' \\cdot ' : ' ') : ` ${n.op} `;
      return wrap(`${exprTex(n.a, p)}${op}${exprTex(n.b, n.op === '-' ? p + 1 : p)}`, p < parent);
    }
  }
}
const wrap = (s: string, yes: boolean) => (yes ? `\\left(${s}\\right)` : s);
