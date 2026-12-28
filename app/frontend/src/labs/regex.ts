// B15: an own matcher for regular expressions. The pattern is parsed by the grammar below, becomes an automaton with
// ε-moves (Thompson) and is simulated with all its states at once, so the work is at most states × (characters + 1) per
// pass and nothing is ever tried twice. The browser's RegExp never sees a typed pattern.
//
//   choice := row ("|" row)*          row := (atom repeat?)*          repeat := * + ? {m} {m,} {m,n}
//   atom   := character | . | \d \w \s \D \W \S | \t \n | \ + punctuation | [class] | [^class] | (choice) | ^ | $
import type { Bi } from '../learn/types.ts';
import { ok, say, type Reader } from './read.ts';
import { EPS, MAX_NFA, minimiseDfa, subsets, type Dfa, type Nfa } from './automata.ts';

export interface CharSet {
  not: boolean;
  /** code points, both ends included */
  ranges: [number, number][];
}
export type Re =
  | { t: 'eps' }
  | { t: 'set'; set: CharSet }
  | { t: 'edge'; at: 'start' | 'end' }
  | { t: 'cat' | 'alt'; a: Re; b: Re }
  | { t: 'star' | 'plus' | 'opt'; a: Re }
  | { t: 'times'; a: Re; lo: number; hi: number | null };

export const LIMITS = { pattern: 200, depth: 40, times: 100, states: 1000, text: 1000, visits: 250_000 };
export const setHas = (s: CharSet, c: number) => s.ranges.some(([a, b]) => a <= c && c <= b) !== s.not;

class PatternError extends Error {
  readonly why: Bi;
  constructor(en: string, ar: string) {
    super(en);
    this.why = { en, ar };
  }
}
const cp = (c: string) => c.codePointAt(0)!;
const DIGIT: [number, number][] = [[48, 57]];
const WORD: [number, number][] = [
  [48, 57],
  [65, 90],
  [95, 95],
  [97, 122],
];
const SPACE: [number, number][] = [
  [9, 13],
  [32, 32],
];
const ANY: CharSet = { not: true, ranges: [[10, 10]] };
const invert = (rs: [number, number][]): [number, number][] => {
  const out: [number, number][] = [];
  let from = 0;
  for (const [a, b] of rs) {
    if (a > from) out.push([from, a - 1]);
    from = b + 1;
  }
  return [...out, [from, 0x10ffff]];
};

