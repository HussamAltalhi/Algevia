// O-09 / CL-003, revised by D-56: owner sign-in in the browser (configured build, mocked Worker; synthetic data only).
// Since D-56 the session lives only in the tab's memory: nothing about it is stored on the device.
import { test, expect, type Page } from '@playwright/test';
import { API } from './cloud.config.ts';
import { MockApi } from './mock-api.ts';

const APP = 'http://127.0.0.1:4174/';

async function lang(page: Page, language: 'en' | 'ar') {
  await page.goto('./#/dashboard');
  await page.evaluate((l) => localStorage.setItem('algevia:v2:settings', JSON.stringify({ language: l })), language);
  await page.reload(); // settings are read once at start-up
}

/**
 * Everything this origin keeps on the device: every IndexedDB database and store (keys and values), LocalStorage,
 * sessionStorage and every Cache API entry (URL and body), plus the number of CryptoKey objects stored anywhere.
 */
const storage = (page: Page) =>
  page.evaluate(async () => {
    const dbs = (await indexedDB.databases()).map((d) => d.name);
    let idbText = '';
    let cryptoKeys = 0;
    const walk = (v: unknown, depth = 0): void => {
      if (v instanceof CryptoKey) cryptoKeys++;
      else if (v && typeof v === 'object' && depth < 6) for (const x of Object.values(v)) walk(x, depth + 1);
    };
    for (const name of dbs) {
      if (!name) continue;
      const db = await new Promise<IDBDatabase>((res, rej) => {
        const r = indexedDB.open(name);
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      for (const store of [...db.objectStoreNames]) {
        const items = await new Promise<{ k: IDBValidKey; v: unknown }[]>((res) => {
          const out: { k: IDBValidKey; v: unknown }[] = [];
          const c = db.transaction(store).objectStore(store).openCursor();
          c.onsuccess = () => {
            if (c.result) {
              out.push({ k: c.result.key, v: c.result.value });
              c.result.continue();
            } else res(out);
          };
        });
        items.forEach((i) => walk(i.v));
        idbText += JSON.stringify({ store, items });
      }
      db.close();
    }
    let cacheText = '';
    for (const name of await caches.keys())
      for (const req of await (await caches.open(name)).keys()) {
        const res = await (await caches.open(name)).match(req);
        cacheText += req.url + ((await res?.clone().text()) ?? '');
      }
    return {
      dbs,
      idbText,
      cryptoKeys,
      cacheText,
      local: JSON.stringify({ ...localStorage }),
      sessionStore: JSON.stringify({ ...sessionStorage }),
    };
  });

/** Every credential the mock issued (access tokens, current and previous refresh tokens). */
const credentials = (mock: MockApi) =>
  [...mock.sessions.values()].flatMap((s) => [...s.access, s.refresh, ...(s.previous ? [s.previous] : [])]);

async function expectNothingStored(page: Page, mock: MockApi) {
  const st = await storage(page);
  expect(st.cryptoKeys).toBe(0); // no device key exists at all
  for (const c of credentials(mock)) {
    expect(st.idbText).not.toContain(c);
    expect(st.local).not.toContain(c);
    expect(st.sessionStore).not.toContain(c);
    expect(st.cacheText).not.toContain(c);
  }
  expect(st.idbText).not.toMatch(/refresh|a1\.|Bearer/i);
  return st;
}

const NOT_SIGNED_IN = 'Not signed in.';
const ENDED = 'Your session has expired or was ended. Practice is not affected; sign in again to continue.';
const SIGNED_IN = /^Signed in as the owner \(.+\)\. Active sessions: \d+\.$/;

/** Leaves the settings page and comes back (same document: the in-memory session is kept; the card checks again). */
async function revisit(page: Page) {
  await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name: 'Dashboard' }).click();
  await expect(page.locator('h1')).toHaveText('Overview');
  await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name: 'Settings' }).click();
}

