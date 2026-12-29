// Free-form (criss-cross) crossword generator for Arabic (RTL) and English (LTR).
// Logical coordinates: row r from the top; column c counted from the START side of the reading direction
// (c = 0 is the rightmost column for Arabic, leftmost for English). Across answers occupy (r,c),(r,c+1),…;
// down answers read top-to-bottom. Every maximal run of ≥2 letters is a clued answer and all letters connect.
import { Rng, fnv1a64 } from '../../core/rng.ts';
import type { Difficulty } from '../../core/types.ts';
import { isValidArabicAnswer, isValidEnglishAnswer, normalizeArabic, normalizeEnglish, wordCount } from './arabic.ts';

export type Lang = 'ar' | 'en';
export interface DictEntry {
  id: string;
  word: string; // displayed spelling
  normalized: string;
  language: Lang;
  length: number;
  clue: string;
  category: string;
  difficulty: number;
  /** the record of an entry, in the full dictionary files only (the app loads compact copies, D-88) */
  source?: string;
  license?: string;
  verificationStatus?: string;
}
export interface Placed {
  r: number;
  c: number;
  dir: 'A' | 'D';
  norm: string;
  entry: DictEntry;
  number?: number;
}
export interface Crossword {
  id: string;
  /** dictionary version it was made from (D-69); set by the app, not part of the fingerprint */
  dict?: string;
  /** made in the puzzle editor (D-88): the id of the stored puzzle */
  custom?: string;
  language: Lang;
  difficulty: Difficulty;
  rows: number;
  cols: number;
  grid: (string | null)[][]; // solution letters (normalized), null = block
  words: Placed[];
  numbers: (number | null)[][];
  across: { number: number; clue: string; length: number; answer: string; words: number }[];
  down: { number: number; clue: string; length: number; answer: string; words: number }[];
  validation: StructuralValidation;
  theme: string | null;
  seed: string;
  generatorVersion: string;
  fingerprint: string;
}
export interface StructuralValidation {
  allRunsAreWords: boolean;
  intersectionsConsistent: boolean;
  connected: boolean;
  numberingCorrect: boolean;
  noDuplicateAnswers: boolean;
  semanticReview: 'not_performed';
}
// 2.1.0 (D-69): the candidate order no longer depends on the JavaScript engine. 2.0.0 shuffled with a random sort
// comparator, so the number of random draws — and the puzzle — varied with the engine's sort implementation (Node 24
// and Chrome 156 already differ): a stored crossword could fail to rebuild in another browser or after an update.
// 2.0.0 stays available (`legacy`) so crosswords recorded with it rebuild as before in the browser that made them.
export const CROSSWORD_VERSION = 'crossword@2.1.0';
export const CROSSWORD_LEGACY_VERSION = 'crossword@2.0.0';

const STEP = { A: [0, 1], D: [1, 0] } as const;

class Grid {
  n: number;
  cells: (string | null)[][];
  used = new Set<string>(); // "r,c,dir"
  words: Placed[] = [];
  constructor(n: number) {
    this.n = n;
    this.cells = Array.from({ length: n }, () => new Array<string | null>(n).fill(null));
  }
  at(r: number, c: number) {
    return r >= 0 && c >= 0 && r < this.n && c < this.n ? this.cells[r][c] : null;
  }
  canPlace(w: string, r: number, c: number, d: 'A' | 'D'): number | null {
    const [dr, dc] = STEP[d];
    const L = w.length;
    const er = r + dr * (L - 1);
    const ec = c + dc * (L - 1);
    if (r < 0 || c < 0 || er >= this.n || ec >= this.n) return null;
    if (this.at(r - dr, c - dc) !== null || this.at(er + dr, ec + dc) !== null) return null;
    let cross = 0;
    for (let i = 0; i < L; i++) {
      const rr = r + dr * i;
      const cc = c + dc * i;
      const cur = this.cells[rr][cc];
      if (cur !== null) {
        if (cur !== w[i] || this.used.has(`${rr},${cc},${d}`)) return null;
        cross++;
      } else if (d === 'A') {
        if (this.at(rr - 1, cc) !== null || this.at(rr + 1, cc) !== null) return null;
      } else if (this.at(rr, cc - 1) !== null || this.at(rr, cc + 1) !== null) return null;
    }
    return cross;
  }
  place(w: string, r: number, c: number, d: 'A' | 'D', entry: DictEntry) {
    const [dr, dc] = STEP[d];
    for (let i = 0; i < w.length; i++) {
      this.cells[r + dr * i][c + dc * i] = w[i];
      this.used.add(`${r + dr * i},${c + dc * i},${d}`);
    }
    this.words.push({ r, c, dir: d, norm: w, entry });
  }
}

