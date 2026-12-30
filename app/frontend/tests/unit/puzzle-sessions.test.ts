// Algevia 3.5.1 (D-80, FB-11–FB-17): the play record of a resumable puzzle is checked before it is resumed — identity,
// format version, the puzzle itself and every rule of its state (given digits, crossword shape, found words, tile
// arrangements that legal moves can reach, matched memory pairs). A record that fails is never repaired.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { generateSudoku, type SudokuPuzzle } from '../../src/engines/puzzles/sudoku.ts';
import { generateCrossword, type Crossword, type DictEntry } from '../../src/engines/puzzles/crossword.ts';
import { generateWordSearch, type WordSearch } from '../../src/engines/puzzles/wordsearch.ts';
import { generateLogic } from '../../src/engines/logic/index.ts';
import type { AnagramPuzzle } from '../../src/engines/logic/anagram.ts';
import type { ArithCrossPuzzle } from '../../src/engines/logic/arithcross.ts';
import { positionAfter } from '../../src/engines/logic/chess-board.ts';
import type { ChessPuzzle } from '../../src/engines/logic/chess.ts';
import { ALPHABET, type CryptogramPuzzle } from '../../src/engines/logic/cryptogram.ts';
import type { MentalPuzzle } from '../../src/engines/logic/mental.ts';
import { slide, movable, type SlidingPuzzle } from '../../src/engines/logic/sliding.ts';
import type { MemoryPuzzle } from '../../src/engines/logic/memory.ts';
import type { NumberSearchPuzzle } from '../../src/engines/logic/numsearch.ts';
import {
  checkPlay,
  CRYPTOGRAM_LETTERS,
  noteDigits,
  PLAY_KINDS,
  PLAY_SCHEMA,
  reachable,
  toggleNote,
  type PlayKind,
} from '../../src/learning/puzzleplay.ts';
import { discarded, leaveStatus, unfinishedSessions } from '../../src/learning/continuity.ts';
import type { PlayRecord } from '../../src/learning/store.ts';
import type { LearningSession, PuzzleItem } from '../../src/learning/types.ts';
import { translate, type Lang } from '../../src/i18n/strings.ts';
import { puzzleLabel } from '../../src/ui/resume.tsx';
import { make } from './support/logic-context.ts';

const dict = (l: 'ar' | 'en') =>
  JSON.parse(readFileSync(`public/data/dictionaries/${l}-3.json`, 'utf8')).entries as DictEntry[];

const sessionFor = (kind: PlayKind, p: { id: string; fingerprint: string }, id = 'S-1'): LearningSession =>
  ({
    schema: 1,
    id,
    activity: kind,
    mode: 'play',
    status: 'active',
    startedAt: 1,
    updatedAt: 2,
    endedAt: null,
    activeMs: 65_000,
    language: 'en',
    items: [
      {
        kind,
        ref: { id: p.id, fingerprint: p.fingerprint, generatorVersion: 'g', seed: 's', params: {} },
        total: 5,
        correct: 1,
        completed: false,
        hints: 1,
        revealed: false,
        activeMs: 65_000,
        progress: '1',
      } as PuzzleItem,
    ],
    summary: { kind: 'puzzle', total: 5, correct: 1, completed: false, assisted: true, percent: 20 },
    app: { datasetVersion: null, build: 'test' },
  }) as LearningSession;

const record = (
  s: LearningSession,
  puzzle: { id: string; fingerprint?: string },
  state: unknown,
  over: Partial<PlayRecord> = {},
) =>
  ({
    id: s.id,
    schema: PLAY_SCHEMA,
    kind: (s.items[0] as PuzzleItem).kind,
    puzzleId: puzzle.id,
    updatedAt: 2,
    puzzle,
    state,
    ...over,
  }) as PlayRecord;

