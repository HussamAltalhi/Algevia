// Several devices of one owner: the app's own sync service on each of them, the Worker's own code as the account
// (support/sync-lab.ts; O-09, D-89, docs/cloud/OFFLINE_SYNC.md). First the ways in which the review of Release Z found that
// devices could lose something, then the ordinary course of things, then random histories.
//   SYNC_LAB_HISTORIES=2000 npx vitest run tests/unit/sync-devices.test.ts -t random     many more histories
//   SYNC_LAB_SEED=17 SYNC_LAB_HISTORIES=1 npx vitest run …                               number 17 alone
import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core/rng.ts';
import type { LessonRecord } from '../../src/learn/records.ts';
import type { PersonalItem } from '../../src/learning/store.ts';
import type { LearningSession } from '../../src/learning/types.ts';
import {
  accountItem,
  accountPuzzle,
  accountResult,
  accountSetting,
  ALL,
  answer,
  board,
  bookmark,
  checksOf,
  DAY,
  end,
  FAVOURITE,
  favourites,
  finish,
  firstId,
  foundIn,
  Game,
  gradesOf,
  HOUR,
  item,
  kept,
  MINUTE,
  move,
  newId,
  note,
  open,
  outcome,
  quantity,
  RESULTS,
  SECOND,
  show,
  start,
  stored,
  sync,
  textOf,
  twoDevices,
  write,
  type Kind,
  type End,
} from './support/devices.ts';
import {
  EVERYTHING,
  Lab,
  PageClosed,
  turns,
  until,
  type Consents,
  type Device,
  type Fault,
  type Page,
} from './support/sync-lab.ts';

// ================================================================== what could be lost

describe('learning progress of two devices is joined, whichever comes first', () => {
  it.each<[string, (lab: Lab, b: Page) => Promise<unknown>, string[]]>([
    [
      'the lesson was opened here before the first sync',
      async (_, b) => b.do((app) => app.records.openedLesson('L1')),
      ['q1', 'q2', 'q3'],
    ],
    ['another question was answered here', async (_, b) => answer(b, 'L1', 'q4'), ['q1', 'q2', 'q3', 'q4']],
    [
      'the category is turned on for the first time, with records of its own',
      async (lab, b) => {
        await b.do((app) => app.sync.setCategory('learning', false));
        await answer(b, 'L1', 'q4');
        lab.sleep(MINUTE);
        await b.do((app) => app.sync.setCategory('learning', true));
      },
      ['q1', 'q2', 'q3', 'q4'],
    ],
  ])('%s', async (_, before, expected) => {
    const { lab, a, b } = await twoDevices();
    for (const q of ['q1', 'q2', 'q3']) await answer(a, 'L1', q);
    await a.sync();
    lab.sleep(20 * HOUR);
    await before(lab, b);
    // the first device never comes back
    await b.sync();
    const [account, here] = [await accountItem(lab, 'lesson:L1'), await item(b, 'lesson:L1')];
    expect({ account: checksOf(account), here: checksOf(here) }).toEqual({ account: expected, here: expected });
  });

  it('a device joins the account for the first time with records of its own', async () => {
    const lab = new Lab();
    const a = await lab.device();
    await answer(a, 'L1', 'q1');
    await a.sync();
    lab.sleep(HOUR);
    const b = await lab.device(null);
    await answer(b, 'L1', 'q2');
    await b.turnOn();
    await b.sync();
    const both = ['q1', 'q2'];
    const [account, here] = [await accountItem(lab, 'lesson:L1'), await item(b, 'lesson:L1')];
    expect({ account: checksOf(account), here: checksOf(here) }).toEqual({ account: both, here: both });
  });

  it('synchronisation is turned on again after the sync data was deleted here', async () => {
    const { lab, a, b } = await twoDevices();
    await answer(a, 'L1', 'q1');
    await sync(a, b);
    await b.do((app) => app.sync.deleteHere());
    lab.sleep(HOUR);
    await answer(a, 'L1', 'q2');
    await a.sync();
    await b.turnOn(EVERYTHING, true);
    await sync(b, a);
    const [here, there] = [await item(b, 'lesson:L1'), await item(a, 'lesson:L1')];
    expect({ here: checksOf(here), there: checksOf(there) }).toEqual({ here: ['q1', 'q2'], there: ['q1', 'q2'] });
  });

  it('reviews of the same card on two devices all count', async () => {
    const { lab, a, b } = await twoDevices();
    await a.do((app) => app.records.reviewCard('c1', 'good'));
    lab.sleep(DAY);
    await a.do((app) => app.records.reviewCard('c1', 'hard'));
    await a.sync();
    lab.sleep(HOUR);
    await b.do((app) => app.records.reviewCard('c1', 'again'));
    await b.sync();
    const all = ['good', 'hard', 'again'];
    const [account, here] = [await accountItem(lab, 'card:c1'), await item(b, 'card:c1')];
    expect({ account: gradesOf(account), here: gradesOf(here) }).toEqual({ account: all, here: all });
  });

  it('every change names the revision it continues', async () => {
    const { lab, a, b } = await twoDevices();
    await answer(a, 'L1', 'q1');
    await a.sync();
    lab.sleep(MINUTE);
    await answer(a, 'L1', 'q2');
    await sync(a, b);
    lab.sleep(MINUTE);
    await answer(b, 'L1', 'q3');
    await b.sync();
    const sent = lab.account.sent.filter((s) => s.entity === 'learning_item');
    expect(sent.map((s) => [s.device, s.status, s.base_rev])).toEqual([
      ['A', 'applied', 0],
      ['A', 'applied', sent[0]?.rev],
      ['B', 'applied', sent[1]?.rev],
    ]);
  });

  it('the account decides by that revision, not by the clocks', async () => {
    const lab = new Lab();
    const [one, two] = [newId(), newId()];
    const send = async (device: string, op: 'upsert' | 'delete', base_rev: number, age = 0) => {
      const at = lab.now - age;
      const data = {
        item: { id: 'lesson:L1', kind: 'lesson', updatedAt: at, data: { openedAt: at, lastAt: at, checks: {} } },
      };
      const change = { id: newId(), entity: 'learning_item', op, changed_at: at, base_rev, data };
      return (await lab.account.push(device, [change]))[0]!;
    };
    const first = await send(one, 'upsert', 0, HOUR);
    const got = {
      first: first.status,
      'a later clock that does not know the row': (await send(two, 'upsert', 0)).status,
      'an earlier clock that knows it': (await send(two, 'upsert', first.rev!, 10 * HOUR)).status,
      'a later clock that knows an older one': (await send(one, 'upsert', first.rev!)).status,
    };
    // a deletion by a device that does not know the row, and a row that is deleted: the later change stands
    const early = (await send(one, 'delete', 0, 20 * HOUR)).status;
    lab.sleep(DAY);
    const late = (await send(one, 'delete', 0)).status;
    const older = (await send(two, 'upsert', 0, HOUR)).status;
    lab.sleep(DAY);
    const back = await send(two, 'upsert', 0);
    // two devices at the same moment: the second one is told of the first, although its clock is later
    const known = back.rev!;
    const together = await Promise.all([send(one, 'upsert', known, MINUTE), send(two, 'upsert', known)]);
    expect({
      ...got,
      deletions: [early, late],
      'over a deletion': [older, back.status],
      'at the same moment': together.map((r) => r.status),
    }).toEqual({
      first: 'applied',
      'a later clock that does not know the row': 'superseded',
      'an earlier clock that knows it': 'applied',
      'a later clock that knows an older one': 'superseded',
      deletions: ['superseded', 'applied'],
      'over a deletion': ['superseded', 'applied'],
      'at the same moment': ['applied', 'superseded'],
    });
  });
});

