// Algevia 3.5 Release P (D-78): CS26 formal languages — regular expressions, context-free grammars and the Chomsky
// hierarchy (no proofs are asked). Alphabet {a, b}; regular expressions use concatenation, | (union), * (star),
// + (one or more), ? (optional) and parentheses, read by our own parser (never the JavaScript RegExp engine). Levels:
//   L1 which strings a regular expression matches (multiple selection);
//   L2 how many strings of length n it matches (number);
//   L3 the leftmost derivation of w in an unambiguous grammar (nine textbook grammars, productions numbered): the
//      sentential form after k steps (token), or the derivation's sentential forms in order (order form);
//   L4 which strings a grammar in Chomsky normal form generates (multiple selection; CYK);
//   L5 the class of four textbook languages — regular, context-free but not regular, not context-free (matching),
//      or the Chomsky type (0–3) that the form of a grammar's productions satisfies (choice).
// verify() re-derives by another route: regular expressions by Brzozowski derivatives (the generator uses sets of
// end positions), derivations by counting parse trees (a span-based dynamic programme) and rebuilding the unique
// tree, CNF membership by enumerating every leftmost derivation up to the longest option (the generator uses CYK),
// language classes by testing each regular witness expression against the language's own membership test and by
// Myhill–Nerode signatures for the others, and grammar types by a second classifier on the rule strings.
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import type { Form } from '../../../learning/forms.ts';
import { runChecks, type CategoryEngine, type Draft } from '../../math/common.ts';
import { choice, optionsTex, value } from '../common.ts';
import { listTex, matchAnswer, multiAnswer, orderAnswer, tokAnswer, type ChoiceOption } from '../forms.ts';

export type LangKind =
  'regexMatch' | 'regexCount' | 'derivation' | 'derivationOrder' | 'cfgMember' | 'languageClass' | 'grammarType';
export interface LangData {
  kind: LangKind;
  /** a regular expression (ASCII: a, b, |, *, +, ?, parentheses) */
  regex?: string;
  /** the strings shown as options ('' is ε) */
  words?: string[];
  /** regexCount: the length */
  len?: number;
  /** derivation: grammar G1–G9, the word and the step */
  grammar?: string;
  w?: string;
  k?: number;
  /** cfgMember / grammarType: productions [left side, right side] ('' is ε) */
  rules?: [string, string][];
  /** derivationOrder: the sentential forms in the order shown */
  shown?: string[];
  /** languageClass: language ids, in the order shown */
  langs?: string[];
}
const LEVELS: Record<Difficulty, LangKind[]> = {
  1: ['regexMatch'],
  2: ['regexCount'],
  3: ['derivation', 'derivationOrder'],
  4: ['cfgMember'],
  5: ['languageClass', 'grammarType'],
};
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const arr = (lines: string[]) => `\\begin{array}{l}${lines.join(' \\\\ ')}\\end{array}`;
export const wordTex = (w: string) => (w ? `\\mathtt{${w}}` : '\\varepsilon');
const wordText = (w: string) => w || 'ε';
const byLenLex = (a: string, b: string) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
/** every string over {a, b} of length lo..hi, shortest first, then alphabetical */
const allWords = (lo: number, hi: number) => {
  const out: string[] = [];
  for (let n = lo; n <= hi; n++)
    for (let m = 0; m < 1 << n; m++)
      out.push(
        range(n)
          .map((i) => ((m >> (n - 1 - i)) & 1 ? 'b' : 'a'))
          .join(''),
      );
  return out;
};
const chunks = <T>(xs: T[], k: number) => range(Math.ceil(xs.length / k)).map((i) => xs.slice(i * k, i * k + k));

// ---------------------------------------------------------------- regular expressions
export type Re =
  | { t: 'sym'; c: string }
  | { t: 'cat'; a: Re; b: Re }
  | { t: 'alt'; a: Re; b: Re }
  | { t: 'star' | 'plus' | 'opt'; a: Re }
  | { t: 'eps' }
  | { t: 'none' };
/** Recursive descent: alt := cat ('|' cat)*; cat := post+; post := atom ('*' | '+' | '?')*; atom := a | b | (alt). */
export function parseRe(s: string): Re {
  let i = 0;
  const alt = (): Re => {
    let r = cat();
    while (s[i] === '|') {
      i++;
      r = { t: 'alt', a: r, b: cat() };
    }
    return r;
  };
  const cat = (): Re => {
    let r = post();
    while (i < s.length && s[i] !== '|' && s[i] !== ')') r = { t: 'cat', a: r, b: post() };
    return r;
  };
  const post = (): Re => {
    let r = atom();
    while (s[i] === '*' || s[i] === '+' || s[i] === '?') {
      r = { t: s[i] === '*' ? 'star' : s[i] === '+' ? 'plus' : 'opt', a: r };
      i++;
    }
    return r;
  };
  const atom = (): Re => {
    const c = s[i++];
    if (c === 'a' || c === 'b') return { t: 'sym', c };
    if (c === '(') {
      const r = alt();
      if (s[i++] !== ')') throw new Error('missing )');
      return r;
    }
    throw new Error(`unexpected ${c}`);
  };
  const r = alt();
  if (i !== s.length) throw new Error('trailing input');
  return r;
}
/** Matching by sets of end positions: every j such that r matches w[i..j). */
function ends(r: Re, w: string, i: number): Set<number> {
  switch (r.t) {
    case 'sym':
      return new Set(w[i] === r.c ? [i + 1] : []);
    case 'eps':
      return new Set([i]);
    case 'none':
      return new Set();
    case 'cat': {
      const out = new Set<number>();
      for (const j of ends(r.a, w, i)) for (const k of ends(r.b, w, j)) out.add(k);
      return out;
    }
    case 'alt':
      return new Set([...ends(r.a, w, i), ...ends(r.b, w, i)]);
    case 'opt':
      return new Set([i, ...ends(r.a, w, i)]);
    case 'star':
    case 'plus': {
      const out = new Set<number>(r.t === 'star' ? [i] : []);
      const todo = [...ends(r.a, w, i)];
      while (todo.length) {
        const j = todo.pop() as number;
        if (out.has(j)) continue;
        out.add(j);
        todo.push(...ends(r.a, w, j));
      }
      return out;
    }
  }
}
export const matches = (r: Re, w: string) => ends(r, w, 0).has(w.length);

