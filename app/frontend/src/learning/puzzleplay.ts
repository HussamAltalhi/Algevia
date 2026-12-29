// Algevia 3.5.1 (D-80, FB-11–FB-17): the detailed play state of an unfinished puzzle, for resuming it exactly.
//
// Model (docs/ASSESSMENT.md §22):
//  - The LearningSession stays the identity of a play: its id, the puzzle reference (id, fingerprint, generator
//    version, seed, parameters), hints, reveal, progress and active time. When finished it synchronises like every
//    result (only under the owner's "Learning results" choice).
//  - A PlayRecord (store "play" of algevia-results, keyed by the session id) adds what the session does not hold: the
//    generated puzzle itself (so a resumed puzzle never depends on regenerating it with a newer dictionary or
//    generator) and the puzzle-specific state below (pencil marks, found words, tile arrangement, …). It is removed when
//    the session is completed, ended or discarded, and leaves this device only together with its session, under the
//    owner's separate choice "Unfinished puzzles" (Release Z, D-89, src/cloud/puzzles.ts).
//  - Eleven puzzles use it: Sudoku, crosswords, word search, number search, sliding tiles and memory pairs, and since
//    Release Y chess, cryptograms, anagrams, arithmetic crosswords and mental arithmetic. The eleven other logic boards
//    keep resuming from the session's `progress` (Release N), unchanged.
//  - Every record is checked before it is resumed (checkPlay): a record that does not match its session, its puzzle or
//    the rules of the puzzle (a changed given digit, an impossible tile arrangement, …) is never "repaired" — the page
//    explains it and offers to discard it; the data stays until the owner discards it.
import { normalizeArabic, normalizeEnglish } from '../engines/puzzles/arabic.ts';
import type { SudokuPuzzle } from '../engines/puzzles/sudoku.ts';
import type { Crossword } from '../engines/puzzles/crossword.ts';
import type { WordSearch } from '../engines/puzzles/wordsearch.ts';
import type { NumberSearchPuzzle } from '../engines/logic/numsearch.ts';
import type { SlidingPuzzle } from '../engines/logic/sliding.ts';
import type { MemoryPuzzle } from '../engines/logic/memory.ts';
import type { ChessPuzzle } from '../engines/logic/chess.ts';
import type { CryptogramPuzzle } from '../engines/logic/cryptogram.ts';
import type { AnagramPuzzle } from '../engines/logic/anagram.ts';
import type { ArithCrossPuzzle } from '../engines/logic/arithcross.ts';
import type { MentalPuzzle } from '../engines/logic/mental.ts';
import type { PlayRecord } from './store.ts';
import type { LearningSession, PuzzleItem } from './types.ts';

/** Version of the play-state format; a record with another version is reported as unsupported, never guessed at. */
export const PLAY_SCHEMA = 1;
/** The puzzles resumed from a play record. */
export const PLAY_KINDS = [
  'sudoku',
  'crossword',
  'wordsearch',
  'numsearch',
  'sliding',
  'memory',
  // Algevia 4.0 Release Y (D-88); the shapes of the kinds above are unchanged
  'chess',
  'cryptogram',
  'anagram',
  'arithcross',
  'mental',
] as const;
export type PlayKind = (typeof PLAY_KINDS)[number];
export const isPlayKind = (k: string): k is PlayKind => (PLAY_KINDS as readonly string[]).includes(k);

