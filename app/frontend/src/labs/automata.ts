// B13, B15: finite automata (sets of states, subset construction, minimisation, equivalence), pushdown automata and
// Turing machines with typed rules. The moves are those of the exercises (engines/cs/p/automata2.ts); a search that
// stops at its limit has the verdict "limit", which is never a rejection.
import type { FsmDiagram } from '../core/diagram.ts';
import { epsMask, stepMask, tmRun, type Pda, type PdaConf, type Tm, type TmConf } from '../engines/cs/p/automata2.ts';
import { bad, latinDigits, ok, say, type Read, type Reader } from './read.ts';

/** States are numbers; a transition names its symbol by the index in `syms`, or EPS. */
export interface Nfa {
  n: number;
  start: number;
  accept: number[];
  syms: string[];
  trans: [number, string, number][];
}
export const EPS = 'e';
/** Sets of states are bit masks. */
export const MAX_NFA = 30;
export const members = (mask: number) => Array.from({ length: MAX_NFA }, (_, i) => i).filter((i) => mask & (1 << i));
export const stateSet = (xs: number[]) => (xs.length ? `{${xs.map((i) => `q${i}`).join(', ')}}` : '∅');

/** One next state for every state and symbol; state 0 is the start. */
export interface Dfa {
  syms: string[];
  accept: number[];
  delta: number[][];
}
export const acceptsNfa = (a: Nfa, mask: number) => a.accept.some((q) => mask & (1 << q));

export interface Read1 {
  /** the states reached by reading the symbol, before ε-moves */
  moved: number;
  set: number;
}
/** The set of possible states after 0, 1, 2, … symbols. */
export function runNfa(a: Nfa, w: number[]): Read1[] {
  const out: Read1[] = [{ moved: 1 << a.start, set: epsMask(a.trans, 1 << a.start) }];
  for (const s of w) {
    const moved = stepMask(a.trans, out[out.length - 1].set, String(s));
    out.push({ moved, set: epsMask(a.trans, moved) });
  }
  return out;
}
export const isDeterministic = (a: Nfa) =>
  !a.trans.some((t) => t[1] === EPS) &&
  Array.from({ length: a.n }, (_, q) => a.syms.map((_, s) => a.trans.filter((t) => t[0] === q && t[1] === `${s}`)))
    .flat()
    .every((ts) => ts.length === 1);

export interface Subsets {
  /** the reachable sets in the order in which they appear; set k is state k of the automaton */
  sets: number[];
  dfa: Dfa;
}
/** The subset construction, or null once it needs more than `limit` sets: there can be 2ⁿ of them. */
export function subsets(a: Nfa, limit: number): Subsets | null {
  const sets = [epsMask(a.trans, 1 << a.start)];
  const at = new Map([[sets[0], 0]]);
  const delta: number[][] = [];
  for (let k = 0; k < sets.length; k++) {
    if (sets.length > limit) return null;
    delta.push(
      a.syms.map((_, s) => {
        const to = epsMask(a.trans, stepMask(a.trans, sets[k], String(s)));
        if (!at.has(to)) {
          at.set(to, sets.length);
          sets.push(to);
        }
        return at.get(to)!;
      }),
    );
  }
  const accept = sets.flatMap((m, k) => (acceptsNfa(a, m) ? [k] : []));
  return { sets, dfa: { syms: a.syms, accept, delta } };
}
/** For small automata: at most 2ⁿ sets. */
export const determinise = (a: Nfa): Subsets => subsets(a, Infinity)!;

