// Release Y (F02): the proof of every chess position of level 5, in groups of ten (see chess.test.ts).
import { describe, expect, it } from 'vitest';
import { CHESS_BANK } from '../../src/engines/logic/chess-bank.ts';
import { proveChess } from '../../src/engines/logic/chess-judge.ts';
import { bankPuzzle } from './support/chess-bank.ts';

describe('chess puzzles of level 5 (F02)', () => {
  it.each([0, 10, 20, 30, 40, 50])('positions %i and the next nine have exactly one key, as claimed', (from) => {
    for (const x of CHESS_BANK[5].slice(from, from + 10)) expect(proveChess(bankPuzzle(5, x)), x).toBe(true);
  });
});
