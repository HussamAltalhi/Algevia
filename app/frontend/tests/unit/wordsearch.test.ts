// FB-03 (owner feedback, D-62): Word Search generation — deterministic, valid, direction rules per difficulty,
// collision-safe placement, no accidental duplicates, Arabic normalisation, selection matching.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { DictEntry, Lang } from '../../src/engines/puzzles/crossword.ts';
import { normalizeArabic } from '../../src/engines/puzzles/arabic.ts';
import {
  DIRECTIONS,
  WS_DIFFICULTIES,
  WS_SIZES,
  WS_WORDS,
  candidateWords,
  generateWordSearch,
  isValidWordSearch,
  letters,
  lineCells,
  matchSelection,
  occurrences,
  verifyWordSearch,
  wordCells,
} from '../../src/engines/puzzles/wordsearch.ts';

const dict = (l: Lang) => JSON.parse(readFileSync(`public/data/dictionaries/${l}.json`, 'utf8')).entries as DictEntry[];
const DICT = { ar: dict('ar'), en: dict('en') };

describe('word search generator', () => {
  for (const language of ['ar', 'en'] as const)
    for (const size of WS_SIZES)
      for (const difficulty of WS_DIFFICULTIES)
        it(`${language} ${size}×${size} ${difficulty}: valid, verified, directions respected`, () => {
          for (const seed of ['a', 'b', 'c']) {
            const ws = generateWordSearch(DICT[language], { language, size, difficulty, seed })!;
            expect(ws, seed).not.toBeNull();
            expect(isValidWordSearch(ws.verification)).toBe(true);
            expect(isValidWordSearch(verifyWordSearch(ws))).toBe(true);
            expect(ws.grid.length).toBe(size);
            expect(ws.grid.every((row) => row.length === size && row.every((ch) => letters(ch).length === 1))).toBe(
              true,
            );
            expect(ws.words.length).toBeLessThanOrEqual(WS_WORDS[size].def);
            expect(ws.words.length).toBeGreaterThanOrEqual(Math.min(3, WS_WORDS[size].def));
            const allowed = DIRECTIONS[difficulty].map(([r, c]) => `${r},${c}`);
            for (const w of ws.words) {
              expect(allowed).toContain(`${w.dr},${w.dc}`);
              // the word is spelled exactly once in the whole grid, in any of the 8 directions
              expect(occurrences(ws.grid, w.norm)).toHaveLength(1);
              expect(
                wordCells(w)
                  .map(([r, c]) => ws.grid[r][c])
                  .join(''),
              ).toBe(w.norm);
            }
            expect(ws.id).toMatch(new RegExp(`^WS-${language.toUpperCase()}-${size}-[EMH]-[0-9a-f]{8}$`));
          }
        });

  it('is deterministic: the same options give the same puzzle and id', () => {
    const o = { language: 'ar' as const, size: 12 as const, difficulty: 'hard' as const, words: 12, seed: 'repeat' };
    const a = generateWordSearch(DICT.ar, o)!;
    const b = generateWordSearch(DICT.ar, o)!;
    expect(b).toEqual(a);
    expect(generateWordSearch(DICT.ar, { ...o, seed: 'other' })!.fingerprint).not.toBe(a.fingerprint);
  });

  it('honours the requested word count up to the size maximum, and themes', () => {
    const ws = generateWordSearch(DICT.en, { language: 'en', size: 15, difficulty: 'medium', words: 20, seed: 'x' })!;
    expect(ws.requestedWords).toBe(20);
    expect(ws.words.length).toBeLessThanOrEqual(20);
    const theme = DICT.en.find((e) => e.category)!.category;
    const themed = generateWordSearch(DICT.en, { language: 'en', size: 12, difficulty: 'easy', theme, seed: 't' });
    if (themed) for (const w of themed.words) expect(DICT.en.find((e) => e.id === w.entryId)?.category).toBe(theme);
  });

  it('Arabic words are normalised without changing their letters’ order or count', () => {
    const cands = candidateWords(DICT.ar, { language: 'ar', size: 10, theme: null });
    expect(cands.length).toBeGreaterThan(50);
    for (const { entry, norm } of cands.slice(0, 200)) {
      expect(norm).toBe(normalizeArabic(entry.word));
      expect(norm).not.toMatch(/[ً-ْـ]/); // no diacritics or tatweel in the grid
      expect(norm).not.toBe([...norm].reverse().join('')); // palindromes would match twice
    }
  });

  it('selection matching: forwards and backwards along the word, never other lines', () => {
    const ws = generateWordSearch(DICT.en, { language: 'en', size: 10, difficulty: 'hard', seed: 'sel' })!;
    for (const w of ws.words) {
      const cells = wordCells(w);
      const a = cells[0];
      const b = cells[cells.length - 1];
      expect(matchSelection(ws, a, b)).toBe(w);
      expect(matchSelection(ws, b, a)).toBe(w);
      if (cells.length > 3) expect(matchSelection(ws, a, cells[cells.length - 2])).toBeNull();
    }
    expect(lineCells([0, 0], [2, 3])).toEqual([]);
    expect(lineCells([0, 0], [2, 2])).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
    ]);
  });
});
