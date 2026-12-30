// Release B (D-63): advanced tests (time limits, diagnostic, pace), confidence calibration, Dashboard 2.0 insights,
// My Workspace items and the personal-item sync protocol. Rules: docs/ASSESSMENT.md §15–§17.
import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../../src/core/types.ts';
import { isChange, ITEM_ID, ITEM_KINDS, MAX_ITEM_BYTES } from '../../src/cloud/protocol.ts';
import { masteryMap, reviewInsight, testBreakdown } from '../../src/learning/insights.ts';
import { buildBank, markId } from '../../src/learning/review.ts';
import { summarize } from '../../src/learning/scoring.ts';
import { listItems } from '../../src/learning/store.ts';
import {
  calibration,
  deadlineOf,
  diagnosticReport,
  pace,
  questionCount,
  remainingMs,
} from '../../src/learning/tests.ts';
import type { Confidence, LearningSession, MathItem, Mode, TestConfig } from '../../src/learning/types.ts';
import {
  addToCollection,
  COLLECTION_KIND,
  createCollection,
  exportWorkspace,
  MAX_COLLECTION,
  removeFromCollection,
  saveTemplate,
  templateConfig,
  type Collection,
  type TestTemplate,
} from '../../src/learning/workspace.ts';
import { noteFor, saveNote } from '../../src/learning/notes.ts';
import { getItem } from '../../src/learning/store.ts';

const T0 = new Date(2026, 0, 5, 10, 0, 0).getTime();
const MIN = 60_000;
let seq = 0;
const ulidLike = () => `01J${String(++seq).padStart(23, '0')}`;

const ref = (id: string, cat = 'C04', level: Difficulty = 2) => ({
  id,
  category: cat,
  subcategory: 's',
  difficulty: level,
  fingerprint: `fp${id.toLowerCase()}`,
  generatorVersion: '2.1.0',
  source: 'corpus' as const,
  datasetVersion: '2.1.0',
});

type O = 'correct' | 'incorrect' | 'unanswered';
function testItem(id: string, outcome: O, cat = 'C04', level: Difficulty = 2, extra: Partial<MathItem> = {}): MathItem {
  return {
    kind: 'math',
    ref: ref(id, cat, level),
    points: 1,
    attempts: [],
    hints: 0,
    revealed: false,
    activeMs: 1000,
    ...(outcome === 'unanswered'
      ? {}
      : {
          final: { at: T0, answer: { x: ['1'] }, outcome, correctFields: 0, totalFields: 1, hints: 0, revealed: false },
        }),
    ...extra,
  };
}
function practiceItem(id: string, first: 'correct' | 'incorrect', confidence?: Confidence): MathItem {
  return {
    kind: 'math',
    ref: ref(id),
    points: 1,
    attempts: [
      { at: T0, answer: { x: ['1'] }, outcome: first, correctFields: 0, totalFields: 1, hints: 0, revealed: false },
    ],
    hints: 0,
    revealed: false,
    activeMs: 1000,
    ...(confidence ? { confidence } : {}),
  };
}
function session(items: MathItem[], mode: Mode = 'test', extra: Partial<LearningSession> = {}): LearningSession {
  const s: LearningSession = {
    schema: 1,
    id: ulidLike(),
    activity: 'math',
    mode,
    status: 'completed',
    startedAt: T0,
    updatedAt: T0,
    endedAt: T0 + 10 * MIN,
    activeMs: 8 * MIN,
    language: 'en',
    items,
    summary: { kind: 'math' } as LearningSession['summary'],
    app: { datasetVersion: '2.1.0', build: 'learning@1' },
    ...extra,
  };
  return { ...s, summary: summarize(s) };
}
const cfg = (over: Partial<TestConfig> = {}): TestConfig => ({
  categories: ['C04'],
  level: 'mixed',
  quantity: 10,
  source: 'corpus',
  seed: 's',
  ...over,
});

