// Algevia 4.0 Release Y (F02, D-88): proofs for chess puzzles.
//  - Mate in n: a full search. A move is right when every legal reply still allows mate within the moves that remain;
//    nothing is sampled or cut off. A puzzle has exactly one right first move (the key); later moves may differ, and
//    every one that keeps the forced mate is accepted.
//  - Winning material: a search of WIN_DEPTH half-moves, continued through captures until the position is quiet. The
//    result is a statement about material at that depth, not a claim about the rest of the game.
import {
  attackers,
  BISHOP,
  hasMateInOne,
  inCheck,
  KING,
  KNIGHT,
  legalMoves,
  PAWN,
  play,
  QUEEN,
  ROOK,
  type Move,
  type Position,
} from './chess-board.ts';

/** Usual piece values in pawns. */
export const VALUE = [0, 1, 3, 3, 5, 9, 0];
/** Half-moves searched in full before only captures are followed (material puzzles). */
export const WIN_DEPTH = 4;

/** The side to move can force mate within n of its own moves. */
export function canMate(p: Position, n: number): boolean {
  if (n === 1) return hasMateInOne(p);
  const refuted: Refuted = { to: -1, from: -1 };
  return legalMoves(p).some((m) => matesWith(p, m, n, refuted));
}
/** The reply that refuted the previous try; it is looked at first, because it often refutes the next one too. */
interface Refuted {
  from: number;
  to: number;
}
/** Does this move force mate within n moves (itself included), against every reply? */
export function matesWith(p: Position, m: Move, n: number, last: Refuted = { from: -1, to: -1 }): boolean {
  const q = play(p, m);
  const check = inCheck(q);
  if (n === 1 && !check) return false;
  const replies = legalMoves(q);
  if (!replies.length) return check;
  if (n === 1) return false;
  const again = replies.findIndex((r) => r.from === last.from && r.to === last.to);
  if (again > 0) [replies[0], replies[again]] = [replies[again], replies[0]];
  return replies.every((r) => {
    if (canMate(play(q, r), n - 1)) return true;
    last.from = r.from;
    last.to = r.to;
    return false;
  });
}
/** Every move that forces mate within n. */
export function matingMoves(p: Position, n: number): Move[] {
  const refuted: Refuted = { from: -1, to: -1 };
  return legalMoves(p).filter((m) => matesWith(p, m, n, refuted));
}

/** The number of moves to a forced mate by the side to move, at most `max`; 0 = none within it. */
export function mateDistance(p: Position, max: number): number {
  for (let n = 1; n <= max; n++) if (canMate(p, n)) return n;
  return 0;
}
/** The defence that lasts longest (the first one in move order), when the attacker mates within n. */
export function bestDefence(q: Position, n: number): Move | null {
  let best: Move | null = null;
  let most = 0;
  for (const r of legalMoves(q)) {
    const d = mateDistance(play(q, r), n);
    if (d > most) {
      most = d;
      best = r;
    }
  }
  return best;
}
/** The opponent's answer when the attacker claims mate within n more moves: the first reply after which there is none
 *  (`refutes`), otherwise the defence that lasts longest. One pass; the same answers as matesWith and bestDefence. */
export function answerTo(q: Position, n: number): { refutes: boolean; reply: Move | null } {
  let best: Move | null = null;
  let most = 0;
  for (const r of legalMoves(q)) {
    const d = mateDistance(play(q, r), n);
    if (!d) return { refutes: true, reply: r };
    if (d > most) {
      most = d;
      best = r;
    }
  }
  return { refutes: false, reply: best };
}

// ------------------------------------------------------------------------------------------------ material

export const material = (p: Position) => {
  let s = 0;
  for (const v of p.board) s += v > 0 ? VALUE[v] : -VALUE[-v];
  return s * p.turn;
};
const isCapture = (p: Position, m: Move) =>
  p.board[m.to] !== 0 || (Math.abs(p.board[m.from]) === PAWN && m.to === p.ep) || m.promo > 0;
const gainOfCapture = (p: Position, m: Move) =>
  VALUE[Math.abs(p.board[m.to])] * 10 - VALUE[Math.abs(p.board[m.from])] + VALUE[m.promo] * 10;
const MATE = 1000;

