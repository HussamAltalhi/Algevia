// Algevia 4.0 Release Y (F10, D-88): the next step of an arithmetic crossword, told in stages: which equation, why, then
// the number. The argument uses the equations, the entries and the numbers that are still free, never the stored
// solution; only a wrong entry is recognised by it, and it is pointed out first, because every step would build on it.
import { calc, numberCells, type ArithCrossPuzzle } from './arithcross.ts';

export interface ArithHint {
  cell: number;
  value: number;
  /** the equations to look at */
  eqs: number[];
  /** wrong: the entry of the cell is not right · last: one number of the equation is missing · one: of the free numbers a
   *  single one is possible in the cell by this equation · both: by the two equations through it · more: after striking
   *  out in the other equations what does not suit · none: no such argument, the number is given without a reason */
  why: 'wrong' | 'last' | 'one' | 'both' | 'more' | 'none';
}
type Rules = Pick<ArithCrossPuzzle, 'cols' | 'eqs' | 'givens' | 'bank'>;
type Domain = Map<number, Set<number>>;

/** The numbers that are not on the board yet, each as often as it is free. */
function freeNumbers(p: Rules, vals: readonly number[]): Map<number, number> {
  const free = new Map<number, number>();
  for (const v of p.bank) free.set(v, (free.get(v) ?? 0) + 1);
  vals.forEach((v, i) => {
    if (v && !p.givens[i]) free.set(v, (free.get(v) ?? 0) - 1);
  });
  return new Map([...free].filter(([, n]) => n > 0));
}

/** What one equation leaves possible in its open cells, when each open cell takes a free number of its domain. */
function tryEquation(
  op: ArithCrossPuzzle['eqs'][number]['op'],
  cells: readonly number[],
  vals: readonly number[],
  free: ReadonlyMap<number, number>,
  dom: Domain,
): Domain {
  const seen: Domain = new Map(cells.filter((i) => !vals[i]).map((i) => [i, new Set<number>()]));
  const options = cells.map((i) => (vals[i] ? [vals[i]] : [...(dom.get(i) ?? free.keys())]));
  for (const a of options[0])
    for (const b of options[1]) {
      const c = calc(a, op, b);
      if (!options[2].includes(c)) continue;
      const now = [a, b, c];
      // a number that is free once cannot stand in two of the cells
      const used = now.filter((_, k) => !vals[cells[k]]);
      if (used.some((v) => used.filter((w) => w === v).length > (free.get(v) ?? 0))) continue;
      cells.forEach((i, k) => seen.get(i)?.add(now[k]));
    }
  return seen;
}

/** Every step found on this board, the simplest argument first. The entries must be right. */
export function arithSteps(p: Rules, vals: readonly number[]): ArithHint[] {
  const free = freeNumbers(p, vals);
  const eqs = p.eqs.map((e) => ({ op: e.op, cells: numberCells(e, p.cols) }));
  const through = (i: number) => eqs.flatMap((e, k) => (e.cells.includes(i) ? [k] : []));
  const open = [...new Set(eqs.flatMap((e) => e.cells))].filter((i) => !vals[i]);
  const all: Domain = new Map(open.map((i) => [i, new Set(free.keys())]));
  const out: ArithHint[] = [];
  const done = new Set<number>();
  const add = (cell: number, left: ReadonlySet<number>, at: number[], why: ArithHint['why']) => {
    if (left.size !== 1 || done.has(cell)) return;
    done.add(cell);
    out.push({ cell, value: [...left][0], eqs: at, why });
  };
  const first = eqs.map((e) => tryEquation(e.op, e.cells, vals, free, all));
  first.forEach((d, k) => d.size === 1 && d.forEach((left, i) => add(i, left, [k], 'last')));
  first.forEach((d, k) => d.forEach((left, i) => add(i, left, [k], 'one')));
  const meet = (sets: Set<number>[]) => new Set([...sets[0]].filter((v) => sets.every((x) => x.has(v))));
  for (const i of open) {
    const at = through(i);
    if (at.length > 1) add(i, meet(at.map((k) => first[k].get(i)!)), at, 'both');
  }
  // strike out what a crossing equation does not allow, until nothing changes any more
  const dom: Domain = new Map(open.map((i) => [i, meet(through(i).map((k) => first[k].get(i)!))]));
  for (let changed = true, round = 0; changed && round < 20; round++) {
    changed = false;
    for (const e of eqs)
      for (const [i, left] of tryEquation(e.op, e.cells, vals, free, dom))
        if (left.size && left.size < dom.get(i)!.size) {
          dom.set(i, left);
          changed = true;
        }
    for (const i of open) add(i, dom.get(i)!, through(i), 'more');
  }
  return out;
}

/** The hint for a board: a wrong entry first, then a step (for the chosen cell if there is one), then a number without a
 *  reason. */
export function arithHint(p: ArithCrossPuzzle, vals: readonly number[], chosen: number): ArithHint | null {
  const cells = [...new Set(p.eqs.flatMap((e) => numberCells(e, p.cols)))].filter((i) => !p.givens[i]);
  const at = (i: number) => p.eqs.flatMap((e, k) => (numberCells(e, p.cols).includes(i) ? [k] : []));
  const pick = (list: number[]) => (list.includes(chosen) ? chosen : list[0]);
  const wrong = cells.filter((i) => vals[i] && vals[i] !== p.solution[i]);
  if (wrong.length) {
    const cell = pick(wrong);
    return { cell, value: p.solution[cell], eqs: at(cell), why: 'wrong' };
  }
  const steps = arithSteps(p, vals);
  const step = steps.find((s) => s.cell === chosen) ?? steps[0];
  if (step) return step;
  const open = cells.filter((i) => !vals[i]);
  if (!open.length) return null;
  const cell = pick(open);
  return { cell, value: p.solution[cell], eqs: at(cell), why: 'none' };
}
