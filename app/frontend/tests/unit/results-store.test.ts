// The results database of a device (src/learning/store.ts) when the browser does not store something, when two tabs change
// the same record, and when something arrives from the account (Release Z, D-89; docs/ASSESSMENT.md §5). The database is the
// one of support/sync-lab.ts; synchronisation is off.
import { describe, expect, it } from 'vitest';
import type { PersonalItem, Received } from '../../src/learning/store.ts';
import type { LearningSession, PuzzleItem } from '../../src/learning/types.ts';
import { day, practice } from './support/sessions.ts';
import { Lab, PageClosed, type Page } from './support/sync-lab.ts';

const RESULTS = 'algevia-results';
const MINUTE = 60_000;
const T = day(0);

const result = (n: number, extra: Partial<LearningSession> = {}) =>
  practice([[`C01-L1-00000${n}`, 'C01', 'a', 1, 'ok']], T + n * MINUTE, extra);
const note = (id: string, text: string, updatedAt = T): PersonalItem => ({
  id: `note:${id}`,
  kind: 'note',
  updatedAt,
  data: { text },
});
function puzzle(status: LearningSession['status'], over: Partial<PuzzleItem> = {}): LearningSession {
  const item = {
    kind: 'futoshiki',
    ref: { id: 'P', fingerprint: 'fp', generatorVersion: '1', seed: 's', params: { level: 1 } },
    total: 4,
    correct: 1,
    progress: '1',
    completed: false,
    hints: 0,
    revealed: false,
    activeMs: MINUTE,
    ...over,
  } as PuzzleItem;
  return result(9, { activity: 'futoshiki', mode: 'play', status, items: [item], activeMs: MINUTE });
}
const shown = async (page: Page) => ({
  sessions: (await page.do((app) => app.store.listSessions())).map((s) => s.id),
  items: (await page.do((app) => app.store.listItems())).map((i) => i.id).sort(),
});
const refuses = (page: Page, on: boolean) => (page.device.full = on ? (db) => db === RESULTS : null);
const textOf = async (page: Page, id: string) =>
  ((await page.do((app) => app.store.getItem(`note:${id}`)))?.data as { text: string } | undefined)?.text;
const twoTabs = async () => {
  const tab = await new Lab().device(null);
  return [tab, await tab.device.open()] as const;
};

