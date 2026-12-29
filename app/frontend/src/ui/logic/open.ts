// Generating a logic puzzle for a page (Release Y): loads what some kinds need besides level and seed (the word list of
// an anagram), runs the generator in the worker, and gives the exact puzzle back. Used by the puzzle page, the daily pack
// and History replay, so that the same address always means the same puzzle.
import type { Difficulty } from '../../core/types.ts';
import { DICT_VERSION, dictVersionOf, loadDictionary } from '../../data/dictionaries.ts';
import type { LogicContext, LogicKind, LogicPuzzle } from '../../engines/logic/index.ts';
import { parseMental } from '../../engines/logic/mental.ts';
import { runInWorker } from '../../workers/client.ts';

export interface OpenOptions {
  language?: 'ar' | 'en';
  /** mental arithmetic: operations, questions, minutes (mentalText) */
  options?: string;
  /** the version of the word list a stored puzzle was made from; absent = the current one */
  dict?: unknown;
}
export async function contextFor(kind: LogicKind, o: OpenOptions): Promise<LogicContext> {
  if (kind === 'mental') return { mental: parseMental(o.options) };
  if (kind === 'cryptogram') return { language: o.language ?? 'en' };
  if (kind !== 'anagram') return {};
  const language = o.language ?? 'en';
  const dictionary = o.dict === undefined ? DICT_VERSION : dictVersionOf(o.dict);
  if (!dictionary) throw new Error(`unknown word list ${String(o.dict)}`);
  return { language, dictionary, entries: await loadDictionary(language, dictionary) };
}
export async function openLogic(
  kind: LogicKind,
  level: Difficulty,
  seed: string,
  o: OpenOptions = {},
): Promise<{ result: LogicPuzzle | null; ms: number }> {
  const ctx = await contextFor(kind, o);
  return runInWorker<LogicPuzzle | null>({ type: 'logic', kind, level, seed, ctx }).promise;
}