export interface Split {
  /** two states that were together and are separated now, and the symbol that shows the difference */
  p: number;
  q: number;
  sym: number;
}
export interface Minimised {
  /** states that no word reaches */
  removed: number[];
  /** the classes after round 0 (accepting or not), 1, 2, …; the last two are equal */
  rounds: { classes: number[][]; splits: Split[] }[];
  dfa: Dfa;
  /** the old states behind each new one */
  members: number[][];
}
/** Moore's refinement: states stay together while no symbol separates them. */
export function minimiseDfa(d: Dfa): Minimised {
  const reached = [0];
  for (let k = 0; k < reached.length; k++)
    for (const t of d.delta[reached[k]]) if (!reached.includes(t)) reached.push(t);
  const states = [...reached].sort((a, b) => a - b);
  const removed = d.delta.flatMap((_, q) => (reached.includes(q) ? [] : [q]));
  const group = (keyOf: (q: number) => string) => {
    const m = new Map<string, number[]>();
    for (const q of states) m.set(keyOf(q), [...(m.get(keyOf(q)) ?? []), q]);
    return [...m.values()];
  };
  let classes = group((q) => String(d.accept.includes(q)));
  const rounds: Minimised['rounds'] = [{ classes, splits: [] }];
  for (;;) {
    const of = new Map(classes.flatMap((c, i) => c.map((q) => [q, i] as const)));
    const sign = (q: number) => [of.get(q), ...d.delta[q].map((t) => of.get(t))].join();
    const next = group(sign);
    const splits = classes.flatMap((c): Split[] => {
      const other = c.find((q) => sign(q) !== sign(c[0]));
      if (other === undefined) return [];
      return [
        { p: c[0], q: other, sym: d.syms.findIndex((_, s) => of.get(d.delta[c[0]][s]) !== of.get(d.delta[other][s])) },
      ];
    });
    rounds.push({ classes: next, splits });
    if (next.length === classes.length) break;
    classes = next;
  }
  // numbered in the order in which the words reach them, so equal languages give equal tables
  const classOf = (q: number) => classes.find((c) => c.includes(q))!;
  const order = [classOf(0)];
  const delta: number[][] = [];
  for (let k = 0; k < order.length; k++)
    delta.push(
      d.delta[order[k][0]].map((t) => {
        const c = classOf(t);
        if (!order.includes(c)) order.push(c);
        return order.indexOf(c);
      }),
    );
  const accept = order.flatMap((c, k) => (d.accept.includes(c[0]) ? [k] : []));
  return { removed, rounds, dfa: { syms: d.syms, accept, delta }, members: order };
}
/** A shortest word (as symbol indices) that only one of the two accepts, or null: every pair reached together agrees. */
export function difference(a: Dfa, b: Dfa): number[] | null {
  const seen = new Set(['0/0']);
  const todo: { p: number; q: number; w: number[] }[] = [{ p: 0, q: 0, w: [] }];
  for (let k = 0; k < todo.length; k++) {
    const { p, q, w } = todo[k];
    if (a.accept.includes(p) !== b.accept.includes(q)) return w;
    a.syms.forEach((_, s) => {
      const [x, y] = [a.delta[p][s], b.delta[q][s]];
      if (seen.has(`${x}/${y}`)) return;
      seen.add(`${x}/${y}`);
      todo.push({ p: x, q: y, w: [...w, s] });
    });
  }
  return null;
}
export const dfaAsNfa = (d: Dfa): Nfa => ({
  n: d.delta.length,
  start: 0,
  accept: d.accept,
  syms: d.syms,
  trans: d.delta.flatMap((r, q) => r.map((t, s): [number, string, number] => [q, String(s), t])),
});

/** Above this many states a drawing is not readable; the table remains. */
export const MAX_DRAWN = 10;
export function fsmOf(a: Nfa, names?: string[]): FsmDiagram {
  const edges: FsmDiagram['edges'] = [];
  for (let p = 0; p < a.n; p++)
    for (let q = 0; q < a.n; q++) {
      const on = [...a.syms.keys()].map(String).concat(EPS);
      const ls = on.filter((s) => a.trans.some((t) => t[0] === p && t[1] === s && t[2] === q));
      if (ls.length) edges.push([p, q, ls.map((s) => (s === EPS ? 'ε' : a.syms[Number(s)])).join(', ')]);
    }
  const states = names ?? Array.from({ length: a.n }, (_, i) => `q${i}`);
  return { kind: 'fsm', states, start: a.start, accept: a.accept, edges };
}

// ------------------------------------------------------------------ typed tables and words
export const MAX_STATES = 8;
export const MAX_SYMBOLS = 4;
export const MAX_WORD = 30;
export const alphabetReader: Reader<string[]> = (text) => {
  const s = [...latinDigits(text).replace(/[\s,،]+/g, '')];
  if (!s.length) return bad('labs.err.empty');
  if (s.length > MAX_SYMBOLS || new Set(s).size < s.length || !s.every((c) => /^[a-z0-9]$/.test(c)))
    return say(
      `Enter 1 to ${MAX_SYMBOLS} different small letters or digits, for example ab.`,
      `أدخل من 1 إلى ${MAX_SYMBOLS} رموز مختلفة، حروفًا لاتينية صغيرة أو أرقامًا، مثل \u2066ab\u2069.`,
    );
  return ok(s);
};
/** "q0 q2", "0, 2", or nothing for no next state. */
export const targetsReader =
  (n: number): Reader<number[]> =>
  (text) => {
    const s = latinDigits(text).trim();
    if (text.length > 60) return bad('labs.err.long', { n: 60 });
    if (/^[-–∅]?$/.test(s)) return ok([]);
    const out: number[] = [];
    for (const x of s.split(/[\s,،;]+/).filter(Boolean)) {
      const m = /^q?(\d{1,2})$/i.exec(x);
      if (!m || Number(m[1]) >= n)
        return say(
          `Name states from q0 to q${n - 1}, or leave the cell empty.`,
          `اكتب حالات من \u2066q0\u2069 إلى \u2066q${n - 1}\u2069 أو اترك الخانة فارغة.`,
        );
      if (!out.includes(Number(m[1]))) out.push(Number(m[1]));
    }
    return ok(out.sort((a, b) => a - b));
  };
