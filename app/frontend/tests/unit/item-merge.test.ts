// Algevia 4.0 Release Z (D-89): records of learning progress from several devices are joined (src/learning/itemmerge.ts,
// docs/cloud/OFFLINE_SYNC.md §19): nothing is lost, the order of arrival does not matter, and a joined record is stable.
import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core/rng.ts';
import {
  cardState,
  CARD_KIND,
  lessonAnswers,
  LESSON_KIND,
  readCardReviews,
  readLessonRecord,
  type CheckRecord,
  type Grade,
  type LessonRecord,
} from '../../src/learn/records.ts';
import { checkStates } from '../../src/learning/concepts.ts';
import { joinItem, joinLesson } from '../../src/learning/itemmerge.ts';
import { DIAGNOSTIC_KIND, type DiagnosticRun } from '../../src/learning/placement.ts';
import { REVISION_KIND, readRevision, type RevisionRun } from '../../src/learning/revision.ts';
import type { PersonalItem } from '../../src/learning/store.ts';

const DAY = 86_400_000;
const T0 = new Date(2026, 11, 1, 9).getTime();
const at = (d: number, h = 0) => T0 + d * DAY + h * 3_600_000;
const item = (kind: string, data: unknown, updatedAt: number, id = 'x'): PersonalItem => ({
  id: `${kind}:${id}`,
  kind,
  updatedAt,
  data,
});

describe('joining a lesson record', () => {
  const a: LessonRecord = {
    openedAt: at(0),
    lastAt: at(3),
    checks: { q1: { ok: false, at: at(0), tries: 2 }, q2: { ok: true, at: at(3), tries: 1 } },
    place: { part: 'examples', at: at(3) },
    path: { id: 'pth-a', at: at(0) },
  };
  const b: LessonRecord = {
    openedAt: at(1),
    lastAt: at(2),
    finishedAt: at(2),
    markedAt: at(2),
    version: 1,
    checks: { q1: { ok: true, at: at(2), tries: 1 }, q3: { ok: false, at: at(2), tries: 1 } },
    place: { part: 'summary', at: at(2) },
    path: { id: 'pth-b', at: at(1) },
  };
  const j = joinLesson(a, b);

  it('keeps the answers of both devices, the first opening, the latest visit and the latest place', () => {
    expect(j).toEqual({
      openedAt: at(0),
      lastAt: at(3),
      finishedAt: at(2),
      markedAt: at(2),
      version: 1,
      place: { part: 'examples', at: at(3) },
      path: { id: 'pth-b', at: at(1) },
      checks: {
        q1: { ok: false, at: at(0), tries: 2, again: [{ ok: true, at: at(2) }] },
        q2: { ok: true, at: at(3), tries: 1 },
        q3: { ok: false, at: at(2), tries: 1 },
      },
    });
    expect(joinLesson(b, a)).toEqual(j);
    expect(readLessonRecord(j)).toEqual(j);
  });

  it('the later mark decides whether a lesson counts as finished, also when it was taken back', () => {
    const back: LessonRecord = { openedAt: at(1), lastAt: at(4), markedAt: at(4), checks: {} };
    expect(joinLesson(b, back).finishedAt).toBeUndefined();
    expect(joinLesson(back, b).markedAt).toBe(at(4));
    const again: LessonRecord = { ...back, markedAt: at(5), finishedAt: at(5), version: 2 };
    expect(joinLesson(back, again)).toMatchObject({ finishedAt: at(5), version: 2 });
    // records from before Release Z have no markedAt
    const old: LessonRecord = { openedAt: at(1), lastAt: at(1), finishedAt: at(1), version: 1, checks: {} };
    expect(joinLesson(old, { openedAt: at(0), lastAt: at(2), checks: {} })).toMatchObject({ finishedAt: at(1) });
  });

  it('counts the same answers as both devices together: the first of each day', () => {
    const states = (r: LessonRecord) => checkStates(lessonAnswers(new Map([['l', r]]))).get('l');
    const together = checkStates([a, b].flatMap((r) => lessonAnswers(new Map([['l', r]])))).get('l');
    expect(states(j)).toEqual(together);
  });
});