export function parsePattern(text: string): Re {
  const s = [...text];
  let i = 0;
  let depth = 0;
  const fail = (en: string, ar: string, at = i): never => {
    throw new PatternError(`Position ${at + 1}: ${en}.`, `الموضع ${at + 1}: ${ar}.`);
  };
  /** after a backslash: a class of characters, or one character */
  const escape = (): [number, number][] => {
    const c = s[i++];
    if (c === undefined) return fail('a character is missing after \\', 'ينقص رمز بعد \\', i - 1);
    if (c === 't') return [[9, 9]];
    if (c === 'n') return [[10, 10]];
    const cls = { d: DIGIT, w: WORD, s: SPACE }[c.toLowerCase()];
    if (cls) return c === c.toLowerCase() ? cls : invert(cls);
    if (/^[1-9]$/.test(c))
      return fail(
        'a back-reference is not regular: no finite automaton can compare two parts of a text',
        'الإحالة إلى ما سبق ليست منتظمة: لا يستطيع أوتوماتا منتهٍ مقارنة جزأين من النص',
        i - 2,
      );
    if (/^[\p{L}\p{N}]$/u.test(c)) return fail(`\\${c} is not known here`, `\u2066\\${c}\u2069 غير معروف هنا`, i - 2);
    return [[cp(c), cp(c)]];
  };
  const choice = (): Re => {
    let r = row();
    while (s[i] === '|') {
      i++;
      r = { t: 'alt', a: r, b: row() };
    }
    return r;
  };
  const row = (): Re => {
    const xs: Re[] = [];
    while (i < s.length && s[i] !== '|' && s[i] !== ')') xs.push(repeated());
    return xs.length ? xs.reduce((a, b) => ({ t: 'cat', a, b })) : { t: 'eps' };
  };
  const repeated = (): Re => {
    const a = atom();
    const q = quantifier(a);
    if (!q) return a;
    if (a.t === 'edge') return fail('^ and $ cannot be repeated', 'لا يمكن تكرار \u2066^\u2069 و\u2066$\u2069', i - 1);
    if (/^[*+?{]$/.test(s[i] ?? ''))
      return fail('two repetitions in a row; put the first one in brackets', 'تكراران متتاليان؛ ضع الأول بين قوسين');
    return q;
  };
  const quantifier = (a: Re): Re | null => {
    const c = s[i];
    if (c === '*' || c === '+' || c === '?') {
      i++;
      return { t: c === '*' ? 'star' : c === '+' ? 'plus' : 'opt', a };
    }
    if (c !== '{') return null;
    const from = i++;
    const number = () => {
      let d = '';
      while (/^[0-9]$/.test(s[i] ?? '') && d.length < 5) d += s[i++];
      return d ? Number(d) : null;
    };
    const lo = number();
    let hi = lo;
    if (s[i] === ',') {
      i++;
      hi = number();
    }
    if (lo === null || s[i] !== '}')
      return fail(
        'write {3}, {2,} or {2,5}; for the sign itself \\{',
        'اكتب \u2066{3}\u2069 أو \u2066{2,}\u2069 أو \u2066{2,5}\u2069، وللرمز نفسه \u2066\\{\u2069',
        from,
      );
    i++;
    if (Math.max(lo, hi ?? 0) > LIMITS.times)
      return fail(`repeat at most ${LIMITS.times} times`, `كرر ${LIMITS.times} مرة على الأكثر`, from);
    if (hi !== null && hi < lo) return fail('the first number is the larger one', 'العدد الأول أكبر من الثاني', from);
    return { t: 'times', a, lo, hi };
  };
  const atom = (): Re => {
    const at = i;
    const c = s[i++];
    if (c === '(') {
      if (s[i] === '?')
        fail(
          'groups that begin with (? are not part of this syntax',
          'المجموعات التي تبدأ بـ \u2066(?\u2069 ليست من هذه الصيغة',
          at,
        );
      if (++depth > LIMITS.depth)
        fail(`brackets nested deeper than ${LIMITS.depth}`, `الأقواس متداخلة أكثر من ${LIMITS.depth}`, at);
      const r = choice();
      if (s[i] !== ')') fail('this bracket is not closed', 'هذا القوس غير مغلق', at);
      i++;
      depth--;
      return r;
    }
    if (c === '[') return { t: 'set', set: charClass(at) };
    if (c === '.') return { t: 'set', set: ANY };
    if (c === '^' || c === '$') return { t: 'edge', at: c === '^' ? 'start' : 'end' };
    if (c === '\\') return { t: 'set', set: { not: false, ranges: escape() } };
    if (/^[*+?{]$/.test(c)) fail('there is nothing to repeat', 'لا يوجد ما يُكرَّر', at);
    if (/^[}\]]$/.test(c)) fail(`write \\${c} for the sign itself`, `للرمز نفسه اكتب \u2066\\${c}\u2069`, at);
    return { t: 'set', set: { not: false, ranges: [[cp(c), cp(c)]] } };
  };
  const charClass = (at: number): CharSet => {
    const not = s[i] === '^';
    if (not) i++;
    const ranges: [number, number][] = [];
    const one = (): [number, number][] => {
      if (s[i] === undefined) fail('this class is not closed', 'هذا الصنف غير مغلق', at);
      if (s[i] === '\\') {
        i++;
        return escape();
      }
      if (s[i] === '[') fail('write \\[ for the sign itself', 'للرمز نفسه اكتب \u2066\\[\u2069');
      const c = cp(s[i++]);
      return [[c, c]];
    };
    while (s[i] !== ']') {
      const from = i;
      const a = one();
      if (s[i] === '-' && s[i + 1] !== ']' && s[i + 1] !== undefined) {
        i++;
        const b = one();
        const single = (x: [number, number][]) => x.length === 1 && x[0][0] === x[0][1];
        if (!single(a) || !single(b) || a[0][0] > b[0][0])
          fail('a range goes from the smaller to the larger character', 'يمتد المدى من الرمز الأصغر إلى الأكبر', from);
        ranges.push([a[0][0], b[0][0]]);
      } else ranges.push(...a);
    }
    if (!ranges.length) fail('the class is empty', 'الصنف فارغ', at);
    i++;
    return { not, ranges };
  };
  const r = choice();
  if (i < s.length) fail('this bracket was never opened', 'هذا القوس لم يُفتح');
  return r;
}

