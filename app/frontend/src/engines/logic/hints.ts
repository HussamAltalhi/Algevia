// Algevia 4.0 Release Y (F10, D-88): the next step of a cell puzzle, told in stages: where to look, why, and only then the
// value. A step is derived from the rules, the clues and the entries on the board, never from the stored solution, by a
// short argument that a person can repeat; the tests compare every step with the solution. When no such argument exists,
// the hint says so and gives a value without a reason. A wrong entry is pointed out first, because every argument would
// build on it. Entries use the values of the players (nonogram and mines: 0 open, 1 shaded or mine, 2 empty or safe).
import { cageHolds, type CagesPuzzle } from './cages.ts';
import { lowBit, popcount } from './common.ts';
import type { CryptarithmPuzzle } from './cryptarithm.ts';
import type { FutoshikiPuzzle } from './futoshiki.ts';
import { runsOf, type KakuroPuzzle, type Run } from './kakuro.ts';
import { narrowSeats, type LogicGridPuzzle } from './logicgrid.ts';
import { magicLines, type MagicPuzzle } from './magic.ts';
import type { MinesPuzzle } from './mines.ts';
import { solveLine, type NonogramPuzzle } from './nonogram.ts';
import { neighbours, type PathPuzzle } from './numberpath.ts';
import type { PatternPuzzle } from './pattern.ts';

/** A sentence of the interface: its key in the strings and the values in it. */
export interface Say {
  k: string;
  v?: Record<string, string | number>;
}
export interface Step {
  /** the cell this step decides, and its value */
  target: number;
  value: number;
  /** the cells to look at */
  cells: number[];
  where: Say;
  why: Say;
  /** the reason already names the value, so the cell itself is shown only with the last stage */
  hidden?: true;
}
export interface Hint extends Omit<Step, 'why'> {
  why: Say | null;
}
export type HintPuzzle =
  | KakuroPuzzle
  | NonogramPuzzle
  | CagesPuzzle
  | FutoshikiPuzzle
  | MagicPuzzle
  | CryptarithmPuzzle
  | PathPuzzle
  | MinesPuzzle
  | LogicGridPuzzle
  | PatternPuzzle;

const single = (m: number) => m !== 0 && (m & (m - 1)) === 0;
/** Text that keeps its left-to-right order inside an Arabic sentence. */
const ltr = (s: string) => `\u2066${s}\u2069`;

/** Every step found on this board, the simplest kind of argument first. The entries must be right. */
export function steps(p: HintPuzzle, vals: readonly number[]): Step[] {
  switch (p.kind) {
    case 'futoshiki':
      return latinSteps(p.n, vals, futoshikiRules(p));
    case 'cages':
      return latinSteps(p.n, vals, cageRules(p));
    case 'kakuro':
      return kakuroSteps(p, vals);
    case 'magic':
      return magicSteps(p, vals);
    case 'cryptarithm':
      return cryptarithmSteps(p, vals);
    case 'nonogram':
      return nonogramSteps(p, vals);
    case 'mines':
      return minesSteps(p, vals);
    case 'numberpath':
    case 'consecutive':
      return pathSteps(p, vals);
    case 'logicgrid':
      return gridSteps(p, vals);
    case 'pattern':
      return p.rows.flatMap((row, i) =>
        vals[i] === row.answer
          ? []
          : [
              {
                target: i,
                value: row.answer,
                cells: [i],
                where: { k: 'hint.at.sequence', v: { n: i + 1 } },
                why: { k: `logic.pat.rule.${row.family}`, v: { d: row.params[0] ?? '', d2: row.params[1] ?? '' } },
              },
            ],
      );
  }
}

/**
 * The hint for a board: a wrong entry first, then a step (for the chosen cell if there is one), then a value without a
 * reason. `open` and `right` describe the entries as the player sees them; `expected` gives the value of a cell.
 */
