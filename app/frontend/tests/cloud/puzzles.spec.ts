// Algevia 4.0 Release Z (G06, D-89): one unfinished puzzle on several of the owner's devices, in real browsers against the
// real Worker on a local D1. The rules themselves are tested with random histories in tests/unit/puzzle-sync.test.ts; here
// the pages, the databases, the triggers and the Worker work together. Synthetic data only.
import { test, expect, type Browser, type Page } from '@playwright/test';
import { generateSliding } from '../../src/engines/logic/sliding.ts';
import { API } from './cloud.config.ts';
import {
  APP,
  expectState,
  openDevice,
  setUpSync,
  signIn,
  signInAgain,
  syncNow,
  syncOnce,
  type Device,
} from './device.ts';
import { RealWorker } from './real-worker.ts';

let w: RealWorker;
test.beforeEach(async () => {
  w = await new RealWorker(API, APP).start();
});
test.afterEach(async () => {
  await w.stop();
  expect(w.problems).toEqual([]);
});

const P = generateSliding(1, 'r1')!;
/** the tiles that solve it, in order */
const S = P.solution;

interface Row {
  id: string;
  activity: string;
  ended: string | null;
  rev: number;
  body: string | null;
  deleted_at: number | null;
}
const rows = async () =>
  (await w.rows('SELECT id, activity, ended, rev, body, deleted_at FROM puzzle_snapshots')) as unknown as Row[];
interface Session {
  id: string;
  status: string;
  activeMs: number;
  repeatOf?: string;
  items: { hints: number; again?: boolean; correct: number }[];
}
/** The sessions stored on this device, oldest first. */
const sessions = (page: Page) =>
  page.evaluate(async () => {
    // opening it here would create it without the app's stores
    if (!(await indexedDB.databases()).some((d) => d.name === 'algevia-results')) return [];
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('algevia-results');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const all = await new Promise<unknown[]>((res) => {
      const r = db.transaction('sessions').objectStore('sessions').getAll();
      r.onsuccess = () => res(r.result);
    });
    db.close();
    return (all as { startedAt: number }[]).sort((x, y) => x.startedAt - y.startedAt);
  }) as Promise<unknown> as Promise<Session[]>;

async function begin(page: Page) {
  await page.goto('./#/logic?k=sliding&l=1&s=r1');
  await expect(page.getByTestId('logic-id')).toHaveText(P.id);
}
const saved = (page: Page) => expect(page.getByTestId('save-state')).toHaveAttribute('data-state', 'saved');
async function slide(page: Page, ...tiles: number[]) {
  for (const t of tiles) await page.getByTestId('sliding-board').locator(`[data-tile="${t}"]`).click();
  await saved(page);
}
/** The board and the number of moves, as the player sees them. */
const look = async (page: Page) =>
  (await page.getByTestId('sliding-board').evaluate((b) => [...b.children].map((e) => e.textContent).join(','))) +
  (await page.getByTestId('sliding-moves').innerText()).split('·')[0];
async function resume(page: Page) {
  await page.goto('./#/workspace');
  await page.getByTestId('unfinished-resume').click();
  await expect(page.getByTestId('sliding-board')).toBeVisible();
}
/** A cycle while the page stays where it is (the browser says that the connection is back). */
const cycleHere = (page: Page) => page.evaluate(() => void dispatchEvent(new Event('online')));

/** Two devices of the owner that know the same puzzle, two moves in. */
async function pair(browser: Browser, also: ('results' | 'puzzles')[] = ['puzzles']): Promise<[Device, Device]> {
  const a = await openDevice(w, browser);
  await begin(a.page);
  await slide(a.page, S[0]!, S[1]!);
  await signIn(a.page);
  await setUpSync(a.page, { also });
  const b = await openDevice(w, browser);
  await signIn(b.page);
  await setUpSync(b.page, { also });
  expect(await sessions(b.page)).toHaveLength(1);
  return [a, b];
}