async function signIn(page: Page) {
  await page.goto('./#/settings');
  await page.getByRole('button', { name: 'Turn on cloud sign-in' }).click();
  await expect(page.getByTestId('cloud-status')).toHaveText('Not signed in.');
  await page.getByRole('button', { name: 'Sign in with GitHub' }).click();
  await expect(page.getByTestId('cloud-status')).toHaveText(/^Signed in as the owner \(.+\)\. Active sessions: 1\.$/);
}

test('configured build: one extra CSP origin; the library works anonymously with no request to the API', async ({
  page,
  context,
}) => {
  const mock = new MockApi(API, APP);
  await mock.install(context);
  await lang(page, 'en');
  await page.goto('./#/math');
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain(`connect-src 'self' blob: ${API};`);
  await page.reload();
  await page.locator('select').first().selectOption('C13');
  await page.getByRole('button', { name: 'New batch' }).click();
  await expect(page.locator('[data-testid=exercise]').first()).toBeVisible();
  await page.goto('./#/settings');
  await expect(page.getByTestId('cloud-section')).toBeVisible(); // offered, not required
  expect(mock.calls).toEqual([]);
  expect((await storage(page)).dbs).toEqual([]);
});

test('owner sign-in: PKCE; tokens only in memory — nothing in IndexedDB, Web Storage or the Cache API; no key; sign-out', async ({
  page,
  context,
}) => {
  const mock = new MockApi(API, APP);
  await mock.install(context);
  await lang(page, 'en');
  await signIn(page);
  expect(new URL(page.url()).hash).toBe('#/settings'); // the one-time code left the address bar
  await expect(page.getByTestId('cloud-memory-note')).toContainText('never saved on the device');
  const st = await expectNothingStored(page, mock);
  expect(st.sessionStore).not.toContain('cloud-verifier'); // PKCE verifier removed after use
  const session = mock.calls.find((c) => c.path === '/v1/auth/session')!;
  expect(Object.keys(JSON.parse(session.body) as object).sort()).toEqual(['code', 'label', 'verifier']); // no key
  const s = [...mock.sessions.values()][0]!;
  const stolen = [...s.access][0]!;
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByTestId('cloud-msg')).toHaveText('Signed out on this device.');
  await expect(page.getByTestId('cloud-status')).toHaveText(NOT_SIGNED_IN);
  expect(mock.calls.some((c) => c.path === '/v1/auth/logout' && c.auth?.startsWith('Bearer a1.'))).toBe(true);
  expect(s.revoked).toBe(true);
  // a copied access token is useless after sign-out
  const replay = await page.evaluate(
    async ([api, token]) =>
      (await fetch(`${api}/v1/sessions`, { headers: { Authorization: `Bearer ${token}` } })).status,
    [API, stolen] as const,
  );
  expect(replay).toBe(401);
  expect(mock.problems).toEqual([]);
});

test('reload, browser restart or a copied profile: the session is never restored from the device; practice works', async ({
  page,
  context,
  browser,
}) => {
  const mock = new MockApi(API, APP);
  await mock.install(context);
  await lang(page, 'en');
  await signIn(page);
  const bearerCalls = () => mock.calls.filter((c) => c.auth?.startsWith('Bearer')).length;
  await page.reload(); // the tab's memory is gone
  await expect(page.getByTestId('cloud-status')).toHaveText(NOT_SIGNED_IN);
  await expect(page.getByRole('button', { name: 'Sign in with GitHub' })).toBeVisible();
  const before = bearerCalls();
  // a browser restart, or an attacker who copied the whole profile (cookies, LocalStorage, IndexedDB)
  const copy = await context.storageState({ indexedDB: true });
  const restarted = await browser.newContext({ baseURL: APP, storageState: copy });
  const copyMock = new MockApi(API, APP);
  await copyMock.install(restarted);
  const p2 = await restarted.newPage();
  await p2.goto('./#/settings');
  await expect(p2.getByTestId('cloud-status')).toHaveText(NOT_SIGNED_IN);
  expect(copyMock.calls).toEqual([]); // nothing to present: no token, no key
  expect(bearerCalls()).toBe(before);
  await restarted.close();
  // signing in again works, and practice never needed it
  await page.getByRole('button', { name: 'Sign in with GitHub' }).click();
  await expect(page.getByTestId('cloud-status')).toHaveText(SIGNED_IN);
  await page.goto('./#/math');
  await page.locator('select').first().selectOption('C13');
  await page.getByRole('button', { name: 'New batch' }).click();
  await expect(page.locator('[data-testid=exercise]').first()).toBeVisible();
  await expectNothingStored(page, mock);
  expect(mock.problems).toEqual([]);
});

