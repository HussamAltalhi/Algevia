// Algevia 4.0 Release Y (F09, D-88): solving a Sudoku the way a person does, one explained step at a time. Every step
// names its strategy, the cells and digits of the pattern, and what follows: a digit placed, or candidates removed. The
// steps read only the board, never the solution; the tests compare each of them with it, on every size and level.
// This is a separate module on purpose: the grader and the levels in sudoku.ts (sudoku@2.0.0) stay as they are, so no
// existing puzzle changes its level. Strategies beyond the grader's are listed in ADVANCED.
import { geometry, type SudokuSize } from './sudoku.ts';

export const STRATEGIES_VERSION = 'sudoku-strategies@1.0.0';
/** From the simplest to the most demanding: a step uses the first strategy that makes progress. */
export const STRATEGIES = [
  'naked_single',
  'hidden_single',
  'pointing',
  'claiming',
  'naked_pair',
  'hidden_pair',
  'naked_triple',
  'hidden_triple',
  'x_wing',
  'swordfish',
  'xy_wing',
  'xyz_wing',
  'colouring',
  'contradiction',
] as const;
export type Strategy = (typeof STRATEGIES)[number];
/** Strategies that the grader of sudoku@2.0.0 does not use (it calls such puzzles "trial"). */
export const ADVANCED: readonly Strategy[] = [
  'naked_triple',
  'hidden_triple',
  'swordfish',
  'xy_wing',
  'xyz_wing',
  'colouring',
  'contradiction',
];

/** A row, column or box, numbered from 1. */
export interface Unit {
  t: 'row' | 'col' | 'box';
  n: number;
}
export interface SudokuStep {
  strategy: Strategy;
  /** the digits of the pattern */
  digits: number[];
  /** the cells of the pattern; for wings the pivot comes first, for colouring the two colours follow each other */
  cells: number[];
  /** colouring: how many of `cells` have the first colour */
  split?: number;
  units: Unit[];
  /** the digit that follows, or the candidates that go (bit d − 1 = digit d) */
  place?: { cell: number; digit: number };
  remove: { cell: number; mask: number }[];
  /** contradiction: the digits that would follow from the assumption (which comes first), and what then has no place */
  chain?: { cell: number; digit: number }[];
  clash?: { cell: number } | { unit: Unit; digit: number };
}
export interface Board {
  N: SudokuSize;
  vals: number[];
  /** candidates as bit masks; 0 for a filled cell */
  cand: number[];
}

const count = (m: number) => {
  let c = 0;
  for (; m; m &= m - 1) c++;
  return c;
};
const bits = (m: number) => {
  const out: number[] = [];
  for (; m; m &= m - 1) out.push(32 - Math.clz32(m & -m));
  return out;
};
const unitOf = (N: number, k: number): Unit => ({
  t: k < N ? 'row' : k < 2 * N ? 'col' : 'box',
  n: (k % N) + 1,
});
function* choose<T>(xs: readonly T[], k: number, from = 0): Generator<T[]> {
  if (k === 0) {
    yield [];
    return;
  }
  for (let i = from; i <= xs.length - k; i++) for (const rest of choose(xs, k - 1, i + 1)) yield [xs[i], ...rest];
}

/** The board with every candidate that no filled cell excludes. */
export function boardOf(vals: readonly number[], N: SudokuSize): Board {
  const g = geometry(N);
  const full = (1 << N) - 1;
  const cand = vals.map((v, i) =>
    v ? 0 : g.peers[i].reduce((m, j) => (vals[j] ? m & ~(1 << (vals[j] - 1)) : m), full),
  );
  return { N, vals: vals.slice(), cand };
}
export function applyStep(b: Board, s: SudokuStep): Board {
  const vals = b.vals.slice();
  const cand = b.cand.slice();
  if (s.place) {
    vals[s.place.cell] = s.place.digit;
    cand[s.place.cell] = 0;
    for (const j of geometry(b.N).peers[s.place.cell]) cand[j] &= ~(1 << (s.place.digit - 1));
  }
  for (const { cell, mask } of s.remove) cand[cell] &= ~mask;
  return { N: b.N, vals, cand };
}