export interface SudokuState {
  /** the digits on the board, row-major (givens included, 0 = empty) */
  vals: number[];
  /** pencil marks: bit d set = candidate d, per cell */
  notes: number[];
  checks: number;
  /** wrong digits were being shown when the puzzle was left */
  checked: boolean;
  /** the selected cell (-1 = none) */
  sel: number;
}
export interface CrosswordState {
  /** letters per cell ('' = empty, null = block), as on the board */
  vals: (string | null)[][];
  checks: number;
  checked: boolean;
  /** the selected cell, -1 = none (row-major index) */
  sel: number;
}
export interface PasswordAttempt {
  at: number;
  /** the normalized letters entered */
  answer: string;
  correct: boolean;
}
export interface WordSearchState {
  /** found words (normalized spelling) */
  found: string[];
  /** words whose first letter a hint ringed */
  hinted: string[];
  hints: number;
  /** Hidden Password mode: every password entered, in order */
  attempts?: PasswordAttempt[];
  /** Hidden Password mode: the password letters were shown by "reveal password" (assisted) */
  passwordShown?: boolean;
}
export interface NumSearchState {
  /** indices of the found targets, in the order found */
  found: number[];
  hints: number;
}
export interface SlidingState {
  board: number[];
  moves: number;
  hints: number;
}
export interface MemoryState {
  /** matched cards (both of each pair) */
  matched: number[];
  /** turns taken (a turn = two cards turned over) */
  moves: number;
  hints: number;
}
export interface ChessState {
  /** the moves of both sides so far, as "e2e4" */
  moves: string[];
  /** wrong tries */
  tries: number;
  /** own moves (0, 1, …) found only after a wrong try or after the hint that names the move */
  missed: number[];
  hints: number;
}
export interface CryptogramState {
  /** the letter entered for each letter id: index into the alphabet + 1, 0 = open */
  vals: number[];
  hints: number;
}
export interface AnagramState {
  /** the accepted answers as typed, '' = open */
  answers: string[];
  /** hint stages used per word */
  help: number[];
  hints: number;
}
export interface ArithCrossState {
  /** the numbers on the board, row-major (0 = empty or no number cell) */
  vals: number[];
  hints: number;
}
export interface MentalState {
  /** the answers given so far, in order */
  answers: number[];
}
export type PlayState =
  | SudokuState
  | CrosswordState
  | WordSearchState
  | NumSearchState
  | SlidingState
  | MemoryState
  | ChessState
  | CryptogramState
  | AnagramState
  | ArithCrossState
  | MentalState;
export type PlayPuzzle =
  | SudokuPuzzle
  | Crossword
  | WordSearch
  | NumberSearchPuzzle
  | SlidingPuzzle
  | MemoryPuzzle
  | ChessPuzzle
  | CryptogramPuzzle
  | AnagramPuzzle
  | ArithCrossPuzzle
  | MentalPuzzle;

export type PlayProblem = 'schema' | 'mismatch' | 'puzzle' | 'state';
export type PlayCheck = { ok: true } | { ok: false; problem: PlayProblem };

const isInt = (v: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): v is number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const intArray = (v: unknown, len: number, min: number, max: number): v is number[] =>
  Array.isArray(v) && v.length === len && v.every((x) => isInt(x, min, max));
const distinctInts = (v: unknown, below: number): v is number[] =>
  Array.isArray(v) && v.every((x) => isInt(x, 0, below - 1)) && new Set(v).size === v.length;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Parity of a permutation of 0..n-1 (0 even, 1 odd). */
function parity(p: readonly number[]): number {
  const seen = new Array<boolean>(p.length).fill(false);
  let swaps = 0;
  for (let i = 0; i < p.length; i++) {
    if (seen[i]) continue;
    let len = 0;
    for (let j = i; !seen[j]; j = p[j]) {
      seen[j] = true;
      len++;
    }
    swaps += len - 1;
  }
  return swaps % 2;
}
/** A sliding-tile arrangement can be reached from `start` by legal moves exactly when it is a permutation of the same
 *  tiles and the permutation parity equals the parity of the distance the space travelled (each move is one
 *  transposition and moves the space by one cell). */
export function reachable(start: readonly number[], board: readonly number[], n: number): boolean {
  if (board.length !== n * n || start.length !== n * n) return false;
  if (!distinctInts(board, n * n)) return false;
  const pos = new Map(board.map((v, i) => [v, i]));
  const perm = start.map((v) => pos.get(v)!);
  const zs = start.indexOf(0);
  const zb = board.indexOf(0);
  const dist = Math.abs(Math.floor(zs / n) - Math.floor(zb / n)) + Math.abs((zs % n) - (zb % n));
  return parity(perm) === dist % 2;
}