test('an IndexedDB left by a CL-003/CL-004 build: its refresh token and key are deleted on load; nothing else is', async ({
  page,
  context,
}) => {
  const mock = new MockApi(API, APP);
  await mock.install(context);
  await lang(page, 'en');
  await page.evaluate(async () => {
    const keys = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, [
      'sign',
      'verify',
    ])) as CryptoKeyPair;
    const db = await new Promise<IDBDatabase>((res) => {
      const r = indexedDB.open('algevia-personal', 2);
      r.onupgradeneeded = () => {
        r.result.createObjectStore('auth');
        r.result.createObjectStore('records', { keyPath: 'id' });
        r.result.createObjectStore('outbox', { keyPath: 'seq' }).createIndex('record', 'record_id', { unique: false });
        r.result.createObjectStore('attention', { keyPath: 'id' });
        r.result.createObjectStore('meta');
      };
      r.onsuccess = () => res(r.result);
    });
    await new Promise<void>((res) => {
      const t = db.transaction(['auth', 'meta'], 'readwrite');
      t.objectStore('auth').put(
        { sessionId: '01JF5N7M3H8Q2R4T6V8X0Z2B4D', refreshToken: 'SYNTHETIC-REFRESH-TOKEN', label: 'x', keys },
        'session',
      );
      t.objectStore('meta').put('synthetic-device', 'device_id');
      t.oncomplete = () => res();
    });
    db.close();
    localStorage.setItem('algevia:v2:cloud', 'on');
  });
  await page.goto('./#/settings');
  await expect(page.getByTestId('cloud-status')).toHaveText(NOT_SIGNED_IN); // the old session is not used
  await expect
    .poll(async () => {
      const st = await storage(page);
      return {
        stores: /"store":"auth"/.test(st.idbText),
        token: st.idbText.includes('SYNTHETIC-REFRESH'),
        keys: st.cryptoKeys,
      };
    })
    .toEqual({ stores: false, token: false, keys: 0 });
  expect((await storage(page)).idbText).toContain('synthetic-device'); // personal sync state is kept
  expect(mock.calls.filter((c) => c.path === '/v1/auth/refresh')).toEqual([]);
});

for (const [outcome, en, ar] of [
  [
    'not_owner',
    'This GitHub account is not allowed. Only the owner of Algevia can sign in.',
    'حساب GitHub هذا غير مسموح له',
  ],
  ['denied', 'Sign-in was cancelled on GitHub.', 'أُلغي تسجيل الدخول في GitHub.'],
  [
    'provider',
    'GitHub could not be reached or did not confirm the account. Please try again later.',
    'تعذّر الوصول إلى GitHub',
  ],
] as const)
  test(`sign-in refused (${outcome}): clear message in English and Arabic (RTL), nothing stored`, async ({
    page,
    context,
  }) => {
    const mock = new MockApi(API, APP);
    mock.outcome = outcome;
    await mock.install(context);
    await lang(page, 'en');
    await page.goto('./#/settings');
    await page.getByRole('button', { name: 'Turn on cloud sign-in' }).click();
    await page.getByRole('button', { name: 'Sign in with GitHub' }).click();
    await expect(page.getByTestId('cloud-msg')).toHaveText(en);
    expect(new URL(page.url()).hash).toBe('#/settings');
    await expectNothingStored(page, mock);
    expect(mock.sessions.size).toBe(0);
    await lang(page, 'ar');
    await page.goto('./#/settings');
    await page.getByRole('button', { name: 'تسجيل الدخول عبر GitHub' }).click();
    await expect(page.getByTestId('cloud-msg')).toContainText(ar);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  });

