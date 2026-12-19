// O-09 / CL-004: offline-first sync of favourites and settings, in a real browser (IndexedDB, Web Locks,
// BroadcastChannel) against the REAL Worker on an in-memory local D1 (tests/cloud/real-worker.ts). Synthetic data only.
import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { API } from './cloud.config.ts';
import { RealWorker } from './real-worker.ts';

const APP = 'http://127.0.0.1:4174/';
const FAV_KEY = 'algevia:v2:favorites';
const SET_KEY = 'algevia:v2:settings';

const fav = (n: number) => ({ id: `C01-A-L1-${String(n).padStart(6, '0')}`, category: 'C01-A', kind: 'math' });
const GEN = { id: 'G-C04-L2-E2E0000001', category: 'C04', kind: 'math', seed: 'e2e-seed-1', difficulty: 2 };

let w: RealWorker;
test.beforeEach(async () => {
  w = await new RealWorker(API, APP).start();
});
test.afterEach(async () => {
  await w.stop();
  expect(w.problems).toEqual([]); // nothing reached the real GitHub
});

async function prepare(page: Page, local: { favorites?: unknown[]; settings?: Record<string, unknown> }) {
  await page.goto('./#/dashboard');
  await page.evaluate(
    ([fk, sk, l]) => {
      localStorage.setItem(sk, JSON.stringify({ language: 'en', ...(l.settings ?? {}) }));
      if (l.favorites) localStorage.setItem(fk, JSON.stringify(l.favorites));
    },
    [FAV_KEY, SET_KEY, local] as const,
  );
  await page.reload(); // settings and favourites are read once at start-up
}

async function newDevice(browser: Browser, local: Parameters<typeof prepare>[1] = {}) {
  const context = await browser.newContext({ baseURL: APP, viewport: { width: 1366, height: 900 } });
  await w.install(context);
  const page = await context.newPage();
  await prepare(page, local);
  return { context, page };
}

async function signIn(page: Page) {
  await page.goto('./#/settings');
  await page.getByRole('button', { name: 'Turn on cloud sign-in' }).click();
  await signInAgain(page);
}

/** After a reload or restart the cloud is still on, but the session (memory only, D-56) is gone. */
async function signInAgain(page: Page) {
  await page.goto('./#/settings');
  await page.getByRole('button', { name: 'Sign in with GitHub' }).click();
  await expect(page.getByTestId('cloud-status')).toHaveText(/^Signed in as the owner/);
}

const state = (page: Page) => page.getByTestId('sync-status');
async function expectState(page: Page, s: string) {
  await expect(state(page)).toHaveAttribute('data-state', s);
}

async function setUpSync(page: Page, opts: { display?: boolean; useDevice?: boolean } = {}) {
  await page.getByRole('button', { name: 'Set up sync…' }).click();
  await expect(page.getByTestId('sync-preview')).toBeVisible();
  if (opts.display) await page.getByLabel('Also sync display and font settings on this device').check();
  if (opts.useDevice) await page.getByLabel('replace them with this device’s settings').check();
  await page.getByTestId('sync-consent').check();
  await page.getByRole('button', { name: 'Start syncing' }).click();
  await expectState(page, 'synced');
}

async function syncNow(page: Page) {
  await page.getByRole('button', { name: 'Sync now' }).click();
}

const lsFavIds = (page: Page) =>
  page.evaluate((k) => (JSON.parse(localStorage.getItem(k) ?? '[]') as { id: string }[]).map((f) => f.id), FAV_KEY);
const lsSettings = (page: Page) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}') as Record<string, unknown>, SET_KEY);

/** The personal stores as JSON, plus the database version and store names. */
const personal = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('algevia-personal');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const all = (s: string) =>
      new Promise<unknown[]>((res) => {
        const r = db.transaction(s).objectStore(s).getAll();
        r.onsuccess = () => res(r.result);
      });
    const out = {
      version: db.version,
      stores: [...db.objectStoreNames].sort(),
      records: await all('records'),
      outbox: await all('outbox'),
      attention: await all('attention'),
      meta: await all('meta'),
    };
    db.close();
    return out;
  });

const favCount = async () => (await w.rows('SELECT count(*) AS n FROM favorites WHERE deleted_at IS NULL'))[0]!.n;
const serverRev = async () => (await w.rows("SELECT value FROM meta WHERE key = 'rev'"))[0]!.value as number;