/** True when an alternation has a branch whose language (on every word up to length 5) lies inside another branch's,
 * as in a|a, b|b|a or b*|b: a valid but poor exercise, so the generator rejects it. */
function redundantAlt(r: Re): boolean {
  if (r.t === 'alt') {
    const branches: Re[] = [];
    const flat = (x: Re): void => {
      if (x.t === 'alt') {
        flat(x.a);
        flat(x.b);
      } else branches.push(x);
    };
    flat(r);
    const words = allWords(0, 5);
    const langs = branches.map((x) => words.filter((w) => matches(x, w)));
    for (let i = 0; i < langs.length; i++)
      for (let j = 0; j < langs.length; j++) if (i !== j && langs[i].every((w) => langs[j].includes(w))) return true;
    return branches.some(redundantAlt);
  }
  if (r.t === 'cat') return redundantAlt(r.a) || redundantAlt(r.b);
  if (r.t === 'star' || r.t === 'plus' || r.t === 'opt') return redundantAlt(r.a);
  return false;
}
const factors = (r: Re): Re[] => (r.t === 'cat' ? [...factors(r.a), ...factors(r.b)] : [r]);
/** The first split of w over the top-level factors (earliest end first). */
function split(r: Re, w: string): string[] | null {
  const fs = factors(r);
  const go = (f: number, i: number): string[] | null => {
    if (f === fs.length) return i === w.length ? [] : null;
    for (const j of [...ends(fs[f], w, i)].sort((x, y) => x - y)) {
      const rest = go(f + 1, j);
      if (rest) return [w.slice(i, j), ...rest];
    }
    return null;
  };
  return go(0, 0);
}
export const reTex = (s: string) =>
  [...s]
    .map((c) =>
      c === 'a' || c === 'b'
        ? `\\mathtt{${c}}`
        : c === '|'
          ? '\\mid '
          : c === '*'
            ? '^{*}'
            : c === '+'
              ? '^{+}'
              : c === '?'
                ? '^{?}'
                : c,
    )
    .join('');
const PREC = { alt: 1, cat: 2, star: 3, plus: 3, opt: 3, sym: 4, eps: 4, none: 4 } as const;
function printRe(r: Re, ctx = 0): string {
  let s: string;
  if (r.t === 'sym') s = r.c;
  else if (r.t === 'cat') s = printRe(r.a, 2) + printRe(r.b, 2);
  else if (r.t === 'alt') s = `${printRe(r.a, 1)}|${printRe(r.b, 1)}`;
  else if (r.t === 'star' || r.t === 'plus' || r.t === 'opt')
    s = printRe(r.a, 4) + (r.t === 'star' ? '*' : r.t === 'plus' ? '+' : '?');
  else throw new Error('not printable');
  return PREC[r.t] < ctx ? `(${s})` : s;
}
function randomRe(rng: Rng, d: number): Re {
  const x = d <= 0 ? 0 : rng.int(0, 9);
  if (x <= 1) return { t: 'sym', c: rng.pick(['a', 'b']) };
  if (x <= 5) return { t: 'cat', a: randomRe(rng, d - 1), b: randomRe(rng, d - 1) };
  if (x <= 7) return { t: 'alt', a: randomRe(rng, d - 1), b: randomRe(rng, d - 1) };
  const a = randomRe(rng, d - 1);
  if (a.t === 'star' || a.t === 'plus' || a.t === 'opt') return a;
  return { t: x === 8 ? 'star' : rng.pick(['plus', 'opt'] as const), a };
}

// Brzozowski derivatives (verify)
const nullable = (r: Re): boolean =>
  r.t === 'eps' || r.t === 'star' || r.t === 'opt'
    ? true
    : r.t === 'sym' || r.t === 'none'
      ? false
      : r.t === 'cat'
        ? nullable(r.a) && nullable(r.b)
        : r.t === 'alt'
          ? nullable(r.a) || nullable(r.b)
          : nullable(r.a);
const NONE: Re = { t: 'none' };
const EPS: Re = { t: 'eps' };
const mkCat = (a: Re, b: Re): Re => (a.t === 'none' || b.t === 'none' ? NONE : a.t === 'eps' ? b : { t: 'cat', a, b });
const mkAlt = (a: Re, b: Re): Re => (a.t === 'none' ? b : b.t === 'none' ? a : { t: 'alt', a, b });
function deriv(r: Re, c: string): Re {
  switch (r.t) {
    case 'sym':
      return r.c === c ? EPS : NONE;
    case 'eps':
    case 'none':
      return NONE;
    case 'cat':
      return mkAlt(mkCat(deriv(r.a, c), r.b), nullable(r.a) ? deriv(r.b, c) : NONE);
    case 'alt':
      return mkAlt(deriv(r.a, c), deriv(r.b, c));
    case 'opt':
      return deriv(r.a, c);
    case 'star':
    case 'plus':
      return mkCat(deriv(r.a, c), { t: 'star', a: r.a });
  }
}
export const derivMatch = (r: Re, w: string) => nullable([...w].reduce(deriv, r));

