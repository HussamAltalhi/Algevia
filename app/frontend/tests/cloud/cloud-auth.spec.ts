// O-09 / CL-003: owner sign-in in the browser (configured build, mocked Worker; synthetic data only).
import { test, expect, type Page } from '@playwright/test';
import { API } from './cloud.config.ts';
import { MockApi } from './mock-api.ts';

const APP = 'http://127.0.0.1:4174/';

async function lang(page: Page, language: 'en' | 'ar') {
  await page.goto('./#/dashboard');
  await page.evaluate((l) => localStorage.setItem('algevia:v2:settings', JSON.stringify({ language: l })), language);
  await page.reload(); // settings are read once at start-up
}

/** What the browser keeps for the cloud layer (values only summarised; the private key is checked, not read). */
const storage = (page: Page) =>
  page.evaluate(async () => {
    const dbs = (await indexedDB.databases()).map((d) => d.name);
    const out: { dbs: (string | undefined)[]; idbText: string; session: null | Record<string, unknown> } = {
      dbs,
      idbText: '',
      session: null,
    };
    if (dbs.includes('algevia-personal')) {
      const db = await new Promise<IDBDatabase>((res, rej) => {
        const r = indexedDB.open('algevia-personal');
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      const all = await new Promise<{ key: IDBValidKey; value: unknown }[]>((res) => {
        const items: { key: IDBValidKey; value: unknown }[] = [];
        const c = db.transaction('auth').objectStore('auth').openCursor();
        c.onsuccess = () => {
          if (c.result) {
            items.push({ key: c.result.key, value: c.result.value });
            c.result.continue();
          } else res(items);
        };
      });
      db.close();
      out.idbText = JSON.stringify(all.map((i) => ({ k: i.key, v: i.value })));
      const s = all.find((i) => i.key === 'session')?.value as
        { sessionId: string; refreshToken: string; keys: CryptoKeyPair } | undefined;
      if (s)
        out.session = {
          sessionId: s.sessionId,
          refreshToken: s.refreshToken,
          privateExtractable: s.keys.privateKey.extractable,
          privateType: s.keys.privateKey.type,
        };
    }
    return {
      ...out,
      local: JSON.stringify({ ...localStorage }),
      sessionStore: JSON.stringify({ ...sessionStorage }),
    };
  });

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

test('owner sign-in: PKCE + key, URL cleaned, access token only in memory, non-extractable key; sign-out', async ({
  page,
  context,
}) => {
  const mock = new MockApi(API, APP);
  await mock.install(context);
  await lang(page, 'en');
  await signIn(page);
  expect(new URL(page.url()).hash).toBe('#/settings'); // the one-time code left the address bar
  const st = await storage(page);
  expect(st.dbs).toEqual(['algevia-personal']);
  expect(st.session).toMatchObject({ privateExtractable: false, privateType: 'private' });
  const s = [...mock.sessions.values()][0]!;
  expect(st.session!.refreshToken).toBe(s.refresh);
  for (const token of s.access) {
    expect(st.idbText).not.toContain(token);
    expect(st.local).not.toContain(token);
    expect(st.sessionStore).not.toContain(token);
  }
  expect(st.sessionStore).not.toContain('cloud-verifier'); // PKCE verifier removed after use
  expect(st.local).not.toContain(s.refresh);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByTestId('cloud-msg')).toHaveText('Signed out on this device.');
  await expect(page.getByTestId('cloud-status')).toHaveText('Not signed in.');
  expect(mock.calls.some((c) => c.path === '/v1/auth/logout' && c.auth?.startsWith('Bearer a1.'))).toBe(true);
  expect(s.revoked).toBe(true);
  expect((await storage(page)).session).toBeNull();
  expect(mock.problems).toEqual([]);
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
    expect((await storage(page)).session).toBeNull();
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

test('signed in, a forged or stale code opened later is refused and the existing session is kept', async ({
  page,
  context,
}) => {
  const mock = new MockApi(API, APP);
  await mock.install(context);
  await lang(page, 'en');
  await signIn(page);
  const before = (await storage(page)).session;
  await page.goto('./#/settings?login=' + 'B'.repeat(43));
  await page.reload(); // as if the link were opened from outside
  await expect(page.getByTestId('cloud-msg')).toHaveText(/^Sign-in could not be verified/);
  await expect(page.getByTestId('cloud-status')).toHaveText(/^Signed in as the owner/);
  expect(mock.calls.filter((c) => c.path === '/v1/auth/session')).toHaveLength(1); // only the real sign-in
  // the same session continues (its refresh token rotated on reload, as designed)
  expect((await storage(page)).session?.sessionId).toBe(before?.sessionId);
  expect(mock.sessions.size).toBe(1);
  expect([...mock.sessions.values()][0]!.revoked).toBe(false);
  expect(mock.problems).toEqual([]);
  expect(new URL(page.url()).hash).toBe('#/settings');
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
  await page.reload();
  await expect(page.getByTestId('cloud-status')).toHaveText(
    /^The server is not available right now — still signed in on this device \(.+\)\. Practice is not affected\.$/,
  );
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  expect((await storage(page)).session).not.toBeNull();
  mock.down = false;
  await page.reload();
  await expect(page.getByTestId('cloud-status')).toHaveText(/^Signed in as the owner/);
});

test('session ended on the server: "expired" after a reload, credentials forgotten, practice unaffected', async ({
  page,
  context,
}) => {
  const mock = new MockApi(API, APP);
  await mock.install(context);
  await lang(page, 'en');
  await signIn(page);
  mock.revokeAll(); // revoked from another device, idle limit, or a restore
  await page.reload(); // the in-memory access token is gone: a refresh is needed and refused
  await expect(page.getByTestId('cloud-status')).toHaveText(
    'Your session has expired or was ended. Practice is not affected; sign in again to continue.',
  );
  await expect(page.getByRole('button', { name: 'Sign in with GitHub' })).toBeVisible();
  expect((await storage(page)).session).toBeNull();
  await page.goto('./#/math');
  await page.reload();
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
  await signIn(page);
  // the offline premise needs the service worker in control: a page that loaded while it was still installing (here
  // the return from sign-in) is controlled only from its next load
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!(await page.evaluate(() => navigator.serviceWorker.controller !== null))) {
    await page.reload();
    await expect(page.getByTestId('cloud-status')).toHaveText(/^Signed in as the owner/);
  }
  const before = mock.calls.length;
  const offline = /^Offline — signed in on this device \(.+\)\. Sign-in is checked again when you are back online\.$/;
  await context.setOffline(true); // the "offline" event updates the card
  await expect(page.getByTestId('cloud-status')).toHaveText(offline);
  await page.getByRole('link', { name: 'Dashboard' }).click(); // leave and come back: still offline, from local data
  await expect(page.locator('h1')).toHaveText('Overview');
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByTestId('cloud-status')).toHaveText(offline);
  expect(mock.calls.length).toBe(before); // nothing was attempted while offline
  await expect(page.getByRole('button', { name: 'Sign in with GitHub' })).toHaveCount(0);
  mock.revokeAll(); // the session ends on the server while the device is offline
  await context.setOffline(false); // the "online" event checks again: access refused, refresh refused
  await expect(page.getByTestId('cloud-status')).toHaveText(/^Your session has expired/);
  expect((await storage(page)).session).toBeNull();
});

test('two tabs refreshing at the same time use the refresh token once (Web Locks) and both stay signed in', async ({
  page,
  context,
}) => {
  const mock = new MockApi(API, APP);
  await mock.install(context);
  await lang(page, 'en');
  await signIn(page);
  const second = await context.newPage();
  await Promise.all([page.reload(), second.goto('./#/settings')]); // neither tab has an access token in memory
  await expect(page.getByTestId('cloud-status')).toHaveText(/^Signed in as the owner/);
  await expect(second.getByTestId('cloud-status')).toHaveText(/^Signed in as the owner/);
  expect(mock.problems).toEqual([]);
  expect(mock.calls.filter((c) => c.path === '/v1/auth/refresh').length).toBe(2); // one after the other
  expect([...mock.sessions.values()][0]!.revoked).toBe(false);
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
