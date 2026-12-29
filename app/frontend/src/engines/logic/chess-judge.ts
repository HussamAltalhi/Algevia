// Algevia 4.0 Release Y (F02): judging a chess move and proving a stored puzzle, by the rules and by search. Separate from
// chess.ts, so that the worker that judges moves does not carry the bank of positions.
import { inCheck, legalMoves, moveOf, parseFen, play, uci } from './chess-board.ts';
import { answerTo, bestReply, gainOf, mateDistance, matesWith, matingMoves, winsAtLeast } from './chess-solve.ts';
import type { ChessPuzzle } from './chess.ts';

export interface ChessVerdict {
  /** legal · right (keeps the forced mate, or wins the material) */
  legal: boolean;
  right: boolean;
  /** the opponent's reply: the longest defence after a right move, or a move that refutes a wrong one; null when the
   *  puzzle ends with the move */
  reply: string | null;
  /** the position is mate */
  mate: boolean;
}
/** Judges a move by the rules and by search. `left` = own moves that remain, this one included. */
export function checkChessMove(fen: string, move: string, goal: 'mate' | 'win', left: number): ChessVerdict {
  const p = parseFen(fen);
  const m = moveOf(p, move);
  if (!m) return { legal: false, right: false, reply: null, mate: false };
  const q = play(p, m);
  if (goal === 'win') {
    const right = winsAtLeast(p, m, 3);
    const r = right ? null : bestReply(q);
    return { legal: true, right, reply: r ? uci(r) : null, mate: false };
  }
  const replies = legalMoves(q);
  if (!replies.length) return { legal: true, right: inCheck(q), reply: null, mate: inCheck(q) };
  // no move remains to give mate: any reply will do
  if (left <= 1) return { legal: true, right: false, reply: uci(replies[0]), mate: false };
  const { refutes, reply } = answerTo(q, left - 1);
  return { legal: true, right: !refutes, reply: reply && uci(reply), mate: false };
}
/** A move that forces mate within `left` moves, for a hint after the player left the stored line; null = none. */
export function findMate(fen: string, left: number): string | null {
  const p = parseFen(fen);
  for (let n = 1; n <= left; n++) {
    const m = legalMoves(p).find((x) => matesWith(p, x, n));
    if (m) return uci(m);
  }
  return null;
}

/** The full proof of a stored puzzle, for tests and the bank: exactly one key, as claimed. */
export function proveChess(p: Pick<ChessPuzzle, 'fen' | 'goal' | 'moves' | 'gain' | 'line'>): boolean {
  const pos = parseFen(p.fen);
  const key = moveOf(pos, p.line[0]);
  if (!key) return false;
  if (p.goal === 'win')
    return (
      winsAtLeast(pos, key, 3) &&
      gainOf(pos, key) === p.gain &&
      legalMoves(pos).every((m) => uci(m) === p.line[0] || !winsAtLeast(pos, m, 2))
    );
  if (mateDistance(pos, p.moves) !== p.moves) return false;
  const keys = matingMoves(pos, p.moves);
  return keys.length === 1 && uci(keys[0]) === p.line[0];
}
