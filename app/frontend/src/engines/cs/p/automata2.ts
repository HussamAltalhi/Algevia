// Algevia 3.5 Release P (D-78): CS25 automata II — nondeterministic finite automata, ε-moves, the subset
// construction, pushdown automata and Turing machines (CS08 covers DFA runs and counting). Alphabet {a, b} (and c for
// some pushdown automata); states q0, q1, …; every machine is listed in the question and drawn (data.diagram). Levels:
//   L1 an NFA: every state it can be in after reading w (multiple selection), or whether it accepts w (choice);
//   L2 ε-moves: the ε-closure of a state set, or the states after reading w with ε-moves (multiple selection);
//   L3 the subset construction from {q0}: the DFA transition table (table; cells are state sets written as tokens
//      {q0,q1} with states increasing, {} (or ∅) for the empty set), or the number of reachable DFA states (number);
//   L4 a deterministic pushdown automaton (six textbook machines): whether it accepts w (choice), or its stack after k
//      moves (token, top first);
//   L5 a Turing machine (six textbook machines): the state, head position and tape after k moves or when it halts
//      (table: tokens and numbers).
// verify() re-derives by another route: NFA runs by a depth-first search over (state, position) and by running the
// DFA built from all subsets; ε-closures by Warshall's closure; the subset table by unions over the transition list
// and layer-by-layer images; pushdown runs by a search over all configurations (one per move count, as the machine is
// deterministic) and the language's own membership test; Turing machines by a second simulator on a sparse tape and,
// on halting, by what the machine computes (binary +1, −1, ×2, complement, unary sum, parity).
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import type { FsmDiagram } from '../../../core/diagram.ts';
import type { Form } from '../../../learning/forms.ts';
import { runChecks, type CategoryEngine, type Draft } from '../../math/common.ts';
import { choice, optionsTex, value } from '../common.ts';
import { listTex, multiAnswer, tableAnswer, tokAnswer, type ChoiceOption, type TableCell } from '../forms.ts';

export type AutKind =
  | 'nfaStates'
  | 'nfaAccept'
  | 'epsClosure'
  | 'epsRun'
  | 'subsetTable'
  | 'subsetCount'
  | 'pdaAccept'
  | 'pdaStack'
  | 'tmConfig'
  | 'tmHalt';
export interface AutData {
  kind: AutKind;
  /** NFA: number of states, accepting states, transitions [from, symbol ('a' | 'b' | 'e' for ε), to] */
  n?: number;
  accept?: number[];
  trans?: [number, string, number][];
  /** the input word */
  w?: string;
  /** ε-closure: the state set */
  from?: number[];
  /** pushdown automaton P1–P6 or Turing machine T1–T6 */
  machine?: string;
  /** number of moves */
  k?: number;
  diagram: FsmDiagram;
}
const LEVELS: Record<Difficulty, AutKind[]> = {
  1: ['nfaStates', 'nfaAccept'],
  2: ['epsClosure', 'epsRun'],
  3: ['subsetTable', 'subsetCount'],
  4: ['pdaAccept', 'pdaStack'],
  5: ['tmConfig', 'tmHalt'],
};
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const q = (i: number) => `q_{${i}}`;
const arr = (lines: string[]) => `\\begin{array}{l}${lines.join(' \\\\ ')}\\end{array}`;
const symTex = (c: string) => (c === 'e' || c === '' ? '\\varepsilon' : `\\mathtt{${c}}`);
const wordTex = (w: string) => (w ? `\\mathtt{${w}}` : '\\varepsilon');
const bits = (m: number) => range(12).filter((i) => m & (1 << i));
export const setTex = (xs: number[]) => (xs.length ? `\\{${xs.map(q).join(',')}\\}` : '\\varnothing');
export const setTok = (xs: number[]) => (xs.length ? `{${xs.map((i) => `q${i}`).join(',')}}` : '{}');
const setTokAlts = (xs: number[]) => (xs.length ? [xs.map((i) => `q${i}`).join(',')] : ['∅']);
const stateItems = (n: number): ChoiceOption[] => range(n).map((i) => ({ tex: q(i), text: `q${i}` }));
const ACCEPT_OPTS: ChoiceOption[] = [
  { tex: 'w \\in L', text: 'w ∈ L' },
  { tex: 'w \\notin L', text: 'w ∉ L' },
];

