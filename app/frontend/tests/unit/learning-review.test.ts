// Release A (D-63): Mistake Bank, spaced-repetition schedule, mastery, Smart Practice selection and daily learning.
// Every rule here is documented in docs/ASSESSMENT.md §11–§14.
import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../../src/core/types.ts';
import { CATEGORIES } from '../../src/engines/math/registry.ts';
import {
  allocate,
  DEFAULT_SMART,
  mostNeeded,
  normalizeConfig,
  planSmart,
  recentIds,
} from '../../src/learning/adaptive.ts';
import { dailyPlan, dailyStatus, dateKey, dayNumber, normalizeGoals, progress } from '../../src/learning/daily.ts';
import { computeMastery, masteryOf } from '../../src/learning/mastery.ts';
import { dayOf } from '../../src/learning/metrics.ts';
import {
  addDays,
  buildBank,
  collectEvents,
  comingReviews,
  dueEntries,
  dueState,
  exerciseKey,
  intervalFor,
  queueCounts,
  type ReviewMark,
} from '../../src/learning/review.ts';
import type { LearningSession, MathAttempt, MathItem, Mode, PuzzleItem } from '../../src/learning/types.ts';
import { summarize } from '../../src/learning/scoring.ts';

const ALL = CATEGORIES.map((c) => c.id);
const T0 = new Date(2026, 0, 5, 10, 0, 0).getTime(); // a Monday, 10:00 local time
const day = (n: number, hour = 10) => new Date(2026, 0, 5 + n, hour, 0, 0).getTime();
const D = (n: number) => dayOf(day(n));

let seq = 0;
const ulidLike = () => `01J${String(++seq).padStart(23, '0')}`;

type Check = 'ok' | 'bad' | 'okHint' | 'okReveal';
function item(id: string, checks: Check[], at: number, cat = 'C04', level: Difficulty = 2): MathItem {
  const attempts: MathAttempt[] = checks.map((c, i) => ({
    at: at + i * 1000,
    answer: { x: [c.startsWith('ok') ? '1' : '9'] },
    outcome: c.startsWith('ok') ? 'correct' : 'incorrect',
    correctFields: c.startsWith('ok') ? 1 : 0,
    totalFields: 1,
    hints: c === 'okHint' ? 1 : 0,
    revealed: c === 'okReveal',
  }));
  return {
    kind: 'math',
    ref: {
      id,
      category: cat,
      subcategory: 's',
      difficulty: level,
      fingerprint: `fp-${id}`,
      generatorVersion: '2.1.0',
      source: 'corpus',
      datasetVersion: '2.1.0',
    },
    points: 1,
    attempts,
    hints: checks.includes('okHint') ? 1 : 0,
    revealed: checks.includes('okReveal'),
    activeMs: 1000,
  };
}
function session(items: MathItem[], at: number, mode: Mode = 'practice', extra: Partial<LearningSession> = {}) {
  const s: LearningSession = {
    schema: 1,
    id: ulidLike(),
    activity: 'math',
    mode,
    status: 'completed',
    startedAt: at,
    updatedAt: at,
    endedAt: at + 60_000,
    activeMs: 60_000,
    language: 'en',
    items,
    summary: { kind: 'math' } as LearningSession['summary'],
    app: { datasetVersion: '2.1.0', build: 'learning@1' },
    ...extra,
  };
  return { ...s, summary: summarize(s) };
}
function testItem(id: string, outcome: 'correct' | 'incorrect' | 'unanswered', at: number, cat = 'C04'): MathItem {
  const it = item(id, [], at, cat);
  return {
    ...it,
    final: { at, answer: { x: ['5'] }, outcome, correctFields: 0, totalFields: 1, hints: 0, revealed: false },
  };
}
const practice = (id: string, checks: Check[], n: number, cat = 'C04', level: Difficulty = 2) =>
  session([item(id, checks, day(n), cat, level)], day(n));
const key = (id: string) => exerciseKey({ id, fingerprint: `fp-${id}` });