describe('one puzzle that ends on two devices keeps the better end everywhere', () => {
  /** Neither device knows of the other's end; A synchronises first. By the clocks A ends it an hour earlier or later than B. */
  async function bothEnd(kind: Kind, onA: End, onB: End, clocks: 'earlier' | 'later', together = false) {
    const { lab, a, b } = await twoDevices();
    const id = await start(a, kind);
    await sync(a, b);
    a.device.online = b.device.online = false;
    const ends = [() => finish(a, id, onA), () => finish(b, id, onB)];
    for (const f of clocks === 'earlier' ? ends : ends.reverse()) {
      await f();
      lab.sleep(HOUR);
    }
    a.device.online = b.device.online = true;
    if (together) await Promise.all(atOneMoment(a, b).map((page) => page.sync()));
    await sync(a, b, a, b);
    const result = await accountResult(lab, id);
    // once: a device has one session of the puzzle, and nothing of it is still unfinished in the account
    const onDevice = async (page: Page) => {
      const all = await page.do((app) => app.store.listSessions());
      return all
        .filter((s) => s.id === id || s.repeatOf === id)
        .map(outcome)
        .join();
    };
    return [await onDevice(a), await onDevice(b), result && outcome(result), await accountPuzzle(lab, id)];
  }
  /** The first requests with a result reach the account at the same moment. */
  function atOneMoment(...pages: Page[]): Page[] {
    let [waiting, go] = [pages.length, () => {}];
    const all = new Promise<void>((r) => (go = r));
    for (const { device } of pages)
      device.network = async (path, body) => {
        if (!path.endsWith('/push') || !body!.includes('"practice_session"')) return;
        device.network = null;
        if (--waiting === 0) go();
        await Promise.race([all, turns(2000)]); // (at some time, if the other one never comes)
      };
    return pages;
  }
  const everywhere = (better: End) => [better, better, better, undefined];
  const CLOCKS = ['earlier', 'later'] as const;

  it.each<[End, End, Kind]>([
    ['ended', 'solved', 'futoshiki'],
    ['ended', 'solved', 'numsearch'],
    ['discarded', 'solved', 'futoshiki'],
    ['discarded', 'solved', 'numsearch'],
    ['shown', 'solved', 'futoshiki'],
    ['stopped', 'solved', 'mental'],
    ['ended', 'shown', 'futoshiki'],
    ['ended', 'stopped', 'mental'],
    ['discarded', 'shown', 'futoshiki'],
    ['discarded', 'ended', 'futoshiki'],
  ])('%s on A, then B arrives with %s (%s)', async (worse, better, kind) => {
    const got = [];
    for (const clocks of CLOCKS) got.push(await bothEnd(kind, worse, better, clocks));
    expect(got, 'on A, on B, in the account').toEqual([everywhere(better), everywhere(better)]);
  });
  it.each<[End, End, Kind]>([
    ['solved', 'ended', 'futoshiki'],
    ['solved', 'discarded', 'numsearch'],
    ['solved', 'shown', 'futoshiki'],
    ['shown', 'ended', 'futoshiki'],
    ['ended', 'discarded', 'futoshiki'],
  ])('%s on A, then B arrives with %s (%s): nothing changes', async (better, worse, kind) => {
    const got = [];
    for (const clocks of CLOCKS) got.push(await bothEnd(kind, better, worse, clocks));
    expect(got, 'on A, on B, in the account').toEqual([everywhere(better), everywhere(better)]);
  });

  it('both ends arrive at the same moment', async () => {
    const got = [];
    for (const clocks of CLOCKS)
      for (const [onA, onB] of [['ended', 'solved'] as const, ['solved', 'ended'] as const])
        got.push(await bothEnd('futoshiki', onA, onB, clocks, true));
    expect(got, 'on A, on B, in the account').toEqual(got.map(() => everywhere('solved')));
  });

  it.each<[string, End]>([
    ['restarts it: solving it counts', 'ended'],
    ['solves it: one result stands on both', 'solved'],
  ])('it is open here while the other device %s', async (_, elsewhere) => {
    const { lab, a, b } = await twoDevices();
    const id = await start(a);
    await sync(a, b);
    const game = await open(b, id);
    await b.do(() => game.move(3));
    lab.sleep(MINUTE);
    await finish(a, id, elsewhere);
    await sync(a, b);
    expect(b.app.puzzlesync.puzzleSync()?.info.get(id)?.state).toBe('ended');
    lab.sleep(MINUTE);
    await b.do(() => game.move('all'));
    await sync(b, a, b);
    const account = show(await accountResult(lab, id));
    expect(account).toContain('solved');
    expect([await board(a, id), await board(b, id)]).toEqual([account, account]);
  });
});

describe('puzzles that version 3.5.1 had copied with the results', () => {
  /** What the older version left behind: its unfinished session went to the account and to B like a result, without the
   *  play record. Then both devices are updated. */
  async function copied(kind: Kind) {
    const { lab, a, b } = await twoDevices({ ...EVERYTHING, puzzles: false });
    const id = await start(a, kind);
    const { session } = (await stored(a, id))!;
    const device = await a.do((app) => app.local.deviceId());
    await lab.account.push(device, [
      { id: newId(), entity: 'practice_session', op: 'upsert', changed_at: lab.now, data: { session } },
    ]);
    await write(b, 'n1', 'a note'); // (so that B has a database of results)
    await sync(a, b);
    b.device.rows(RESULTS, 'sessions').set(id, structuredClone(session));
    lab.sleep(HOUR);
    return { a, b, id };
  }
  const puzzlesOn = async (...pages: Page[]) => {
    for (const page of pages) await page.do((app) => app.sync.setCategory('puzzles', true));
    await sync(...pages);
  };
  const canContinue = (page: Page) =>
    page.do(async (app) => {
      const { unfinishedSessions } = app.continuity;
      return unfinishedSessions(await app.store.listSessions(), 5, await app.store.listPlayIds()).map(
        (u) => u.session.id,
      );
    });

  it('a copy that cannot be continued makes room for the puzzle of the account', async () => {
    const { a, b, id } = await copied('numsearch');
    await puzzlesOn(a, b, a);
    expect({ canContinue: await canContinue(b), kept: await kept(b) }).toEqual({ canContinue: [id], kept: [] });
    await move(a, id, 3);
    await sync(a, b);
    expect(await board(b, id)).toBe('active [1,2,3] 120 s');
    await move(a, id, 'all');
    await sync(a, b);
    expect({ b: await end(b, id), kept: await kept(b) }).toEqual({ b: 'solved', kept: [] });
  });
  it('such a copy is not a version to keep when the puzzle was solved meanwhile', async () => {
    const { a, b, id } = await copied('numsearch');
    await puzzlesOn(a);
    await move(a, id, 'all');
    await a.sync();
    await puzzlesOn(b);
    expect({ b: await end(b, id), kept: await kept(b) }).toEqual({ b: 'solved', kept: [] });
  });
  it('the time of a copy is counted once', async () => {
    const { a, b, id } = await copied('futoshiki');
    await puzzlesOn(a, b, a);
    expect([await board(a, id), await board(b, id)]).toEqual(['active [1,2] 60 s', 'active [1,2] 60 s']);
    await move(a, id, 3);
    await sync(a, b, a);
    expect([await board(a, id), await board(b, id)]).toEqual(['active [1,2,3] 120 s', 'active [1,2,3] 120 s']);
  });
});