// ---------------------------------------------------------------- NFAs
const SYMS = ['a', 'b', 'e'];
function nfaTable(n: number, accept: number[], trans: [number, string, number][]): string {
  const syms = trans.some((t) => t[1] === 'e') ? SYMS : SYMS.slice(0, 2);
  const tgt = (s: number, c: string) => trans.filter((t) => t[0] === s && t[1] === c).map((t) => t[2]);
  const rows = range(n).map(
    (s) =>
      `${s === 0 ? '\\to ' : ''}${q(s)}${accept.includes(s) ? '^{*}' : ''} & ${syms.map((c) => setTex(tgt(s, c))).join(' & ')}`,
  );
  return `\\begin{array}{c|${'c'.repeat(syms.length)}} & ${syms.map(symTex).join(' & ')} \\\\ \\hline ${rows.join(' \\\\ ')}\\end{array}`;
}
function fsmDiagram(n: number, accept: number[], trans: [number, string, number][]): FsmDiagram {
  const edges: [number, number, string][] = [];
  for (let s = 0; s < n; s++)
    for (let t = 0; t < n; t++) {
      const cs = SYMS.filter((c) => trans.some((x) => x[0] === s && x[1] === c && x[2] === t));
      if (cs.length) edges.push([s, t, cs.map((c) => (c === 'e' ? 'ε' : c)).join(',')]);
    }
  return { kind: 'fsm', states: range(n).map((i) => `q${i}`), start: 0, accept: [...accept], edges };
}
const maskOf = (xs: number[]) => xs.reduce((m, x) => m | (1 << x), 0);
export function stepMask(trans: [number, string, number][], m: number, c: string): number {
  let r = 0;
  for (const [s, x, t] of trans) if (x === c && m & (1 << s)) r |= 1 << t;
  return r;
}
export function epsMask(trans: [number, string, number][], m: number): number {
  let r = m;
  for (let grown = true; grown;) {
    const next = r | stepMask(trans, r, 'e');
    grown = next !== r;
    r = next;
  }
  return r;
}
/** ε-closure in breadth-first order with the ε-moves that add a state. */
function epsTrace(trans: [number, string, number][], start: number[]) {
  const seen = new Set(start);
  const queue = [...start];
  const added: [number, number][] = [];
  while (queue.length) {
    const u = queue.shift() as number;
    const vs = trans
      .filter((t) => t[0] === u && t[1] === 'e')
      .map((t) => t[2])
      .sort((a, b) => a - b);
    for (const v of vs)
      if (!seen.has(v)) {
        seen.add(v);
        queue.push(v);
        added.push([u, v]);
      }
  }
  return { set: [...seen].sort((a, b) => a - b), added };
}
function randomNfa(rng: Rng, n: number, eps: boolean): [number, string, number][] {
  const trans: [number, string, number][] = [];
  for (let s = 0; s < n; s++)
    for (const c of eps ? SYMS : SYMS.slice(0, 2)) {
      const k = c === 'e' ? (rng.bool(0.45) ? 1 : 0) : rng.int(0, eps ? 1 : 2);
      const ts = rng.shuffle(range(n).filter((t) => !(c === 'e' && t === s))).slice(0, k);
      for (const t of ts) trans.push([s, c, t]);
    }
  return trans.sort((x, y) => x[0] - y[0] || SYMS.indexOf(x[1]) - SYMS.indexOf(y[1]) || x[2] - y[2]);
}
const randomWord = (rng: Rng, len: number, alpha = 'ab') =>
  range(len)
    .map(() => alpha[rng.int(0, alpha.length - 1)])
    .join('');

// ---------------------------------------------------------------- pushdown automata (deterministic, accept by final state)
type PdaT = [number, string, string, number, string]; // from, input ('' = ε), top, to, push (top first)
export interface Pda {
  states: number;
  accept: number[];
  alpha: string;
  trans: PdaT[];
  member: (w: string) => boolean;
  sample: (rng: Rng) => string;
}
const count = (w: string, c: string) => [...w].filter((x) => x === c).length;
const rev = (w: string) => [...w].reverse().join('');
export const PDAS: Record<string, Pda> = {
  P1: {
    states: 3,
    accept: [2],
    alpha: 'ab',
    trans: [
      [0, 'a', 'Z', 0, 'AZ'],
      [0, 'a', 'A', 0, 'AA'],
      [0, 'b', 'A', 1, ''],
      [1, 'b', 'A', 1, ''],
      [1, '', 'Z', 2, 'Z'],
    ],
    member: (w) => /^a+b+$/.test(w) && count(w, 'a') === count(w, 'b'),
    sample: (rng) => {
      const n = rng.int(1, 4);
      return 'a'.repeat(n) + 'b'.repeat(n);
    },
  },
  P2: {
    states: 3,
    accept: [2],
    alpha: 'ab',
    trans: [
      [0, 'a', 'Z', 0, 'AAZ'],
      [0, 'a', 'A', 0, 'AAA'],
      [0, 'b', 'A', 1, ''],
      [1, 'b', 'A', 1, ''],
      [1, '', 'Z', 2, 'Z'],
    ],
    member: (w) => /^a+b+$/.test(w) && 2 * count(w, 'a') === count(w, 'b'),
    sample: (rng) => {
      const n = rng.int(1, 3);
      return 'a'.repeat(n) + 'b'.repeat(2 * n);
    },
  },
  P3: {
    states: 3,
    accept: [2],
    alpha: 'abc',
    trans: [
      [0, 'a', 'Z', 0, 'AZ'],
      [0, 'a', 'A', 0, 'AA'],
      [0, 'a', 'B', 0, 'AB'],
      [0, 'b', 'Z', 0, 'BZ'],
      [0, 'b', 'A', 0, 'BA'],
      [0, 'b', 'B', 0, 'BB'],
      [0, 'c', 'Z', 1, 'Z'],
      [0, 'c', 'A', 1, 'A'],
      [0, 'c', 'B', 1, 'B'],
      [1, 'a', 'A', 1, ''],
      [1, 'b', 'B', 1, ''],
      [1, '', 'Z', 2, 'Z'],
    ],
    member: (w) => {
      const p = w.split('c');
      return p.length === 2 && /^[ab]*$/.test(p[0]) && p[1] === rev(p[0]);
    },
    sample: (rng) => {
      const u = randomWord(rng, rng.int(0, 3));
      return `${u}c${rev(u)}`;
    },
  },
  P4: {
    states: 2,
    accept: [0],
    alpha: 'ab',
    trans: [
      [0, 'a', 'Z', 1, 'AZ'],
      [1, 'a', 'A', 1, 'AA'],
      [1, 'b', 'A', 1, ''],
      [1, '', 'Z', 0, 'Z'],
    ],
    member: (w) => {
      let h = 0;
      for (const c of w) {
        h += c === 'a' ? 1 : -1;
        if (h < 0) return false;
      }
      return h === 0 && /^[ab]*$/.test(w);
    },
    sample: (rng) => {
      const n = rng.int(1, 4);
      let w = '';
      let open = 0;
      let left = n;
      while (left || open) {
        if (left && (!open || rng.bool())) {
          w += 'a';
          open++;
          left--;
        } else {
          w += 'b';
          open--;
        }
      }
      return w;
    },
  },
  P5: {
    states: 2,
    accept: [0],
    alpha: 'ab',
    trans: [
      [0, 'a', 'Z', 1, 'AZ'],
      [0, 'b', 'Z', 1, 'BZ'],
      [1, 'a', 'A', 1, 'AA'],
      [1, 'b', 'B', 1, 'BB'],
      [1, 'a', 'B', 1, ''],
      [1, 'b', 'A', 1, ''],
      [1, '', 'Z', 0, 'Z'],
    ],
    member: (w) => /^[ab]*$/.test(w) && count(w, 'a') === count(w, 'b'),
    sample: (rng) => {
      const n = rng.int(1, 4);
      return rng.shuffle([...'a'.repeat(n), ...'b'.repeat(n)]).join('');
    },
  },
  P6: {
    states: 4,
    accept: [3],
    alpha: 'abc',
    trans: [
      [0, 'a', 'Z', 0, 'AZ'],
      [0, 'a', 'A', 0, 'AA'],
      [0, 'b', 'A', 1, 'A'],
      [1, 'b', 'A', 1, 'A'],
      [1, 'c', 'A', 2, ''],
      [2, 'c', 'A', 2, ''],
      [2, '', 'Z', 3, 'Z'],
    ],
    member: (w) => {
      const m = /^(a+)(b+)(c+)$/.exec(w);
      return !!m && m[1].length === m[3].length;
    },
    sample: (rng) => {
      const n = rng.int(1, 3);
      return 'a'.repeat(n) + 'b'.repeat(rng.int(1, 3)) + 'c'.repeat(n);
    },
  },
};
const pdaTransTex = (t: PdaT) =>
  `\\delta(${q(t[0])}, ${symTex(t[1])}, \\mathtt{${t[2]}}) = (${q(t[3])}, ${wordTex(t[4])})`;