describe('mistake detection (Release A)', () => {
  it('practice: the first check decides; viewing or revealing alone is no evidence', () => {
    const s = session(
      [
        item('A', ['bad', 'ok'], T0),
        item('B', ['ok'], T0),
        item('C', ['okHint'], T0),
        item('D', ['okReveal'], T0),
        { ...item('E', [], T0), revealed: true },
      ],
      T0,
    );
    const ev = collectEvents([s]);
    expect(ev.map((e) => `${e.ref.id}:${e.result}`)).toEqual(['A:incorrect', 'B:correct', 'C:assisted', 'D:assisted']);
    expect(ev[0].wrongChecks).toBe(1);
    expect(buildBank([s], []).map((e) => e.ref.id)).toEqual(['A']);
  });

  it('tests: only submitted tests count; unanswered gives no event', () => {
    const running = session([testItem('A', 'incorrect', T0)], T0, 'test', { status: 'active', endedAt: null });
    const done = session([testItem('B', 'incorrect', T0), testItem('C', 'unanswered', T0)], T0, 'test');
    expect(collectEvents([running, done]).map((e) => e.ref.id)).toEqual(['B']);
  });

  it('a session synchronised twice counts once; abandoned sessions are excluded', () => {
    const s = practice('A', ['bad'], 0);
    const abandoned = { ...practice('B', ['bad'], 0), status: 'abandoned' as const };
    const bank = buildBank([s, structuredClone(s), abandoned], []);
    expect(bank).toHaveLength(1);
    expect(bank[0].mistakes).toBe(1);
  });

  it('identity is id + fingerprint: one entry per exercise, every attempt kept', () => {
    const bank = buildBank([practice('A', ['bad'], 0), practice('A', ['bad', 'bad'], 2), practice('A', ['ok'], 4)], []);
    expect(bank).toHaveLength(1);
    expect(bank[0].mistakes).toBe(2);
    expect(bank[0].wrongChecks).toBe(3);
    expect(bank[0].events).toHaveLength(3);
    expect(bank[0].reviews).toHaveLength(2);
  });

  it('never modifies the sessions it reads', () => {
    const list = [practice('A', ['bad'], 0), practice('A', ['ok'], 1)];
    const copy = structuredClone(list);
    buildBank(Object.freeze(list.map((s) => Object.freeze(s))) as LearningSession[], []);
    expect(list).toEqual(copy);
  });
});

