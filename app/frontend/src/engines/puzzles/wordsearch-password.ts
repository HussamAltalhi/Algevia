// Hidden-password word search ("newspaper style"): crossing out every listed word leaves exactly the letters of a
// secret dictionary word, read in reading order.
//
// Coordinates are the classic word search's logical ones (wordsearch.ts): row r from the top, column c counted from
// the START side of the reading direction, so the uncovered cells read row by row with c ascending are left→right in
// English and right→left in Arabic. Grid letters are the normalized forms (normalizeWord).
//
// Guarantees, checked independently by verifyPasswordWordSearch on every puzzle before it is returned:
//   - every listed word reads its letters at its recorded start and direction, in a direction of the difficulty;
//   - the password cells are covered by no listed word, every other cell by at least one (no filler letters at all);
//   - the uncovered cells read row-major spell exactly the normalized password;
//   - every listed word occurs exactly once in the grid (8 directions), none contains another (forwards or
//     backwards), none is a palindrome and none is the password, so crossing out is unambiguous.
//
// Algorithm: the password (a single dictionary word of the requested length, from the theme when possible) is drawn
// from the seed; its L cells are reserved one per row on L distinct rows, row-major order giving the letter order, and
// a reservation is rejected when some free cell has no straight free run of ≥ 3 cells in an allowed direction. The free
// cells are then covered by a bounded depth-first search: it always covers the free cell with the fewest candidate
// placements (word bitsets indexed by length, position and letter), prefers placements that overlap letters already in
// the grid, and rejects any placement that creates a second occurrence of a listed word. Every search has a node and work budget
// and the generator a fixed number of attempts; it returns a failure reason instead of ever inserting filler.
import { Rng, fnv1a64 } from '../../core/rng.ts';
import type { DictEntry, Lang } from './crossword.ts';
import {
  ALL_DIRS,
  DIRECTIONS,
  WS_SIZES,
  candidateWords,
  letters,
  occurrences,
  verifyWordSearch,
  wordCells,
  type WordSearch,
  type WsDifficulty,
  type WsPassword,
  type WsSize,
  type WsWord,
} from './wordsearch.ts';

export type { WsPassword } from './wordsearch.ts';

export const WS_PASSWORD_VERSION = 'wordsearch-password@1.0.0';

export interface WsPasswordOptions {
  language: Lang;
  size: WsSize;
  difficulty: WsDifficulty;
  theme?: string | null;
  seed: string;
  /** exact password length in letters; null/undefined = automatic (one of the supported lengths) */
  length?: number | null;
}

export type WsPasswordFailure =
  /** no dictionary word of that length, or the combination is not supported */
  | 'length'
  /** the theme is too small for this combination */
  | 'theme'
  /** the bounded search found nothing */
  | 'exhausted';

export type WsPasswordResult = { puzzle: WordSearch; failure: null } | { puzzle: null; failure: WsPasswordFailure };

export interface WsPasswordVerification {
  /** the grid is n×n with one letter per cell and every listed word reads its letters at its location */
  wordsAtLocations: boolean;
  /** every listed word runs in a direction allowed by the difficulty */
  directionsValid: boolean;
  /** words that share a cell require the same letter there */
  overlapsConsistent: boolean;
  /** no listed word covers a password cell */
  passwordCellsUncovered: boolean;
  /** every non-password cell is covered by at least one listed word */
  allOtherCellsCovered: boolean;
  /** the uncovered cells, row-major, are exactly the password cells and spell password.norm */
  remainingEqualsPassword: boolean;
  /** each listed word occurs once, no duplicates, nesting or palindromes, and the password is not a listed word */
  unambiguous: boolean;
  /** filled only by checkPasswordReproducible: the seed regenerates the same fingerprint */
  reproducible?: boolean;
}

export const isValidPasswordWordSearch = (v: WsPasswordVerification): boolean =>
  v.wordsAtLocations &&
  v.directionsValid &&
  v.overlapsConsistent &&
  v.passwordCellsUncovered &&
  v.allOtherCellsCovered &&
  v.remainingEqualsPassword &&
  v.unambiguous &&
  v.reproducible !== false;

const reverse = (s: string) => letters(s).reverse().join('');