/** A word as symbol indices; empty or ε is the empty word. */
export const wordReader =
  (syms: string[]): Reader<number[]> =>
  (text) => {
    const s = latinDigits(text).replace(/[\sε]+/g, '');
    if (text.length > MAX_WORD) return bad('labs.err.long', { n: MAX_WORD });
    const w = [...s].map((c) => syms.indexOf(c));
    return w.includes(-1)
      ? say(
          `Use only the symbols of the alphabet: ${syms.join(', ')}.`,
          `استعمل رموز الأبجدية فقط: \u2066${syms.join(', ')}\u2069.`,
        )
      : ok(w);
  };

// ------------------------------------------------------------------ rules line by line
const MAX_RULES = 40;
type Line = { i: number; parts: string[] };
function lines(text: string, want: number): Read<Line[]> {
  if (text.length > 1500) return bad('labs.err.long', { n: 1500 });
  const out = latinDigits(text)
    .split('\n')
    .map((l, i) => ({ i: i + 1, parts: l.split(/[\s,،]+|->|→/).filter(Boolean) }))
    .filter((l) => l.parts.length);
  if (!out.length) return bad('labs.err.empty');
  if (out.length > MAX_RULES) return say(`At most ${MAX_RULES} rules.`, `${MAX_RULES} قاعدة على الأكثر.`);
  const wrong = out.find((l) => l.parts.length !== want);
  return wrong ? lineError(wrong.i, `a rule has ${want} parts`, `للقاعدة ${want} أجزاء`) : ok(out);
}
const lineError = (i: number, en: string, ar: string) => say(`Line ${i}: ${en}.`, `السطر ${i}: ${ar}.`);
const isEps = (s: string) => /^[eε-]$/.test(s);

type PdaRules = Pda['trans'];
/** One rule per line: state, symbol read, top of the stack, new state, symbols pushed (first on top). */
export const pdaReader: Reader<PdaRules> = (text) => {
  const ls = lines(text, 5);
  if (!ls.ok) return ls;
  const out: PdaRules = [];
  for (const { i, parts } of ls.value) {
    const [p, x, top, q, push] = parts;
    if (![p, q].every((s) => /^q\d$/.test(s)))
      return lineError(i, 'states are q0 to q9', 'الحالات من \u2066q0\u2069 إلى \u2066q9\u2069');
    if (!isEps(x) && !/^[a-z0-9]$/.test(x))
      return lineError(i, 'read one small letter or digit, or ε', 'اقرأ حرفًا صغيرًا واحدًا أو رقمًا أو ε');
    if (!/^[A-Z]$/.test(top))
      return lineError(i, 'the top of the stack is one capital letter', 'قمة المكدس حرف كبير واحد');
    if (!isEps(push) && !/^[A-Z]{1,4}$/.test(push))
      return lineError(i, 'push 1 to 4 capital letters, or ε', 'ادفع من 1 إلى 4 حروف كبيرة أو ε');
    out.push([Number(p[1]), isEps(x) ? '' : x, top, Number(q[1]), isEps(push) ? '' : push]);
  }
  return ok(out);
};
export const pdaText = (trans: PdaRules) =>
  trans.map(([p, x, t, q, push]) => `q${p} ${x || 'ε'} ${t} q${q} ${push || 'ε'}`).join('\n');
/** True when no configuration has two moves. */
export const pdaDeterministic = (rs: PdaRules) =>
  rs.every((a, i) =>
    rs.every((b, j) => i >= j || a[0] !== b[0] || a[2] !== b[2] || (a[1] !== b[1] && !!a[1] && !!b[1])),
  );

