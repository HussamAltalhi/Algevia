// Set operations tool (E08): reads a set expression, evaluates it with the set engine of category C34 and names the regions
// of the Venn diagram. The engine works on {1, …, u}; here element number k of the universal set stands for k.
import { evalSet, exprTex, type SetExpr } from '../engines/math/m32/setops.ts';
import type { Bi } from '../learn/types.ts';
import { bad, latinDigits, ok, ratOf, say, type Read, type Reader } from './read.ts';

export type Name = 'A' | 'B' | 'C';
export const NAMES: readonly Name[] = ['A', 'B', 'C'];
export const MAX_ELEMENTS = 40;
const MAX_TEXT = 1000;
const MAX_EXPR = 200;
const MAX_DEPTH = 30;

// ---------------------------------------------------------------- elements
const order = (a: string, b: string) => {
  const [x, y] = [ratOf(a), ratOf(b)];
  if (x && y) return x.cmp(y);
  return x ? -1 : y ? 1 : a < b ? -1 : a > b ? 1 : 0;
};
const sortSet = (xs: Iterable<string>) => [...new Set(xs)].sort(order);
/** Numbers and short words, in any order, with or without braces. Equal numbers (2, 4/2, 2.0) are one element. */
export const elementList: Reader<string[]> = (text) => {
  if (text.length >= MAX_TEXT) return bad('labs.err.long', { n: MAX_TEXT - 1 });
  const parts = latinDigits(text)
    .replace(/^\s*\{([^{}]*)\}\s*$/, '$1')
    .replace(/^\s*∅\s*$/, '')
    .split(/[\s,;،؛]+/)
    .filter(Boolean);
  const out: string[] = [];
  for (const x of parts) {
    const v = ratOf(x);
    if (!v && !/^[\p{L}\p{M}\p{N}_]{1,12}$/u.test(x))
      return say(
        `“${x.slice(0, 20)}” cannot be an element. Use numbers or words of up to 12 letters and digits.`,
        `لا يصلح «${x.slice(0, 20)}» عنصرًا. استعمل أعدادًا أو كلمات لا تزيد على 12 حرفًا ورقمًا.`,
      );
    out.push(v ? v.toString() : x);
  }
  const set = sortSet(out);
  return set.length > MAX_ELEMENTS
    ? say(`At most ${MAX_ELEMENTS} different elements.`, `الحد الأقصى ${MAX_ELEMENTS} عنصرًا مختلفًا.`)
    : ok(set);
};

// ---------------------------------------------------------------- expressions
type Op = 'union' | 'inter' | 'diff' | 'sym';
type Tok = { t: 'set'; v: string } | { t: 'op'; v: Op } | { t: 'pre' | 'post' | 'open' | 'close' };
const SIGNS: Record<string, Tok> = {
  '∪': { t: 'op', v: 'union' },
  '|': { t: 'op', v: 'union' },
  '∩': { t: 'op', v: 'inter' },
  '&': { t: 'op', v: 'inter' },
  '\\': { t: 'op', v: 'diff' },
  '∖': { t: 'op', v: 'diff' },
  '-': { t: 'op', v: 'diff' },
  '△': { t: 'op', v: 'sym' },
  '∆': { t: 'op', v: 'sym' },
  Δ: { t: 'op', v: 'sym' },
  '⊕': { t: 'op', v: 'sym' },
  "'": { t: 'post' },
  '′': { t: 'post' },
  '’': { t: 'post' },
  '!': { t: 'pre' },
  '~': { t: 'pre' },
  '¬': { t: 'pre' },
  '(': { t: 'open' },
  ')': { t: 'close' },
  '[': { t: 'open' },
  ']': { t: 'close' },
  '∅': { t: 'set', v: '\\varnothing' },
};
const WORDS: Record<string, Tok> = {
  a: { t: 'set', v: 'A' },
  b: { t: 'set', v: 'B' },
  c: { t: 'set', v: 'C' },
  u: { t: 'set', v: 'U' },
  empty: { t: 'set', v: '\\varnothing' },
  union: { t: 'op', v: 'union' },
  or: { t: 'op', v: 'union' },
  intersection: { t: 'op', v: 'inter' },
  intersect: { t: 'op', v: 'inter' },
  inter: { t: 'op', v: 'inter' },
  and: { t: 'op', v: 'inter' },
  minus: { t: 'op', v: 'diff' },
  difference: { t: 'op', v: 'diff' },
  diff: { t: 'op', v: 'diff' },
  without: { t: 'op', v: 'diff' },
  symdiff: { t: 'op', v: 'sym' },
  xor: { t: 'op', v: 'sym' },
  not: { t: 'pre' },
  complement: { t: 'pre' },
  comp: { t: 'pre' },
  اتحاد: { t: 'op', v: 'union' },
  تقاطع: { t: 'op', v: 'inter' },
  فرق: { t: 'op', v: 'diff' },
  متممة: { t: 'pre' },
};
function tokens(text: string): Read<Tok[]> {
  const s = latinDigits(text);
  const out: Tok[] = [];
  for (let i = 0; i < s.length;) {
    if (/\s/.test(s[i])) {
      i++;
      continue;
    }
    const comp = /^\^\s*(c|C|\{c\}|\{C\})/.exec(s.slice(i));
    if (comp) {
      out.push({ t: 'post' });
      i += comp[0].length;
      continue;
    }
    const word = /^\p{L}+/u.exec(s.slice(i))?.[0];
    const key = word?.toLowerCase().replace(/^ال/, '');
    const tok = SIGNS[s[i]] ?? (key && Object.hasOwn(WORDS, key) ? WORDS[key] : undefined);
    if (!tok) {
      const x = (word ?? s[i]).slice(0, 20);
      return say(
        `“${x}” is not known here. Use A, B, C, U, the operations and brackets.`,
        `«${x}» غير معروف هنا. استعمل A وB وC وU والعمليات والأقواس.`,
      );
    }
    out.push(tok);
    i += SIGNS[s[i]] ? 1 : word!.length;
  }
  return ok(out);
}
class Wrong extends Error {
  readonly problem: Bi;
  constructor(en: string, ar: string) {
    super(en);
    this.problem = { en, ar };
  }
}
/** U and ∅ are leaves of their own; the engine looks every leaf up by its name. */
const leaf = (v: string) => ({ s: v }) as unknown as SetExpr;
export const leafName = (e: SetExpr): string | null => ('s' in e ? e.s : null);