// ---------------------------------------------------------------------------------------------------------------------
// Supported combinations (measured)
//
// Measured with dictionary version 3.0 (public/data/dictionaries/{ar,en}-3.json) by
// `node scripts/sweep-wordsearch-password.ts` (from app/frontend): every language × size × difficulty × theme-or-any ×
// exact length was generated with 100 seeds (no theme) or 50 seeds (each theme). Without a theme a length is listed
// when ≥ 99% of its 100 seeds produced a verified puzzle (measured: all of them, every size and difficulty). With a
// theme a (size, difficulty) row is listed only as a whole, when every length of the row succeeded on all 50 seeds
// (300–450 seeds, no failure); rows where any length failed are left out. Everything else is unsupported, and
// generatePasswordWordSearch refuses it. Sweep of 2026-12-20 (3,765 combinations, 95,750 generations): the listed
// combinations generated 72,400 of 72,400 (mean 33 ms, worst 485 ms with 8 parallel worker threads), 0 verifier
// failures, 0 duplicate fingerprints, 9,631 of 9,631 reproducibility checks. Ranges of supported lengths are
// contiguous; the longest length is limited by the dictionary (ar ≤ 10, en ≤ 11 letters) and by one password cell per
// row (≤ size).
// ---------------------------------------------------------------------------------------------------------------------
/** [shortest, longest] supported length per `${size}${difficulty[0]}`; every length in between is supported. */
type SupportRow = Partial<Record<string, readonly [number, number]>>;
export const WS_PASSWORD_SUPPORT: Record<Lang, Record<string, SupportRow>> = {
  ar: {
    '*': {
      '8e': [3, 8],
      '8m': [3, 8],
      '8h': [3, 8],
      '10e': [3, 10],
      '10m': [3, 10],
      '10h': [3, 10],
      '12e': [3, 10],
      '12m': [3, 10],
      '12h': [3, 10],
      '15e': [3, 10],
      '15m': [3, 10],
      '15h': [3, 10],
      '20e': [3, 10],
      '20m': [3, 10],
      '20h': [3, 10],
    },
    animals: {
      '8e': [3, 8],
      '8m': [3, 8],
      '8h': [3, 8],
      '10e': [3, 10],
      '10m': [3, 10],
      '10h': [3, 10],
      '12e': [3, 10],
      '12m': [3, 10],
      '12h': [3, 10],
      '15e': [3, 10],
    },
    capitals: {
      '8m': [3, 8],
      '8h': [3, 8],
      '10e': [3, 10],
      '10m': [3, 10],
      '10h': [3, 10],
      '12e': [3, 10],
      '12m': [3, 10],
      '12h': [3, 10],
      '15e': [3, 10],
      '15m': [3, 10],
      '15h': [3, 10],
    },
    computing: { '8e': [3, 8], '8m': [3, 8], '8h': [3, 8], '10e': [3, 10] },
    countries: { '8h': [3, 8], '10e': [3, 10], '10h': [3, 10], '12e': [3, 10], '15e': [3, 10] },
    education: { '8h': [3, 8] },
    general: {
      '8e': [3, 8],
      '8m': [3, 8],
      '8h': [3, 8],
      '10e': [3, 10],
      '10m': [3, 10],
      '10h': [3, 10],
      '12e': [3, 10],
      '12m': [3, 10],
      '12h': [3, 10],
      '15e': [3, 10],
    },
    geography: {
      '8e': [3, 8],
      '8m': [3, 8],
      '8h': [3, 8],
      '10e': [3, 10],
      '10m': [3, 10],
      '10h': [3, 10],
      '12e': [3, 10],
      '12m': [3, 10],
      '12h': [3, 10],
    },
    language: {
      '8e': [3, 8],
      '8m': [3, 8],
      '8h': [3, 8],
      '10e': [3, 10],
      '10m': [3, 10],
      '10h': [3, 10],
      '12e': [3, 10],
      '12m': [3, 10],
      '12h': [3, 10],
      '15e': [3, 10],
    },
    literature: { '8e': [3, 8], '8m': [3, 8], '8h': [3, 8], '10e': [3, 10] },
    math: {
      '8e': [3, 8],
      '8m': [3, 8],
      '8h': [3, 8],
      '10e': [3, 10],
      '10m': [3, 10],
      '10h': [3, 10],
      '12e': [3, 10],
      '12m': [3, 10],
      '12h': [3, 10],
      '15e': [3, 10],
      '15m': [3, 10],
      '15h': [3, 10],
    },
    nature: { '8m': [3, 8], '8h': [3, 8] },
    plants: {
      '8e': [3, 8],
      '8m': [3, 8],
      '8h': [3, 8],
      '10e': [3, 10],
      '10m': [3, 10],
      '10h': [3, 10],
      '12e': [3, 10],
      '12m': [3, 10],
      '12h': [3, 10],
    },
    professions: { '8m': [3, 8], '8h': [3, 8], '10m': [3, 10], '10h': [3, 10] },
    saudi: { '8e': [3, 8], '8m': [3, 8], '8h': [3, 8], '10h': [3, 10], '12e': [3, 10] },
    science: {
      '8e': [3, 8],
      '8m': [3, 8],
      '8h': [3, 8],
      '10e': [3, 10],
      '10m': [3, 10],
      '10h': [3, 10],
      '12e': [3, 10],
      '12m': [3, 10],
      '12h': [3, 10],
      '15e': [3, 10],
      '15m': [3, 10],
      '15h': [3, 10],
    },
    technology: {
      '8e': [3, 8],
      '8m': [3, 8],
      '8h': [3, 8],
      '10e': [3, 10],
      '10m': [3, 10],
      '10h': [3, 10],
      '12e': [3, 10],
    },
    vocabulary: { '8e': [3, 8], '8m': [3, 8], '8h': [3, 8] },
  },
  en: {
    '*': {
      '8e': [3, 8],
      '8m': [3, 8],
      '8h': [3, 8],
      '10e': [3, 10],
      '10m': [3, 10],
      '10h': [3, 10],
      '12e': [3, 11],
      '12m': [3, 11],
      '12h': [3, 11],
      '15e': [3, 11],
      '15m': [3, 11],
      '15h': [3, 11],
      '20e': [3, 11],
      '20m': [3, 11],
      '20h': [3, 11],
    },
    animals: { '8e': [3, 8], '8h': [3, 8], '10e': [3, 10] },
    math: {
      '8e': [3, 8],
      '8h': [3, 8],
      '10e': [3, 10],
      '10m': [3, 10],
      '10h': [3, 10],
      '12e': [3, 11],
      '12h': [3, 11],
      '15e': [3, 11],
    },
    nature: { '8h': [3, 8], '10e': [3, 10] },
    science: { '8m': [3, 8], '8h': [3, 8], '12e': [3, 11] },
  },
};

