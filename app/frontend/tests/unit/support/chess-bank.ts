import type { Difficulty } from '../../../src/core/types.ts';
import { CHESS_MOVES, type ChessPuzzle } from '../../../src/engines/logic/chess.ts';

/** A line of the bank as a puzzle, without the mirrored forms. */
export function bankPuzzle(
  level: Difficulty,
  entry: string,
): Pick<ChessPuzzle, 'fen' | 'goal' | 'moves' | 'gain' | 'line'> {
  const [fen, line, gain] = entry.split('|');
  return {
    fen,
    goal: gain ? 'win' : 'mate',
    moves: CHESS_MOVES[level],
    gain: Number(gain ?? 0),
    line: line.split(' '),
  };
}