// ------------------------------------------------------------------ the automaton with ε-moves
/** At least this many states are needed: counted before anything is built. */
function sizeOf(r: Re): number {
  switch (r.t) {
    case 'eps':
      return 0;
    case 'set':
    case 'edge':
      return 1;
    case 'cat':
      return sizeOf(r.a) + sizeOf(r.b);
    case 'alt':
      return sizeOf(r.a) + sizeOf(r.b) + 1;
    case 'times':
      return (r.hi ?? r.lo + 1) * sizeOf(r.a);
    default:
      return sizeOf(r.a) + 1;
  }
}
interface Node {
  eps: number[];
  /** reads one character */
  set?: { set: CharSet; to: number };
  /** passes only at the start or the end of the text */
  edge?: { at: 'start' | 'end'; to: number };
}
export interface Program {
  nodes: Node[];
  end: number;
}
/** State 0 is the start. Each part begins in a given state and only adds arrows out of it. */
export function compile(re: Re): Program {
  const nodes: Node[] = [{ eps: [] }];
  const add = () => nodes.push({ eps: [] }) - 1;
  const build = (r: Re, from: number): number => {
    switch (r.t) {
      case 'eps':
        return from;
      case 'set': {
        // one state holds one reading arrow; a second one gets a state of its own
        const p = nodes[from].set || nodes[from].edge ? add() : from;
        if (p !== from) nodes[from].eps.push(p);
        const to = add();
        nodes[p].set = { set: r.set, to };
        return to;
      }
      case 'edge': {
        const p = nodes[from].set || nodes[from].edge ? add() : from;
        if (p !== from) nodes[from].eps.push(p);
        const to = add();
        nodes[p].edge = { at: r.at, to };
        return to;
      }
      case 'cat':
        return build(r.b, build(r.a, from));
      case 'alt': {
        const [x, y] = [build(r.a, from), build(r.b, from)];
        const t = add();
        nodes[x].eps.push(t);
        nodes[y].eps.push(t);
        return t;
      }
      case 'opt': {
        const x = build(r.a, from);
        const t = add();
        nodes[x].eps.push(t);
        nodes[from].eps.push(t);
        return t;
      }
      case 'star':
      case 'plus': {
        const hub = add();
        nodes[from].eps.push(hub);
        const x = build(r.a, hub);
        if (x !== hub) nodes[x].eps.push(hub);
        return r.t === 'star' ? hub : x;
      }
      case 'times': {
        if (!sizeOf(r.a)) return from; // the empty word, however often
        let at = from;
        for (let k = 0; k < r.lo; k++) at = build(r.a, at);
        if (r.hi === null) return build({ t: 'star', a: r.a }, at);
        const optional = r.hi - r.lo;
        if (!optional) return at;
        const skip = [at];
        for (let k = 0; k < optional; k++) skip.push((at = build(r.a, at)));
        const t = add();
        for (const x of new Set(skip)) nodes[x].eps.push(t);
        return t;
      }
    }
  };
  const end = build(re, 0);
  return { nodes, end };
}

export interface Pattern {
  source: string;
  re: Re;
  program: Program;
}
export const patternReader: Reader<Pattern> = (text) => {
  if ([...text].length > LIMITS.pattern)
    return { ok: false, problem: { key: 'labs.err.long', p: { n: LIMITS.pattern } } };
  try {
    const re = parsePattern(text);
    const program = sizeOf(re) < LIMITS.states ? compile(re) : null;
    if (!program || program.nodes.length > LIMITS.states)
      return say(
        `Written out, this pattern needs more than ${LIMITS.states} states. Use smaller repetitions.`,
        `يحتاج هذا النمط بعد فك التكرارات إلى أكثر من ${LIMITS.states} حالة. استعمل تكرارات أصغر.`,
      );
    return ok({ source: text, re, program });
  } catch (e) {
    if (e instanceof PatternError) return { ok: false, problem: { say: e.why } };
    throw e;
  }
};

