// Algevia 4.0 Release Y (F02, D-88): the rules of chess — a small move generator of its own, no third-party engine.
// Squares are 0–63 from a8 (0) to h1 (63), as in a FEN. Pieces are 1–6 (pawn, knight, bishop, rook, queen, king),
// positive for White and negative for Black. Every legal move is generated: castling, en passant and promotion
// included; a move that leaves the own king in check is dropped. Checked against the published perft counts of six
// reference positions (tests/unit/chess.test.ts). Draws by repetition and the fifty-move rule are not needed here.
export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;

export interface Position {
  board: Int8Array;
  /** 1 = White to move, -1 = Black to move */
  turn: 1 | -1;
  /** castling rights: 1 K, 2 Q, 4 k, 8 q */
  castle: number;
  /** the square a pawn just passed, or -1 */
  ep: number;
}
export interface Move {
  from: number;
  to: number;
  /** piece type a pawn becomes, or 0 */
  promo: number;
}

const LETTERS = ' pnbrqk';
export const squareName = (s: number) => 'abcdefgh'[s & 7] + String(8 - (s >> 3));
export const squareOf = (name: string) => 'abcdefgh'.indexOf(name[0]) + (8 - Number(name[1])) * 8;
export const uci = (m: Move) => squareName(m.from) + squareName(m.to) + (m.promo ? LETTERS[m.promo] : '');

export function parseFen(fen: string): Position {
  const [rows, turn, castle = '-', ep = '-'] = fen.split(' ');
  const board = new Int8Array(64);
  let s = 0;
  for (const ch of rows) {
    if (ch === '/') continue;
    if (ch >= '1' && ch <= '8') {
      s += Number(ch);
      continue;
    }
    const v = LETTERS.indexOf(ch.toLowerCase());
    if (v < 1 || s > 63) throw new Error(`FEN: ${fen}`);
    board[s++] = ch === ch.toLowerCase() ? -v : v;
  }
  if (s !== 64) throw new Error(`FEN: ${fen}`);
  let c = 0;
  for (const ch of castle) c |= { K: 1, Q: 2, k: 4, q: 8 }[ch] ?? 0;
  return { board, turn: turn === 'b' ? -1 : 1, castle: c, ep: ep === '-' ? -1 : squareOf(ep) };
}
export function toFen(p: Position): string {
  const rows: string[] = [];
  for (let r = 0; r < 8; r++) {
    let row = '';
    let empty = 0;
    for (let c = 0; c < 8; c++) {
      const v = p.board[r * 8 + c];
      if (!v) {
        empty++;
        continue;
      }
      if (empty) row += empty;
      empty = 0;
      row += v > 0 ? LETTERS[v].toUpperCase() : LETTERS[-v];
    }
    rows.push(empty ? row + empty : row);
  }
  const castle = ['K', 'Q', 'k', 'q'].filter((_, i) => p.castle & (1 << i)).join('') || '-';
  return `${rows.join('/')} ${p.turn === 1 ? 'w' : 'b'} ${castle} ${p.ep < 0 ? '-' : squareName(p.ep)}`;
}

const KNIGHT_STEPS = [-17, -15, -10, -6, 6, 10, 15, 17];
const DIAGONAL = [-9, -7, 7, 9];
const STRAIGHT = [-8, -1, 1, 8];
const ALL = [...DIAGONAL, ...STRAIGHT];
/** One step from s by d, or -1 when it leaves the board (the file may change by at most two). */
const step = (s: number, d: number) => {
  const t = s + d;
  return t >= 0 && t < 64 && Math.abs((t & 7) - (s & 7)) <= 2 ? t : -1;
};
const STEPS = new Map<number, number[][]>([
  [KNIGHT, Array.from({ length: 64 }, (_, s) => KNIGHT_STEPS.map((d) => step(s, d)).filter((t) => t >= 0))],
  [KING, Array.from({ length: 64 }, (_, s) => ALL.map((d) => step(s, d)).filter((t) => t >= 0))],
]);
const rays = (dirs: number[]) =>
  Array.from({ length: 64 }, (_, s) =>
    dirs
      .map((d) => {
        const ray: number[] = [];
        for (let t = step(s, d); t >= 0; t = step(t, d)) ray.push(t);
        return ray;
      })
      .filter((x) => x.length > 0),
  );