const sudoku = generateSudoku(9, 2, 'resume-1') as SudokuPuzzle;
const crossword = generateCrossword(dict('en'), 'en', 2, 'resume-1') as Crossword;
const ws = generateWordSearch(dict('ar'), { language: 'ar', size: 10, difficulty: 'medium', seed: 'resume-1' })!;
const sliding = generateLogic('sliding', 2, 'resume-1') as SlidingPuzzle;
const memory = generateLogic('memory', 2, 'resume-1') as MemoryPuzzle;
const numsearch = generateLogic('numsearch', 2, 'resume-1') as NumberSearchPuzzle;

describe('play records (3.5.1, D-80)', () => {
  it('the resumable kinds without a progress board', () => {
    expect([...PLAY_KINDS]).toEqual([
      ...['sudoku', 'crossword', 'wordsearch', 'numsearch', 'sliding', 'memory'],
      ...['chess', 'cryptogram', 'anagram', 'arithcross', 'mental'],
    ]);
  });

  it('Sudoku: digits and pencil marks restore; a changed given digit or a bad mark is refused', () => {
    const s = sessionFor('sudoku', sudoku);
    const vals = sudoku.puzzle.slice();
    const free = vals.findIndex((v) => v === 0);
    vals[free] = sudoku.solution[free];
    const notes = new Array<number>(81).fill(0);
    notes[free + 1] = toggleNote(toggleNote(0, 3), 7);
    const ok = { vals, notes, checks: 1, checked: false, sel: free };
    expect(checkPlay(s, record(s, sudoku, ok))).toEqual({ ok: true });
    expect(noteDigits(notes[free + 1], 9)).toEqual([3, 7]);
    // given-cell integrity
    const given = sudoku.puzzle.findIndex((v) => v !== 0);
    const tampered = vals.slice();
    tampered[given] = (sudoku.puzzle[given] % 9) + 1;
    expect(checkPlay(s, record(s, sudoku, { ...ok, vals: tampered }))).toEqual({ ok: false, problem: 'state' });
    expect(checkPlay(s, record(s, sudoku, { ...ok, notes: notes.map(() => 1 << 12) }))).toMatchObject({ ok: false });
    expect(checkPlay(s, record(s, sudoku, { ...ok, vals: vals.slice(1) }))).toMatchObject({ ok: false });
  });

  it('identity: another format version, another puzzle or another session is refused, never guessed at', () => {
    const s = sessionFor('sudoku', sudoku);
    const st = { vals: sudoku.puzzle, notes: new Array<number>(81).fill(0), checks: 0, checked: false, sel: -1 };
    expect(checkPlay(s, record(s, sudoku, st, { schema: 99 }))).toEqual({ ok: false, problem: 'schema' });
    expect(checkPlay(s, record(s, { ...sudoku, id: 'SUDOKU-OTHER' }, st))).toEqual({ ok: false, problem: 'puzzle' });
    expect(checkPlay(s, record(s, { ...sudoku, fingerprint: 'x' }, st))).toEqual({ ok: false, problem: 'puzzle' });
    expect(checkPlay(s, record(s, sudoku, st, { id: 'S-2' }))).toEqual({ ok: false, problem: 'mismatch' });
    expect(checkPlay(s, record(s, sudoku, st, { kind: 'crossword' }))).toEqual({ ok: false, problem: 'mismatch' });
    expect(checkPlay(s, undefined)).toEqual({ ok: false, problem: 'state' });
  });

  it('crossword: letters restore in the exact grid shape; a letter on a block is refused', () => {
    const s = sessionFor('crossword', crossword);
    const vals: (string | null)[][] = crossword.grid.map((row) => row.map((ch) => (ch === null ? null : '')));
    const w = crossword.words[0];
    [...w.norm].forEach((ch, k) => (vals[w.r + (w.dir === 'D' ? k : 0)][w.c + (w.dir === 'A' ? k : 0)] = ch));
    const ok = { vals, checks: 0, checked: false, sel: 0 };
    expect(checkPlay(s, record(s, crossword, ok))).toEqual({ ok: true });
    const r = crossword.grid.findIndex((row) => row.includes(null));
    const c = crossword.grid[r].indexOf(null);
    const bad = vals.map((row) => row.slice());
    bad[r][c] = 'A';
    expect(checkPlay(s, record(s, crossword, { ...ok, vals: bad }))).toMatchObject({ ok: false });
    expect(checkPlay(s, record(s, crossword, { ...ok, vals: vals.slice(1) }))).toMatchObject({ ok: false });
  });

  it('word search: only listed words can be found; password attempts only on a Hidden Password puzzle', () => {
    const s = sessionFor('wordsearch', ws);
    const ok = { found: [ws.words[0].norm], hinted: [], hints: 0 };
    expect(checkPlay(s, record(s, ws, ok))).toEqual({ ok: true });
    expect(checkPlay(s, record(s, ws, { ...ok, found: ['NOTAWORD'] }))).toMatchObject({ ok: false });
    expect(checkPlay(s, record(s, ws, { ...ok, found: [ws.words[0].norm, ws.words[0].norm] }))).toMatchObject({
      ok: false,
    });
    const classic: WordSearch = ws;
    expect(checkPlay(s, record(s, classic, { ...ok, attempts: [] }))).toMatchObject({ ok: false });
  });

  it('number search: found targets are distinct targets of the puzzle', () => {
    const s = sessionFor('numsearch', numsearch);
    expect(checkPlay(s, record(s, numsearch, { found: [0, 1], hints: 2 }))).toEqual({ ok: true });
    expect(checkPlay(s, record(s, numsearch, { found: [0, 0], hints: 0 }))).toMatchObject({ ok: false });
    expect(checkPlay(s, record(s, numsearch, { found: [99], hints: 0 }))).toMatchObject({ ok: false });
  });

  it('sliding tiles: every arrangement reached by legal moves is accepted; impossible ones are refused', () => {
    const s = sessionFor('sliding', sliding);
    fc.assert(
      fc.property(fc.array(fc.nat(), { maxLength: 60 }), (picks) => {
        let b = sliding.start.slice();
        for (const k of picks) {
          const m = movable(b, sliding.n);
          b = slide(b, sliding.n, m[k % m.length]) ?? b;
        }
        expect(reachable(sliding.start, b, sliding.n)).toBe(true);
        expect(checkPlay(s, record(s, sliding, { board: b, moves: picks.length, hints: 0 }))).toEqual({ ok: true });
        // swapping two tiles (not the space) changes the parity: never reachable
        const i = b.findIndex((v) => v !== 0);
        const j = b.findIndex((v, k) => v !== 0 && k > i);
        const sw = b.slice();
        [sw[i], sw[j]] = [sw[j], sw[i]];
        expect(reachable(sliding.start, sw, sliding.n)).toBe(false);
      }),
      { numRuns: 200 },
    );
    expect(checkPlay(s, record(s, sliding, { board: [1, 1, 2], moves: 0, hints: 0 }))).toMatchObject({ ok: false });
  });

  it('memory: matched cards come in whole pairs and each pair took a turn; the table is never reshuffled', () => {
    const s = sessionFor('memory', memory);
    const a = 0;
    const b = memory.partner[0];
    expect(checkPlay(s, record(s, memory, { matched: [a, b], moves: 3, hints: 0 }))).toEqual({ ok: true });
    expect(checkPlay(s, record(s, memory, { matched: [a], moves: 3, hints: 0 }))).toMatchObject({ ok: false });
    expect(checkPlay(s, record(s, memory, { matched: [a, b], moves: 0, hints: 0 }))).toMatchObject({ ok: false });
    const shuffled = { ...memory, cards: [...memory.cards].reverse() };
    // another table is another puzzle only through its id/fingerprint; the stored table is the one that is played
    expect(checkPlay(s, record(s, shuffled, { matched: [], moves: 0, hints: 0 }))).toEqual({ ok: true });
  });

  it('chess, cryptogram, anagram, arithmetic crossword, mental: only states that the page can reach', () => {
    const of = (kind: PlayKind, p: { id: string; fingerprint: string }, state: object) => {
      const s = sessionFor(kind, p);
      return checkPlay(s, record(s, p, state)).ok;
    };
    const chess = make('chess', 4, 'state') as ChessPuzzle;
    const state = { moves: [], tries: 1, missed: [0], hints: 2 };
    expect(of('chess', chess, state)).toBe(true);
    expect(of('chess', chess, { ...state, moves: chess.line })).toBe(false); // the game is over
    // whether the moves are legal is asked when the game is continued, with the rules of chess
    expect(positionAfter(chess.fen, chess.line.slice(0, 2))).not.toBeNull();
    expect(positionAfter(chess.fen, ['a1a1', 'h8h8'])).toBeNull();
    expect(of('chess', chess, { ...state, missed: [2] })).toBe(false);
    for (const lang of ['ar', 'en'] as const) {
      expect(CRYPTOGRAM_LETTERS[lang]).toBe(ALPHABET[lang].length);
      const c = make('cryptogram', 5, 'state', lang) as CryptogramPuzzle;
      const free = c.givens.findIndex((g) => !g);
      const vals = c.givens.map((g, i) => (i === free ? CRYPTOGRAM_LETTERS[lang] : g));
      expect(of('cryptogram', c, { vals, hints: 0 })).toBe(true);
      vals[free]++;
      expect(of('cryptogram', c, { vals, hints: 0 })).toBe(false);
      const a = make('anagram', 2, 'state', lang) as AnagramPuzzle;
      const help = a.words.map(() => 0);
      const second = (s: string) =>
        of('anagram', a, { answers: a.words.map((_, i) => (i === 1 ? s : '')), help, hints: 0 });
      expect(second(a.words[1].word)).toBe(true);
      expect(second(a.words[1].letters)).toBe(false);
      expect(second(a.words[0].word)).toBe(false);
    }
    const x = make('arithcross', 2, 'state') as ArithCrossPuzzle;
    const open = x.solution.findIndex((v, i) => v > 0 && !x.givens[i]);
    const block = x.solution.findIndex((v) => !v);
    const foreign = Array.from({ length: 99 }, (_, i) => i + 1).find((v) => !x.bank.includes(v))!;
    const put = (i: number, v: number) =>
      of('arithcross', x, { vals: x.givens.map((g, k) => (k === i ? v : g)), hints: 0 });
    // a number of the list may stand in the wrong cell, but not outside the number cells, and no other number appears
    for (const v of x.bank) expect(put(open, v)).toBe(true);
    expect(put(open, foreign)).toBe(false);
    expect(put(block, x.bank[0])).toBe(false);
    const m = make('mental', 1, 'state') as MentalPuzzle;
    expect(of('mental', m, { answers: [0, 7] })).toBe(true);
    expect(of('mental', m, { answers: m.solution })).toBe(false); // a finished round is no paused one
  });
  it('its line keeps the order when the language of the words is written in the other script', () => {
    const s = sessionFor('wordsearch', { id: 'W', fingerprint: 'f' });
    const line = (ui: Lang, words: Lang) => {
      (s.items[0] as PuzzleItem).ref.language = words;
      const t = Object.assign((k: string, p?: Record<string, string | number>) => translate(ui, k, p), { lang: ui });
      return puzzleLabel(t, s);
    };
    expect(line('en', 'ar')).toContain(' · \u2068العربية\u2069 · 1 of 5 · ');
    expect(line('ar', 'en')).toContain(' · \u2068English\u2069 · 1 من 5 · ');
  });

  it('lifecycle: an unsolved puzzle stays paused on leaving; a discarded one is abandoned, never counted or listed', () => {
    const s = sessionFor('memory', memory);
    expect(leaveStatus(s)).toBe('active');
    const done = { ...s, items: [{ ...(s.items[0] as PuzzleItem), completed: true }] };
    expect(leaveStatus(done)).toBe('completed');
    const d = discarded(s, 9);
    expect(d).toMatchObject({ status: 'abandoned', endedAt: 9, id: s.id, activeMs: s.activeMs });
    expect(unfinishedSessions([d], 6, new Set([s.id]))).toEqual([]);
    expect(unfinishedSessions([s], 6, new Set([s.id]))).toHaveLength(1);
  });
});
