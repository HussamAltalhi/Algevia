// The rules of the synchronisation one by one (O-09, D-89; docs/cloud/OFFLINE_SYNC.md). sync-devices.test.ts shows what the
// owner sees on several devices; here are the guards behind it that an ordinary day rarely needs. Every one of them was
// taken out once, to see that a test here fails without it.
import { describe, expect, it } from 'vitest';
import type { Effects, LocalChange, LocalRecord, OutboxEntry } from '../../src/cloud/local.ts';
import { PUSH_BYTES, type Change } from '../../src/cloud/protocol.ts';
import { practice } from './support/sessions.ts';
import {
  accountItem,
  accountPuzzle,
  accountResult,
  accountSetting,
  answer,
  board,
  bookmark,
  checksOf,
  DAY,
  end,
  FAVOURITE,
  favourites,
  finish,
  HOUR,
  item,
  itemOf,
  kept,
  MINUTE,
  move,
  newId,
  newPuzzle,
  note,
  open,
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
} from './support/devices.ts';
import { EVERYTHING, Lab, turns, until, type Page } from './support/sync-lab.ts';

const PERSONAL = 'algevia-personal';
const NOTHING = { results: false, items: false, puzzles: false, learning: false };
const result = (at: number) => practice([['C01-L1-000001', 'C01', 'a', 1, 'ok']], at);
const settingOf = (page: Page) => page.app.settings.getSettings().defaultQuantity;
const waiting = (page: Page, entity: string) =>
  [...page.device.rows<OutboxEntry>(PERSONAL, 'outbox').values()].filter((e) => e.entity === entity);
const refuses = (page: Page, on: boolean) => (page.device.full = on ? (database) => database === RESULTS : null);

describe('what leaves a device', () => {
  it('with the results, neither an unfinished puzzle nor a puzzle of the owner’s own', async () => {
    const lab = new Lab();
    const a = await lab.device({ ...NOTHING, results: true });
    const requests: string[] = [];
    a.device.network = (_, body) => void requests.push(body ?? '');
    const [solved, unfinished, own] = [await start(a), await start(a, 'numsearch'), newId()];
    await move(a, solved, 'all');
    const { session } = (await stored(a, solved))!;
    const it = itemOf(session);
    const custom = { ...it, ref: { ...it.ref, params: { ...it.ref.params, custom: 'c1' } } };
    await a.do((app) => app.store.saveSession({ ...session, id: own, items: [custom] }));
    expect((await a.sync()).state).toBe('synced');
    const sent = requests.join();
    expect([solved, unfinished, own].map((id) => sent.includes(id))).toEqual([true, false, false]);
  });

  it('nothing more once synchronisation is paused, also in the middle of a push', async () => {
    const a = await new Lab().device();
    await a.do((app) => app.store.putItems(Array.from({ length: 120 }, (_, i) => note(`n${i}`, 'x'))));
    let pushes = 0;
    let paused: Promise<void> | undefined;
    a.device.network = async (path) => {
      if (!path.endsWith('/push') || ++pushes > 1) return;
      paused = a.start((app) => app.sync.pause());
      await until(async () => (await a.start((app) => app.local.getSyncConfig())).state === 'paused');
    };
    await a.sync();
    await paused;
    expect([pushes, a.status().state]).toEqual([1, 'paused']);
  });

  it('no puzzle waits any more once puzzles are turned off; its state is sent when they are turned on again', async () => {
    const { lab, a } = await twoDevices();
    const id = await start(a);
    await a.sync();
    a.device.online = false;
    await move(a, id, 3);
    await a.sync();
    expect(waiting(a, 'puzzle_snapshot')).toHaveLength(1);
    await a.do((app) => app.sync.setCategory('puzzles', false));
    expect(waiting(a, 'puzzle_snapshot')).toEqual([]);
    a.device.online = true;
    await a.do((app) => app.sync.setCategory('puzzles', true));
    await a.sync();
    expect(show(await accountPuzzle(lab, id))).toBe('active [1,2,3] 120 s');
  });

  it('an edit is as old as it is, however late it is sent', async () => {
    const { lab, a, b } = await twoDevices();
    await write(a, 'n1', 'first');
    await sync(a, b);
    await a.do((app) => app.sync.setCategory('items', false));
    lab.sleep(MINUTE);
    await write(a, 'n1', 'the earlier edit');
    lab.sleep(MINUTE);
    await write(b, 'n1', 'the later edit');
    await b.sync();
    lab.sleep(MINUTE);
    await a.do((app) => app.sync.setCategory('items', true));
    await sync(a, b);
    expect([await textOf(a, 'n1'), await textOf(b, 'n1')]).toEqual(['the later edit', 'the later edit']);
  });

  it('what only the tab holds, marked so that this device gets it back when the tab is closed', async () => {
    const { lab, a, b } = await twoDevices();
    await answer(b, 'L1', 'q1');
    await b.sync();
    refuses(a, true);
    await a.sync();
    const done = result(lab.now);
    await a.do((app) => app.store.saveSession(done));
    await write(a, 'n1', 'a note');
    await answer(a, 'L1', 'q2'); // the answer on the other device has arrived, and could not be stored either
    expect((await a.sync()).state).toBe('error');
    expect({
      result: (await accountResult(lab, done.id))?.status,
      note: (await accountItem(lab, 'note:n1'))?.data,
      answers: checksOf(await accountItem(lab, 'lesson:L1')),
    }).toEqual({ result: 'completed', note: { text: 'a note' }, answers: ['q1', 'q2'] });
    refuses(a, false);
    const again = await a.reopen();
    await again.sync();
    expect({
      result: (await again.do((app) => app.store.getSession(done.id)))?.status,
      note: await textOf(again, 'n1'),
      answers: checksOf(await item(again, 'lesson:L1')),
    }).toEqual({ result: 'completed', note: 'a note', answers: ['q1', 'q2'] });
  });
});