// ------------------------------------------------------------------ simulation
/** Reads a text with every state at once. `visits` counts the states entered: the measure of the work. */
class Simulation {
  visits = 0;
  /** states in order, each with the position where its match began (smallest first) */
  now: { q: number; from: number }[] = [];
  private readonly seen: Int32Array;
  private readonly p: Program;
  private readonly text: number[];
  private round = 0;
  constructor(p: Program, text: number[]) {
    this.p = p;
    this.text = text;
    this.seen = new Int32Array(p.nodes.length);
  }
  begin() {
    this.now = [];
    this.round++;
  }
  /** Enters a state and everything reached from it without reading. */
  enter(q0: number, from: number, at: number) {
    const todo = [q0];
    while (todo.length) {
      const q = todo.pop()!;
      if (this.seen[q] === this.round) continue;
      this.seen[q] = this.round;
      this.visits++;
      this.now.push({ q, from });
      const { eps, edge } = this.p.nodes[q];
      todo.push(...eps);
      if (edge && (edge.at === 'start' ? at === 0 : at === this.text.length)) todo.push(edge.to);
    }
  }
  read(at: number) {
    const before = this.now;
    this.begin();
    for (const { q, from } of before) {
      const s = this.p.nodes[q].set;
      if (s && setHas(s.set, this.text[at])) this.enter(s.to, from, at + 1);
    }
  }
}
export const points = (text: string) => [...text].map(cp);

export interface Match {
  accepted: boolean;
  visits: number;
}
/** Does the pattern describe the whole word? */
export function matchWord(p: Program, word: string): Match {
  const text = points(word);
  const sim = new Simulation(p, text);
  sim.begin();
  sim.enter(0, 0, 0);
  for (let i = 0; i < text.length && sim.now.length; i++) sim.read(i);
  return { accepted: sim.now.some((x) => x.q === p.end), visits: sim.visits };
}
export interface Found {
  /** positions in characters, `to` not included; never empty */
  hits: { from: number; to: number }[];
  visits: number;
  /** the search stopped at this position because its limit was reached */
  stoppedAt: number | null;
}
/** Matches from left to right without overlap; each begins as early and is as long as possible. */
export function findAll(p: Program, source: string, limit = LIMITS.visits): Found {
  const text = points(source);
  const sim = new Simulation(p, text);
  const hits: Found['hits'] = [];
  let start = 0;
  while (start < text.length) {
    let best: { from: number; to: number } | null = null;
    sim.begin();
    for (let i = start; ; i++) {
      if (!best) sim.enter(0, i, i);
      for (const { q, from } of sim.now)
        if (q === p.end && from < i && (!best || from <= best.from)) best = { from, to: i };
      const b: { from: number; to: number } | null = best;
      if (b) sim.now = sim.now.filter((x) => x.from <= b.from);
      if (sim.visits > limit) return { hits, visits: sim.visits, stoppedAt: start };
      if (i === text.length || (b && !sim.now.length)) break;
      sim.read(i);
    }
    if (!best) break;
    hits.push(best);
    start = best.to;
  }
  return { hits, visits: sim.visits, stoppedAt: null };
}

// ------------------------------------------------------------------ as a table: the automaton of a small pattern
export const MAX_CLASSES = 8;
export const MAX_SETS = 256;
type Ranges = CharSet['ranges'];
const char = (c: number) =>
  c === 32 ? '␣' : c === 9 ? '\\t' : c === 10 ? '\\n' : c < 32 || c === 127 ? `#${c}` : String.fromCodePoint(c);
const rangeText = ([a, b]: [number, number]) =>
  a === b ? char(a) : b === a + 1 ? char(a) + char(b) : `${char(a)}-${char(b)}`;