/** Automatic length: chosen among the supported lengths of at least this many letters (all of them when none is). */
const AUTO_MIN = 5;

/** Supported exact password lengths for a combination ([] = combination unsupported). */
export function passwordLengths(
  language: Lang,
  size: WsSize,
  difficulty: WsDifficulty,
  theme: string | null,
): number[] {
  const range = WS_PASSWORD_SUPPORT[language]?.[theme ?? '*']?.[`${size}${difficulty[0]}`];
  return range ? Array.from({ length: range[1] - range[0] + 1 }, (_, i) => range[0] + i) : [];
}

export const passwordSupported = (
  language: Lang,
  size: WsSize,
  difficulty: WsDifficulty,
  theme: string | null,
): boolean => passwordLengths(language, size, difficulty, theme).length > 0;

// ---------------------------------------------------------------------------------------------------------------------
// Word index: bitsets of the pool's words by length, position and letter; nesting conflicts
// ---------------------------------------------------------------------------------------------------------------------
interface PoolWord {
  entry: DictEntry;
  norm: string;
  chars: string[];
  len: number;
  /** index among the words of the same length (bit position) */
  local: number;
}
interface LenIndex {
  ids: number[];
  blocks: number;
  /** pos[k].get(letter) = bitset of the words with that letter at position k */
  pos: Map<string, Uint32Array>[];
}
interface WordIndex {
  words: PoolWord[];
  byLen: Map<number, LenIndex>;
  /** ids of the words that contain, or are contained in, this word (forwards or backwards) */
  conflicts: number[][];
}

const indexCache = new WeakMap<DictEntry[], Map<string, WordIndex>>();

