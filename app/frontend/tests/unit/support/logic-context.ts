// Release Y (D-88): a generated puzzle of any kind for a test. Cryptograms and anagrams also need a language, and
// anagrams the word list, which the app loads through data/dictionaries.ts and a test reads from disk.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Difficulty } from '../../../src/core/types.ts';
import {
  generateLogic,
  type LogicContext,
  type LogicKind,
  type LogicPuzzle,
} from '../../../src/engines/logic/index.ts';
import type { DictEntry } from '../../../src/engines/puzzles/crossword.ts';

const DATA = resolve(fileURLToPath(import.meta.url), '../../../../public/data/dictionaries');
type File = { version: string; categories?: { id: string; ar: string; en: string }[]; entries: DictEntry[] };
const files = new Map<string, File>();
export function dictionaryFile(lang: 'ar' | 'en'): File {
  let f = files.get(lang);
  if (!f) files.set(lang, (f = JSON.parse(readFileSync(resolve(DATA, `${lang}-3.json`), 'utf8')) as File));
  return f;
}
export const contextOf = (kind: LogicKind, language: 'ar' | 'en' = 'en'): LogicContext =>
  kind === 'cryptogram'
    ? { language }
    : kind === 'anagram'
      ? { language, dictionary: '3.0', entries: dictionaryFile(language).entries }
      : {};
export const make = (kind: LogicKind, level: Difficulty, seed: string, language: 'ar' | 'en' = 'en') =>
  generateLogic(kind, level, seed, contextOf(kind, language)) as LogicPuzzle;
