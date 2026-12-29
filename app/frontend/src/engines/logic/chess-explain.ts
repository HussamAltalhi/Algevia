// Algevia 4.0 Release Y (F02, D-88): why a chess solution works, computed from the board and never written by hand.
// Every sentence of the explanation states something this file has checked: which pieces give check, why each square
// next to the king is no escape, what the first move threatens, how each defence is answered, and which tactic wins
// material. What it cannot derive it leaves out.
import {
  attacked,
  attackers,
  inCheck,
  kingSquare,
  legalMoves,
  moveOf,
  parseFen,
  play,
  san,
  type Position,
} from './chess-board.ts';
import { canMate, matingMoves, tacticOf, VALUE, type Tactic } from './chess-solve.ts';
import type { ChessPuzzle } from './chess.ts';

export interface Escape {
  square: number;
  /** a piece of its own side stands there, or the square is attacked by these */
  own: boolean;
  by: number[];
}
export interface MatePicture {
  king: number;
  checkers: number[];
  escapes: Escape[];
}
export interface ChessExplanation {
  /** the main line in algebraic notation, from the position */
  line: string[];
  /** goal mate: the final position */
  picture: MatePicture | null;
  /** a quiet key: the mate it threatens if the opponent could pass (only when there is one) */
  threat: string | null;
  /** mate in two: each defence and one mating answer to it, answers that serve several defences together */
  answers: { mate: string; after: string[] }[];
  /** number of legal replies to the key */
  replies: number;
  /** goal win: the tactic, on the board after the key */
  tactic: Tactic | null;
  /** piece types on the squares named in the explanation, after the key (or in the final position for a mate) */
  board: number[];
}

/** Why the king has no way out: read from a position in which it is mate. */
export function matePicture(q: Position): MatePicture {
  const them = q.turn === 1 ? -1 : 1;
  const king = kingSquare(q, q.turn);
  const bare = { ...q, board: q.board.slice() };
  bare.board[king] = 0; // a king cannot hide behind itself from a rook, bishop or queen
  const escapes: Escape[] = [];
  for (let dr = -1; dr <= 1; dr++)
    for (let dc = -1; dc <= 1; dc++) {
      const [r, c] = [(king >> 3) + dr, (king & 7) + dc];
      if ((!dr && !dc) || r < 0 || r > 7 || c < 0 || c > 7) continue;
      const s = r * 8 + c;
      const own = q.board[s] * q.turn > 0;
      escapes.push({ square: s, own, by: own ? [] : attackers(bare, s, them) });
    }
  return { king, checkers: attackers(q, king, them), escapes };
}

export function explainChess(p: Pick<ChessPuzzle, 'fen' | 'goal' | 'moves' | 'line'>): ChessExplanation {
  let q = parseFen(p.fen);
  const line: string[] = [];
  let after: Position | null = null;
  for (const text of p.line) {
    const m = moveOf(q, text);
    if (!m) break;
    line.push(san(q, m));
    q = play(q, m);
    after ??= q;
  }
  const first = after ?? q;
  const key = moveOf(parseFen(p.fen), p.line[0]);
  const replies = legalMoves(first);
  let threat: string | null = null;
  const answers = new Map<string, string[]>();
  if (p.goal === 'mate' && p.moves > 1 && !inCheck(first)) {
    // if the opponent could pass: is there a mate at once?
    const pass: Position = { ...first, turn: first.turn === 1 ? -1 : 1, ep: -1 };
    if (!attacked(pass.board, kingSquare(pass, first.turn), pass.turn)) {
      const m = canMate(pass, 1) ? matingMoves(pass, 1)[0] : null;
      if (m) threat = san(pass, m);
    }
  }
  if (p.goal === 'mate' && p.moves === 2)
    for (const r of replies) {
      const pos = play(first, r);
      const m = matingMoves(pos, 1)[0];
      if (!m) continue;
      const mate = san(pos, m);
      answers.set(mate, [...(answers.get(mate) ?? []), san(first, r)]);
    }
  return {
    line,
    picture: p.goal === 'mate' && !legalMoves(q).length && inCheck(q) ? matePicture(q) : null,
    threat,
    answers: [...answers]
      .map(([mate, list]) => ({ mate, after: list }))
      .sort((a, b) => b.after.length - a.after.length),
    replies: replies.length,
    tactic: p.goal === 'win' && key ? tacticOf(parseFen(p.fen), key) : null,
    board: [...(p.goal === 'mate' ? q : first).board],
  };
}
export const pieceValue = (v: number) => VALUE[Math.abs(v)];
