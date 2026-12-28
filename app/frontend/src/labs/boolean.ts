// E06, B09: Boolean functions of up to six variables. Truth vectors, canonical forms, minimal sums of products and
// products of sums (Quine–McCluskey, then an exact cover), equivalence on the full table. Used by the Boolean tool, the
// Karnaugh map and the adders; expressions are those of viz/models.ts.
import { boolVars, evalBool, parseBool, BoolError, type BExpr } from '../viz/models.ts';
import { bad, latinDigits, ok, say, type Reader } from './read.ts';

export const LETTERS = 'ABCDEF';
const MAX_CHARS = 120;

/** An expression over the given capitals, or the place that cannot be read. */
export const boolReader =
  (letters = LETTERS): Reader<BExpr> =>
  (text) => {
    if (!text.trim()) return bad('labs.err.empty');
    if (text.length > MAX_CHARS) return bad('labs.err.long', { n: MAX_CHARS });
    const s = latinDigits(text);
    try {
      return ok(parseBool(s, letters));
    } catch (e) {
      if (!(e instanceof BoolError)) throw e;
      const c = [...s.slice(e.pos)][0];
      return c === undefined
        ? say('The expression is not complete.', 'العبارة غير مكتملة.')
        : say(
            `“${c}” does not fit at position ${e.pos + 1}.`,
            `الرمز «\u2068${c}\u2069» لا يصلح في الموضع ${e.pos + 1}.`,
          );
    }
  };

// ------------------------------------------------------------------ writing expressions
/** Lesson notation: AB, A + B, a bar for NOT. `plain` is what the parser reads: A' for NOT. */
export function writeBool(e: BExpr, plain = false, parent = 0): string {
  if (e.t === 'var') return e.v;
  if (e.t === 'const') return String(e.v);
  if (e.t === 'not') {
    if (!plain) return `\\overline{${writeBool(e.a)}}`;
    return `${writeBool(e.a, true, 4)}'`;
  }
  const [prec, sign] =
    e.t === 'or' ? [1, ' + '] : e.t === 'xor' ? [2, plain ? ' ⊕ ' : ' \\oplus '] : [3, plain ? '' : '\\,'];
  const s = writeBool(e.a, plain, prec) + sign + writeBool(e.b, plain, prec);
  return prec < parent ? `(${s})` : s;
}

// ------------------------------------------------------------------ truth vectors
/** The bit of variable j in row x; the first variable is the most significant. */
export const bitOf = (x: number, j: number, n: number) => (x >> (n - 1 - j)) & 1;
export const unionVars = (...es: BExpr[]) => [...new Set(es.flatMap((e) => boolVars(e)))].sort();
/** The value in every row of the table over `vars`. */
export const vector = (e: BExpr, vars: string[]): number[] =>
  Array.from({ length: 2 ** vars.length }, (_, x) =>
    evalBool(e, Object.fromEntries(vars.map((v, j) => [v, bitOf(x, j, vars.length)]))),
  );
export const where = (v: number[], want: number) => v.flatMap((y, x) => (y === want ? [x] : []));

/** The rows in which two expressions differ; empty when they are equivalent. */
export function differences(f: BExpr, g: BExpr) {
  const vars = unionVars(f, g);
  const [a, b] = [vector(f, vars), vector(g, vars)];
  return { vars, f: a, g: b, rows: a.flatMap((y, x) => (y === b[x] ? [] : [x])) };
}

// ------------------------------------------------------------------ cubes
/** A product term: the variables of `free` do not occur, the others have the bits of `bits`. */
export interface Cube {
  bits: number;
  free: number;
}
const key = (c: Cube) => `${c.bits}/${c.free}`;
const ones = (x: number) => {
  let k = 0;
  for (let y = x; y; y &= y - 1) k++;
  return k;
};
export const cubeRows = (c: Cube, n: number) =>
  Array.from({ length: 2 ** n }, (_, x) => x).filter((x) => (x & ~c.free) === c.bits);
/** "1-0": a dash stands for a variable that does not occur. */
export const cubePattern = (c: Cube, n: number) =>
  Array.from({ length: n }, (_, j) => (bitOf(c.free, j, n) ? '-' : bitOf(c.bits, j, n))).join('');
export const cubeSize = (c: Cube, n: number) => n - ones(c.free);

const join = (t: 'and' | 'or', xs: BExpr[]): BExpr =>
  xs.length ? xs.reduce((a, b) => ({ t, a, b })) : { t: 'const', v: t === 'and' ? 1 : 0 };
const literals = (c: Cube, vars: string[], negate: boolean): BExpr[] =>
  vars.flatMap((v, j): BExpr[] => {
    if (bitOf(c.free, j, vars.length)) return [];
    const x: BExpr = { t: 'var', v };
    return [(bitOf(c.bits, j, vars.length) === 1) !== negate ? x : { t: 'not', a: x }];
  });
