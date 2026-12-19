// Release F (D-68): one entry point for the logic puzzles, used by the page, the worker and History replay.
import type { Difficulty } from '../../core/types.ts';
import { generateCages, type CagesPuzzle } from './cages.ts';
import type { LogicKind } from './common.ts';
import { generateCryptarithm, type CryptarithmPuzzle } from './cryptarithm.ts';
import { generateFutoshiki, type FutoshikiPuzzle } from './futoshiki.ts';
import { generateKakuro, type KakuroPuzzle } from './kakuro.ts';
import { generateMagic, type MagicPuzzle } from './magic.ts';
import { generateNonogram, type NonogramPuzzle } from './nonogram.ts';
import { generateLogicGrid, type LogicGridPuzzle } from './logicgrid.ts';
import { generateMemory, type MemoryPuzzle } from './memory.ts';
import { generateMines, type MinesPuzzle } from './mines.ts';
import { generatePath, type PathPuzzle } from './numberpath.ts';
import { generateNumberSearch, type NumberSearchPuzzle } from './numsearch.ts';
import { generatePattern, type PatternPuzzle } from './pattern.ts';
import { generateSliding, type SlidingPuzzle } from './sliding.ts';

export type LogicPuzzle =
  | KakuroPuzzle
  | NonogramPuzzle
  | CagesPuzzle
  | FutoshikiPuzzle
  | MagicPuzzle
  | CryptarithmPuzzle
  | PathPuzzle
  | NumberSearchPuzzle
  | LogicGridPuzzle
  | PatternPuzzle
  | MinesPuzzle
  | SlidingPuzzle
  | MemoryPuzzle;
import type { PrintableKind } from './common.ts';
export { LOGIC_GROUPS, LOGIC_KINDS, PRINTABLE_KINDS, type LogicKind, type PrintableKind } from './common.ts';
/** A puzzle the PDF Workbook can print. */
export type PrintableLogic = Extract<LogicPuzzle, { kind: PrintableKind }>;

export function generateLogic(kind: LogicKind, level: Difficulty, seed: string): LogicPuzzle | null {
  switch (kind) {
    case 'kakuro':
      return generateKakuro(level, seed);
    case 'nonogram':
      return generateNonogram(level, seed);
    case 'cages':
      return generateCages(level, seed);
    case 'futoshiki':
      return generateFutoshiki(level, seed);
    case 'magic':
      return generateMagic(level, seed);
    case 'cryptarithm':
      return generateCryptarithm(level, seed);
    case 'numberpath':
    case 'consecutive':
      return generatePath(kind, level, seed);
    case 'numsearch':
      return generateNumberSearch(level, seed);
    case 'logicgrid':
      return generateLogicGrid(level, seed);
    case 'pattern':
      return generatePattern(level, seed);
    case 'mines':
      return generateMines(level, seed);
    case 'sliding':
      return generateSliding(level, seed);
    case 'memory':
      return generateMemory(level, seed);
  }
}

/** Number of cells (or letters) the player fills: the denominator of a puzzle's completion rate. */
export function cellsToFill(p: LogicPuzzle): number {
  switch (p.kind) {
    case 'kakuro':
      return p.block.filter((b, i) => !b && !p.givens[i]).length;
    case 'nonogram':
      return p.solution.filter((v) => v === 1).length;
    case 'cages':
      return p.n * p.n;
    case 'futoshiki':
    case 'magic':
      return p.givens.filter((g) => !g).length;
    case 'cryptarithm':
      return p.givens.filter((g) => g < 0).length;
    case 'numberpath':
    case 'consecutive':
      return p.givens.filter((g) => !g).length;
    case 'numsearch':
      return p.targets.length;
    case 'logicgrid':
      return p.solution.length;
    case 'pattern':
      return p.rows.length;
    case 'mines':
      return p.clues.filter((c) => c < 0).length;
    case 'sliding':
      return p.n * p.n - 1;
    case 'memory':
      return p.cards.length / 2;
  }
}

/** What a level means for each kind, shown beside the level choice (sizes are those of the engines). */
const SIZES: Record<LogicKind, Record<Difficulty, string>> = {
  kakuro: { 1: '4×4', 2: '5×5', 3: '6×6', 4: '7×7', 5: '8×8' },
  nonogram: { 1: '5×5', 2: '8×8', 3: '10×10', 4: '12×12', 5: '15×15' },
  cages: { 1: '4×4 (+ −)', 2: '4×4', 3: '5×5', 4: '6×6', 5: '6×6' },
  futoshiki: { 1: '4×4', 2: '5×5', 3: '5×5', 4: '6×6', 5: '7×7' },
  magic: { 1: '3×3', 2: '3×3', 3: '4×4', 4: '4×4', 5: '4×4' },
  cryptarithm: { 1: '2 + 2', 2: '3 + 3', 3: '4 + 4', 4: '4 − 4', 5: '3 + 3 + 3' },
  numberpath: { 1: '4×4', 2: '5×5', 3: '5×5', 4: '6×6', 5: '7×7' },
  consecutive: { 1: '4×4', 2: '5×5', 3: '5×5', 4: '6×6', 5: '7×7' },
  numsearch: { 1: '8×8 · 6', 2: '10×10 · 8', 3: '10×10 · 9', 4: '12×12 · 10', 5: '12×12 · 12' },
  logicgrid: { 1: '3 × 2', 2: '4 × 3', 3: '4 × 4', 4: '5 × 3', 5: '5 × 4' },
  pattern: { 1: '4', 2: '5', 3: '5', 4: '6', 5: '6' },
  mines: { 1: '5×5', 2: '6×6', 3: '7×7', 4: '8×8', 5: '9×9' },
  sliding: { 1: '3×3', 2: '3×3', 3: '3×3', 4: '4×4', 5: '4×4' },
  memory: { 1: '6', 2: '8', 3: '10', 4: '12', 5: '15' },
};
export function levelSize(kind: LogicKind, level: Difficulty): string {
  return SIZES[kind][level];
}