function pdaLines(p: Pda): string[] {
  const ts = p.trans.map(pdaTransTex);
  const rows: string[] = [];
  for (let i = 0; i < ts.length; i += 2) rows.push(ts.slice(i, i + 2).join(' & '));
  return [`\\begin{array}{ll}${rows.join(' \\\\ ')}\\end{array}`, `F = ${setTex(p.accept)}`];
}
export function pdaDiagram(p: Pda): FsmDiagram {
  const edges: [number, number, string][] = [];
  for (let s = 0; s < p.states; s++)
    for (let t = 0; t < p.states; t++) {
      const ts = p.trans.filter((x) => x[0] === s && x[3] === t);
      if (!ts.length) continue;
      const full = ts.map((x) => `${x[1] || 'ε'},${x[2]}/${x[4] || 'ε'}`).join('; ');
      const short = [...new Set(ts.map((x) => x[1] || 'ε'))].join(',');
      edges.push([s, t, full.length <= 20 ? full : short]);
    }
  return { kind: 'fsm', states: range(p.states).map((i) => `q${i}`), start: 0, accept: [...p.accept], edges };
}
export interface PdaConf {
  s: number;
  i: number;
  st: string;
}
/** The deterministic run: an ε-move when one applies, otherwise a move on the next input symbol. */
export function pdaRun(p: Pda, w: string, limit = 60): PdaConf[] {
  const confs: PdaConf[] = [{ s: 0, i: 0, st: 'Z' }];
  for (let g = 0; g < limit; g++) {
    const c = confs[confs.length - 1];
    const top = c.st[0];
    const t =
      p.trans.find((x) => x[0] === c.s && x[1] === '' && x[2] === top) ??
      (c.i < w.length ? p.trans.find((x) => x[0] === c.s && x[1] === w[c.i] && x[2] === top) : undefined);
    if (!t || top === undefined) break;
    confs.push({ s: t[3], i: c.i + (t[1] ? 1 : 0), st: t[4] + c.st.slice(1) });
  }
  return confs;
}
const confTex = (w: string, c: PdaConf) => `(${q(c.s)},\\ ${wordTex(w.slice(c.i))},\\ ${wordTex(c.st)})`;