describe('the browser does not store something', () => {
  it('exactly that record stays in the tab, over what is stored, until it can be stored', async () => {
    const [tab, other] = await twoTabs();
    const [before, after] = [result(1), result(2)];
    await tab.do((app) => app.store.saveSession(before));
    await tab.do((app) => app.store.putItem(note('a', 'stored')));

    refuses(tab, true);
    await tab.do((app) => app.store.saveSession(after));
    await tab.do((app) => app.store.putItem(note('a', 'changed')));
    await tab.do((app) => app.store.putItem(note('b', 'new')));
    expect(tab.app.store.unsavedCount()).toBe(3);
    expect([after.id, 'note:a', 'note:b', before.id].map((id) => tab.app.store.isUnsaved(id))).toEqual([
      true,
      true,
      true,
      false,
    ]);
    // the earlier results are still there, and the other tab sees what is stored
    expect(await shown(tab)).toEqual({ sessions: [after.id, before.id], items: ['note:a', 'note:b'] });
    expect(await textOf(tab, 'a')).toBe('changed');
    expect(await shown(other)).toEqual({ sessions: [before.id], items: ['note:a'] });
    expect(await textOf(other, 'a')).toBe('stored');
    expect(await tab.do((app) => app.store.saveAgain())).toBe(3);

    refuses(tab, false);
    expect(await tab.do((app) => app.store.saveAgain())).toBe(0);
    expect(await shown(other)).toEqual({ sessions: [after.id, before.id], items: ['note:a', 'note:b'] });
    expect(await textOf(other, 'a')).toBe('changed');
  });

  it('the next save that works, and a return to the tab, store the rest', async () => {
    const [tab, other] = await twoTabs();
    refuses(tab, true);
    await tab.do((app) => app.store.saveSession(result(1)));
    refuses(tab, false);
    await tab.do((app) => app.store.putItem(note('a', 'x')));
    expect(tab.app.store.unsavedCount()).toBe(0);

    refuses(tab, true);
    await tab.do((app) => app.store.putItem(note('b', 'y')));
    refuses(tab, false);
    await tab.do((app) => app.store.saveSession(result(2)));
    expect(tab.app.store.unsavedCount()).toBe(0);

    refuses(tab, true);
    await tab.do((app) => app.store.putItem(note('c', 'z')));
    refuses(tab, false);
    await tab.do(() => void tab.document.dispatchEvent(new Event('visibilitychange')));
    expect(tab.app.store.unsavedCount()).toBe(0);
    const { sessions, items } = await shown(other);
    expect([sessions.length, items]).toEqual([2, ['note:a', 'note:b', 'note:c']]);
  });

  it('a deletion holds in the tab and is made up for; it does not reach what another tab changed later', async () => {
    const [tab, other] = await twoTabs();
    const [a, b] = [result(1), result(2, { status: 'active', endedAt: null })];
    for (const s of [a, b]) await tab.do((app) => app.store.saveSession(s));
    for (const n of ['a', 'b']) await tab.do((app) => app.store.putItem(note(n, 'x')));
    refuses(tab, true);
    await tab.do(async ({ store }) => {
      for (const s of [a, b]) await store.deleteSession(s.id);
      for (const n of ['a', 'b']) await store.deleteItem(`note:${n}`);
    });
    expect(await shown(tab)).toEqual({ sessions: [], items: [] });
    expect(await shown(other)).toEqual({ sessions: [b.id, a.id], items: ['note:a', 'note:b'] });
    refuses(tab, false);
    const later = tab.device.now() + 1;
    await other.do((app) => app.store.saveSession({ ...b, updatedAt: later }));
    await other.do((app) => app.store.putItem(note('b', 'later', later)));
    expect(await tab.do((app) => app.store.saveAgain())).toBe(0);
    for (const page of [tab, other]) expect(await shown(page)).toEqual({ sessions: [b.id], items: ['note:b'] });
  });

  it('what another tab stored meanwhile is not replaced by something older', async () => {
    const [tab, other] = await twoTabs();
    const open = result(1, { status: 'active', endedAt: null });
    await tab.do((app) => app.store.saveSession(open));
    refuses(tab, true);
    await tab.do((app) => app.store.saveSession({ ...open, activeMs: 2, updatedAt: T + 10 * MINUTE }));
    await tab.do((app) => app.records.answeredCheck('les-a', 'q1', true, T + 1));
    refuses(tab, false);
    // (the other tab goes on, and each of the two knows an answer of its own)
    await other.do((app) => app.store.saveSession({ ...open, activeMs: 3, updatedAt: T + 20 * MINUTE }));
    await other.do((app) => app.records.answeredCheck('les-a', 'q2', false, T + 2));
    expect(await tab.do((app) => app.store.saveAgain())).toBe(0);
    for (const page of [tab, other]) {
      expect((await page.do((app) => app.store.getSession(open.id)))?.activeMs).toBe(3);
      const lesson = await page.do((app) => app.store.getItem<{ checks: object }>('lesson:les-a'));
      expect(Object.keys(lesson!.data.checks).sort()).toEqual(['q1', 'q2']);
    }
  });

  it('a note or an import says so instead, and nothing of it is kept anywhere', async () => {
    const tab = await new Lab().device(null);
    await tab.do((app) => app.store.putItem(note('a', 'first')));
    const kept = result(1);
    refuses(tab, true);
    const quota = { name: 'QuotaExceededError' };
    const strict = { strict: true };
    await expect(tab.do((app) => app.store.putItem(note('a', 'second'), strict))).rejects.toMatchObject(quota);
    await expect(tab.do((app) => app.store.saveSession(kept, strict))).rejects.toMatchObject(quota);
    await expect(tab.do((app) => app.store.putItems([note('b', 'x'), note('c', 'y')]))).rejects.toMatchObject(quota);
    expect(tab.app.store.unsavedCount()).toBe(0);
    expect(await shown(tab)).toEqual({ sessions: [], items: ['note:a'] });
    expect(await textOf(tab, 'a')).toBe('first');
  });
});

