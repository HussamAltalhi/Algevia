import { test, expect } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { outputPath } from '../../scripts/evidence.ts';
import { labHref, LABS } from '../../src/labs/registry.ts';

test('PWA: shell works offline; only explicitly downloaded datasets are available offline', async ({
  page,
  context,
}) => {
  const log: Record<string, unknown> = {};
  await page.addInitScript(() => localStorage.setItem('algevia:v2:settings', JSON.stringify({ language: 'en' })));
  await page.goto('./#/dashboard');
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).active, null, { timeout: 30_000 });
  await page.reload(); // page now controlled by the service worker
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  log.shellCaches = await page.evaluate(async () =>
    (await caches.keys()).filter((k) => k.startsWith('algevia-shell-')),
  );
  // nothing downloaded by default
  log.dataCachedByDefault = await page.evaluate(async () =>
    (await caches.has('algevia-data-v2')) ? (await (await caches.open('algevia-data-v2')).keys()).length : 0,
  );
  expect(log.dataCachedByDefault).toBe(0);
  // explicitly download one category (C04) from Settings
  await page.goto('./#/settings');
  const row = page.locator('li', { hasText: 'C04' });
  await row.getByRole('button', { name: 'Make available offline' }).click();
  await expect(row.getByRole('button', { name: 'Remove' })).toBeVisible({ timeout: 120_000 });
  log.dataEntriesAfterDownload = await page.evaluate(
    async () => (await (await caches.open('algevia-data-v2')).keys()).length,
  );
  // visit typography so the selected fonts get cached
  await page.goto('./#/typography');
  await expect(page.getByTestId('font-status-arabic')).toContainText('Font loaded');
  // a later day: the browser's HTTP cache has expired, only the app's own caches remain (D-71)
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.clearBrowserCache');
  // go offline
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // D-71: the current dictionaries are part of the shell, so both word puzzles work offline without a visit first
  await page.goto('./#/crosswords');
  await page.getByRole('button', { name: 'Generate' }).click();
  await expect(page.getByTestId('crossword-grid')).toBeVisible();
  await page.goto('./#/wordsearch');
  await page.getByTestId('ws-generate').click();
  await expect(page.getByTestId('ws-grid')).toBeVisible();
  log.offlineWordPuzzles = 'crossword and word search generated offline from the shell dictionaries';
  await page.goto('./#/math');
  await page.locator('select').first().selectOption('C04');
  await page.getByRole('button', { name: 'New batch' }).click();
  await expect(page.locator('[data-testid=exercise]')).toHaveCount(50);
  log.offlineCorpusC04 = 'loaded 50 exercises offline';
  // a non-downloaded category fails gracefully with a message
  await page.locator('select').first().selectOption('C13');
  await page.getByRole('button', { name: 'New batch' }).click();
  await expect(page.getByText(/You are offline/)).toBeVisible();
  log.offlineCorpusC13 = await page.getByText(/You are offline/).innerText();
  // in-browser generation still works offline
  await page.locator('select').nth(3).selectOption('generate');
  await page.getByRole('button', { name: 'New batch' }).click();
  await expect(page.locator('[data-testid=exercise]')).toHaveCount(50);
  log.offlineGenerationC13 = 'generated 50 exercises offline in a Web Worker';
  log.fontCacheEntries = await page.evaluate(async () => (await (await caches.open('algevia-fonts')).keys()).length);
  await context.setOffline(false);
  writeFileSync(
    outputPath('data/offline-validation.json'),
    JSON.stringify({ date: new Date().toISOString(), ...log }, null, 1),
  );
});

