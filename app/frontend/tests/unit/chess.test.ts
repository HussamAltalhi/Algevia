// Release Y (F02, D-88): the rules of chess, the judge of moves and the explanations. The long proofs of the positions of
// levels 3 and 5 are in chess-proof-win.test.ts and chess-proof-mate.test.ts, so that they run at the same time;
// scripts/verify/chess_puzzles.py proves the whole bank again with a second implementation.
import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../../src/core/types.ts';
import { CHESS_BANK } from '../../src/engines/logic/chess-bank.ts';
import {
  inCheck,
  isMate,
  isStalemate,
  legalMoves,
  moveOf,
  numberedLine,
  parseFen,
  perft,
  play,
  san,
  sanLine,
  toFen,
  typedMoves,
  uci,
} from '../../src/engines/logic/chess-board.ts';
import { explainChess } from '../../src/engines/logic/chess-explain.ts';
import { checkChessMove, proveChess } from '../../src/engines/logic/chess-judge.ts';
import { CHESS_MOVES, generateChess, ownMoves } from '../../src/engines/logic/chess.ts';
import { bankPuzzle } from './support/chess-bank.ts';

const LEVELS: Difficulty[] = [1, 2, 3, 4, 5];

describe('chess rules', () => {
  // published move counts of the usual test positions: castling, en passant, promotion, pins and checks
  const PERFT: [string, string, number[]][] = [
    ['start', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -', [20, 400, 8902]],
    ['castling and pins', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -', [48, 2039, 97862]],
    ['en passant', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -', [14, 191, 2812, 43238]],
    ['promotion', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -', [6, 264, 9467]],
    ['promotion with check', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -', [44, 1486, 62379]],
    ['middle game', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - -', [46, 2079, 89890]],
  ];
  it.each(PERFT)('%s: the number of legal move sequences is the published one', (_, fen, want) => {
    const p = parseFen(fen);
    expect(toFen(p)).toBe(fen);
    expect(want.map((_x, i) => perft(p, i + 1))).toEqual(want);
  });
  it('tells mate, stalemate and check apart', () => {
    const mate = parseFen('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq -');
    expect([inCheck(mate), isMate(mate), isStalemate(mate)]).toEqual([true, true, false]);
    const stale = parseFen('7k/5Q2/6K1/8/8/8/8/8 b - -');
    expect([inCheck(stale), isMate(stale), isStalemate(stale)]).toEqual([false, false, true]);
  });
  it('writes moves in algebraic notation', () => {
    const say = (fen: string, m: string) => san(parseFen(fen), moveOf(parseFen(fen), m)!);
    expect(say('r3k2r/8/8/8/8/8/8/R3K2R w KQkq -', 'e1g1')).toBe('O-O');
    expect(say('r3k2r/8/8/8/8/8/8/R3K2R w KQkq -', 'e1c1')).toBe('O-O-O');
    expect(say('r3k2r/8/8/8/8/8/8/R3K2R w KQkq -', 'a1a8')).toBe('Rxa8+');
    expect(say('4k3/P7/8/8/8/8/8/4K3 w - -', 'a7a8q')).toBe('a8=Q+');
    expect(say('4k3/8/8/2pP4/8/8/8/4K3 w - c6', 'd5c6')).toBe('dxc6');
    expect(say('4k3/8/8/8/8/2N3N1/8/4K3 w - -', 'c3e4')).toBe('Nce4');
    expect(say('6k1/5ppp/8/8/8/8/8/R3K3 w Q -', 'a1a8')).toBe('Ra8#');
    expect(numberedLine('8/8/8/8/8/8/8/8 w - -', ['Qd4+', 'Kb3', 'Qb4#'])).toBe('1. Qd4+ Kb3 2. Qb4#');
    expect(numberedLine('8/8/8/8/8/8/8/8 b - -', ['Qg2+', 'Ke5', 'Qd5#'])).toBe('1... Qg2+ 2. Ke5 Qd5#');
  });
});

describe('typed moves', () => {
  const typed = (fen: string, text: string) => typedMoves(parseFen(fen), text)?.map(uci);
  it('a capital letter names a piece and a small one a file; only an exact spelling decides between them', () => {
    const fen = 'r3kb1r/p3p1pp/8/1pNP4/P7/1b5P/4PPP1/1qQ1KB1R b Kkq -';
    expect(typed(fen, 'Bxa4')).toEqual(['b3a4']); // it used to play the pawn
    expect(typed(fen, 'bxa4')).toEqual(['b5a4']);
    expect(typed(fen, 'BXA4')!.sort()).toEqual(['b3a4', 'b5a4']);
  });
  it('signs, squares, zeros for castling and Arabic digits are understood; without a rival the case is free', () => {
    const rooks = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq -';
    for (const x of ['Rxa8+', 'Ra8', 'rxa8', 'R×a8', 'a1a8', 'A1-A8', 'Ra٨'])
      expect(typed(rooks, x), x).toEqual(['a1a8']);
    for (const x of ['O-O', '0-0', 'o-o']) expect(typed(rooks, x), x).toEqual(['e1g1']);
    expect(typed(rooks, '0-0-0')).toEqual(['e1c1']);
    expect(typed('4k3/P7/8/8/8/8/8/4K3 w - -', 'a8=q')).toEqual(['a7a8q']);
    expect(typed(rooks, 'Ra9')).toEqual([]);
    expect(typed(rooks, ' + ')).toBeUndefined();
  });
  it('a text that leaves something out means every move it fits; more than the name needs is understood too', () => {
    const two = '6k1/8/8/8/8/8/K7/1R3R2 w - -'; // both rooks can go to d1
    expect(typed(two, 'Rd1')!.sort()).toEqual(['b1d1', 'f1d1']); // it used to be called illegal
    expect(typed(two, 'rd1')!.sort()).toEqual(['b1d1', 'f1d1']);
    expect([typed(two, 'Rbd1'), typed(two, 'Rb1-d1'), typed(two, 'Rb7')]).toEqual([['b1d1'], ['b1d1'], ['b1b7']]);
    const pawn = 'n3k3/1P6/8/8/8/8/8/4K3 w - -'; // promotes on b8 and by taking on a8
    expect(typed(pawn, 'b8')!.sort()).toEqual(['b7b8b', 'b7b8n', 'b7b8q', 'b7b8r']);
    expect(typed(pawn, 'bxa8')!.sort()).toEqual(['b7a8b', 'b7a8n', 'b7a8q', 'b7a8r']);
    expect(typed(pawn, 'b7b8')!.sort()).toEqual(['b7b8b', 'b7b8n', 'b7b8q', 'b7b8r']);
    expect(typed(pawn, 'bxa8=N')).toEqual(['b7a8n']);
    // a pawn that captures names its file: "a8" alone is no move here
    expect(typed(pawn, 'a8')).toEqual([]);
    expect(typed('r3k2r/8/8/8/8/8/8/R3K2R w KQkq -', 'Kg1')).toEqual([]); // castling is written O-O
  });
  it('every legal move of the bank is found by its own name, and only it', () => {
    for (const l of LEVELS)
      for (const row of CHESS_BANK[l].filter((_, k) => k % 6 === 0)) {
        const p = parseFen(bankPuzzle(l, row).fen);
        for (const m of legalMoves(p)) expect(typedMoves(p, san(p, m))!.map(uci), `${row} ${uci(m)}`).toEqual([uci(m)]);
      }
  });
});

describe('chess puzzles (F02)', () => {
  it('the bank holds 60 different positions per level', () => {
    for (const l of LEVELS) expect(CHESS_BANK[l].length).toBe(60);
    const boards = LEVELS.flatMap((l) => CHESS_BANK[l].map((x) => x.split(' ')[0]));
    expect(new Set(boards).size).toBe(300);
  });
  it.each([1, 2, 4] as const)('level %i: every position has exactly one key, as claimed', (level) => {
    for (const x of CHESS_BANK[level]) {
      const p = bankPuzzle(level, x);
      expect(proveChess(p), x).toBe(true);
      const pos = parseFen(p.fen);
      const key = moveOf(pos, p.line[0])!;
      const after = play(pos, key);
      if (level === 2) expect(inCheck(after), x).toBe(true);
      if (level === 4) expect([inCheck(after), !!pos.board[key.to]], x).toEqual([false, false]);
    }
  });
  it('the main line of a mate ends in mate; every level states its number of moves', () => {
    for (const level of LEVELS)
      for (const x of CHESS_BANK[level]) {
        const p = bankPuzzle(level, x);
        expect(p.goal).toBe(level === 3 ? 'win' : 'mate');
        expect(sanLine(p.fen, p.line).length, x).toBe(p.line.length);
        if (p.goal === 'mate') {
          expect(p.line.length).toBe(2 * p.moves - 1);
          expect(sanLine(p.fen, p.line).at(-1), x).toMatch(/#$/);
        } else expect(p.gain).toBeGreaterThanOrEqual(3);
      }
  });
  it('mirrored and colour-exchanged forms keep the proof; the same seed gives the same puzzle', () => {
    const turns = new Set<string>();
    for (const level of [1, 2, 4] as const)
      for (let s = 0; s < 40; s++) {
        const p = generateChess(level, `form${s}`);
        expect(generateChess(level, `form${s}`)).toEqual(p);
        expect(p.id).toMatch(new RegExp(`^CHS-L${level}-`));
        expect(p.moves).toBe(CHESS_MOVES[level]);
        expect(proveChess(p), p.fen).toBe(true);
        turns.add(p.fen.split(' ')[1]);
      }
    expect([...turns].sort()).toEqual(['b', 'w']);
  });
  it('a changed key or a wrong claim is rejected', () => {
    for (const x of CHESS_BANK[2].slice(0, 10)) {
      const p = bankPuzzle(2, x);
      const other = legalMoves(parseFen(p.fen)).find((m) => uci(m) !== p.line[0])!;
      expect(proveChess({ ...p, line: [uci(other)] })).toBe(false);
      expect(proveChess({ ...p, moves: 1 })).toBe(false);
      expect(proveChess({ ...p, moves: 3 })).toBe(false);
    }
  });
  it('the judge accepts the key, refuses every other first move and plays the defence of the longest mate', () => {
    for (const x of CHESS_BANK[2].slice(0, 12)) {
      const p = bankPuzzle(2, x);
      for (const m of legalMoves(parseFen(p.fen))) {
        const v = checkChessMove(p.fen, uci(m), 'mate', ownMoves(p));
        expect(v.legal).toBe(true);
        expect(v.right, `${p.fen} ${uci(m)}`).toBe(uci(m) === p.line[0]);
      }
      const key = checkChessMove(p.fen, p.line[0], 'mate', 2);
      expect(key.mate).toBe(false);
      const pos = play(parseFen(p.fen), moveOf(parseFen(p.fen), p.line[0])!);
      const then = play(pos, moveOf(pos, key.reply!)!);
      // from the second move on, every move that mates is accepted
      const mates = legalMoves(then).filter((m) => isMate(play(then, m)));
      expect(mates.length).toBeGreaterThan(0);
      for (const m of mates)
        expect(checkChessMove(toFen(then), uci(m), 'mate', 1)).toMatchObject({ right: true, mate: true });
    }
    expect(checkChessMove(bankPuzzle(1, CHESS_BANK[1][0]).fen, 'a1a1', 'mate', 1).legal).toBe(false);
  });
  it('the explanation states only what the board shows', () => {
    for (const level of LEVELS)
      for (const x of CHESS_BANK[level]) {
        const p = bankPuzzle(level, x);
        const e = explainChess(p);
        expect(e.line.length).toBe(p.line.length);
        if (p.goal === 'win') {
          expect(e.tactic, x).not.toBeNull();
          continue;
        }
        // the final position is mate: a checking piece, and no square next to the king is free
        expect(e.picture!.checkers.length).toBeGreaterThan(0);
        expect(
          e.picture!.escapes.every((s) => s.own || s.by.length > 0),
          x,
        ).toBe(true);
        if (level === 2 || level === 4)
          expect(
            e.answers.reduce((n, a) => n + a.after.length, 0),
            x,
          ).toBe(e.replies);
      }
  });
});
