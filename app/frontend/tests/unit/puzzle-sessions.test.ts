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
import { slide, movable, type SlidingPuzzle } from '../../src/engines/logic/sliding.ts';
import type { MemoryPuzzle } from '../../src/engines/logic/memory.ts';
import type { NumberSearchPuzzle } from '../../src/engines/logic/numsearch.ts';
import {
  checkPlay,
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
  it('the six resumable kinds without a progress board', () => {
    expect([...PLAY_KINDS]).toEqual(['sudoku', 'crossword', 'wordsearch', 'numsearch', 'sliding', 'memory']);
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