test('explicit migration: preview, export first, consent; LocalStorage untouched; references only; no duplicates on repeat', async ({
  browser,
}) => {
  const settings = {
    defaultLevel: 4,
    theme: 'dark',
    arabic: { family: 'aref-ruqaa', size: 18, weight: 400, lineHeight: 1.8 },
    english: { family: 'inter', size: 15, weight: 400, lineHeight: 1.5 },
  };
  const favorites = [fav(1), fav(2), GEN, fav(999_999)];
  const { context, page } = await newDevice(browser, { favorites, settings });
  const before = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  await signIn(page);
  await expectState(page, 'local_only');
  await expect(state(page)).toHaveText('Local only — your favourites and settings stay on this device.');
  expect(w.calls.some((c) => c.path.startsWith('/v1/sync'))).toBe(false); // nothing is sent before consent

  await page.getByRole('button', { name: 'Set up sync…' }).click();
  const counts = page.getByTestId('sync-preview-counts');
  await expect(counts).toContainText('Favourites on this device: 4 — 3 will be added to your account.');
  await expect(counts).toContainText('1 favourite(s) cannot be synchronised yet');
  await expect(counts).toContainText('C01-A-L1-999999');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export a copy first' }).click();
  expect((await download).suggestedFilename()).toBe('algevia-settings.json');
  await expect(page.getByRole('button', { name: 'Start syncing' })).toBeDisabled(); // consent required
  await page.getByTestId('sync-consent').check();
  await page.getByRole('button', { name: 'Start syncing' }).click();
  await expectState(page, 'synced');
  await expect(page.getByTestId('sync-last')).toContainText('Last successful synchronisation:');
  await expect(page.getByTestId('sync-attention')).toContainText('C01-A-L1-999999: cannot be synchronised yet');

  expect(await favCount()).toBe(3);
  expect(await w.rows('SELECT kind, exercise_id, seed FROM exercise_refs ORDER BY exercise_id')).toEqual([
    { kind: 'corpus', exercise_id: 'C01-A-L1-000001', seed: null },
    { kind: 'corpus', exercise_id: 'C01-A-L1-000002', seed: null },
    { kind: 'generated', exercise_id: 'G-C04-L2-E2E0000001', seed: 'e2e-seed-1' },
  ]);
  // learning settings only (display and fonts stay on the device unless opted in)
  expect((await w.rows('SELECT key FROM preferences ORDER BY key')).map((r) => r.key)).toEqual([
    'answersVisible',
    'defaultLevel',
    'defaultQuantity',
    'language',
    'pdf',
    'shortcuts',
    'solutionsVisible',
  ]);
  // LocalStorage is neither cleared nor rewritten by the migration
  const after = await page.evaluate(() => JSON.parse(JSON.stringify({ ...localStorage })) as Record<string, string>);
  const was = JSON.parse(before) as Record<string, string>;
  expect(after[FAV_KEY]).toBe(was[FAV_KEY]);
  expect(after[SET_KEY]).toBe(was[SET_KEY]);
  // only references travel: no question, answer or worked solution in any request
  const pushes = w.calls.filter((c) => c.path === '/v1/sync/push');
  expect(pushes.length).toBeGreaterThan(0);
  for (const p of pushes) expect(p.body).not.toMatch(/latex|question|solutionSteps|answer"/);
  // the database: version 3, four personal stores and no credential store (D-56)
  const db = await personal(page);
  expect(db.version).toBe(3);
  expect(db.stores).toEqual(['attention', 'meta', 'outbox', 'records']);
  expect(db.outbox).toEqual([]);
  const text = JSON.stringify([db.records, db.outbox, db.attention, db.meta]);
  expect(text).not.toMatch(/a1\.|refresh|access_token|Bearer/);

  // repeating the migration (pause → resume) queues nothing new and writes nothing
  const rev = await serverRev();
  await page.getByRole('button', { name: 'Pause sync on this device' }).click();
  await expectState(page, 'paused');
  await page.getByRole('button', { name: 'Resume sync…' }).click();
  await expect(counts).toContainText('Favourites on this device: 4 — 0 will be added to your account.');
  await page.getByTestId('sync-consent').check();
  await page.getByRole('button', { name: 'Start syncing' }).click();
  await expectState(page, 'synced');
  expect(await serverRev()).toBe(rev);
  expect(await favCount()).toBe(3);
  await context.close();
});

test('two isolated browsers: concurrent offline edits converge, deletions propagate, last writer wins', async ({
  browser,
}) => {
  const a = await newDevice(browser, { favorites: [fav(1)], settings: { defaultLevel: 1 } });
  const b = await newDevice(browser, { favorites: [fav(2)], settings: { defaultLevel: 5 } });
  await signIn(a.page);
  await setUpSync(a.page);
  await signIn(b.page);
  await setUpSync(b.page); // keeps the account's settings: B adopts A's default level
  await expect.poll(() => lsFavIds(b.page)).toEqual(['C01-A-L1-000002', 'C01-A-L1-000001']);
  expect((await lsSettings(b.page)).defaultLevel).toBe(1);
  await syncNow(a.page);
  await expectState(a.page, 'synced');
  await expect.poll(() => lsFavIds(a.page)).toEqual(['C01-A-L1-000001', 'C01-A-L1-000002']);

  // both offline (API unreachable): A removes favourite 1 and sets level 2; B, later, sets level 3
  w.fault = 'down';
  await a.page.goto('./#/favorites');
  await a.page.getByRole('button', { name: 'Remove favorite' }).first().click();
  await a.page.goto('./#/settings');
  await a.page.getByLabel('Default difficulty').selectOption('2');
  await syncNow(a.page);
  await expectState(a.page, 'offline');
  await expect(state(a.page)).toContainText('2 change(s) are saved on this device');
  await b.page.waitForTimeout(20);
  await b.page.getByLabel('Default difficulty').selectOption('3');
  await syncNow(b.page);
  await expectState(b.page, 'offline');

  // back online: A first, then B, then A again — both end with the same data
  w.fault = null;
  await syncNow(a.page);
  await expectState(a.page, 'synced');
  await syncNow(b.page);
  await expectState(b.page, 'synced');
  await syncNow(a.page);
  await expectState(a.page, 'synced');
  for (const p of [a.page, b.page]) {
    await expect.poll(() => lsFavIds(p)).toEqual(['C01-A-L1-000002']);
    await expect.poll(async () => (await lsSettings(p)).defaultLevel).toBe(3); // B's edit was later
  }
  expect(await w.rows("SELECT value FROM preferences WHERE key = 'defaultLevel'")).toEqual([{ value: '3' }]);
  await a.context.close();
  await b.context.close();
});

test('offline edit survives a reload; after signing in again it syncs; a lost response is replayed without a second write', async ({
  page,
  context,
}) => {
  await w.install(context);
  await prepare(page, { favorites: [fav(1)] });
  await signIn(page);
  await setUpSync(page);

  w.fault = 'down';
  await page.getByLabel('Default difficulty').selectOption('2');
  await expect.poll(async () => (await personal(page)).outbox.length).toBe(1); // durable before any network
  await page.reload(); // the session was in memory: it is gone, the queued change is not
  await expect(page.getByTestId('sync-panel')).toBeVisible();
  await expectState(page, 'auth_required');
  await expect(state(page)).toHaveText('Sign in to sync. 1 change(s) are saved on this device and wait for you.');
  expect((await personal(page)).outbox).toHaveLength(1);

  // the Worker commits the push but every answer is lost (automatic retries included): the change stays queued and
  // each replay is a duplicate that writes nothing more
  w.fault = 'drop-response';
  w.faultPath = '/v1/sync/push';
  w.faultCount = Infinity;
  await signInAgain(page); // signing in starts a sync at once
  await expect.poll(() => w.rows("SELECT value FROM preferences WHERE key = 'defaultLevel'")).toEqual([{ value: '2' }]);
  await expectState(page, 'offline');
  expect((await personal(page)).outbox).toHaveLength(1); // still queued: the browser never saw a result
  const rev = await serverRev();
  w.fault = null;
  await syncNow(page);
  await expectState(page, 'synced');
  expect(await serverRev()).toBe(rev); // the replay was a duplicate
  expect((await personal(page)).outbox).toEqual([]);
});

test('partial failure: one rejected change goes to "needs attention", the rest is applied; resend works', async ({
  page,
  context,
}) => {
  await w.install(context);
  await prepare(page, { favorites: [] });
  await signIn(page);
  await setUpSync(page);
  w.fault = 'down';
  await page.getByLabel('Default difficulty').selectOption('2'); // older edit
  await expect.poll(async () => (await personal(page)).outbox.length).toBe(1);
  await page.waitForTimeout(30);
  const horizon = Date.now();
  await page.waitForTimeout(30);
  await page.getByLabel('Default batch quantity').selectOption('20'); // newer edit
  await expect.poll(async () => (await personal(page)).outbox.length).toBe(2);
  // the server pruned history up to `horizon`: the older edit can no longer be applied safely
  await w.run("UPDATE meta SET value = ?1 WHERE key = 'horizon_time'", horizon);
  w.fault = null;
  await syncNow(page);
  await expectState(page, 'synced');
  await expect(page.getByTestId('sync-attention')).toContainText(
    'default level: the server did not accept this change (the change is older than the account’s history).',
  );
  expect(
    await w.rows("SELECT key, value FROM preferences WHERE key IN ('defaultLevel', 'defaultQuantity') ORDER BY key"),
  ).toEqual([
    { key: 'defaultLevel', value: '3' }, // from the migration
    { key: 'defaultQuantity', value: '20' },
  ]);
  await page.getByRole('button', { name: 'Send again' }).click(); // re-sent as a new change (current time)
  await expect(page.getByTestId('sync-attention')).toHaveCount(0);
  await syncNow(page);
  await expect.poll(() => w.rows("SELECT value FROM preferences WHERE key = 'defaultLevel'")).toEqual([{ value: '2' }]);
  await expectState(page, 'synced');
});

test('interrupted pull resumes from the checkpoint; 250 server changes arrive in pages', async ({ page, context }) => {
  // 250 favourites already in the account (synthetic rows written directly)
  const statements: string[] = [];
  for (let i = 1; i <= 250; i++) {
    const id = `C02-L3-${String(i).padStart(6, '0')}`;
    statements.push(
      `INSERT INTO exercise_refs (kind, exercise_id, fingerprint, generator_version, dataset_version, category, difficulty) VALUES ('corpus', '${id}', '${(0xabc00000 + i).toString(16).padStart(16, '0')}', 'C02@2.1.0', '2.1.0', 'C02', 3)`,
      `UPDATE meta SET value = value + 1 WHERE key = 'rev'`,
      `INSERT INTO favorites (ref_id, device_id, mutation_id, changed_at, rev, deleted_at) VALUES ((SELECT id FROM exercise_refs WHERE exercise_id = '${id}'), '01JF0000000000000000000BBB', '01JF5N7M3H${String(i).padStart(16, '0')}', ${Date.now() - 100_000 + i}, (SELECT value FROM meta WHERE key = 'rev'), NULL)`,
    );
  }
  await w.db.batch(statements.map((s) => w.db.prepare(s)));
  await w.install(context);
  await prepare(page, { favorites: [] });
  await signIn(page);
  // the second page of the change feed fails
  w.fault = 'down';
  w.faultPath = '/v1/sync/changes';
  w.faultCount = 0;
  let feedCalls = 0;
  page.on('request', (r) => {
    if (r.url().includes('/v1/sync/changes') && ++feedCalls === 2) w.faultCount = 1;
  });
  await page.getByRole('button', { name: 'Set up sync…' }).click();
  await page.getByTestId('sync-consent').check();
  await page.getByRole('button', { name: 'Start syncing' }).click();
  await expectState(page, 'offline');
  const mid = await personal(page);
  expect(mid.meta).toContain(200); // checkpoint after the first committed page
  expect(await lsFavIds(page)).toHaveLength(200);
  w.fault = null;
  await syncNow(page);
  await expectState(page, 'synced');
  expect(await lsFavIds(page)).toHaveLength(250);
});

test('expired or revoked session: sync stops with "Sign in to sync", keeps the queue; unauthorised calls are refused', async ({
  page,
  context,
}) => {
  await w.install(context);
  await prepare(page, { favorites: [fav(1)] });
  await signIn(page);
  await setUpSync(page);
  // unauthorised requests from the page: no token, a forged token
  const statuses = await page.evaluate(async (api) => {
    const out: number[] = [];
    for (const auth of [undefined, 'Bearer a1.forged']) {
      const r = await fetch(`${api}/v1/sync/changes?since=0`, { headers: auth ? { Authorization: auth } : {} });
      out.push(r.status);
    }
    return out;
  }, API);
  expect(statuses).toEqual([401, 401]);
  await w.run('UPDATE sessions SET revoked_at = ?1', Date.now()); // revoked from another device
  await page.getByLabel('Default difficulty').selectOption('5');
  await syncNow(page);
  await expectState(page, 'auth_required');
  await expect(state(page)).toHaveText('Sign in to sync. 1 change(s) are saved on this device and wait for you.');
  expect((await personal(page)).outbox).toHaveLength(1);
  await page.reload();
  await expectState(page, 'auth_required'); // the queue survives the reload; nothing is sent without a session
  expect((await personal(page)).outbox).toHaveLength(1);
  await signInAgain(page);
  await expectState(page, 'synced'); // resumes only after a successful sign-in
  expect(await w.rows("SELECT value FROM preferences WHERE key = 'defaultLevel'")).toEqual([{ value: '5' }]);
});

test('browser storage full: the failure is shown, nothing is lost, recording resumes', async ({ page, context }) => {
  await context.addInitScript(() => {
    const w = window as unknown as { __quota?: boolean };
    for (const m of ['put', 'add'] as const) {
      const orig = IDBObjectStore.prototype[m];
      IDBObjectStore.prototype[m] = function (this: IDBObjectStore, ...args: unknown[]) {
        if (w.__quota && this.name !== 'meta') throw new DOMException('quota', 'QuotaExceededError');
        return (orig as (...a: unknown[]) => IDBRequest).apply(this, args);
      } as never;
    }
  });
  await w.install(context);
  await prepare(page, { favorites: [fav(1)] });
  await signIn(page);
  await setUpSync(page);
  await page.evaluate(() => ((window as unknown as { __quota: boolean }).__quota = true));
  await page.getByLabel('Default difficulty').selectOption('1');
  await expect(state(page)).toHaveText(/storage is full/);
  expect((await lsSettings(page)).defaultLevel).toBe(1); // the app kept the edit
  await page.evaluate(() => ((window as unknown as { __quota: boolean }).__quota = false));
  await syncNow(page);
  await expectState(page, 'synced');
  expect(await w.rows("SELECT value FROM preferences WHERE key = 'defaultLevel'")).toEqual([{ value: '1' }]);
});

test('turning the cloud off or signing out keeps unsynchronised changes and LocalStorage; nothing is sent', async ({
  page,
  context,
}) => {
  await w.install(context);
  await prepare(page, { favorites: [fav(1)] });
  await signIn(page);
  await setUpSync(page);
  w.fault = 'down';
  await page.getByLabel('Default difficulty').selectOption('2');
  await expect.poll(async () => (await personal(page)).outbox.length).toBe(1);
  const local = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  await page.getByRole('button', { name: 'Turn off on this device' }).click();
  await expect(page.getByTestId('cloud-msg')).toHaveText(
    'Cloud is off on this device. Its sync data and 1 unsynchronised change(s) are kept; turn the cloud on again to send them.',
  );
  expect(await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name))).toEqual([
    'algevia-personal',
  ]);
  expect((await personal(page)).outbox).toHaveLength(1);
  const kept = JSON.parse(await page.evaluate(() => JSON.stringify({ ...localStorage }))) as Record<string, string>;
  expect(kept[FAV_KEY]).toBe((JSON.parse(local) as Record<string, string>)[FAV_KEY]);
  expect(kept[SET_KEY]).toBe((JSON.parse(local) as Record<string, string>)[SET_KEY]);
  // practice still works, and nothing reaches the API while the cloud is off
  w.fault = null;
  const sent = w.calls.length;
  await page.goto('./#/favorites');
  await page.getByRole('button', { name: 'Remove favorite' }).first().click();
  await page.goto('./#/settings');
  await page.waitForTimeout(1000);
  expect(w.calls.length).toBe(sent);
  // turned on again: paused with the queue intact; signing in and resuming asks again before queuing the removal
  await page.getByRole('button', { name: 'Turn on cloud sign-in' }).click();
  await expectState(page, 'paused');
  await page.getByRole('button', { name: 'Sign in with GitHub' }).click();
  await page.getByRole('button', { name: 'Resume sync…' }).click();
  await expect(page.getByTestId('sync-preview-counts')).toContainText(
    '1 favourite(s) removed on this device since sync was paused will be removed from your account.',
  );
  await page.getByTestId('sync-consent').check();
  await page.getByRole('button', { name: 'Start syncing' }).click();
  await expectState(page, 'synced');
  expect(await favCount()).toBe(0);
  expect(await w.rows("SELECT value FROM preferences WHERE key = 'defaultLevel'")).toEqual([{ value: '2' }]);
});

