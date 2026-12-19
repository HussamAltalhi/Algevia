// Release F (D-68): one entry point for the logic puzzles, used by the page, the worker and History replay.
import type { Difficulty } from '../../core/types.ts';
import { generateCages, type CagesPuzzle } from './cages.ts';
import type { LogicKind } from './common.ts';
import { generateCryptarithm, type CryptarithmPuzzle } from './cryptarithm.ts';
import { generateFutoshiki, type FutoshikiPuzzle } from './futoshiki.ts';
import { generateKakuro, type KakuroPuzzle } from './kakuro.ts';
import { generateMagic, type MagicPuzzle } from './magic.ts';
import { generateNonogram, type NonogramPuzzle } from './nonogram.ts';

export type LogicPuzzle =
  KakuroPuzzle | NonogramPuzzle | CagesPuzzle | FutoshikiPuzzle | MagicPuzzle | CryptarithmPuzzle;
export { LOGIC_KINDS, type LogicKind } from './common.ts';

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
};
export function levelSize(kind: LogicKind, level: Difficulty): string {
  return SIZES[kind][level];
}
