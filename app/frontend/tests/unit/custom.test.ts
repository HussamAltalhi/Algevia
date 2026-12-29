// The puzzle editor (Algevia 4.0 Release Y, F08): what is not a valid puzzle is never accepted as one, and puzzles of
// the owner's own stay out of the statistics.
import { describe, expect, it } from 'vitest';
import {
  checkCustom,
  CUSTOM_KINDS,
  CUSTOM_PROOF,
  CUSTOM_VERSION,
  NO_EDITOR,
  solveNonogram,
  type CustomInput,
  type WordClue,
} from '../../src/engines/custom.ts';
import { checkAnagram, type AnagramPuzzle } from '../../src/engines/logic/anagram.ts';
import { checkCryptarithm, solveCryptarithm, type CryptarithmPuzzle } from '../../src/engines/logic/cryptarithm.ts';
import { checkCryptogram, type CryptogramPuzzle } from '../../src/engines/logic/cryptogram.ts';
import { checkFutoshiki, generateFutoshiki, type FutoshikiPuzzle } from '../../src/engines/logic/futoshiki.ts';
import { checkNonogram, clueOf, generateNonogram, type NonogramPuzzle } from '../../src/engines/logic/nonogram.ts';
import {
  isStructurallyValid,
  validateCrossword,
  type Crossword,
  type DictEntry,
} from '../../src/engines/puzzles/crossword.ts';
import { generateSudoku, isValidSolution, type SudokuPuzzle } from '../../src/engines/puzzles/sudoku.ts';
import { occurrences, type WordSearch } from '../../src/engines/puzzles/wordsearch.ts';
import { achievements } from '../../src/learning/achievements.ts';
import { isCustom } from '../../src/learning/custom.ts';
import { progress } from '../../src/learning/daily.ts';
import { ALL_FILTERS, computeMetrics } from '../../src/learning/metrics.ts';
import { matchedSessions, personalRecords } from '../../src/learning/progress.ts';
import { newSession } from '../../src/learning/record.ts';
import { summarize } from '../../src/learning/scoring.ts';
import { PUZZLE_KINDS, type LearningSession, type PuzzleItem } from '../../src/learning/types.ts';
import { Rng } from '../../src/core/rng.ts';
import { contextOf } from './support/logic-context.ts';

const zeros = (n: number) => new Array<number>(n).fill(0);
/** An empty board of n cells with these values. */
const board = (n: number, at: Record<number, number>) => zeros(n).map((_, i) => at[i] ?? 0);
const words = (s: string): WordClue[] => s.split(' ').map((word) => ({ word, clue: `clue of ${word}` }));
const verdict = (x: CustomInput) => checkCustom(x).verdict;
const note = (x: CustomInput) => checkCustom(x).notes[0]?.k;

describe('which types have an editor', () => {
  it('says for every puzzle type how it is checked or why it has no editor', () => {
    expect([...CUSTOM_KINDS, ...Object.keys(NO_EDITOR)].sort()).toEqual([...PUZZLE_KINDS].sort());
  });
});

describe('custom Sudoku', () => {
  it('accepts the clues of generated puzzles and finds the same solution', () => {
    for (const [size, level] of [
      [4, 1],
      [6, 2],
      [9, 1],
      [9, 3],
      [9, 5],
    ] as const) {
      const p = generateSudoku(size, level, 'custom-test')!;
      const r = checkCustom({ kind: 'sudoku', size, givens: p.puzzle });
      expect(r.verdict).toBe('unique');
      const q = r.puzzle as SudokuPuzzle;
      expect(q.solution).toEqual(p.solution);
      expect(q.difficulty).toBe(p.difficulty);
      expect(q.generatorVersion).toBe(CUSTOM_VERSION);
    }
  });
  it('refuses a board with several solutions and names a cell with two possible digits', () => {
    const p = generateSudoku(9, 3, 'custom-open')!;
    const givens = p.puzzle.map((v, i) => (i < 27 ? 0 : v));
    const r = checkCustom({ kind: 'sudoku', size: 9, givens });
    expect(r).toMatchObject({ verdict: 'several', puzzle: null });
    // both values the message names lead to a complete, correct board
    const { a, b } = r.notes[0].v as { a: number; b: number };
    for (const d of [a, b]) {
      const g = givens.slice();
      g[r.cell!] = d;
      expect(checkCustom({ kind: 'sudoku', size: 9, givens: g }).verdict, String(d)).not.toBe('none');
    }
  });
  it('refuses contradictions, empty and full boards', () => {
    expect(note({ kind: 'sudoku', size: 9, givens: board(81, { 0: 5, 1: 5 }) })).toBe('ed.no.clash');
    const noPlace = zeros(81).map((_, i) => (i < 8 ? i + 1 : i === 17 ? 9 : 0));
    expect(note({ kind: 'sudoku', size: 9, givens: noPlace })).toBe('ed.no.solution');
    expect(verdict({ kind: 'sudoku', size: 9, givens: zeros(81) })).toBe('input');
    expect(verdict({ kind: 'sudoku', size: 4, givens: generateSudoku(4, 1, 'x')!.solution })).toBe('input');
    expect(verdict({ kind: 'sudoku', size: 4, givens: board(16, { 0: 7 }) })).toBe('input');
    expect(verdict({ kind: 'sudoku', size: 9, givens: zeros(80) })).toBe('input');
  });
  it('never accepts a board whose solution is not one', () => {
    const p = generateSudoku(9, 2, 'custom-mutate')!;
    const rng = new Rng('custom-mutate');
    for (let k = 0; k < 40; k++) {
      const i = rng.int(0, 80);
      const g = p.puzzle.slice();
      g[i] = rng.int(0, 9);
      const r = checkCustom({ kind: 'sudoku', size: 9, givens: g });
      if (!r.puzzle) continue;
      const q = r.puzzle as SudokuPuzzle;
      expect(isValidSolution(q.solution, 9) && g.every((v, j) => !v || v === q.solution[j])).toBe(true);
    }
  });
});