test('a forged return without this tab’s verifier is refused, and the code is not redeemed', async ({
  page,
  context,
}) => {
  const mock = new MockApi(API, APP);
  await mock.install(context);
  await lang(page, 'en');
  await page.goto('./#/settings?login=' + 'A'.repeat(43)); // e.g. a link sent by an attacker
  await expect(page.getByTestId('cloud-msg')).toHaveText(
    'Sign-in could not be verified: it may have expired or been started in another tab. Please try again.',
  );
  expect(mock.calls.filter((c) => c.path === '/v1/auth/session')).toEqual([]);
  expect(new URL(page.url()).hash).toBe('#/settings');
  // a visitor who never turned cloud on stays that way: no flag, no database
  await expect(page.getByRole('button', { name: 'Turn on cloud sign-in' })).toBeVisible();
  const st = await storage(page);
  expect(st.dbs).toEqual([]);
  expect(st.local).not.toContain('algevia:v2:cloud');
});

test('signed in, a forged or stale code opened later in another tab is refused; the existing session is kept', async ({
  page,
  context,
}) => {
  const mock = new MockApi(API, APP);
  await mock.install(context);
  await lang(page, 'en');
  await signIn(page);
  const other = await context.newPage(); // as if the link were opened from outside
  await other.goto('./#/settings?login=' + 'B'.repeat(43));
  await expect(other.getByTestId('cloud-msg')).toHaveText(/^Sign-in could not be verified/);
  await expect(other.getByTestId('cloud-status')).toHaveText(SIGNED_IN); // the first tab's session, shared in memory
  expect(mock.calls.filter((c) => c.path === '/v1/auth/session')).toHaveLength(1); // only the real sign-in
  expect(mock.sessions.size).toBe(1);
  expect([...mock.sessions.values()][0]!.revoked).toBe(false);
  await revisit(page);
  await expect(page.getByTestId('cloud-status')).toHaveText(SIGNED_IN);
  expect(mock.problems).toEqual([]);
  expect(new URL(other.url()).hash).toBe('#/settings');
});

test('server unavailable (503): shown as such, not as offline or expired; the session is kept', async ({
  page,
  context,
}) => {
  const mock = new MockApi(API, APP);
  await mock.install(context);
  await lang(page, 'en');
  await signIn(page);
  mock.down = true;
  await revisit(page);
  await expect(page.getByTestId('cloud-status')).toHaveText(
    /^The server is not available right now — still signed in on this device \(.+\)\. Practice is not affected\.$/,
  );
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  mock.down = false;
  await revisit(page);
  await expect(page.getByTestId('cloud-status')).toHaveText(SIGNED_IN);
});

test('session ended on the server: "expired" is said until the next sign-in, the session is forgotten, practice unaffected', async ({
  page,
  context,
}) => {
  const mock = new MockApi(API, APP);
  await mock.install(context);
  await lang(page, 'en');
  await signIn(page);
  mock.revokeAll(); // revoked from another device, idle limit, or a restore
  await revisit(page); // the access token is refused, and so is the refresh
  await expect(page.getByTestId('cloud-status')).toHaveText(ENDED);
  await expect(page.getByRole('button', { name: 'Sign in with GitHub' })).toBeVisible();
  await expectNothingStored(page, mock);
  // the reason stays (until Release Z "Not signed in." took its place after 0.4 s)
  await revisit(page);
  await expect(page.getByTestId('cloud-status')).toHaveText(ENDED);
  await page.goto('./#/math');
  await page.locator('select').first().selectOption('C13');
  await page.getByRole('button', { name: 'New batch' }).click();
  await expect(page.locator('[data-testid=exercise]').first()).toBeVisible();
});