export function prepareEntries(raw: Omit<DictEntry, 'normalized' | 'length'>[], lang: Lang): DictEntry[] {
  const out: DictEntry[] = [];
  for (const e of raw) {
    const norm = lang === 'ar' ? normalizeArabic(e.word) : normalizeEnglish(e.word);
    if (!(lang === 'ar' ? isValidArabicAnswer(norm) : isValidEnglishAnswer(norm))) continue;
    out.push({ ...e, normalized: norm, length: [...norm].length, language: lang });
  }
  return out;
}

const LEVEL_CFG: Record<Difficulty, { size: number; words: [number, number]; maxLen: number }> = {
  1: { size: 9, words: [6, 8], maxLen: 7 },
  2: { size: 11, words: [8, 11], maxLen: 8 },
  3: { size: 13, words: [10, 14], maxLen: 9 },
  4: { size: 15, words: [13, 17], maxLen: 10 },
  5: { size: 15, words: [16, 22], maxLen: 12 },
};

export function generateCrossword(
  entries: DictEntry[],
  lang: Lang,
  level: Difficulty,
  seed: string,
  theme: string | null = null,
  tries = 40,
  legacy = false,
): Crossword | null {
  const rng = new Rng(`cw|${lang}|${level}|${theme}|${seed}`);
  const cfg = LEVEL_CFG[level];
  let pool = entries.filter(
    (e) => e.language === lang && e.length <= cfg.maxLen && e.length >= 3 && (!theme || e.category === theme),
  );
  // simpler levels prefer the easier half of the vocabulary
  if (level <= 2) {
    const easy = pool.filter((e) => e.difficulty <= 2);
    if (easy.length >= 30) pool = easy;
  }
  if (pool.length < cfg.words[0]) return null;
  let best: Grid | null = null;
  for (let t = 0; t < tries; t++) {
    const g = new Grid(cfg.size + 6);
    const shuffled = rng.shuffle(pool.slice()).slice(0, 160);
    // longer words first, with a random jitter of up to ±1.5 letters; one draw per word, then a total order
    const cands = legacy
      ? shuffled.sort((a, b) => b.length - a.length + (rng.next() - 0.5) * 3)
      : shuffled
          .map((e, i) => ({ e, i, k: e.length + (rng.next() - 0.5) * 3 }))
          .sort((a, b) => b.k - a.k || a.i - b.i)
          .map((x) => x.e);
    const usedNorm = new Set<string>();
    const first = cands[0];
    const w0 = [...first.normalized];
    g.place(w0.join(''), Math.floor(g.n / 2), Math.floor((g.n - w0.length) / 2), 'A', first);
    usedNorm.add(first.normalized);
    for (const e of cands.slice(1)) {
      if (g.words.length >= cfg.words[1]) break;
      if (usedNorm.has(e.normalized)) continue;
      const w = [...e.normalized];
      let opts: { r: number; c: number; d: 'A' | 'D'; score: number }[] = [];
      for (let r = 0; r < g.n; r++)
        for (let c = 0; c < g.n; c++) {
          const ch = g.cells[r][c];
          if (ch === null) continue;
          for (let i = 0; i < w.length; i++) {
            if (w[i] !== ch) continue;
            for (const d of ['A', 'D'] as const) {
              const r0 = d === 'D' ? r - i : r;
              const c0 = d === 'A' ? c - i : c;
              const cross = g.canPlace(w.join(''), r0, c0, d);
              if (cross && cross > 0) opts.push({ r: r0, c: c0, d, score: cross * 10 + rng.next() });
            }
          }
        }
      // keep within the target bounding box
      opts = opts.filter((o) => fitsBox(g, o, w.length, cfg.size));
      if (!opts.length) continue;
      opts.sort((a, b) => b.score - a.score);
      const o = opts[0];
      g.place(w.join(''), o.r, o.c, o.d, e);
      usedNorm.add(e.normalized);
    }
    if (!best || g.words.length > best.words.length) best = g;
    if (best.words.length >= cfg.words[1]) break;
  }
  if (!best || best.words.length < cfg.words[0]) return null;
  return finish(best, lang, level, seed, theme, legacy);
}

/** Release Y (D-88), puzzle editor: a crossword of exactly these words, or as many as cross. Every word is tried at every
 *  crossing; of `tries` arrangements the one with the most words, then the smallest one, is kept. */