describe('custom nonogram', () => {
  it('accepts exactly the pictures whose numbers allow no other picture (compared with an independent count)', () => {
    // independent count: every line pattern with the same runs, tried row by row
    const count = (n: number, rows: number[][], cols: number[][]) => {
      const fits = rows.map((r) =>
        Array.from({ length: 1 << n }, (_, m) => Array.from({ length: n }, (_x, k) => (m >> k) & 1)).filter(
          (l) => clueOf(l).join() === r.join(),
        ),
      );
      let found = 0;
      const rec = (r: number, g: number[][]) => {
        if (found > 1) return;
        if (r === n) {
          if (cols.every((c, k) => clueOf(g.map((l) => l[k])).join() === c.join())) found++;
          return;
        }
        for (const l of fits[r]) rec(r + 1, [...g, l]);
      };
      rec(0, []);
      return found;
    };
    const rng = new Rng('custom-nonogram');
    const seen = { unique: 0, several: 0 };
    for (let k = 0; k < 60; k++) {
      const cells = Array.from({ length: 25 }, () => (rng.bool(0.5) ? 1 : 0));
      const r = checkCustom({ kind: 'nonogram', n: 5, cells });
      const rows = Array.from({ length: 5 }, (_, i) => clueOf(cells.slice(i * 5, i * 5 + 5)));
      const cols = Array.from({ length: 5 }, (_, c) => clueOf([0, 1, 2, 3, 4].map((i) => cells[i * 5 + c])));
      const verdict = count(5, rows, cols) === 1 ? 'unique' : 'several';
      expect(r.verdict).toBe(verdict);
      seen[verdict]++;
      if (r.puzzle) expect(checkNonogram(r.puzzle as NonogramPuzzle, cells)).toBe(true);
    }
    expect(Math.min(seen.unique, seen.several)).toBeGreaterThan(5);
  });
  it('confirms generated pictures and stays fast on noisy 15×15 ones', () => {
    const p = generateNonogram(5, 'custom')!;
    expect(verdict({ kind: 'nonogram', n: 15, cells: p.solution })).toBe('unique');
    const rng = new Rng('noise');
    const t0 = performance.now();
    for (let k = 0; k < 10; k++)
      verdict({ kind: 'nonogram', n: 15, cells: Array.from({ length: 225 }, () => (rng.bool(0.35) ? 1 : 0)) });
    expect(performance.now() - t0).toBeLessThan(5000);
    expect(solveNonogram([[1], [1]], [[1], [1]])).toHaveLength(2);
    expect(verdict({ kind: 'nonogram', n: 5, cells: zeros(25) })).toBe('input');
  });
});