test('a settings import that removes many favourites asks before deleting them in the account', async ({
  page,
  context,
}) => {
  await w.install(context);
  const many = Array.from({ length: 25 }, (_, i) => fav(i + 1));
  await prepare(page, { favorites: many });
  await signIn(page);
  await setUpSync(page);
  expect(await favCount()).toBe(25);
  const file = Buffer.from(
    JSON.stringify({ format: 'algevia-settings', version: 1, settings: { language: 'en' }, favorites: [fav(1)] }),
  );
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name: 'algevia-settings.json', mimeType: 'application/json', buffer: file });
  await expect(page.getByTestId('sync-mass')).toContainText('would remove 24 favourites from your account');
  await page.getByRole('button', { name: 'Keep them' }).click();
  await expect(page.getByTestId('sync-mass')).toHaveCount(0);
  await expect.poll(async () => (await lsFavIds(page)).length).toBe(25);
  expect(await favCount()).toBe(25);
});

test('service worker never stores a private API response', async ({ page, context }) => {
  await w.install(context);
  await prepare(page, { favorites: [fav(1)] });
  await page.evaluate(() => navigator.serviceWorker?.ready);
  await signIn(page);
  await setUpSync(page);
  await syncNow(page);
  await expectState(page, 'synced');
  const cached = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys())
      for (const req of await (await caches.open(name)).keys()) urls.push(req.url);
    return { count: urls.length, api: urls.filter((u) => u.includes('api.algevia.test')) };
  });
  expect(cached.count).toBeGreaterThan(0); // the app shell is cached …
  expect(cached.api).toEqual([]); // … the private API never is
});