describe('spaced-repetition schedule (Release A)', () => {
  it('intervals: 1, 3, 7, 14, 30, 60 days; shorter for levels 4–5 and after 3 lapses', () => {
    expect([1, 2, 3, 4, 5, 6].map((b) => intervalFor(b, 0, 2))).toEqual([1, 3, 7, 14, 30, 60]);
    expect([1, 2, 3, 4, 5, 6].map((b) => intervalFor(b, 0, 5))).toEqual([1, 2, 5, 11, 23, 45]);
    expect([1, 2, 3, 4, 5, 6].map((b) => intervalFor(b, 3, 2))).toEqual([1, 2, 4, 7, 15, 30]);
  });

  it('names the first day with a review that is not due yet, and how many come within a week (D-90)', () => {
    const bank = buildBank(
      [
        practice('A', ['bad'], 0), // due day 1
        practice('B', ['bad'], 2), // due day 3
        practice('C', ['bad'], 2),
        practice('E', ['bad'], 0),
        ...[1, 2, 5].map((n) => practice('E', ['ok'], n)), // box 3: due day 12
      ],
      [],
    );
    expect(comingReviews(bank, day(2))).toEqual({ next: D(3), week: 2 });
    expect(comingReviews(bank, day(5))).toEqual({ next: D(12), week: 1 }); // B and C are due now, E comes on the 7th day
    expect(comingReviews(bank, day(4))).toEqual({ next: D(12), week: 0 });
    expect(comingReviews(bank, day(30))).toEqual({ next: null, week: 0 });
    expect(
      comingReviews(
        bank.map((e) => ({ ...e, removed: true })),
        day(2),
      ),
    ).toEqual({ next: null, week: 0 });
  });

  it('replays the history: mistake → tomorrow; correct on time → next box; too early → unchanged', () => {
    const h = [
      practice('A', ['bad'], 0), // box 0, due day 1
      practice('A', ['ok'], 0), // same day: too early, unchanged
    ];
    let e = buildBank(h, [])[0];
    expect([e.box, e.due, e.status]).toEqual([0, D(1), 'learning']);
    h.push(practice('A', ['ok'], 1)); // box 1, due +1
    e = buildBank(h, [])[0];
    expect([e.box, e.due]).toEqual([1, D(2)]);
    h.push(practice('A', ['ok'], 2)); // box 2, +3
    h.push(practice('A', ['ok'], 5)); // box 3, +7
    h.push(practice('A', ['ok'], 12)); // box 4, +14
    e = buildBank(h, [])[0];
    expect([e.box, e.due, e.status]).toEqual([4, D(26), 'reviewing']);
    h.push(practice('A', ['ok'], 18)); // 8 days early of a 14-day interval: before half → unchanged
    e = buildBank(h, [])[0];
    expect([e.box, e.due]).toEqual([4, D(26)]);
    h.push(practice('A', ['ok'], 26)); // box 5, +30 → mastered
    e = buildBank(h, [])[0];
    expect([e.box, e.due, e.status]).toEqual([5, D(56), 'mastered']);
    h.push(practice('A', ['bad'], 60)); // lapse: back to box 0
    e = buildBank(h, [])[0];
    expect([e.box, e.due, e.lapses, e.status]).toEqual([0, D(61), 2, 'learning']);
  });

  it('a correct answer after help does not advance: due the next day', () => {
    const e = buildBank([practice('A', ['bad'], 0), practice('A', ['ok'], 1), practice('A', ['okReveal'], 2)], [])[0];
    expect([e.box, e.due]).toEqual([1, D(3)]);
  });

  it('due states: overdue, today, upcoming; due list ordered most overdue first', () => {
    const bank = buildBank([practice('A', ['bad'], 0), practice('B', ['bad'], 2), practice('C', ['bad'], 3)], []);
    const now = day(3);
    expect(bank.map((e) => dueState(e, now))).toEqual(['overdue', 'today', 'upcoming']);
    const now2 = day(1);
    expect(bank.map((e) => dueState(e, now2))).toEqual(['today', 'upcoming', 'upcoming']);
    expect(dueEntries(bank, now).map((e) => e.ref.id)).toEqual(['A', 'B']);
    expect(queueCounts(bank, now)).toMatchObject({ overdue: 1, today: 1, upcoming: 1, active: 3 });
  });

  it('owner marks: a set date holds until the next answer; flag; remove until a new mistake; restore', () => {
    const h = [practice('A', ['bad'], 0)];
    const ref = h[0].items[0].ref as MathItem['ref'];
    const k = key('A');
    let e = buildBank(h, [{ key: k, ref, dueOverride: { day: D(9), at: day(0, 12) } }])[0];
    expect([e.due, e.overridden]).toEqual([D(9), true]);
    h.push(practice('A', ['ok'], 1)); // the next answer takes over
    e = buildBank(h, [{ key: k, ref, dueOverride: { day: D(9), at: day(0, 12) } }])[0];
    expect([e.due, e.overridden]).toEqual([D(2), false]);

    const flagOnly: ReviewMark = { key: key('Z'), ref: { ...ref, id: 'Z', fingerprint: 'fp-Z' }, flaggedAt: day(4) };
    e = buildBank([], [flagOnly])[0];
    expect([e.ref.id, e.flagged, e.due, e.mistakes]).toEqual(['Z', true, D(4), 0]);

    const removed: ReviewMark = { key: k, ref, removedAt: day(2) };
    expect(buildBank(h, [removed])[0].removed).toBe(true);
    expect(queueCounts(buildBank(h, [removed]), day(3))).toMatchObject({ active: 0, removed: 1 });
    h.push(practice('A', ['bad'], 3)); // a new mistake brings it back
    expect(buildBank(h, [removed])[0].removed).toBe(false);
  });

  it('day arithmetic is calendar-based', () => {
    expect(addDays(D(0), 1)).toBe(D(1));
    expect(addDays(D(0), -1)).toBe(D(-1));
    expect(addDays(D(0), 0)).toBe(D(0));
    // and from any time of the day, not only from midnight
    for (const h of [1, 11.9, 12.1, 23.9]) expect(addDays(D(0) + h * 3_600_000, -1), `${h} h`).toBe(D(-1));
  });
});

describe('mastery (Release A)', () => {
  const run = (cat: string, level: Difficulty, results: Check[][], startDay = 0, perDay = 100) =>
    results.map((checks, i) =>
      session(
        [item(`${cat}-${level}-${i}`, checks, day(startDay + Math.floor(i / perDay)), cat, level)],
        day(startDay + Math.floor(i / perDay)),
      ),
    );
  it('levels: none, insufficient, developing, proficient, strong (needs 10 answers on 3 days)', () => {
    expect(masteryOf(computeMastery([]), 'C04').level).toBe('none');
    expect(masteryOf(computeMastery(run('C04', 2, [['ok'], ['ok'], ['ok'], ['ok']])), 'C04').level).toBe(
      'insufficient',
    );
    const dev = run('C04', 2, [['ok'], ['bad'], ['bad'], ['ok'], ['bad']]);
    expect(masteryOf(computeMastery(dev), 'C04')).toMatchObject({
      level: 'developing',
      n: 5,
      correct: 2,
      accuracy: 40,
    });
    const ten = Array.from({ length: 10 }, () => ['ok'] as Check[]);
    expect(masteryOf(computeMastery(run('C04', 2, ten)), 'C04').level).toBe('proficient'); // one day only
    expect(masteryOf(computeMastery(run('C04', 2, ten, 0, 4)), 'C04', 2).level).toBe('strong'); // 3 days
  });

  it('assisted answers are not evidence; the same exercise counts once a day', () => {
    const h = [
      ...Array.from({ length: 6 }, () => session([item('X', ['okReveal'], T0)], T0)),
      session([item('Y', ['bad'], T0)], T0),
      session([item('Y', ['ok'], T0 + 60_000)], T0 + 60_000),
    ];
    const m = masteryOf(computeMastery(h), 'C04');
    expect(m).toMatchObject({ n: 1, correct: 0, assisted: 6, level: 'insufficient' });
  });
});