describe('what arrives', () => {
  it('an unfinished puzzle that an older version sent as a result is none', async () => {
    const { lab, a } = await twoDevices({ ...EVERYTHING, puzzles: false });
    const { session } = newPuzzle('futoshiki', [1], MINUTE, lab.now);
    const change = { id: newId(), entity: 'practice_session', op: 'upsert', changed_at: lab.now, data: { session } };
    expect((await lab.account.push(newId(), [change]))[0]!.status).toBe('applied');
    expect((await a.sync()).state).toBe('synced');
    expect(await a.do((app) => app.store.listSessions())).toEqual([]);
  });

  it('what is not stored here yet counts as waiting, and is stored without a connection', async () => {
    const lab = new Lab();
    const a = await lab.device();
    for (const n of ['n1', 'n2', 'n3']) await write(a, n, n);
    await a.sync();
    const b = await lab.device(null);
    refuses(b, true);
    await b.turnOn();
    expect(await b.sync()).toMatchObject({ state: 'error', pending: 3 });
    refuses(b, false);
    b.device.online = false;
    const again = await b.reopen();
    expect([again.status().state, again.status().pending]).toEqual(['offline', 0]);
    expect(await textOf(again, 'n3')).toBe('n3');
  });

  it('answers that could not be stored here yet are joined with those of this device, on both sides', async () => {
    const { lab, a, b } = await twoDevices();
    await answer(b, 'L1', 'q1');
    await b.sync();
    refuses(a, true);
    await a.sync();
    refuses(a, false);
    await answer(a, 'L1', 'q2');
    refuses(a, true);
    expect((await a.sync()).state).toBe('error');
    expect(checksOf(await accountItem(lab, 'lesson:L1'))).toEqual(['q1', 'q2']);
    refuses(a, false);
    await sync(a, b, a);
    for (const page of [a, b]) expect(checksOf(await item(page, 'lesson:L1'))).toEqual(['q1', 'q2']);
  });

  it('a result, over an unfinished puzzle: what was done here is kept as a version', async () => {
    const { a, b } = await twoDevices();
    const id = await start(a);
    await sync(a, b);
    // (B takes part in the results only from now on)
    await b.do((app) => app.sync.setCategory('puzzles', false));
    await move(b, id, 4);
    await move(a, id, 'all');
    await sync(a, b);
    expect([await end(b, id), await kept(b)]).toEqual(['solved', ['active [1,2,4] 120 s']]);
  });

  it('a deletion that could not be carried out here yet is not undone by what is still here', async () => {
    const { lab, a, b } = await twoDevices();
    const done = result(lab.now);
    await a.do((app) => app.store.saveSession(done));
    await write(a, 'n1', 'a note');
    await sync(a, b);
    lab.sleep(MINUTE);
    await a.do((app) => app.store.deleteSession(done.id));
    await a.do((app) => app.store.deleteItem('note:n1'));
    await a.sync();
    refuses(b, true);
    for (const state of ['error', 'error'] as const) expect((await b.sync()).state).toBe(state);
    const inAccount = async () => [await accountResult(lab, done.id), await accountItem(lab, 'note:n1')];
    expect(await inAccount()).toEqual([undefined, undefined]);
    refuses(b, false);
    await b.sync();
    expect([await b.do((app) => app.store.listSessions()), await textOf(b, 'n1')]).toEqual([[], undefined]);
    expect(await inAccount()).toEqual([undefined, undefined]);
  });

  it('the version of the account comes back when an older one took its place here', async () => {
    const { lab, a } = await twoDevices();
    await write(a, 'n1', 'old');
    const old = (await item(a, 'note:n1'))!;
    lab.sleep(MINUTE);
    await write(a, 'n1', 'new');
    await a.sync();
    await a.do((app) => app.store.putItems([old]));
    await a.sync();
    expect(await textOf(a, 'n1')).toBe('new');
  });

  it('a puzzle that began and ended elsewhere leaves its result here, and nothing else', async () => {
    const { a, b } = await twoDevices();
    const id = await start(a);
    await a.sync();
    await move(a, id, 'all');
    await sync(a, b);
    expect(await end(b, id)).toBe('solved');
    expect([...b.device.rows(PERSONAL, 'records').keys()].filter((k) => k.startsWith('puzzle_snapshot:'))).toEqual([]);
  });

  it('the better end counts, also when the clock of its device is behind', async () => {
    const lab = new Lab();
    const a = await lab.device();
    const b = await lab.device(EVERYTHING, -HOUR);
    const id = await start(a);
    await sync(a, b);
    const game = await open(b, id);
    await finish(a, id, 'ended');
    await sync(a, b);
    await b.do(() => game.move('all'));
    await sync(b, a);
    expect([await end(a, id), await end(b, id)]).toEqual(['solved', 'solved']);
  });
});