test('an unfinished puzzle leaves the device only on its own consent, continues on another device and ends once', async ({
  browser,
}) => {
  const a = await openDevice(w, browser);
  await begin(a.page);
  await slide(a.page, S[0]!, S[1]!);
  await a.page.getByTestId('logic-hint').click();
  await saved(a.page);
  await expect(a.page.getByTestId('save-state')).toHaveText('Saved on this device');
  const board = await look(a.page);
  await signIn(a.page);
  // every other category is on, this one is not
  await setUpSync(a.page, { also: ['results', 'items', 'learning'] });
  await a.page.goto('./#/workspace');
  await expect(a.page.getByTestId('unfinished-item')).toHaveCount(1);
  await expect(a.page.getByTestId('unfinished-account')).toHaveCount(0);
  expect(await rows()).toEqual([]);
  expect(await w.rows('SELECT id FROM puzzle_sessions')).toEqual([]);
  expect(JSON.stringify(w.calls)).not.toContain('puzzle_snapshot');

  await a.page.goto('./#/settings');
  await a.page.getByTestId('sync-puzzles-toggle').check();
  await expect.poll(async () => (await rows()).length).toBe(1);
  const [row] = await rows();
  expect(row).toMatchObject({ activity: 'sliding', ended: null, deleted_at: null });
  expect(row!.body).not.toMatch(/token|refresh|Bearer/i);
  await a.page.goto('./#/workspace');
  await expect(a.page.getByTestId('unfinished-account')).toHaveText('synchronised');

  const b = await openDevice(w, browser);
  await signIn(b.page);
  await setUpSync(b.page);
  expect(await sessions(b.page)).toEqual([]); // nothing before this device's own consent
  await b.page.getByTestId('sync-puzzles-toggle').check();
  await syncOnce(b.page);
  await resume(b.page);
  await expect.poll(() => look(b.page)).toBe(board);
  const [mine] = await sessions(a.page);
  const [theirs] = await sessions(b.page);
  expect(theirs).toMatchObject({ id: mine!.id, status: 'active' });
  expect(theirs!.items[0]!.hints).toBe(1);
  await slide(b.page, S[2]!, S[3]!);
  const further = await look(b.page);
  await syncOnce(b.page);
  const spent = (await sessions(b.page))[0]!.activeMs;
  expect(spent).toBeGreaterThan(mine!.activeMs);

  await syncOnce(a.page);
  await resume(a.page);
  await expect.poll(() => look(a.page)).toBe(further);
  await expect(a.page.getByTestId('version-bar')).toHaveCount(0); // nothing had to be chosen
  expect((await sessions(a.page))[0]!.activeMs).toBeGreaterThanOrEqual(spent);
  await slide(a.page, ...S.slice(4));
  await expect(a.page.getByTestId('logic-status')).toContainText('Solved');
  await expect.poll(async () => (await sessions(a.page)).map((s) => s.status)).toEqual(['completed']);
  await syncOnce(a.page);
  expect(await rows()).toMatchObject([{ id: mine!.id, ended: 'completed', body: '{}' }]);
  expect((await rows())[0]!.deleted_at).not.toBeNull();

  // on B it is over; its result comes only with the consent for results, and only once
  await syncOnce(b.page);
  expect(await sessions(b.page)).toEqual([]);
  await b.page.getByTestId('sync-results-toggle').check();
  await syncOnce(b.page);
  await expect
    .poll(async () => (await sessions(b.page)).map((s) => [s.id, s.status]))
    .toEqual([[mine!.id, 'completed']]);
  await b.page.goto('./#/workspace');
  await expect(b.page.getByTestId('unfinished-item')).toHaveCount(0);
  await expect(b.page.getByTestId('kept-versions')).toHaveCount(0);
  await a.context.close();
  await b.context.close();
});

test('progress on both devices: the owner chooses, and the other version is kept', async ({ browser }) => {
  const [a, b] = await pair(browser);
  await resume(a.page);
  await slide(a.page, S[2]!);
  const ofA = await look(a.page);
  await resume(b.page);
  await slide(b.page, S[1]!); // the same tile back: another way
  const ofB = await look(b.page);
  expect(ofB).not.toBe(ofA);
  await syncOnce(a.page);
  const before = (await rows())[0]!;
  await syncOnce(b.page);
  expect((await rows())[0]).toEqual(before); // nothing is overwritten in the account before the choice
  await expect(b.page.getByTestId('sync-undecided')).toContainText('two versions: 1');
  await b.page.getByTestId('sync-undecided').getByRole('link').click();
  const choice = b.page.getByTestId('version-choice');
  await expect(choice).toHaveAttribute('data-state', 'conflict');
  await expect(choice.getByRole('table')).toBeVisible();

  // the puzzle can be opened as it is here; the same question stands above it
  await b.page.getByTestId('unfinished-resume').click();
  await expect.poll(() => look(b.page)).toBe(ofB);
  await expect(b.page.getByTestId('version-bar')).toBeVisible();
  await b.page.getByTestId('version-take').click();
  await expect.poll(() => look(b.page)).toBe(ofA);
  await expect(b.page.getByTestId('version-bar')).toHaveCount(0);
  await slide(b.page, S[3]!); // and it goes on from there
  await syncOnce(b.page);
  const s = await sessions(b.page);
  expect(s).toHaveLength(1);

  // the version of B is kept and can be opened as an attempt of its own
  await b.page.goto('./#/workspace');
  await expect(b.page.getByTestId('kept-version')).toHaveCount(1);
  await expect(b.page.getByTestId('kept-version')).toContainText('you chose the other version');
  await b.page.getByTestId('kept-open').click();
  await expect.poll(() => look(b.page)).toBe(ofB);
  const both = await sessions(b.page);
  expect(both).toHaveLength(2);
  expect(both[1]).toMatchObject({ status: 'active', repeatOf: s[0]!.id, items: [{ again: true }] });
  await b.page.goto('./#/workspace');
  await expect(b.page.getByTestId('unfinished-item')).toHaveCount(2);
  await expect(b.page.getByTestId('kept-versions')).toHaveCount(0);

  // A follows without a question
  await syncOnce(b.page);
  await syncOnce(a.page);
  await a.page.goto('./#/workspace');
  await expect(a.page.getByTestId('unfinished-item')).toHaveCount(2);
  await expect(a.page.getByTestId('version-choice')).toHaveCount(0);
  await a.context.close();
  await b.context.close();
});