describe('what arrived but could not be stored yet', () => {
  const [LESSONS, SOLVED] = [12, 4];
  /** An account with lessons (two answers each) and solved puzzles. */
  async function filled() {
    const lab = new Lab();
    const a = await lab.device();
    for (let i = 0; i < LESSONS; i++) for (const q of ['q1', 'q2']) await answer(a, `L${i}`, q);
    for (let i = 0; i < SOLVED; i++) await move(a, await start(a), 'all');
    await a.sync();
    return lab;
  }
  const have = (page: Page) =>
    page.do(async (app) => ({
      lessons: (await app.store.listItems('lesson')).length,
      results: (await app.store.listSessions()).length,
      state: app.sync.getStatus().state,
    }));
  const complete = { lessons: LESSONS, results: SOLVED, state: 'synced' };

  it('the page is closed during the first download: a later cycle completes it', async () => {
    const lab = await filled();
    const download = async (steps: number) => {
      let page = await lab.device(null);
      const before = page.steps;
      page.closeAfter(steps);
      await page.turnOn().catch((e: unknown) => expect(e).toBeInstanceOf(PageClosed));
      const all = page.steps - before;
      if (page.closed) page = await page.device.open();
      // closed before synchronisation was turned on at all: the owner does it again
      if (page.status().state === 'local_only') await page.turnOn();
      await page.sync();
      return { all, got: await have(page) };
    };
    const { all } = await download(Infinity);
    const wrong = [];
    for (let percent = 4; percent < 100; percent += 4) {
      const { got } = await download(Math.floor((all * percent) / 100));
      if (JSON.stringify(got) !== JSON.stringify(complete)) wrong.push([`closed after ${percent} % of the work`, got]);
    }
    expect(wrong).toEqual([]);
  });

  it('the storage is full: it says so, still sends, and completes the download later', async () => {
    const lab = await filled();
    let b = await lab.device(null);
    b.device.full = (database) => database === RESULTS;
    await b.turnOn();
    for (const n of [20, 30]) {
      await quantity(b, n);
      expect(await b.sync()).toMatchObject({ state: 'error', error: 'storage_quota' });
      expect(await accountSetting(lab, 'defaultQuantity'), 'what waits to be sent').toBe(n);
    }
    b.device.full = null;
    await b.sync();
    expect(await have(b)).toEqual(complete);
    b = await b.reopen();
    expect(await have(b), 'after the page was opened again').toEqual(complete);
  });

  it('a lesson that is not stored yet is never sent over the one of the account', async () => {
    const lab = await filled();
    let b = await lab.device(null);
    b.device.full = (database) => database === RESULTS;
    await b.turnOn();
    await b.sync();
    b.device.full = null;
    b.device.online = false;
    b = await b.reopen();
    lab.sleep(HOUR);
    const lessons = Array.from({ length: LESSONS }, (_, i) => `L${i}`);
    for (const l of lessons) await b.do((app) => app.records.openedLesson(l));
    b.device.online = true;
    await b.sync();
    const got = [];
    for (const l of lessons)
      got.push([l, checksOf(await accountItem(lab, `lesson:${l}`)), checksOf(await item(b, `lesson:${l}`))]);
    expect(got, 'lesson, in the account, here').toEqual(lessons.map((l) => [l, ['q1', 'q2'], ['q1', 'q2']]));
  });
});

describe('a listing of the account that takes several pages', () => {
  it.each<[string, Consents | null, (b: Page) => Promise<unknown>]>([
    ['the first download', null, (b) => b.turnOn()],
    [
      'a category is turned on',
      { ...EVERYTHING, items: false },
      (b) => b.do((app) => app.sync.setCategory('items', true)),
    ],
  ])('%s: what another device deletes or changes meanwhile', async (_, before, list) => {
    const lab = new Lab();
    const a = await lab.device();
    // first the rows this is about, then 45 results: a page holds twenty
    const [result, discarded, deleted, continued] = [await start(a), await start(a), await start(a), await start(a)];
    await move(a, result, 'all');
    await write(a, 'n1', 'deleted soon');
    await write(a, 'n2', 'changed soon');
    await bookmark(a, true);
    await favourites(a, [FAVOURITE]);
    await a.sync();
    for (let i = 0; i < 45; i++) await finish(a, await start(a), 'shown');
    await a.sync();
    const b = await lab.device(before);
    lab.sleep(HOUR);
    let pages = 0;
    b.device.network = async (path) => {
      // when the second page is asked for, the first one has arrived
      if (!path.endsWith('/changes') || ++pages !== 2) return;
      await a.do((app) => app.store.deleteSession(result));
      await a.do((app) => app.store.deleteSession(deleted));
      await a.do((app) => app.store.deleteItem('note:n1'));
      await finish(a, discarded, 'discarded');
      await bookmark(a, false);
      await favourites(a, []);
      await a.sync();
      // these rows come after the deletions, and the listing ends with them
      await write(a, 'n2', 'changed');
      await move(a, continued, 3);
      await a.sync();
    };
    await list(b);
    b.device.network = null;
    expect(pages).toBeGreaterThan(2);
    await b.sync();
    expect({
      result: await board(b, result),
      'unfinished puzzles': [await end(b, discarded), await end(b, deleted), await board(b, continued)],
      notes: [await textOf(b, 'n1'), await textOf(b, 'n2')],
      bookmark: !!(await item(b, 'bookmark:lesson:L1')),
      favourites: b.app.settings.getFavorites(),
      state: b.status().state,
    }).toEqual({
      result: 'none',
      'unfinished puzzles': ['discarded', 'none', 'active [1,2,3] 120 s'],
      notes: [undefined, 'changed'],
      bookmark: false,
      favourites: [],
      state: 'synced',
    });
  });
});

describe('turning a category on brings back nothing that was deleted elsewhere', () => {
  const have = (page: Page) =>
    page.do(async (app) =>
      [
        ...(await app.store.listSessions()).map(() => 'result'),
        ...(await app.store.listItems()).map((i) => i.kind),
        ...app.settings.getFavorites().map(() => 'favourite'),
      ].sort(),
    );
  const inAccount = async (lab: Lab) =>
    [...(await lab.account.living()).keys()].map((k) => k.split(':')[0]).filter((e) => e !== 'preference');
  const SOME = ['results', 'items', 'learning'] as const;

  it.each<[string, (b: Page) => Promise<unknown>, (b: Page) => Promise<unknown>]>([
    ['another category', () => Promise.resolve(), (b) => b.do((app) => app.sync.setCategory('puzzles', true))],
    [
      'the same categories, after they were off for a while',
      async (b) => {
        for (const c of SOME) await b.do((app) => app.sync.setCategory(c, false));
        await b.sync();
      },
      async (b) => {
        await b.sync();
        for (const c of SOME) await b.do((app) => app.sync.setCategory(c, true));
      },
    ],
    ['another category, after a pause', (b) => b.do((app) => app.sync.pause()), (b) => b.turnOn(EVERYTHING, true)],
  ])('%s', async (_, before, turnOn) => {
    const { lab, a, b } = await twoDevices({ ...EVERYTHING, puzzles: false });
    const id = await start(a);
    await move(a, id, 'all');
    await write(a, 'n1', 'a note');
    await bookmark(a, true);
    await favourites(a, [FAVOURITE]);
    await sync(a, b);
    expect(await have(b)).toEqual(['bookmark', 'favourite', 'note', 'result']);
    await before(b);
    lab.sleep(HOUR);
    await a.do((app) => app.store.deleteSession(id));
    await a.do((app) => app.store.deleteItem('note:n1'));
    await bookmark(a, false);
    await favourites(a, []);
    await a.sync();
    lab.sleep(HOUR);
    // what this device made itself meanwhile stays
    await write(b, 'n2', 'another note');
    await turnOn(b);
    await sync(b, a, b);
    expect({ account: await inAccount(lab), a: await have(a), b: await have(b) }).toEqual({
      account: ['personal_item'],
      a: ['note'],
      b: ['note'],
    });
  });
});