// ---------------------------------------------------------------- Turing machines (moves L/R, blank _)
type TmT = [string, string, string, string, 'L' | 'R']; // state, read, next, write, move
export interface Tm {
  states: string[];
  halt: string[];
  trans: TmT[];
  sample: (rng: Rng) => string;
  /** what the machine computes: the expected halting state and tape */
  meaning: (w: string) => { state: string; tape: string };
}
const binary = (rng: Rng, lo: number, hi: number) => randomWord(rng, rng.int(lo, hi), '01');
const trimTape = (s: string) => s.replace(/^_+|_+$/g, '');
export const TMS: Record<string, Tm> = {
  T1: {
    states: ['q0', 'q1', 'qh'],
    halt: ['qh'],
    trans: [
      ['q0', '0', 'q0', '0', 'R'],
      ['q0', '1', 'q0', '1', 'R'],
      ['q0', '_', 'q1', '_', 'L'],
      ['q1', '1', 'q1', '0', 'L'],
      ['q1', '0', 'qh', '1', 'L'],
      ['q1', '_', 'qh', '1', 'L'],
    ],
    sample: (rng) => binary(rng, 2, 5),
    meaning: (w) => {
      const v = (parseInt(w, 2) + 1).toString(2);
      return { state: 'qh', tape: trimTape(v.length > w.length ? v : v.padStart(w.length, '0')) };
    },
  },
  T2: {
    states: ['q0', 'qh'],
    halt: ['qh'],
    trans: [
      ['q0', '0', 'q0', '1', 'R'],
      ['q0', '1', 'q0', '0', 'R'],
      ['q0', '_', 'qh', '_', 'L'],
    ],
    sample: (rng) => binary(rng, 3, 6),
    meaning: (w) => ({ state: 'qh', tape: trimTape([...w].map((c) => (c === '0' ? '1' : '0')).join('')) }),
  },
  T3: {
    states: ['q0', 'q1', 'q2', 'qh'],
    halt: ['qh'],
    trans: [
      ['q0', '1', 'q0', '1', 'R'],
      ['q0', '0', 'q1', '1', 'R'],
      ['q1', '1', 'q1', '1', 'R'],
      ['q1', '_', 'q2', '_', 'L'],
      ['q2', '1', 'qh', '_', 'L'],
    ],
    sample: (rng) => {
      const m = rng.int(0, 4);
      const n = rng.int(m ? 0 : 1, 4);
      return `${'1'.repeat(m)}0${'1'.repeat(n)}`;
    },
    meaning: (w) => ({ state: 'qh', tape: '1'.repeat(count(w, '1')) }),
  },
  T4: {
    states: ['q0', 'q1', 'qh'],
    halt: ['qh'],
    trans: [
      ['q0', '0', 'q0', '0', 'R'],
      ['q0', '1', 'q0', '1', 'R'],
      ['q0', '_', 'q1', '_', 'L'],
      ['q1', '0', 'q1', '1', 'L'],
      ['q1', '1', 'qh', '0', 'L'],
    ],
    sample: (rng) => {
      for (;;) {
        const w = binary(rng, 2, 5);
        if (w.includes('1')) return w;
      }
    },
    meaning: (w) => ({ state: 'qh', tape: trimTape((parseInt(w, 2) - 1).toString(2).padStart(w.length, '0')) }),
  },
  T5: {
    states: ['q0', 'q1', 'qh'],
    halt: ['qh'],
    trans: [
      ['q0', '0', 'q0', '0', 'R'],
      ['q0', '1', 'q0', '1', 'R'],
      ['q0', '_', 'q1', '0', 'L'],
      ['q1', '0', 'q1', '0', 'L'],
      ['q1', '1', 'q1', '1', 'L'],
      ['q1', '_', 'qh', '_', 'R'],
    ],
    sample: (rng) => binary(rng, 2, 4),
    meaning: (w) => ({ state: 'qh', tape: `${w}0` }),
  },
  T6: {
    states: ['q0', 'q1', 'qa', 'qr'],
    halt: ['qa', 'qr'],
    trans: [
      ['q0', '0', 'q0', '0', 'R'],
      ['q0', '1', 'q1', '1', 'R'],
      ['q1', '0', 'q1', '0', 'R'],
      ['q1', '1', 'q0', '1', 'R'],
      ['q0', '_', 'qa', '_', 'L'],
      ['q1', '_', 'qr', '_', 'L'],
    ],
    sample: (rng) => binary(rng, 3, 6),
    meaning: (w) => ({ state: count(w, '1') % 2 ? 'qr' : 'qa', tape: w }),
  },
};
const stTex = (s: string) => `q_{${s.slice(1)}}`;
const cellTex = (c: string) => (c === '_' ? '\\sqcup' : `\\mathtt{${c}}`);
const tmTransTex = (t: TmT) =>
  `\\delta(${stTex(t[0])}, ${cellTex(t[1])}) = (${stTex(t[2])}, ${cellTex(t[3])}, ${t[4]})`;
