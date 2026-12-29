/// <reference lib="webworker" />
// Judges a chess move and explains a solution without blocking the page (Release Y, F02). The worker stays alive while
// a chess puzzle is open; every request is a bounded search of the proved puzzle (chess-solve.ts).
import { checkChessMove, findMate } from '../engines/logic/chess-judge.ts';
import type { ChessPuzzle } from '../engines/logic/chess.ts';
import { explainChess } from '../engines/logic/chess-explain.ts';

export type ChessRequest =
  | { n: number; type: 'move'; fen: string; move: string; goal: 'mate' | 'win'; left: number }
  | { n: number; type: 'find'; fen: string; left: number }
  | { n: number; type: 'explain'; puzzle: Pick<ChessPuzzle, 'fen' | 'goal' | 'moves' | 'line'> };

self.onmessage = (ev: MessageEvent<ChessRequest>) => {
  const r = ev.data;
  const result =
    r.type === 'move'
      ? checkChessMove(r.fen, r.move, r.goal, r.left)
      : r.type === 'find'
        ? findMate(r.fen, r.left)
        : explainChess(r.puzzle);
  (self as unknown as DedicatedWorkerGlobalScope).postMessage({ n: r.n, result });
};