describe('a clock that is behind', () => {
  it.each([
    ['90 seconds', 90 * SECOND],
    ['30 minutes', 30 * MINUTE],
    ['10 hours', 10 * HOUR],
  ])('%s: what is changed on that device arrives, and is not sent for ever', async (_, behind) => {
    const lab = new Lab();
    const a = await lab.device();
    const b = await lab.device(EVERYTHING, -behind);
    await answer(a, 'L1', 'q1');
    await a.do((app) => app.records.reviewCard('c1', 'good'));
    await write(a, 'n1', 'from A');
    await quantity(a, 20);
    await bookmark(a, true);
    await sync(a, b);
    lab.sleep(MINUTE);
    await answer(b, 'L1', 'q2');
    await b.do((app) => app.records.reviewCard('c1', 'hard'));
    await write(b, 'n1', 'from B');
    await quantity(b, 30);
    await bookmark(b, false);
    await sync(b, a, b, a);
    const before = lab.account.sent.length;
    for (let i = 0; i < 3; i++) {
      lab.sleep(5 * MINUTE);
      await sync(a, b);
    }
    expect({
      answers: checksOf(await item(a, 'lesson:L1')),
      reviews: gradesOf(await item(a, 'card:c1')).sort(),
      note: await textOf(a, 'n1'),
      quantity: a.app.settings.getSettings().defaultQuantity,
      bookmark: !!(await item(a, 'bookmark:lesson:L1')),
      'sent again': lab.account.sent.slice(before).map((s) => `${s.device} ${s.key} ${s.status}`),
    }).toEqual({
      answers: ['q1', 'q2'],
      reviews: ['good', 'hard'],
      note: 'from B',
      quantity: 30,
      bookmark: false,
      'sent again': [],
    });
  });
});

describe('a version of a puzzle that was kept', () => {
  it('stays when it is opened while the storage is full', async () => {
    const { lab, a, b: first } = await twoDevices();
    let b = first;
    const id = await start(a);
    await sync(a, b);
    await move(a, id, 3);
    await move(b, id, 4);
    lab.sleep(MINUTE);
    await sync(a, b);
    await b.do((app) => app.puzzlesync.puzzleSync()!.choose(id, 'theirs'));
    expect(await kept(b)).toEqual(['active [1,2,4] 120 s']);
    b.device.full = (database) => database === RESULTS;
    const [opened] = await Promise.allSettled([
      b.do((app) => app.puzzlesync.puzzleSync()!.openKept(app.puzzlesync.puzzleSync()!.kept[0]!.id)),
    ]);
    await b.idle();
    b.device.full = null;
    b = await b.reopen();
    expect({ opened: opened.status, kept: await kept(b) }).toEqual({
      opened: 'rejected',
      kept: ['active [1,2,4] 120 s'],
    });
  });
});

describe('what happens during a cycle', () => {
  it('a category that is turned off is in no later request', async () => {
    const lab = new Lab();
    const a = await lab.device({ ...EVERYTHING, learning: false });
    const at = lab.now;
    const data = { openedAt: at, lastAt: at, checks: {} };
    const lessons = Array.from({ length: 230 }, (_, i) => ({
      id: `lesson:L${i}`,
      kind: 'lesson',
      updatedAt: at,
      data,
    }));
    await a.do((app) => app.store.putItems(lessons));
    let requests = 0;
    let turnedOff: Promise<void> | undefined;
    a.device.network = async (path, body) => {
      if (!path.endsWith('/push') || !body?.includes('"learning_item"')) return;
      requests++;
      if (turnedOff) return;
      // the first batch is under way when the owner changes the choice
      turnedOff = a.start((app) => app.sync.setCategory('learning', false));
      await until(async () => !(await a.start((app) => app.local.getSyncConfig())).learning);
    };
    await a.do((app) => app.sync.setCategory('learning', true));
    await turnedOff;
    await a.idle();
    expect({ requests, consent: a.status().learning }).toEqual({ requests: 1, consent: false });
    a.device.network = null;
    await a.do((app) => app.sync.setCategory('learning', true));
    await a.sync();
    const rows = [...(await lab.account.living()).keys()].filter((k) => k.startsWith('learning_item:'));
    expect(rows, 'when it is turned on again').toHaveLength(lessons.length);
  });

  it('a note that is saved meanwhile is not replaced by the older one that arrives', async () => {
    const { lab, a, b } = await twoDevices();
    await write(a, 'n1', 'first');
    await sync(a, b);
    lab.sleep(MINUTE);
    await write(a, 'n1', 'from A');
    await a.sync();
    lab.sleep(MINUTE);
    b.device.network = async (path) => {
      if (!path.endsWith('/changes')) return;
      b.device.network = null;
      await b.start((app) => app.store.putItem(note('n1', 'from B')));
    };
    await b.sync();
    expect(await textOf(b, 'n1')).toBe('from B');
    await sync(b, a);
    expect([await textOf(a, 'n1'), await textOf(b, 'n1')]).toEqual(['from B', 'from B']);
  });

  it('what is deleted meanwhile is deleted everywhere, even if the page is closed before the cycle ends', async () => {
    const { lab, a, b } = await twoDevices();
    await write(a, 'n1', 'a note');
    const [unfinished, solved] = [await start(a), await start(a)];
    await move(a, solved, 'all');
    await sync(a, b);
    lab.sleep(HOUR);
    b.device.network = async () => {
      b.device.network = null;
      await b.start(({ store }) =>
        Promise.all([store.deleteItem('note:n1'), store.deleteSession(unfinished), store.deleteSession(solved)]),
      );
      // the request is still on its way a moment later, when the page is closed
      await turns(100);
      b.close();
    };
    await expect(b.sync()).rejects.toThrow(PageClosed);
    const again = await b.device.open();
    const left = async (page: Page) => [
      await textOf(page, 'n1'),
      await board(page, unfinished),
      await board(page, solved),
    ];
    const none = [undefined, 'none', 'none'];
    expect(await left(again), 'here, right afterwards').toEqual(none);
    await sync(again, a);
    const account = [
      await accountItem(lab, 'note:n1'),
      show(await accountPuzzle(lab, unfinished)),
      show(await accountResult(lab, solved)),
    ];
    expect({ account, there: await left(a) }).toEqual({ account: none, there: none });
  });

  it('synchronisation that is paused meanwhile is shown as paused', async () => {
    const { b } = await twoDevices();
    b.device.network = async (path) => {
      if (!path.endsWith('/changes')) return;
      b.device.network = null;
      await Promise.race([b.start((app) => app.sync.pause()), turns(100)]);
    };
    await b.sync();
    expect(b.status().state).toBe('paused');
  });
});

describe('one puzzle that cannot be processed', () => {
  it('the storage refuses it: the others arrive, and what waits is sent', async () => {
    const { lab, a, b } = await twoDevices();
    const [one, two] = [await start(a), await start(a, 'numsearch')];
    await a.sync();
    b.device.full = (database, rows) => database === RESULTS && rows.some((r) => (r as { id: string }).id === one);
    await b.sync();
    await quantity(b, 7);
    await b.sync();
    expect({ other: await board(b, two), quantity: await accountSetting(lab, 'defaultQuantity') }).toEqual({
      other: 'active [1,2] 60 s',
      quantity: 7,
    });
    b.device.full = null;
    await b.sync();
    expect([await board(b, one), b.status().state]).toEqual(['active [1,2] 60 s', 'synced']);
  });

  it('a damaged session without items: the others are still sent', async () => {
    const { lab, a } = await twoDevices();
    const [one, two] = [await start(a), await start(a)];
    await a.sync();
    const sessions = a.device.rows<LearningSession>(RESULTS, 'sessions');
    sessions.set(one, { ...sessions.get(one)!, status: 'completed', items: [] });
    await move(a, two, 3);
    await answer(a, 'L1', 'q1');
    await a.sync();
    const [puzzle, lesson] = [await accountPuzzle(lab, two), await accountItem(lab, 'lesson:L1')];
    expect({ puzzle: show(puzzle), answers: checksOf(lesson) }).toEqual({
      puzzle: 'active [1,2,3] 120 s',
      answers: ['q1'],
    });
  });
});