function wordIndex(entries: DictEntry[], language: Lang, size: WsSize, theme: string | null): WordIndex {
  let perEntries = indexCache.get(entries);
  if (!perEntries) indexCache.set(entries, (perEntries = new Map()));
  const key = `${language}/${size}/${theme ?? '*'}`;
  const hit = perEntries.get(key);
  if (hit) return hit;
  const words: PoolWord[] = [];
  const byLen = new Map<number, LenIndex>();
  for (const { entry, norm } of candidateWords(entries, { language, size, theme })) {
    const chars = letters(norm);
    let li = byLen.get(chars.length);
    if (!li) byLen.set(chars.length, (li = { ids: [], blocks: 0, pos: chars.map(() => new Map()) }));
    words.push({ entry, norm, chars, len: chars.length, local: li.ids.length });
    li.ids.push(words.length - 1);
  }
  for (const li of byLen.values()) {
    li.blocks = Math.ceil(li.ids.length / 32);
    for (const id of li.ids) {
      const w = words[id];
      w.chars.forEach((ch, k) => {
        let bits = li.pos[k].get(ch);
        if (!bits) li.pos[k].set(ch, (bits = new Uint32Array(li.blocks)));
        bits[w.local >>> 5] |= 1 << (w.local & 31);
      });
    }
  }
  const conflicts: number[][] = words.map(() => []);
  for (let i = 0; i < words.length; i++)
    for (let j = i + 1; j < words.length; j++) {
      const [a, b] = words[i].len <= words[j].len ? [words[i].norm, words[j].norm] : [words[j].norm, words[i].norm];
      if (b.includes(a) || b.includes(reverse(a))) {
        conflicts[i].push(j);
        conflicts[j].push(i);
      }
    }
  const index = { words, byLen, conflicts };
  perEntries.set(key, index);
  return index;
}

const popcount = (x: number) => {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
};

// ---------------------------------------------------------------------------------------------------------------------
// The covering search
// ---------------------------------------------------------------------------------------------------------------------
/** Search limits. A successful search needs about one node per listed word and, measured on the 20×20 hard grids,
 * at most ~0.5 M slot evaluations; failures are cut off by:
 *   - nodes per attempt: max(NODE_MIN, cells);
 *   - slot evaluations per attempt (WORK_ATTEMPT) and per puzzle over all attempts (WORK_TOTAL), which bounds the
 *     time of a call independently of the grid size;
 *   - candidates tried per node (BRANCH) and attempts per puzzle (ATTEMPTS).
 * MRV_CAP: above this many candidates a cell is simply "open" for the fewest-candidates choice. */
const NODE_MIN = 400;
const WORK_ATTEMPT = 1_500_000;
const WORK_TOTAL = 4_000_000;
const BRANCH = 6;
const ATTEMPTS = 6;
const MRV_CAP = 64;

interface Placement {
  id: number;
  start: number;
  dir: number;
}

class Cover {
  readonly n: number;
  readonly dirs: readonly (readonly [number, number])[];
  readonly idx: WordIndex;
  readonly rng: Rng;
  readonly grid: (string | null)[];
  readonly cover: Int16Array;
  readonly pwd: Uint8Array;
  /** blocked[id] > 0: used, or conflicting with a used word (or the password) */
  readonly blocked: Int16Array;
  readonly avail = new Map<number, Uint32Array>();
  readonly scratch = new Map<number, Uint32Array>();
  // slots: straight runs of free cells (start, direction, length) with a word length present
  readonly slotStart: number[] = [];
  readonly slotDir: number[] = [];
  readonly slotLen: number[] = [];
  readonly through: number[][];
  readonly placed: Placement[] = [];
  readonly budget: number;
  readonly workLimit: number;
  nodes = 0;
  /** slot evaluations so far (the search's unit of work) */
  work = 0;

  constructor(
    n: number,
    dirs: readonly (readonly [number, number])[],
    idx: WordIndex,
    rng: Rng,
    pwdCells: number[],
    workLimit: number,
  ) {
    this.workLimit = workLimit;
    this.n = n;
    this.dirs = dirs;
    this.idx = idx;
    this.rng = rng;
    this.grid = new Array<string | null>(n * n).fill(null);
    this.cover = new Int16Array(n * n);
    this.pwd = new Uint8Array(n * n);
    this.budget = Math.max(NODE_MIN, n * n);
    for (const p of pwdCells) this.pwd[p] = 1;
    this.blocked = new Int16Array(idx.words.length);
    for (const [len, li] of idx.byLen) {
      const bits = new Uint32Array(li.blocks);
      for (let k = 0; k < li.ids.length; k++) bits[k >>> 5] |= 1 << (k & 31);
      this.avail.set(len, bits);
      this.scratch.set(len, new Uint32Array(li.blocks));
    }
    this.through = Array.from({ length: n * n }, () => []);
    const lens = [...idx.byLen.keys()].sort((a, b) => a - b);
    for (let start = 0; start < n * n; start++) {
      if (this.pwd[start]) continue;
      const r0 = Math.floor(start / n);
      const c0 = start % n;
      dirs.forEach(([dr, dc], d) => {
        // the longest free run from this start in this direction
        let run = 0;
        for (let r = r0, c = c0; r >= 0 && r < n && c >= 0 && c < n && !this.pwd[r * n + c]; r += dr, c += dc) run++;
        for (const len of lens) {
          if (len > run) break;
          const s = this.slotStart.length;
          this.slotStart.push(start);
          this.slotDir.push(d);
          this.slotLen.push(len);
          for (let k = 0; k < len; k++) this.through[(r0 + dr * k) * n + (c0 + dc * k)].push(s);
        }
      });
    }
  }

