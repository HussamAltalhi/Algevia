// Release M (D-75): the puzzles History rebuilds from a seed, regenerated the way History does it. Used by
// tests/unit/puzzle-reproducibility.test.ts and, on purpose only, to write tests/fixtures/puzzle-fingerprints.json:
//   node tests/unit/support/puzzle-golden.ts --write
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Difficulty } from '../../../src/core/types.ts';
import { generateLogic, LOGIC_GROUPS } from '../../../src/engines/logic/index.ts';
import { generateCrossword, type DictEntry } from '../../../src/engines/puzzles/crossword.ts';
import { generateWordSearch } from '../../../src/engines/puzzles/wordsearch.ts';
import { make } from './logic-context.ts';

const FRONT = resolve(fileURLToPath(import.meta.url), '../../../..');
export const FIXTURE = resolve(FRONT, 'tests/fixtures/puzzle-fingerprints.json');
const dict = (f: string) =>
  (JSON.parse(readFileSync(resolve(FRONT, 'public/data/dictionaries', f), 'utf8')) as { entries: DictEntry[] }).entries;

export interface Golden {
  case: string;
  generatorVersion: string;
  id: string;
  fingerprint: string;
}

const LEVELS = [1, 2, 3, 4, 5] as Difficulty[];
const FIRST_KINDS = LOGIC_GROUPS.filter((g) => g.id !== 'd').flatMap((g) => g.kinds);

/** Every case, regenerated now: each logic kind at every level, and crosswords and word searches from each
 * dictionary version History knows (2.0 crosswords with the pre-D-69 candidate order, as History rebuilds them). */
export function goldenNow(): Golden[] {
  const out: Golden[] = [];
  const add = (name: string, p: { generatorVersion: string; id: string; fingerprint: string } | null) => {
    if (!p) throw new Error(`${name}: no puzzle`);
    out.push({ case: name, generatorVersion: p.generatorVersion, id: p.id, fingerprint: p.fingerprint });
  };
  for (const kind of FIRST_KINDS)
    for (const level of LEVELS) add(`${kind} L${level}`, generateLogic(kind, level, 'golden'));
  for (const lang of ['en', 'ar'] as const) {
    add(`crossword ${lang} 3.0`, generateCrossword(dict(`${lang}-3.json`), lang, 2, 'golden'));
    add(`crossword ${lang} 2.0`, generateCrossword(dict(`${lang}.json`), lang, 2, 'golden', null, undefined, true));
    for (const f of [`${lang}-3.json`, `${lang}.json`])
      add(
        `wordsearch ${f}`,
        generateWordSearch(dict(f), { language: lang, size: 12, difficulty: 'medium', theme: null, seed: 'golden' }),
      );
  }
  // Release Y (D-88): added after the older cases, which stay as they were recorded
  for (const kind of ['chess', 'arithcross', 'mental'] as const)
    for (const level of LEVELS) add(`${kind} L${level}`, make(kind, level, 'golden'));
  for (const kind of ['cryptogram', 'anagram'] as const)
    for (const lang of ['en', 'ar'] as const)
      for (const level of LEVELS) add(`${kind} ${lang} L${level}`, make(kind, level, 'golden', lang));
  return out;
}

if (process.argv.includes('--write')) {
  writeFileSync(FIXTURE, `${JSON.stringify(goldenNow(), null, 2)}\n`);
  console.log(`wrote ${FIXTURE}`);
}