test('server restored from an older backup (new epoch): the device sends everything it has again', async ({
  page,
  context,
}) => {
  await w.install(context);
  await prepare(page, { favorites: [fav(1), fav(2)], settings: { defaultLevel: 4 } });
  await signIn(page);
  await setUpSync(page);
  expect(await favCount()).toBe(2);
  // a restore: the rows written since the backup are gone and the epoch changes (docs/cloud/OFFLINE_SYNC.md §7)
  await w.run('DELETE FROM favorites');
  await w.run('DELETE FROM preferences');
  await w.run("UPDATE meta SET value = value + 1 WHERE key = 'epoch'");
  await syncNow(page);
  await expectState(page, 'synced');
  await expect.poll(favCount).toBe(2);
  expect(await w.rows("SELECT value FROM preferences WHERE key = 'defaultLevel'")).toEqual([{ value: '4' }]);
  expect(await lsFavIds(page)).toEqual(['C01-A-L1-000001', 'C01-A-L1-000002']); // nothing lost on the device
  const epoch = (await personal(page)).meta;
  expect(epoch).toContain(2); // the device now follows the new epoch
});

test('security upgrade (version 2 → 3): the stored refresh token and key are deleted; queued changes survive and sync after sign-in', async ({
  page,
  context,
}) => {
  await w.install(context);
  await prepare(page, { favorites: [fav(1)] });
  await signIn(page);
  await setUpSync(page);
  w.fault = 'down';
  await page.getByLabel('Default difficulty').selectOption('5');
  await expect.poll(async () => (await personal(page)).outbox.length).toBe(1);
  // rebuild the same data as a version 2 database of a CL-004 build, with a CL-003 refresh token and device key
  await page.goto('./icon.svg'); // same origin, no app code holding the database open
  await page.evaluate(async () => {
    const open = (v?: number, up?: (db: IDBDatabase) => void) =>
      new Promise<IDBDatabase>((res, rej) => {
        const r = v ? indexedDB.open('algevia-personal', v) : indexedDB.open('algevia-personal');
        if (up) r.onupgradeneeded = () => up(r.result);
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    const dump = async (db: IDBDatabase, store: string) =>
      new Promise<[IDBValidKey, unknown][]>((res) => {
        const out: [IDBValidKey, unknown][] = [];
        const c = db.transaction(store).objectStore(store).openCursor();
        c.onsuccess = () => {
          if (c.result) {
            out.push([c.result.key, c.result.value]);
            c.result.continue();
          } else res(out);
        };
      });
    const old = await open();
    const data: Record<string, [IDBValidKey, unknown][]> = {};
    for (const s of ['records', 'outbox', 'attention', 'meta']) data[s] = await dump(old, s);
    old.close();
    await new Promise<void>((res, rej) => {
      const d = indexedDB.deleteDatabase('algevia-personal');
      d.onsuccess = () => res();
      d.onerror = () => rej(d.error);
    });
    const keys = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, [
      'sign',
      'verify',
    ])) as CryptoKeyPair;
    const v2 = await open(2, (db) => {
      db.createObjectStore('auth');
      db.createObjectStore('records', { keyPath: 'id' });
      db.createObjectStore('outbox', { keyPath: 'seq' }).createIndex('record', 'record_id', { unique: false });
      db.createObjectStore('attention', { keyPath: 'id' });
      db.createObjectStore('meta');
    });
    await new Promise<void>((res) => {
      const t = v2.transaction(['auth', 'records', 'outbox', 'attention', 'meta'], 'readwrite');
      for (const [s, rows] of Object.entries(data))
        for (const [k, v] of rows) {
          if (s === 'meta') t.objectStore(s).put(v, k);
          else t.objectStore(s).put(v);
        }
      t.objectStore('auth').put(
        { sessionId: '01JF5N7M3H8Q2R4T6V8X0Z2B4D', refreshToken: 'SYNTHETIC-REFRESH-TOKEN', label: 'x', keys },
        'session',
      );
      t.oncomplete = () => res();
    });
    v2.close();
  });
  w.fault = null;
  await page.goto('./#/settings');
  await expectState(page, 'auth_required');
  const db = await personal(page);
  expect(db.version).toBe(3);
  expect(db.stores).toEqual(['attention', 'meta', 'outbox', 'records']); // the credential store is gone
  expect(db.outbox).toHaveLength(1); // the queued change is intact
  expect(JSON.stringify(db)).not.toContain('SYNTHETIC-REFRESH');
  expect(w.calls.filter((c) => c.path === '/v1/auth/refresh')).toEqual([]); // the old token was never used
  await signInAgain(page);
  await expectState(page, 'synced');
  expect(await w.rows("SELECT value FROM preferences WHERE key = 'defaultLevel'")).toEqual([{ value: '5' }]);
});