describe('a category that was off', () => {
  it('what was deleted here meanwhile comes back when it is turned on: the account still has it', async () => {
    const { lab, a, b } = await twoDevices();
    const done = result(lab.now);
    await a.do((app) => app.store.saveSession(done));
    await write(a, 'n1', 'a note');
    await bookmark(a, true);
    await sync(a, b);
    // (an edit that was not sent before)
    b.device.online = false;
    await write(b, 'n1', 'edited');
    await b.sync();
    const [off, on] = [false, true].map((x) => async () => {
      for (const c of ['results', 'items', 'learning'] as const) await b.do((app) => app.sync.setCategory(c, x));
    });
    await off!();
    b.device.online = true;
    await b.do((app) => app.store.deleteSession(done.id));
    await b.do((app) => app.store.deleteItem('note:n1'));
    await bookmark(b, false);
    await on!();
    await sync(b, a);
    const have = async (page: Page) => [
      (await page.do((app) => app.store.listSessions())).length,
      await textOf(page, 'n1'),
      !!(await item(page, 'bookmark:lesson:L1')),
    ];
    expect([await have(a), await have(b)]).toEqual([
      [1, 'edited', true],
      [1, 'edited', true],
    ]);
  });

  it('what was never sent and is deleted here meanwhile is never sent', async () => {
    const { lab, a } = await twoDevices();
    a.device.online = false;
    const done = result(lab.now);
    await a.do((app) => app.store.saveSession(done));
    await write(a, 'n1', 'private');
    await answer(a, 'L1', 'q1');
    await a.sync();
    const keys = [done.id, 'note:n1', 'lesson:L1'];
    const queued = () => [...a.device.rows<OutboxEntry>(PERSONAL, 'outbox').values()].map((e) => e.key);
    expect(queued().sort()).toEqual([...keys].sort());
    const choose = async (on: boolean) => {
      for (const c of ['results', 'items', 'learning'] as const) await a.do((app) => app.sync.setCategory(c, on));
    };
    await choose(false);
    await a.do((app) => app.store.deleteSession(done.id));
    for (const id of keys.slice(1)) await a.do((app) => app.store.deleteItem(id));
    await choose(true);
    a.device.online = true;
    expect((await a.sync()).state).toBe('synced');
    expect(lab.account.sent.filter((s) => keys.includes(s.key))).toEqual([]);
    const shown = await a.do(async ({ store }) => [await store.listSessions(), await store.listItems()]);
    expect(shown).toEqual([[], []]);
  });

  it('chosen when synchronisation is turned on again: what was skipped meanwhile arrives', async () => {
    const lab = new Lab();
    const a = await lab.device();
    const b = await lab.device({ ...EVERYTHING, items: false });
    await write(a, 'n1', 'a note');
    await sync(a, b);
    await b.do((app) => app.sync.pause());
    await b.turnOn(EVERYTHING, true);
    await b.sync();
    expect(await textOf(b, 'n1')).toBe('a note');
  });
});

