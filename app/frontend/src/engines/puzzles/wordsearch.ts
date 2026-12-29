// Word Search generator for Arabic (RTL) and English (LTR) — FB-03 (owner feedback, D-62).
//
// Logical coordinates, as for crosswords: row r from the top, column c counted from the START side of the reading
// direction (c = 0 is the rightmost column for Arabic, the leftmost for English). A word runs from its start cell
// (r, c) in steps of (dr, dc); dc = +1 is "forward" (the reading direction) in both languages. The grid data, the
// on-screen grid, the player's selection and the answer key all use these coordinates; only drawing mirrors the
// columns for Arabic.
//
// Grid letters follow the crossword normalization policy (arabic.ts): Arabic diacritics and tatweel are removed and
// alif variants become a bare alif; ء ؤ ئ ة ى stay distinct. The word list always shows the dictionary spelling
// unchanged. Words come from the bundled project-original dictionaries (public/data/dictionaries, licence recorded
// per entry), so no new word source is introduced.
//
// Guarantees, checked by verifyWordSearch on every puzzle before it is returned:
//   - every target word reads exactly its normalized letters at its recorded start and direction;
//   - every target word occurs exactly once in the whole grid (all 8 directions), so its location is unambiguous;
//   - no target word is contained in another target word (forwards or backwards) and none is a palindrome;
//   - every cell holds a letter of the puzzle's alphabet.
import { Rng, fnv1a64 } from '../../core/rng.ts';
import { normalizeArabic, normalizeEnglish, wordCount } from './arabic.ts';
import type { DictEntry, Lang } from './crossword.ts';

export type WsDifficulty = 'easy' | 'medium' | 'hard';
export const WS_DIFFICULTIES: readonly WsDifficulty[] = ['easy', 'medium', 'hard'];
export const WS_SIZES = [8, 10, 12, 15, 20] as const;
export type WsSize = (typeof WS_SIZES)[number];
export const WORDSEARCH_VERSION = 'wordsearch@1.0.0';

/** [dr, dc]: dc = +1 is the reading direction (to the left on an Arabic page). */
export type Dir = readonly [number, number];
const FORWARD: Dir = [0, 1];
const DOWN: Dir = [1, 0];
const DIAG_DOWN: Dir = [1, 1];
const DIAG_UP: Dir = [-1, 1];
const BACKWARD: Dir = [0, -1];
const UP: Dir = [-1, 0];
const DIAG_DOWN_BACK: Dir = [1, -1];
const DIAG_UP_BACK: Dir = [-1, -1];
export const ALL_DIRS: readonly Dir[] = [FORWARD, DOWN, DIAG_DOWN, DIAG_UP, BACKWARD, UP, DIAG_DOWN_BACK, DIAG_UP_BACK];
/** Directions per difficulty: easy reads forwards and downwards only; medium adds the forward diagonals; hard adds
 * every reversed direction. */
export const DIRECTIONS: Record<WsDifficulty, readonly Dir[]> = {
  easy: [FORWARD, DOWN],
  medium: [FORWARD, DOWN, DIAG_DOWN, DIAG_UP],
  hard: ALL_DIRS,
};

/** Levels 1 to 5 where a word search stands beside other puzzles (daily pack, its suggestion): grid size and directions. */
export const WS_LEVEL: Record<1 | 2 | 3 | 4 | 5, readonly [WsSize, WsDifficulty]> = {
  1: [8, 'easy'],
  2: [10, 'easy'],
  3: [12, 'medium'],
  4: [12, 'hard'],
  5: [15, 'hard'],
};

/** Default and maximum word counts per grid size. */
export const WS_WORDS: Record<WsSize, { def: number; max: number }> = {
  8: { def: 6, max: 8 },
  10: { def: 8, max: 12 },
  12: { def: 10, max: 15 },
  15: { def: 12, max: 20 },
  20: { def: 16, max: 30 },
};