for (const [lang, width] of [
  ['ar', 360],
  ['en', 390],
  ['ar', 1366],
  ['en', 1366],
] as const) {
  test(`sync card in ${lang} at ${width} px: localized states, direction, no sideways scroll`, async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await w.install(context);
    await prepare(page, { favorites: [fav(1)], settings: { language: lang } });
    await page.goto('./#/settings');
    const on = lang === 'ar' ? 'تفعيل تسجيل الدخول السحابي' : 'Turn on cloud sign-in';
    await page.getByRole('button', { name: on }).click();
    await page.getByRole('button', { name: lang === 'ar' ? 'تسجيل الدخول عبر GitHub' : 'Sign in with GitHub' }).click();
    await expectState(page, 'local_only');
    await expect(state(page)).toHaveText(
      lang === 'ar'
        ? 'محلي فقط — تبقى مفضلتك وإعداداتك على هذا الجهاز.'
        : 'Local only — your favourites and settings stay on this device.',
    );
    await page.getByRole('button', { name: lang === 'ar' ? 'إعداد المزامنة…' : 'Set up sync…' }).click();
    await page.getByTestId('sync-consent').check();
    await page.getByRole('button', { name: lang === 'ar' ? 'ابدأ المزامنة' : 'Start syncing' }).click();
    await expectState(page, 'synced');
    await expect(state(page)).toHaveText(lang === 'ar' ? 'تمت المزامنة بالكامل.' : 'Fully synchronised.');
    expect(await page.evaluate(() => document.documentElement.dir)).toBe(lang === 'ar' ? 'rtl' : 'ltr');
    const overflow = await page.evaluate(() => {
      const panel = document.querySelector('[data-testid=sync-panel]')!.getBoundingClientRect();
      return {
        page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        outside: panel.left < 0 || panel.right > document.documentElement.clientWidth,
      };
    });
    expect(overflow).toEqual({ page: 0, outside: false });
  });
}