describe('the page is closed right after a change', () => {
  it('what it has written counts, also when it does not hear of it any more; before that nothing changes', async () => {
    const found: (string | undefined)[] = [];
    // closed while the store is read, before the change is carried out, after it
    for (const steps of [0, 1, 2]) {
      const [tab, other] = await twoTabs();
      await tab.do((app) => app.store.putItem(note('a', 'before')));
      tab.closeAfter(steps);
      const saved = tab.do((app) => app.store.putItem(note('a', 'after', T + 1)));
      await expect(saved).rejects.toThrow(PageClosed);
      found.push(await textOf(other, 'a'));
    }
    expect(found).toEqual(['before', 'after', 'after']);
  });
});

describe('what a save makes of the stored record', () => {
  it('an end is final; only a better one of the same puzzle takes its place', async () => {
    const tab = await new Lab().device(null);
    const { id } = puzzle('active');
    const [closed, shown, solved] = [{}, { revealed: true }, { completed: true, correct: 4 }];
    const stored: string[] = [];
    for (const [over, minutes] of [
      [closed, 1],
      [closed, 2],
      [shown, 3],
      [closed, 4],
      [solved, 5],
      [shown, 6],
      [solved, 7],
    ] as const) {
      await tab.do((app) => app.store.saveSession({ ...puzzle('completed', over), id, activeMs: minutes * MINUTE }));
      const s = (await tab.do((app) => app.store.getSession(id)))!;
      const it = s.items[0] as PuzzleItem;
      stored.push(`${it.completed ? 'solved' : it.revealed ? 'shown' : 'closed'} ${s.activeMs / MINUTE}`);
    }
    expect(stored).toEqual(['closed 1', 'closed 1', 'shown 3', 'shown 3', 'solved 5', 'solved 5', 'solved 5']);
  });

  it('time that other devices spent on an open puzzle counts once, and only until the end apart', async () => {
    const tab = await new Lab().device(null);
    const after = (ms: number, s: LearningSession) => ({
      ...s,
      activeMs: ms,
      items: s.items.map((i) => ({ ...i, activeMs: ms })),
    });
    const open = puzzle('active');
    await tab.do((app) => app.store.saveSession(open));
    const read = async () => (await tab.do((app) => app.store.getPuzzle(open.id)))!.session;
    const seen = await read();
    const add = () => tab.do((app) => app.store.addAwayTime(open.id, seen, { add: 30_000, times: { B: 30_000 } }));
    expect([await add(), await add()]).toEqual([true, false]);
    // the page that plays it knows nothing of this and goes on with its own time
    for (const own of [70_000, 80_000]) {
      await tab.do((app) => app.store.saveSession(after(own, open)));
      const s = await read();
      expect([s.activeMs, s.items[0]!.activeMs, s.cloud?.added]).toEqual([own + 30_000, own + 30_000, 30_000]);
    }
    const solved = { ...puzzle('completed', { completed: true, correct: 4 }), id: open.id };
    await tab.do((app) => app.store.saveSession(after(90_000, solved)));
    const s = await read();
    expect([s.activeMs, 'cloud' in s]).toEqual([120_000, false]);
  });

  it.each([
    ['stored', false],
    ['only in the tab', true],
  ])('the board of a puzzle goes with its end (%s)', async (_, refused) => {
    const tab = await new Lab().device(null);
    refuses(tab, refused);
    const open = puzzle('active');
    const { id } = open;
    const play = { id, schema: 1, kind: 'futoshiki', puzzleId: 'P', updatedAt: T, puzzle: {}, state: {} };
    const boards = () =>
      tab.do(async ({ store }) => [(await store.getPlay(id))?.puzzleId, [...(await store.listPlayIds())]]);
    await tab.do((app) => app.store.saveSession(open, { play }));
    expect(await boards()).toEqual(['P', [id]]);
    await tab.do((app) => app.store.saveSession({ ...puzzle('completed'), id }));
    expect(await boards()).toEqual([undefined, []]);
  });

  it('a deletion waits a second at most until the cloud layer has remembered it', async () => {
    const lab = new Lab();
    const tab = await lab.device(null);
    await tab.do((app) => app.store.putItem(note('a', 'x')));
    const [deleting, nothing] = [() => new Promise<never>(() => undefined), () => undefined];
    await tab.do((app) => app.store.setResultsSyncHook({ saved: nothing, deleting, deleted: nothing }));
    void tab.start((app) => app.store.deleteItem('note:a'));
    await lab.elapse(999);
    expect(await textOf(tab, 'a')).toBe('x');
    await lab.elapse(1);
    expect(await textOf(tab, 'a')).toBeUndefined();
  });
});