test('a puzzle that is open is never replaced under the player’s hands', async ({ browser }) => {
  const [a, b] = await pair(browser);
  await resume(a.page);
  const mine = await look(a.page);
  await resume(b.page);
  await slide(b.page, S[2]!);
  const theirs = await look(b.page);
  await syncOnce(b.page);

  await cycleHere(a.page);
  const bar = a.page.getByTestId('version-bar');
  await expect(bar.getByTestId('version-choice')).toHaveAttribute('data-state', 'newer');
  expect(await look(a.page)).toBe(mine);
  await expect(a.page.getByTestId('save-state')).toHaveCount(0); // nothing was played here
  await a.page.getByTestId('version-take').click();
  await expect.poll(() => look(a.page)).toBe(theirs);
  await slide(a.page, S[3]!);
  await expect(a.page.getByTestId('save-state')).toContainText('waiting to be synchronised');
  await syncOnce(a.page);

  // the other way round: this device stays with its own version, the newer one is kept
  await resume(b.page);
  await cycleHere(b.page);
  await expect(b.page.getByTestId('version-choice')).toHaveAttribute('data-state', 'newer');
  await b.page.getByTestId('version-stay').click();
  await expect(b.page.getByTestId('version-bar')).toHaveCount(0);
  expect(await look(b.page)).toBe(theirs);
  await slide(b.page, S[2]!);
  await syncOnce(b.page);
  await b.page.goto('./#/workspace');
  await expect(b.page.getByTestId('kept-version')).toHaveCount(1);
  await syncOnce(a.page);
  await resume(a.page);
  await expect.poll(() => look(a.page)).toBe(await (async () => (await resume(b.page), look(b.page)))());
  await a.context.close();
  await b.context.close();
});

test('finished on another device while it is open here: one result, and the progress here is kept', async ({
  browser,
}) => {
  const [a, b] = await pair(browser, ['results', 'puzzles']);
  await resume(a.page);
  await slide(a.page, S[1]!); // another way than B
  await resume(b.page);
  await slide(b.page, ...S.slice(2));
  await expect(b.page.getByTestId('logic-status')).toContainText('Solved');
  await expect.poll(async () => (await sessions(b.page)).map((s) => s.status)).toEqual(['completed']);
  await syncOnce(b.page);

  await cycleHere(a.page);
  await expect(a.page.getByTestId('version-choice')).toHaveAttribute('data-state', 'ended');
  expect((await sessions(a.page)).map((s) => s.status)).toEqual(['active']);
  await a.page.getByTestId('version-take').click(); // "Close this puzzle"
  await expect(a.page.getByTestId('version-bar')).toHaveCount(0);
  await expect.poll(async () => (await sessions(a.page)).map((s) => s.status)).toEqual(['completed']);
  await a.page.goto('./#/workspace');
  await expect(a.page.getByTestId('unfinished-item')).toHaveCount(0);
  await expect(a.page.getByTestId('kept-version')).toContainText('the puzzle ended on another device');
  await a.page.getByTestId('kept-delete').click();
  await a.page.getByTestId('kept-delete-confirm').click();
  await expect(a.page.getByTestId('kept-versions')).toHaveCount(0);
  await a.page.goto('./#/history');
  await expect(a.page.getByTestId('history-row')).toHaveCount(1);
  await syncOnce(a.page);
  await syncOnce(b.page);
  expect(await w.rows('SELECT status FROM puzzle_sessions')).toEqual([{ status: 'completed' }]);
  expect((await sessions(b.page)).map((s) => s.status)).toEqual(['completed']);
  await a.context.close();
  await b.context.close();
});