describe('a deletion while a cycle is running', () => {
  /** Does something in the page while its first request of the next cycle is under way. */
  const during = (page: Page, what: () => Promise<unknown>) =>
    (page.device.network = async () => {
      page.device.network = null;
      void what().catch(() => undefined);
      await turns(100);
    });

  it.each([
    ['stays', false],
    ['stays, also when this very cycle sends it', true],
  ])('what is made again meanwhile %s', async (_, sends) => {
    const { lab, a, b } = await twoDevices();
    await write(a, 'n1', 'first');
    await sync(a, b);
    if (sends) {
      // (both answered a question: what is joined here is compared and sent once more in the same cycle)
      await answer(b, 'L1', 'q1');
      await b.sync();
      await answer(a, 'L1', 'q2');
    }
    lab.sleep(MINUTE);
    during(a, async () => {
      void a.start((app) => app.store.deleteItem('note:n1'));
      await until(() => !a.device.rows(RESULTS, 'items').has('note:n1'));
      await a.start((app) => app.store.putItem(note('n1', 'made again')));
    });
    await sync(a, a, b);
    expect([await textOf(a, 'n1'), await textOf(b, 'n1')]).toEqual(['made again', 'made again']);
  });

  it('does not reach a later edit of another device that arrives meanwhile', async () => {
    const lab = new Lab();
    const a = await lab.device();
    const b = await lab.device(EVERYTHING, 2 * MINUTE);
    await write(a, 'n1', 'first');
    await sync(a, b);
    lab.sleep(MINUTE);
    await write(b, 'n1', 'edited');
    await b.sync();
    during(a, () => a.start((app) => app.store.deleteItem('note:n1')));
    await sync(a, a, b);
    expect([await textOf(a, 'n1'), await textOf(b, 'n1')]).toEqual(['edited', 'edited']);
  });

  it('on another device reaches an edit made here meanwhile, if that is the earlier one by the clocks', async () => {
    const lab = new Lab();
    const a = await lab.device(EVERYTHING, 4 * MINUTE);
    const b = await lab.device();
    await write(b, 'n1', 'first');
    await sync(b, a);
    lab.sleep(MINUTE);
    await a.do((app) => app.store.deleteItem('note:n1'));
    await a.sync();
    during(b, () => b.start((app) => app.store.putItem(note('n1', 'edited'))));
    await sync(b, b, a);
    expect([await textOf(a, 'n1'), await textOf(b, 'n1')]).toEqual([undefined, undefined]);
    expect(await accountItem(lab, 'note:n1')).toBeUndefined();
  });

  it('is done everywhere or nowhere, at whatever step the page is closed', async () => {
    const { lab, a, b: first } = await twoDevices();
    let b = first;
    // (after about 25 steps everything is deleted here, and only the queue and the request follow)
    for (let steps = 1, closed = true; closed; steps += steps < 40 ? 1 : 5) {
      const [unfinished, solved] = [await start(a), await start(a)];
      await move(a, solved, 'all');
      await write(a, 'n1', 'a note');
      await bookmark(a, true);
      await sync(a, b);
      lab.sleep(HOUR);
      b.closeAfter(steps);
      closed = await b
        .do(({ store }) => {
          const items = ['note:n1', 'bookmark:lesson:L1'].map((id) => store.deleteItem(id));
          return Promise.all([...items, store.deleteSession(unfinished), store.deleteSession(solved)]);
        })
        .then(
          () => b.closed,
          () => true,
        );
      b = await b.reopen();
      await sync(b, a, b);
      const left = async (page: Page) => [
        await textOf(page, 'n1'),
        !!(await item(page, 'bookmark:lesson:L1')),
        await board(page, unfinished),
        await board(page, solved),
      ];
      const inAccount = [
        ((await accountItem(lab, 'note:n1'))?.data as { text: string } | undefined)?.text,
        !!(await accountItem(lab, 'bookmark:lesson:L1')),
        show(await accountPuzzle(lab, unfinished)),
        show(await accountResult(lab, solved)),
      ];
      const [there, here] = [await left(a), await left(b)];
      expect({ there, here }, `closed after ${steps} steps`).toEqual({ there: inAccount, here: inAccount });
      if (!closed) expect(here).toEqual([undefined, false, 'none', 'none']);
      expect(steps).toBeLessThan(300);
    }
  });

  it('is told once, and nothing of it is left to do', async () => {
    const { lab, a, b } = await twoDevices();
    const id = await start(a);
    await write(a, 'n1', 'first');
    await sync(a, b);
    during(a, () => a.start(({ store }) => Promise.all([store.deleteItem('note:n1'), store.deleteSession(id)])));
    await sync(a, a, b);
    expect([await textOf(b, 'n1'), await board(b, id)]).toEqual([undefined, 'none']);
    expect(await a.do((app) => app.local.deletions())).toEqual([]);
    const deletions = lab.account.sent.filter((s) => s.op === 'delete').map((s) => `${s.entity} ${s.status}`);
    expect(deletions.sort()).toEqual(['personal_item applied', 'puzzle_snapshot applied']);
  });
});