// D-62 (owner feedback FB-07): learning results sync only on the owner's separate choice, between devices of the
// same account; a completed session is final on the server; a deletion in Results History removes the account's copy.
async function practiseOnce(page: Page) {
  await page.goto('./#/math');
  await page.getByRole('button', { name: 'New batch' }).click();
  await expect(page.getByTestId('exercise').first()).toBeVisible();
  await page.getByRole('radio', { name: 'Practice' }).click();
  const item = page.getByTestId('practice-item').first();
  await item.locator('input').first().fill('999999');
  await item.getByTestId('check').click();
  await expect(item.getByTestId('outcome')).toHaveText(/Incorrect/);
  await page.getByRole('radio', { name: 'Browse' }).click(); // pauses the practice (Release N: 9 exercises untried)
  // "End" on Home completes it as it is (the test below needs a completed session)
  await page.goto('./#/dashboard');
  await page.getByTestId('continue-end').click();
  await expect(page.getByTestId('continue-item')).toHaveCount(0);
}
const historyRows = async (page: Page) => {
  await page.goto('./#/history');
  await expect(page.getByTestId('history-list').or(page.getByTestId('history-empty'))).toBeVisible();
  return page.getByTestId('history-row').count();
};
const sessionRows = () => w.rows('SELECT id, activity, mode, status, deleted_at, body FROM learning_sessions');