test('no write per move; offline work and a lost answer are sent once, and no time is counted twice', async ({
  browser,
}) => {
  const a = await openDevice(w, browser);
  await signIn(a.page);
  await setUpSync(a.page, { also: ['puzzles'] });
  const pushes = () => w.calls.filter((c) => c.path === '/v1/sync/push').length;
  const before = pushes();
  await begin(a.page);
  const start = Date.now();
  await slide(a.page, S[0]!, S[1]!, S[1]!, S[1]!, S[2]!, S[2]!, S[2]!);
  await expect(a.page.getByTestId('save-state')).toHaveAttribute('data-account', 'pending');
  expect(pushes()).toBe(before);
  // left: its state goes out by itself, in one request
  await a.page.goto('./#/dashboard');
  await expect.poll(pushes, { timeout: 40_000 }).toBe(before + 1);
  await expect.poll(async () => (await rows()).length).toBe(1);

  // without a connection the game goes on; what is waiting is shown as waiting
  w.fault = 'down';
  await resume(a.page);
  await slide(a.page, S[3]!);
  await a.page.goto('./#/settings');
  await syncNow(a.page);
  await expectState(a.page, 'offline');
  await a.page.goto('./#/workspace');
  await expect(a.page.getByTestId('unfinished-account')).toHaveText('waiting to be synchronised');
  // the connection is back, but the first answer gets lost after the account has stored the state
  w.fault = 'drop-response';
  w.faultPath = '/v1/sync/push';
  w.faultCount = 1;
  await a.page.goto('./#/settings');
  await syncNow(a.page);
  await expect.poll(() => w.faultCount).toBe(0);
  await resume(a.page);
  await slide(a.page, S[4]!); // the state changes before the next try
  w.fault = null;
  await syncOnce(a.page);
  await a.page.goto('./#/workspace');
  await expect(a.page.getByTestId('unfinished-account')).toHaveText('synchronised');
  await expect(a.page.getByTestId('version-choice')).toHaveCount(0); // its own state is recognised
  const [s] = await sessions(a.page);
  const [row] = await rows();
  const doc = JSON.parse(row!.body!) as { session: { activeMs: number }; times: Record<string, number> };
  expect(doc.session.activeMs).toBe(s!.activeMs);
  expect(Object.values(doc.times)).toEqual([s!.activeMs]);
  expect(s!.activeMs).toBeLessThanOrEqual(Date.now() - start);

  // discarded here: over in the account too, without its state
  await a.page.getByTestId('unfinished-discard').click();
  await expect(a.page.getByRole('group', { name: /your other devices/ })).toBeVisible();
  await a.page.getByTestId('unfinished-discard-confirm').click();
  await syncOnce(a.page);
  expect(await rows()).toMatchObject([{ ended: 'abandoned', body: '{}' }]);
  await a.context.close();
});

test('deleting this device’s sync data keeps its unfinished puzzle, and turning sync on again asks nothing', async ({
  browser,
}) => {
  const [a, b] = await pair(browser);
  await resume(b.page);
  await slide(b.page, S[2]!);
  await syncOnce(b.page);
  await syncOnce(a.page);
  const [was] = await sessions(a.page);
  const second = await a.context.newPage(); // another tab that uses the same data
  await second.goto('./#/workspace');
  await expect(second.getByTestId('unfinished-account')).toHaveText('synchronised');
  const databases = () => a.page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
  await a.page.getByRole('button', { name: 'Delete this device’s sync data' }).click();
  await a.page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect.poll(databases).not.toContain('algevia-personal');
  await second.goto('./#/dashboard');
  await second.goto('./#/workspace');
  await expect(second.getByTestId('unfinished-item')).toHaveCount(1);
  await expect(second.getByTestId('unfinished-account')).toHaveCount(0);
  await second.close();
  expect(await databases()).toEqual(['algevia-results']); // and no tab has created it again
  await resume(a.page);
  await slide(a.page, S[3]!);
  const board = await look(a.page);
  await signInAgain(a.page);
  await setUpSync(a.page, { also: ['puzzles'] });
  await syncOnce(a.page);
  await a.page.goto('./#/workspace');
  await expect(a.page.getByTestId('unfinished-item')).toHaveCount(1);
  await expect(a.page.getByTestId('version-choice')).toHaveCount(0);
  await expect(a.page.getByTestId('unfinished-account')).toHaveText('synchronised');
  const [now] = await sessions(a.page);
  expect(now!.id).toBe(was!.id);
  await syncOnce(b.page);
  await resume(b.page);
  await expect.poll(() => look(b.page)).toBe(board);
  await expect(b.page.getByTestId('version-bar')).toHaveCount(0);
  // the time of both devices, each counted once
  expect((await sessions(b.page))[0]!.activeMs - now!.activeMs).toBeLessThan(10_000);
  await a.context.close();
  await b.context.close();
});