describe('advanced tests (Release B)', () => {
  it('a time limit is a wall-clock deadline from the start; untimed tests have none', () => {
    expect(deadlineOf({ startedAt: T0, config: cfg() })).toBeNull();
    expect(deadlineOf({ startedAt: T0, config: cfg({ timeLimitMin: 0 }) })).toBeNull();
    const s = { startedAt: T0, config: cfg({ timeLimitMin: 15 }) };
    expect(deadlineOf(s)).toBe(T0 + 15 * MIN);
    expect(remainingMs(s, T0 + 5 * MIN)).toBe(10 * MIN);
    expect(remainingMs(s, T0 + 99 * MIN)).toBe(0); // never negative: reopening late submits at once
    expect(remainingMs({ startedAt: T0 }, T0)).toBeNull(); // every test before Release B
  });

  it('question counts: a diagnostic asks two per category; others are capped at 100', () => {
    expect(questionCount(cfg({ kind: 'diagnostic', categories: ['C01-A', 'C04', 'C10'] }))).toBe(6);
    expect(questionCount(cfg({ quantity: 500 }))).toBe(100);
    expect(questionCount(cfg({ kind: 'speed', quantity: 20 }))).toBe(20);
  });

  it('pace: a timed test uses wall time capped at the deadline; answered questions only', () => {
    const items = [testItem('A', 'correct'), testItem('B', 'incorrect'), testItem('C', 'unanswered')];
    const timed = session(items, 'test', {
      config: cfg({ kind: 'speed', timeLimitMin: 5 }),
      endedAt: T0 + 9 * MIN, // reopened late: counted up to the deadline
      endReason: 'timeUp',
    });
    expect(pace(timed)).toEqual({ answered: 2, usedMs: 5 * MIN, perMinute: 0.4, secondsPerAnswer: 150 });
    const untimed = session(items, 'test', { config: cfg(), activeMs: 4 * MIN });
    expect(pace(untimed)).toMatchObject({ answered: 2, usedMs: 4 * MIN, perMinute: 0.5, secondsPerAnswer: 120 });
  });

  it('diagnostic placement per category: level 4 correct → continue at 5; only level 2 → 3; neither → 1', () => {
    const s = session(
      [
        testItem('A2', 'correct', 'C01-A', 2),
        testItem('A4', 'correct', 'C01-A', 4),
        testItem('B2', 'correct', 'C04', 2),
        testItem('B4', 'incorrect', 'C04', 4),
        testItem('C2', 'unanswered', 'C10', 2),
        testItem('C4', 'incorrect', 'C10', 4),
        testItem('D2', 'incorrect', 'C13', 2),
        testItem('D4', 'correct', 'C13', 4),
      ],
      'test',
      { config: cfg({ kind: 'diagnostic', categories: ['C01-A', 'C04', 'C10', 'C13'] }) },
    );
    expect(diagnosticReport(s).map((r) => [r.category, r.placement, r.suggestedLevel])).toEqual([
      ['C01-A', 'level4', 5],
      ['C04', 'level2', 3],
      ['C10', 'notYet', 1],
      ['C13', 'level4', 5],
    ]);
  });

  it('marks and confidence never change a score', () => {
    const plain = [testItem('A', 'correct'), testItem('B', 'incorrect'), testItem('C', 'unanswered')];
    const decorated = plain.map((it, i) => ({
      ...it,
      marked: i !== 1,
      confidence: (['sure', 'guess', 'unsure'] as Confidence[])[i],
    }));
    expect(summarize({ mode: 'test', items: decorated })).toEqual(summarize({ mode: 'test', items: plain }));
    const p = [practiceItem('P', 'incorrect')];
    expect(summarize({ mode: 'practice', items: [{ ...p[0], confidence: 'sure' }] })).toEqual(
      summarize({ mode: 'practice', items: p }),
    );
  });
});

describe('confidence calibration and Dashboard 2.0 (Release B)', () => {
  it('calibration: practice counts the first check, tests the submitted answer; others are left out', () => {
    const rows = calibration([
      session([practiceItem('P1', 'correct', 'sure'), practiceItem('P2', 'incorrect', 'sure')], 'practice'),
      session(
        [
          testItem('T1', 'correct', 'C04', 2, { confidence: 'guess' }),
          testItem('T2', 'unanswered', 'C04', 2, { confidence: 'guess' }), // no answer: not counted
          testItem('T3', 'incorrect'), // no confidence: not counted
        ],
        'test',
      ),
      session([testItem('X', 'correct', 'C04', 2, { confidence: 'unsure' })], 'test', { status: 'active' }),
      session([practiceItem('Y', 'correct', 'unsure')], 'practice', { status: 'abandoned' }),
    ]);
    expect(rows).toEqual([
      { confidence: 'sure', n: 2, correct: 1, percent: 50 },
      { confidence: 'unsure', n: 0, correct: 0, percent: null },
      { confidence: 'guess', n: 1, correct: 1, percent: 100 },
    ]);
  });

  it('tests by kind: earlier tests are standard and untimed; time-ups counted; means of percentages', () => {
    const rows = testBreakdown([
      session([testItem('A', 'correct'), testItem('B', 'incorrect')], 'test', { config: cfg() }), // 50 %
      session([testItem('C', 'correct')], 'test'), // a test from before Release B (no config): 100 %
      session([testItem('D', 'incorrect')], 'test', {
        config: cfg({ kind: 'speed', timeLimitMin: 5 }),
        endReason: 'timeUp',
        endedAt: T0 + 5 * MIN,
      }),
      session([testItem('E', 'correct')], 'test', { status: 'active' }), // not completed: left out
      session([practiceItem('F', 'correct')], 'practice'), // not a test
    ]);
    expect(rows).toEqual([
      { kind: 'standard', timed: false, tests: 2, meanPercent: 75, perMinute: 0.2, timeUp: 0 },
      { kind: 'speed', timed: true, tests: 1, meanPercent: 0, perMinute: 0.2, timeUp: 1 },
    ]);
  });

  it('retention: reviews of Mistake Bank exercises answered correctly without help ÷ all reviews since a time', () => {
    const wrong = session([practiceItem('R', 'incorrect')], 'practice', { startedAt: T0 });
    const later = (outcome: 'correct' | 'incorrect', d: number) =>
      session(
        [
          {
            ...practiceItem('R', outcome),
            attempts: [{ ...practiceItem('R', outcome).attempts[0], at: T0 + d * 86_400_000 }],
          },
        ],
        'practice',
        {
          startedAt: T0 + d * 86_400_000,
        },
      );
    const bank = buildBank([wrong, later('correct', 2), later('incorrect', 5), later('correct', 9)], []);
    const all = reviewInsight(bank, 0, T0 + 10 * 86_400_000);
    expect(all).toMatchObject({ reviews: 3, remembered: 2, retention: 67, active: 1 });
    expect(reviewInsight(bank, T0 + 4 * 86_400_000, T0 + 10 * 86_400_000)).toMatchObject({ reviews: 2, retention: 50 });
    expect(reviewInsight([], 0).retention).toBeNull();
  });

  it('the mastery map covers every tracked category × 5 levels', () => {
    const map = masteryMap([]);
    expect(map).toHaveLength(66); // 15 baseline + 6 extension (Release C) + 3 (3.1.0, Release J) + 13 (3.2.0, Release O) + 9 + 7 + 13 computer science (Release D, K, P)
    expect(map.every((r) => r.cells.length === 5 && r.overall === 'none' && r.cells.every((c) => c.n === 0))).toBe(
      true,
    );
  });
});