describe('an older version of the app that is still open in another tab', () => {
  /** Opens the database as version 3.5.1 did. */
  async function olderTab(device: Device): Promise<{ page: Page; db: IDBDatabase }> {
    const page = device.blank();
    const db = await page.start(
      () =>
        new Promise<IDBDatabase>((resolve, reject) => {
          const r = indexedDB.open('algevia-personal', 3);
          r.onupgradeneeded = () => {
            r.result.createObjectStore('records', { keyPath: 'id' });
            r.result.createObjectStore('outbox', { keyPath: 'seq' }).createIndex('record', 'record_id');
            r.result.createObjectStore('attention', { keyPath: 'id' });
            r.result.createObjectStore('meta');
          };
          r.onsuccess = () => {
            r.result.onversionchange = () => r.result.close();
            resolve(r.result);
          };
          r.onerror = () => reject(r.error!);
        }),
    );
    return { page, db };
  }

  it('its database is upgraded to version 4 and its connection closed', async () => {
    const lab = new Lab();
    const a = await lab.device(null);
    const { page, db } = await olderTab(a.device);
    const id = newId();
    await page.start(() => a.app.idb.req(db.transaction('meta', 'readwrite').objectStore('meta').put(id, 'device_id')));
    await a.turnOn();
    const version = (await a.do(() => indexedDB.databases())).find((d) => d.name === 'algevia-personal')?.version;
    expect({ version, device: await a.do((app) => app.local.deviceId()) }).toEqual({ version: 4, device: id });
    await expect(page.start(() => db.transaction('meta'))).rejects.toThrow('closed');
  });

  it('it cannot move the checkpoint past rows that it does not know', async () => {
    const { lab, a, b } = await twoDevices();
    const id = await start(a);
    await answer(a, 'L1', 'q1');
    await a.sync();
    await write(a, 'n1', 'a row that it knows');
    await a.sync();
    // one cycle of the older version: it asks for the rows it knows, and stores how far it has read
    const olderCycle = async () => {
      const { page, db } = await olderTab(b.device);
      const { req } = b.app.idb;
      await page.start(async () => {
        const since = await req<number>(db.transaction('meta').objectStore('meta').get('checkpoint'));
        const { next } = (await (await fetch(`https://account/v1/sync/changes?since=${since}&limit=200`)).json()) as {
          next: number;
        };
        await req(db.transaction('meta', 'readwrite').objectStore('meta').put(next, 'checkpoint'));
      });
    };
    await olderCycle().catch((e: DOMException) => expect(e.name).toBe('VersionError'));
    await b.idle();
    lab.sleep(HOUR);
    await b.sync();
    expect({
      puzzle: await board(b, id),
      answers: checksOf(await item(b, 'lesson:L1')),
      state: b.status().state,
    }).toEqual({ puzzle: 'active [1,2] 60 s', answers: ['q1'], state: 'synced' });
  });
});

describe('a time in the future does not keep the app busy', () => {
  const AHEAD = 40 * DAY;
  /** Plays on for ten minutes, and returns how many requests that took and what the account has then. */
  async function tenMinutes(lab: Lab, page: Page, id: string) {
    const game = await open(page, id);
    await page.do(() => game.move(3));
    const before = lab.account.requests;
    await lab.elapse(10 * MINUTE, 200);
    const requests = lab.account.requests - before;
    await page.do(() => game.leave());
    await lab.elapse(MINUTE, 200);
    return { requests, account: show(await accountPuzzle(lab, id)) };
  }
  it('a puzzle of a device whose clock is 40 days ahead', async () => {
    const lab = new Lab();
    const a = await lab.device(EVERYTHING, AHEAD);
    const b = await lab.device();
    const id = await start(a);
    await a.sync();
    a.close();
    await b.sync();
    const { requests, account } = await tenMinutes(lab, b, id);
    expect(account).toBe('active [1,2,3] 120 s');
    expect(requests).toBeLessThan(20);
  });
  it('a clock that was 40 days ahead and is right again', async () => {
    const lab = new Lab();
    const b = await lab.device();
    b.device.skew = AHEAD;
    const id = await start(b);
    await b.sync();
    b.device.skew = 0;
    const { requests, account } = await tenMinutes(lab, b, id);
    expect(account).toBe('active [1,2,3] 120 s');
    expect(requests).toBeLessThan(20);
  });
});

// ================================================================== the ordinary course of things