// ---------------------------------------------------------------- grammars
/** Unambiguous textbook grammars without ε-productions or unit cycles; uppercase letters are nonterminals. */
export const GRAMMARS: Record<string, [string, string][]> = {
  G1: [
    ['S', 'aSb'],
    ['S', 'ab'],
  ],
  G2: [
    ['S', 'aSa'],
    ['S', 'bSb'],
    ['S', 'aa'],
    ['S', 'bb'],
    ['S', 'a'],
    ['S', 'b'],
  ],
  G3: [
    ['S', 'TS'],
    ['S', 'T'],
    ['T', 'aSb'],
    ['T', 'ab'],
  ],
  G4: [
    ['E', 'E+T'],
    ['E', 'T'],
    ['T', 'T*F'],
    ['T', 'F'],
    ['F', '(E)'],
    ['F', 'x'],
  ],
  G5: [
    ['S', 'aSc'],
    ['S', 'aTc'],
    ['T', 'bT'],
    ['T', 'b'],
  ],
  G6: [
    ['S', 'aSbb'],
    ['S', 'abb'],
  ],
  G7: [
    ['S', 'aS'],
    ['S', 'T'],
    ['T', 'aTb'],
    ['T', 'ab'],
  ],
  G8: [
    ['S', 'TU'],
    ['T', 'aT'],
    ['T', 'a'],
    ['U', 'bU'],
    ['U', 'b'],
  ],
  G9: [
    ['S', 'aS'],
    ['S', 'bS'],
    ['S', 'a'],
  ],
};
const isNT = (c: string) => c >= 'A' && c <= 'Z';
const ruleTex = (l: string, r: string) => `\\mathtt{${l}} \\to ${wordTex(r)}`;
function grammarTex(rules: [string, string][], numbered: boolean): string {
  const ts = rules.map(([l, r], i) => `${numbered ? `(${i + 1})\\ ` : ''}${ruleTex(l, r)}`);
  return `\\begin{array}{ll}${chunks(ts, 2)
    .map((c) => c.join(' & '))
    .join(' \\\\ ')}\\end{array}`;
}
/** Random parse tree: [rule index, children…]; terminals are not stored. */
type Tree = { r: number; kids: Tree[] };
function shortest(rules: [string, string][]): Record<string, number> {
  // the rule that finishes a nonterminal with the lowest tree height
  const h: Record<string, number> = {};
  const best: Record<string, number> = {};
  for (let pass = 0; pass < 10; pass++)
    rules.forEach(([l, r], i) => {
      const nts = [...r].filter(isNT);
      if (nts.some((x) => h[x] === undefined)) return;
      const ht = 1 + Math.max(0, ...nts.map((x) => h[x]));
      if (h[l] === undefined || ht < h[l]) {
        h[l] = ht;
        best[l] = i;
      }
    });
  return best;
}
function randomTree(rng: Rng, rules: [string, string][], x: string, depth: number, fin: Record<string, number>): Tree {
  const opts = range(rules.length).filter((i) => rules[i][0] === x);
  const r = depth <= 0 ? fin[x] : rng.pick(opts);
  return { r, kids: [...rules[r][1]].filter(isNT).map((y) => randomTree(rng, rules, y, depth - 1, fin)) };
}
/** The leftmost derivation of a tree: the sentential forms and the rule used at each step. */
function leftmost(rules: [string, string][], t: Tree): { forms: string[]; used: number[] } {
  type Sym = string | Tree;
  let form: Sym[] = [t];
  const show = (f: Sym[]) => f.map((s) => (typeof s === 'string' ? s : rules[s.r][0])).join('');
  const forms = [show(form)];
  const used: number[] = [];
  for (;;) {
    const i = form.findIndex((s) => typeof s !== 'string');
    if (i < 0) break;
    const node = form[i] as Tree;
    let k = 0;
    const rep: Sym[] = [...rules[node.r][1]].map((c) => (isNT(c) ? node.kids[k++] : c));
    form = [...form.slice(0, i), ...rep, ...form.slice(i + 1)];
    used.push(node.r);
    forms.push(show(form));
  }
  return { forms, used };
}
/** Leftmost derivations of w by search (pruned: no ε-rules, so a form is never longer than w). Up to 2 found. */
function searchDerivations(rules: [string, string][], w: string): { forms: string[]; used: number[] }[] {
  const found: { forms: string[]; used: number[] }[] = [];
  const go = (form: string, forms: string[], used: number[]) => {
    if (found.length > 1 || form.length > w.length) return;
    const i = [...form].findIndex(isNT);
    if (i < 0) {
      if (form === w) found.push({ forms, used });
      return;
    }
    if (form.slice(0, i) !== w.slice(0, i)) return;
    rules.forEach(([l, r], k) => {
      if (l !== form[i]) return;
      const next = form.slice(0, i) + r + form.slice(i + 1);
      go(next, [...forms, next], [...used, k]);
    });
  };
  go(rules[0][0], [rules[0][0]], []);
  return found;
}
/** Parse trees of w by spans (verify): count(X, i, j) and one tree when the count is 1. */
function parseTrees(rules: [string, string][], w: string) {
  const memo = new Map<string, number>();
  const count = (x: string, i: number, j: number): number => {
    const key = `${x}|${i}|${j}`;
    if (memo.has(key)) return memo.get(key) as number;
    let total = 0;
    rules.forEach(([l, r]) => {
      if (l === x) total += seq(r, 0, i, j);
    });
    memo.set(key, total);
    return total;
  };
  const seq = (r: string, p: number, i: number, j: number): number => {
    if (p === r.length) return i === j ? 1 : 0;
    const c = r[p];
    if (!isNT(c)) return w[i] === c && i < j ? seq(r, p + 1, i + 1, j) : 0;
    let s = 0;
    for (let m = i + 1; m <= j - (r.length - p - 1); m++) {
      const a = count(c, i, m);
      if (a) s += a * seq(r, p + 1, m, j);
    }
    return s;
  };
  const build = (x: string, i: number, j: number): Tree => {
    for (let k = 0; k < rules.length; k++) {
      const [l, r] = rules[k];
      if (l !== x || !seq(r, 0, i, j)) continue;
      const kids: Tree[] = [];
      const place = (p: number, a: number): boolean => {
        if (p === r.length) return a === j;
        if (!isNT(r[p])) return w[a] === r[p] && place(p + 1, a + 1);
        for (let m = a + 1; m <= j; m++)
          if (count(r[p], a, m) && seq(r, p + 1, m, j)) {
            kids.push(build(r[p], a, m));
            return place(p + 1, m);
          }
        return false;
      };
      place(0, i);
      return { r: k, kids };
    }
    throw new Error('no tree');
  };
  const n = count(rules[0][0], 0, w.length);
  return { n, tree: n === 1 ? build(rules[0][0], 0, w.length) : null };
}

