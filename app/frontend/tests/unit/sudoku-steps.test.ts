// Release Y (F09, D-88): the Sudoku strategies. Every step, on every board on the way, may remove only candidates that the
// solution does not need and place only its digits. Hand-made boards show each advanced strategy on its own.
import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../../src/core/types.ts';
import {
  ADVANCED,
  applyStep,
  boardOf,
  nextStep,
  solvePath,
  STRATEGIES,
  stepsOf,
  stepsToDigit,
  type Board,
  type Strategy,
  type SudokuStep,
} from '../../src/engines/puzzles/sudoku-steps.ts';
import { generateSudoku, grade, type SudokuPuzzle, type SudokuSize } from '../../src/engines/puzzles/sudoku.ts';

const sound = (s: SudokuStep, solution: number[]) =>
  (!s.place || solution[s.place.cell] === s.place.digit) &&
  s.remove.every((r) => !(r.mask & (1 << (solution[r.cell] - 1)))) &&
  (!!s.place || s.remove.length > 0);
const puzzles = (N: SudokuSize, levels: Difficulty[], from: number, to: number) => {
  const out: SudokuPuzzle[] = [];
  for (const level of levels)
    for (let s = from; s < to; s++) {
      const p = generateSudoku(N, level, `strategy${s}`, 6);
      if (p) out.push(p);
    }
  return out;
};

describe('explained Sudoku steps (F09)', () => {
  const run = (list: SudokuPuzzle[]) => {
    const used = new Set<Strategy>();
    for (const p of list) {
      const path = solvePath(p.puzzle, p.size);
      expect(path.solved, p.id).toBe(true);
      let b = boardOf(p.puzzle, p.size);
      for (const s of path.steps) {
        // all steps of the pattern strategies on this board, not only the chosen one
        for (const x of STRATEGIES)
          if (x !== 'contradiction')
            for (const y of stepsOf(x, b)) expect(sound(y, p.solution), `${p.id} ${x} ${y.cells}`).toBe(true);
        expect(sound(s, p.solution), `${p.id} ${s.strategy}`).toBe(true);
        used.add(s.strategy);
        b = applyStep(b, s);
      }
      expect(b.vals).toEqual(p.solution);
    }
    return used;
  };
  it('4×4 and 6×6: every puzzle is solved by explained steps', () => {
    run(puzzles(4, [1, 2], 0, 10));
    run(puzzles(6, [1, 2, 3, 4, 5], 0, 8));
  });
  it.each([0, 4])('9×9, levels 1 to 4, group %i: solved, and every step agrees with the solution', (from) => {
    run(puzzles(9, [1, 2, 3, 4], from, from + 4));
  });
  it.each([0, 3, 6, 9])('9×9, level 5, group %i: solved, and every step agrees with the solution', (from) => {
    const used = run(puzzles(9, [5], from, from + 3));
    expect([...used].some((s) => ADVANCED.includes(s) || s === 'x_wing')).toBe(true);
  });

  it('the grader and the levels are untouched: puzzles below level 5 need no advanced strategy', () => {
    for (const p of puzzles(9, [2, 3, 4], 20, 24)) {
      expect(grade(p.puzzle, 9).hardest).toBe(p.hardestTechnique);
      expect(
        solvePath(p.puzzle, 9).steps.every((s) => !ADVANCED.includes(s.strategy)),
        p.id,
      ).toBe(true);
    }
  });

  it('the steps to the next digit end with it, each on the board the steps before leave, and none is spare', () => {
    for (const p of puzzles(9, [3, 5], 30, 33)) {
      const vals = p.puzzle.slice();
      for (let k = 0; k < 25 && vals.some((v) => !v); k++) {
        const path = stepsToDigit(vals, 9)!;
        let b = boardOf(vals, 9);
        path.forEach((s, i) => {
          expect(sound(s, p.solution), `${p.id} ${s.strategy}`).toBe(true);
          expect(!!s.place).toBe(i === path.length - 1);
          b = applyStep(b, s);
        });
        const { cell, digit } = path.at(-1)!.place!;
        expect(b.vals[cell]).toBe(digit);
        vals[cell] = digit;
      }
    }
  });
});