/** The letters of each alphabet (engines/logic/cryptogram.ts, ALPHABET). */
export const CRYPTOGRAM_LETTERS = { ar: 33, en: 26 } as const;
/** An answer counts as found only when it is one of the accepted words (engines/logic/anagram.ts, checkAnagram). */
function found(w: AnagramPuzzle['words'][number], answer: string, language: 'ar' | 'en'): boolean {
  const same = language === 'ar' ? normalizeArabic : normalizeEnglish;
  return Array.isArray(w.accepted) && w.accepted.some((x) => same(x) === same(answer));
}

function checkState(kind: PlayKind, puzzle: unknown, state: unknown): boolean {
  if (!isObj(puzzle) || !isObj(state)) return false;
  switch (kind) {
    case 'sudoku': {
      const p = puzzle as unknown as SudokuPuzzle;
      const s = state as unknown as SudokuState;
      const N = p.size;
      if (![4, 6, 9].includes(N)) return false;
      if (!intArray(p.puzzle, N * N, 0, N) || !intArray(p.solution, N * N, 1, N)) return false;
      if (!intArray(s.vals, N * N, 0, N) || !intArray(s.notes, N * N, 0, (1 << (N + 1)) - 1)) return false;
      // given cells keep their digit (given-cell integrity)
      if (!p.puzzle.every((g, i) => g === 0 || s.vals[i] === g)) return false;
      return isInt(s.checks) && typeof s.checked === 'boolean' && isInt(s.sel, -1, N * N - 1);
    }
    case 'crossword': {
      const p = puzzle as unknown as Crossword;
      const s = state as unknown as CrosswordState;
      if (!Array.isArray(p.grid) || !Array.isArray(s.vals) || s.vals.length !== p.grid.length) return false;
      const shape = p.grid.every(
        (row, r) =>
          Array.isArray(row) &&
          Array.isArray(s.vals[r]) &&
          s.vals[r].length === row.length &&
          row.every((ch, c) => {
            const v = s.vals[r][c];
            return ch === null ? v === null : typeof v === 'string' && [...v].length <= 1;
          }),
      );
      return shape && isInt(s.checks) && typeof s.checked === 'boolean' && isInt(s.sel, -1, p.rows * p.cols - 1);
    }
    case 'wordsearch': {
      const p = puzzle as unknown as WordSearch;
      const s = state as unknown as WordSearchState;
      if (!Array.isArray(p.words) || !Array.isArray(p.grid)) return false;
      const words = new Set(p.words.map((w) => w.norm));
      const sub = (v: unknown) =>
        Array.isArray(v) && v.every((x) => typeof x === 'string' && words.has(x)) && new Set(v).size === v.length;
      if (!sub(s.found) || !sub(s.hinted) || !isInt(s.hints)) return false;
      if (s.attempts !== undefined) {
        if (!p.password || !Array.isArray(s.attempts)) return false;
        if (!s.attempts.every((a) => isObj(a) && typeof a.answer === 'string' && typeof a.correct === 'boolean'))
          return false;
      }
      return s.passwordShown === undefined || typeof s.passwordShown === 'boolean';
    }
    case 'numsearch': {
      const p = puzzle as unknown as NumberSearchPuzzle;
      const s = state as unknown as NumSearchState;
      return Array.isArray(p.targets) && distinctInts(s.found, p.targets.length) && isInt(s.hints);
    }
    case 'sliding': {
      const p = puzzle as unknown as SlidingPuzzle;
      const s = state as unknown as SlidingState;
      return (
        isInt(p.n, 2, 8) &&
        Array.isArray(p.start) &&
        reachable(p.start, s.board, p.n) &&
        isInt(s.moves) &&
        isInt(s.hints)
      );
    }
    case 'memory': {
      const p = puzzle as unknown as MemoryPuzzle;
      const s = state as unknown as MemoryState;
      if (!Array.isArray(p.cards) || !Array.isArray(p.partner) || p.partner.length !== p.cards.length) return false;
      if (!distinctInts(s.matched, p.cards.length)) return false;
      const m = new Set(s.matched);
      // matched cards come in whole pairs, and each pair took at least one turn
      return s.matched.every((i) => m.has(p.partner[i])) && isInt(s.moves, s.matched.length / 2) && isInt(s.hints);
    }
    case 'chess': {
      const p = puzzle as unknown as ChessPuzzle;
      const s = state as unknown as ChessState;
      if (typeof p.fen !== 'string' || !Array.isArray(p.line) || !Array.isArray(s.moves)) return false;
      const own = p.goal === 'mate' ? p.moves : 1;
      // the opponent answers at once, so a paused game has an even number of moves; whether they are legal needs the
      // rules of chess, which are loaded only for that (ui/resume.tsx)
      return (
        s.moves.length % 2 === 0 &&
        s.moves.length < 2 * own &&
        s.moves.every((m) => typeof m === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m)) &&
        distinctInts(s.missed, own) &&
        isInt(s.tries) &&
        isInt(s.hints)
      );
    }
    case 'cryptogram': {
      const p = puzzle as unknown as CryptogramPuzzle;
      const s = state as unknown as CryptogramState;
      return (
        Array.isArray(p.givens) &&
        Array.isArray(p.words) &&
        intArray(s.vals, p.givens.length, 0, CRYPTOGRAM_LETTERS[p.language]) &&
        p.givens.every((g, i) => g === 0 || s.vals[i] === g) &&
        isInt(s.hints)
      );
    }
    case 'anagram': {
      const p = puzzle as unknown as AnagramPuzzle;
      const s = state as unknown as AnagramState;
      if (!Array.isArray(p.words) || !Array.isArray(s.answers) || s.answers.length !== p.words.length) return false;
      return (
        s.answers.every((a, i) => a === '' || (typeof a === 'string' && found(p.words[i], a, p.language))) &&
        intArray(s.help, p.words.length, 0, 24) &&
        isInt(s.hints)
      );
    }
    case 'arithcross': {
      const p = puzzle as unknown as ArithCrossPuzzle;
      const s = state as unknown as ArithCrossState;
      return (
        Array.isArray(p.givens) &&
        Array.isArray(p.bank) &&
        Array.isArray(p.solution) &&
        intArray(s.vals, p.givens.length, 0, 99) &&
        p.givens.every((g, i) => g === 0 || s.vals[i] === g) &&
        // a number stands only in a number cell, and it comes from the list
        s.vals.every((v, i) => v === 0 || p.givens[i] > 0 || (p.solution[i] > 0 && p.bank.includes(v))) &&
        isInt(s.hints)
      );
    }
    case 'mental': {
      const p = puzzle as unknown as MentalPuzzle;
      const s = state as unknown as MentalState;
      return (
        Array.isArray(p.questions) &&
        Array.isArray(s.answers) &&
        s.answers.length < p.questions.length &&
        s.answers.every((a) => isInt(a, 0, 999_999))
      );
    }
  }
}

