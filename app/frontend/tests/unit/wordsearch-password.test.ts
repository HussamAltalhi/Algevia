// Hidden-password word search (wordsearch-password.ts): crossing out every listed word leaves exactly the password,
// read row-major in reading order. Checks coverage, the password, uniqueness, directions, Arabic normalisation,
// determinism, bounded failure, the measured support table, tamper detection by the independent verifier, and that the
// classic generator is unchanged.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { DictEntry, Lang } from '../../src/engines/puzzles/crossword.ts';
import { ARABIC_LETTERS, normalizeArabic } from '../../src/engines/puzzles/arabic.ts';
import {
  DIRECTIONS,
  WS_DIFFICULTIES,
  WS_SIZES,
  candidateWords,
  generateWordSearch,
  letters,
  occurrences,
  wordCells,
  type WordSearch,
} from '../../src/engines/puzzles/wordsearch.ts';
import {
  WS_PASSWORD_SUPPORT,
  WS_PASSWORD_VERSION,
  buildPasswordWordSearch,
  checkPasswordReproducible,
  generatePasswordWordSearch,
  isValidPasswordWordSearch,
  passwordLengths,
  passwordSupported,
  remainingCells,
  verifyPasswordWordSearch,
  type WsPasswordOptions,
} from '../../src/engines/puzzles/wordsearch-password.ts';

const dict = (l: Lang) =>
  JSON.parse(readFileSync(`public/data/dictionaries/${l}-3.json`, 'utf8')).entries as DictEntry[];
const DICT = { ar: dict('ar'), en: dict('en') };

const gen = (o: WsPasswordOptions) => {
  const r = generatePasswordWordSearch(DICT[o.language], o);
  expect(r.failure, JSON.stringify(o)).toBeNull();
  return r.puzzle!;
};

/** Everything the puzzle promises, recomputed here without the module's verifier. */
function checkPuzzle(ws: WordSearch) {
  const n = ws.size;
  expect(ws.kind).toBe('wordsearch');
  expect(ws.mode).toBe('password');
  expect(ws.generatorVersion).toBe(WS_PASSWORD_VERSION);
  expect(ws.id).toMatch(new RegExp(`^WSP-${ws.language.toUpperCase()}-${n}-[EMH]-[0-9a-f]{8}$`));
  expect(ws.requestedWords).toBe(ws.words.length);
  expect(ws.grid).toHaveLength(n);
  for (const row of ws.grid) {
    expect(row).toHaveLength(n);
    for (const ch of row) expect(letters(ch)).toHaveLength(1);
  }
  const pw = ws.password!;
  const covered = new Map<string, number>();
  const allowed = DIRECTIONS[ws.difficulty].map(([r, c]) => `${r},${c}`);
  for (const w of ws.words) {
    expect(allowed).toContain(`${w.dr},${w.dc}`);
    expect(
      wordCells(w)
        .map(([r, c]) => ws.grid[r][c])
        .join(''),
    ).toBe(w.norm);
    expect(occurrences(ws.grid, w.norm)).toHaveLength(1);
    expect(w.norm).not.toBe(pw.norm);
    for (const [r, c] of wordCells(w)) covered.set(`${r},${c}`, (covered.get(`${r},${c}`) ?? 0) + 1);
  }
  const norms = ws.words.map((w) => w.norm);
  expect(new Set(norms).size).toBe(norms.length);
  for (const a of norms)
    for (const b of norms) if (a !== b) expect(b.includes(a) || b.includes([...a].reverse().join(''))).toBe(false);
  // full coverage of every non-password cell; password cells uncovered
  const pwCells = new Set(pw.cells.map(([r, c]) => `${r},${c}`));
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) expect(covered.has(`${r},${c}`), `${r},${c}`).toBe(!pwCells.has(`${r},${c}`));
  // the uncovered cells, row-major, spell the password
  const rest: [number, number][] = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!covered.has(`${r},${c}`)) rest.push([r, c]);
  expect(rest).toEqual(pw.cells);
  expect(remainingCells(ws)).toEqual(pw.cells);
  expect(rest.map(([r, c]) => ws.grid[r][c]).join('')).toBe(pw.norm);
  expect(isValidPasswordWordSearch(verifyPasswordWordSearch(ws))).toBe(true);
  expect(Object.values(ws.verification).every(Boolean)).toBe(true);
  return [...covered.values()].filter((v) => v > 1).length;
}

describe('hidden-password word search: supported combinations', () => {
  for (const language of ['ar', 'en'] as const)
    for (const size of WS_SIZES)
      for (const difficulty of WS_DIFFICULTIES) {
        const lengths = passwordLengths(language, size, difficulty, null);
        if (lengths.length === 0) continue;
        it(`${language} ${size}×${size} ${difficulty}: lengths ${lengths[0]}…${lengths.at(-1)}`, () => {
          // small grids: several lengths and seeds; large grids: the shortest and the longest length once
          const picks =
            size <= 12 ? [lengths[0], lengths[lengths.length >> 1], lengths.at(-1)!] : [lengths[0], lengths.at(-1)!];
          let shared = 0;
          for (const [i, length] of picks.entries()) {
            const ws = gen({ language, size, difficulty, seed: `t${i}`, length });
            expect(letters(ws.password!.norm)).toHaveLength(length);
            expect(ws.requestedLength).toBe(length);
            shared += checkPuzzle(ws);
          }
          // words overlap where their letters agree
          expect(shared).toBeGreaterThan(0);
        });
      }
});

