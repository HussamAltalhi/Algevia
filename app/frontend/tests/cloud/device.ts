// One of the owner's devices in the cloud browser tests: an isolated browser context whose API requests are answered by the
// real Worker on a local D1 (tests/cloud/real-worker.ts), and the steps every test needs: sign in, set up sync, sync now.
import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import type { RealWorker } from './real-worker.ts';

export const APP = 'http://127.0.0.1:4174/';
export const FAV_KEY = 'algevia:v2:favorites';
export const SET_KEY = 'algevia:v2:settings';

export type Local = { favorites?: unknown[]; settings?: Record<string, unknown> };
export type Device = { context: BrowserContext; page: Page };

export async function prepare(page: Page, local: Local) {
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

export async function openDevice(w: RealWorker, browser: Browser, local: Local = {}): Promise<Device> {
  const context = await browser.newContext({ baseURL: APP, viewport: { width: 1366, height: 900 } });
  await w.install(context);
  const page = await context.newPage();
  await prepare(page, local);
  return { context, page };
}

export async function signIn(page: Page) {
  await page.goto('./#/settings');
  await page.getByRole('button', { name: 'Turn on cloud sign-in' }).click();
  await signInAgain(page);
}

/** After a reload or restart the cloud is still on, but the session (memory only, D-56) is gone. */
export async function signInAgain(page: Page) {
  await page.goto('./#/settings');
  await page.getByRole('button', { name: 'Sign in with GitHub' }).click();
  await expect(page.getByTestId('cloud-status')).toHaveText(/^Signed in as the owner/);
}

export const state = (page: Page) => page.getByTestId('sync-status');
export async function expectState(page: Page, s: string) {
  await expect(state(page)).toHaveAttribute('data-state', s);
}

type Category = 'results' | 'items' | 'puzzles' | 'learning';
export async function setUpSync(page: Page, opts: { display?: boolean; useDevice?: boolean; also?: Category[] } = {}) {
  await page.getByRole('button', { name: 'Set up sync…' }).click();
  await expect(page.getByTestId('sync-preview')).toBeVisible();
  if (opts.display) await page.getByLabel('Also sync display and font settings on this device').check();
  if (opts.useDevice) await page.getByLabel('replace them with this device’s settings').check();
  for (const c of opts.also ?? []) await page.getByTestId(`sync-${c}`).check();
  await page.getByTestId('sync-consent').check();
  await page.getByRole('button', { name: 'Start syncing' }).click();
  await expectState(page, 'synced');
}

export async function syncNow(page: Page) {
  await page.getByRole('button', { name: 'Sync now' }).click();
}

/** Opens the settings, runs one complete cycle and waits until the account has confirmed it. */
export async function syncOnce(page: Page) {
  await page.goto('./#/settings');
  const last = () => page.getByTestId('sync-last').getAttribute('data-at');
  await expect(page.getByTestId('sync-last')).toBeVisible();
  const before = await last();
  await syncNow(page);
  await expect.poll(last, { message: 'a completed cycle' }).not.toBe(before);
  await expectState(page, 'synced');
}