// CNF (L4)
const NTS = ['S', 'T', 'U'];
function cyk(rules: [string, string][], w: string): string[] {
  const n = w.length;
  const V: string[][][] = range(n).map(() => range(n + 1).map(() => []));
  for (let i = 0; i < n; i++) V[i][i + 1] = NTS.filter((x) => rules.some(([l, r]) => l === x && r === w[i]));
  for (let len = 2; len <= n; len++)
    for (let i = 0; i + len <= n; i++) {
      const j = i + len;
      V[i][j] = NTS.filter((x) =>
        rules.some(
          ([l, r]) =>
            l === x &&
            r.length === 2 &&
            range(len - 1).some((d) => V[i][i + d + 1].includes(r[0]) && V[i + d + 1][j].includes(r[1])),
        ),
      );
    }
  return V[0][n];
}
const cnfTex = (rules: [string, string][]) =>
  `\\begin{array}{l}${NTS.filter((x) => rules.some((r) => r[0] === x))
    .map(
      (x) =>
        `\\mathtt{${x}} \\to ${rules
          .filter((r) => r[0] === x)
          .map((r) => `\\mathtt{${r[1]}}`)
          .join(' \\mid ')}`,
    )
    .join(' \\\\ ')}\\end{array}`;
const ntSetTex = (xs: string[]) => (xs.length ? `\\{${xs.map((x) => `\\mathtt{${x}}`).join(',')}\\}` : '\\varnothing');
/** Every string of length ≤ max that S derives, by leftmost expansion (CNF never shrinks a form). */
function enumerateCnf(rules: [string, string][], max: number): Set<string> {
  const out = new Set<string>();
  const seen = new Set<string>();
  const todo = ['S'];
  while (todo.length) {
    const f = todo.pop() as string;
    if (seen.has(f) || f.length > max) continue;
    seen.add(f);
    const i = [...f].findIndex(isNT);
    if (i < 0) {
      out.add(f);
      continue;
    }
    for (const [l, r] of rules) if (l === f[i]) todo.push(f.slice(0, i) + r + f.slice(i + 1));
  }
  return out;
}