describe('a clock that is behind', () => {
  it.each<[string, (b: Page) => void]>([
    ['every edit arrives, not only the first', () => undefined],
    [
      'the same with records from before version 4.0',
      (b) => {
        const records = b.device.rows<LocalRecord>(PERSONAL, 'records');
        for (const [id, rec] of [...records]) records.set(id, { ...rec, known_at: undefined });
      },
    ],
  ])('%s', async (_, before) => {
    const lab = new Lab();
    const a = await lab.device();
    const b = await lab.device(EVERYTHING, -HOUR);
    await write(a, 'n1', 'from A');
    await quantity(a, 20);
    await sync(a, b);
    before(b);
    for (const n of [1, 2, 3]) {
      lab.sleep(SECOND);
      await write(b, 'n1', `edit ${n}`);
      await quantity(b, 30 + n);
      await sync(b, a);
      expect([await textOf(a, 'n1'), settingOf(a), settingOf(b)]).toEqual([`edit ${n}`, 30 + n, 30 + n]);
    }
  });
});

describe('a clock that was ahead and is right again', () => {
  it('what was written then can be deleted on another device', async () => {
    const { lab, a, b } = await twoDevices();
    const shown = (page: Page) =>
      Promise.all([page.do(async (app) => (await app.store.listSessions()).length), textOf(page, 'n1')]);
    a.device.skew = 40 * DAY;
    const done = result(a.device.now());
    await a.do((app) => app.store.saveSession(done));
    await write(a, 'n1', 'a note');
    a.device.skew = 0;
    await sync(a, b);
    expect(await shown(b)).toEqual([1, 'a note']);
    lab.sleep(MINUTE);
    await b.do((app) => app.store.deleteSession(done.id));
    await b.do((app) => app.store.deleteItem('note:n1'));
    await sync(b, a, b);
    for (const page of [a, b]) expect(await shown(page)).toEqual([0, undefined]);
    expect([await accountResult(lab, done.id), await accountItem(lab, 'note:n1')]).toEqual([undefined, undefined]);
  });
});