describe('custom Futoshiki and cryptarithm', () => {
  it('Futoshiki: one solution is accepted, a missing clue is noticed', () => {
    const p = generateFutoshiki(5, 'custom'); // minimal: without any clue it has more than one solution
    const ok = checkCustom({ kind: 'futoshiki', n: p.n, givens: p.givens, rel: p.rel });
    expect(ok.verdict).toBe('unique');
    expect(checkFutoshiki(p, (ok.puzzle as FutoshikiPuzzle).solution)).toBe(true);
    expect(verdict({ kind: 'futoshiki', n: p.n, givens: p.givens, rel: p.rel.slice(1) })).toBe('several');
    expect(
      verdict({
        kind: 'futoshiki',
        n: 4,
        givens: zeros(16),
        rel: [
          [0, 1],
          [1, 0],
        ],
      }),
    ).toBe('none');
    expect(note({ kind: 'futoshiki', n: 4, givens: board(16, { 3: 1 }), rel: [] })).toBe('ed.no.signs');
    // a sign between cells that are not neighbours is not a sign
    expect(note({ kind: 'futoshiki', n: 4, givens: board(16, { 3: 1 }), rel: [[3, 4]] })).toBe('ed.no.signs');
  });
  it('cryptarithm: the classic with one solution, its digits, and what is refused', () => {
    const cry = (list: string, op: '+' | '-' = '+', known = ''): CustomInput => ({
      kind: 'cryptarithm',
      op,
      words: list.split(' '),
      known,
    });
    const r = checkCustom(cry('send more money'));
    expect(r.verdict).toBe('unique');
    const p = r.puzzle as CryptarithmPuzzle;
    expect(checkCryptarithm(p, p.solution)).toBe(true);
    expect(Object.fromEntries(p.letters!.map((l, i) => [l, p.solution[i]]))).toEqual({
      S: 9,
      E: 5,
      N: 6,
      D: 7,
      M: 1,
      O: 0,
      R: 8,
      Y: 2,
    });
    expect(verdict(cry('A B C'))).toBe('several');
    expect(verdict(cry('A B C', '+', 'A=1, B=2'))).toBe('unique');
    expect(verdict(cry('AB CDE F', '-'))).toBe('none');
    expect(note(cry('A B C', '+', 'Z=1'))).toBe('ed.no.known');
    expect(note(cry('A B C', '+', 'A=1 B=2 C=3'))).toBe('ed.no.full');
    expect(note(cry('ABCDEF GHIJK LMNOP'))).toBe('ed.no.letters');
    expect(note(cry('A1 B C'))).toBe('ed.no.latin');
    expect(note(cry('A B'))).toBe('ed.no.terms');
  });
  it('cryptarithm: digits given in advance must be possible and must not contradict each other', () => {
    const known = (s: string, list = 'BK DHJ IF HDD') =>
      checkCustom({ kind: 'cryptarithm', op: '+', words: list.split(' '), known: s });
    // B is the first digit of BK: this was called "several" although there is no solution
    expect(known('B=0 D=7 H=8 J=2')).toMatchObject({ verdict: 'none', notes: [{ k: 'ed.no.zero', v: { s: 'B' } }] });
    // a number with one digit may be 0
    expect(known('B=0', 'A B AC').notes[0]?.k).not.toBe('ed.no.zero');
    expect(known('A=1 A=2', 'A B C')).toMatchObject({ notes: [{ k: 'ed.no.knownTwice', v: { s: 'A=2' } }] });
    expect(known('A=1 B=1', 'A B C')).toMatchObject({ notes: [{ k: 'ed.no.knownTwice', v: { s: 'B=1' } }] });
    expect(known('A=1 A=1 B=2', 'A B C').verdict).toBe('unique');
    // the solver itself knows the rule too
    expect(solveCryptarithm({ op: '+', terms: [[0, 1], [2], [3, 4]], givens: [0, -1, -1, -1, -1] }).count).toBe(0);
  });
});