const EN_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Filler letters for Arabic: the 28 letters plus ة and ى (hamza forms are left to the words themselves). */
const AR_FILLER = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي' + 'ةى';
const AR_ALPHABET = AR_FILLER + 'ءؤئ';

export interface WsWord {
  /** dictionary spelling, shown in the word list */
  word: string;
  /** grid letters */
  norm: string;
  entryId: string;
  r: number;
  c: number;
  dr: number;
  dc: number;
}

export interface WordSearch {
  id: string;
  /** dictionary version it was made from (D-69); set by the app, not part of the fingerprint */
  dict?: string;
  /** made in the puzzle editor (D-88): the id of the stored puzzle */
  custom?: string;
  kind: 'wordsearch';
  language: Lang;
  size: WsSize;
  difficulty: WsDifficulty;
  theme: string | null;
  /** grid[r][c], logical coordinates, one normalized letter per cell */
  grid: string[][];
  words: WsWord[];
  requestedWords: number;
  seed: string;
  generatorVersion: string;
  fingerprint: string;
  verification: WsVerification;
  /** 'password' for the hidden-password mode (wordsearch-password.ts); absent means a classic puzzle */
  mode?: 'classic' | 'password';
  /** the hidden password of a 'password' puzzle */
  password?: WsPassword;
  /** the `length` option of a 'password' puzzle exactly as requested (null = automatic); absent on classic puzzles */
  requestedLength?: number | null;
}

/** Hidden password of a 'password' puzzle: the cells no listed word covers, read in logical row-major order. */
export interface WsPassword {
  /** dictionary spelling */
  word: string;
  /** grid letters, in reading order */
  norm: string;
  entryId: string;
  /** the dictionary clue of the password word (optional hint) */
  clue: string | null;
  /** logical cells, row-major = reading order */
  cells: [number, number][];
}

export interface WsVerification {
  allPlacedCorrectly: boolean;
  eachWordUnique: boolean;
  noNestedWords: boolean;
  gridComplete: boolean;
}
export const isValidWordSearch = (v: WsVerification) =>
  v.allPlacedCorrectly && v.eachWordUnique && v.noNestedWords && v.gridComplete;

export const letters = (s: string) => [...s];
export const normalizeWord = (word: string, lang: Lang) =>
  lang === 'ar' ? normalizeArabic(word) : normalizeEnglish(word);
const reverse = (s: string) => letters(s).reverse().join('');

export interface WsOptions {
  language: Lang;
  size: WsSize;
  difficulty: WsDifficulty;
  words?: number;
  theme?: string | null;
  seed: string;
}

/** Candidate words for a grid: single dictionary words of 3..size letters, no palindromes, valid alphabet. */
export function candidateWords(entries: DictEntry[], o: Pick<WsOptions, 'language' | 'size' | 'theme'>) {
  const alphabet = o.language === 'ar' ? AR_ALPHABET : EN_ALPHABET;
  const seen = new Set<string>();
  const out: { entry: DictEntry; norm: string }[] = [];
  for (const e of entries) {
    if (e.language !== o.language) continue;
    if (o.theme && e.category !== o.theme) continue;
    if (wordCount(e.word) !== 1) continue;
    const norm = normalizeWord(e.word, o.language);
    const n = letters(norm).length;
    if (n < 3 || n > o.size) continue;
    if (!letters(norm).every((ch) => alphabet.includes(ch))) continue;
    if (norm === reverse(norm) || seen.has(norm)) continue;
    seen.add(norm);
    out.push({ entry: e, norm });
  }
  return out;
}

/** Every occurrence of `norm` in the grid, in all 8 directions (start cell + direction). */
export function occurrences(grid: string[][], norm: string): { r: number; c: number; dr: number; dc: number }[] {
  const L = letters(norm);
  const n = grid.length;
  const found: { r: number; c: number; dr: number; dc: number }[] = [];
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      if (grid[r][c] !== L[0]) continue;
      for (const [dr, dc] of ALL_DIRS) {
        let ok = true;
        for (let k = 1; k < L.length && ok; k++) {
          const rr = r + dr * k;
          const cc = c + dc * k;
          ok = rr >= 0 && rr < n && cc >= 0 && cc < n && grid[rr][cc] === L[k];
        }
        if (ok) found.push({ r, c, dr, dc });
      }
    }
  return found;
}