/** The steps of one strategy on a board; each of them places a digit or removes at least one candidate. */
export function* stepsOf(strategy: Strategy, { N, vals, cand }: Board): Generator<SudokuStep> {
  const g = geometry(N);
  const all = Array.from({ length: N * N }, (_, i) => i);
  const make = (
    digits: number[],
    cells: number[],
    units: Unit[],
    from: readonly number[],
    mask: number,
    split?: number,
  ): SudokuStep | null => {
    const remove = [...new Set(from)]
      .filter((i) => !cells.includes(i) && cand[i] & mask)
      .map((i) => ({ cell: i, mask: cand[i] & mask }));
    return remove.length ? { strategy, digits, cells, units, remove, ...(split === undefined ? {} : { split }) } : null;
  };
  const sees = (a: number, b: number) => g.peers[a].includes(b);
  const common = (cells: number[]) => all.filter((i) => cells.every((c) => sees(c, i)));
  switch (strategy) {
    case 'naked_single':
      for (const i of all)
        if (count(cand[i]) === 1)
          yield {
            strategy,
            digits: bits(cand[i]),
            cells: [i],
            units: [],
            place: { cell: i, digit: bits(cand[i])[0] },
            remove: [],
          };
      return;
    case 'hidden_single':
      for (const k of [...all.slice(2 * N, 3 * N), ...all.slice(0, 2 * N)]) {
        const u = g.units[k];
        for (let d = 1; d <= N; d++) {
          const fit = u.filter((i) => cand[i] & (1 << (d - 1)));
          if (fit.length === 1 && !u.some((i) => vals[i] === d))
            yield {
              strategy,
              digits: [d],
              cells: [fit[0]],
              units: [unitOf(N, k)],
              place: { cell: fit[0], digit: d },
              remove: [],
            };
        }
      }
      return;
    case 'pointing':
    case 'claiming':
      for (let x = 0; x < N; x++)
        for (let l = 0; l < 2 * N; l++) {
          const [box, line] = [g.boxes[x], g.units[l]];
          const [from, to] = strategy === 'pointing' ? [box, line] : [line, box];
          const units =
            strategy === 'pointing' ? [unitOf(N, 2 * N + x), unitOf(N, l)] : [unitOf(N, l), unitOf(N, 2 * N + x)];
          const inter = from.filter((i) => to.includes(i));
          if (inter.length < 2) continue;
          for (let d = 1; d <= N; d++) {
            const bit = 1 << (d - 1);
            const has = from.filter((i) => cand[i] & bit);
            if (has.length < 2 || !has.every((i) => inter.includes(i))) continue;
            const s = make([d], has, units, to, bit);
            if (s) yield s;
          }
        }
      return;
    case 'naked_pair':
    case 'naked_triple': {
      const size = strategy === 'naked_pair' ? 2 : 3;
      for (let k = 0; k < g.units.length; k++) {
        const open = g.units[k].filter((i) => cand[i] && count(cand[i]) <= size);
        for (const cells of choose(open, size)) {
          const mask = cells.reduce((m, i) => m | cand[i], 0);
          if (count(mask) !== size) continue;
          const s = make(bits(mask), cells, [unitOf(N, k)], g.units[k], mask);
          if (s) yield s;
        }
      }
      return;
    }
    case 'hidden_pair':
    case 'hidden_triple': {
      const size = strategy === 'hidden_pair' ? 2 : 3;
      for (let k = 0; k < g.units.length; k++) {
        const u = g.units[k];
        const spots = Array.from({ length: N }, (_, d) => u.filter((i) => cand[i] & (1 << d)));
        const digits = spots.flatMap((s, d) => (s.length >= 2 && s.length <= size ? [d] : []));
        for (const ds of choose(digits, size)) {
          const cells = [...new Set(ds.flatMap((d) => spots[d]))].sort((a, b) => a - b);
          if (cells.length !== size) continue;
          const keep = ds.reduce((m, d) => m | (1 << d), 0);
          const remove = cells.filter((i) => cand[i] & ~keep).map((i) => ({ cell: i, mask: cand[i] & ~keep }));
          if (remove.length) yield { strategy, digits: ds.map((d) => d + 1), cells, units: [unitOf(N, k)], remove };
        }
      }
      return;
    }
    case 'x_wing':
    case 'swordfish': {
      const size = strategy === 'x_wing' ? 2 : 3;
      for (const [base, cross, b0, c0] of [
        [g.rows, g.cols, 0, N],
        [g.cols, g.rows, N, 0],
      ] as const)
        for (let d = 1; d <= N; d++) {
          const bit = 1 << (d - 1);
          const spots = base.map((l) => l.flatMap((i, k) => (cand[i] & bit ? [k] : [])));
          const lines = spots.flatMap((s, k) => (s.length >= 2 && s.length <= size ? [k] : []));
          for (const ls of choose(lines, size)) {
            const over = [...new Set(ls.flatMap((l) => spots[l]))].sort((a, b) => a - b);
            if (over.length !== size) continue;
            const s = make(
              [d],
              ls.flatMap((l) => spots[l].map((k) => base[l][k])),
              [...ls.map((l) => unitOf(N, b0 + l)), ...over.map((k) => unitOf(N, c0 + k))],
              over.flatMap((k) => cross[k]),
              bit,
            );
            if (s) yield s;
          }
        }
      return;
    }
    case 'xy_wing':
    case 'xyz_wing': {
      // the pivot sees two cells with two candidates each; whichever digit the pivot has, one of the cells is z
      const size = strategy === 'xy_wing' ? 2 : 3;
      for (const pivot of all) {
        if (count(cand[pivot]) !== size) continue;
        const wings = g.peers[pivot].filter((i) => count(cand[i]) === 2 && count(cand[i] & cand[pivot]) === size - 1);
        for (const [a, b] of choose(wings, 2)) {
          const z = cand[a] & cand[b];
          if (cand[a] === cand[b] || count(z) !== 1) continue;
          if (size === 2 ? cand[pivot] & z : !(cand[pivot] & z)) continue;
          if ((cand[a] | cand[b] | cand[pivot]) !== (cand[pivot] | z)) continue;
          const s = make(
            [...bits(cand[pivot] & ~z), ...bits(z)],
            [pivot, a, b],
            [],
            common(size === 2 ? [a, b] : [pivot, a, b]),
            z,
          );
          if (s) yield s;
        }
      }
      return;
    }
    case 'colouring':
      // two cells that are the only places of a digit in a unit have opposite colours: one colour is true, one false
      for (let d = 1; d <= N; d++) {
        const bit = 1 << (d - 1);
        const links = new Map<number, number[]>();
        for (const u of g.units) {
          const fit = u.filter((i) => cand[i] & bit);
          if (fit.length !== 2) continue;
          for (const [a, b] of [fit, [fit[1], fit[0]]]) links.set(a, [...(links.get(a) ?? []), b]);
        }
        const seen = new Set<number>();
        for (const start of links.keys()) {
          if (seen.has(start)) continue;
          const colour = new Map([[start, 0]]);
          const queue = [start];
          for (const i of queue)
            for (const j of links.get(i)!)
              if (!colour.has(j)) {
                colour.set(j, 1 - colour.get(i)!);
                queue.push(j);
              }
          for (const i of queue) seen.add(i);
          if (queue.length < 4) continue;
          const [one, two] = [0, 1].map((c) => queue.filter((i) => colour.get(i) === c));
          // two cells of one colour see each other: that colour is false everywhere
          for (const [bad, good] of [
            [one, two],
            [two, one],
          ])
            if (bad.some((i) => bad.some((j) => sees(i, j))))
              yield {
                strategy,
                digits: [d],
                cells: [...good, ...bad],
                split: good.length,
                units: [],
                remove: bad.map((cell) => ({ cell, mask: bit })),
              };
          // a cell that sees both colours cannot hold the digit
          const s = make(
            [d],
            [...one, ...two],
            [],
            all.filter((i) => one.some((c) => sees(c, i)) && two.some((c) => sees(c, i))),
            bit,
            one.length,
          );
          if (s) yield s;
        }
      }
      return;
    case 'contradiction': {
      // assume a candidate, follow only the digits that then have a single place, and meet a cell or unit without any
      let best: SudokuStep | null = null;
      // the shortest proof, or the first one of at most three digits
      const order = all.filter((i) => cand[i]).sort((x, y) => count(cand[x]) - count(cand[y]));
      for (const i of order)
        for (const d of bits(cand[i])) {
          const s = refute({ N, vals, cand }, i, d);
          if (s && (!best || s.chain!.length < best.chain!.length)) best = s;
          if (best && best.chain!.length <= 3) {
            yield best;
            return;
          }
        }
      if (best) yield best;
    }
  }
}