// ---------------------------------------------------------------- the Chomsky hierarchy (L5)
interface Lang {
  tex: string;
  text: string;
  /** 0 regular, 1 context-free and not regular, 2 not context-free */
  cls: 0 | 1 | 2;
  witness: string;
  alpha: string;
  member: (w: string) => boolean;
  /** regular languages: an equivalent expression in the syntax above (checked against member) */
  re?: string;
}
const cnt = (w: string, c: string) => [...w].filter((x) => x === c).length;
const blocks = (w: string, letters: string) => {
  const m = new RegExp(`^${[...letters].map((c) => `(${c}*)`).join('')}$`).exec(w);
  return m ? m.slice(1).map((x) => x.length) : null;
};
const AB = '\\{\\mathtt{a},\\mathtt{b}\\}^{*}';
const isSquare = (n: number) => Number.isInteger(Math.sqrt(n));
export const LANGS: Record<string, Lang> = {
  R1: {
    tex: '\\{\\mathtt{a}^{n}\\mathtt{b}^{m} \\mid n, m \\ge 0\\}',
    text: '{a^n b^m | n, m ≥ 0}',
    cls: 0,
    witness: '\\mathtt{a}^{*}\\mathtt{b}^{*}',
    alpha: 'ab',
    member: (w) => !!blocks(w, 'ab'),
    re: 'a*b*',
  },
  R2: {
    tex: `\\{w \\in ${AB} \\mid |w|_{\\mathtt{a}} \\equiv 0 \\pmod{2}\\}`,
    text: '{w ∈ {a,b}* | #a(w) even}',
    cls: 0,
    witness: '(\\mathtt{b}^{*}\\mathtt{a}\\mathtt{b}^{*}\\mathtt{a})^{*}\\mathtt{b}^{*}',
    alpha: 'ab',
    member: (w) => cnt(w, 'a') % 2 === 0,
    re: '(b*ab*a)*b*',
  },
  R3: {
    tex: '\\{(\\mathtt{ab})^{n} \\mid n \\ge 0\\}',
    text: '{(ab)^n | n ≥ 0}',
    cls: 0,
    witness: '(\\mathtt{ab})^{*}',
    alpha: 'ab',
    member: (w) => /^(ab)*$/.test(w),
    re: '(ab)*',
  },
  R4: {
    tex: `\\{w\\mathtt{ab} \\mid w \\in ${AB}\\}`,
    text: '{wab | w ∈ {a,b}*}',
    cls: 0,
    witness: '(\\mathtt{a} \\mid \\mathtt{b})^{*}\\mathtt{ab}',
    alpha: 'ab',
    member: (w) => w.endsWith('ab'),
    re: '(a|b)*ab',
  },
  R5: {
    tex: '\\{\\mathtt{a}^{3n} \\mid n \\ge 0\\}',
    text: '{a^(3n) | n ≥ 0}',
    cls: 0,
    witness: '(\\mathtt{aaa})^{*}',
    alpha: 'a',
    member: (w) => /^a*$/.test(w) && w.length % 3 === 0,
    re: '(aaa)*',
  },
  R6: {
    tex: '\\{\\mathtt{a}^{n}\\mathtt{b}^{n} \\mid 0 \\le n \\le 3\\}',
    text: '{a^n b^n | 0 ≤ n ≤ 3}',
    cls: 0,
    witness: '\\varepsilon \\mid \\mathtt{ab} \\mid \\mathtt{aabb} \\mid \\mathtt{aaabbb}',
    alpha: 'ab',
    member: (w) => {
      const b = blocks(w, 'ab');
      return !!b && b[0] === b[1] && b[0] <= 3;
    },
    re: '(ab|aabb|aaabbb)?',
  },
  R7: {
    tex: '\\{\\mathtt{a}^{n}\\mathtt{b}^{m} \\mid n + m \\equiv 0 \\pmod{2}\\}',
    text: '{a^n b^m | n + m even}',
    cls: 0,
    witness: '(\\mathtt{aa})^{*}(\\mathtt{bb})^{*} \\mid \\mathtt{a}(\\mathtt{aa})^{*}\\mathtt{b}(\\mathtt{bb})^{*}',
    alpha: 'ab',
    member: (w) => !!blocks(w, 'ab') && w.length % 2 === 0,
    re: '(aa)*(bb)*|a(aa)*b(bb)*',
  },
  R8: {
    tex: '\\{\\mathtt{a}^{2n}\\mathtt{b}^{3m} \\mid n, m \\ge 0\\}',
    text: '{a^(2n) b^(3m) | n, m ≥ 0}',
    cls: 0,
    witness: '(\\mathtt{aa})^{*}(\\mathtt{bbb})^{*}',
    alpha: 'ab',
    member: (w) => {
      const b = blocks(w, 'ab');
      return !!b && b[0] % 2 === 0 && b[1] % 3 === 0;
    },
    re: '(aa)*(bbb)*',
  },
  R9: {
    tex: `\\{u\\mathtt{aba}v \\mid u, v \\in ${AB}\\}`,
    text: '{u aba v | u, v ∈ {a,b}*}',
    cls: 0,
    witness: '(\\mathtt{a} \\mid \\mathtt{b})^{*}\\mathtt{aba}(\\mathtt{a} \\mid \\mathtt{b})^{*}',
    alpha: 'ab',
    member: (w) => w.includes('aba'),
    re: '(a|b)*aba(a|b)*',
  },
  C1: {
    tex: '\\{\\mathtt{a}^{n}\\mathtt{b}^{n} \\mid n \\ge 0\\}',
    text: '{a^n b^n | n ≥ 0}',
    cls: 1,
    witness: 'S \\to \\mathtt{a}S\\mathtt{b} \\mid \\varepsilon',
    alpha: 'ab',
    member: (w) => {
      const b = blocks(w, 'ab');
      return !!b && b[0] === b[1];
    },
  },
  C2: {
    tex: '\\{\\mathtt{a}^{n}\\mathtt{b}^{2n} \\mid n \\ge 0\\}',
    text: '{a^n b^(2n) | n ≥ 0}',
    cls: 1,
    witness: 'S \\to \\mathtt{a}S\\mathtt{bb} \\mid \\varepsilon',
    alpha: 'ab',
    member: (w) => {
      const b = blocks(w, 'ab');
      return !!b && 2 * b[0] === b[1];
    },
  },
  C3: {
    tex: `\\{ww^{R} \\mid w \\in ${AB}\\}`,
    text: '{w w^R | w ∈ {a,b}*}',
    cls: 1,
    witness: 'S \\to \\mathtt{a}S\\mathtt{a} \\mid \\mathtt{b}S\\mathtt{b} \\mid \\varepsilon',
    alpha: 'ab',
    member: (w) => w.length % 2 === 0 && w === [...w].reverse().join(''),
  },
  C4: {
    tex: `\\{w \\in ${AB} \\mid |w|_{\\mathtt{a}} = |w|_{\\mathtt{b}}\\}`,
    text: '{w ∈ {a,b}* | #a(w) = #b(w)}',
    cls: 1,
    witness: 'S \\to \\mathtt{a}S\\mathtt{b}S \\mid \\mathtt{b}S\\mathtt{a}S \\mid \\varepsilon',
    alpha: 'ab',
    member: (w) => cnt(w, 'a') === cnt(w, 'b'),
  },
  C5: {
    tex: '\\{\\mathtt{a}^{n}\\mathtt{b}^{m} \\mid n \\le m\\}',
    text: '{a^n b^m | n ≤ m}',
    cls: 1,
    witness: 'S \\to \\mathtt{a}S\\mathtt{b} \\mid S\\mathtt{b} \\mid \\varepsilon',
    alpha: 'ab',
    member: (w) => {
      const b = blocks(w, 'ab');
      return !!b && b[0] <= b[1];
    },
  },
  C6: {
    tex: '\\{\\mathtt{a}^{n}\\mathtt{b}^{m}\\mathtt{c}^{n} \\mid n, m \\ge 0\\}',
    text: '{a^n b^m c^n | n, m ≥ 0}',
    cls: 1,
    witness: 'S \\to \\mathtt{a}S\\mathtt{c} \\mid T,\\ T \\to \\mathtt{b}T \\mid \\varepsilon',
    alpha: 'abc',
    member: (w) => {
      const b = blocks(w, 'abc');
      return !!b && b[0] === b[2];
    },
  },
  C7: {
    tex: '\\{\\mathtt{a}^{n}\\mathtt{b}^{m}\\mathtt{c}^{m}\\mathtt{d}^{n} \\mid n, m \\ge 0\\}',
    text: '{a^n b^m c^m d^n | n, m ≥ 0}',
    cls: 1,
    witness: 'S \\to \\mathtt{a}S\\mathtt{d} \\mid T,\\ T \\to \\mathtt{b}T\\mathtt{c} \\mid \\varepsilon',
    alpha: 'abcd',
    member: (w) => {
      const b = blocks(w, 'abcd');
      return !!b && b[0] === b[3] && b[1] === b[2];
    },
  },
  C8: {
    tex: `\\{w\\mathtt{c}w^{R} \\mid w \\in ${AB}\\}`,
    text: '{w c w^R | w ∈ {a,b}*}',
    cls: 1,
    witness: 'S \\to \\mathtt{a}S\\mathtt{a} \\mid \\mathtt{b}S\\mathtt{b} \\mid \\mathtt{c}',
    alpha: 'abc',
    member: (w) => {
      const p = w.split('c');
      return p.length === 2 && !/[^ab]/.test(p[0]) && p[1] === [...p[0]].reverse().join('');
    },
  },
  C9: {
    tex: '\\{\\mathtt{a}^{n}\\mathtt{b}^{m} \\mid n \\ne m\\}',
    text: '{a^n b^m | n ≠ m}',
    cls: 1,
    witness:
      'S \\to \\mathtt{a}S\\mathtt{b} \\mid A \\mid B,\\ A \\to \\mathtt{a}A \\mid \\mathtt{a},\\ B \\to \\mathtt{b}B \\mid \\mathtt{b}',
    alpha: 'ab',
    member: (w) => {
      const b = blocks(w, 'ab');
      return !!b && b[0] !== b[1];
    },
  },
  N1: {
    tex: '\\{\\mathtt{a}^{n}\\mathtt{b}^{n}\\mathtt{c}^{n} \\mid n \\ge 0\\}',
    text: '{a^n b^n c^n | n ≥ 0}',
    cls: 2,
    witness: '\\mathtt{a}^{p}\\mathtt{b}^{p}\\mathtt{c}^{p}',
    alpha: 'abc',
    member: (w) => {
      const b = blocks(w, 'abc');
      return !!b && b[0] === b[1] && b[1] === b[2];
    },
  },
  N2: {
    tex: `\\{ww \\mid w \\in ${AB}\\}`,
    text: '{w w | w ∈ {a,b}*}',
    cls: 2,
    witness: '\\mathtt{a}^{p}\\mathtt{b}^{p}\\mathtt{a}^{p}\\mathtt{b}^{p}',
    alpha: 'ab',
    member: (w) => w.length % 2 === 0 && w.slice(0, w.length / 2) === w.slice(w.length / 2),
  },
  N3: {
    tex: '\\{\\mathtt{a}^{n^{2}} \\mid n \\ge 0\\}',
    text: '{a^(n²) | n ≥ 0}',
    cls: 2,
    witness: '\\mathtt{a}^{p^{2}}',
    alpha: 'a',
    member: (w) => /^a*$/.test(w) && isSquare(w.length),
  },
  N5: {
    tex: '\\{\\mathtt{a}^{2^{n}} \\mid n \\ge 0\\}',
    text: '{a^(2^n) | n ≥ 0}',
    cls: 2,
    witness: '\\mathtt{a}^{2^{p}}',
    alpha: 'a',
    member: (w) => /^a+$/.test(w) && (w.length & (w.length - 1)) === 0,
  },
  N6: {
    tex: '\\{\\mathtt{a}^{n}\\mathtt{b}^{m}\\mathtt{c}^{n}\\mathtt{d}^{m} \\mid n, m \\ge 0\\}',
    text: '{a^n b^m c^n d^m | n, m ≥ 0}',
    cls: 2,
    witness: '\\mathtt{a}^{p}\\mathtt{b}^{p}\\mathtt{c}^{p}\\mathtt{d}^{p}',
    alpha: 'abcd',
    member: (w) => {
      const b = blocks(w, 'abcd');
      return !!b && b[0] === b[2] && b[1] === b[3];
    },
  },
  N7: {
    tex: '\\{\\mathtt{a}^{i}\\mathtt{b}^{j}\\mathtt{c}^{k} \\mid i \\le j \\le k\\}',
    text: '{a^i b^j c^k | i ≤ j ≤ k}',
    cls: 2,
    witness: '\\mathtt{a}^{p}\\mathtt{b}^{p}\\mathtt{c}^{p}',
    alpha: 'abc',
    member: (w) => {
      const b = blocks(w, 'abc');
      return !!b && b[0] <= b[1] && b[1] <= b[2];
    },
  },
};
export const CLASS_OPTS: ChoiceOption[] = [
  { tex: '\\mathsf{REG}', text: 'REG' },
  { tex: '\\mathsf{CFL} \\setminus \\mathsf{REG}', text: 'CFL \\ REG' },
  { tex: '\\overline{\\mathsf{CFL}}', text: 'not CFL' },
];
const CLASS_KIND = ['flang.regular', 'flang.contextFree', 'flang.notContextFree'];