  cell(s: number, k: number) {
    const [dr, dc] = this.dirs[this.slotDir[s]];
    return this.slotStart[s] + (dr * this.n + dc) * k;
  }

  /** Fills scratch[len] with the available words that fit slot s; returns their number. */
  fit(s: number): number {
    this.work++;
    const len = this.slotLen[s];
    const li = this.idx.byLen.get(len)!;
    const out = this.scratch.get(len)!;
    out.set(this.avail.get(len)!);
    for (let k = 0; k < len; k++) {
      const ch = this.grid[this.cell(s, k)];
      if (ch === null) continue;
      const bits = li.pos[k].get(ch);
      if (!bits) return 0;
      for (let b = 0; b < li.blocks; b++) out[b] &= bits[b];
    }
    let count = 0;
    for (let b = 0; b < li.blocks; b++) if (out[b]) count += popcount(out[b]);
    return count;
  }

  block(id: number, delta: 1 | -1) {
    const was = this.blocked[id];
    this.blocked[id] += delta;
    const w = this.idx.words[id];
    const bits = this.avail.get(w.len)!;
    if (was === 0 && delta === 1) bits[w.local >>> 5] &= ~(1 << (w.local & 31));
    if (was === 1 && delta === -1) bits[w.local >>> 5] |= 1 << (w.local & 31);
  }

  /** Does the fully lettered line of `chars` starting at `start` in direction (dr, dc) match? */
  readsAt(chars: string[], r: number, c: number, dr: number, dc: number): boolean {
    const n = this.n;
    for (let k = 0; k < chars.length; k++) {
      const rr = r + dr * k;
      const cc = c + dc * k;
      if (rr < 0 || rr >= n || cc < 0 || cc >= n || this.grid[rr * n + cc] !== chars[k]) return false;
    }
    return true;
  }

