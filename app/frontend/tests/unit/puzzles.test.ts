import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  countSolutionsA,
  countSolutionsB,
  generateSudoku,
  grade,
  isValidSolution,
  type SudokuSize,
} from '../../src/engines/puzzles/sudoku.ts';
import {
  generateCrossword,
  isStructurallyValid,
  validateCrossword,
  prepareEntries,
  type DictEntry,
} from '../../src/engines/puzzles/crossword.ts';
import { normalizeArabic, isValidArabicAnswer, stripDiacritics } from '../../src/engines/puzzles/arabic.ts';
import type { Difficulty } from '../../src/core/types.ts';

describe('Sudoku', () => {
  const cases: [SudokuSize, Difficulty[]][] = [
    [4, [1, 2]],
    [6, [1, 2, 3, 4]],
    [9, [1, 2, 3, 4, 5]],
  ];
  for (const [N, levels] of cases)
    for (const L of levels)
      it(`${N}×${N} L${L}: valid solution, clues consistent, exactly one solution (two solvers)`, () => {
        const p = generateSudoku(N, L, `unit-${N}-${L}`, 40)!;
        expect(p).not.toBeNull();
        expect(p.difficulty).toBe(L);
        expect(isValidSolution(p.solution, N)).toBe(true);
        expect(p.puzzle.every((v, i) => !v || v === p.solution[i])).toBe(true);
        expect(countSolutionsA(p.puzzle, N, 3).count).toBe(1);
        expect(countSolutionsB(p.puzzle, N, 3)).toBe(1);
      });
  it('solvers detect multiple solutions and contradictions', () => {
    const empty = new Array(81).fill(0);
    expect(countSolutionsA(empty, 9, 2).count).toBe(2);
    expect(countSolutionsB(empty, 9, 2)).toBe(2);
    const bad = new Array(81).fill(0);
    bad[0] = 5;
    bad[1] = 5;
    expect(countSolutionsA(bad, 9, 2).count).toBe(0);
    expect(countSolutionsB(bad, 9, 2)).toBe(0);
  });
  it('difficulty is technique-based, not only clue count', () => {
    const p = generateSudoku(9, 3, 'tech', 40)!;
    expect(['locked_candidates']).toContain(grade(p.puzzle, 9).hardest);
  });
});

describe('Arabic normalization policy', () => {
  it('alif variants map to bare alif', () => {
    expect(normalizeArabic('أإآٱ')).toBe('اااا');
    expect(normalizeArabic('أخطبوط')).toBe('اخطبوط');
  });
  it('hamza forms, taa marbuta and alif maqsura stay distinct', () => {
    expect(normalizeArabic('مؤمن')).toBe('مؤمن');
    expect(normalizeArabic('شاطئ')).toBe('شاطئ');
    expect(normalizeArabic('سماء')).toBe('سماء');
    expect(normalizeArabic('مدرسة')).toBe('مدرسة');
    expect(normalizeArabic('مصطفى')).toBe('مصطفى');
    expect(normalizeArabic('مدرسة')).not.toBe(normalizeArabic('مدرسه'));
  });
  it('diacritics and tatweel are removed; spaces in multi-word answers removed', () => {
    expect(stripDiacritics('مُحَمَّدٌ')).toBe('محمد');
    expect(normalizeArabic('كـتـاب')).toBe('كتاب');
    expect(normalizeArabic('أبو ظبي')).toBe('ابوظبي');
  });
  it('Latin letters and digits are rejected', () => {
    expect(isValidArabicAnswer(normalizeArabic('abc'))).toBe(false);
    expect(isValidArabicAnswer(normalizeArabic('عام2020'))).toBe(false);
  });
});

describe('Crosswords', () => {
  const load = (l: 'ar' | 'en') =>
    JSON.parse(readFileSync(`public/data/dictionaries/${l}.json`, 'utf8')).entries as DictEntry[];
  for (const lang of ['ar', 'en'] as const)
    for (const L of [1, 3, 5] as Difficulty[])
      it(`${lang} L${L}: structurally valid with consistent clue-answer mapping`, () => {
        const cw = generateCrossword(load(lang), lang, L, `unit-${lang}-${L}`)!;
        expect(cw).not.toBeNull();
        expect(isStructurallyValid(cw.validation)).toBe(true);
        const all = [...cw.across, ...cw.down];
        expect(all.length).toBe(cw.words.length);
        for (const w of cw.words) {
          const clue = (w.dir === 'A' ? cw.across : cw.down).find((c) => c.number === w.number)!;
          expect(clue.clue).toBe(w.entry.clue);
          expect(clue.length).toBe([...w.norm].length);
        }
      });
  it('validator detects a corrupted grid and wrong numbering', () => {
    const cw = generateCrossword(load('en'), 'en', 2, 'corrupt')!;
    const grid = cw.grid.map((r) => r.slice());
    const w = cw.words[0];
    grid[w.r][w.c] = grid[w.r][w.c] === 'Z' ? 'Q' : 'Z';
    expect(validateCrossword({ ...cw, grid }).intersectionsConsistent).toBe(false);
    const numbers = cw.numbers.map((r) => r.slice());
    numbers[w.r][w.c] = 99;
    expect(validateCrossword({ ...cw, numbers }).numberingCorrect).toBe(false);
  });
  it('prepareEntries normalizes and filters invalid entries', () => {
    const out = prepareEntries(
      [
        {
          id: 'a',
          word: 'إسلام',
          language: 'ar',
          clue: 'x',
          category: 'c',
          difficulty: 1,
          source: 's',
          license: 'l',
          verificationStatus: 'v',
        },
        {
          id: 'b',
          word: 'ab1',
          language: 'ar',
          clue: 'x',
          category: 'c',
          difficulty: 1,
          source: 's',
          license: 'l',
          verificationStatus: 'v',
        },
      ],
      'ar',
    );
    expect(out.map((e) => e.normalized)).toEqual(['اسلام']);
    expect(out[0].word).toBe('إسلام'); // displayed spelling preserved
  });
});