test('learning results: uploaded only on opt-in, shared with the owner’s other device, final once completed, deletable', async ({
  browser,
}) => {
  const a = await newDevice(browser);
  await practiseOnce(a.page);
  expect(await historyRows(a.page)).toBe(1);
  await signIn(a.page);
  await setUpSync(a.page); // favourites and settings only: the result stays on this device
  expect(await sessionRows()).toEqual([]);

  await a.page.getByTestId('sync-results-toggle').click(); // the owner's separate choice
  await syncNow(a.page);
  await expectState(a.page, 'synced');
  await expect.poll(async () => (await sessionRows()).length).toBe(1);
  const [row] = await sessionRows();
  expect(row).toMatchObject({ activity: 'math', mode: 'practice', status: 'completed', deleted_at: null });
  const body = JSON.parse(row!.body as string) as Record<string, unknown>;
  expect(body.id).toBe(row!.id);
  expect(JSON.stringify(body)).not.toMatch(/token|refresh|Bearer/i); // a session document, nothing else

  // a second device of the same owner: nothing arrives until it opts in too, then the result does
  const b = await newDevice(browser);
  await signIn(b.page);
  await setUpSync(b.page);
  expect(await historyRows(b.page)).toBe(0);
  await b.page.goto('./#/settings');
  await b.page.getByTestId('sync-results-toggle').click();
  await expectState(b.page, 'synced');
  await expect.poll(() => historyRows(b.page)).toBe(1);

  // the server keeps the completed session final: a stale "active" copy is superseded
  const before = (await sessionRows())[0]!.body;
  await a.page.goto('./#/settings');
  await syncNow(a.page);
  await expectState(a.page, 'synced');
  expect((await sessionRows())[0]!.body).toBe(before);

  // deleting it in Results History on B removes the account's copy and, after a sync, A's copy
  await b.page.goto('./#/history');
  await b.page.getByTestId('history-row').first().getByRole('button').first().click();
  await b.page.getByRole('button', { name: 'Delete' }).click();
  await b.page.getByTestId('delete-confirm').click();
  await expect(b.page.getByTestId('history-row')).toHaveCount(0);
  await b.page.goto('./#/settings');
  await syncNow(b.page);
  await expectState(b.page, 'synced');
  expect((await sessionRows())[0]!.deleted_at).not.toBeNull();
  await syncNow(a.page);
  await expectState(a.page, 'synced');
  await expect.poll(() => historyRows(a.page)).toBe(0);
  await a.context.close();
  await b.context.close();
});