function quiet(p: Position, alpha: number, beta: number): number {
  const check = inCheck(p);
  const list = legalMoves(p);
  if (!list.length) return check ? -MATE : 0;
  let best = check ? -MATE : material(p);
  if (best >= beta) return best;
  const go = check ? list : list.filter((m) => isCapture(p, m));
  go.sort((a, b) => gainOfCapture(p, b) - gainOfCapture(p, a));
  for (const m of go) {
    if (best > alpha) alpha = best;
    best = Math.max(best, -quiet(play(p, m), -beta, -alpha));
    if (best >= beta) break;
  }
  return best;
}
/** Material balance the side to move can force within `depth` half-moves (and the captures after them). */
export function search(p: Position, depth: number, alpha = -MATE * 2, beta = MATE * 2): number {
  if (depth <= 0) return quiet(p, alpha, beta);
  const list = legalMoves(p);
  if (!list.length) return inCheck(p) ? -MATE : 0;
  list.sort((a, b) => Number(isCapture(p, b)) - Number(isCapture(p, a)) || gainOfCapture(p, b) - gainOfCapture(p, a));
  let best = -MATE * 2;
  for (const m of list) {
    best = Math.max(best, -search(play(p, m), depth - 1, -beta, -Math.max(alpha, best)));
    if (best >= beta) break;
  }
  return best;
}
/** What a move wins, in pawns, compared with the balance before it. */
export const gainOf = (p: Position, m: Move, depth = WIN_DEPTH): number => -search(play(p, m), depth - 1) - material(p);
/** Does a move win at least `pawns`? The same search as `gainOf` with a window of one point, which is much faster. */
export function winsAtLeast(p: Position, m: Move, pawns: number, depth = WIN_DEPTH): boolean {
  const v = material(p) + pawns;
  return -search(play(p, m), depth - 1, -v, -v + 1) >= v;
}
/** The move that keeps the most material (the first one in move order): the reply to a winning move, and the attacker's
 *  move after it. A move is searched only as far as it can still be better than the best one so far. */
export function bestReply(p: Position, depth = WIN_DEPTH): Move | null {
  let best: Move | null = null;
  let value = -Infinity;
  for (const m of legalMoves(p)) {
    const v = -search(play(p, m), depth - 1, -MATE * 2, best ? -value : MATE * 2);
    if (v > value) {
      value = v;
      best = m;
    }
  }
  return best;
}

// ------------------------------------------------------------------------------------------------ tactics

export type Motif = 'fork' | 'discovered' | 'skewer' | 'pin';
export interface Tactic {
  motif: Motif;
  /** the attacking piece */
  by: number;
  /** the squares it works against, the more valuable target first */
  targets: number[];
}
const DIRECTIONS = [-9, -8, -7, -1, 1, 7, 8, 9];
/** The first two pieces met from square s in direction d. */
function line(p: Position, s: number, d: number): number[] {
  const out: number[] = [];
  let at = s;
  for (;;) {
    const t = at + d;
    if (t < 0 || t > 63 || Math.abs((t & 7) - (at & 7)) > 1) return out;
    if (p.board[t]) out.push(t);
    if (out.length === 2) return out;
    at = t;
  }
}
const reach = (type: number, d: number) => {
  const diagonal = [-9, -7, 7, 9].includes(d);
  return type === QUEEN || type === (diagonal ? BISHOP : ROOK);
};
/** What the move does, if it is one of the four named tactics; read from the board after the move. */
export function tacticOf(p: Position, m: Move): Tactic | null {
  const q = play(p, m);
  const us = p.turn;
  const them = us === 1 ? -1 : 1;
  const type = (s: number) => Math.abs(q.board[s]);
  const worth = (s: number) => (type(s) === KING ? 100 : VALUE[type(s)]);
  const byWorth = (a: number, b: number) => worth(b) - worth(a);
  const guarded = (s: number) => attackers(q, s, them).length > 0;
  const mover = type(m.to);
  const enemies = Array.from({ length: 64 }, (_, s) => s).filter((s) => q.board[s] * them > 0);
  // fork: the moved piece attacks two targets, each the king, worth more than the piece, or unguarded (pawns excepted)
  const hit = enemies.filter(
    (s) =>
      type(s) !== PAWN &&
      attackers(q, s, us).includes(m.to) &&
      (type(s) === KING || worth(s) > VALUE[mover] || !guarded(s)),
  );
  if (hit.length >= 2) return { motif: 'fork', by: m.to, targets: hit.sort(byWorth) };
  // discovered attack: a piece behind the one that moved now attacks a target it could not reach before
  for (const d of DIRECTIONS) {
    const back = line(p, m.from, -d)[0];
    const front = line(q, m.from, d)[0];
    if (back === undefined || front === undefined || back === m.to || front === m.to) continue;
    if (
      p.board[back] * us > 0 &&
      reach(Math.abs(p.board[back]), d) &&
      q.board[front] * them > 0 &&
      type(front) !== PAWN
    )
      if (type(front) === KING || worth(front) > worth(back) || !guarded(front))
        return { motif: 'discovered', by: back, targets: [front] };
  }
  for (const d of DIRECTIONS) {
    if (!reach(mover, d)) continue;
    const [near, far] = line(q, m.to, d);
    if (near === undefined || far === undefined || q.board[near] * them <= 0 || q.board[far] * them <= 0) continue;
    if (type(near) === PAWN || type(far) === PAWN) continue;
    // skewer: the more valuable piece stands in front and must move away
    if (worth(near) > worth(far) && worth(near) > VALUE[mover])
      return { motif: 'skewer', by: m.to, targets: [near, far] };
    // pin: the piece in front may not leave the line, or something more valuable is lost
    if (worth(far) > worth(near) && (type(far) === KING || worth(far) > VALUE[mover]))
      return { motif: 'pin', by: m.to, targets: [far, near] };
  }
  return null;
}
export const PIECE_NAMES = {
  [PAWN]: 'pawn',
  [KNIGHT]: 'knight',
  [BISHOP]: 'bishop',
  [ROOK]: 'rook',
  [QUEEN]: 'queen',
  [KING]: 'king',
} as Record<number, string>;
