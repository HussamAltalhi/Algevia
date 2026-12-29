/// <reference lib="webworker" />
// Background generation so the UI never freezes. Cancellation = worker.terminate() from the page.
import { generateBatch } from '../engines/math/registry.ts';
import { generateSudokuBatch, type SudokuSize } from '../engines/puzzles/sudoku.ts';
import type { Difficulty } from '../core/types.ts';
import type { GenConstraints } from '../engines/math/options.ts';
import { generateLogic, type LogicContext, type LogicKind } from '../engines/logic/index.ts';
import { generatePasswordWordSearch, type WsPasswordOptions } from '../engines/puzzles/wordsearch-password.ts';
import { checkCustom, type CustomInput } from '../engines/custom.ts';
import type { DictEntry } from '../engines/puzzles/crossword.ts';

export type WorkerRequest =
  | {
      type: 'math';
      categoryId: string;
      difficulty: Difficulty | 'mixed';
      quantity: number;
      seed: string;
      options?: Record<string, unknown>;
      constraints?: GenConstraints;
      idPrefix?: string;
    }
  | { type: 'mixed'; categories: string[]; difficulty: Difficulty | 'mixed'; quantity: number; seed: string }
  | { type: 'sudoku'; size: SudokuSize; difficulty: Difficulty | 'mixed'; quantity: number; seed: string }
  | { type: 'logic'; kind: LogicKind; level: Difficulty; seed: string; ctx?: LogicContext }
  // 3.5.1 (D-80): the Hidden Password search is bounded but can take a moment on large grids
  | { type: 'wspassword'; entries: DictEntry[]; options: WsPasswordOptions }
  // Release Y (D-88): the check of a puzzle made in the editor; `entries` = word list of an anagram
  | { type: 'custom'; input: CustomInput; entries: DictEntry[] };

const post = (m: unknown) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

self.onmessage = (ev: MessageEvent<WorkerRequest>) => {
  const r = ev.data;
  const t0 = performance.now();
  try {
    if (r.type === 'math') {
      const res = generateBatch(
        {
          categoryId: r.categoryId,
          difficulty: r.difficulty,
          quantity: r.quantity,
          seed: r.seed,
          options: r.options,
          constraints: r.constraints,
          idPrefix: r.idPrefix ?? 'G-',
        },
        (n) => post({ type: 'progress', n }),
      );
      post({ type: 'done', result: res, ms: performance.now() - t0 });
    } else if (r.type === 'mixed') {
      const per = Math.ceil(r.quantity / r.categories.length);
      const all = [];
      for (const c of r.categories) {
        const res = generateBatch({
          categoryId: c,
          difficulty: r.difficulty,
          quantity: per,
          seed: r.seed,
          idPrefix: 'G-',
        });
        all.push(...res.exercises);
        post({ type: 'progress', n: all.length });
      }
      post({
        type: 'done',
        result: {
          exercises: all.slice(0, r.quantity),
          requested: r.quantity,
          produced: Math.min(all.length, r.quantity),
          exhausted: all.length < r.quantity,
        },
        ms: performance.now() - t0,
      });
    } else if (r.type === 'wspassword') {
      post({ type: 'done', result: generatePasswordWordSearch(r.entries, r.options), ms: performance.now() - t0 });
    } else if (r.type === 'custom') {
      post({ type: 'done', result: checkCustom(r.input, r.entries), ms: performance.now() - t0 });
    } else if (r.type === 'logic') {
      post({ type: 'done', result: generateLogic(r.kind, r.level, r.seed, r.ctx), ms: performance.now() - t0 });
    } else {
      const res = generateSudokuBatch(r.size, r.difficulty, r.quantity, r.seed, (n) => post({ type: 'progress', n }));
      post({ type: 'done', result: res, ms: performance.now() - t0 });
    }
  } catch (e) {
    post({ type: 'error', message: String(e) });
  }
};