describe('hidden-password word search: options and failures', () => {
  it('automatic length picks a supported length deterministically and records null as requested', () => {
    const o = { language: 'en' as const, size: 10 as const, difficulty: 'medium' as const, seed: 'auto' };
    const a = gen(o);
    expect(passwordLengths('en', 10, 'medium', null)).toContain(letters(a.password!.norm).length);
    expect(a.requestedLength).toBeNull();
    expect(gen({ ...o, length: null })).toEqual(a);
    // the same puzzle again from the exact length (History regenerates either way)
    const exact = gen({ ...o, length: letters(a.password!.norm).length });
    expect(exact.fingerprint).toBe(a.fingerprint);
  });

  it('themes: listed words from the theme, the password from the theme when it has one', () => {
    for (const language of ['ar', 'en'] as const) {
      const themes = Object.keys(WS_PASSWORD_SUPPORT[language]).filter((t) => t !== '*');
      expect(themes.length, language).toBeGreaterThan(0);
      for (const theme of themes.slice(0, 3)) {
        const key = Object.keys(WS_PASSWORD_SUPPORT[language][theme]).sort()[0];
        const size = Number(key.slice(0, -1)) as 8;
        const difficulty = WS_DIFFICULTIES.find((d) => d[0] === key.at(-1))!;
        expect(passwordSupported(language, size, difficulty, theme)).toBe(true);
        const ws = gen({ language, size, difficulty, theme, seed: 'theme' });
        checkPuzzle(ws);
        expect(ws.theme).toBe(theme);
        const cat = (id: string) => DICT[language].find((e) => e.id === id)!.category;
        for (const w of ws.words) expect(cat(w.entryId)).toBe(theme);
        const len = letters(ws.password!.norm).length;
        const themedPw = candidateWords(DICT[language], { language, size, theme }).some(
          (x) => letters(x.norm).length === len,
        );
        if (themedPw) expect(cat(ws.password!.entryId)).toBe(theme);
      }
    }
  });

  it('the password is a single dictionary word with its clue, not a listed word', () => {
    const ws = gen({ language: 'en', size: 8, difficulty: 'hard', seed: 'clue' });
    const entry = DICT.en.find((e) => e.id === ws.password!.entryId)!;
    expect(entry.word).toBe(ws.password!.word);
    expect(ws.password!.clue).toBe(entry.clue);
    expect(ws.words.map((w) => w.norm)).not.toContain(ws.password!.norm);
  });

  it('unsupported or invalid requests fail with a reason and never return a puzzle', () => {
    const o = { language: 'en' as const, size: 8 as const, difficulty: 'easy' as const, seed: 'x' };
    for (const length of [0, 2, 9, 99, 4.5, -3])
      expect(generatePasswordWordSearch(DICT.en, { ...o, length })).toEqual({
        puzzle: null,
        failure: 'length',
      });
    expect(generatePasswordWordSearch(DICT.en, { ...o, theme: 'no-such-theme' })).toEqual({
      puzzle: null,
      failure: 'theme',
    });
    expect(passwordLengths('en', 8, 'easy', 'no-such-theme')).toEqual([]);
    // unsupported combinations from the table
    for (const language of ['ar', 'en'] as const)
      for (const size of WS_SIZES)
        for (const difficulty of WS_DIFFICULTIES)
          if (!passwordSupported(language, size, difficulty, null))
            expect(
              generatePasswordWordSearch(DICT[language], { language, size, difficulty, seed: 'u' }).puzzle,
            ).toBeNull();
    // a dictionary far too small: the bounded search gives up, quickly, without filler
    const tiny = DICT.en.filter((e) => e.category === 'math').slice(0, 6);
    const t = performance.now();
    const r = buildPasswordWordSearch(tiny, { ...o, size: 10, difficulty: 'hard', length: 5 });
    expect(r.puzzle).toBeNull();
    expect(['exhausted', 'length']).toContain(r.failure);
    expect(performance.now() - t).toBeLessThan(3000);
    // no dictionary word of the requested length
    expect(buildPasswordWordSearch(tiny, { ...o, length: 3 }).failure).toBe('length');
  });

  it('generation terminates within a time bound, on the largest supported grids too', () => {
    for (const language of ['ar', 'en'] as const) {
      const size = [...WS_SIZES].reverse().find((s) => passwordSupported(language, s, 'hard', null))!;
      const t = performance.now();
      gen({ language, size, difficulty: 'hard', seed: 'time' });
      expect(performance.now() - t).toBeLessThan(3000);
    }
  });
});