export function nextHint(
  p: HintPuzzle,
  vals: readonly number[],
  chosen: number,
  rules: {
    editable: (i: number) => boolean;
    entered: (v: number) => boolean;
    right: (i: number, v: number) => boolean;
    expected: (i: number) => number;
  },
): Hint | null {
  const open = (i: number) => rules.editable(i) && !rules.right(i, vals[i]);
  const wrong = vals.findIndex((v, i) => rules.editable(i) && rules.entered(v) && !rules.right(i, v));
  const plain = (target: number, k: string): Hint => ({
    target,
    value: rules.expected(target),
    cells: [target],
    where: { k },
    why: null,
  });
  if (wrong >= 0) return plain(wrong, 'hint.wrong');
  // a nonogram counts an empty cell as right without a mark, but its mark can be the step that leads on
  const all = steps(p, vals).filter((s) => rules.editable(s.target) && !rules.entered(vals[s.target]));
  const step = all.find((s) => s.target === chosen) ?? all[0];
  if (step) return step;
  const target = open(chosen) ? chosen : vals.findIndex((_, i) => open(i));
  return target < 0 ? null : plain(target, 'hint.noStep');
}

// ---------------------------------------------------------------- grids in which every line holds 1..n

interface LatinRules {
  /** narrows the candidates once by the rules of the kind; says for every changed cell which clue did it */
  narrow: (c: number[], by: (Say | null)[]) => void;
}
function latinSteps(n: number, vals: readonly number[], rules: LatinRules): Step[] {
  const full = ((1 << (n + 1)) - 1) & ~1;
  const row = (r: number) => Array.from({ length: n }, (_, c) => r * n + c);
  const col = (c: number) => Array.from({ length: n }, (_, r) => r * n + c);
  const left = (cells: number[]) => cells.reduce((m, i) => m & ~(1 << vals[i]), full) & full;
  const out: Step[] = [];
  const done = new Set<number>();
  const add = (target: number, mask: number, cells: number[], where: Say, why: Say) => {
    if (vals[target] || done.has(target)) return;
    done.add(target);
    out.push({ target, value: lowBit(mask), cells, where, why });
  };
  const atRow = (r: number): Say => ({ k: 'hint.at.row', v: { n: r + 1 } });
  const atCol = (c: number): Say => ({ k: 'hint.at.col', v: { n: c + 1 } });
  const start = vals.map((v, i) => (v ? 1 << v : left(row(Math.floor(i / n))) & left(col(i % n))));
  // 1. the last open cell of a line; 2. row and column together leave one number
  vals.forEach((v, i) => {
    const [r, c] = [Math.floor(i / n), i % n];
    if (v) return;
    if (single(left(row(r)))) add(i, left(row(r)), row(r), atRow(r), { k: 'hint.last' });
    else if (single(left(col(c)))) add(i, left(col(c)), col(c), atCol(c), { k: 'hint.last' });
  });
  start.forEach((m, i) => {
    if (single(m)) add(i, m, row(Math.floor(i / n)), atRow(Math.floor(i / n)), { k: 'hint.cross' });
  });
  // 3. one look at the clues; 4. a number that fits in one cell of a line; 5. the clues compared with each other
  const cand = start.slice();
  const by = new Array<Say | null>(n * n).fill(null);
  const places = (k: string) => {
    for (const [cells, where] of [
      ...Array.from({ length: n }, (_, r) => [row(r), atRow(r)] as const),
      ...Array.from({ length: n }, (_, c) => [col(c), atCol(c)] as const),
    ])
      for (let v = 1; v <= n; v++) {
        if (cells.some((i) => vals[i] === v)) continue;
        const fit = cells.filter((i) => cand[i] & (1 << v));
        if (fit.length === 1) add(fit[0], 1 << v, cells, where, { k });
      }
  };
  places('hint.only');
  for (let round = 0; round < 12; round++) {
    const before = cand.join();
    rules.narrow(cand, by);
    cand.forEach((m, i) => {
      if (!single(m) || vals[i]) return;
      const at = Math.floor(i / n);
      if (round === 0) add(i, m, row(at), atRow(at), by[i] ?? { k: 'hint.cross' });
      else add(i, m, row(at), atRow(at), { k: 'hint.compare' });
    });
    places('hint.onlyClues');
    // a cell with one candidate takes it away from its row and column
    cand.forEach((m, i) => {
      if (!single(m)) return;
      for (const j of [...row(Math.floor(i / n)), ...col(i % n)]) if (j !== i) cand[j] &= ~m;
    });
    if (cand.join() === before) break;
  }
  return out;
}
function futoshikiRules(p: FutoshikiPuzzle): LatinRules {
  return {
    narrow: (c, by) => {
      for (let changed = true; changed;) {
        changed = false;
        for (const [a, b] of p.rel) {
          // a < b: a stays below the largest candidate of b, b above the smallest of a
          const na = c[a] & ((1 << (31 - Math.clz32(c[b]))) - 1);
          const nb = c[b] & ~((1 << (lowBit(c[a]) + 1)) - 1);
          if (!na || !nb) return;
          if (na !== c[a]) by[a] = { k: 'hint.signs' };
          if (nb !== c[b]) by[b] = { k: 'hint.signs' };
          changed ||= na !== c[a] || nb !== c[b];
          c[a] = na;
          c[b] = nb;
        }
      }
    },
  };
}
function cageRules(p: CagesPuzzle): LatinRules {
  const sees = (a: number, b: number) => Math.floor(a / p.n) === Math.floor(b / p.n) || a % p.n === b % p.n;
  return {
    narrow: (c, by) => {
      const next = c.slice();
      for (const cage of p.cages) {
        const allowed = cage.cells.map(() => 0);
        const pick: number[] = [];
        const rec = (k: number) => {
          if (k === cage.cells.length) {
            if (cageHolds(cage.op, cage.target, pick)) pick.forEach((v, j) => (allowed[j] |= 1 << v));
            return;
          }
          for (let m = c[cage.cells[k]]; m; m &= m - 1) {
            const v = lowBit(m);
            if (pick.some((w, j) => w === v && sees(cage.cells[j], cage.cells[k]))) continue;
            pick.push(v);
            rec(k + 1);
            pick.pop();
          }
        };
        rec(0);
        cage.cells.forEach((i, k) => {
          if (!allowed[k] || allowed[k] === c[i]) return;
          next[i] = allowed[k];
          by[i] = { k: 'hint.cage', v: { cage: ltr(`${cage.target}${cage.op === '=' ? '' : cage.op}`) } };
        });
      }
      next.forEach((m, i) => (c[i] = m));
    },
  };
}