export type Verdict = 'accept' | 'reject' | 'limit';
export interface PdaRun {
  verdict: Verdict;
  /** the accepting run, or the run that reads furthest */
  path: PdaConf[];
  seen: number;
}
export const PDA_LIMIT = { configurations: 2000, stack: 200 };
/** Every run, breadth first, each configuration once. Accepts by final state after the whole word. */
export function runPda(trans: PdaRules, accept: number[], w: string, limit = PDA_LIMIT): PdaRun {
  type Item = PdaConf & { from: number };
  const all: Item[] = [{ s: 0, i: 0, st: 'Z', from: -1 }];
  const id = (c: PdaConf) => `${c.s}/${c.i}/${c.st}`;
  const seen = new Set([id(all[0])]);
  let cut = false;
  const path = (k: number): PdaConf[] => {
    const out: PdaConf[] = [];
    for (let j = k; j >= 0; j = all[j].from) out.push({ s: all[j].s, i: all[j].i, st: all[j].st });
    return out.reverse();
  };
  let far = 0;
  for (let k = 0; k < all.length; k++) {
    const c = all[k];
    if (c.i >= all[far].i) far = k;
    if (c.i === w.length && accept.includes(c.s)) return { verdict: 'accept', path: path(k), seen: all.length };
    for (const [p, x, top, q, push] of trans) {
      if (p !== c.s || top !== c.st[0] || (x && x !== w[c.i])) continue;
      const next = { s: q, i: c.i + (x ? 1 : 0), st: push + c.st.slice(1), from: k };
      if (seen.has(id(next))) continue;
      if (next.st.length > limit.stack || all.length >= limit.configurations) {
        cut = true;
        continue;
      }
      seen.add(id(next));
      all.push(next);
    }
  }
  return { verdict: cut ? 'limit' : 'reject', path: path(far), seen: all.length };
}

/** qa accepts, qr rejects, qh halts with a result on the tape. */
export const HALTS = ['qa', 'qr', 'qh'];
type TmRules = Tm['trans'];
/** One rule per line: state, symbol read, new state, symbol written, L or R. The blank is _. */
export const tmReader: Reader<TmRules> = (text) => {
  const ls = lines(text, 5);
  if (!ls.ok) return ls;
  const out: TmRules = [];
  for (const { i, parts } of ls.value) {
    const [p, x, q, y, move] = parts;
    if (![p, q].every((s) => /^q[0-9]$/.test(s) || HALTS.includes(s)))
      return lineError(
        i,
        'states are q0 to q9, qa, qr and qh',
        'الحالات من \u2066q0\u2069 إلى \u2066q9\u2069 و\u2066qa\u2069 و\u2066qr\u2069 و\u2066qh\u2069',
      );
    if (HALTS.includes(p))
      return lineError(
        i,
        'no rule starts in qa, qr or qh',
        'لا تبدأ قاعدة من \u2066qa\u2069 أو \u2066qr\u2069 أو \u2066qh\u2069',
      );
    if (![x, y].every((s) => /^[a-zA-Z0-9_#$]$/.test(s)))
      return lineError(
        i,
        'read and write one symbol; the blank is _',
        'اقرأ رمزًا واحدًا واكتب رمزًا واحدًا، والفراغ هو _',
      );
    if (!/^[LR]$/i.test(move))
      return lineError(i, 'the last part is L or R', 'الجزء الأخير \u2066L\u2069 أو \u2066R\u2069');
    if (out.some((r) => r[0] === p && r[1] === x))
      return lineError(
        i,
        `there is already a rule for ${p} and ${x}`,
        `توجد قاعدة من قبل للحالة \u2066${p}\u2069 والرمز \u2066${x}\u2069`,
      );
    out.push([p, x, q, y, move.toUpperCase() as 'L' | 'R']);
  }
  return ok(out);
};
export const tmText = (trans: TmRules) => trans.map((r) => r.join(' ')).join('\n');
export const TM_LIMIT = 500;
export interface TmResult {
  /** 'stuck': no rule fits, which is a halt without acceptance; 'halt': stopped in qh */
  verdict: Verdict | 'halt' | 'stuck';
  run: TmConf[];
}
/** What the engine's machine type asks for beyond its rules. */
export const machine = (trans: TmRules): Tm => ({
  states: ['q0', ...new Set(trans.flatMap((r) => [r[0], r[2]]).filter((s) => s !== 'q0'))],
  halt: HALTS,
  trans,
  sample: () => '',
  meaning: () => ({ state: '', tape: '' }),
});
export function runTm(trans: TmRules, w: string, limit = TM_LIMIT): TmResult {
  const run = tmRun(machine(trans), w, limit);
  const last = run[run.length - 1];
  const at = last.tape[last.head + last.off] ?? '_';
  const verdict =
    last.s === 'qa'
      ? 'accept'
      : last.s === 'qr'
        ? 'reject'
        : last.s === 'qh'
          ? 'halt'
          : trans.some((r) => r[0] === last.s && r[1] === at)
            ? 'limit'
            : 'stuck';
  return { verdict, run };
}
export const tapeOf = (c: TmConf) => c.tape.join('').replace(/^_+|_+$/g, '');