// grammar types (L5)
const TYPE_OPTS: ChoiceOption[] = range(4).map((t) => ({ tex: String(t), text: String(t) }));
/** The most restrictive type whose form one production has: 3 A → aB | a; 2 A → γ; 1 |α| ≤ |β|; 0 otherwise. */
export function ruleType(l: string, r: string): number {
  if (l.length === 1 && isNT(l)) return /^[ab][STU]?$/.test(r) ? 3 : 2;
  return l.length <= r.length ? 1 : 0;
}
function randomRule(rng: Rng, t: number): [string, string] {
  const nt = () => rng.pick(NTS);
  const te = () => rng.pick(['a', 'b']);
  const sym = () => (rng.bool(0.5) ? nt() : te());
  if (t === 3) return [nt(), rng.bool(0.7) ? te() + nt() : te()];
  if (t === 2) {
    const x = rng.int(0, 3);
    return [
      nt(),
      x === 0 ? te() + nt() + te() : x === 1 ? nt() + nt() : x === 2 ? te() + nt() + nt() : nt() + te() + nt(),
    ];
  }
  const len = rng.int(2, 3);
  let l = range(len).map(sym).join('');
  if (![...l].some(isNT)) l = nt() + l.slice(1);
  const rlen = t === 1 ? rng.int(len, len + 1) : rng.int(0, len - 1);
  return [l, range(rlen).map(sym).join('')];
}