// ---------------------------------------------------------------- sums in runs

function kakuroSteps(p: KakuroPuzzle, vals: readonly number[]): Step[] {
  const S = p.size;
  const { across, down } = runsOf(S, p.block);
  const runs = [
    ...across.map((r) => ({ ...r, sum: p.across[r.clue], dir: 'across' as const })),
    ...down.map((r) => ({ ...r, sum: p.down[r.clue], dir: 'down' as const })),
  ];
  type R = Run & { sum: number; dir: 'across' | 'down' };
  const at = (r: R): Say => ({
    k: `hint.at.${r.dir}`,
    v: { sum: r.sum, n: r.dir === 'across' ? Math.floor(r.clue / S) : r.clue % S },
  });
  const out: Step[] = [];
  const done = new Set<number>();
  const add = (target: number, value: number, r: R, why: Say) => {
    if (vals[target] || done.has(target)) return;
    done.add(target);
    out.push({ target, value, cells: r.cells, where: at(r), why });
  };
  for (const r of runs) {
    const open = r.cells.filter((i) => !vals[i]);
    const rest = r.sum - r.cells.reduce((s, i) => s + vals[i], 0);
    if (open.length === 1 && rest >= 1 && rest <= 9) add(open[0], rest, r, { k: 'hint.runLast', v: { sum: r.sum } });
  }
  const cand = p.block.map((b, i) => (b ? 0 : vals[i] ? 1 << vals[i] : 1022));
  /** the digits that can stand in each cell of a run, given the candidates of its cells */
  const fit = (r: R): number[] => {
    const n = r.cells.length;
    const sum = (m: number) => {
      let s = 0;
      for (let x = m; x; x &= x - 1) s += lowBit(x);
      return s;
    };
    // done[k]: the digit sets the first k cells can use; ok[k]: the sets from which cells k… can finish the sum
    const used: Set<number>[] = [new Set([0])];
    for (let k = 0; k < n; k++) {
      const next = new Set<number>();
      for (const m of used[k]) for (let x = cand[r.cells[k]] & ~m; x; x &= x - 1) next.add(m | (x & -x));
      used.push(next);
    }
    let ok = new Set([...used[n]].filter((m) => sum(m) === r.sum));
    const allowed = new Array<number>(n).fill(0);
    for (let k = n - 1; k >= 0; k--) {
      const before = new Set<number>();
      for (const m of used[k])
        for (let x = cand[r.cells[k]] & ~m; x; x &= x - 1)
          if (ok.has(m | (x & -x))) {
            allowed[k] |= x & -x;
            before.add(m);
          }
      ok = before;
    }
    return allowed;
  };
  const runAt = new Map<number, R[]>();
  for (const r of runs) for (const i of r.cells) runAt.set(i, [...(runAt.get(i) ?? []), r]);
  for (let round = 0; round < 12; round++) {
    const next = cand.slice();
    for (const r of runs) fit(r).forEach((m, k) => (next[r.cells[k]] &= m));
    const changed = next.some((m, i) => m !== cand[i]);
    next.forEach((m, i) => (cand[i] = m));
    cand.forEach((m, i) => {
      if (!single(m) || vals[i]) return;
      const [a, b] = runAt.get(i)!;
      add(
        i,
        lowBit(m),
        a.cells.length <= b.cells.length ? a : b,
        round === 0
          ? { k: 'hint.runCross', v: { a: a.dir === 'across' ? a.sum : b.sum, b: a.dir === 'across' ? b.sum : a.sum } }
          : { k: 'hint.compare' },
      );
    });
    if (!changed) break;
  }
  return out;
}