export function layoutCrossword(
  entries: readonly DictEntry[],
  lang: Lang,
  level: Difficulty,
  tries = 3000,
): { cw: Crossword | null; left: string[] } {
  const rng = new Rng(`cw-custom|${lang}|${entries.map((e) => e.normalized).join(',')}`);
  const size = 15;
  let best: Grid | null = null;
  let area = 0;
  const extent = (g: Grid) => {
    const r = g.words.flatMap((w) => [w.r, w.dir === 'D' ? w.r + w.norm.length - 1 : w.r]);
    const c = g.words.flatMap((w) => [w.c, w.dir === 'A' ? w.c + w.norm.length - 1 : w.c]);
    return (Math.max(...r) - Math.min(...r) + 1) * (Math.max(...c) - Math.min(...c) + 1);
  };
  for (let t = 0; t < tries; t++) {
    const g = new Grid(2 * size);
    const queue = rng.shuffle([...entries]).sort((a, b) => b.length - a.length);
    // every arrangement starts with another word
    queue.unshift(...queue.splice(t % queue.length, 1));
    const first = queue.shift()!;
    g.place(first.normalized, size, Math.floor((2 * size - first.length) / 2), 'A', first);
    for (let placed = true; placed && queue.length;) {
      placed = false;
      for (let q = 0; q < queue.length; q++) {
        const e = queue[q];
        let opts: { r: number; c: number; d: 'A' | 'D'; score: number }[] = [];
        for (const w of g.words)
          for (let j = 0; j < w.norm.length; j++)
            for (let i = 0; i < e.length; i++) {
              if (w.norm[j] !== e.normalized[i]) continue;
              const d = w.dir === 'A' ? ('D' as const) : ('A' as const);
              const r = d === 'D' ? w.r - i : w.r + j;
              const c = d === 'D' ? w.c + j : w.c - i;
              const cross = g.canPlace(e.normalized, r, c, d);
              if (cross) opts.push({ r, c, d, score: cross * 10 + rng.next() });
            }
        opts = opts.filter((o) => fitsBox(g, o, e.length, size));
        if (!opts.length) continue;
        const o = opts.reduce((a, b) => (b.score > a.score ? b : a));
        g.place(e.normalized, o.r, o.c, o.d, e);
        queue.splice(q--, 1);
        placed = true;
      }
    }
    const a = extent(g);
    if (!best || g.words.length > best.words.length || (g.words.length === best.words.length && a < area)) {
      best = g;
      area = a;
    }
    // once every word has its place, a few more arrangements are looked at for a smaller grid
    if (best.words.length === entries.length && t >= 79) break;
  }
  if (!best || best.words.length < 2) return { cw: null, left: entries.map((e) => e.word) };
  const placed = new Set(best.words.map((w) => w.norm));
  return {
    cw: finish(best, lang, level, 'custom', null, false),
    left: entries.filter((e) => !placed.has(e.normalized)).map((e) => e.word),
  };
}

function fitsBox(g: Grid, o: { r: number; c: number; d: 'A' | 'D' }, len: number, size: number): boolean {
  let minR = o.r,
    maxR = o.d === 'D' ? o.r + len - 1 : o.r,
    minC = o.c,
    maxC = o.d === 'A' ? o.c + len - 1 : o.c;
  for (const w of g.words) {
    minR = Math.min(minR, w.r);
    minC = Math.min(minC, w.c);
    maxR = Math.max(maxR, w.dir === 'D' ? w.r + w.norm.length - 1 : w.r);
    maxC = Math.max(maxC, w.dir === 'A' ? w.c + [...w.norm].length - 1 : w.c);
  }
  return maxR - minR < size && maxC - minC < size;
}