test('offline: the device stays signed in locally, no request is attempted; back online the session is checked', async ({
  page,
  context,
}) => {
  const mock = new MockApi(API, APP);
  await mock.install(context);
  await lang(page, 'en');
  // the offline premise needs the service worker in control before signing in (a reload after sign-in would end the
  // in-memory session): a page that loaded while it was still installing is controlled only from its next load
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!(await page.evaluate(() => navigator.serviceWorker.controller !== null))) await page.reload();
  await signIn(page);
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  // the session list that follows a sign-in is requested while still online; count from after it, so the assertion
  // below measures only what happens offline (the Settings page loads both datasets first, which can delay it)
  await expect.poll(() => mock.calls.some((c) => c.method === 'GET' && c.path === '/v1/sessions')).toBe(true);
  const before = mock.calls.length;
  const offline = /^Offline — signed in on this device \(.+\)\. Sign-in is checked again when you are back online\.$/;
  await context.setOffline(true); // the "offline" event updates the card
  await expect(page.getByTestId('cloud-status')).toHaveText(offline);
  await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name: 'Dashboard' }).click(); // leave and come back: still offline, from local data
  await expect(page.locator('h1')).toHaveText('Overview');
  await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByTestId('cloud-status')).toHaveText(offline);
  expect(mock.calls.length).toBe(before); // nothing was attempted while offline
  await expect(page.getByRole('button', { name: 'Sign in with GitHub' })).toHaveCount(0);
  mock.revokeAll(); // the session ends on the server while the device is offline
  await context.setOffline(false); // the "online" event checks again: access refused, refresh refused
  await expect(page.getByTestId('cloud-status')).toHaveText(ENDED);
  await expectNothingStored(page, mock);
});

test('offline: an answer still under way when the connection ends does not replace the offline status', async ({
  page,
  context,
}) => {
  const mock = new MockApi(API, APP);
  await mock.install(context);
  await lang(page, 'en');
  await signIn(page);
  let release = () => undefined as void;
  const held = new Promise<void>((r) => (release = r));
  await page.route(`${API}/v1/sessions`, async (r) => {
    await held;
    await r.fallback();
  });
  const asked = page.waitForRequest(`${API}/v1/sessions`);
  await page.evaluate(() => dispatchEvent(new Event('online'))); // starts a check with the server
  await asked;
  await context.setOffline(true);
  await expect(page.getByTestId('cloud-status')).toHaveText(/^Offline — signed in on this device/);
  const answered = page.waitForResponse(`${API}/v1/sessions`);
  release();
  await (await answered).finished();
  await page.waitForTimeout(500); // time for a late answer to be shown by mistake
  await expect(page.getByTestId('cloud-status')).toHaveText(/^Offline — signed in on this device/);
});

test('two tabs: the second borrows a short-lived access token in memory, the refresh token never leaves the first; sign-out ends both', async ({
  page,
  context,
}) => {
  const mock = new MockApi(API, APP);
  await mock.install(context);
  await lang(page, 'en');
  await signIn(page);
  const second = await context.newPage();
  await second.goto('./#/settings');
  await expect(second.getByTestId('cloud-status')).toHaveText(SIGNED_IN);
  expect(mock.calls.filter((c) => c.path === '/v1/auth/session')).toHaveLength(1); // one sign-in for both tabs
  // the server stops accepting the current access tokens (as after a restore): the second tab is refused, the first
  // tab refreshes once (rotation), and both continue
  mock.expireAccessTokens();
  await revisit(second);
  await expect(second.getByTestId('cloud-status')).toHaveText(SIGNED_IN);
  expect(mock.refreshes).toBe(1);
  await revisit(page);
  await expect(page.getByTestId('cloud-status')).toHaveText(SIGNED_IN);
  expect(mock.refreshes).toBe(1);
  // only the first tab ever sent a refresh token; the second tab's storage never saw one
  await expectNothingStored(second, mock);
  // signing out in the second tab ends the session for both
  await second.getByRole('button', { name: 'Sign out' }).click();
  await expect(second.getByTestId('cloud-status')).toHaveText(NOT_SIGNED_IN);
  await expect(page.getByTestId('cloud-status')).toHaveText(NOT_SIGNED_IN);
  expect([...mock.sessions.values()][0]!.revoked).toBe(true);
  expect(mock.problems).toEqual([]);
});