/** The proof that a candidate is impossible: the digits it forces, reduced to those the contradiction needs. */
function refute({ N, vals, cand }: Board, cell: number, digit: number): SudokuStep | null {
  const g = geometry(N);
  const now = cand.slice();
  const placed = vals.slice();
  const chain: { cell: number; digit: number; needs: number[] }[] = [];
  /** gone.get(cell * 16 + digit): the link of the chain that removed this candidate */
  const gone = new Map<number, number>();
  const put = (i: number, d: number, needs: number[]) => {
    const k = chain.length;
    chain.push({ cell: i, digit: d, needs });
    for (const x of bits(now[i] & ~(1 << (d - 1)))) gone.set(i * 16 + x, k);
    placed[i] = d;
    now[i] = 0;
    for (const j of g.peers[i])
      if (now[j] & (1 << (d - 1))) {
        now[j] &= ~(1 << (d - 1));
        gone.set(j * 16 + d, k);
      }
  };
  const because = (pairs: [number, number][]) => [
    ...new Set(pairs.map(([i, d]) => gone.get(i * 16 + d)).filter((k) => k !== undefined)),
  ];
  const finish = (needs: number[], clash: SudokuStep['clash']): SudokuStep => {
    const keep = new Set([0]);
    const queue = [...needs];
    for (const k of queue)
      if (!keep.has(k)) {
        keep.add(k);
        queue.push(...chain[k].needs);
      }
    return {
      strategy: 'contradiction',
      digits: [digit],
      cells: [cell],
      units: [],
      remove: [{ cell, mask: 1 << (digit - 1) }],
      chain: chain.flatMap((x, k) => (keep.has(k) ? [{ cell: x.cell, digit: x.digit }] : [])),
      clash,
    };
  };
  put(cell, digit, []);
  const lost = (i: number, d: number): [number, number] => [i, d];
  for (let round = 0; round < N * N; round++) {
    // cells first: they are cheap to look through; the units only when no cell decides anything
    let alone = -1;
    for (let i = 0; i < N * N; i++) {
      if (placed[i]) continue;
      if (!now[i]) return finish(because(bits(cand[i]).map((d) => lost(i, d))), { cell: i });
      if (alone < 0 && !(now[i] & (now[i] - 1))) alone = i;
    }
    if (alone >= 0) {
      put(alone, bits(now[alone])[0], because(bits(cand[alone] & ~now[alone]).map((d) => lost(alone, d))));
      continue;
    }
    let found = false;
    for (let k = 0; k < g.units.length && !found; k++) {
      const u = g.units[k];
      let once = 0;
      let twice = 0;
      let have = 0;
      for (const i of u) {
        twice |= once & now[i];
        once |= now[i];
        if (placed[i]) have |= 1 << (placed[i] - 1);
      }
      const why = (d: number) => because(u.filter((i) => cand[i] & ~now[i] & (1 << (d - 1))).map((i) => lost(i, d)));
      const none = ((1 << N) - 1) & ~once & ~have;
      if (none) return finish(why(bits(none)[0]), { unit: unitOf(N, k), digit: bits(none)[0] });
      const only = once & ~twice & ~have;
      if (!only) continue;
      const d = bits(only)[0];
      put(
        u.find((i) => now[i] & (1 << (d - 1)))!,
        d,
        why(d),
      );
      found = true;
    }
    if (!found) return null;
  }
  return null;
}