describe('the storage refuses', () => {
  it('to queue a change: the state says so instead of "synchronised"', async () => {
    const { lab, a } = await twoDevices();
    a.device.full = (database, rows) =>
      database === PERSONAL && rows.some((r) => (r as { entity?: string }).entity === 'personal_item');
    await write(a, 'n1', 'a note');
    expect(await a.sync()).toMatchObject({ state: 'error', error: 'storage_quota' });
    a.device.full = null;
    expect((await a.sync()).state).toBe('synced');
    expect((await accountItem(lab, 'note:n1'))?.data).toEqual({ text: 'a note' });
  });

  it('a deletion: neither this device nor the account forgets it', async () => {
    const { lab, a, b } = await twoDevices();
    const done = result(lab.now);
    await a.do((app) => app.store.saveSession(done));
    await write(a, 'n1', 'a note');
    await sync(a, b);
    lab.sleep(MINUTE);
    a.device.full = () => true;
    await a.do((app) => app.store.deleteSession(done.id));
    await a.do((app) => app.store.deleteItem('note:n1'));
    a.device.full = null;
    await sync(a, a, b);
    for (const page of [a, b])
      expect([await page.do((app) => app.store.listSessions()), await textOf(page, 'n1')]).toEqual([[], undefined]);
    expect([await accountResult(lab, done.id), await accountItem(lab, 'note:n1')]).toEqual([undefined, undefined]);
  });

  it('a note: "Sync now" stores what the tab holds as soon as that is possible', async () => {
    const { a } = await twoDevices();
    refuses(a, true);
    await write(a, 'n1', 'a note');
    expect(a.app.store.unsavedCount()).toBe(1);
    refuses(a, false);
    await a.sync();
    expect(a.app.store.unsavedCount()).toBe(0);
  });
});

describe('the account is restored from a backup', () => {
  it('nothing that was made or deleted since then is lost', async () => {
    const { lab, a, b } = await twoDevices();
    const [older, left, solved, added] = [await start(a), await start(a, 'numsearch'), await start(a), newId()];
    const discarded = await start(a, 'mental');
    await move(a, older, 'all');
    for (const n of ['n1', 'n2']) await write(a, n, 'old');
    await answer(a, 'L1', 'q1');
    await bookmark(a, true);
    await favourites(a, [FAVOURITE]);
    await quantity(a, 20);
    await sync(a, b);
    const restore = lab.account.backup();
    lab.sleep(HOUR);
    await move(a, left, 3);
    await finish(a, discarded, 'discarded');
    await move(b, solved, 'all');
    await a.do((app) => app.store.saveSession({ ...result(lab.now), id: added }));
    await write(a, 'n1', 'new');
    await a.do((app) => app.store.deleteItem('note:n2'));
    await answer(b, 'L1', 'q2');
    await sync(b, a, b);
    await bookmark(b, false);
    await favourites(b, []);
    await quantity(b, 30);
    await sync(b, a);
    lab.sleep(HOUR);
    restore();
    // (written before anybody noticed: A learns of it from the answer to a push, and so does B)
    await write(a, 'n3', 'a');
    await write(b, 'n4', 'b');
    await sync(a, b, a, b);
    // a device that joins now gets what the account has
    const c = await lab.device(null);
    await c.turnOn(EVERYTHING, true);
    await c.sync();
    const have = async (page: Page) => ({
      results: [
        await end(page, older),
        await end(page, solved),
        !!(await page.do((app) => app.store.getSession(added))),
      ],
      unfinished: [await board(page, left), await board(page, discarded)],
      notes: await Promise.all(['n1', 'n2', 'n3', 'n4'].map((id) => textOf(page, id))),
      answers: checksOf(await item(page, 'lesson:L1')),
      bookmark: !!(await item(page, 'bookmark:lesson:L1')),
      favourites: page.app.settings.getFavorites().length,
      quantity: settingOf(page),
      state: page.status().state,
    });
    const all = {
      results: ['solved', 'solved', true],
      unfinished: ['active [1,2,3] 120 s', 'discarded [1,2] 60 s'],
      notes: ['new', undefined, 'a', 'b'],
      answers: ['q1', 'q2'],
      bookmark: false,
      favourites: 0,
      quantity: 30,
      state: 'synced',
    };
    expect({ a: await have(a), b: await have(b), c: await have(c) }).toEqual({ a: all, b: all, c: all });
    expect(await accountSetting(lab, 'defaultQuantity')).toBe(30);
  });
});