const DIAGONAL_RAYS = rays(DIAGONAL);
const STRAIGHT_RAYS = rays(STRAIGHT);
const ALL_RAYS = rays(ALL);

/** The squares from which `by` attacks square s, in board order. */
export function attackers(p: Position, s: number, by: 1 | -1): number[] {
  const { board } = p;
  const out: number[] = [];
  // a pawn of `by` stands one rank behind the attacked square, seen from its own side
  for (const d of by === 1 ? [7, 9] : [-7, -9]) {
    const t = step(s, d);
    if (t >= 0 && Math.abs((t & 7) - (s & 7)) === 1 && board[t] === by * PAWN) out.push(t);
  }
  for (const t of STEPS.get(KNIGHT)![s]) if (board[t] === by * KNIGHT) out.push(t);
  for (const t of STEPS.get(KING)![s]) if (board[t] === by * KING) out.push(t);
  for (const [list, a] of [
    [DIAGONAL_RAYS[s], BISHOP],
    [STRAIGHT_RAYS[s], ROOK],
  ] as const)
    for (const ray of list)
      for (const t of ray) {
        const v = board[t] * by;
        if (v === a || v === QUEEN) out.push(t);
        if (v) break;
      }
  return out.sort((a, b) => a - b);
}
/** Does `by` attack square s? (the same rules as `attackers`, stopping at the first one) */
export function attacked(board: Int8Array, s: number, by: 1 | -1): boolean {
  const f = s & 7;
  if (by === 1) {
    if (s < 56 && ((f > 0 && board[s + 7] === PAWN) || (f < 7 && board[s + 9] === PAWN))) return true;
  } else if (s > 7 && ((f < 7 && board[s - 7] === -PAWN) || (f > 0 && board[s - 9] === -PAWN))) return true;
  for (const t of STEPS.get(KNIGHT)![s]) if (board[t] === by * KNIGHT) return true;
  for (const t of STEPS.get(KING)![s]) if (board[t] === by * KING) return true;
  for (const ray of DIAGONAL_RAYS[s])
    for (const t of ray) {
      const v = board[t] * by;
      if (v === BISHOP || v === QUEEN) return true;
      if (v) break;
    }
  for (const ray of STRAIGHT_RAYS[s])
    for (const t of ray) {
      const v = board[t] * by;
      if (v === ROOK || v === QUEEN) return true;
      if (v) break;
    }
  return false;
}
export const kingSquare = (p: Position, side: 1 | -1) => p.board.indexOf(side * KING);
export const inCheck = (p: Position, side: 1 | -1 = p.turn) =>
  attacked(p.board, kingSquare(p, side), side === 1 ? -1 : 1);

const CORNER: Record<number, number> = { 63: 1, 56: 2, 7: 4, 0: 8, 60: 3, 4: 12 };
/** The position after a move (the move is taken as pseudo-legal). */
export function play(p: Position, m: Move): Position {
  const board = p.board.slice();
  const v = board[m.from];
  const type = Math.abs(v);
  board[m.from] = 0;
  board[m.to] = m.promo ? p.turn * m.promo : v;
  if (type === PAWN && m.to === p.ep) board[m.to + p.turn * 8] = 0;
  if (type === KING && Math.abs(m.to - m.from) === 2) {
    const rook = m.to > m.from ? m.from + 3 : m.from - 4;
    board[(m.from + m.to) / 2] = board[rook];
    board[rook] = 0;
  }
  return {
    board,
    turn: p.turn === 1 ? -1 : 1,
    castle: p.castle & ~(CORNER[m.from] ?? 0) & ~(CORNER[m.to] ?? 0),
    ep: type === PAWN && Math.abs(m.to - m.from) === 16 ? (m.from + m.to) / 2 : -1,
  };
}