/** Keeps the type import used (BrowserContext is the type of each device's context). */
export type Device = { context: BrowserContext; page: Page };

// Release B (D-63): personal items (review marks, goals, collections, notes, templates) sync only on their own
// opt-in; a deletion propagates as a tombstone and is never undone by an older copy.
const itemRows = () => w.rows('SELECT id, kind, deleted_at, body FROM personal_items ORDER BY id');
async function newCollection(page: Page, name: string) {
  await page.goto('./#/workspace');
  await page.getByTestId('ws-new-collection-name').fill(name);
  await page.getByTestId('ws-new-collection').click();
  await expect(page.getByTestId('collection').filter({ hasText: name })).toHaveCount(1);
}

test('workspace items: uploaded only on their own opt-in, shared with another device, deletions propagate', async ({
  browser,
}) => {
  const a = await newDevice(browser);
  await newCollection(a.page, 'Shared drill');
  await signIn(a.page);
  await setUpSync(a.page); // favourites and settings only: the collection stays on this device
  expect(await itemRows()).toEqual([]);

  await a.page.getByTestId('sync-items-toggle').click(); // the owner's separate choice
  await syncNow(a.page);
  await expectState(a.page, 'synced');
  await expect.poll(async () => (await itemRows()).length).toBe(1);
  const [row] = await itemRows();
  expect(row).toMatchObject({ kind: 'collection', deleted_at: null });
  const body = JSON.parse(row!.body as string) as { id: string; data: { name: string } };
  expect(body.id).toBe(row!.id);
  expect(body.data.name).toBe('Shared drill');
  expect(JSON.stringify(body)).not.toMatch(/token|refresh|Bearer/i);

  // a second device: nothing arrives until it opts in at set-up, then the collection does
  const b = await newDevice(browser);
  await signIn(b.page);
  await b.page.getByRole('button', { name: 'Set up sync…' }).click();
  await expect(b.page.getByTestId('sync-preview')).toBeVisible();
  await b.page.getByTestId('sync-items').check();
  await b.page.getByTestId('sync-consent').check();
  await b.page.getByRole('button', { name: 'Start syncing' }).click();
  await expectState(b.page, 'synced');
  await b.page.goto('./#/workspace');
  await expect(b.page.getByTestId('collection')).toHaveCount(1);
  await expect(b.page.getByTestId('collection')).toContainText('Shared drill');

  // deleting it on B removes the account's copy and, after a sync, A's copy — and A does not bring it back
  await b.page.getByTestId('collection-name').click();
  await b.page.getByTestId('collection-delete').click();
  await b.page.getByTestId('collection-delete-confirm').click();
  await expect(b.page.getByTestId('collection')).toHaveCount(0);
  await b.page.goto('./#/settings');
  await syncNow(b.page);
  await expectState(b.page, 'synced');
  await expect.poll(async () => (await itemRows())[0]!.deleted_at).not.toBeNull();
  await a.page.goto('./#/settings');
  await syncNow(a.page);
  await expectState(a.page, 'synced');
  await a.page.goto('./#/workspace');
  await expect(a.page.getByTestId('collection')).toHaveCount(0);
  await a.page.goto('./#/settings');
  await syncNow(a.page);
  await expectState(a.page, 'synced');
  expect((await itemRows())[0]!.deleted_at).not.toBeNull();
  await a.context.close();
  await b.context.close();
});