/** The product that is 1 exactly on the cube. */
export const product = (c: Cube, vars: string[]) => join('and', literals(c, vars, false));
/** The sum that is 0 exactly on the cube. */
export const sumTerm = (c: Cube, vars: string[]) => join('or', literals(c, vars, true));
export const sumOfProducts = (cs: Cube[], vars: string[]) =>
  join(
    'or',
    cs.map((c) => product(c, vars)),
  );
export const productOfSums = (cs: Cube[], vars: string[]) =>
  join(
    'and',
    cs.map((c) => sumTerm(c, vars)),
  );
/** Row x as a cube: a minterm or a maxterm. */
export const rowCube = (x: number): Cube => ({ bits: x, free: 0 });

// ------------------------------------------------------------------ Quine–McCluskey
export interface Implicant extends Cube {
  rows: number[];
  /** it was combined with another one, so it is not prime */
  merged: boolean;
}
export interface Minimal {
  /** round 0: the single rows; every later round holds the cubes twice as large */
  rounds: Implicant[][];
  /** the prime implicants that cover at least one row with 1 */
  primes: Implicant[];
  /** the only prime implicants that cover some row, with that row */
  essential: { prime: number; row: number }[];
  /** the chosen prime implicants, as indices */
  cover: number[];
  /** false when the search for the shortest form stopped at its limit */
  proven: boolean;
}
export const COVER_LIMIT = 10_000;

function primeRounds(n: number, rows: number[]): Implicant[][] {
  let now: Implicant[] = [...rows]
    .sort((a, b) => ones(a) - ones(b) || a - b)
    .map((x) => ({ bits: x, free: 0, rows: [x], merged: false }));
  const rounds: Implicant[][] = [];
  while (now.length) {
    rounds.push(now);
    const at = new Map(now.map((c) => [key(c), c]));
    const next = new Map<string, Implicant>();
    for (const c of now)
      for (let j = 0; j < n; j++) {
        const b = 1 << j;
        if (c.free & b || c.bits & b) continue;
        const other = at.get(key({ bits: c.bits | b, free: c.free }));
        if (!other) continue;
        c.merged = other.merged = true;
        const m = { bits: c.bits, free: c.free | b };
        if (!next.has(key(m)))
          next.set(key(m), { ...m, rows: [...c.rows, ...other.rows].sort((x, y) => x - y), merged: false });
      }
    now = [...next.values()].sort((a, b) => ones(a.bits) - ones(b.bits) || a.bits - b.bits || a.free - b.free);
  }
  return rounds;
}

/** The fewest primes that cover `need`; among those, the fewest literals. Branch and bound. */
function bestCover(primes: Implicant[], need: number[], n: number, limit: number): { pick: number[]; proven: boolean } {
  // 32 terms of 6 variables at most, so a term always outweighs all variables together
  const cost = primes.map((p) => 1000 + cubeSize(p, n));
  const covering = new Map(need.map((r) => [r, primes.flatMap((p, i) => (p.rows.includes(r) ? [i] : []))]));
  // a first cover, greedily, so that there is an answer even at the limit
  const greedy: number[] = [];
  for (let left = need; left.length;) {
    const gain = (i: number) => left.filter((r) => primes[i].rows.includes(r)).length;
    const i = primes.map((_, k) => k).reduce((a, b) => (gain(b) * cost[a] > gain(a) * cost[b] ? b : a));
    greedy.push(i);
    left = left.filter((r) => !primes[i].rows.includes(r));
  }
  let best = greedy;
  let bestCost = greedy.reduce((s, i) => s + cost[i], 0);
  let nodes = 0;
  const go = (left: number[], picked: number[], spent: number) => {
    if (!left.length) {
      if (spent < bestCost) [best, bestCost] = [picked, spent];
      return;
    }
    if (++nodes > limit) return;
    // rows that share no prime each need one of their own
    const blocked = new Set<number>();
    let bound = spent;
    const order = [...left].sort((a, b) => covering.get(a)!.length - covering.get(b)!.length || a - b);
    for (const r of order) {
      const ps = covering.get(r)!;
      if (ps.some((p) => blocked.has(p))) continue;
      ps.forEach((p) => blocked.add(p));
      bound += Math.min(...ps.map((p) => cost[p]));
    }
    if (bound >= bestCost) return;
    const gain = (i: number) => left.filter((r) => primes[i].rows.includes(r)).length;
    for (const i of [...covering.get(order[0])!].sort((a, b) => gain(b) - gain(a) || cost[a] - cost[b] || a - b))
      go(
        left.filter((r) => !primes[i].rows.includes(r)),
        [...picked, i],
        spent + cost[i],
      );
  };
  go(need, [], 0);
  return { pick: best, proven: nodes <= limit };
}

