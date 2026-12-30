// Algevia 4.0 Release Y (F08, D-88): puzzles made in the puzzle editor. checkCustom turns what was entered into a playable
// puzzle, or says why it is not one. It uses the solvers and rule checks of the generated puzzles, so "exactly one
// solution" means the same in both places. What is proved depends on the type (CUSTOM_PROOF):
//   solver  — Sudoku, nonogram, Futoshiki, cryptarithm: every solution is searched for; accepted only with exactly one.
//   reading — cryptogram: letters are given until the word list and the text's own words allow one reading.
//   layout  — crossword: the grid is built and its structure checked (runs, crossings, numbering, one component).
//             Whether a clue fits its word is the author's responsibility; the app cannot check it.
//   placed  — word search: the grid is built, and a search confirms that every word appears exactly once.
//   letters — anagram: every other word of Algevia's list with the same letters is accepted as well.
// The result is a pure function of the input. Custom puzzles stay on this device, are marked as custom and never belong
// to the published or generated puzzles (docs/PUZZLE_POLICY.md).
import { fnv1a64, Rng } from '../core/rng.ts';
import type { Difficulty } from '../core/types.ts';
import { acceptedFor, mixLetters, wordIndex, type AnagramPuzzle, type AnagramWord } from './logic/anagram.ts';
import { identity } from './logic/common.ts';
import { checkCryptarithm, solveCryptarithm, type CryptarithmPuzzle } from './logic/cryptarithm.ts';
import { checkCryptogram, encodeText, wordsOf, type CryptogramPuzzle } from './logic/cryptogram.ts';
import { checkFutoshiki, solveFutoshiki, type FutoshikiPuzzle } from './logic/futoshiki.ts';
import type { Say } from './logic/hints.ts';
import { checkNonogram, clueOf, solveLine, type NonogramPuzzle } from './logic/nonogram.ts';
import { stripDiacritics } from './puzzles/arabic.ts';
import {
  isStructurallyValid,
  layoutCrossword,
  prepareEntries,
  type Crossword,
  type DictEntry,
  type Lang,
} from './puzzles/crossword.ts';
import {
  canonicalSudoku,
  countSolutionsA,
  countSolutionsB,
  geometry,
  grade,
  isValidSolution,
  levelFor,
  type SudokuPuzzle,
  type SudokuSize,
} from './puzzles/sudoku.ts';
import {
  generateWordSearch,
  isValidWordSearch,
  normalizeWord,
  WS_WORDS,
  type WordSearch,
  WS_DIFFICULTIES,
  WS_SIZES,
  type WsDifficulty,
  type WsSize,
} from './puzzles/wordsearch.ts';

export const CUSTOM_VERSION = 'custom@1.0.0';
/** The proof behind an accepted custom puzzle, by type; types that are not listed have no editor. */
export const CUSTOM_PROOF = {
  sudoku: 'solver',
  nonogram: 'solver',
  futoshiki: 'solver',
  cryptarithm: 'solver',
  crossword: 'layout',
  wordsearch: 'placed',
  cryptogram: 'reading',
  anagram: 'letters',
} as const;
export type CustomKind = keyof typeof CUSTOM_PROOF;
export const CUSTOM_KINDS = Object.keys(CUSTOM_PROOF) as CustomKind[];
/** Why the other types have no editor. */
export const NO_EDITOR = {
  kakuro: 'shape',
  cages: 'shape',
  arithcross: 'shape',
  logicgrid: 'shape',
  numberpath: 'search',
  consecutive: 'search',
  chess: 'search',
  mines: 'search',
  magic: 'nothing',
  pattern: 'rule',
  numsearch: 'nothing',
  sliding: 'nothing',
  memory: 'nothing',
  mental: 'nothing',
} as const;