/** The cells of a word, in reading order of the word. */
export const wordCells = (w: Pick<WsWord, 'r' | 'c' | 'dr' | 'dc' | 'norm'>) =>
  letters(w.norm).map((_, k) => [w.r + w.dr * k, w.c + w.dc * k] as const);

export function verifyWordSearch(ws: Pick<WordSearch, 'grid' | 'words' | 'language'>): WsVerification {
  const alphabet = ws.language === 'ar' ? AR_ALPHABET : EN_ALPHABET;
  const n = ws.grid.length;
  const gridComplete =
    ws.grid.length > 0 &&
    ws.grid.every((row) => row.length === n && row.every((ch) => [...ch].length === 1 && alphabet.includes(ch)));
  const allPlacedCorrectly = ws.words.every((w) =>
    wordCells(w).every(([r, c], k) => ws.grid[r]?.[c] === letters(w.norm)[k]),
  );
  const eachWordUnique = ws.words.every((w) => occurrences(ws.grid, w.norm).length === 1);
  const norms = ws.words.map((w) => w.norm);
  const noNestedWords =
    new Set(norms).size === norms.length &&
    norms.every((a, i) => norms.every((b, j) => i === j || (!b.includes(a) && !b.includes(reverse(a)))));
  return { allPlacedCorrectly, eachWordUnique, noNestedWords, gridComplete };
}

/**
 * Generate one puzzle, reproducibly: the same entries and options always give the same puzzle. Returns null when no
 * valid puzzle with at least min(3, requested) words could be made (e.g. a theme with too few short words).
 */