describe('joining cards, diagnostics and revision sessions', () => {
  it('a card has the reviews of both devices and one schedule', () => {
    const mine = {
      reviews: [
        { at: at(0), g: 'good' },
        { at: at(2), g: 'again' },
      ],
    };
    const theirs = {
      reviews: [
        { at: at(0), g: 'good' },
        { at: at(1), g: 'hard' },
      ],
    };
    const j = joinItem(item(CARD_KIND, mine, at(2)), item(CARD_KIND, theirs, at(1)));
    expect(readCardReviews(j.data).map((r) => r.at)).toEqual([at(0), at(1), at(2)]);
    expect(cardState(readCardReviews(j.data))!.reviews).toBe(3);
    expect(j.updatedAt).toBeGreaterThan(at(2)); // the account does not have it yet: it is sent
  });

  it('the first answer of a diagnostic stands, and a revision session keeps what was done', () => {
    const run = (answers: DiagnosticRun['answers']): DiagnosticRun => ({ path: 'p', at: at(0), answers });
    const d = joinItem(
      item(DIAGNOSTIC_KIND, run([{ lesson: 'l', check: 'q', ok: false, at: at(0, 2) }]), 2),
      item(DIAGNOSTIC_KIND, run([{ lesson: 'l', check: 'q', ok: true, at: at(0, 1) }]), 1),
    ).data as DiagnosticRun;
    expect(d.answers).toEqual([{ lesson: 'l', check: 'q', ok: true, at: at(0, 1) }]);
    const plan = { mistakes: ['m'], checks: [], cards: ['c'], recap: [], practice: [] };
    const base: RevisionRun = {
      at: at(0),
      minutes: 20,
      plan,
      done: {},
      sessions: {},
      answers: [],
      cards: { again: 0, hard: 0, good: 0 },
    };
    const x = {
      ...base,
      done: { mistakes: at(1) },
      sessions: { mistakes: 's1' },
      cards: { again: 1, hard: 0, good: 2 },
    };
    const y = {
      ...base,
      done: { mistakes: at(2), cards: at(3) },
      cards: { again: 0, hard: 1, good: 1 },
      endedAt: at(3),
    };
    const r = joinItem(item(REVISION_KIND, x, 5), item(REVISION_KIND, y, 6)).data as RevisionRun;
    expect(r).toMatchObject({
      done: { mistakes: at(1), cards: at(3) },
      sessions: { mistakes: 's1' },
      cards: { again: 1, hard: 1, good: 2 },
      endedAt: at(3),
    });
    expect(readRevision(r)).toEqual(r);
  });

  it('a bookmark is one choice: the later one decides; an unreadable record never replaces a readable one', () => {
    const mark = (v: string, t: number) => item('bookmark', { v }, t);
    expect(joinItem(mark('a', 5), mark('b', 4)).data).toEqual({ v: 'a' });
    expect(joinItem(mark('a', 4), mark('b', 5)).data).toEqual({ v: 'b' });
    expect(joinItem(undefined, mark('b', 5)).data).toEqual({ v: 'b' });
    const good: LessonRecord = { openedAt: at(0), lastAt: at(0), checks: {} };
    expect(joinItem(item(LESSON_KIND, good, 1), item(LESSON_KIND, { broken: true }, 9)).data).toEqual(good);
  });
});

// Several devices change records without knowing of each other; every device sends what it has when it is newer than the
// account's, and joins what it receives. In the end all have the same record, with every answer in it.
describe('several devices', () => {
  const GRADES: Grade[] = ['again', 'hard', 'good'];
  it('300 random histories end with one record that has everything', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rng = new Rng(`merge-${seed}`);
      const kind = rng.pick([LESSON_KIND, CARD_KIND]);
      const n = rng.int(2, 3);
      const here: (PersonalItem | undefined)[] = Array.from({ length: n }, () => undefined);
      const known: number[] = here.map(() => -1); // the account's updatedAt each device knows
      let account: PersonalItem | undefined;
      let now = at(0);
      const answers = new Set<string>();
      const latest: Record<string, { at: number }> = {};
      const clock = here.map(() => rng.int(-3, 3) * 60_000); // clocks differ
      const change = (d: number) => {
        const t = now + clock[d]!;
        const old = here[d]?.data;
        if (kind === CARD_KIND) {
          const g = rng.pick(GRADES);
          here[d] = item(kind, { reviews: [...readCardReviews(old), { at: t, g }] }, t);
          answers.add(`${t}|${g}`);
          return;
        }
        const r = readLessonRecord(old) ?? { openedAt: t, lastAt: t, checks: {} };
        const q = `q${rng.int(1, 3)}`;
        const c: CheckRecord | undefined = r.checks[q];
        const ok = rng.bool();
        const next: CheckRecord = c
          ? { ...c, tries: c.tries + 1, again: [...(c.again ?? []), { ok, at: t }] }
          : { ok, at: t, tries: 1 };
        const read = {
          ...(rng.bool() ? { place: { part: `s${rng.int(1, 3)}`, at: t } } : {}),
          ...(rng.bool() ? { path: { id: `pth-${rng.int(1, 3)}`, at: t } } : {}),
        };
        here[d] = item(kind, { ...r, ...read, lastAt: Math.max(r.lastAt, t), checks: { ...r.checks, [q]: next } }, t);
        for (const [k, v] of Object.entries(read)) if (t > (latest[k]?.at ?? 0)) latest[k] = v;
        answers.add(`${q}|${t}|${ok}`);
      };
      const sync = (d: number) => {
        for (let i = 0; i < 3; i++) {
          const mine = here[d];
          // a change that is not newer than the known version is not sent (as the mirror compares)
          if (mine && mine.updatedAt > known[d]!) account = mine;
          if (account) {
            here[d] = joinItem(here[d], account);
            known[d] = account.updatedAt;
          }
        }
      };
      for (let step = 0; step < 12; step++) {
        now += rng.int(1, 30) * 3_600_000;
        const d = rng.int(0, n - 1);
        if (rng.int(0, 2) > 0) change(d);
        else sync(d);
      }
      for (let round = 0; round < 3; round++) for (let d = 0; d < n; d++) sync(d);
      const all = here.map((x) => JSON.stringify(x?.data));
      expect(new Set(all).size, `seed ${seed}`).toBe(1);
      const got = new Set<string>();
      const data = here[0]?.data;
      if (kind === CARD_KIND) for (const r of readCardReviews(data)) got.add(`${r.at}|${r.g}`);
      else
        for (const [q, c] of Object.entries(readLessonRecord(data)?.checks ?? {}))
          for (const x of [c, ...(c.again ?? [])]) got.add(`${q}|${x.at}|${x.ok}`);
      expect([...got].sort(), `seed ${seed}`).toEqual([...answers].sort());
      if (kind === LESSON_KIND) {
        const r = readLessonRecord(data);
        expect([r?.place, r?.path], `seed ${seed}`).toEqual([latest.place, latest.path]);
      }
    }
  });
});