describe('two tabs', () => {
  it('no change of a record is lost, however they interleave', async () => {
    const tabs = await twoTabs();
    const add = (page: Page) =>
      page.do((app) => app.store.changeItem<number>('count', 'pref', (n) => ((n as number | undefined) ?? 0) + 1));
    await Promise.all(Array.from({ length: 20 }, (_, i) => add(tabs[i % 2]!)));
    for (const page of tabs) expect((await page.do((app) => app.store.getItem('count')))?.data).toBe(20);
  });

  it('a puzzle is replaced only while it is the one that was read, and never once it is over', async () => {
    const [tab, other] = await twoTabs();
    const open = puzzle('active');
    const read = () => tab.do((app) => app.store.getPuzzle(open.id));
    const next = { session: { ...open, activeMs: 5 * MINUTE }, play: null };
    const replace = async (was: Awaited<ReturnType<typeof read>>, by: typeof next | null) =>
      tab.do((app) => app.store.replacePuzzle(open.id, was, by));
    await tab.do((app) => app.store.saveSession(open));
    const seen = await read();
    await other.do((app) => app.store.saveSession({ ...open, activeMs: 2 * MINUTE }));
    expect(await replace(seen, next)).toBe(false);
    expect((await read())!.session.activeMs).toBe(2 * MINUTE);
    expect(await replace(await read(), next)).toBe(true);
    expect((await read())!.session.activeMs).toBe(5 * MINUTE);
    await other.do((app) => app.store.saveSession({ ...puzzle('completed'), id: open.id }));
    const over = await read();
    expect([await replace(over, next), await replace(over, null)]).toEqual([false, false]);
    expect((await read())!.session.status).toBe('completed');
  });

  it('a change is never older than what it changes, and reading creates no database', async () => {
    const [tab, other] = await twoTabs();
    expect(await shown(tab)).toEqual({ sessions: [], items: [] });
    expect(tab.device.databases.get(RESULTS)?.version ?? 0).toBe(0);
    await tab.do((app) => app.store.putItem(note('a', 'one', T + 100)));
    const later = await other.do((app) => app.store.putItem(note('a', 'two', T)));
    expect(later.updatedAt).toBe(T + 101);
    expect(await other.do((app) => app.store.changeItem('note:a', 'note', () => undefined))).toBeUndefined();
    expect(await textOf(tab, 'a')).toBe('two');
  });
});