describe('My Workspace items (Release B)', () => {
  it('collections: duplicates removed, adding twice is a no-op, full at 150, removal by exercise', async () => {
    const id = await createCollection('  Matrices  ', [ref('A'), ref('A'), ref('B')], T0);
    let c = (await getItem<Collection>(id))!;
    expect(c.kind).toBe(COLLECTION_KIND);
    expect(c.data.name).toBe('Matrices');
    expect(c.data.refs.map((r) => r.id)).toEqual(['A', 'B']);
    expect(await addToCollection(id, ref('A'))).toBe(true);
    expect((await getItem<Collection>(id))!.data.refs).toHaveLength(2);
    await removeFromCollection(id, ref('A'));
    expect((await getItem<Collection>(id))!.data.refs.map((r) => r.id)).toEqual(['B']);
    const big = await createCollection(
      'big',
      Array.from({ length: 200 }, (_, i) => ref(`X${i}`)),
      T0,
    );
    c = (await getItem<Collection>(big))!;
    expect(c.data.refs).toHaveLength(MAX_COLLECTION);
    expect(await addToCollection(big, ref('NEW'))).toBe(false);
    expect(await addToCollection('collection:missing', ref('NEW'))).toBe(false);
  });

  it('notes: an edit keeps its creation time and exercise; the newest note about an exercise is found', async () => {
    const id = await saveNote({ title: 'Cramer', text: 'swap columns', ref: ref('N1') }, undefined, T0);
    await saveNote({ title: 'Cramer', text: 'swap the columns, then divide' }, id, T0 + 5000);
    const n = (await noteFor(ref('N1')))!;
    expect(n.id).toBe(id);
    expect(n.data).toMatchObject({ text: 'swap the columns, then divide', createdAt: T0, ref: { id: 'N1' } });
    expect(await noteFor(ref('N2'))).toBeUndefined();
  });

  it('templates keep the choices but not the seed: each start draws new questions', async () => {
    const id = await saveTemplate('Weekly', cfg({ kind: 'speed', timeLimitMin: 5, seed: 'old' }), T0);
    const tp = (await getItem<TestTemplate>(id))!.data;
    expect(tp.config).not.toHaveProperty('seed');
    expect(templateConfig(tp, 'new')).toEqual(cfg({ kind: 'speed', timeLimitMin: 5, seed: 'new' }));
  });

  it('every item id the app makes is one the server accepts, and the export holds every item', async () => {
    const ids = (await listItems()).map((i) => i.id);
    ids.push('goals', 'smart', markId('C01-A-L1-000001|0123456789abcdef'), markId('G-C04-L2-3|abcdef0123456789'));
    for (const id of ids) expect(ITEM_ID.test(id), id).toBe(true);
    const kinds = new Set((await listItems()).map((i) => i.kind));
    for (const k of kinds) expect(ITEM_KINDS as readonly string[]).toContain(k);
    const x = await exportWorkspace(T0);
    expect(x.format).toBe('algevia-workspace');
    expect(x.items.length).toBe((await listItems()).length);
  });
});

describe('personal-item sync protocol (Release B)', () => {
  const base = { rev: 3, changed_at: T0, device_id: '01JF0000000000000000000AAA', entity: 'personal_item' };
  it('accepts well-formed items and tombstones; refuses bad ids and oversized documents', () => {
    expect(isChange({ ...base, key: 'goals', deleted: false, data: { item_json: '{"id":"goals"}' } })).toBe(true);
    expect(isChange({ ...base, key: 'note:01JF00000000000000000NOTE', deleted: true })).toBe(true);
    expect(isChange({ ...base, key: 'has space', deleted: true })).toBe(false);
    expect(isChange({ ...base, key: 'goals', deleted: false })).toBe(false);
    expect(
      isChange({ ...base, key: 'goals', deleted: false, data: { item_json: 'x'.repeat(MAX_ITEM_BYTES + 1) } }),
    ).toBe(false);
  });
});