function tmLines(m: Tm): string[] {
  const ts = m.trans.map(tmTransTex);
  const rows: string[] = [];
  for (let i = 0; i < ts.length; i += 2) rows.push(ts.slice(i, i + 2).join(' & '));
  return [`\\begin{array}{ll}${rows.join(' \\\\ ')}\\end{array}`];
}
export function tmDiagram(m: Tm): FsmDiagram {
  const edges: [number, number, string][] = [];
  m.states.forEach((s, a) =>
    m.states.forEach((t, b) => {
      const ts = m.trans.filter((x) => x[0] === s && x[2] === t);
      if (ts.length) edges.push([a, b, ts.map((x) => `${x[1]}/${x[3]}${x[4]}`).join(',')]);
    }),
  );
  return {
    kind: 'fsm',
    states: [...m.states],
    start: 0,
    accept: m.halt.map((h) => m.states.indexOf(h)).filter((i) => m.states[i] !== 'qr'),
    edges,
  };
}
export interface TmConf {
  s: string;
  head: number;
  tape: string[];
  off: number;
}
/** The machine's run as an array-backed tape that grows at either end (off = index of cell 0). */
export function tmRun(m: Tm, w: string, limit = 40): TmConf[] {
  let c: TmConf = { s: 'q0', head: 0, tape: w ? [...w] : ['_'], off: 0 };
  const out = [c];
  for (let g = 0; g < limit && !m.halt.includes(c.s); g++) {
    const tape = [...c.tape];
    let off = c.off;
    const read = tape[c.head + off] ?? '_';
    const t = m.trans.find((x) => x[0] === c.s && x[1] === read);
    if (!t) break;
    tape[c.head + off] = t[3];
    const head = c.head + (t[4] === 'R' ? 1 : -1);
    if (head + off < 0) {
      tape.unshift('_');
      off++;
    }
    if (head + off >= tape.length) tape.push('_');
    c = { s: t[2], head, tape, off };
    out.push(c);
  }
  return out;
}
const tapeTok = (c: TmConf) => trimTape(c.tape.join(''));
function tmConfTex(c: TmConf): string {
  const nb = c.tape.map((x, i) => (x === '_' ? null : i - c.off)).filter((x): x is number => x !== null);
  const lo = Math.min(c.head, ...nb);
  const hi = Math.max(c.head, ...nb);
  const cells = range(hi - lo + 1).map((k) => {
    const pos = lo + k;
    const t = cellTex(c.tape[pos + c.off] ?? '_');
    return pos === c.head ? `\\underline{${t}}` : t;
  });
  return `${stTex(c.s)}:\\ ${cells.join('')}`;
}

// ---------------------------------------------------------------- drafts
const numCell = (x: number): TableCell => ({ a: { t: 'num', d: 1, c: [String(x), '0', '0', '0'] } });
const tokCell = (v: string, alts?: string[]): TableCell => ({ a: alts ? { t: 'tok', v, alts } : { t: 'tok', v } });
/** a state token also accepted with an underscore: q1 = q_1 */
const stateCell = (s: string) => tokCell(s, [`q_${s.slice(1)}`]);