test('two tabs: a session ended on the server is said in both, whichever tab notices it', async ({ page, context }) => {
  const mock = new MockApi(API, APP);
  await mock.install(context);
  await lang(page, 'en');
  await signIn(page);
  const second = await context.newPage();
  await second.goto('./#/settings');
  await expect(second.getByTestId('cloud-status')).toHaveText(SIGNED_IN);
  mock.revokeAll();
  await revisit(second); // refused; the first tab tries one refresh for it, which is refused too
  for (const tab of [second, page]) {
    await expect(tab.getByTestId('cloud-status')).toHaveText(ENDED);
    await revisit(tab);
    await expect(tab.getByTestId('cloud-status')).toHaveText(ENDED);
    await expect(tab.getByRole('button', { name: 'Sign in with GitHub' })).toBeVisible();
  }
  expect(mock.problems).toEqual([]);
});

test('cross-origin: another origin cannot read API answers, nor obtain the session from the app’s tabs', async ({
  page,
  context,
}) => {
  const mock = new MockApi(API, APP);
  await mock.install(context);
  await lang(page, 'en');
  await signIn(page);
  const foreign = await context.newPage(); // a different origin on the same machine (localhost ≠ 127.0.0.1)
  await foreign.goto('http://localhost:4174/#/dashboard');
  const read = await foreign.evaluate(async (api) => {
    try {
      const r = await fetch(`${api}/v1/sessions`, { credentials: 'include' });
      return `read ${r.status}`;
    } catch {
      return 'blocked';
    }
  }, API);
  expect(read).toBe('blocked'); // CORS: only the app's origin may read answers
  await foreign.evaluate(() => {
    localStorage.setItem('algevia:v2:settings', JSON.stringify({ language: 'en' }));
    localStorage.setItem('algevia:v2:cloud', 'on');
  });
  await foreign.goto('http://localhost:4174/#/settings');
  await foreign.reload();
  await expect(foreign.getByTestId('cloud-status')).toHaveText(NOT_SIGNED_IN); // BroadcastChannel is per origin
  await revisit(page);
  await expect(page.getByTestId('cloud-status')).toHaveText(SIGNED_IN);
  expect(mock.calls.filter((c) => c.path === '/v1/auth/refresh')).toEqual([]);
});

test('phone width, Arabic: the cloud card fits without horizontal scrolling; turning it off deletes the database', async ({
  page,
  context,
}) => {
  const mock = new MockApi(API, APP);
  await mock.install(context);
  await page.setViewportSize({ width: 360, height: 800 });
  await lang(page, 'ar');
  await page.goto('./#/settings');
  await page.getByRole('button', { name: 'تفعيل تسجيل الدخول السحابي' }).click();
  await page.getByRole('button', { name: 'تسجيل الدخول عبر GitHub' }).click();
  await expect(page.getByTestId('cloud-status')).toContainText('تم تسجيل الدخول بصفتك المالك');
  // the card and everything in it stay inside the screen (the page's offline-datasets list has its own,
  // pre-existing overflow at this width, recorded in docs/PROGRESS.md; it is not part of this card)
  const outside = await page
    .getByTestId('cloud-section')
    .evaluate(
      (card) =>
        [card, ...card.querySelectorAll('*')]
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.width > 0 && (r.left < 0 || r.right > innerWidth)).length,
    );
  expect(outside).toBe(0);
  const card = await page.getByTestId('cloud-section').evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(card).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'إيقافه على هذا الجهاز' }).click();
  await expect(page.getByRole('button', { name: 'تفعيل تسجيل الدخول السحابي' })).toBeVisible();
  expect((await storage(page)).dbs).toEqual([]);
  expect([...mock.sessions.values()][0]!.revoked).toBe(true); // signed out on the server as well
});