describe('custom puzzles with words', () => {
  it('crossword: every word is placed once and the structure holds, in both languages', () => {
    for (const [language, list] of [
      ['en', 'algebra graph limit matrix vector prime angle circle number series planet garden'],
      ['ar', 'مدرسة مكتبة كتاب مدينة سماء بحر قمر'],
    ] as const) {
      const r = checkCustom({ kind: 'crossword', language, words: words(list) });
      expect(r.verdict, `${language} ${JSON.stringify(r.notes)}`).toBe('checked');
      const cw = r.puzzle as Crossword;
      expect(cw.words).toHaveLength(list.split(' ').length);
      expect(isStructurallyValid(validateCrossword(cw))).toBe(true);
      expect([...cw.across, ...cw.down].every((c) => c.clue === `clue of ${c.answer}`)).toBe(true);
    }
  });
  it('crossword: words that cannot cross, have no clue, or are not of the language are named', () => {
    const cw = (list: WordClue[], language: 'ar' | 'en' = 'en'): CustomInput => ({
      kind: 'crossword',
      language,
      words: list,
    });
    expect(note(cw(words('fly cot men')))).toBe('ed.no.cross');
    expect(note(cw([...words('graph limit'), { word: 'matrix', clue: ' ' }]))).toBe('ed.no.clue');
    expect(note(cw(words('graph limit مدرسة')))).toBe('ed.no.words');
    expect(note(cw(words('graph limit Graph')))).toBe('ed.no.twice');
    expect(note(cw(words('graph limit')))).toBe('ed.no.count');
  });
  it('word search: every word stands in the grid exactly once', () => {
    for (const [language, list] of [
      ['en', ['graph', 'limit', 'matrix', 'vector', 'prime']],
      ['ar', ['مدرسة', 'كتاب', 'قلم', 'معلم']],
    ] as const) {
      const r = checkCustom({ kind: 'wordsearch', language, size: 10, difficulty: 'hard', words: ['', ...list] });
      expect(r.verdict).toBe('checked');
      const w = r.puzzle as WordSearch;
      expect(w.words).toHaveLength(list.length);
      for (const x of w.words) expect(occurrences(w.grid, x.norm)).toHaveLength(1);
    }
    expect(
      note({ kind: 'wordsearch', language: 'en', size: 8, difficulty: 'easy', words: ['mathematics', 'cat', 'dog'] }),
    ).toBe('ed.no.long');
    expect(
      note({ kind: 'wordsearch', language: 'en', size: 8, difficulty: 'hard', words: ['planet', 'plane', 'cat'] }),
    ).toBe('ed.no.nested');
  });
  it('word search: words that would stand in the grid twice are named, as no size could help', () => {
    const ws = (words: string[], language: 'ar' | 'en' = 'en') =>
      checkCustom({ kind: 'wordsearch', language, size: 20, difficulty: 'hard', words }).notes[0];
    const named = (k: string, ...s: string[]) => ({ k, v: { s: s.map((w) => `\u2068${w}\u2069`).join(' · ') } });
    expect(ws(['level', 'graph', 'limit'])).toEqual(named('ed.no.mirror', 'level'));
    expect(ws(['graph', 'cat', 'limit', 'cats'])).toEqual(named('ed.no.nested', 'cat', 'cats'));
    // backwards: "tac" in "tactic", and "gnat" is "tang" reversed
    expect(ws(['graph', 'gnat', 'limit', 'tang'])).toEqual(named('ed.no.nested', 'gnat', 'tang'));
    expect(ws(['كتاب', 'باب', 'قلم'], 'ar')).toEqual(named('ed.no.mirror', 'باب'));
    expect(ws(['كتاب', 'قلم', 'قلمان'], 'ar')).toEqual(named('ed.no.nested', 'قلم', 'قلمان'));
  });
  it('cryptogram: the sentence is the solution, and foreign characters are refused', () => {
    const crg = (text: string, language: 'ar' | 'en' = 'en'): CustomInput => ({
      kind: 'cryptogram',
      language,
      level: 5,
      text,
    });
    for (const [text, language] of [
      ['Every triangle has three sides and three angles.', 'en'],
      ['لكل مثلث ثلاثة أضلاع وثلاث زوايا.', 'ar'],
    ] as const) {
      const r = checkCustom(crg(text, language));
      expect(r.verdict).toBe('checked');
      const p = r.puzzle as CryptogramPuzzle;
      expect(p.text).toBe(text);
      expect(checkCryptogram(p, p.solution)).toBe(true);
      expect(p.solution.every((v, id) => p.cipher[id] !== v - 1)).toBe(true);
    }
    expect(note(crg('Every triangle has 3 sides and angles.'))).toBe('ed.no.signsText');
    expect(note(crg('Hi.'))).toBe('ed.no.text');
    expect(note(crg('a sentence that is far too long '.repeat(6)))).toBe('ed.no.longText');
  });
  it('text copied from a PDF: joined and positioned letter forms are the ordinary letters', () => {
    const crg = (text: string, language: 'ar' | 'en') =>
      checkCustom({ kind: 'cryptogram', language, level: 5, text }).puzzle as CryptogramPuzzle;
    // the first word is one character here, and it was missing from the puzzle
    const p = crg('ﻻ يصح إلا الصحيح في كل زمان', 'ar');
    expect(p.text).toBe('لا يصح إلا الصحيح في كل زمان');
    expect(p.words).toHaveLength(7);
    // a vowel mark in such a form brings no space with it; a lengthened letter is no foreign one
    expect(crg('ﻛﺘﺎﺏﹲ ﺟﺪﻳﺪﹲ ﻓﻲ ﺍﻟﻤﻜﺘﺒـﺔ', 'ar').words).toHaveLength(4);
    expect(crg('the ﬁrst ﬂoor has many oﬃces', 'en').text).toBe('the first floor has many offices');
    const w = checkCustom({ kind: 'anagram', language: 'ar', words: [{ word: 'ﻛﺘﺎﺏ', clue: '' }] });
    expect((w.puzzle as AnagramPuzzle).words[0].word).toBe('كتاب');
  });
  it('anagram: other listed words with the same letters are accepted too', () => {
    const dict = contextOf('anagram', 'en').entries! as DictEntry[];
    const r = checkCustom({ kind: 'anagram', language: 'en', words: words('planet listen') }, dict);
    const p = r.puzzle as AnagramPuzzle;
    expect(r.verdict).toBe('checked');
    const w = p.words.find((x) => x.word === 'planet')!;
    expect(w.letters).not.toBe('PLANET');
    expect([...w.letters].sort().join('')).toBe([...'PLANET'].sort().join(''));
    for (const a of w.accepted) expect(checkAnagram(w, a, 'en')).toBe('right');
    expect(checkCustom({ kind: 'anagram', language: 'en', words: words('aaa') }, dict).notes[0].k).toBe('ed.no.mix');
  });
  it('gives the same puzzle for the same input', () => {
    for (const x of [
      { kind: 'crossword', language: 'en', words: words('algebra graph limit matrix') },
      { kind: 'wordsearch', language: 'en', size: 10, difficulty: 'easy', words: ['graph', 'limit', 'angle'] },
      { kind: 'cryptogram', language: 'en', level: 3, text: 'Every triangle has three sides.' },
      { kind: 'anagram', language: 'en', words: words('graph limit') },
    ] satisfies CustomInput[])
      expect(checkCustom(x)).toEqual(checkCustom(x));
  });
});