test('R-004: a downloaded category follows dataset updates; an outdated download is flagged and refreshed; a download made before versioned URLs still works offline', async ({
  page,
  context,
}) => {
  await page.addInitScript(() => localStorage.setItem('algevia:v2:settings', JSON.stringify({ language: 'en' })));
  await page.goto('./#/dashboard');
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).active, null, { timeout: 30_000 });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await page.goto('./#/settings');
  const row = page.locator('li', { hasText: 'C02' });
  await row.getByRole('button', { name: 'Make available offline' }).click();
  await expect(row.getByRole('button', { name: 'Remove' })).toBeVisible({ timeout: 120_000 });

  // the browser keeps a download of an earlier dataset version: older manifest, one chunk under an old version
  const man = await page.evaluate(async () => {
    const cache = await caches.open('algevia-data-v2');
    const keys = (await cache.keys()).map((k) => k.url);
    const manUrl = keys.find((k) => k.endsWith('cramers-rule/manifest.json'))!;
    const current = await (await cache.match(manUrl))!.json();
    const older = {
      ...current,
      version: 'previous-dataset',
      files: current.files.map((f: { sha256: string }, i: number) => (i === 0 ? { ...f, sha256: '0'.repeat(64) } : f)),
    };
    await cache.put(manUrl, new Response(JSON.stringify(older), { headers: { 'content-type': 'application/json' } }));
    const chunk = keys.find((k) => k.includes('cramers-rule/') && /part-\d{3}\.json/.test(k))!;
    const body = await cache.match(chunk);
    await cache.delete(chunk);
    await cache.put(chunk.replace(/\?v=.*$/, '?v=0000000000000000'), body!);
    return { manUrl, version: current.version as string };
  });
  // online, the published manifest wins over the cached one (before R-004: the cached copy, forever)
  expect(await page.evaluate(async (u) => (await (await fetch(u)).json()).version, man.manUrl)).toBe(man.version);
  await page.reload();
  await expect(row).toContainText('Update available');
  await row.getByRole('button', { name: 'Update' }).click();
  await expect(row).toContainText('Available offline', { timeout: 120_000 });
  await expect(row.getByRole('button', { name: 'Update' })).toHaveCount(0);
  expect(
    await page.evaluate(async (u) => {
      const c = await caches.open('algevia-data-v2');
      return {
        stale: (await c.keys()).some((k) => k.url.includes('?v=0000')),
        version: (await (await c.match(u))!.json()).version,
      };
    }, man.manUrl),
  ).toEqual({ stale: false, version: man.version });

  // a download made before chunk URLs were versioned (same files, unversioned keys) still serves offline
  await page.evaluate(async () => {
    const c = await caches.open('algevia-data-v2');
    for (const k of await c.keys())
      if (k.url.includes('cramers-rule/') && k.url.includes('?v=')) {
        const body = await c.match(k);
        await c.delete(k);
        await c.put(k.url.replace(/\?v=.*$/, ''), body!);
      }
  });
  await context.setOffline(true);
  await page.goto('./#/math');
  await page.reload();
  await page.locator('select').first().selectOption('C02');
  await page.locator('select').nth(1).selectOption('3');
  await page.getByRole('button', { name: 'New batch' }).click();
  await expect(page.locator('[data-testid=exercise]')).toHaveCount(50);
  await context.setOffline(false);
});

test('Release W: every laboratory and tool opens offline although none was visited before', async ({
  page,
  context,
}) => {
  await page.addInitScript(() => localStorage.setItem('algevia:v2:settings', JSON.stringify({ language: 'en' })));
  await page.goto('./#/dashboard');
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).active, null, { timeout: 30_000 });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await (await context.newCDPSession(page)).send('Network.clearBrowserCache');
  await context.setOffline(true);
  await page.reload();
  for (const x of LABS) {
    await page.goto(`./${labHref(x)}`);
    await expect(page.getByRole('heading', { level: 1, name: x.title.en, exact: true })).toBeVisible();
    await expect(page.getByTestId('lab-view')).toContainText(/\S/);
  }
  // the SQL sandbox loads its own engine; that is part of the shell too
  await page.goto('./#/labs?l=sql');
  await page.getByTestId('lab-sql-run').click();
  await expect(page.getByTestId('lab-sql-result').getByRole('table').first()).toBeVisible();
});