export function generateWordSearch(entries: DictEntry[], o: WsOptions): WordSearch | null {
  const size = o.size;
  const want = Math.max(1, Math.min(o.words ?? WS_WORDS[size].def, WS_WORDS[size].max));
  const dirs = DIRECTIONS[o.difficulty];
  const filler = o.language === 'ar' ? AR_FILLER : EN_ALPHABET;
  const pool = candidateWords(entries, o);
  for (let attempt = 0; attempt < 12; attempt++) {
    const rng = new Rng(`ws/${o.language}/${size}/${o.difficulty}/${o.theme ?? '*'}/${want}/${o.seed}/${attempt}`);
    const shuffled = rng.shuffle([...pool]);
    // easy puzzles prefer shorter words; long words first makes placement succeed more often
    const chosen: { entry: DictEntry; norm: string }[] = [];
    for (const cand of shuffled) {
      if (chosen.length >= want) break;
      const len = letters(cand.norm).length;
      if (o.difficulty === 'easy' && len > Math.max(6, size - 2)) continue;
      if (chosen.some((x) => x.norm.includes(cand.norm) || cand.norm.includes(x.norm))) continue;
      if (chosen.some((x) => x.norm.includes(reverse(cand.norm)) || reverse(cand.norm).includes(x.norm))) continue;
      chosen.push(cand);
    }
    chosen.sort((a, b) => letters(b.norm).length - letters(a.norm).length);
    const grid: (string | null)[][] = Array.from({ length: size }, () => new Array<string | null>(size).fill(null));
    const placed: WsWord[] = [];
    for (const { entry, norm } of chosen) {
      const L = letters(norm);
      let done = false;
      for (let tries = 0; tries < 300 && !done; tries++) {
        const [dr, dc] = rng.pick(dirs);
        const r = rng.int(0, size - 1);
        const c = rng.int(0, size - 1);
        const er = r + dr * (L.length - 1);
        const ec = c + dc * (L.length - 1);
        if (er < 0 || er >= size || ec < 0 || ec >= size) continue;
        let fits = true;
        for (let k = 0; k < L.length && fits; k++) {
          const cur = grid[r + dr * k][c + dc * k];
          fits = cur === null || cur === L[k];
        }
        if (!fits) continue;
        // a crossing on every letter would hide the word inside another one
        let shared = 0;
        for (let k = 0; k < L.length; k++) if (grid[r + dr * k][c + dc * k] !== null) shared++;
        if (shared === L.length) continue;
        for (let k = 0; k < L.length; k++) grid[r + dr * k][c + dc * k] = L[k];
        placed.push({ word: entry.word, norm, entryId: entry.id, r, c, dr, dc });
        done = true;
      }
    }
    if (placed.length < Math.min(3, want)) continue;
    // fill, then re-roll filler cells that create a second occurrence of a target word
    const fixed = grid.map((row) => row.map((ch) => ch !== null));
    const full = grid.map((row) => row.map((ch) => ch ?? rng.pick(letters(filler))));
    let clean = false;
    for (let pass = 0; pass < 40 && !clean; pass++) {
      clean = true;
      for (const w of placed) {
        const occ = occurrences(full, w.norm);
        if (occ.length <= 1) continue;
        clean = false;
        for (const o2 of occ) {
          if (o2.r === w.r && o2.c === w.c && o2.dr === w.dr && o2.dc === w.dc) continue;
          for (const [rr, cc] of wordCells({ ...o2, norm: w.norm }))
            if (!fixed[rr][cc]) full[rr][cc] = rng.pick(letters(filler));
        }
      }
    }
    const ws = { grid: full, words: placed, language: o.language };
    const verification = verifyWordSearch(ws);
    if (!isValidWordSearch(verification)) continue;
    const fingerprint = fnv1a64(
      `${WORDSEARCH_VERSION}|${o.language}|${full.map((r) => r.join('')).join('/')}|${placed.map((w) => `${w.norm}@${w.r},${w.c},${w.dr},${w.dc}`).join(';')}`,
    );
    return {
      id: `WS-${o.language.toUpperCase()}-${size}-${o.difficulty[0].toUpperCase()}-${fingerprint.slice(0, 8)}`,
      kind: 'wordsearch',
      language: o.language,
      size,
      difficulty: o.difficulty,
      theme: o.theme ?? null,
      grid: full,
      words: placed,
      requestedWords: want,
      seed: o.seed,
      generatorVersion: WORDSEARCH_VERSION,
      fingerprint,
      verification,
    };
  }
  return null;
}

/** The target word a start→end selection spells, if any (either direction of the line counts). */
export function matchSelection(
  ws: Pick<WordSearch, 'words'>,
  a: readonly [number, number],
  b: readonly [number, number],
): WsWord | null {
  const dr = Math.sign(b[0] - a[0]);
  const dc = Math.sign(b[1] - a[1]);
  const len = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) + 1;
  // only straight lines: horizontal, vertical or exactly diagonal
  if (!(a[0] === b[0] || a[1] === b[1] || Math.abs(b[0] - a[0]) === Math.abs(b[1] - a[1]))) return null;
  for (const w of ws.words) {
    const n = letters(w.norm).length;
    if (n !== len) continue;
    const end = [w.r + w.dr * (n - 1), w.c + w.dc * (n - 1)];
    if (w.r === a[0] && w.c === a[1] && w.dr === dr && w.dc === dc) return w;
    if (end[0] === a[0] && end[1] === a[1] && w.dr === -dr && w.dc === -dc) return w;
  }
  return null;
}

/** Cells on the straight line from a to b (empty when a→b is not straight). */
export function lineCells(a: readonly [number, number], b: readonly [number, number]): [number, number][] {
  const dr = Math.sign(b[0] - a[0]);
  const dc = Math.sign(b[1] - a[1]);
  if (!(a[0] === b[0] || a[1] === b[1] || Math.abs(b[0] - a[0]) === Math.abs(b[1] - a[1]))) return [];
  const len = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) + 1;
  return Array.from({ length: len }, (_, k) => [a[0] + dr * k, a[1] + dc * k] as [number, number]);
}