// ---------------------------------------------------------------- magic squares

function magicSteps(p: MagicPuzzle, vals: readonly number[]): Step[] {
  const n = p.n;
  const lines = magicLines(n);
  const at = (k: number): Say =>
    k < n
      ? { k: 'hint.at.row', v: { n: k + 1 } }
      : k < 2 * n
        ? { k: 'hint.at.col', v: { n: k - n + 1 } }
        : { k: 'hint.at.diagonal' };
  const out: Step[] = [];
  const done = new Set<number>();
  const add = (s: Step) => {
    if (vals[s.target] || done.has(s.target)) return;
    done.add(s.target);
    out.push(s);
  };
  const sum = (cells: number[]) => cells.reduce((s, i) => s + vals[i], 0);
  lines.forEach((cells, k) => {
    const open = cells.filter((i) => !vals[i]);
    if (open.length === 1)
      add({
        target: open[0],
        value: p.magic - sum(cells),
        cells,
        where: at(k),
        why: { k: 'hint.magicLast', v: { s: sum(cells), m: p.magic } },
      });
  });
  const unused = p.values.filter((v) => !vals.includes(v));
  const cand = vals.map((x, i) =>
    x
      ? []
      : unused.filter((v) =>
          lines.every((cells) => {
            if (!cells.includes(i)) return true;
            const others = cells.filter((j) => j !== i && !vals[j]).length;
            const rest = p.magic - sum(cells) - v;
            if (others === 0) return rest === 0;
            const free = unused.filter((w) => w !== v);
            if (others === 1) return free.includes(rest);
            const low = free.slice(0, others).reduce((a, b) => a + b, 0);
            const high = free.slice(-others).reduce((a, b) => a + b, 0);
            return low <= rest && rest <= high;
          }),
        ),
  );
  cand.forEach((c, i) => {
    if (c.length !== 1) return;
    const k = lines.findIndex((l) => l.includes(i) && l.filter((j) => !vals[j]).length === 2);
    const line = k < 0 ? Math.floor(i / n) : k;
    add({ target: i, value: c[0], cells: lines[line], where: at(line), why: { k: 'hint.magicPair' } });
  });
  for (const v of unused) {
    const fit = cand.flatMap((c, i) => (c.includes(v) ? [i] : []));
    if (fit.length === 1)
      add({
        target: fit[0],
        value: v,
        cells: vals.flatMap((x, i) => (x ? [] : [i])),
        where: { k: 'hint.at.number', v: { v } },
        why: { k: 'hint.magicPlace', v: { v } },
      });
  }
  return out;
}