function draft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const kind = rng.pick(LEVELS[L]);
  const steps: Step[] = [];
  const lines: string[] = [];
  let data: AutData;
  let answer: { latex: string; plainText: string; value: unknown };
  let plain: string;
  if (L <= 3) {
    const eps = L === 2;
    const n = L === 1 ? rng.int(3, 4) : L === 2 ? rng.int(4, 5) : kind === 'subsetTable' ? 3 : 4;
    const trans = randomNfa(rng, n, eps);
    const accept = rng
      .shuffle(range(n))
      .slice(0, rng.int(1, n - 1))
      .sort((a, b) => a - b);
    data = { kind, n, accept, trans, diagram: fsmDiagram(n, accept, trans) };
    lines.push(nfaTable(n, accept, trans));
    plain = `NFA ${JSON.stringify(trans)} F=${accept.join(',')}`;
    if (kind === 'nfaStates' || kind === 'nfaAccept') {
      let w = '';
      let sets: number[] = [];
      const target = rng.bool();
      for (let tries = 0; tries < 30; tries++) {
        w = randomWord(rng, rng.int(3, 5));
        sets = [1];
        for (const c of w) sets.push(stepMask(trans, sets[sets.length - 1], c));
        const last = sets[sets.length - 1];
        if (kind === 'nfaStates' ? last && bits(last).length < n : !!(last & maskOf(accept)) === target) break;
        w = '';
      }
      if (!w || !sets.some((m) => bits(m).length > 1)) return null;
      data.w = w;
      lines.push(`w = ${wordTex(w)}`);
      steps.push({ k: 'aut.start', tex: `S_{0} = ${setTex([0])}` });
      [...w].forEach((c, i) =>
        steps.push({
          k: 'aut.read',
          p: { i: i + 1, c },
          tex: `S_{${i + 1}} = \\delta(S_{${i}}, ${symTex(c)}) = ${setTex(bits(sets[i + 1]))}`,
        }),
      );
      const last = bits(sets[w.length]);
      if (kind === 'nfaStates') {
        answer = multiAnswer(stateItems(n), last);
        lines.push(listTex(stateItems(n)));
      } else {
        const inter = last.filter((s) => accept.includes(s));
        steps.push({ k: 'aut.final', tex: `S_{${w.length}} \\cap F = ${setTex(inter)}` });
        answer = choice(ACCEPT_OPTS, inter.length ? 0 : 1);
        lines.push(optionsTex(ACCEPT_OPTS));
      }
    } else if (kind === 'epsClosure') {
      if (trans.filter((t) => t[1] === 'e').length < 2) return null;
      let from: number[] = [];
      let r = epsTrace(trans, from);
      for (let tries = 0; tries < 10; tries++) {
        from = rng
          .shuffle(range(n))
          .slice(0, rng.int(1, 2))
          .sort((a, b) => a - b);
        r = epsTrace(trans, from);
        if (r.added.length >= 2 && r.set.length < n) break;
      }
      if (r.added.length < 2 || r.set.length === n) return null;
      data.from = from;
      lines.push(`E(${setTex(from)})`);
      for (const [u, v] of r.added) steps.push({ k: 'aut.eps', tex: `${q(u)} \\xrightarrow{\\varepsilon} ${q(v)}` });
      answer = multiAnswer(stateItems(n), r.set);
      lines.push(listTex(stateItems(n)));
    } else if (kind === 'epsRun') {
      if (trans.filter((t) => t[1] === 'e').length < 2) return null;
      let w = '';
      for (let tries = 0; tries < 10 && !w; tries++) {
        w = randomWord(rng, rng.int(2, 4));
        let m = epsMask(trans, 1);
        let g = m !== 1;
        for (const c of w) {
          const mv = stepMask(trans, m, c);
          m = epsMask(trans, mv);
          if (m !== mv) g = true;
        }
        if (!g || !m || bits(m).length === n) w = '';
      }
      if (!w) return null;
      let cur = epsMask(trans, 1);
      let grew = cur !== 1;
      steps.push({ k: 'aut.start', tex: `S_{0} = E(${setTex([0])}) = ${setTex(bits(cur))}` });
      [...w].forEach((c, i) => {
        const mv = stepMask(trans, cur, c);
        const nx = epsMask(trans, mv);
        if (nx !== mv) grew = true;
        steps.push({
          k: 'aut.readEps',
          p: { i: i + 1, c },
          tex: `S_{${i + 1}} = E(\\delta(S_{${i}}, ${symTex(c)})) = E(${setTex(bits(mv))}) = ${setTex(bits(nx))}`,
        });
        cur = nx;
      });
      if (!grew || !cur || bits(cur).length === n) return null;
      data.w = w;
      lines.push(`w = ${wordTex(w)}`);
      answer = multiAnswer(stateItems(n), bits(cur));
      lines.push(listTex(stateItems(n)));
    } else {
      const order = [1];
      for (let i = 0; i < order.length; i++)
        for (const c of 'ab') {
          const t = stepMask(trans, order[i], c);
          if (!order.includes(t)) order.push(t);
        }
      if (kind === 'subsetTable') {
        if (order.length < 3 || order.length > 6) return null;
        for (const m of order)
          steps.push({
            k: 'aut.subset',
            tex: `${setTex(bits(m))}:\\ \\mathtt{a} \\mapsto ${setTex(bits(stepMask(trans, m, 'a')))},\\ \\mathtt{b} \\mapsto ${setTex(bits(stepMask(trans, m, 'b')))}`,
          });
        const targets = order.map((m) => [stepMask(trans, m, 'a'), stepMask(trans, m, 'b')].map(bits));
        answer = tableAnswer(
          ['\\mathtt{a}', '\\mathtt{b}'],
          order.map((m) => setTex(bits(m))),
          targets.map((row) => row.map((xs) => tokCell(setTok(xs), setTokAlts(xs)))),
          targets.flatMap((row) => row.map(setTok)),
        );
      } else {
        if (order.length < 4 || order.length > 8) return null;
        order.forEach((m, i) => steps.push({ k: 'aut.newState', p: { i: i + 1 }, tex: setTex(bits(m)) }));
        answer = value(order.length);
      }
    }
  } else if (L === 4) {
    const id = rng.pick(Object.keys(PDAS));
    const p = PDAS[id];
    let w = p.sample(rng);
    if (kind === 'pdaAccept' && rng.bool()) {
      // a near miss: one symbol changed, removed, inserted or two neighbours swapped
      for (let tries = 0; tries < 20 && p.member(w); tries++) {
        const chars = [...w];
        const i = rng.int(0, chars.length - 1);
        const c = p.alpha[rng.int(0, p.alpha.length - 1)];
        const op = rng.int(0, 3);
        if (op === 0) chars[i] = c;
        else if (op === 1) chars.splice(i, 1);
        else if (op === 2) chars.splice(i, 0, c);
        else if (i + 1 < chars.length) [chars[i], chars[i + 1]] = [chars[i + 1], chars[i]];
        w = chars.join('');
      }
      if (p.member(w) || !w) return null;
    }
    if (w.length > 9 || w.length < 2) return null;
    const run = pdaRun(p, w);
    const last = run[run.length - 1];
    const acc = last.i === w.length && p.accept.includes(last.s);
    if (acc !== p.member(w)) return null; // never: the machines recognise their languages
    data = { kind, machine: id, w, diagram: pdaDiagram(p) };
    lines.push(...pdaLines(p), `w = ${wordTex(w)}`);
    plain = `PDA ${id} w=${w}`;
    if (kind === 'pdaAccept') {
      run.forEach((c, i) => steps.push({ k: 'aut.config', p: { i }, tex: confTex(w, c) }));
      answer = choice(ACCEPT_OPTS, acc ? 0 : 1);
      lines.push(optionsTex(ACCEPT_OPTS));
    } else {
      if (run.length < 4) return null;
      const k = rng.int(2, Math.min(run.length - 1, 10));
      data.k = k;
      lines.push(`k = ${k}`);
      run.slice(0, k + 1).forEach((c, i) => steps.push({ k: 'aut.config', p: { i }, tex: confTex(w, c) }));
      answer = tokAnswer(run[k].st);
    }
  } else {
    const id = rng.pick(Object.keys(TMS));
    const m = TMS[id];
    const w = m.sample(rng);
    const run = tmRun(m, w);
    const end = run[run.length - 1];
    if (!m.halt.includes(end.s) || run.length > 17 || !tapeTok(end)) return null;
    data = { kind, machine: id, w, diagram: tmDiagram(m) };
    lines.push(...tmLines(m), `w = ${wordTex(w)}`);
    plain = `TM ${id} w=${w}`;
    let upto = run.length - 1;
    if (kind === 'tmConfig') {
      if (run.length < 5) return null;
      upto = rng.int(3, run.length - 2);
      data.k = upto;
      lines.push(`k = ${upto}`);
    }
    run.slice(0, upto + 1).forEach((c, i) => steps.push({ k: 'aut.tm', p: { i }, tex: tmConfTex(c) }));
    const c = run[upto];
    const cols = kind === 'tmConfig' ? ['q', 'p', 'T'] : ['q', 'p', 'T', 'n'];
    const cells = [stateCell(c.s), numCell(c.head), tokCell(tapeTok(c))];
    const text = [c.s, String(c.head), tapeTok(c)];
    if (kind === 'tmHalt') {
      cells.push(numCell(upto));
      text.push(String(upto));
    }
    answer = tableAnswer(cols, [], [cells], text);
  }
  steps.push({ k: 'result', tex: answer.latex });
  return {
    subcategory: kind,
    difficulty: L,
    question: { latex: arr(lines), plainText: plain, instructionKey: `q.aut.${kind}` },
    data,
    answer,
    solutionSteps: steps,
    canonical: `${kind}|${data.machine ?? JSON.stringify([data.n, data.accept, data.trans])}|${data.w ?? ''}|${data.from ?? ''}|${data.k ?? ''}`,
    handwritingCells: steps.length * 4,
  };
}