describe('Smart Practice selection (Release A)', () => {
  const history = [
    ...Array.from({ length: 6 }, (_, i) => practice(`W${i}`, ['bad'], 0, 'C04', 1)), // weak at C04 L1
    ...Array.from({ length: 6 }, (_, i) => practice(`S${i}`, ['ok'], 0, 'C01-A', 1)), // proficient at C01-A L1
  ];
  const bank = buildBank(history, []);
  const mastery = computeMastery(history);

  it('is deterministic and explains every question', () => {
    const cfg = { ...DEFAULT_SMART, count: 12 };
    const a = planSmart(cfg, bank, mastery, ALL, 'seed', day(3));
    const b = planSmart(cfg, bank, mastery, ALL, 'seed', day(3));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.slots).toHaveLength(12);
    expect(a.slots.every((s) => s.reason.code)).toBe(true);
  });

  it('review share: due reviews first, the rest new; never more reviews than are due', () => {
    const p = planSmart({ ...DEFAULT_SMART, count: 10, reviewShare: 30 }, bank, mastery, ALL, 's', day(3));
    expect(p.dueAvailable).toBe(6);
    expect(p.slots.filter((s) => s.kind === 'review')).toHaveLength(3);
    const all = planSmart({ ...DEFAULT_SMART, count: 10, reviewShare: 100 }, bank, mastery, ALL, 's', day(3));
    expect(all.slots.filter((s) => s.kind === 'review')).toHaveLength(6);
    expect(all.slots.filter((s) => s.kind === 'new')).toHaveLength(4);
    expect(all.slots.find((s) => s.kind === 'review')!.reason).toEqual({ code: 'overdue', n: 2 });
  });

  it('adapts: weak and unpractised categories get more, at their next level to master', () => {
    const p = planSmart(
      { ...DEFAULT_SMART, count: 20, reviewShare: 0, categories: ['C04', 'C01-A'] },
      bank,
      mastery,
      ALL,
      's',
      day(3),
    );
    const c04 = p.slots.filter((s) => s.kind === 'new' && s.category === 'C04');
    const c01 = p.slots.filter((s) => s.kind === 'new' && s.category === 'C01-A');
    expect([c04.length, c01.length]).toEqual([13, 7]); // weights 3 : 1.5
    expect(c04[0]).toMatchObject({ level: 1, reason: { code: 'weak', n: 0, level: 1 } });
    expect(c01[0]).toMatchObject({ level: 2, reason: { code: 'frontier', level: 2 } });
  });

  it('Home names the category that Smart Practice gives most to, with the same reason (Release Z)', () => {
    expect(mostNeeded(mastery, ['C01-A', 'C04'])).toMatchObject({
      category: 'C04',
      reason: { code: 'weak', level: 1 },
    });
    // equal need: the lower accuracy, then the given order
    const half = [
      ...Array.from({ length: 6 }, (_, i) => practice(`A${i}`, [i < 2 ? 'ok' : 'bad'], 0, 'C05', 1)),
      ...Array.from({ length: 6 }, (_, i) => practice(`B${i}`, [i < 1 ? 'ok' : 'bad'], 0, 'C06', 1)),
    ];
    expect(mostNeeded(computeMastery(half), ['C05', 'C06']).category).toBe('C06');
    expect(mostNeeded(computeMastery([]), ['C07', 'C02']).category).toBe('C07');
  });

  it('not enough history: balanced selection, and says so', () => {
    const p = planSmart({ ...DEFAULT_SMART, count: 6, reviewShare: 0 }, [], computeMastery([]), ALL, 's', day(0));
    expect(p.balancedFallback).toBe(true);
    expect(p.slots.every((s) => s.reason.code === 'balanced')).toBe(true);
    expect(new Set(p.slots.map((s) => (s.kind === 'new' ? s.category : ''))).size).toBe(6);
  });

  it('allocation and configuration are safe', () => {
    expect(allocate([3, 1.5], 20)).toEqual([13, 7]);
    expect(allocate([1, 1, 1], 2)).toEqual([1, 1, 0]);
    expect(allocate([0, 0], 5)).toEqual([0, 0]);
    expect(
      normalizeConfig({ count: 999, minLevel: 5, maxLevel: 2, reviewShare: -4, categories: ['nope', 'C04'] }, ALL),
    ).toEqual({
      count: 50,
      categories: ['C04'],
      minLevel: 2,
      maxLevel: 5,
      reviewShare: 0,
      adaptive: true,
      domain: 'all',
      minutes: 0,
    });
    expect(normalizeConfig({ count: Number.NaN }, ALL).count).toBe(DEFAULT_SMART.count);
    // Release N: subject and planned length — only the listed values are kept
    expect(normalizeConfig({ domain: 'cs', minutes: 15 }, ALL)).toMatchObject({ domain: 'cs', minutes: 15 });
    expect(normalizeConfig({ domain: 'x' as never, minutes: 7 }, ALL)).toMatchObject({ domain: 'all', minutes: 0 });
    // categories of the other subject would leave nothing to choose from
    const both = [...ALL, 'CS01', 'CS02'];
    const mixed = { categories: ['C04', 'CS02', 'C07'] };
    expect(normalizeConfig({ ...mixed, domain: 'math' }, both).categories).toEqual(['C04', 'C07']);
    expect(normalizeConfig({ ...mixed, domain: 'cs' }, both).categories).toEqual(['CS02']);
    expect(normalizeConfig(mixed, both).categories).toEqual(['C04', 'CS02', 'C07']);
    const foreign = normalizeConfig({ domain: 'cs', categories: ['C04'], count: 5 }, both);
    expect(planSmart(foreign, [], computeMastery([]), both, 's', day(0)).slots).toHaveLength(5);
  });

  it('recently answered exercises are excluded from new questions', () => {
    const ids = recentIds(collectEvents(history), day(3));
    expect(ids.has('W0')).toBe(true);
    expect(recentIds(collectEvents(history), day(30)).size).toBe(0);
  });
});