describe('hostile input', () => {
  it('is refused with a reason, never with an error', () => {
    const long = 'x'.repeat(5000);
    for (const x of [
      { kind: 'crossword', language: 'en', words: Array.from({ length: 300 }, () => ({ word: long, clue: long })) },
      { kind: 'wordsearch', language: 'ar', size: 8, difficulty: 'easy', words: ['<b>', '؟؟؟', '123'] },
      { kind: 'cryptogram', language: 'en', level: 1, text: long },
      { kind: 'anagram', language: 'ar', words: [{ word: 'a b', clue: '' }] },
      { kind: 'cryptarithm', op: '-', words: ['', '', ''], known: '=' },
      { kind: 'futoshiki', n: 99, givens: [], rel: [] },
      { kind: 'nonogram', n: 7, cells: zeros(49) },
    ] satisfies CustomInput[]) {
      const r = checkCustom(x);
      expect(r.verdict, x.kind).toBe('input');
      expect(r.notes).toHaveLength(1);
    }
    expect(Object.values(CUSTOM_PROOF)).toHaveLength(CUSTOM_KINDS.length);
  });
});

describe('results of the owner’s own puzzles', () => {
  const at = Date.UTC(2026, 11, 29, 10);
  const session = (id: string, custom?: string): LearningSession => {
    const item: PuzzleItem = {
      kind: 'sudoku',
      ref: {
        id,
        fingerprint: id,
        generatorVersion: 'v',
        seed: 's',
        params: { size: 9, difficulty: 2, ...(custom ? { custom } : {}) },
      },
      total: 50,
      correct: 50,
      completed: true,
      hints: 0,
      revealed: false,
      activeMs: 60_000,
    };
    const s = { ...newSession('sudoku', 'play', 'en', [item]), id, status: 'completed' as const, activeMs: 60_000 };
    return Object.freeze({ ...s, startedAt: at, updatedAt: at, endedAt: at, summary: summarize(s) });
  };
  it('count nowhere: metrics, study time, records, streak, achievements', () => {
    const own = [session('own', 'abc')];
    expect(isCustom(own[0])).toBe(true);
    expect(isCustom(session('normal'))).toBe(false);
    expect(computeMetrics(own, ALL_FILTERS).puzzles.sudoku.played).toBe(0);
    expect(computeMetrics(own, ALL_FILTERS).studyMs).toBe(0);
    expect(matchedSessions(own, ALL_FILTERS)).toEqual([]);
    expect(personalRecords(own, [], at).fastest).toEqual([]);
    expect(progress(own, at)).toMatchObject({ activeToday: false, streak: 0, weekMs: 0 });
    const x = { paths: [], map: null, answers: [], bank: [] };
    const count = (s: LearningSession[]) => achievements({ ...x, sessions: s }).find((a) => a.id === 'puzzles')?.value;
    expect(count([session('normal')])).toBe(1);
    expect(count(own)).toBe(0);
  });
});