// ---------------------------------------------------------------- independent re-derivations (verify)
type Trans = [number, string, number][];
/** Depth-first search over (state, position): every state reachable after reading all of w (ε-moves included). */
function nfaSearch(trans: Trans, w: string, start: number[]): number[] {
  const seen = new Set<string>();
  const out = new Set<number>();
  const go = (s: number, i: number) => {
    const key = `${s}@${i}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (i === w.length) out.add(s);
    for (const [a, c, b] of trans) {
      if (a !== s) continue;
      if (c === 'e') go(b, i);
      else if (i < w.length && c === w[i]) go(b, i + 1);
    }
  };
  start.forEach((s) => go(s, 0));
  return [...out].sort((a, b) => a - b);
}
/** The DFA over all 2^n subsets (as sorted state lists), then a plain DFA run. */
function dfaAccepts(n: number, trans: Trans, accept: number[], w: string): boolean {
  const key = (xs: number[]) => xs.join(',');
  const delta = new Map<string, Record<string, number[]>>();
  for (let m = 0; m < 1 << n; m++) {
    const xs = range(n).filter((i) => m & (1 << i));
    const row: Record<string, number[]> = {};
    for (const c of 'ab')
      row[c] = [...new Set(trans.filter((t) => t[1] === c && xs.includes(t[0])).map((t) => t[2]))].sort(
        (a, b) => a - b,
      );
    delta.set(key(xs), row);
  }
  let cur = [0];
  for (const c of w) cur = delta.get(key(cur))![c];
  return cur.some((s) => accept.includes(s));
}
/** Reflexive–transitive closure of the ε-edges (Warshall). */
function epsClosureWarshall(n: number, trans: Trans, from: number[]): number[] {
  const R = range(n).map((i) => range(n).map((j) => i === j));
  for (const [a, c, b] of trans) if (c === 'e') R[a][b] = true;
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (R[i][k] && R[k][j]) R[i][j] = true;
  return range(n).filter((j) => from.some((i) => R[i][j]));
}
/** Reachable subsets by images, one layer of word length at a time, until a layer adds nothing. */
function reachableSubsets(trans: Trans): string[] {
  const img = (xs: number[], c: string) =>
    [...new Set(trans.filter((t) => t[1] === c && xs.includes(t[0])).map((t) => t[2]))].sort((a, b) => a - b);
  const all = new Map<string, number[]>([['0', [0]]]);
  let layer = [[0]];
  while (layer.length) {
    const next: number[][] = [];
    for (const xs of layer)
      for (const c of 'ab') {
        const ys = img(xs, c);
        if (!all.has(ys.join(','))) {
          all.set(ys.join(','), ys);
          next.push(ys);
        }
      }
    layer = next;
  }
  return [...all.keys()];
}
/** All configurations after exactly k moves, any applicable transition allowed (no ε priority). */
function pdaSearch(p: Pda, w: string, k: number): PdaConf[] {
  let cur: PdaConf[] = [{ s: 0, i: 0, st: 'Z' }];
  for (let g = 0; g < k; g++) {
    const next: PdaConf[] = [];
    for (const c of cur)
      for (const t of p.trans)
        if (t[0] === c.s && t[2] === c.st[0] && (t[1] === '' || (c.i < w.length && w[c.i] === t[1])))
          next.push({ s: t[3], i: c.i + (t[1] ? 1 : 0), st: t[4] + c.st.slice(1) });
    cur = next;
  }
  return cur;
}
const pdaAcceptsBySearch = (p: Pda, w: string) => {
  for (let k = 0; k <= 40; k++)
    if (pdaSearch(p, w, k).some((c) => c.i === w.length && p.accept.includes(c.s))) return true;
  return false;
};
/** A second Turing-machine simulator on a sparse tape. */
function tmSparse(m: Tm, w: string, k: number) {
  const tape = new Map<number, string>();
  [...w].forEach((c, i) => tape.set(i, c));
  let s = 'q0';
  let head = 0;
  let steps = 0;
  while (steps < k && !m.halt.includes(s)) {
    const t = m.trans.find((x) => x[0] === s && x[1] === (tape.get(head) ?? '_'));
    if (!t) break;
    if (t[3] === '_') tape.delete(head);
    else tape.set(head, t[3]);
    head += t[4] === 'R' ? 1 : -1;
    s = t[2];
    steps++;
  }
  const keys = [...tape.keys()];
  const lo = Math.min(...keys);
  const hi = Math.max(...keys);
  const str = keys.length
    ? range(hi - lo + 1)
        .map((i) => tape.get(lo + i) ?? '_')
        .join('')
    : '';
  return { s, head, tape: str, steps };
}

const sameArr = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);
const askedVals = (f: Form) =>
  f.t === 'table' ? f.cells.flat().flatMap((c) => ('a' in c ? [c.a.t === 'num' ? Number(c.a.c[0]) : c.a.v] : [])) : [];

export const automata2Engine: CategoryEngine = {
  id: 'CS25',
  version: '1.0.0',
  subcategories: Object.values(LEVELS).flat(),
  generate: draft,
  verify(ex: Exercise) {
    const d = ex.data as AutData;
    const v = ex.answer.value as { form?: Form; value?: number };
    const f = v.form as Form;
    const trans = (d.trans ?? []) as Trans;
    const n = d.n ?? 0;
    const ks = () => (f?.t === 'multi' ? f.ks : [-1]);
    const k = () => (f?.t === 'choice' ? f.k : -1);
    const diagramOk = () => {
      if (d.machine) {
        const want = d.machine.startsWith('P') ? pdaDiagram(PDAS[d.machine]) : tmDiagram(TMS[d.machine]);
        return JSON.stringify(d.diagram) === JSON.stringify(want);
      }
      return JSON.stringify(d.diagram) === JSON.stringify(fsmDiagram(n, d.accept ?? [], trans));
    };
    const check: Record<AutKind, () => boolean> = {
      nfaStates: () => sameArr(ks(), nfaSearch(trans, d.w ?? '', [0])),
      nfaAccept: () => {
        const bySearch = nfaSearch(trans, d.w ?? '', [0]).some((s) => d.accept?.includes(s));
        return bySearch === dfaAccepts(n, trans, d.accept ?? [], d.w ?? '') && k() === (bySearch ? 0 : 1);
      },
      epsClosure: () => sameArr(ks(), epsClosureWarshall(n, trans, d.from ?? [])),
      epsRun: () => sameArr(ks(), nfaSearch(trans, d.w ?? '', [0])),
      subsetTable: () => {
        if (f.t !== 'table') return false;
        const reach = reachableSubsets(trans).map((s) => (s ? s.split(',').map(Number) : []));
        if (f.rows.length !== reach.length || f.rows[0] !== setTex([0])) return false;
        const rowSets = f.rows.map((r) => reach.find((xs) => setTex(xs) === r));
        if (rowSets.some((x) => !x) || new Set(f.rows).size !== f.rows.length) return false;
        // every cell is the union of the moves of the row's states, and the rows appear in discovery order
        const seen = [f.rows[0]];
        return rowSets.every((xs, r) =>
          ['a', 'b'].every((c, j) => {
            const ys = [...new Set(trans.filter((t) => t[1] === c && xs!.includes(t[0])).map((t) => t[2]))].sort(
              (a, b) => a - b,
            );
            const cell = f.cells[r][j];
            if (!('a' in cell) || cell.a.t !== 'tok' || cell.a.v !== setTok(ys)) return false;
            if (!seen.includes(setTex(ys))) {
              if (f.rows[seen.length] !== setTex(ys)) return false;
              seen.push(setTex(ys));
            }
            return true;
          }),
        );
      },
      subsetCount: () => v.value === reachableSubsets(trans).length,
      pdaAccept: () => {
        const p = PDAS[d.machine as string];
        const w = d.w as string;
        return p.member(w) === pdaAcceptsBySearch(p, w) && k() === (p.member(w) ? 0 : 1);
      },
      pdaStack: () => {
        const confs = pdaSearch(PDAS[d.machine as string], d.w as string, d.k as number);
        return confs.length === 1 && f.t === 'tok' && f.v === confs[0].st;
      },
      tmConfig: () => {
        const r = tmSparse(TMS[d.machine as string], d.w as string, d.k as number);
        return (
          r.steps === d.k &&
          !TMS[d.machine as string].halt.includes(r.s) &&
          sameArr(askedVals(f), [r.s, r.head, r.tape])
        );
      },
      tmHalt: () => {
        const m = TMS[d.machine as string];
        const r = tmSparse(m, d.w as string, 100);
        const want = m.meaning(d.w as string);
        return r.s === want.state && r.tape === want.tape && sameArr(askedVals(f), [r.s, r.head, r.tape, r.steps]);
      },
    };
    return runChecks('automata-independent@1', [
      ['diagramMatchesMachine', diagramOk],
      ['recomputedByAnotherRoute', check[d.kind]],
    ]);
  },
};