describe('daily learning (Release A)', () => {
  it('the Daily Challenge depends on the date only and covers every category in 3 days', () => {
    expect(dailyPlan('2026-01-05')).toEqual(dailyPlan('2026-01-05'));
    expect(dailyPlan('2026-01-05').map((s) => s.level)).toEqual([2, 3, 3, 4, 4]);
    const three = ['2026-01-05', '2026-01-06', '2026-01-07'].flatMap((d) => dailyPlan(d).map((s) => s.category));
    expect(new Set(three).size).toBe(15);
    expect(dayNumber('1970-01-02')).toBe(1);
    expect(dateKey(T0)).toBe('2026-01-05');
  });

  it('done when all five are answered in challenge sessions of that date', () => {
    const ids = ['a', 'b', 'c', 'd', 'e'];
    const first = session(
      ids.slice(0, 3).map((id) => item(id, ['bad'], T0)),
      T0,
      'practice',
      { origin: { kind: 'daily', date: '2026-01-05' } },
    );
    expect(dailyStatus([first], '2026-01-05')).toEqual({ state: 'started', answered: 3 });
    const second = session(
      ids.slice(2).map((id) => item(id, ['ok'], T0)),
      T0,
      'practice',
      { origin: { kind: 'daily', date: '2026-01-05' } },
    );
    expect(dailyStatus([first, second], '2026-01-05')).toEqual({ state: 'done', answered: 5 });
    expect(dailyStatus([first, second], '2026-01-06').state).toBe('notStarted');
  });

  it('goals and streak: questions today, minutes over 7 days, consecutive active days', () => {
    const puzzle: LearningSession = {
      ...session([], day(-1)),
      activity: 'sudoku',
      mode: 'play',
      items: [{ kind: 'sudoku', completed: true } as PuzzleItem],
    };
    const h = [
      practice('A', ['bad'], -3),
      practice('B', ['ok'], -2),
      puzzle,
      practice('C', ['ok'], 0),
      practice('D', ['ok'], 0),
    ];
    const p = progress(h, day(0, 20));
    expect(p).toMatchObject({ questionsToday: 2, streak: 4, activeToday: true, weekMs: 5 * 60_000 });
    expect(progress(h, day(1, 9))).toMatchObject({ questionsToday: 0, streak: 4, activeToday: false });
    expect(progress(h, day(2, 9)).streak).toBe(0);
    expect(normalizeGoals({ dailyQuestions: 0, weeklyMinutes: 1e9, enabled: true })).toEqual({
      enabled: true,
      dailyQuestions: 1,
      weeklyMinutes: 5000,
      streak: false,
    });
  });
});