/** A′ binds first, then ∩; ∪, ∖ and △ follow from left to right. */
export const setExpr: Reader<SetExpr> = (text) => {
  if (text.length > MAX_EXPR) return bad('labs.err.long', { n: MAX_EXPR });
  const read = tokens(text);
  if (!read.ok) return read;
  const ts = read.value;
  if (!ts.length) return say('Write an expression such as A ∪ B.', 'اكتب تعبيرًا مثل \u2066A ∪ B\u2069.');
  let p = 0;
  let depth = 0;
  const op = () => {
    const t = ts[p];
    return t?.t === 'op' ? t.v : null;
  };
  const expr = (): SetExpr => {
    if (++depth > MAX_DEPTH)
      throw new Wrong(`At most ${MAX_DEPTH} levels of brackets.`, `الحد الأقصى ${MAX_DEPTH} مستوى من الأقواس.`);
    let a = meet();
    for (let o = op(); o && o !== 'inter'; o = op()) {
      p++;
      a = { op: o, a, b: meet() };
    }
    depth--;
    return a;
  };
  const meet = (): SetExpr => {
    let a = part();
    while (op() === 'inter') {
      p++;
      a = { op: 'inter', a, b: part() };
    }
    return a;
  };
  const part = (): SetExpr => {
    let nots = 0;
    while (ts[p]?.t === 'pre') {
      nots++;
      p++;
    }
    const t = ts[p++];
    if (!t) throw new Wrong('A set is missing at the end.', 'تنقص مجموعة في نهاية التعبير.');
    if (t.t !== 'set' && t.t !== 'open')
      throw new Wrong(
        `A set is expected at part ${p} of the expression.`,
        `يجب أن يكون الجزء رقم ${p} من التعبير مجموعة.`,
      );
    let a = t.t === 'set' ? leaf(t.v) : expr();
    if (t.t === 'open') {
      if (ts[p]?.t !== 'close') throw new Wrong('A closing bracket is missing.', 'ينقص قوس إغلاق.');
      p++;
    }
    while (ts[p]?.t === 'post') {
      p++;
      a = { op: 'comp', a };
    }
    for (; nots; nots--) a = { op: 'comp', a };
    return a;
  };
  try {
    const e = expr();
    if (p < ts.length)
      throw new Wrong(
        ts[p].t === 'close'
          ? 'There is a closing bracket too many.'
          : `An operation is missing before part ${p + 1} of the expression.`,
        ts[p].t === 'close' ? 'يوجد قوس إغلاق زائد.' : `تنقص عملية قبل الجزء رقم ${p + 1} من التعبير.`,
      );
    return ok(e);
  } catch (e) {
    if (e instanceof Wrong) return { ok: false, problem: { say: e.problem } };
    throw e;
  }
};
/** An empty field is allowed: null. */
export const optional =
  <T>(read: Reader<T>): Reader<T | null> =>
  (text) =>
    text.trim() ? read(text) : ok(null);