function finish(
  g: Grid,
  lang: Lang,
  level: Difficulty,
  seed: string,
  theme: string | null,
  legacy: boolean,
): Crossword {
  const rs = g.words.flatMap((w) => [w.r, w.dir === 'D' ? w.r + [...w.norm].length - 1 : w.r]);
  const cs = g.words.flatMap((w) => [w.c, w.dir === 'A' ? w.c + [...w.norm].length - 1 : w.c]);
  const r0 = Math.min(...rs),
    c0 = Math.min(...cs);
  const rows = Math.max(...rs) - r0 + 1,
    cols = Math.max(...cs) - c0 + 1;
  const grid: (string | null)[][] = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => g.cells[r + r0][c + c0]),
  );
  const words = g.words.map((w) => ({ ...w, r: w.r - r0, c: w.c - c0 }));
  // numbering: scan rows top→bottom, columns from the start side (logical c = 0 first)
  const numbers: (number | null)[][] = Array.from({ length: rows }, () => new Array<number | null>(cols).fill(null));
  let n = 0;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const starts = words.filter((w) => w.r === r && w.c === c);
      if (starts.length) {
        n++;
        numbers[r][c] = n;
        starts.forEach((w) => (w.number = n));
      }
    }
  const clue = (w: Placed) => ({
    number: w.number!,
    clue: w.entry.clue,
    length: [...w.norm].length,
    answer: w.entry.word,
    words: wordCount(w.entry.word),
  });
  const across = words
    .filter((w) => w.dir === 'A')
    .sort((a, b) => a.number! - b.number!)
    .map(clue);
  const down = words
    .filter((w) => w.dir === 'D')
    .sort((a, b) => a.number! - b.number!)
    .map(clue);
  const cw: Crossword = {
    id: '',
    language: lang,
    difficulty: level,
    rows,
    cols,
    grid,
    words,
    numbers,
    across,
    down,
    validation: validateCrossword({ grid, words, numbers, rows, cols }),
    theme,
    seed,
    generatorVersion: legacy ? CROSSWORD_LEGACY_VERSION : CROSSWORD_VERSION,
    fingerprint: '',
  };
  cw.fingerprint = fnv1a64(grid.map((r) => r.map((x) => x ?? '#').join('')).join('/'));
  cw.id = `CW-${lang.toUpperCase()}-L${level}-${cw.fingerprint.slice(0, 8)}`;
  return cw;
}

/** Independent structural validation (does not trust the generator's bookkeeping). */
export function validateCrossword(
  cw: Pick<Crossword, 'grid' | 'words' | 'numbers' | 'rows' | 'cols'>,
): StructuralValidation {
  const { grid, words, numbers, rows, cols } = cw;
  const at = (r: number, c: number) => (r >= 0 && c >= 0 && r < rows && c < cols ? grid[r][c] : null);
  // 1. every maximal run of ≥2 letters is exactly one placed word
  const runs: string[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (at(r, c) === null) continue;
      if (at(r, c - 1) === null && at(r, c + 1) !== null) {
        let k = c;
        let s = '';
        while (at(r, k) !== null) s += at(r, k++);
        runs.push(`A${r},${c}:${s}`);
      }
      if (at(r - 1, c) === null && at(r + 1, c) !== null) {
        let k = r;
        let s = '';
        while (at(k, c) !== null) s += at(k++, c);
        runs.push(`D${r},${c}:${s}`);
      }
    }
  const placed = words.map((w) => `${w.dir}${w.r},${w.c}:${w.norm}`);
  const allRunsAreWords = runs.length === placed.length && runs.every((x) => placed.includes(x));
  // 2. intersections: grid letters equal each word's letters
  const intersectionsConsistent = words.every((w) =>
    [...w.norm].every((ch, i) => at(w.r + (w.dir === 'D' ? i : 0), w.c + (w.dir === 'A' ? i : 0)) === ch),
  );
  // 3. connectivity
  const cells: [number, number][] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (grid[r][c] !== null) cells.push([r, c]);
  const seen = new Set<string>();
  const stack = cells.length ? [cells[0]] : [];
  while (stack.length) {
    const [r, c] = stack.pop()!;
    const k = `${r},${c}`;
    if (seen.has(k) || at(r, c) === null) continue;
    seen.add(k);
    stack.push([r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]);
  }
  const connected = seen.size === cells.length;
  // 4. numbering: recompute independently
  let n = 0;
  let numberingCorrect = true;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const startsA = at(r, c) !== null && at(r, c - 1) === null && at(r, c + 1) !== null;
      const startsD = at(r, c) !== null && at(r - 1, c) === null && at(r + 1, c) !== null;
      if (startsA || startsD) {
        n++;
        if (numbers[r][c] !== n) numberingCorrect = false;
      } else if (numbers[r][c] !== null) numberingCorrect = false;
    }
  const noDuplicateAnswers = new Set(words.map((w) => w.norm)).size === words.length;
  return {
    allRunsAreWords,
    intersectionsConsistent,
    connected,
    numberingCorrect,
    noDuplicateAnswers,
    semanticReview: 'not_performed',
  };
}

export const isStructurallyValid = (v: StructuralValidation) =>
  v.allRunsAreWords && v.intersectionsConsistent && v.connected && v.numberingCorrect && v.noDuplicateAnswers;