describe('what arrives from the account', () => {
  const latest = (here: PersonalItem | undefined, item: PersonalItem) =>
    here && here.updatedAt > item.updatedAt ? here : item;
  const receive = (page: Page, rows: Received[]) => page.do((app) => app.store.receive(rows, latest));
  const gone = (id: string, kind: 'item' | 'session', at: number): Received => ({ id, doc: { deleted: kind, at } });
  const item = (i: PersonalItem): Received => ({ id: i.id, doc: { item: i } });
  const session = (s: LearningSession): Received => ({ id: s.id, doc: { session: s } });

  it('replaces what is older; what is newer here stays, and the result says so', async () => {
    const tab = await new Lab().device(null);
    await tab.do((app) => app.store.putItem(note('old', 'here')));
    expect(await receive(tab, [item(note('old', 'there', T + 1)), item(note('new', 'there'))])).toBe(false);
    expect([await textOf(tab, 'old'), await textOf(tab, 'new')]).toEqual(['there', 'there']);
    await tab.do((app) => app.store.putItem(note('old', 'again', T + 5)));
    expect(await receive(tab, [item(note('old', 'late', T + 2))])).toBe(true);
    expect(await textOf(tab, 'old')).toBe('again');
  });

  it('of two unfinished states of an exercise session the later one stands', async () => {
    const tab = await new Lab().device(null);
    const open = result(1, { status: 'active', endedAt: null });
    const at = (minute: number, activeMs: number) => ({ ...open, updatedAt: T + minute * MINUTE, activeMs });
    const stored = async () => {
      const s = (await tab.do((app) => app.store.getSession(open.id)))!;
      return [s.activeMs, s.updatedAt - T];
    };
    await tab.do((app) => app.store.saveSession(at(5, 1)));
    await receive(tab, [session(at(2, 2))]);
    expect(await stored()).toEqual([1, 5 * MINUTE]);
    await receive(tab, [session(at(9, 3))]);
    expect(await stored()).toEqual([3, 9 * MINUTE]);
    // (saved by a device whose clock is behind: it is later all the same)
    await tab.do((app) => app.store.saveSession(at(7, 4)));
    expect(await stored()).toEqual([4, 9 * MINUTE + 1]);
  });

  it('a deletion does not reach what was changed here after it', async () => {
    const tab = await new Lab().device(null);
    const [before, after] = [result(1), result(2)];
    for (const s of [before, after]) await tab.do((app) => app.store.saveSession(s));
    for (const n of [note('before', 'x', T), note('after', 'y', T + 10)]) await tab.do((app) => app.store.putItem(n));
    const ahead = await receive(tab, [
      gone(before.id, 'session', before.updatedAt),
      gone(after.id, 'session', after.updatedAt - 1),
      gone('note:before', 'item', T),
      gone('note:after', 'item', T + 9),
    ]);
    expect(ahead).toBe(true);
    expect(await shown(tab)).toEqual({ sessions: [after.id], items: ['note:after'] });
    // deletions alone do not create the database
    const fresh = await new Lab().device(null);
    expect(await receive(fresh, [gone('note:x', 'item', T)])).toBe(false);
    expect(fresh.device.databases.get(RESULTS)?.version ?? 0).toBe(0);
  });

  it('an unfinished puzzle stays; of two ends the better one stands', async () => {
    const tab = await new Lab().device(null);
    const open = puzzle('active');
    await tab.do((app) => app.store.saveSession(open));
    const other = { ...open, updatedAt: open.updatedAt + 5 * MINUTE };
    await receive(tab, [session(other), gone(open.id, 'session', other.updatedAt)]);
    expect(await tab.do((app) => app.store.getSession(open.id))).toMatchObject({
      status: 'active',
      updatedAt: T + 9 * MINUTE,
    });

    const [stopped, solved] = [puzzle('completed'), puzzle('completed', { completed: true, correct: 4 })];
    for (const [first, second, ahead] of [
      [stopped, solved, false],
      [solved, stopped, true],
    ] as const) {
      const id = `${first.id}-${ahead}`;
      await tab.do((app) => app.store.saveSession({ ...first, id }));
      expect(await receive(tab, [session({ ...second, id })])).toBe(ahead);
      const s = await tab.do((app) => app.store.getSession(id));
      expect((s!.items[0] as PuzzleItem).completed).toBe(true);
    }
  });

  it('is stored completely or not at all, and a damaged record does not stop the others', async () => {
    const tab = await new Lab().device(null);
    await tab.do((app) => app.store.putItem(note('a', 'here')));
    refuses(tab, true);
    const rows = [item(note('a', 'there', T + 1)), item(note('b', 'there'))];
    await expect(receive(tab, rows)).rejects.toMatchObject({ name: 'QuotaExceededError' });
    expect(await shown(tab)).toEqual({ sessions: [], items: ['note:a'] });
    expect(tab.app.store.unsavedCount()).toBe(0);
    refuses(tab, false);
    const damaged = { id: 'x', doc: { session: { id: 'x', status: 'completed' } as LearningSession } };
    await receive(tab, [damaged, ...rows]);
    expect((await shown(tab)).items).toEqual(['note:a', 'note:b']);
  });
});