  /** A listed word reads somewhere other than at its own placement, through cell p (or anywhere when p < 0). */
  secondOccurrence(pl: Placement, p: number): boolean {
    const n = this.n;
    const w = this.idx.words[pl.id];
    const [odr, odc] = this.dirs[pl.dir];
    const own = (r: number, c: number, dr: number, dc: number) => r * n + c === pl.start && dr === odr && dc === odc;
    if (p < 0) {
      let found = 0;
      for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++) {
          if (this.grid[r * n + c] !== w.chars[0]) continue;
          for (const [dr, dc] of ALL_DIRS)
            if (this.readsAt(w.chars, r, c, dr, dc) && (!own(r, c, dr, dc) || ++found > 1)) return true;
        }
      return false;
    }
    const pr = Math.floor(p / n);
    const pc = p % n;
    const ch = this.grid[p];
    for (let k = 0; k < w.len; k++) {
      if (w.chars[k] !== ch) continue;
      for (const [dr, dc] of ALL_DIRS) {
        const r = pr - dr * k;
        const c = pc - dc * k;
        if (this.readsAt(w.chars, r, c, dr, dc) && !own(r, c, dr, dc)) return true;
      }
    }
    return false;
  }

  /** Places word id in slot s; returns the newly lettered cells, or null (and no change) when it would create a
   * second occurrence of a listed word. */
  place(id: number, s: number): number[] | null {
    const w = this.idx.words[id];
    const fresh: number[] = [];
    for (let k = 0; k < w.len; k++) {
      const p = this.cell(s, k);
      if (this.grid[p] === null) {
        this.grid[p] = w.chars[k];
        fresh.push(p);
      }
    }
    const pl: Placement = { id, start: this.slotStart[s], dir: this.slotDir[s] };
    let clash = this.secondOccurrence(pl, -1);
    for (let i = 0; i < this.placed.length && !clash; i++)
      for (const p of fresh) if ((clash = this.secondOccurrence(this.placed[i], p))) break;
    if (clash) {
      for (const p of fresh) this.grid[p] = null;
      return null;
    }
    for (let k = 0; k < w.len; k++) this.cover[this.cell(s, k)]++;
    this.block(id, 1);
    for (const j of this.idx.conflicts[id]) this.block(j, 1);
    this.placed.push(pl);
    return fresh;
  }

  unplace(id: number, s: number, fresh: number[]) {
    for (const p of fresh) this.grid[p] = null;
    for (let k = 0; k < this.slotLen[s]; k++) this.cover[this.cell(s, k)]--;
    this.block(id, -1);
    for (const j of this.idx.conflicts[id]) this.block(j, -1);
    this.placed.pop();
  }

  /** Depth-first covering: true when every free cell is covered. Bounded by the node budget. */
  search(): boolean {
    if (++this.nodes > this.budget || this.work > this.workLimit) return false;
    const n2 = this.n * this.n;
    // the uncovered cell with the fewest candidate placements; counts are only compared below MRV_CAP (a cell with
    // that many is open enough), so open cells cost little and the first open cell is the fallback
    let best = -1;
    let bestCount = MRV_CAP;
    for (let p = 0; p < n2 && bestCount > 1; p++) {
      if (this.pwd[p] || this.cover[p]) continue;
      if (best < 0) best = p;
      let count = 0;
      for (const s of this.through[p]) {
        count += this.fit(s);
        if (count >= bestCount) break;
      }
      if (count === 0) return false;
      if (count < bestCount) {
        best = p;
        bestCount = count;
      }
    }
    if (best < 0) return true;
    const cands: { id: number; s: number; score: number }[] = [];
    for (const s of this.through[best]) {
      if (this.fit(s) === 0) continue;
      const len = this.slotLen[s];
      const li = this.idx.byLen.get(len)!;
      const bits = this.scratch.get(len)!;
      let overlap = 0;
      for (let k = 0; k < len; k++) if (this.grid[this.cell(s, k)] !== null) overlap++;
      for (let b = 0; b < li.blocks; b++)
        for (let x = bits[b]; x; x &= x - 1) {
          const local = b * 32 + (31 - Math.clz32(x & -x));
          cands.push({ id: li.ids[local], s, score: overlap * 2 + len + this.rng.next() * 3 });
        }
    }
    cands.sort((a, b) => b.score - a.score);
    let tried = 0;
    for (const { id, s } of cands) {
      if (tried >= BRANCH || this.nodes > this.budget || this.work > this.workLimit) break;
      const fresh = this.place(id, s);
      if (!fresh) continue;
      tried++;
      if (this.search()) return true;
      this.unplace(id, s, fresh);
    }
    return false;
  }
}

/** Reserves `len` password cells, one per row on `len` distinct rows; null when some free cell has no straight free
 * run of ≥ 3 cells in an allowed direction. */
function reserve(n: number, len: number, dirs: readonly (readonly [number, number])[], rng: Rng): number[] | null {
  const rows = rng
    .shuffle(Array.from({ length: n }, (_, r) => r))
    .slice(0, len)
    .sort((a, b) => a - b);
  const cells = rows.map((r) => r * n + rng.int(0, n - 1));
  const pwd = new Set(cells);
  const free = (r: number, c: number) => r >= 0 && r < n && c >= 0 && c < n && !pwd.has(r * n + c);
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      if (!free(r, c)) continue;
      const ok = dirs.some(([dr, dc]) => {
        let run = 1;
        for (let k = 1; free(r + dr * k, c + dc * k); k++) run++;
        for (let k = 1; free(r - dr * k, c - dc * k); k++) run++;
        return run >= 3;
      });
      if (!ok) return null;
    }
  return cells;
}

/** Password candidates of exactly `len` letters: single dictionary words, theme first. */
function passwordPool(entries: DictEntry[], language: Lang, size: WsSize, theme: string | null, len: number) {
  const pick = (t: string | null) =>
    candidateWords(entries, { language, size, theme: t }).filter((x) => letters(x.norm).length === len);
  const themed = theme ? pick(theme) : [];
  return themed.length > 0 ? themed : pick(null);
}

/**
 * The search itself, without the support table: used by generatePasswordWordSearch and by the sweep that measures the
 * table. Same entries and options (with an exact length) → same puzzle.
 */