// ---------------------------------------------------------------- drafts
function draft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const kind = rng.pick(LEVELS[L]);
  const steps: Step[] = [];
  const lines: string[] = [];
  let data: LangData;
  let answer: { latex: string; plainText: string; value: unknown };
  let plain: string;
  if (kind === 'regexMatch' || kind === 'regexCount') {
    const countOk = (r: Re, k: number) => {
      const c = allWords(k, k).filter((w) => matches(r, w)).length;
      return c >= 2 && c <= 12;
    };
    const good = (x: string) =>
      x.length >= 4 &&
      x.length <= 14 &&
      /[|*+?]/.test(x) &&
      x.includes('a') &&
      x.includes('b') &&
      !redundantAlt(parseRe(x)) &&
      (kind !== 'regexCount' || [3, 4, 5].some((k) => countOk(parseRe(x), k)));
    let src = '';
    for (let tries = 0; tries < 20 && !good(src); tries++) src = printRe(randomRe(rng, rng.int(2, 3)));
    if (!good(src)) return null;
    const re = parseRe(src);
    lines.push(`r = ${reTex(src)}`);
    plain = `r = ${src}`;
    if (kind === 'regexMatch') {
      const words = allWords(0, 6);
      const yes = rng.shuffle(words.filter((w) => matches(re, w)));
      const no = rng.shuffle(words.filter((w) => !matches(re, w) && w.length <= 5));
      if (yes.length < 2 || no.length < 3) return null;
      const m = rng.int(2, Math.min(4, yes.length));
      const shown = [...yes.slice(0, m), ...no.slice(0, 6 - m)].sort(byLenLex);
      data = { kind, regex: src, words: shown };
      const options = shown.map((w) => ({ tex: wordTex(w), text: wordText(w) }));
      for (const w of shown) {
        const parts = split(re, w);
        steps.push(
          parts
            ? { k: 'flang.split', p: { w: wordText(w) }, tex: `${parts.map(wordTex).join(' \\cdot ')} \\in L(r)` }
            : { k: 'flang.noMatch', p: { w: wordText(w) }, tex: `${wordTex(w)} \\notin L(r)` },
        );
      }
      answer = multiAnswer(
        options,
        shown.flatMap((w, i) => (matches(re, w) ? [i] : [])),
      );
      lines.push(listTex(options));
    } else {
      const n = rng.shuffle([3, 4, 5]).find((k) => countOk(re, k));
      if (n === undefined) return null;
      const hit = allWords(n, n).filter((w) => matches(re, w));
      data = { kind, regex: src, len: n };
      lines.push(`n = ${n}`);
      steps.push({
        k: 'flang.list',
        p: { n },
        tex: `\\begin{array}{l}${chunks(hit.map(wordTex), 4)
          .map((c) => c.join(',\\ '))
          .join(' \\\\ ')}\\end{array}`,
      });
      answer = value(hit.length);
    }
  } else if (kind === 'derivation' || kind === 'derivationOrder') {
    const id = rng.pick(Object.keys(GRAMMARS));
    const rules = GRAMMARS[id];
    const fits = (x: { forms: string[]; used: number[] }) =>
      x.forms[x.forms.length - 1].length <= 9 &&
      x.used.length >= 3 &&
      x.used.length <= (kind === 'derivationOrder' ? 7 : 12);
    let d = { forms: [''], used: [] as number[] };
    for (let tries = 0; tries < 10 && !fits(d); tries++)
      d = leftmost(rules, randomTree(rng, rules, rules[0][0], rng.int(2, 5), shortest(rules)));
    if (!fits(d)) return null;
    const w = d.forms[d.forms.length - 1];
    const steps1 = d.used.length;
    const found = searchDerivations(rules, w);
    if (found.length !== 1 || found[0].forms.join() !== d.forms.join()) return null;
    data = { kind, grammar: id, w };
    lines.push(grammarTex(rules, true), `w = ${wordTex(w)}`);
    plain = `${id} w=${w}`;
    d.used.forEach((r, i) =>
      steps.push({
        k: 'flang.derive',
        p: { i: i + 1, r: r + 1 },
        tex: `\\overset{(${r + 1})}{\\Rightarrow}\\ ${wordTex(d.forms[i + 1])}`,
      }),
    );
    if (kind === 'derivation') {
      const k = rng.int(2, steps1 - 1);
      data.k = k;
      lines.push(`k = ${k}`);
      answer = tokAnswer(d.forms[k]);
    } else {
      let shown = d.forms;
      for (let tries = 0; tries < 5 && shown.every((f, i) => f === d.forms[i]); tries++)
        shown = rng.shuffle([...d.forms]);
      const order = d.forms.map((f) => shown.indexOf(f));
      if (order.every((x, i) => x === i)) return null;
      data.shown = shown;
      const items = shown.map((f) => ({ tex: wordTex(f), text: f }));
      answer = orderAnswer(items, order);
      lines.push(listTex(items));
    }
  } else if (kind === 'cfgMember') {
    const rules: [string, string][] = [];
    for (const x of NTS) {
      const nb = rng.int(1, 2);
      for (let i = 0; i < nb; i++) rules.push([x, rng.pick(NTS) + rng.pick(NTS)]);
      for (const c of ['a', 'b']) if (rng.bool(0.45)) rules.push([x, c]);
    }
    const uniq = [...new Map(rules.map((r) => [r.join('>'), r])).values()] as [string, string][];
    // by left side, binary rules first, right sides alphabetical
    uniq.sort(
      (p, q) =>
        NTS.indexOf(p[0]) - NTS.indexOf(q[0]) || q[1].length - p[1].length || (p[1] < q[1] ? -1 : p[1] > q[1] ? 1 : 0),
    );
    const words = allWords(2, 5);
    const yes = rng.shuffle(words.filter((w) => cyk(uniq, w).includes('S')));
    const no = rng.shuffle(words.filter((w) => !cyk(uniq, w).includes('S')));
    if (yes.length < 3 || no.length < 4) return null;
    const m = rng.int(2, 3);
    const shown = [...yes.slice(0, m), ...no.slice(0, 6 - m)].sort(byLenLex);
    if (!shown.some((w) => w.length >= 4)) return null;
    data = { kind, rules: uniq, words: shown };
    lines.push(cnfTex(uniq));
    plain = uniq.map((r) => r.join('→')).join(', ');
    const options = shown.map((w) => ({ tex: wordTex(w), text: w }));
    for (const w of shown) steps.push({ k: 'flang.cyk', p: { w }, tex: `${wordTex(w)}:\\ ${ntSetTex(cyk(uniq, w))}` });
    answer = multiAnswer(
      options,
      shown.flatMap((w, i) => (cyk(uniq, w).includes('S') ? [i] : [])),
    );
    lines.push(listTex(options));
  } else if (kind === 'languageClass') {
    const ids = Object.keys(LANGS);
    let pick: string[] = [];
    for (let tries = 0; tries < 20; tries++) {
      pick = rng.shuffle([...ids]).slice(0, 4);
      if (new Set(pick.map((x) => LANGS[x].cls)).size >= 2) break;
    }
    if (new Set(pick.map((x) => LANGS[x].cls)).size < 2) return null;
    data = { kind, langs: pick };
    const left = pick.map((x) => ({ tex: LANGS[x].tex, text: LANGS[x].text }));
    pick.forEach((x, i) => lines.push(`${i + 1}.\\ ${LANGS[x].tex}`));
    lines.push(listTex(CLASS_OPTS));
    plain = pick.map((x) => LANGS[x].text).join('; ');
    pick.forEach((x, i) => steps.push({ k: CLASS_KIND[LANGS[x].cls], p: { i: i + 1 }, tex: LANGS[x].witness }));
    answer = matchAnswer(
      left,
      CLASS_OPTS,
      pick.map((x) => LANGS[x].cls),
    );
  } else {
    const t = rng.int(0, 3);
    const rules: [string, string][] = [];
    const n = rng.int(3, 5);
    for (let i = 0; i < n - 1; i++) rules.push(randomRule(rng, rng.int(Math.max(t, 2), 3)));
    rules.push(randomRule(rng, t));
    rules.unshift(['S', rng.pick(['a', 'b']) + rng.pick(NTS)]);
    const uniq = rng.shuffle([...new Map(rules.map((r) => [r.join('>'), r])).values()]) as [string, string][];
    const types = uniq.map(([l, r]) => ruleType(l, r));
    if (Math.min(...types) !== t || uniq.length < 3 || uniq.length > 6) return null;
    data = { kind, rules: uniq };
    lines.push(grammarTex(uniq, false), optionsTex(TYPE_OPTS));
    plain = uniq.map((r) => `${r[0]}→${r[1] || 'ε'}`).join(', ');
    uniq.forEach(([l, r], i) => steps.push({ k: 'flang.ruleType', p: { t: types[i] }, tex: ruleTex(l, r) }));
    answer = choice(TYPE_OPTS, t);
  }
  steps.push({ k: 'result', tex: answer.latex });
  return {
    subcategory: kind,
    difficulty: L,
    question: { latex: arr(lines), plainText: plain, instructionKey: `q.flang.${kind}` },
    data,
    answer,
    solutionSteps: steps,
    // the order of shown items is not part of an exercise's identity
    canonical: `${kind}|${JSON.stringify({ ...data, shown: undefined, langs: data.langs && [...data.langs].sort() })}`,
    handwritingCells: steps.length * 4,
  };
}