function pseudo(p: Position): Move[] {
  const { board, turn } = p;
  const out: Move[] = [];
  const add = (from: number, to: number, promo = 0) => out.push({ from, to, promo });
  for (let s = 0; s < 64; s++) {
    const type = board[s] * turn;
    if (type <= 0) continue;
    if (type === PAWN) {
      const ahead = s - 8 * turn;
      const last = turn === 1 ? ahead < 8 : ahead > 55;
      const push = (to: number) => {
        if (last) for (const q of [QUEEN, ROOK, BISHOP, KNIGHT]) add(s, to, q);
        else add(s, to);
      };
      if (!board[ahead]) {
        push(ahead);
        const home = turn === 1 ? s >> 3 === 6 : s >> 3 === 1;
        if (home && !board[ahead - 8 * turn]) add(s, ahead - 8 * turn);
      }
      for (const side of [-1, 1]) {
        const to = ahead + side;
        if (Math.abs((to & 7) - (s & 7)) !== 1) continue;
        if (board[to] * turn < 0 || (to === p.ep && !board[to])) push(to);
      }
    } else if (type === KNIGHT || type === KING) {
      for (const to of STEPS.get(type)![s]) if (board[to] * turn <= 0) add(s, to);
      if (type === KING && s === (turn === 1 ? 60 : 4)) {
        const other = turn === 1 ? -1 : 1;
        const [short, long] = turn === 1 ? [1, 2] : [4, 8];
        const free = (...q: number[]) => q.every((x) => !board[x]);
        const safe = (...q: number[]) => q.every((x) => !attacked(board, x, other));
        if (p.castle & short && board[s + 3] === turn * ROOK && free(s + 1, s + 2) && safe(s, s + 1, s + 2))
          add(s, s + 2);
        if (p.castle & long && board[s - 4] === turn * ROOK && free(s - 1, s - 2, s - 3) && safe(s, s - 1, s - 2))
          add(s, s - 2);
      }
    } else
      for (const ray of (type === BISHOP ? DIAGONAL_RAYS : type === ROOK ? STRAIGHT_RAYS : ALL_RAYS)[s])
        for (const to of ray) {
          if (board[to] * turn > 0) break;
          add(s, to);
          if (board[to]) break;
        }
  }
  return out;
}
/** Every legal move, in a fixed order. */
export function legalMoves(p: Position): Move[] {
  const other = p.turn === 1 ? -1 : 1;
  return pseudo(p).filter((m) => {
    const q = play(p, m);
    return !attacked(q.board, q.board.indexOf(p.turn * KING), other);
  });
}
/** Is there a legal move that mates at once? (the same answer as trying every legal move, without listing them) */
export function hasMateInOne(p: Position): boolean {
  const other = p.turn === 1 ? -1 : 1;
  const own = p.turn * KING;
  const king = p.board.indexOf(other * KING);
  return pseudo(p).some((m) => {
    const q = play(p, m);
    return (
      attacked(q.board, king, p.turn) && !attacked(q.board, q.board.indexOf(own), other) && legalMoves(q).length === 0
    );
  });
}
export const isMate = (p: Position) => inCheck(p) && legalMoves(p).length === 0;
export const isStalemate = (p: Position) => !inCheck(p) && legalMoves(p).length === 0;

/** The number of move sequences of the given length: the standard test of a move generator. */
export function perft(p: Position, depth: number): number {
  const list = legalMoves(p);
  if (depth === 1) return list.length;
  return list.reduce((n, m) => n + perft(play(p, m), depth - 1), 0);
}