export function names(e: SetExpr, acc = new Set<string>()): Set<string> {
  if ('s' in e) acc.add(e.s);
  else {
    names(e.a, acc);
    if (e.op !== 'comp') names(e.b, acc);
  }
  return acc;
}
export const usesUniverse = (e: SetExpr): boolean =>
  's' in e ? leafName(e) === 'U' : e.op === 'comp' || usesUniverse(e.a) || usesUniverse(e.b);

// ---------------------------------------------------------------- evaluation
type Lookup = Parameters<typeof evalSet>[1];
const evaluate = (e: SetExpr, sets: Record<Name, number[]>, u: number) =>
  evalSet(e, { ...sets, U: Array.from({ length: u }, (_, i) => i + 1), '\\varnothing': [] } as unknown as Lookup, u);

export interface Given {
  A: string[];
  B: string[];
  C: string[];
  /** null: the elements of A, B and C together */
  U: string[] | null;
}
export interface SetStep {
  e: SetExpr;
  tex: string;
  value: string[];
}
export const universeOf = (g: Given) => g.U ?? sortSet([...g.A, ...g.B, ...g.C]);
/** The elements of A, B and C that a given universal set lacks. */
export const outsideU = (g: Given) => (g.U ? sortSet([...g.A, ...g.B, ...g.C]).filter((x) => !g.U!.includes(x)) : []);
const indexed = (g: Given, u: string[]) => {
  const at = new Map(u.map((x, i) => [x, i + 1]));
  const of = (xs: string[]) => xs.map((x) => at.get(x)!).sort((a, b) => a - b);
  return { A: of(g.A), B: of(g.B), C: of(g.C) };
};
/** Every compound part once, operands first; the last step is the whole expression. */
export function solveSets(e: SetExpr, g: Given): { result: string[]; steps: SetStep[] } {
  if (outsideU(g).length) throw new RangeError('solveSets: element outside the universal set');
  const u = universeOf(g);
  const sets = indexed(g, u);
  const value = (x: SetExpr) => evaluate(x, sets, u.length).map((k) => u[k - 1]);
  const steps: SetStep[] = [];
  const walk = (x: SetExpr) => {
    if ('s' in x) return;
    walk(x.a);
    if (x.op !== 'comp') walk(x.b);
    const tex = exprTex(x);
    if (!steps.some((s) => s.tex === tex)) steps.push({ e: x, tex, value: value(x) });
  };
  walk(e);
  return { result: value(e), steps };
}

// ---------------------------------------------------------------- regions of the Venn diagram
/** Region r of 0 … 7: bit 0 is A, bit 1 is B, bit 2 is C; 0 lies outside of all. */
const ALL = Array.from({ length: 8 }, (_, r) => r);
/** The regions that belong to the expression, whatever the sets contain. */
export function regionsOf(e: SetExpr): number[] {
  const of = (bit: number) => ALL.filter((r) => r & (1 << bit)).map((r) => r + 1);
  return evaluate(e, { A: of(0), B: of(1), C: of(2) }, 8).map((k) => k - 1);
}
export const regionOfElement = (g: Given, x: string) =>
  NAMES.reduce((r, n, i) => r | (g[n].includes(x) ? 1 << i : 0), 0);
/** Regions in which two expressions differ: none means that they are equal for all sets. */
export function differ(a: SetExpr, b: SetExpr): number[] {
  const [x, y] = [regionsOf(a), regionsOf(b)];
  return ALL.filter((r) => x.includes(r) !== y.includes(r));
}
export function regionText(r: number, shown: readonly Name[]): Bi {
  const inside = shown.filter((n) => r & (1 << NAMES.indexOf(n)));
  const outside = shown.filter((n) => !inside.includes(n));
  const list = (xs: Name[], and: string) => xs.join(and);
  if (!inside.length)
    return shown.length === 1
      ? { en: `outside ${shown[0]}`, ar: `خارج ${shown[0]}` }
      : { en: `outside ${list(outside, ' and ')}`, ar: `خارج ${list(outside, ' و')}` };
  if (!outside.length) return { en: `in ${list(inside, ' and ')}`, ar: `في ${list(inside, ' و')}` };
  return {
    en: `in ${list(inside, ' and ')}, not in ${list(outside, ' or ')}`,
    ar: `في ${list(inside, ' و')} وليس في ${list(outside, ' ولا في ')}`,
  };
}
export { exprTex, type SetExpr };