/** The shortest sum of products that is 1 on `on` and 0 outside `on` and `any` (rows whose value does not matter). */
export function minimise(n: number, on: number[], any: number[] = [], limit = COVER_LIMIT): Minimal {
  const rounds = primeRounds(n, [...on, ...any]);
  const primes = rounds
    .flat()
    .filter((c) => !c.merged && c.rows.some((r) => on.includes(r)))
    .sort((a, b) => ones(b.free) - ones(a.free) || a.free - b.free || a.bits - b.bits);
  const essential: Minimal['essential'] = [];
  for (const row of on) {
    const ps = primes.flatMap((p, i) => (p.rows.includes(row) ? [i] : []));
    if (ps.length === 1 && !essential.some((e) => e.prime === ps[0])) essential.push({ prime: ps[0], row });
  }
  const sure = essential.map((e) => e.prime);
  const rest = on.filter((r) => !sure.some((i) => primes[i].rows.includes(r)));
  const { pick, proven } = bestCover(primes, rest, n, limit);
  return { rounds, primes, essential, cover: [...sure, ...pick].sort((a, b) => a - b), proven };
}

export interface Simplified {
  vars: string[];
  values: number[];
  sop: { m: Minimal; e: BExpr };
  /** found as the shortest sum of products of the complement */
  pos: { m: Minimal; e: BExpr };
  /** both forms have the value of the expression in every row */
  checked: boolean;
}
export function simplify(f: BExpr): Simplified {
  const vars = boolVars(f);
  const values = vector(f, vars);
  const make = (want: number) => minimise(vars.length, where(values, want));
  const chosen = (m: Minimal) => m.cover.map((i) => m.primes[i]);
  const [s, p] = [make(1), make(0)];
  const sop = { m: s, e: sumOfProducts(chosen(s), vars) };
  const pos = { m: p, e: productOfSums(chosen(p), vars) };
  const same = (e: BExpr) => vector(e, vars).every((y, x) => y === values[x]);
  return { vars, values, sop, pos, checked: same(sop.e) && same(pos.e) };
}
/** How often a variable is written: the usual measure of length. */
export const literalCount = (e: BExpr): number =>
  e.t === 'const' ? 0 : e.t === 'var' ? 1 : literalCount(e.a) + (e.t === 'not' ? 0 : literalCount(e.b));

// ------------------------------------------------------------------ Karnaugh map
export type CellValue = 0 | 1 | 'x';
const GRAY: Record<number, number[]> = { 1: [0, 1], 2: [0, 1, 3, 2] };
/** Rows and columns in Gray order: neighbours, also across the edge, differ in one variable. */
export function mapLayout(n: number) {
  const rowBits = n === 4 ? 2 : 1;
  const colBits = n - rowBits;
  return {
    rowBits,
    colBits,
    rows: GRAY[rowBits],
    cols: GRAY[colBits],
    /** the table row that belongs to a cell */
    index: (r: number, c: number) => (GRAY[rowBits][r] << colBits) | GRAY[colBits][c],
  };
}
export interface MapResult {
  m: Minimal;
  groups: Implicant[];
  e: BExpr;
  /** the result has the required value in every cell that is 0 or 1 */
  checked: boolean;
}
export function solveMap(cells: CellValue[], vars: string[], form: 'sop' | 'pos'): MapResult {
  const want = form === 'sop' ? 1 : 0;
  const at = (v: CellValue) => cells.flatMap((y, x) => (y === v ? [x] : []));
  const m = minimise(vars.length, at(want), at('x'));
  const groups = m.cover.map((i) => m.primes[i]);
  const e = form === 'sop' ? sumOfProducts(groups, vars) : productOfSums(groups, vars);
  const got = vector(e, vars);
  return { m, groups, e, checked: cells.every((y, x) => y === 'x' || y === got[x]) };
}

// ------------------------------------------------------------------ taking a table along
export type TableFormat = 'text' | 'markdown' | 'csv';
export function tableText(head: string[], rows: (string | number)[][], format: TableFormat): string {
  const safe = (c: string) => (format === 'markdown' ? c.replace(/\|/g, '\\|') : c);
  const all = [head, ...rows].map((r) => r.map((c) => safe(String(c))));
  if (format === 'csv')
    return all.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n');
  const width = head.map((_, j) => Math.max(...all.map((r) => [...r[j]].length), format === 'markdown' ? 3 : 1));
  const cell = (c: string, j: number) => c + ' '.repeat(width[j] - [...c].length);
  if (format === 'text') return all.map((r) => r.map(cell).join('  ').trimEnd()).join('\n');
  const line = (r: string[]) => `| ${r.map((c, j) => cell(c, j)).join(' | ')} |`;
  return [line(all[0]), `| ${width.map((w) => '-'.repeat(w)).join(' | ')} |`, ...all.slice(1).map(line)].join('\n');
}