/** Algebraic notation of a legal move, with the shortest unambiguous origin, + for check and # for mate. */
export function san(p: Position, m: Move): string {
  const type = Math.abs(p.board[m.from]);
  const after = play(p, m);
  const end = inCheck(after) ? (legalMoves(after).length ? '+' : '#') : '';
  if (type === KING && Math.abs(m.to - m.from) === 2) return (m.to > m.from ? 'O-O' : 'O-O-O') + end;
  const takes = !!p.board[m.to] || (type === PAWN && m.to === p.ep);
  const to = squareName(m.to);
  if (type === PAWN)
    return (
      (takes ? `${squareName(m.from)[0]}x` : '') + to + (m.promo ? `=${LETTERS[m.promo].toUpperCase()}` : '') + end
    );
  const same = legalMoves(p).filter((x) => x.to === m.to && x.from !== m.from && p.board[x.from] === p.board[m.from]);
  const name = squareName(m.from);
  let origin = '';
  if (same.length) {
    if (!same.some((x) => (x.from & 7) === (m.from & 7))) origin = name[0];
    else if (!same.some((x) => x.from >> 3 === m.from >> 3)) origin = name[1];
    else origin = name;
  }
  return LETTERS[type].toUpperCase() + origin + (takes ? 'x' : '') + to + end;
}
/** A line of moves ("e2e4") in algebraic notation, as far as the moves are legal. */
export function sanLine(fen: string, moves: readonly string[]): string[] {
  let q = parseFen(fen);
  const out: string[] = [];
  for (const x of moves) {
    const m = moveOf(q, x);
    if (!m) break;
    out.push(san(q, m));
    q = play(q, m);
  }
  return out;
}
/** The board after these moves ("e2e4"), or null when one of them is not legal. */
export function positionAfter(fen: string, moves: readonly string[]): Position | null {
  let p = parseFen(fen);
  for (const text of moves) {
    const m = moveOf(p, text);
    if (!m) return null;
    p = play(p, m);
  }
  return p;
}
/** Other spellings of a legal move, without signs: with less or more of the square it starts from than its name needs
 *  ("Rg1", "Rbg1", "Rb1g1"), and a promotion without its piece ("a8"). A pawn that captures always names its file. */
function spellings(p: Position, m: Move): string[] {
  const type = Math.abs(p.board[m.from]);
  if (type === KING && Math.abs(m.to - m.from) === 2) return []; // castling has a name of its own
  const letter = (t: number) => LETTERS[t].toUpperCase();
  const [from, to] = [squareName(m.from), squareName(m.to)];
  const start = type !== PAWN ? ['', from[0], from[1], from] : from[0] === to[0] ? ['', from] : [from[0], from];
  return start.flatMap((s) => {
    const x = (type === PAWN ? '' : letter(type)) + s + to;
    return m.promo ? [x, x + letter(m.promo)] : [x];
  });
}
/** The legal moves a typed text can mean: "Nf3", "nf3", "Nxf3+", "0-0", "g1f3", "e8=Q". Signs for check, capture and
 *  promotion do not matter. Capital letters name pieces and small ones files, so an exact spelling decides; only without
 *  one is the case ignored. A text that leaves something out ("Rg1" with two rooks) means every move it fits.
 *  null = nothing typed. */
export function typedMoves(p: Position, text: string): Move[] | null {
  const clean = (x: string) =>
    x
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[+#x×=:.\s-]/gi, '')
      .replace(/0/g, 'O');
  const want = clean(text);
  if (!want) return null;
  const small = want.toLowerCase();
  const list = legalMoves(p).map((m) => ({ m, name: clean(san(p, m)), squares: uci(m), more: spellings(p, m) }));
  for (const fits of [
    (x) => x.name === want || x.squares === small,
    (x) => x.more.includes(want),
    (x) => [x.name, ...x.more].some((s) => s.toLowerCase() === small),
  ] as ((x: (typeof list)[number]) => boolean)[]) {
    const found = list.filter(fits);
    if (found.length) return found.map((x) => x.m);
  }
  return [];
}
/** A line in algebraic notation with its move numbers: "1. Qd4+ Kb3 2. Qb4#", or "1... Qg2+ 2. Ke5 Qd5#" for Black. */
export function numberedLine(fen: string, line: readonly string[]): string {
  const black = fen.split(' ')[1] === 'b' ? 1 : 0;
  return line
    .map((x, i) => {
      const n = Math.floor((i + black) / 2) + 1;
      return (i + black) % 2 === 0 ? `${n}. ${x}` : i === 0 ? `${n}... ${x}` : x;
    })
    .join(' ');
}
/** The legal move written as "e2e4" or "e7e8q", if there is one. */
export const moveOf = (p: Position, text: string): Move | null => legalMoves(p).find((m) => uci(m) === text) ?? null;