/** Can this record resume this session? (identity, format version, puzzle and state) */
export function checkPlay(session: LearningSession, rec: PlayRecord | undefined | null): PlayCheck {
  if (!rec) return { ok: false, problem: 'state' };
  if (rec.schema !== PLAY_SCHEMA) return { ok: false, problem: 'schema' };
  const it = session.items[0] as PuzzleItem | undefined;
  if (!it || it.kind === ('math' as string) || !isPlayKind(it.kind) || rec.kind !== it.kind || rec.id !== session.id)
    return { ok: false, problem: 'mismatch' };
  const p = rec.puzzle as { id?: unknown; fingerprint?: unknown } | null;
  if (!isObj(p) || p.id !== it.ref.id || rec.puzzleId !== it.ref.id || p.fingerprint !== it.ref.fingerprint)
    return { ok: false, problem: 'puzzle' };
  return checkState(it.kind, rec.puzzle, rec.state) ? { ok: true } : { ok: false, problem: 'state' };
}

/** A paused puzzle handed to its page: the session (the identity) and its checked play record. */
export interface PuzzleResume<P = PlayPuzzle, S = PlayState> {
  session: LearningSession;
  puzzle: P;
  state: S;
}

/** Sudoku pencil marks: toggle candidate d of a cell's mask. */
export const toggleNote = (mask: number, d: number) => mask ^ (1 << d);
export const noteDigits = (mask: number, n: number) =>
  Array.from({ length: n }, (_, k) => k + 1).filter((d) => mask & (1 << d));
