// Algevia 4.0 Release Y (F02, D-88): chess puzzles. A position from Algevia's own bank (chess-bank.ts, made by
// scripts/build-chess-bank.ts) with a task that has exactly one right first move:
//   level 1 mate in one · level 2 mate in two, beginning with a check · level 3 win material by a named tactic ·
//   level 4 mate in two, beginning with a quiet move (no check, no capture) · level 5 mate in three.
// A level names the task, which can be measured; it is not a rating of human difficulty.
//   Rule check: checkChessMove (chess-judge.ts) plays the move by the rules (chess-board.ts) and decides by search
//     (chess-solve.ts), never by comparing with the stored line, so every move that keeps the forced mate is accepted.
//   Variety: a position may appear mirrored left to right (only when no castling is possible) and with the colours
//     exchanged. The rules of chess are unchanged by both, so the proof of the position holds for all four forms.
import { Rng } from '../../core/rng.ts';
import type { Difficulty } from '../../core/types.ts';
import { CHESS_BANK } from './chess-bank.ts';
import { parseFen, squareName, squareOf, toFen, type Position } from './chess-board.ts';
import { identity, type LogicBase } from './common.ts';

export const CHESS_VERSION = 'chess@1.0.0';
export interface ChessPuzzle extends LogicBase {
  kind: 'chess';
  fen: string;
  /** mate within `moves` own moves, or win material */
  goal: 'mate' | 'win';
  moves: number;
  /** what the key wins, in pawns (goal win), at the stated depth */
  gain: number;
  /** the main line, as "e2e4": key, best defence, …, mate; or key, best reply and the move that then keeps the most */
  line: string[];
}
export const CHESS_MOVES: Record<Difficulty, number> = { 1: 1, 2: 2, 3: 1, 4: 2, 5: 3 };
export const ownMoves = (p: Pick<ChessPuzzle, 'goal' | 'moves'>) => (p.goal === 'mate' ? p.moves : 1);

type MapSquare = (s: number) => number;
/** The position with its squares renamed by `f`; `swap` also exchanges the colours. */
function transform(p: Position, f: MapSquare, swap: boolean): Position {
  const board = new Int8Array(64);
  p.board.forEach((v, s) => (board[f(s)] = swap ? -v : v));
  return {
    board,
    turn: swap ? (p.turn === 1 ? -1 : 1) : p.turn,
    castle: swap ? ((p.castle & 3) << 2) | (p.castle >> 2) : p.castle,
    ep: p.ep < 0 ? -1 : f(p.ep),
  };
}
const flip: MapSquare = (s) => s ^ 56; // rank 1 ↔ rank 8, for exchanging the colours
const mirrorIf = (on: boolean, s: number) => (on ? s ^ 7 : s); // file a ↔ file h

/** The same for a position, its mirror image and its colour-exchanged form: two puzzles with one key are one puzzle. */
export function chessKey(fen: string): string {
  const p = parseFen(fen);
  const forms = [false, true].flatMap((swap) =>
    [false, true].map((side) => toFen(transform(p, (s) => mirrorIf(side, swap ? flip(s) : s), swap)).split(' ')[0]),
  );
  return forms.sort()[0];
}

export function generateChess(level: Difficulty, seed: string): ChessPuzzle {
  const rng = new Rng(`chess|${level}|${seed}`);
  const [fen0, line0, gain] = rng.pick(CHESS_BANK[level]).split('|');
  const p0 = parseFen(fen0);
  const swap = rng.int(0, 1) === 1;
  const mirrored = p0.castle === 0 && rng.int(0, 1) === 1;
  const f: MapSquare = (s) => mirrorIf(mirrored, swap ? flip(s) : s);
  const fen = toFen(transform(p0, f, swap));
  const line = line0
    .split(' ')
    .map((m) => squareName(f(squareOf(m.slice(0, 2)))) + squareName(f(squareOf(m.slice(2, 4)))) + m.slice(4));
  return {
    kind: 'chess',
    level,
    seed,
    generatorVersion: CHESS_VERSION,
    ...identity('CHS', level, fen),
    fen,
    goal: gain ? 'win' : 'mate',
    moves: CHESS_MOVES[level],
    gain: Number(gain ?? 0),
    line,
  };
}