/** The simplest step on a board, or null when no strategy of the list makes progress. */
export function nextStep(b: Board): SudokuStep | null {
  for (const s of STRATEGIES) for (const step of stepsOf(s, b)) return step;
  return null;
}
const same = (a: SudokuStep, b: SudokuStep) =>
  a.strategy === b.strategy &&
  a.cells.join() === b.cells.join() &&
  a.digits.join() === b.digits.join() &&
  a.place?.cell === b.place?.cell;

/** All steps from a board to the end, or as far as the strategies reach. */
export function solvePath(vals: readonly number[], N: SudokuSize): { steps: SudokuStep[]; solved: boolean } {
  let b = boardOf(vals, N);
  const steps: SudokuStep[] = [];
  for (;;) {
    const s = nextStep(b);
    if (!s) return { steps, solved: b.vals.every(Boolean) };
    steps.push(s);
    b = applyStep(b, s);
  }
}

/**
 * The steps that lead from a board to the next digit: eliminations that this digit does not need are left out. The last
 * step places the digit. Null when the strategies do not reach one.
 */
export function stepsToDigit(vals: readonly number[], N: SudokuSize): SudokuStep[] | null {
  const start = boardOf(vals, N);
  let b = start;
  let path: SudokuStep[] = [];
  for (;;) {
    const s = nextStep(b);
    if (!s) return null;
    path.push(s);
    if (s.place) break;
    b = applyStep(b, s);
  }
  /** the same steps found again on the board that the shorter path leaves (they may remove more), or null */
  const replay = (list: SudokuStep[]): SudokuStep[] | null => {
    let at = start;
    const out: SudokuStep[] = [];
    for (const s of list) {
      let hit: SudokuStep | null = null;
      if (s.strategy === 'contradiction')
        hit = at.cand[s.cells[0]] & (1 << (s.digits[0] - 1)) ? refute(at, s.cells[0], s.digits[0]) : null;
      else
        for (const x of stepsOf(s.strategy, at))
          if (same(x, s)) {
            hit = x;
            break;
          }
      if (!hit) return null;
      out.push(hit);
      at = applyStep(at, hit);
    }
    return out;
  };
  for (let k = path.length - 2; k >= 0; k--) path = replay([...path.slice(0, k), ...path.slice(k + 1)]) ?? path;
  return path;
}