// ---------------------------------------------------------------- verify
/** Myhill–Nerode: distinct residual signatures of the prefixes aⁱ and aⁱb (i ≤ 4) over every suffix of length ≤ 6. */
const nerodeCache = new Map<string, number>();
function nerodeClasses(id: string): number {
  const hit = nerodeCache.get(id);
  if (hit !== undefined) return hit;
  const lang = LANGS[id];
  const sufs = [''];
  for (let len = 1; len <= 6; len++) {
    const prev = sufs.filter((s) => s.length === len - 1);
    for (const s of prev) for (const c of lang.alpha) sufs.push(s + c);
  }
  const prefixes = range(5).flatMap((i) => ['a'.repeat(i), `${'a'.repeat(i)}b`]);
  const sigs = new Set(prefixes.map((p) => sufs.map((s) => (lang.member(p + s) ? '1' : '0')).join('')));
  nerodeCache.set(id, sigs.size);
  return sigs.size;
}
function langOk(id: string): boolean {
  const lang = LANGS[id];
  if (lang.cls === 0) {
    const re = parseRe(lang.re as string);
    const words: string[] = [''];
    for (let len = 1; len <= 8; len++)
      for (const w of words.filter((x) => x.length === len - 1)) for (const c of 'ab') words.push(w + c);
    return words.every((w) => derivMatch(re, w) === lang.member(w));
  }
  return nerodeClasses(id) >= 5;
}
/** A second classifier, on the production written as text. */
const typeByText = (l: string, r: string) =>
  /^[STU]$/.test(l) && /^[ab][STU]?$/.test(r) ? 3 : /^[STU]$/.test(l) ? 2 : l.length <= r.length ? 1 : 0;
const sameArr = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

export const languagesEngine: CategoryEngine = {
  id: 'CS26',
  version: '1.0.0',
  subcategories: Object.values(LEVELS).flat(),
  generate: draft,
  verify(ex: Exercise) {
    const d = ex.data as LangData;
    const v = ex.answer.value as { form?: Form; value?: number };
    const f = v.form as Form;
    const check: Record<LangKind, () => boolean> = {
      regexMatch: () => {
        const re = parseRe(d.regex as string);
        return (
          f.t === 'multi' &&
          sameArr(
            f.ks,
            (d.words ?? []).flatMap((w, i) => (derivMatch(re, w) ? [i] : [])),
          )
        );
      },
      regexCount: () => {
        const re = parseRe(d.regex as string);
        let c = 0;
        for (let m = 0; m < 1 << (d.len as number); m++) {
          const w = range(d.len as number)
            .map((i) => ((m >> i) & 1 ? 'b' : 'a'))
            .join('');
          if (derivMatch(re, w)) c++;
        }
        return v.value === c;
      },
      derivation: () => {
        const rules = GRAMMARS[d.grammar as string];
        const t = parseTrees(rules, d.w as string);
        return t.n === 1 && f.t === 'tok' && f.v === leftmost(rules, t.tree as Tree).forms[d.k as number];
      },
      derivationOrder: () => {
        const rules = GRAMMARS[d.grammar as string];
        const t = parseTrees(rules, d.w as string);
        return (
          t.n === 1 &&
          f.t === 'order' &&
          sameArr(
            f.order.map((i) => f.items[i].text),
            leftmost(rules, t.tree as Tree).forms,
          )
        );
      },
      cfgMember: () => {
        const gen = enumerateCnf(d.rules ?? [], Math.max(...(d.words ?? []).map((w) => w.length)));
        return (
          f.t === 'multi' &&
          sameArr(
            f.ks,
            (d.words ?? []).flatMap((w, i) => (gen.has(w) ? [i] : [])),
          )
        );
      },
      languageClass: () =>
        f.t === 'match' &&
        (d.langs ?? []).every((id, i) => langOk(id) && f.map[i] === LANGS[id].cls && f.left[i].text === LANGS[id].text),
      grammarType: () => f.t === 'choice' && f.k === Math.min(...(d.rules ?? []).map(([l, r]) => typeByText(l, r))),
    };
    return runChecks('languages-independent@1', [['recomputedByAnotherRoute', check[d.kind]]]);
  },
};