// ---------------------------------------------------------------- cryptarithms

function cryptarithmSteps(p: CryptarithmPuzzle, vals: readonly number[]): Step[] {
  // a − b = r is read as r + b = a, so one rule for the columns is enough
  const [adds, total] = p.op === '+' ? [p.terms.slice(0, -1), p.terms.at(-1)!] : [[p.terms[1], p.terms[2]], p.terms[0]];
  const width = Math.max(...p.terms.map((x) => x.length));
  const digit = (term: number[], c: number) => term[term.length - 1 - c];
  const known = vals.filter((v) => v >= 0).reduce((m, v) => m | (1 << v), 0);
  // only a number of several digits cannot begin with 0
  const first = new Set(p.terms.filter((x) => x.length > 1).map((x) => x[0]));
  const start = vals.map((v, id) => (v >= 0 ? 1 << v : 1023 & ~known & (first.has(id) ? ~1 : ~0)));
  const dom = start.slice();
  // carry[c]: the carries that can enter column c (bit mask); nothing enters the first or leaves the last
  const carry = Array.from({ length: width + 1 }, (_, c) => (c === 0 || c === width ? 1 : (1 << adds.length) - 1));
  const letters = Array.from({ length: width }, (_, c) => [
    ...new Set([...adds, total].map((x) => digit(x, c)).filter((x) => x !== undefined)),
  ]);
  const out: Step[] = [];
  const done = new Set<number>();
  /** tries the digits `d` of one column: those that suit it, and the carries that go with them */
  const tryColumn = (c: number, d: readonly number[]) => {
    const seen = new Array<number>(d.length).fill(0);
    let into = 0;
    let away = 0;
    const pick = new Map<number, number>();
    const rec = (k: number) => {
      if (k === letters[c].length) {
        const s = adds.reduce((a, x) => a + (pick.get(digit(x, c)) ?? 0), 0);
        const want = pick.get(digit(total, c)) ?? 0;
        for (let q = 0; q < adds.length; q++) {
          const o = Math.floor((s + q) / 10);
          if (!(carry[c] & (1 << q)) || (s + q) % 10 !== want || !(carry[c + 1] & (1 << o))) continue;
          into |= 1 << q;
          away |= 1 << o;
          for (const [id, x] of pick) seen[id] |= 1 << x;
        }
        return;
      }
      const id = letters[c][k];
      for (let m = d[id]; m; m &= m - 1) {
        const x = lowBit(m);
        if ([...pick.values()].includes(x)) continue;
        pick.set(id, x);
        rec(k + 1);
        pick.delete(id);
      }
    };
    rec(0);
    return { seen, into, away };
  };
  /** narrows the letters and the carries of one column */
  const column = (c: number) => {
    const { seen, into, away } = tryColumn(c, dom);
    let changed = false;
    for (const id of letters[c]) {
      if (!seen[id] || seen[id] === dom[id]) continue;
      dom[id] = seen[id];
      changed = true;
    }
    if (into && into !== carry[c]) changed = !!(carry[c] = into);
    if (away && away !== carry[c + 1]) changed = !!(carry[c + 1] = away);
    return changed;
  };
  const collect = (c: number, d: readonly number[], k: string) => {
    for (const id of letters[c])
      if (vals[id] < 0 && single(d[id]) && !done.has(id)) {
        done.add(id);
        out.push({
          target: id,
          value: lowBit(d[id]),
          cells: letters[c],
          where: { k: 'hint.at.column', v: { n: c + 1 } },
          why: { k },
        });
      }
  };
  // from the right: while the carry into a column is known, the column can be worked out by itself
  for (let c = 0; c < width; c++) {
    if (single(carry[c])) collect(c, tryColumn(c, start).seen, 'hint.column');
    column(c);
  }
  // then the columns compared with each other
  for (let c = 0; c < width; c++) collect(c, dom, 'hint.columnMore');
  for (let round = 0; round < 12; round++) {
    let changed = false;
    for (let c = width - 1; c >= 0; c--) {
      changed = column(c) || changed;
      collect(c, dom, 'hint.columnMore');
    }
    dom.forEach((m, id) => {
      if (!single(m)) return;
      dom.forEach((x, j) => {
        if (j === id || !(x & m)) return;
        dom[j] = x & ~m;
        changed = true;
      });
    });
    if (!changed) break;
  }
  return out;
}