describe('hidden-password word search: Arabic, determinism, reproducibility', () => {
  it('Arabic grid letters and the password are normalized forms; reading order is c ascending (right to left)', () => {
    const ws = gen({ language: 'ar', size: 10, difficulty: 'hard', seed: 'arabic' });
    checkPuzzle(ws);
    for (const row of ws.grid)
      for (const ch of row) {
        expect(ARABIC_LETTERS).toContain(ch);
        expect(normalizeArabic(ch)).toBe(ch);
      }
    expect(ws.password!.norm).toBe(normalizeArabic(ws.password!.word));
    for (const w of ws.words) expect(w.norm).toBe(normalizeArabic(w.word));
    // the password cells are sorted row-major in logical coordinates (c = 0 is the rightmost column on screen)
    const keys = ws.password!.cells.map(([r, c]) => r * 100 + c);
    expect(keys).toEqual([...keys].sort((a, b) => a - b));
  });

  it('is deterministic; different seeds give different puzzles; the seed reproduces the fingerprint', () => {
    const o = { language: 'ar' as const, size: 12 as const, difficulty: 'medium' as const, seed: 'repeat', length: 6 };
    const a = gen(o);
    expect(gen(o)).toEqual(a);
    const others = ['r1', 'r2', 'r3'].map((seed) => gen({ ...o, seed }).fingerprint);
    expect(new Set([a.fingerprint, ...others]).size).toBe(4);
    const v = checkPasswordReproducible(DICT.ar, a);
    expect(v.reproducible).toBe(true);
    expect(isValidPasswordWordSearch(v)).toBe(true);
    expect(isValidPasswordWordSearch(checkPasswordReproducible(DICT.ar, { ...a, fingerprint: '0'.repeat(16) }))).toBe(
      false,
    );
  });
});

describe('hidden-password word search: the verifier rejects tampered puzzles', () => {
  const base = gen({ language: 'en', size: 10, difficulty: 'hard', seed: 'tamper', length: 6 });
  const clone = (): WordSearch => structuredClone(base);
  const passes = (ws: WordSearch) => isValidPasswordWordSearch(verifyPasswordWordSearch(ws));

  it('the untouched puzzle passes', () => expect(passes(clone())).toBe(true));

  it('one grid letter changed', () => {
    for (const [r, c] of [base.password!.cells[0], [base.words[0].r, base.words[0].c] as [number, number]]) {
      const ws = clone();
      ws.grid[r][c] = ws.grid[r][c] === 'Q' ? 'Z' : 'Q';
      expect(passes(ws)).toBe(false);
    }
  });

  it('a word moved', () => {
    const ws = clone();
    const w = ws.words[0];
    w.r = (w.r + 1) % ws.size;
    expect(passes(ws)).toBe(false);
  });

  it('a password cell covered by a word', () => {
    const ws = clone();
    const [r, c] = ws.password!.cells[0];
    ws.words.push({ word: ws.grid[r][c], norm: ws.grid[r][c], entryId: 'x', r, c, dr: 0, dc: 1 });
    expect(passes(ws)).toBe(false);
  });

  it('two password letters swapped (in the grid or in the password)', () => {
    const ws = clone();
    const i = [...ws.password!.norm].findIndex((ch, k, a) => k > 0 && ch !== a[0]);
    expect(i).toBeGreaterThan(0);
    const [[ra, ca], [rb, cb]] = [ws.password!.cells[0], ws.password!.cells[i]];
    [ws.grid[ra][ca], ws.grid[rb][cb]] = [ws.grid[rb][cb], ws.grid[ra][ca]];
    expect(passes(ws)).toBe(false);
    const ws2 = clone();
    const chars = [...ws2.password!.norm];
    [chars[0], chars[i]] = [chars[i], chars[0]];
    ws2.password!.norm = chars.join('');
    expect(passes(ws2)).toBe(false);
  });

  it('a word removed (its cells become uncovered), a direction not allowed, a duplicate word', () => {
    const removed = clone();
    removed.words.pop();
    expect(passes(removed)).toBe(false);
    const easy = clone();
    easy.difficulty = 'easy';
    expect(easy.words.some((w) => w.dr === -1 || w.dc === -1 || (w.dr === 1 && w.dc === 1))).toBe(true);
    expect(passes(easy)).toBe(false);
    const dup = clone();
    dup.words.push({ ...dup.words[0] });
    expect(passes(dup)).toBe(false);
  });
});

describe('classic word search is unchanged', () => {
  it('fixed seeds give the recorded puzzles, without the password fields', () => {
    const cases = [
      ['en', 10, 'easy', 'classic-1', '748153a527ba1a7e'],
      ['ar', 12, 'hard', 'classic-2', 'c6b20ffa71f60b02'],
      ['en', 15, 'medium', 'classic-3', '885c5e5484594cb4'],
      ['ar', 8, 'medium', 'classic-4', 'c37be66b329d7c92'],
    ] as const;
    for (const [language, size, difficulty, seed, fp] of cases) {
      const ws = generateWordSearch(DICT[language], { language, size, difficulty, seed })!;
      expect(ws.fingerprint).toBe(fp);
      expect(ws.generatorVersion).toBe('wordsearch@1.0.0');
      expect('mode' in ws || 'password' in ws || 'requestedLength' in ws).toBe(false);
    }
  });
});