/** Characters that every arrow of the automaton treats alike become one symbol of its alphabet. */
function classes(sets: CharSet[]): Ranges[] {
  const cuts = new Set([0]);
  for (const s of sets)
    for (const [a, b] of s.ranges) {
      cuts.add(a);
      cuts.add(b + 1);
    }
  const from = [...cuts].filter((c) => c <= 0x10ffff).sort((a, b) => a - b);
  const groups = new Map<string, [number, number][]>();
  from.forEach((a, k) => {
    const sign = sets.map((s) => (setHas(s, a) ? 1 : 0)).join('');
    if (!sign.includes('1')) return;
    const rs = groups.get(sign) ?? [];
    const b = (from[k + 1] ?? 0x110000) - 1;
    const last = rs[rs.length - 1];
    if (last && last[1] === a - 1) last[1] = b;
    else rs.push([a, b]);
    groups.set(sign, rs);
  });
  return [...groups.values()];
}
const same = (a: Ranges, b: Ranges) => a.join(';') === b.join(';');
/** "a", "[0-9]", "[^a]", or Σ for every character. The ranges are in order and do not touch. */
function nameOf(rs: Ranges): string {
  if (rs.length === 1 && rs[0][0] === rs[0][1]) return char(rs[0][0]);
  if (same(rs, SPACE)) return '\\s';
  if (same(rs, invert(SPACE))) return '\\S';
  if (rs[rs.length - 1][1] < 0x10ffff) return `[${rs.map(rangeText).join('')}]`;
  // almost everything: name what is missing
  const gaps = invert(rs).filter(([a, b]) => a <= b);
  return gaps.length ? `[^${gaps.map(rangeText).join('')}]` : 'Σ';
}
export type SmallAutomaton =
  /** kinds: the characters behind each symbol */
  | { ok: true; nfa: Nfa; kinds: Ranges[] }
  /** 'edge': ^ and $ depend on the position; the automaton always reads the whole word */
  | { ok: false; why: 'states' | 'classes' | 'edge'; n: number };
export function automatonOf({ nodes, end }: Program): SmallAutomaton {
  if (nodes.some((x) => x.edge)) return { ok: false, why: 'edge', n: 0 };
  if (nodes.length > MAX_NFA) return { ok: false, why: 'states', n: nodes.length };
  const sets = nodes.flatMap((x) => (x.set ? [x.set.set] : []));
  const cs = classes(sets);
  if (cs.length > MAX_CLASSES) return { ok: false, why: 'classes', n: cs.length };
  const trans = nodes.flatMap((x, q): Nfa['trans'] => [
    ...cs.flatMap((c, s): Nfa['trans'] => (x.set && setHas(x.set.set, c[0][0]) ? [[q, String(s), x.set.to]] : [])),
    ...[...new Set(x.eps)].map((t): Nfa['trans'][number] => [q, EPS, t]),
  ]);
  return {
    ok: true,
    nfa: { n: nodes.length, start: 0, accept: [end], syms: cs.map(nameOf), trans },
    kinds: cs,
  };
}
/** The smallest deterministic automaton in a form that depends on the language alone: characters that it never tells
 *  apart share a column, and one that always leads to rejection has none. Null above MAX_SETS sets of states. */
export function smallest(nfa: Nfa, kinds: Ranges[]): { sets: number; dfa: Dfa } | null {
  const s = subsets(nfa, MAX_SETS);
  if (!s) return null;
  const { delta, accept } = minimiseDfa(s.dfa).dfa;
  const trap = delta.findIndex((r, q) => !accept.includes(q) && r.every((t) => t === q));
  const columns = new Map<string, { at: number; rs: Ranges }>();
  kinds.forEach((rs, at) => {
    const column = delta.map((r) => r[at]);
    if (column.every((t) => t === trap)) return;
    const seen = columns.get(column.join());
    if (seen) seen.rs.push(...rs);
    else columns.set(column.join(), { at, rs: [...rs] });
  });
  // the kinds come in the order of their first characters, and so do the columns
  const cols = [...columns.values()];
  const joined = (rs: Ranges) =>
    [...rs]
      .sort((a, b) => a[0] - b[0])
      .reduce<Ranges>((out, [a, b]) => {
        const last = out[out.length - 1];
        if (last && last[1] === a - 1) last[1] = b;
        else out.push([a, b]);
        return out;
      }, []);
  const syms = cols.map((c) => nameOf(joined(c.rs)));
  const merged = { syms, accept, delta: delta.map((r) => cols.map((c) => r[c.at])) };
  return { sets: s.sets.length, dfa: minimiseDfa(merged).dfa };
}