// ---------------------------------------------------------------- nonograms

function nonogramSteps(p: NonogramPuzzle, vals: readonly number[]): Step[] {
  const n = p.n;
  const out: Step[] = [];
  const line = (cells: number[], runs: number[], where: Say) => {
    const now = cells.map((i) => (vals[i] === 0 ? -1 : vals[i] === 1 ? 1 : 0));
    const then = solveLine(now, runs);
    if (!then) return;
    cells.forEach((i, k) => {
      if (now[k] === -1 && then[k] !== -1)
        out.push({
          target: i,
          value: then[k] === 1 ? 1 : 2,
          cells,
          where,
          why: { k: 'hint.line', v: { clue: ltr(runs.join(' ') || '0') } },
        });
    });
  };
  for (let k = 0; k < n; k++) {
    line(
      Array.from({ length: n }, (_, c) => k * n + c),
      p.rowClues[k],
      { k: 'hint.at.row', v: { n: k + 1 } },
    );
    line(
      Array.from({ length: n }, (_, r) => r * n + k),
      p.colClues[k],
      { k: 'hint.at.col', v: { n: k + 1 } },
    );
  }
  // shaded cells first: only they are needed for the picture
  return [...out.filter((s) => s.value === 1), ...out.filter((s) => s.value === 2)];
}

// ---------------------------------------------------------------- mines

function minesSteps(p: MinesPuzzle, vals: readonly number[]): Step[] {
  const n = p.n;
  const out: Step[] = [];
  const cell = (i: number) => ({ r: Math.floor(i / n) + 1, c: (i % n) + 1 });
  const clues = p.clues.flatMap((clue, i) => {
    if (clue < 0) return [];
    const near = neighbours(n, i, true).filter((j) => p.clues[j] < 0);
    const open = near.filter((j) => vals[j] === 0);
    return open.length ? [{ i, clue, open, need: clue - near.filter((j) => vals[j] === 1).length }] : [];
  });
  const add = (targets: number[], value: number, cells: number[], where: Say, why: Say) => {
    for (const target of targets) out.push({ target, value, cells, where, why });
  };
  for (const x of clues) {
    const where: Say = { k: 'hint.at.clue', v: { n: x.clue, ...cell(x.i) } };
    if (x.need === 0) add(x.open, 2, [x.i, ...x.open], where, { k: 'hint.minesDone' });
    else if (x.need === x.open.length) add(x.open, 1, [x.i, ...x.open], where, { k: 'hint.minesAll' });
  }
  for (const a of clues)
    for (const b of clues) {
      // b needs so many more mines than a that all its own cells are mines; then a's own cells are safe
      const own = b.open.filter((j) => !a.open.includes(j));
      const other = a.open.filter((j) => !b.open.includes(j));
      if (a === b || own.length === b.open.length || b.need - a.need !== own.length) continue;
      const v = { r: cell(a.i).r, c: cell(a.i).c, r2: cell(b.i).r, c2: cell(b.i).c };
      const where: Say = { k: 'hint.at.clues2', v };
      const cells = [a.i, b.i, ...a.open, ...own];
      const why: Say = own.length ? { k: 'hint.minesTwo', v: { n: own.length } } : { k: 'hint.minesSame' };
      add(own, 1, cells, where, why);
      add(other, 2, cells, where, why);
    }
  const open = vals.flatMap((v, i) => (p.clues[i] < 0 && v === 0 ? [i] : []));
  const rest = p.total - vals.filter((v) => v === 1).length;
  if (open.length && (rest === 0 || rest === open.length))
    add(open, rest === 0 ? 2 : 1, open, { k: 'hint.at.total', v: { n: p.total } }, { k: 'hint.minesTotal' });
  return out;
}