describe('the ordinary course of things', () => {
  it.each<[Kind]>([['futoshiki'], ['numsearch'], ['mental']])('a puzzle goes to and fro (%s)', async (kind) => {
    const { lab, a, b } = await twoDevices();
    const id = await start(a, kind);
    lab.sleep(5 * MINUTE);
    await sync(a, b);
    expect(await board(b, id)).toBe('active [1,2] 60 s');
    await move(b, id, 3);
    lab.sleep(5 * MINUTE);
    await sync(b, a);
    expect(await board(a, id)).toBe('active [1,2,3] 120 s');
    await move(a, id, 'all');
    await sync(a, b);
    expect([await end(a, id), await end(b, id)]).toEqual(['solved', 'solved']);
    const before = lab.account.sent.length;
    await sync(a, b);
    expect(lab.account.sent.slice(before)).toEqual([]);
    expect([await kept(a), await kept(b)]).toEqual([[], []]);
  });

  it('both devices went on: the owner chooses, and the other version is kept', async () => {
    for (const which of ['mine', 'theirs'] as const) {
      const { a, b } = await twoDevices();
      const id = await start(a);
      await sync(a, b);
      await move(a, id, 3);
      await move(b, id, 4);
      await sync(a, b);
      expect([a.status().state, b.app.puzzlesync.puzzleSync()?.info.get(id)?.state]).toEqual(['synced', 'conflict']);
      await b.do((app) => app.puzzlesync.puzzleSync()!.choose(id, which));
      await sync(b, a);
      const [own, other] = ['active [1,2,4] 120 s', 'active [1,2,3] 120 s'];
      const [chosen, rest] = which === 'mine' ? [own, other] : [other, own];
      expect([await board(a, id), await board(b, id), await kept(b)]).toEqual([chosen, chosen, [rest]]);
      // opened again it is an attempt of its own
      const again = await b.do((app) =>
        app.puzzlesync.puzzleSync()!.openKept(app.puzzlesync.puzzleSync()!.kept[0]!.id),
      );
      await sync(b, a);
      expect([await board(a, again!.id), await kept(b), again!.repeatOf]).toEqual([rest, [], id]);
    }
  });

  it('nothing leaves a device before it is turned on, and then only what the owner chose', async () => {
    const lab = new Lab();
    const a = await lab.device(null);
    const work = async () => {
      await move(a, await start(a), 'all');
      await start(a);
      await write(a, 'n1', 'a note');
      await answer(a, 'L1', 'q1');
    };
    await work();
    await lab.elapse(10 * MINUTE);
    expect([lab.account.requests, a.status().state]).toEqual([0, 'local_only']);
    const entities = {
      results: 'practice_session',
      items: 'personal_item',
      puzzles: 'puzzle_snapshot',
      learning: 'learning_item',
    };
    const none = { results: false, items: false, puzzles: false, learning: false };
    const arrived = async () =>
      [...new Set([...(await lab.account.living()).keys()].map((k) => k.split(':')[0]!))].filter(
        (e) => e !== 'preference',
      );
    await a.turnOn(none);
    await work();
    await a.sync();
    expect([await arrived(), a.status().state]).toEqual([[], 'synced']);
    for (const c of ['results', 'items', 'puzzles', 'learning'] as const) {
      const before = await arrived();
      await a.do((app) => app.sync.setCategory(c, true));
      expect(await arrived()).toEqual(expect.arrayContaining([...before, entities[c]]));
      expect(await arrived()).toHaveLength(before.length + 1);
    }
  });

  it('requests and answers that are lost', async () => {
    for (const lost of ['request', 'answer'] as const) {
      const { lab, a, b } = await twoDevices();
      const id = await start(a);
      await write(a, 'n1', 'a note');
      a.device.network = () => lost;
      expect((await a.sync()).state).toBe('offline');
      await move(a, id, 3);
      expect((await a.sync()).state).toBe('offline');
      a.device.network = null;
      // the app tries again by itself
      await lab.elapse(HOUR);
      await b.sync();
      expect([a.status().state, a.status().pending, await board(b, id), await textOf(b, 'n1')]).toEqual([
        'synced',
        0,
        'active [1,2,3] 120 s',
        'a note',
      ]);
      expect([await board(a, id), a.app.puzzlesync.puzzleSync()?.info.get(id)?.state]).toEqual([
        'active [1,2,3] 120 s',
        'synced',
      ]);
    }
  });

  it('two tabs of one device', async () => {
    const { lab, a, b } = await twoDevices();
    const tab = await a.device.open();
    const id = await start(a);
    const game = await open(a, id);
    await a.do(() => game.move(3));
    await answer(tab, 'L1', 'q1');
    await quantity(tab, 20);
    lab.sleep(3 * MINUTE);
    await Promise.all([a.sync(), tab.sync()]);
    expect([a.status().state, tab.status().state]).toEqual(['synced', 'synced']);
    await sync(b);
    expect([await board(b, id), checksOf(await item(b, 'lesson:L1'))]).toEqual(['active [1,2,3] 120 s', ['q1']]);
    // B goes on; the board that A shows is not replaced, whichever tab synchronises
    await move(b, id, 4);
    lab.sleep(MINUTE);
    await sync(b, tab);
    expect([await board(a, id), a.app.puzzlesync.puzzleSync()?.info.get(id)?.state]).toEqual([
      'active [1,2,3] 120 s',
      'newer',
    ]);
    await a.do(() => game.leave());
    await sync(tab);
    expect([await board(a, id), a.app.settings.getSettings().defaultQuantity]).toEqual(['active [1,2,3,4] 180 s', 20]);
  });

  it('settings, favourites, notes, bookmarks and results: changes and deletions arrive', async () => {
    const { lab, a, b } = await twoDevices();
    const id = await start(a);
    await move(a, id, 'all');
    await write(a, 'n1', 'one');
    await bookmark(a, true);
    await favourites(a, [FAVOURITE]);
    await quantity(a, 20);
    await sync(a, b);
    const have = async (page: Page) => ({
      result: await end(page, id),
      note: await textOf(page, 'n1'),
      bookmark: !!(await item(page, 'bookmark:lesson:L1')),
      favourites: page.app.settings.getFavorites().map((f) => f.id),
      quantity: page.app.settings.getSettings().defaultQuantity,
    });
    const first = { result: 'solved', note: 'one', bookmark: true, favourites: [FAVOURITE.id], quantity: 20 };
    expect(await have(b)).toEqual(first);
    lab.sleep(MINUTE);
    await b.do((app) => app.store.deleteSession(id));
    await b.do((app) => app.store.deleteItem('note:n1'));
    await bookmark(b, false);
    await favourites(b, []);
    await quantity(b, 30);
    await sync(b, a);
    const second = { result: 'none', note: undefined, bookmark: false, favourites: [], quantity: 30 };
    expect([await have(a), await have(b)]).toEqual([second, second]);
  });

  it('the app synchronises by itself', async () => {
    const { lab, a, b } = await twoDevices();
    const id = await start(a);
    const game = await open(a, id);
    await a.do(() => game.move(3));
    await answer(a, 'L1', 'q1');
    // while a puzzle is played its state is sent every two minutes; the other device looks every five
    await lab.elapse(8 * MINUTE);
    expect([await board(b, id), checksOf(await item(b, 'lesson:L1'))]).toEqual(['active [1,2,3] 120 s', ['q1']]);
    await a.do(() => game.move(4));
    await a.do(() => game.leave());
    await lab.elapse(30 * SECOND);
    expect(foundIn((await accountPuzzle(lab, id))!)).toEqual([1, 2, 3, 4]);
  });

  it('the sync data of a device is deleted, and synchronisation turned on again', async () => {
    const { lab, a, b } = await twoDevices();
    const id = await start(a);
    await sync(a, b);
    await move(b, id, 3);
    await sync(b, a);
    await b.do((app) => app.sync.deleteHere());
    expect([b.status().state, await board(b, id)]).toEqual(['local_only', 'active [1,2,3] 120 s']);
    lab.sleep(HOUR);
    await a.sync();
    await b.turnOn(EVERYTHING, true);
    // nobody is asked, and no time is counted twice
    await move(b, id, 4);
    await sync(b, a);
    expect([await board(a, id), await board(b, id), await kept(b)]).toEqual([
      'active [1,2,3,4] 180 s',
      'active [1,2,3,4] 180 s',
      [],
    ]);
  });

  it('signed out: everything waits here, and is sent after the next sign-in', async () => {
    const { lab, a, b } = await twoDevices();
    await a.signIn(false);
    const id = await start(a);
    await answer(a, 'L1', 'q1');
    expect((await a.sync()).state).toBe('auth_required');
    expect(await accountPuzzle(lab, id)).toBeUndefined();
    await a.signIn(true);
    await lab.elapse(MINUTE);
    await b.sync();
    expect([a.status().state, await board(b, id), checksOf(await item(b, 'lesson:L1'))]).toEqual([
      'synced',
      'active [1,2] 60 s',
      ['q1'],
    ]);
  });
});

// ================================================================== random histories

/** How many histories of each sort are played (about five in a second), and the number of the first one. */
const HISTORIES = Number(process.env.SYNC_LAB_HISTORIES ?? 20);
const FIRST = Number(process.env.SYNC_LAB_SEED ?? 1);
const GROUP = 10;

interface Tab {
  name: string;
  page: Page;
  /** the puzzles that this tab shows */
  games: Map<string, Game>;
  /** the storage was full while it was open */
  stale?: boolean;
}
/** The better end has the higher number; an unfinished, discarded or deleted puzzle has none. */
const RANK = { solved: 3, shown: 2, stopped: 2, ended: 1, discarded: 0, active: 0 };
/** What a record says. For a question of a lesson: all answers, whichever of them is the first by the clocks. */
const facts = ({ kind, data }: PersonalItem): string => {
  if (kind !== 'lesson') return content(data);
  const { checks, ...rest } = data as LessonRecord;
  const answers = Object.entries(checks).map(([q, { ok, at, tries, again }]) => ({
    q,
    tries,
    all: [{ ok, at }, ...(again ?? [])],
  }));
  return content({ ...rest, answers });
};
/** The same text for the same content, whatever the order of its fields and entries. */
const content = (x: unknown): string => {
  if (Array.isArray(x)) return `[${x.map(content).sort().join()}]`;
  if (typeof x !== 'object' || x === null) return JSON.stringify(x);
  return `{${Object.entries(x)
    .map(([k, v]) => `${k}: ${content(v)}`)
    .sort()
    .join()}}`;
};

/**
 * One random history of two or three devices, one of them perhaps with a second tab. `rough`: also everything that can go
 * wrong, and everything that can be synchronised. In the end every device is online and has synchronised a few times. Then
 * no progress is lost, every puzzle has its best end everywhere, all devices and the account hold the same, and nothing is
 * sent any more. The result: what is wrong, followed by what happened.
 */