export function buildPasswordWordSearch(
  entries: DictEntry[],
  o: WsPasswordOptions & { length: number },
  stats?: { attempts: number; nodes: number; work: number },
): WsPasswordResult {
  const { language, size, difficulty, seed, length } = o;
  const theme = o.theme ?? null;
  if (!Number.isInteger(length) || length < 3 || length > size) return { puzzle: null, failure: 'length' };
  const dirs = DIRECTIONS[difficulty];
  const key = `wsp/${language}/${size}/${difficulty}/${theme ?? '*'}/${length}/${seed}`;
  const candidates = passwordPool(entries, language, size, theme, length);
  if (candidates.length === 0) return { puzzle: null, failure: 'length' };
  const pw = new Rng(`${key}/password`).pick(candidates);
  const idx = wordIndex(entries, language, size, theme);
  if (idx.words.length === 0) return { puzzle: null, failure: 'theme' };
  let spent = 0;
  for (let attempt = 0; attempt < ATTEMPTS && spent < WORK_TOTAL; attempt++) {
    const rng = new Rng(`${key}/${attempt}`);
    if (stats) stats.attempts = attempt + 1;
    let cells: number[] | null = null;
    for (let t = 0; t < 20 && !cells; t++) cells = reserve(size, length, dirs, rng);
    if (!cells) continue;
    const search = new Cover(size, dirs, idx, rng, cells, Math.min(WORK_ATTEMPT, WORK_TOTAL - spent));
    // the password never appears in the list
    const pwId = idx.words.findIndex((w) => w.norm === pw.norm);
    if (pwId >= 0) search.block(pwId, 1);
    letters(pw.norm).forEach((ch, k) => (search.grid[cells[k]] = ch));
    const found = search.search();
    spent += search.work;
    if (stats) {
      stats.nodes += search.nodes;
      stats.work += search.work;
    }
    if (!found) continue;
    const grid = Array.from({ length: size }, (_, r) => search.grid.slice(r * size, (r + 1) * size) as string[]);
    const words: WsWord[] = search.placed.map(({ id, start, dir }) => {
      const w = idx.words[id];
      const [dr, dc] = dirs[dir];
      return {
        word: w.entry.word,
        norm: w.norm,
        entryId: w.entry.id,
        r: Math.floor(start / size),
        c: start % size,
        dr,
        dc,
      };
    });
    const password: WsPassword = {
      word: pw.entry.word,
      norm: pw.norm,
      entryId: pw.entry.id,
      clue: pw.entry.clue || null,
      cells: cells.map((p) => [Math.floor(p / size), p % size]),
    };
    const fingerprint = fnv1a64(
      `${WS_PASSWORD_VERSION}|${language}|${grid.map((r) => r.join('')).join('/')}|${words.map((w) => `${w.norm}@${w.r},${w.c},${w.dr},${w.dc}`).join(';')}|${password.norm}@${password.cells.map(([r, c]) => `${r},${c}`).join(';')}`,
    );
    const puzzle: WordSearch = {
      id: `WSP-${language.toUpperCase()}-${size}-${difficulty[0].toUpperCase()}-${fingerprint.slice(0, 8)}`,
      kind: 'wordsearch',
      mode: 'password',
      language,
      size,
      difficulty,
      theme,
      grid,
      words,
      requestedWords: words.length,
      seed,
      generatorVersion: WS_PASSWORD_VERSION,
      fingerprint,
      verification: verifyWordSearch({ grid, words, language }),
      password,
      requestedLength: length,
    };
    if (!isValidPasswordWordSearch(verifyPasswordWordSearch(puzzle))) continue;
    return { puzzle, failure: null };
  }
  return { puzzle: null, failure: 'exhausted' };
}

/**
 * Generate one hidden-password puzzle, reproducibly. Only combinations of the measured support table are generated;
 * anything else returns a failure (never a puzzle with filler letters).
 */
export function generatePasswordWordSearch(entries: DictEntry[], o: WsPasswordOptions): WsPasswordResult {
  const theme = o.theme ?? null;
  const lengths = passwordLengths(o.language, o.size, o.difficulty, theme);
  const unthemed = passwordLengths(o.language, o.size, o.difficulty, null);
  const unsupported = (len: number | null): WsPasswordResult => ({
    puzzle: null,
    failure: theme && (len === null ? unthemed.length > 0 : unthemed.includes(len)) ? 'theme' : 'length',
  });
  let length: number;
  if (o.length === null || o.length === undefined) {
    if (lengths.length === 0) return unsupported(null);
    // a password of at least AUTO_MIN letters when the combination supports one
    const preferred = lengths.filter((l) => l >= AUTO_MIN);
    length = new Rng(`wsp-length/${o.language}/${o.size}/${o.difficulty}/${theme ?? '*'}/${o.seed}`).pick(
      preferred.length > 0 ? preferred : lengths,
    );
  } else {
    if (!lengths.includes(o.length)) return unsupported(o.length);
    length = o.length;
  }
  const result = buildPasswordWordSearch(entries, { ...o, theme, length });
  // the length option exactly as requested, so History regenerates with the same options (automatic stays null)
  if (result.puzzle) result.puzzle.requestedLength = o.length ?? null;
  return result;
}

