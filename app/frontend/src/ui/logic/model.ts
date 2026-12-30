// Release F (D-68): one game model for the cell puzzles — values, check, hint, reveal, completion by the independent rule
// checkers. Apart from the player (Release Y), so that the tests judge with exactly the rule of the page.
import { checkCages } from '../../engines/logic/cages.ts';
import { checkCryptarithm } from '../../engines/logic/cryptarithm.ts';
import { checkFutoshiki } from '../../engines/logic/futoshiki.ts';
import type { LogicPuzzle } from '../../engines/logic/index.ts';
import { checkKakuro } from '../../engines/logic/kakuro.ts';
import { checkLogicGrid } from '../../engines/logic/logicgrid.ts';
import { checkMagic } from '../../engines/logic/magic.ts';
import { checkMines } from '../../engines/logic/mines.ts';
import { checkNonogram } from '../../engines/logic/nonogram.ts';
import { checkPath } from '../../engines/logic/numberpath.ts';

/** Release L (D-74): number search, sliding tiles and memory pairs have their own players; the rest share one model. */
type OwnPlayer = 'numsearch' | 'sliding' | 'memory' | 'chess' | 'cryptogram' | 'anagram' | 'arithcross' | 'mental';
export type GridPuzzle = Exclude<LogicPuzzle, { kind: OwnPlayer }>;
/** The value of an empty answer of a pattern puzzle (any integer is a possible answer, so the blank is outside their
 *  range). */
export const PATTERN_BLANK = Number.MIN_SAFE_INTEGER;

export interface Model {
  initial: number[];
  editable: (i: number) => boolean;
  /** the value a hint or the reveal puts in cell i */
  expected: (i: number) => number;
  right: (i: number, v: number) => boolean;
  entered: (v: number) => boolean;
  /** the value of an empty cell */
  blank: number;
  solved: (vals: readonly number[]) => boolean;
  correct: (vals: readonly number[]) => number;
  /** how much of the board is filled in, right or not */
  filled: (vals: readonly number[]) => number;
}

/** The player's model of a cell puzzle: what a cell starts with, what may be entered and what is right. */
export function modelOf(p: GridPuzzle): Model {
  const generic = (initial: number[], editable: (i: number) => boolean, solved: Model['solved'], blank = 0): Model => ({
    initial,
    editable,
    expected: (i) => p.solution[i],
    right: (i, v) => v === p.solution[i],
    entered: (v) => v !== blank,
    blank,
    solved,
    correct: (vals) => vals.filter((v, i) => editable(i) && v === p.solution[i]).length,
    filled: (vals) => vals.filter((v, i) => editable(i) && v !== blank).length,
  });
  switch (p.kind) {
    case 'kakuro':
      return generic(
        p.givens.slice(),
        (i) => !p.block[i] && !p.givens[i],
        (v) => checkKakuro(p, v),
      );
    case 'futoshiki':
      return generic(
        p.givens.slice(),
        (i) => !p.givens[i],
        (v) => checkFutoshiki(p, v),
      );
    case 'magic':
      return generic(
        p.givens.slice(),
        (i) => !p.givens[i],
        (v) => checkMagic(p, v),
      );
    case 'cages':
      return generic(
        new Array<number>(p.n * p.n).fill(0),
        () => true,
        (v) => checkCages(p, v),
      );
    case 'cryptarithm':
      return generic(
        p.givens.slice(),
        (i) => p.givens[i] < 0,
        (v) => v.every((d) => d >= 0) && checkCryptarithm(p, v),
        -1,
      );
    case 'numberpath':
    case 'consecutive':
      return generic(
        p.givens.slice(),
        (i) => !p.givens[i],
        (v) => checkPath(p, v),
      );
    case 'logicgrid':
      return generic(
        new Array<number>(p.solution.length).fill(0),
        () => true,
        (v) => checkLogicGrid(p, v),
      );
    case 'pattern':
      // the rows are checked one by one (checkPatternRow proves each answer unique within the declared families)
      return generic(
        new Array<number>(p.rows.length).fill(PATTERN_BLANK),
        () => true,
        (v) => v.every((x, i) => x === p.solution[i]),
        PATTERN_BLANK,
      );
    case 'mines':
      // clue cells are fixed; 0 = not decided, 1 = mine, 2 = marked safe
      return {
        initial: new Array<number>(p.n * p.n).fill(0),
        editable: (i) => p.clues[i] < 0,
        expected: (i) => (p.solution[i] === 1 ? 1 : 2),
        right: (i, v) => v !== 0 && (v === 1) === (p.solution[i] === 1),
        entered: (v) => v !== 0,
        blank: 0,
        solved: (v) => checkMines(p, v),
        correct: (v) => v.filter((x, i) => p.clues[i] < 0 && x !== 0 && (x === 1) === (p.solution[i] === 1)).length,
        filled: (v) => v.filter((x, i) => p.clues[i] < 0 && x !== 0).length,
      };
    case 'nonogram':
      // 0 = not decided, 1 = shaded, 2 = marked empty
      return {
        initial: new Array<number>(p.n * p.n).fill(0),
        editable: () => true,
        expected: (i) => (p.solution[i] === 1 ? 1 : 2),
        right: (i, v) => (v === 1) === (p.solution[i] === 1),
        entered: (v) => v !== 0,
        blank: 0,
        solved: (v) => checkNonogram(p, v),
        correct: (v) => v.filter((x, i) => x === 1 && p.solution[i] === 1).length,
        filled: (v) => v.filter((x) => x === 1).length,
      };
  }
}