export interface WordClue {
  word: string;
  clue: string;
}
export type CustomInput =
  | { kind: 'sudoku'; size: SudokuSize; givens: number[] }
  | { kind: 'nonogram'; n: number; cells: number[] }
  | { kind: 'futoshiki'; n: number; givens: number[]; rel: [number, number][] }
  | { kind: 'cryptarithm'; op: '+' | '-'; words: string[]; known: string }
  | { kind: 'crossword'; language: Lang; words: WordClue[] }
  | { kind: 'wordsearch'; language: Lang; size: WsSize; difficulty: WsDifficulty; words: string[] }
  | { kind: 'cryptogram'; language: Lang; level: Difficulty; text: string }
  | { kind: 'anagram'; language: Lang; words: WordClue[] };
export type CustomPuzzle =
  | SudokuPuzzle
  | NonogramPuzzle
  | FutoshikiPuzzle
  | CryptarithmPuzzle
  | Crossword
  | WordSearch
  | CryptogramPuzzle
  | AnagramPuzzle;

const LEVELS = [1, 2, 3, 4, 5];
/** An input from outside (an imported file) with the shape the forms and checks expect; null for anything else. Whether it
 *  is a puzzle is decided by checkCustom. */
export function readInput(x: unknown): CustomInput | null {
  const o = x as Record<string, unknown> | null;
  if (!o || typeof o !== 'object') return null;
  const whole = (v: unknown, max: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max;
  const cells = (v: unknown, n: number, max: number): v is number[] =>
    Array.isArray(v) && v.length === n && v.every((k) => whole(k, max));
  const text = (v: unknown): v is string => typeof v === 'string' && v.length <= MAX_TEXT;
  const list = <T>(v: unknown, fits: (k: unknown) => k is T): v is T[] =>
    Array.isArray(v) && v.length <= 2 * MAX_WORDS && v.every(fits);
  const clue = (v: unknown): v is WordClue =>
    !!v && typeof v === 'object' && text((v as WordClue).word) && text((v as WordClue).clue);
  const pairs = (v: unknown): WordClue[] | null =>
    list(v, clue) ? v.map(({ word, clue: c }) => ({ word, clue: c })) : null;
  const { kind, n, size, op, words, level } = o;
  const language = o.language === 'ar' ? 'ar' : 'en';
  switch (kind) {
    case 'sudoku':
      return (size === 4 || size === 6 || size === 9) && cells(o.givens, size * size, size)
        ? { kind, size, givens: o.givens }
        : null;
    case 'nonogram':
      return (NONOGRAM_SIZES as readonly unknown[]).includes(n) && cells(o.cells, (n as number) ** 2, 1)
        ? { kind, n: n as number, cells: o.cells }
        : null;
    case 'futoshiki': {
      if (!(FUTOSHIKI_SIZES as readonly unknown[]).includes(n)) return null;
      const all = (n as number) ** 2;
      const pair = (v: unknown): v is [number, number] => cells(v, 2, all - 1);
      return cells(o.givens, all, n as number) && Array.isArray(o.rel) && o.rel.length <= 2 * all && o.rel.every(pair)
        ? { kind, n: n as number, givens: o.givens, rel: o.rel }
        : null;
    }
    case 'cryptarithm':
      return (op === '+' || op === '-') && list(words, text) && text(o.known)
        ? { kind, op, words, known: o.known }
        : null;
    case 'crossword':
    case 'anagram': {
      const list = pairs(words);
      return list && { kind, language, words: list };
    }
    case 'wordsearch':
      return (WS_SIZES as readonly unknown[]).includes(size) &&
        (WS_DIFFICULTIES as readonly unknown[]).includes(o.difficulty) &&
        list(words, text)
        ? { kind, language, size: size as WsSize, difficulty: o.difficulty as WsDifficulty, words }
        : null;
    case 'cryptogram':
      return LEVELS.includes(level as number) && text(o.text)
        ? { kind, language, level: level as Difficulty, text: o.text }
        : null;
    default:
      return null;
  }
}

/** unique: exactly one solution, proved · checked: accepted by the rule of its type · several, none: solutions found ·
 *  input: something is missing or not allowed */
export type CustomVerdict = 'unique' | 'checked' | 'several' | 'none' | 'input';
export interface CustomCheck {
  verdict: CustomVerdict;
  /** only with unique or checked */
  puzzle: CustomPuzzle | null;
  notes: Say[];
  /** several: a cell (or letter) that can hold two different values */
  cell?: number;
}

export const NONOGRAM_SIZES = [5, 8, 10, 12, 15] as const;
export const FUTOSHIKI_SIZES = [4, 5, 6, 7] as const;
export const MAX_WORDS = 20;
export const MAX_TEXT = 160;
export const MAX_CLUE = 120;

const input = (k: string, v?: Say['v']): CustomCheck => ({ verdict: 'input', puzzle: null, notes: [{ k, v }] });
const no = (verdict: 'several' | 'none', k: string, v?: Say['v'], cell?: number): CustomCheck => ({
  verdict,
  puzzle: null,
  notes: [{ k, v }],
  ...(cell === undefined ? {} : { cell }),
});
const base = { seed: 'custom', generatorVersion: CUSTOM_VERSION };
/** Text copied from a PDF may hold joined or positioned letter forms (ﻻ, ﬁ): the ordinary letters take their place. */
const plain = (s: string) =>
  s.replace(/[\uFB00-\uFB06\uFB50-\uFDFF\uFE70-\uFEFC]/g, (c) => c.normalize('NFKC').replace(/^ /, ''));

/** Another value of a cell that is still possible, found by trying the values the first solution does not use. */
function otherValue(
  start: readonly number[],
  solution: readonly number[],
  max: number,
  solvable: (g: number[]) => boolean,
): { cell: number; a: number; b: number } | null {
  for (let i = 0; i < start.length; i++) {
    if (start[i]) continue;
    for (let d = 1; d <= max; d++) {
      if (d === solution[i]) continue;
      const g = start.slice();
      g[i] = d;
      if (solvable(g)) return { cell: i, a: Math.min(d, solution[i]), b: Math.max(d, solution[i]) };
    }
  }
  return null;
}
const cellName = (i: number, n: number) => `R${Math.floor(i / n) + 1}C${(i % n) + 1}`;

function sudoku(x: Extract<CustomInput, { kind: 'sudoku' }>): CustomCheck {
  const N = x.size;
  if (![4, 6, 9].includes(N) || x.givens.length !== N * N) return input('ed.no.empty');
  if (x.givens.some((v) => !Number.isInteger(v) || v < 0 || v > N)) return input('ed.no.digits', { n: N });
  const clues = x.givens.filter(Boolean).length;
  if (!clues) return input('ed.no.empty');
  if (clues === N * N) return input('ed.no.full');
  const g = geometry(N);
  const clash = x.givens.findIndex((v, i) => v && g.peers[i].some((j) => x.givens[j] === v));
  if (clash >= 0) return no('none', 'ed.no.clash', { d: x.givens[clash], c: cellName(clash, N) }, clash);
  const a = countSolutionsA(x.givens, N, 2);
  if (!a.solution) return no('none', 'ed.no.solution');
  if (a.count > 1) {
    const o = otherValue(x.givens, a.solution, N, (t) => countSolutionsA(t, N, 1).count > 0)!;
    return no('several', 'ed.no.several', { c: cellName(o.cell, N), a: o.a, b: o.b }, o.cell);
  }
  // the same second proof as for a generated puzzle
  const uniqueB = countSolutionsB(x.givens, N, 2) === 1;
  if (!uniqueB || !isValidSolution(a.solution, N)) return no('none', 'ed.no.solution');
  const gr = grade(x.givens, N);
  const level = levelFor(N, gr.hardest, clues, gr.counts);
  return {
    verdict: 'unique',
    notes: [{ k: 'ed.ok.level', v: { n: level } }],
    puzzle: {
      id: `SDK${N}-L${level}-${fnv1a64(x.givens.join('')).slice(0, 8)}`,
      size: N,
      difficulty: level,
      puzzle: x.givens.slice(),
      solution: a.solution,
      clues,
      hardestTechnique: gr.hardest,
      techniqueCounts: gr.counts,
      verification: { uniqueA: true, uniqueB, solutionValid: true, cluesMatchSolution: true },
      ...base,
      fingerprint: fnv1a64(canonicalSudoku(x.givens, N)),
    },
  };
}

/** Up to `limit` pictures with these runs: line logic, then one open cell is tried both ways. `guide` is a picture known
 *  to fit: its values are tried first, so another picture that differs from it in a few cells is found quickly. */
export function solveNonogram(
  rows: readonly number[][],
  cols: readonly number[][],
  limit = 2,
  guide?: readonly number[],
): number[][] {
  const n = rows.length;
  const found: number[][] = [];
  const spread = (g: number[], start: Iterable<number>): number[] | null => {
    const lines = new Set(start);
    for (const u of lines) {
      lines.delete(u);
      const at = (k: number) => (u < n ? u * n + k : k * n + u - n);
      const res = solveLine(
        Array.from({ length: n }, (_, k) => g[at(k)]),
        u < n ? rows[u] : cols[u - n],
      );
      if (!res) return null;
      res.forEach((v, k) => {
        if (v === g[at(k)]) return;
        g[at(k)] = v;
        lines.add(u < n ? n + k : k);
      });
    }
    return g;
  };
  const rec = (g: number[], lines: Iterable<number>) => {
    if (found.length >= limit) return;
    const p = spread(g, lines);
    if (!p) return;
    const open = p.indexOf(-1);
    if (open < 0) {
      found.push(p);
      return;
    }
    const first = guide?.[open] ?? 1;
    for (const v of [first, 1 - first]) {
      const q = p.slice();
      q[open] = v;
      rec(q, [Math.floor(open / n), n + (open % n)]);
    }
  };
  rec(
    new Array<number>(n * n).fill(-1),
    Array.from({ length: 2 * n }, (_, i) => i),
  );
  return found;
}
function nonogram(x: Extract<CustomInput, { kind: 'nonogram' }>): CustomCheck {
  const { n } = x;
  if (!(NONOGRAM_SIZES as readonly number[]).includes(n) || x.cells.length !== n * n) return input('ed.no.empty');
  const pic = x.cells.map((v) => (v ? 1 : 0));
  if (!pic.some(Boolean)) return input('ed.no.empty');
  const rowClues = Array.from({ length: n }, (_, r) => clueOf(pic.slice(r * n, r * n + n)));
  const colClues = Array.from({ length: n }, (_, c) => clueOf(Array.from({ length: n }, (_x, r) => pic[r * n + c])));
  const found = solveNonogram(rowClues, colClues, 2, pic);
  if (found.length > 1) {
    const other = found.find((g) => g.some((v, i) => v !== pic[i]))!;
    const cell = other.findIndex((v, i) => v !== pic[i]);
    return no('several', 'ed.no.picture', { c: cellName(cell, n) }, cell);
  }
  if (!checkNonogram({ n, rowClues, colClues }, pic)) return no('none', 'ed.no.solution');
  const level = (NONOGRAM_SIZES.indexOf(n as 5) + 1) as Difficulty;
  const body = `${n}|${rowClues.map((c) => c.join('.')).join(',')}|${colClues.map((c) => c.join('.')).join(',')}`;
  return {
    verdict: 'unique',
    notes: [],
    puzzle: { kind: 'nonogram', level, ...base, ...identity('NON', level, body), n, rowClues, colClues, solution: pic },
  };
}

function futoshiki(x: Extract<CustomInput, { kind: 'futoshiki' }>): CustomCheck {
  const { n, givens } = x;
  if (!(FUTOSHIKI_SIZES as readonly number[]).includes(n) || givens.length !== n * n) return input('ed.no.empty');
  if (givens.some((v) => !Number.isInteger(v) || v < 0 || v > n)) return input('ed.no.digits', { n });
  const rel = x.rel
    .filter(([a, b]) => Math.abs(a - b) === n || (Math.abs(a - b) === 1 && Math.floor(a / n) === Math.floor(b / n)))
    .sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  if (!rel.length) return input('ed.no.signs');
  if (givens.every(Boolean)) return input('ed.no.full');
  const r = solveFutoshiki(n, givens, rel, 2);
  if (!r.count || !r.solution) return no('none', 'ed.no.solution');
  if (r.count > 1) {
    const o = otherValue(givens, r.solution, n, (t) => solveFutoshiki(n, t, rel, 1).count > 0)!;
    return no('several', 'ed.no.several', { c: cellName(o.cell, n), a: o.a, b: o.b }, o.cell);
  }
  if (!checkFutoshiki({ n, givens, rel }, r.solution)) return no('none', 'ed.no.solution');
  const level = ({ 4: 1, 5: 2, 6: 4, 7: 5 } as const)[n as 4];
  const body = `${n}|${givens.join('')}|${rel.map((p) => p.join('<')).join(',')}`;
  return {
    verdict: 'unique',
    notes: [],
    puzzle: {
      kind: 'futoshiki',
      level,
      ...base,
      ...identity('FUT', level, body),
      n,
      givens: givens.slice(),
      rel,
      solution: r.solution,
    },
  };
}

function cryptarithm(x: Extract<CustomInput, { kind: 'cryptarithm' }>): CustomCheck {
  const words = x.words.map((w) => w.trim().toUpperCase()).filter(Boolean);
  if (words.length < 3 || (x.op === '-' && words.length !== 3)) return input('ed.no.terms');
  if (words.length > 5) return input('ed.no.terms');
  const bad = words.find((w) => !/^[A-Z]{1,8}$/.test(w));
  if (bad) return input('ed.no.latin', { s: bad });
  const letters = [...new Set(words.join(''))];
  if (letters.length > 10) return input('ed.no.letters', { n: letters.length });
  const givens = new Array<number>(letters.length).fill(-1);
  for (const part of x.known
    .toUpperCase()
    .split(/[\s,،;]+/)
    .filter(Boolean)) {
    const m = /^([A-Z])=(\d)$/.exec(part);
    const id = m ? letters.indexOf(m[1]) : -1;
    if (!m || id < 0) return input('ed.no.known', { s: part });
    const d = Number(m[2]);
    if (givens.some((g, i) => (i === id ? g >= 0 && g !== d : g === d))) return input('ed.no.knownTwice', { s: part });
    givens[id] = d;
  }
  const zero = words.find((w) => w.length > 1 && givens[letters.indexOf(w[0])] === 0);
  if (zero) return no('none', 'ed.no.zero', { s: zero[0] });
  if (givens.every((g) => g >= 0)) return input('ed.no.full');
  const p = { op: x.op, terms: words.map((w) => [...w].map((c) => letters.indexOf(c))), givens };
  const r = solveCryptarithm(p, 2);
  if (!r.count) return no('none', 'ed.no.solution');
  if (r.count > 1) {
    const [a, b] = r.solutions;
    const i = a.findIndex((d, k) => d !== b[k]);
    return no('several', 'ed.no.letter', { s: letters[i], a: Math.min(a[i], b[i]), b: Math.max(a[i], b[i]) }, i);
  }
  if (!checkCryptarithm(p, r.solutions[0])) return no('none', 'ed.no.solution');
  const longest = Math.max(...words.map((w) => w.length));
  const level = (words.length > 3 ? 5 : longest <= 2 ? 1 : longest === 3 ? 2 : x.op === '-' ? 4 : 3) as Difficulty;
  const body = `${p.op}|${words.join(',')}|${givens.join(',')}`;
  return {
    verdict: 'unique',
    notes: [],
    puzzle: {
      kind: 'cryptarithm',
      level,
      ...base,
      ...identity('CRY', level, body),
      ...p,
      pool: letters.map((_, i) => i),
      letters,
      solution: r.solutions[0],
    },
  };
}

/** The words as dictionary entries; the ones that cannot be used are named. */
function entriesOf(
  list: readonly WordClue[],
  language: Lang,
): { entries: DictEntry[]; bad: string[]; twice: string[] } {
  const given = list.map((w) => ({ word: plain(w.word).trim(), clue: plain(w.clue).trim() })).filter((w) => w.word);
  const raw = given.map((w, i) => ({ id: `custom-${i + 1}`, ...w, language, category: '', difficulty: 1 }));
  const all = prepareEntries(raw, language).filter((e) => e.length >= 3 && e.length <= 15);
  const seen = new Set<string>();
  const twice: string[] = [];
  const entries = all.filter((e) => {
    if (!seen.has(e.normalized)) return !!seen.add(e.normalized);
    twice.push(e.word);
    return false;
  });
  const usable = new Set(all.map((e) => e.id));
  return { entries, twice, bad: raw.filter((e) => !usable.has(e.id)).map((e) => e.word) };
}
const list = (s: readonly string[]) => s.map((w) => `\u2068${w}\u2069`).join(' · ');

function crossword(x: Extract<CustomInput, { kind: 'crossword' }>): CustomCheck {
  const { entries, bad, twice } = entriesOf(x.words, x.language);
  if (bad.length) return input('ed.no.words', { s: list(bad) });
  if (twice.length) return input('ed.no.twice', { s: list(twice) });
  if (entries.length < 3 || entries.length > MAX_WORDS) return input('ed.no.count', { a: 3, b: MAX_WORDS });
  const bare = entries.filter((e) => !e.clue);
  if (bare.length) return input('ed.no.clue', { s: list(bare.map((e) => e.word)) });
  const level = (entries.length <= 6 ? 1 : entries.length <= 9 ? 2 : entries.length <= 12 ? 3 : 4) as Difficulty;
  const { cw, left } = layoutCrossword(entries, x.language, level);
  if (!cw || left.length) return no('none', 'ed.no.cross', { s: list(left) });
  if (!isStructurallyValid(cw.validation)) return no('none', 'ed.no.solution');
  return { verdict: 'checked', notes: [], puzzle: { ...cw, ...base } };
}

function wordsearch(x: Extract<CustomInput, { kind: 'wordsearch' }>): CustomCheck {
  const { entries, bad, twice } = entriesOf(
    x.words.map((word) => ({ word, clue: '' })),
    x.language,
  );
  if (bad.length) return input('ed.no.words', { s: list(bad) });
  if (twice.length) return input('ed.no.twice', { s: list(twice) });
  const max = WS_WORDS[x.size].max;
  if (entries.length < 3 || entries.length > max) return input('ed.no.count', { a: 3, b: max });
  const long = entries.filter((e) => e.length > (x.difficulty === 'easy' ? Math.max(6, x.size - 2) : x.size));
  if (long.length) return input('ed.no.long', { s: list(long.map((e) => e.word)) });
  // a word that stands in the grid twice could be marked in the wrong place; no size or arrangement helps here
  const back = (e: DictEntry) => [...e.normalized].reverse().join('');
  const mirror = entries.filter((e) => e.normalized === back(e));
  if (mirror.length) return input('ed.no.mirror', { s: list(mirror.map((e) => e.word)) });
  for (const a of entries)
    for (const b of entries)
      if (a !== b && (b.normalized.includes(a.normalized) || b.normalized.includes(back(a))))
        return input('ed.no.nested', { s: list([a.word, b.word]) });
  let best: WordSearch | null = null;
  // the same words in other arrangements, until every one has its place
  for (let k = 0; k < 12 && (!best || best.words.length < entries.length); k++) {
    const w = generateWordSearch(entries, {
      language: x.language,
      size: x.size,
      difficulty: x.difficulty,
      words: entries.length,
      seed: `custom${k}`,
    });
    if (w && (!best || w.words.length > best.words.length)) best = w;
  }
  const placed = new Set(best?.words.map((w) => w.norm));
  const left = entries.filter((e) => !placed.has(normalizeWord(e.word, x.language)));
  if (!best || left.length) return no('none', 'ed.no.place', { s: list((best ? left : entries).map((e) => e.word)) });
  if (!isValidWordSearch(best.verification)) return no('none', 'ed.no.solution');
  return { verdict: 'checked', notes: [], puzzle: { ...best, ...base } };
}

function cryptogram(x: Extract<CustomInput, { kind: 'cryptogram' }>): CustomCheck {
  const text = plain(x.text).trim().replace(/\s+/g, ' ');
  const words = wordsOf(text, x.language);
  const n = words.join('').length;
  if (words.length < 3 || n < 12) return input('ed.no.text', { n: 12 });
  if (text.length > MAX_TEXT) return input('ed.no.longText', { n: MAX_TEXT });
  // a letter of the other alphabet or a digit would stand in the sentence but not in the puzzle
  const strange = [...text.normalize('NFC')].filter(
    (c) => /[\p{L}\p{N}]/u.test(c) && stripDiacritics(c) && !wordsOf(c, x.language).length,
  );
  if (strange.length) return input('ed.no.signsText', { s: list([...new Set(strange)]) });
  const p = encodeText(text, x.language, x.level, `custom|${fnv1a64(text)}`);
  if (!checkCryptogram(p, p.solution)) return no('none', 'ed.no.solution');
  const given = p.givens.filter(Boolean).length;
  if (given === p.givens.length) return no('several', 'ed.no.reading');
  const body = `${x.language}|${p.words.map((w) => w.join('.')).join(' ')}|${p.cipher.join(',')}|${p.givens.join(',')}`;
  return {
    verdict: 'checked',
    notes: [{ k: 'ed.ok.given', v: { n: given, total: p.givens.length } }],
    puzzle: { ...p, level: x.level, ...base, ...identity('CRG', x.level, body) },
  };
}

function anagram(x: Extract<CustomInput, { kind: 'anagram' }>, dictionary: readonly DictEntry[]): CustomCheck {
  const { entries, bad, twice } = entriesOf(x.words, x.language);
  const spaced = entries.filter((e) => /[\s-]/.test(e.word));
  if (bad.length) return input('ed.no.words', { s: list(bad) });
  if (spaced.length) return input('ed.no.single', { s: list(spaced.map((e) => e.word)) });
  if (twice.length) return input('ed.no.twice', { s: list(twice) });
  if (!entries.length || entries.length > 10) return input('ed.no.count', { a: 1, b: 10 });
  const listed = [...entries, ...dictionary.filter((e) => !/[\s-]/.test(e.word.trim()))];
  const index = wordIndex(
    listed.map((e) => e.word),
    x.language,
  );
  const rng = new Rng(`custom-anagram|${x.language}|${entries.map((e) => e.normalized).join(',')}`);
  const words: AnagramWord[] = [];
  const same: string[] = [];
  for (const e of entries) {
    const accepted = acceptedFor(e.word, index, x.language);
    const letters = mixLetters(e.normalized, accepted, x.language, rng);
    if (letters)
      words.push({ letters, answer: e.normalized, word: e.word, clue: e.clue, category: '', theme: '', accepted });
    else same.push(e.word);
  }
  if (same.length) return no('none', 'ed.no.mix', { s: list(same) });
  // with a clue for every word the clues stand there from the start (levels 1 to 3), otherwise they are a hint
  const level: Difficulty = words.every((w) => w.clue) ? 1 : 4;
  const body = `${x.language}|custom|${words.map((w) => `${w.answer}:${w.letters}`).join(',')}`;
  const more = words.filter((w) => w.accepted.length > 1);
  return {
    verdict: 'checked',
    notes: more.length ? [{ k: 'ed.ok.also', v: { s: list(more.flatMap((w) => w.accepted.slice(1))) } }] : [],
    puzzle: {
      kind: 'anagram',
      level,
      ...base,
      ...identity('ANA', level, body),
      language: x.language,
      dictionary: 'custom',
      words,
    },
  };
}

/** `dictionary` (anagram only): the word list whose words are accepted as further answers. */
export function checkCustom(x: CustomInput, dictionary: readonly DictEntry[] = []): CustomCheck {
  switch (x.kind) {
    case 'sudoku':
      return sudoku(x);
    case 'nonogram':
      return nonogram(x);
    case 'futoshiki':
      return futoshiki(x);
    case 'cryptarithm':
      return cryptarithm(x);
    case 'crossword':
      return crossword(x);
    case 'wordsearch':
      return wordsearch(x);
    case 'cryptogram':
      return cryptogram(x);
    case 'anagram':
      return anagram(x, dictionary);
  }
}