describe('each strategy on a board made for it', () => {
  /** An empty 9×9 board on which only the named candidates are restricted: cell → digits. */
  const board = (cells: Record<string, string>, only: Record<number, string[]> = {}): Board => {
    const cand = new Array<number>(81).fill(511);
    const at = (name: string) => (Number(name[1]) - 1) * 9 + Number(name[3]) - 1;
    for (const [name, digits] of Object.entries(cells))
      cand[at(name)] = [...digits].reduce((m, d) => m | (1 << (Number(d) - 1)), 0);
    // only: a digit that stays in these cells of the rows or columns named by them
    for (const [d, names] of Object.entries(only)) {
      const rows = new Set(names.map((x) => Number(x[1]) - 1));
      const keep = new Set(names.map(at));
      for (let i = 0; i < 81; i++) if (rows.has(Math.floor(i / 9)) && !keep.has(i)) cand[i] &= ~(1 << (Number(d) - 1));
    }
    return { N: 9, vals: new Array<number>(81).fill(0), cand };
  };
  const first = (s: Strategy, b: Board) => [...stepsOf(s, b)][0];
  const gone = (s: SudokuStep) => s.remove.map((r) => `R${Math.floor(r.cell / 9) + 1}C${(r.cell % 9) + 1}`);

  it('swordfish: a digit in two or three cells of three rows, all in the same three columns', () => {
    const b = board({}, { 5: ['R1C2', 'R1C5', 'R4C5', 'R4C8', 'R7C2', 'R7C8'] });
    const s = first('swordfish', b);
    expect(s.digits).toEqual([5]);
    expect(s.units.map((u) => `${u.t}${u.n}`)).toEqual(['row1', 'row4', 'row7', 'col2', 'col5', 'col8']);
    // six rows are left, three columns: 18 cells lose the 5
    expect(gone(s).length).toBe(18);
    expect(gone(s)).toContain('R2C2');
  });
  it('XY-wing: the cells that see both wings lose the shared digit', () => {
    const s = first('xy_wing', board({ R1C1: '12', R1C5: '13', R5C1: '23' }));
    expect([s.digits.at(-1), gone(s)]).toEqual([3, ['R5C5']]);
  });
  it('XYZ-wing: only cells that see all three lose the digit', () => {
    const s = first('xyz_wing', board({ R1C1: '123', R1C5: '13', R2C2: '23' }));
    expect(s.digits.at(-1)).toBe(3);
    expect(gone(s).sort()).toEqual(['R1C2', 'R1C3']);
  });
  it('naked and hidden triple', () => {
    const n = first('naked_triple', board({ R1C1: '12', R1C5: '23', R1C9: '13' }));
    expect([n.digits, gone(n).length]).toEqual([[1, 2, 3], 6]);
    const only = { 1: ['R1C1', 'R1C5'], 2: ['R1C5', 'R1C9'], 3: ['R1C1', 'R1C9'] };
    const h = first('hidden_triple', board({}, only));
    expect(h.digits).toEqual([1, 2, 3]);
    expect(gone(h)).toEqual(['R1C1', 'R1C5', 'R1C9']);
  });
  it('colouring: a cell that sees both colours loses the digit', () => {
    // the 7 has two cells in row 1, in column 1 and in row 6: a chain R1C5 – R1C1 – R6C1 – R6C6
    const b = board({}, { 7: ['R1C1', 'R1C5', 'R6C1', 'R6C6'] });
    for (let r = 0; r < 9; r++) if (r !== 0 && r !== 5) b.cand[r * 9] &= ~(1 << 6);
    const s = first('colouring', b);
    expect(s.digits).toEqual([7]);
    // the ends have opposite colours: whatever sees both (by column and box) cannot be 7
    expect(gone(s)).toEqual(expect.arrayContaining(['R2C6', 'R3C6', 'R4C5', 'R5C5']));
  });
  it('assume and refute: the chain is a proof that can be followed', () => {
    let checked = 0;
    for (const p of puzzles(9, [5], 0, 4)) checked += follow(p);
    expect(checked).toBeGreaterThan(0);
  });
  /** Follows every refutation on the way through a puzzle; the number of them. */
  function follow(p: SudokuPuzzle): number {
    let b = boardOf(p.puzzle, 9);
    let checked = 0;
    for (;;) {
      const s = nextStep(b);
      if (!s) break;
      if (s.strategy === 'contradiction') {
        checked++;
        const c = s.chain!;
        expect(c[0]).toEqual({ cell: s.cells[0], digit: s.digits[0] });
        // put the digits of the chain on the board: the cell or unit named has no place left
        let x: Board = b;
        for (const { cell, digit } of c) x = applyStep(x, { ...s, place: { cell, digit }, remove: [] });
        if ('cell' in s.clash!) expect(x.vals[s.clash.cell] || x.cand[s.clash.cell]).toBe(0);
        else {
          const { unit, digit } = s.clash!;
          const inUnit = (i: number) =>
            unit.t === 'row'
              ? Math.floor(i / 9) === unit.n - 1
              : unit.t === 'col'
                ? i % 9 === unit.n - 1
                : Math.floor(Math.floor(i / 9) / 3) * 3 + Math.floor((i % 9) / 3) === unit.n - 1;
          const cells = x.cand.flatMap((_, i) => (inUnit(i) ? [i] : []));
          expect(cells.length).toBe(9);
          expect(cells.some((i) => x.cand[i] & (1 << (digit - 1)))).toBe(false);
          expect(cells.some((i) => x.vals[i] === digit)).toBe(false);
        }
      }
      b = applyStep(b, s);
    }
    return checked;
  }
});