async function history(seed: number, rough: boolean): Promise<string[]> {
  firstId();
  const rng = new Rng(`history ${seed}`);
  const lab = new Lab(`history ${seed}`);
  const trace: string[] = [];
  const say = (tab: Tab, what: string) =>
    trace.push(`${new Date(lab.now).toISOString().slice(5, 19)} ${tab.name}: ${what}`);
  const tabs: Tab[] = [];
  const clocks = rough ? [0, rng.int(-300, 240) * SECOND, -rng.int(1, 900) * MINUTE] : [0, rng.int(-240, 240) * SECOND];
  for (let n = rng.int(2, 3); n > 0; n--) {
    // the last one may turn synchronisation on later, when it has records of its own
    const later = rough && n === 1 && rng.next() < 0.3;
    const page = await lab.device(later ? null : EVERYTHING, rng.pick(clocks));
    tabs.push({ name: `${page.device.name} (clock ${page.device.skew / SECOND} s)`, page, games: new Map() });
  }
  if (rng.bool()) tabs.push({ name: 'A, second tab', page: await tabs[0]!.page.device.open(), games: new Map() });

  // what the owner did and did not give up again
  let boards: { id: string; found: number[] }[] = [];
  const best = new Map<string, End>();
  /** the time spent on a puzzle; not known any more: NaN */
  const time = new Map<string, number>();
  const learnt = new Set<string>();

  // ---------- what the owner does

  const reopen = async (tab: Tab) => {
    tab.games.clear();
    tab.stale = false;
    tab.page = await tab.page.reopen();
  };
  const moveIn = async (tab: Tab, game: Game, solve = false) => {
    const { id, session } = game;
    const left = session ? ALL.filter((n) => !foundIn(session).includes(n)) : [];
    if (left.length < 2) return;
    // (less than five seconds without progress are never sent)
    const [ms, found] = [rng.int(5, 90) * SECOND, solve ? ('all' as const) : rng.pick(left)];
    const spent = time.get(id) ?? 0;
    time.set(id, NaN); // (if the page is closed meanwhile)
    const s = await tab.page.start(() => game.move(found, ms));
    if (!s) return void time.set(id, spent);
    time.set(id, spent + ms);
    boards.push({ id, found: foundIn(s) });
    if (solve) best.set(id, 'solved');
    say(tab, `${solve ? 'solves' : 'plays'} ${id.slice(-3)} → ${show(s)}`);
  };
  const learn = async (tab: Tab) => {
    const [lesson, question, grade] = [
      `L${rng.int(1, 2)}`,
      `q${rng.int(1, 6)}`,
      rng.pick(['again', 'hard', 'good'] as const),
    ];
    const review = rng.next() < 0.3;
    const id = review ? 'card:c1' : `lesson:${lesson}`;
    await tab.page.start((app) =>
      review ? app.records.reviewCard('c1', grade) : app.records.answeredCheck(lesson, question, rng.bool()),
    );
    const now = await tab.page.start((app) => app.store.getItem(id));
    if (review) learnt.add(`card ${gradesOf(now).length} reviews`);
    else learnt.add(`${lesson} ${question}`);
    say(tab, review ? `reviews a card: ${grade}` : `answers ${lesson} ${question}`);
  };

  /** A cycle, perhaps with something that goes wrong and with work of the owner at the same time. */
  const run = async (tab: Tab, calm = false) => {
    const { page } = tab;
    const { device } = page;
    const fault = calm ? '' : rng.pick(rough ? ['', '', 'network', 'closed', 'full'] : ['', 'network']);
    if (!calm)
      device.network = async () => {
        await turns(rng.int(0, 30));
        return fault === 'network' && rng.next() < 0.3 ? rng.pick<Fault>(['request', 'answer']) : null;
      };
    if (fault === 'closed') page.closeAfter(rng.int(1, 150));
    if (fault === 'full') device.full = rng.bool() ? () => true : (database) => database === RESULTS;
    // (what is done while the storage is full stays in the page, and the page says so)
    const work: (() => Promise<void>)[] = [];
    if (!calm && fault !== 'full') {
      for (const game of tab.games.values()) if (rng.next() < 0.7) work.push(() => moveIn(tab, game));
      if (rough && rng.bool()) work.push(() => learn(tab));
    }
    const done = await Promise.allSettled([
      page.start((app) => app.sync.runSync('manual')),
      ...work.map((f) => turns(rng.int(0, 150)).then(f)),
    ]);
    for (const d of done) if (d.status === 'rejected' && !(d.reason instanceof PageClosed)) throw d.reason;
    await page.idle();
    Object.assign(device, { network: null, full: null });
    page.closeAfter(Infinity);
    tab.stale ||= fault === 'full';
    const { state, error, pending } = page.closed ? { state: 'closed', error: null, pending: 0 } : page.status();
    if (!calm) say(tab, `synchronises${fault && `, ${fault}`}: ${state} ${error ?? ''} ${pending || ''}`);
  };
  /** Some tabs at the same time. */
  const cycle = async (...list: Tab[]) => {
    await Promise.all(list.map((tab) => run(tab)));
    for (const tab of list) {
      if (tab.stale && rng.bool()) await run(tab, true);
      if (tab.stale || tab.page.closed) await reopen(tab);
    }
  };
  const together = (tab: Tab) =>
    cycle(
      tab,
      tabs.find((t) => t.page.device !== tab.page.device)!,
    );
  /** The unfinished puzzles that can be continued in this tab. */
  const unfinished = async (tab: Tab) => {
    const elsewhere = tabs.filter((t) => t !== tab && t.page.device === tab.page.device);
    const all = await tab.page.do((app) => app.store.listPuzzles());
    return all.filter(
      ({ session: s, play }) =>
        s.status === 'active' && (play || s.activity === 'futoshiki') && !elsewhere.some((t) => t.games.has(s.id)),
    );
  };
  const begin = async (tab: Tab) => {
    const [kind, ms] = [rng.pick<Kind>(['futoshiki', 'numsearch', 'mental']), rng.int(5, 60) * SECOND];
    const found = [rng.int(0, 19)];
    const id = await start(tab.page, kind, found, ms);
    boards.push({ id, found });
    time.set(id, ms);
    say(tab, `starts ${id.slice(-3)} (${kind}) [${found}] ${ms / SECOND} s`);
  };
  const play = async (tab: Tab) => {
    const list = await unfinished(tab);
    if (list.length === 0) return;
    const { id } = rng.pick(list).session;
    const game = tab.games.get(id) ?? (await open(tab.page, id));
    tab.games.set(id, game);
    const solve = rng.next() < 0.12;
    await moveIn(tab, game, solve);
    await tab.page.idle();
    if (!solve && rng.next() < 0.6) await tab.page.do(() => game.leave());
    if (!game.session) tab.games.delete(id);
  };
  const close = async (tab: Tab) => {
    const list = (await unfinished(tab)).filter((p) => !tab.games.has(p.session.id));
    if (list.length === 0) return;
    const { session } = rng.pick(list);
    const { id } = session;
    const how = rng.pick([
      ...(session.activity === 'mental' ? (['stopped'] as const) : []),
      'shown',
      'ended',
      'discarded',
      'deleted',
    ] as const);
    if (how === 'deleted') await tab.page.do((app) => app.store.deleteSession(id));
    else {
      await finish(tab.page, id, how);
      if (RANK[how] > RANK[best.get(id) ?? 'active']) best.set(id, how);
    }
    // given up: this board and every one it was made from
    boards = boards.filter((b) => b.id !== id || !b.found.every((n) => foundIn(session).includes(n)));
    time.set(id, NaN);
    say(tab, `${how} ${id.slice(-3)} ${show(session)}`);
  };
  /** Two versions stand side by side: the owner chooses. The other version is kept. */
  const choose = async (tab: Tab) => {
    const info = tab.page.app.puzzlesync.puzzleSync()?.info ?? new Map<string, { state: string }>();
    const open = [...info].filter(([, i]) => ['conflict', 'newer', 'ended'].includes(i.state));
    if (open.length === 0) return false;
    const [[id, { state }], which] = [rng.pick(open), rng.pick(['mine', 'theirs'] as const)];
    const chosen = await tab.page.do((app) => app.puzzlesync.puzzleSync()!.choose(id, which));
    if (which === 'theirs') {
      const game = tab.games.get(id);
      if (game) await tab.page.do(() => game.close());
      tab.games.delete(id);
    }
    time.set(id, NaN);
    say(
      tab,
      `${state}: chooses ${which} for ${id.slice(-3)} → ${chosen === 'open' ? chosen : show(chosen ?? undefined)}`,
    );
    return true;
  };
  const change = async (tab: Tab) => {
    const what = rng.pick(['note', 'bookmark', 'setting', 'favourite']);
    const [n, on] = [rng.int(5, 50), rng.bool()];
    if (what === 'note') await write(tab.page, 'n1', `${n}`);
    else if (what === 'bookmark') await bookmark(tab.page, on);
    else if (what === 'setting') await quantity(tab.page, n);
    else await favourites(tab.page, on ? [FAVOURITE] : []);
    say(tab, `${what} ${what === 'note' || what === 'setting' ? n : on}`);
  };
  const join = async (tab: Tab) => {
    if (tab.page.device.syncs) return false;
    say(tab, 'turns synchronisation on');
    await tab.page.turnOn();
    return true;
  };
  const consent = async (tab: Tab) => {
    if (await join(tab)) return;
    const [category, on] = [rng.pick(['results', 'items', 'puzzles', 'learning'] as const), rng.bool()];
    await tab.page.do((app) => app.sync.setCategory(category, on));
    say(tab, `turns ${category} ${on ? 'on' : 'off'}`);
  };
  const wait = async (tab: Tab) => {
    const minutes = rng.int(1, 6);
    say(tab, `${minutes} minutes pass`);
    await lab.elapse(minutes * MINUTE);
  };
  const closePage = async (tab: Tab) => {
    say(tab, 'the page is closed and opened again');
    await reopen(tab);
  };
  /** A backup of the account is made, and some time later it takes the place of the account. */
  let backup: (() => void) | null = null;
  const restore = (tab: Tab) => {
    say(tab, backup ? 'the account is restored from its backup' : 'a backup of the account is made');
    if (backup) backup();
    backup = backup ? null : lab.account.backup();
    return Promise.resolve();
  };
  const often = <T>(n: number, x: T): T[] => Array.from({ length: n }, () => x);
  const CALM = [
    ...often(7, cycle),
    ...often(2, together),
    ...often(3, begin),
    ...often(8, play),
    choose,
    wait,
    closePage,
  ];
  const ROUGH = [...CALM, ...often(2, close), ...often(4, learn), ...often(2, change), consent, ...often(2, restore)];
  for (let step = 0; step < 24; step++) {
    lab.sleep(rng.int(1, 240) * SECOND * (rng.next() < 0.2 ? 30 : 1));
    await rng.pick<(tab: Tab) => Promise<unknown>>(rough ? ROUGH : CALM)(rng.pick(tabs));
    for (const t of tabs) await t.page.idle();
  }

  // ---------- the end: everything is closed, turned on and synchronised, and the owner has chosen

  for (const tab of tabs) {
    for (const game of tab.games.values()) await tab.page.do(() => game.leave());
    await join(tab);
    for (const c of ['results', 'items', 'puzzles', 'learning'] as const)
      if (!tab.page.status()[c]) await tab.page.do((app) => app.sync.setCategory(c, true));
  }
  const rounds = async (n: number) => {
    for (let i = 0; i < n; i++)
      for (const tab of tabs) {
        lab.sleep(MINUTE);
        await run(tab, true);
      }
  };
  await rounds(3);
  for (let chosen = true, i = 0; chosen && i < 9; i++) {
    chosen = false;
    for (const tab of tabs) if (await choose(tab)) chosen = true;
    if (chosen) await rounds(2);
  }
  const quiet = lab.account.sent.length;
  await rounds(2);

  // ---------- what must be true now

  const wrong: string[] = [];
  const again = lab.account.sent.slice(quiet).map((s) => `${s.device} ${s.entity} ${s.key.slice(-6)} ${s.status}`);
  if (again.length > 0) wrong.push(`still sent: ${again.join(', ')}`);
  for (const { name, page } of tabs) {
    const { state, error, pending } = page.status();
    if (state !== 'synced') wrong.push(`${name}: ends ${state} ${error ?? ''}, ${pending} waiting`);
  }
  /** What a device or the account holds: one line per puzzle, item and favourite. */
  type Holding = Map<string, string>;
  const versions: { id: string; found: number[]; keeps: boolean }[] = [];
  const holdings = new Map<string, Holding>();
  for (const { name, page } of tabs) {
    const h: Holding = new Map();
    for (const s of await page.do((app) => app.store.listSessions())) {
      h.set(s.id, show(s));
      if (s.status === 'active') versions.push({ id: s.id, found: foundIn(s), keeps: false });
      if (s.repeatOf) wrong.push(`${name}: a second attempt of ${s.repeatOf.slice(-3)}`);
    }
    for (const i of await page.do((app) => app.store.listItems())) h.set(i.id, facts(i));
    h.set(
      'favourites',
      page.app.settings
        .getFavorites()
        .map((f) => f.id)
        .join(),
    );
    h.set('quantity', `${page.app.settings.getSettings().defaultQuantity}`);
    for (const k of await page.do((app) => app.local.keptVersions()))
      versions.push({ id: k.snapshot.id, found: foundIn(k.snapshot.session), keeps: true });
    holdings.set(name, h);
  }
  const account: Holding = new Map([['favourites', '']]);
  const rows = [...(await lab.account.living()).values()];
  for (const { entity, key, data } of rows) {
    if (entity === 'practice_session') account.set(key, show(data as unknown as LearningSession));
    else if (entity === 'favorite') account.set('favourites', FAVOURITE.id);
    else if (entity === 'preference' && key === 'defaultQuantity') account.set('quantity', `${data.value as number}`);
    else if (entity.endsWith('_item')) account.set(key, facts(data as unknown as PersonalItem));
  }
  // (an unfinished puzzle stands for the discarded one that it was before)
  for (const { entity, key, data } of rows)
    if (entity === 'puzzle_snapshot') account.set(key, show(data.session as LearningSession));
  for (const [name, h] of holdings)
    for (const key of new Set([...account.keys(), ...h.keys()]))
      if (h.get(key) !== account.get(key))
        wrong.push(`${key.slice(-9)}: ${name} has ${h.get(key) ?? 'none'}, the account ${account.get(key) ?? 'none'}`);
  for (const [id, end] of best) {
    const now = account.get(id)?.split(' ')[0] as End | undefined;
    if (RANK[now ?? 'active'] !== RANK[end])
      wrong.push(`${id.slice(-3)} was ${end}, and is now ${account.get(id) ?? 'gone'}`);
  }
  for (const { id, found } of boards) {
    if (RANK[best.get(id) ?? 'active'] > 1) continue;
    if (!versions.some((v) => v.id === id && found.every((n) => v.found.includes(n))))
      wrong.push(`${id.slice(-3)}: the progress [${found}] is lost`);
  }
  for (const [id, ms] of time) {
    const now = account.get(id);
    const alone = !versions.some((v) => v.id === id && v.keeps);
    if (now?.startsWith('active') && alone && !Number.isNaN(ms) && !now.endsWith(` ${ms / SECOND} s`))
      wrong.push(`${id.slice(-3)} took ${ms / SECOND} s: ${now}`);
  }
  for (const what of learnt) {
    const [record, detail] = what.split(' ') as [string, string];
    const its = (key: string) => rows.find((r) => r.key === key)?.data as unknown as PersonalItem | undefined;
    const has =
      record === 'card'
        ? gradesOf(its('card:c1')).length >= Number(detail)
        : checksOf(its(`lesson:${record}`)).includes(detail);
    if (!has) wrong.push(`learning: ${what} is lost`);
  }
  return wrong.length > 0
    ? [`history ${seed}`, ...wrong.map((w) => `  ${w}`), '  what happened:', ...trace.map((t) => `    ${t}`)]
    : [];
}

describe('random histories', () => {
  const groups = Array.from({ length: Math.ceil(HISTORIES / GROUP) }, (_, i) => FIRST + i * GROUP);
  const run = async (first: number, rough: boolean) => {
    const bad: string[][] = [];
    for (let seed = first; seed < Math.min(first + GROUP, FIRST + HISTORIES); seed++) {
      const wrong = await history(seed, rough);
      if (wrong.length > 0) bad.push(wrong);
    }
    expect(
      bad.map((b) => b[0]),
      bad[0]?.join('\n'),
    ).toEqual([]);
  };
  it.each(groups)('puzzles on several devices, from number %i on', (first) => run(first, false));
  it.each(groups)('everything, with all that can go wrong, from number %i on', (first) => run(first, true));
});