// ---------------------------------------------------------------- number paths

function pathSteps(p: PathPuzzle, vals: readonly number[]): Step[] {
  const n = p.n;
  const diag = p.kind === 'numberpath';
  const where = new Map(vals.flatMap((v, i) => (v ? [[v, i] as const] : [])));
  const known = [...where.keys()].sort((a, b) => a - b);
  /** steps through free cells from a cell to every free cell */
  const reach = (from: number) => {
    const d = new Array<number>(n * n).fill(Infinity);
    d[from] = 0;
    const queue = [from];
    for (const i of queue)
      for (const j of neighbours(n, i, diag))
        if (!vals[j] && d[j] === Infinity) {
          d[j] = d[i] + 1;
          queue.push(j);
        }
    return d;
  };
  const out: Step[] = [];
  const numbersAt = new Map<number, { x: number; a: number; b: number }[]>();
  for (let k = 1; k < known.length; k++) {
    const [a, b] = [known[k - 1], known[k]];
    if (b - a < 2) continue;
    const [da, db] = [reach(where.get(a)!), reach(where.get(b)!)];
    for (let x = a + 1; x < b; x++) {
      const fit = vals.flatMap((v, i) =>
        // without diagonals every step changes the colour of the chessboard, so the parity must agree as well
        !v && da[i] <= x - a && db[i] <= b - x && (diag || (x - a - da[i]) % 2 === 0) ? [i] : [],
      );
      for (const i of fit) numbersAt.set(i, [...(numbersAt.get(i) ?? []), { x, a, b }]);
      if (fit.length === 1)
        out.push({
          target: fit[0],
          value: x,
          cells: [where.get(a)!, where.get(b)!],
          where: { k: 'hint.at.gap', v: { a, b } },
          why: { k: 'hint.pathNumber', v: { x, a, b } },
          hidden: true,
        });
    }
  }
  for (const [i, xs] of numbersAt)
    if (xs.length === 1)
      out.push({
        target: i,
        value: xs[0].x,
        cells: [where.get(xs[0].a)!, where.get(xs[0].b)!],
        where: { k: 'hint.at.gap', v: { a: xs[0].a, b: xs[0].b } },
        why: { k: 'hint.pathCell' },
      });
  return out;
}

// ---------------------------------------------------------------- logic grids

function gridSteps(p: LogicGridPuzzle, vals: readonly number[]): Step[] {
  const { m } = p;
  const k = p.cats.length;
  const start = new Array<number>(k * m).fill((1 << m) - 1);
  vals.forEach((v, i) => {
    if (v) start[Math.floor(i / m) * m + v - 1] = 1 << (i % m);
  });
  const seat = (use: number[], item: number) => {
    const d = start.slice();
    return narrowSeats(
      m,
      k,
      use.map((c) => p.clues[c]),
      d,
    ) && popcount(d[item]) === 1
      ? lowBit(d[item])
      : -1;
  };
  const all = p.clues.map((_, c) => c);
  const out: (Step & { n: number })[] = [];
  for (let item = 0; item < k * m; item++) {
    const c = Math.floor(item / m);
    const v = (item % m) + 1;
    if (vals.slice(c * m, c * m + m).includes(v)) continue;
    const q = seat(all, item);
    if (q < 0) continue;
    // drop every clue that the conclusion does not need
    let need = all;
    for (const x of all) {
      const less = need.filter((y) => y !== x);
      if (seat(less, item) === q) need = less;
    }
    out.push({
      target: c * m + q,
      value: v,
      cells: Array.from({ length: m }, (_, i) => c * m + i),
      where: need.length
        ? { k: 'hint.at.lgClues', v: { n: ltr(need.map((x) => x + 1).join(', ')) } }
        : { k: 'hint.at.category', v: { cat: `@logic.lg.cat.${p.cats[c].id}` } },
      why: { k: need.length ? 'hint.lgClues' : 'hint.last' },
      n: need.length,
    });
  }
  return out.sort((a, b) => a.n - b.n);
}