// ---------------------------------------------------------------------------------------------------------------------
// Independent verification
// ---------------------------------------------------------------------------------------------------------------------
/** Cells covered by no listed word, row-major (= reading order). */
export function remainingCells(ws: Pick<WordSearch, 'grid' | 'words'>): [number, number][] {
  const n = ws.grid.length;
  const covered = new Set<string>();
  for (const w of ws.words) for (const [r, c] of wordCells(w)) covered.add(`${r},${c}`);
  const out: [number, number][] = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!covered.has(`${r},${c}`)) out.push([r, c]);
  return out;
}

export function verifyPasswordWordSearch(ws: WordSearch): WsPasswordVerification {
  const n = ws.grid.length;
  const classic = verifyWordSearch(ws);
  const inGrid = (r: number, c: number) => r >= 0 && r < n && c >= 0 && c < n;
  const wordsAtLocations =
    (WS_SIZES as readonly number[]).includes(n) &&
    classic.gridComplete &&
    classic.allPlacedCorrectly &&
    ws.words.every((w) => wordCells(w).every(([r, c]) => inGrid(r, c)));
  const allowed = new Set(DIRECTIONS[ws.difficulty].map(([dr, dc]) => `${dr},${dc}`));
  const directionsValid = ws.words.every((w) => allowed.has(`${w.dr},${w.dc}`));
  const required = new Map<string, string>();
  let overlapsConsistent = true;
  for (const w of ws.words)
    wordCells(w).forEach(([r, c], k) => {
      const ch = letters(w.norm)[k];
      const prev = required.get(`${r},${c}`);
      if (prev !== undefined && prev !== ch) overlapsConsistent = false;
      required.set(`${r},${c}`, ch);
    });
  const pw = ws.password;
  const pwCells = pw?.cells ?? [];
  const passwordCellsUncovered = !!pw && pwCells.every(([r, c]) => inGrid(r, c) && !required.has(`${r},${c}`));
  const pwSet = new Set(pwCells.map(([r, c]) => `${r},${c}`));
  let allOtherCellsCovered = !!pw;
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) if (!pwSet.has(`${r},${c}`) && !required.has(`${r},${c}`)) allOtherCellsCovered = false;
  const rest = remainingCells(ws);
  const remainingEqualsPassword =
    !!pw &&
    pw.norm.length > 0 &&
    rest.length === pwCells.length &&
    rest.every(([r, c], i) => pwCells[i][0] === r && pwCells[i][1] === c) &&
    rest.map(([r, c]) => ws.grid[r]?.[c] ?? '').join('') === pw.norm;
  const norms = ws.words.map((w) => w.norm);
  const unambiguous =
    !!pw &&
    ws.words.length > 0 &&
    classic.noNestedWords &&
    ws.words.every((w) => w.norm !== reverse(w.norm) && occurrences(ws.grid, w.norm).length === 1) &&
    !norms.includes(pw.norm);
  return {
    wordsAtLocations,
    directionsValid,
    overlapsConsistent,
    passwordCellsUncovered,
    allOtherCellsCovered,
    remainingEqualsPassword,
    unambiguous,
  };
}

/** The full verification plus reproducibility: the puzzle's seed and options regenerate the same fingerprint. */
export function checkPasswordReproducible(entries: DictEntry[], ws: WordSearch): WsPasswordVerification {
  const v = verifyPasswordWordSearch(ws);
  const again = ws.password
    ? buildPasswordWordSearch(entries, {
        language: ws.language,
        size: ws.size,
        difficulty: ws.difficulty,
        theme: ws.theme,
        seed: ws.seed,
        length: letters(ws.password.norm).length,
      })
    : null;
  return { ...v, reproducible: !!again?.puzzle && again.puzzle.fingerprint === ws.fingerprint };
}