describe('the queue and the pages of the account', () => {
  const KEY = 'defaultQuantity';
  const setting = (value: number, changed_at = Date.now()): LocalChange => ({
    entity: 'preference',
    key: KEY,
    op: 'upsert',
    data: { key: KEY, value },
    changed_at,
  });
  const settingRow = (value: number, rev: number): Change => ({
    rev,
    entity: 'preference',
    key: KEY,
    deleted: false,
    changed_at: Date.now(),
    device_id: 'another device',
    data: { key: KEY, value },
  });
  const noteRow = (id: string, rev: number): Change => {
    const { updatedAt } = note(id, 'x');
    const item_json = JSON.stringify({ id: `note:${id}`, kind: 'note', updatedAt, data: { text: 'x' } });
    return { ...settingRow(0, rev), entity: 'personal_item', key: `note:${id}`, data: { item_json } };
  };
  const valuesIn = (entries: OutboxEntry[]) => entries.map((e) => (e.data as { value: unknown }).value);
  /** A device that has synchronised, and what the rows of the account changed in its settings since. */
  async function device(consents = EVERYTHING) {
    const page = await new Lab().device(consents);
    const applied: unknown[] = [];
    const apply = (fx: Effects) => void applied.push(...Object.values(fx.prefs));
    return { page, applied, apply };
  }

  it('an answer settles only the change it is for', async () => {
    const { page, applied, apply } = await device();
    await page.do(async ({ local }) => {
      const id = await local.deviceId();
      const answered = async (value: number, next: number, how: 'applied' | 'superseded') => {
        await local.queueChanges([setting(value)], id);
        const { entries } = await local.takeBatch();
        await local.queueChanges([setting(next)], id); // changed again while the request is under way
        const [mutation, rev] = [entries[0]!.mutation_id, 1000 + value];
        const verdict =
          how === 'applied'
            ? { id: mutation, status: how, rev }
            : { id: mutation, status: how, rev, current: settingRow(5, rev) };
        await local.settlePush(entries, [verdict], apply);
        return valuesIn((await local.takeBatch()).entries);
      };
      expect(await answered(20, 21, 'applied')).toEqual([21]);
      expect(await answered(30, 31, 'superseded')).toEqual([31]);
      expect(applied).toEqual([]);
    });
  });

  it('a request takes what fits its size, and always at least one change', async () => {
    const { page, apply } = await device();
    await page.do(async ({ local }) => {
      const large = (id: string, size: number): LocalChange => {
        const item = { ...note(id, ''), data: { text: 'x'.repeat(size) } };
        return {
          entity: 'personal_item',
          key: item.id,
          op: 'upsert',
          data: { item },
          changed_at: Date.now(),
        } as LocalChange;
      };
      const third = Math.floor(PUSH_BYTES / 3);
      await local.queueChanges(
        [large('a', third), large('b', third), large('c', third), large('d', 2 * PUSH_BYTES), large('e', 10)],
        await local.deviceId(),
      );
      const requests: string[][] = [];
      for (let rev = 1000; requests.length < 9;) {
        const { entries } = await local.takeBatch();
        if (entries.length === 0) break;
        requests.push(entries.map((e) => (e.data as { item: { id: string } }).item.id));
        await local.settlePush(
          entries,
          entries.map((e) => ({ id: e.mutation_id, status: 'applied', rev: ++rev })),
          apply,
        );
      }
      expect(requests).toEqual([['note:a', 'note:b'], ['note:c'], ['note:d'], ['note:e']]);
    });
  });

  it('a row does not replace a change that waits, nor one that this device has seen already', async () => {
    const { page, applied, apply } = await device();
    await page.do(async ({ local }) => {
      const at = (rev: number) => ({ next: rev, more: false, epoch: 1, rev });
      await local.queueChanges([setting(20)], await local.deviceId());
      await local.applyPage([settingRow(7, 1000)], at(1000), [], apply);
      expect([applied, valuesIn((await local.takeBatch()).entries)]).toEqual([[], [20]]);
    });
    const other = await device();
    await other.page.do(async ({ local }) => {
      const at = (rev: number) => ({ next: rev, more: false, epoch: 1, rev });
      for (const again of [1, 2]) {
        await local.applyPage([settingRow(7, 1000)], at(1000), [], other.apply);
        expect(other.applied, `time ${again}`).toEqual([7]);
      }
    });
  });

  it('a listing says nothing about a category that was not in all of its pages', async () => {
    const page = (more: boolean) => ({ next: more ? 1500 : 2000, more, epoch: 1, rev: 2000 });
    /** The note is known, and does not come in a listing of two pages. */
    const queuedAfter = async (first: 'items'[], second: 'items'[], off = false) => {
      const { page: tab, apply } = await device();
      return tab.do(async ({ local }) => {
        await local.applyPage([noteRow('n1', 1000)], { ...page(false), next: 1000 }, ['items'], apply);
        if (off) await local.changeConfig((cfg) => ({ ...cfg, items: false }));
        await local.startSnapshot();
        await local.applyPage([], page(true), first, apply);
        await local.applyPage([], page(false), second, apply);
        return waiting(tab, 'personal_item').length;
      });
    };
    expect({
      'in both pages: sent once more, the answer says whether it was deleted': await queuedAfter(['items'], ['items']),
      'chosen after the first page': await queuedAfter([], ['items']),
      'not asked for': await queuedAfter([], []),
      'turned off': await queuedAfter(['items'], ['items'], true),
    }).toEqual({
      'in both pages: sent once more, the answer says whether it was deleted': 1,
      'chosen after the first page': 0,
      'not asked for': 0,
      'turned off': 0,
    });
  });

  it('a listing begins after the changes that are due, goes on where it was, and starts again after an update', async () => {
    const { page, apply } = await device();
    await page.do(async ({ local }) => {
      const next = async (done: boolean) => {
        const state = await local.pullState(done);
        return state && [state.checkpoint, state.listing];
      };
      const at = (rev: number, more: boolean) => ({ next: rev, more, epoch: 1, rev });
      await local.applyPage([], at(1000, false), ['items'], apply);
      expect(await next(true)).toBeNull();
      await local.changeConfig(
        (cfg) => cfg,
        (t) => local.beginCategories(t, ['items'], true),
      );
      expect([await next(false), await next(true)]).toEqual([
        [1000, false],
        [0, true],
      ]);
      await local.applyPage([], at(1200, true), ['items'], apply);
      expect(await next(false)).toEqual([1200, true]);
      await local.setMeta('snapshot', { seen: ['favorite:x'] }); // as version 3.5.1 stored it
      expect(await next(false)).toEqual([0, true]);
    });
  });

  it('what changed while the account was listed is asked for at once', async () => {
    const { page, apply } = await device();
    const last = async (rev: number) =>
      page.do(async ({ local }) => {
        await local.startSnapshot();
        await local.applyPage([], { next: 10, more: true, epoch: 1, rev: 2000 }, [], apply);
        const { again } = await local.applyPage([], { next: 20, more: false, epoch: 1, rev }, [], apply);
        return [again, await local.getMeta('checkpoint')];
      });
    expect([await last(2000), await last(2001)]).toEqual([
      [false, 2000],
      [true, 2000],
    ]);
  });
});
