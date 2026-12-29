import { test, expect } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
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
  // explicitly download one category (C04)
  await page.goto('./#/offline');
  await page.getByTestId('offline-exercises').getByRole('button', { name: 'Mathematics', exact: true }).click();
  const row = page.locator('[data-pack=C04]');
  await row.getByRole('button', { name: 'Download' }).click();
  await expect(row).toHaveAttribute('data-status', 'current', { timeout: 120_000 });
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
  await page.goto('./#/offline');
  await page.getByTestId('offline-exercises').getByRole('button', { name: 'Mathematics', exact: true }).click();
  const row = page.locator('[data-pack=C02]');
  await row.getByRole('button', { name: 'Download' }).click();
  await expect(row).toHaveAttribute('data-status', 'current', { timeout: 120_000 });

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
  await expect(page.getByTestId('offline-updates')).toContainText('newer edition: 1');
  await page.getByTestId('offline-exercises').getByRole('button', { name: 'Mathematics', exact: true }).click();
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

const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
};
/** The build as two releases, one after the other, from a server that can be switched off. */
async function twoReleases() {
  const dist = join(import.meta.dirname, '../../dist');
  let release = 1;
  const second: Record<string, (s: string) => string> = {
    '/sw.js': (s) => s.replace(/^\/\/ shell [0-9a-f]+/, '// shell 000000000002'),
    '/precache-manifest.json': (s) => JSON.stringify({ ...JSON.parse(s), version: '000000000002' }),
    '/index.html': (s) => s.replace('<head>', '<head><meta name="release" content="2">'),
  };
  const server = createServer((req, res) => {
    const path = new URL(req.url!, 'http://x').pathname.replace(/^\/$/, '/index.html');
    const file = join(dist, path);
    if (!file.startsWith(dist) || !existsSync(file)) return void res.writeHead(404).end();
    const body = readFileSync(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(release === 2 && second[path] ? second[path](body.toString()) : body);
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
    publish: () => void (release = 2),
    off: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}
for (const way of ['with the button', 'at the next start'] as const)
  test(`Release Z: a new version takes over ${way} without a connection, and the app still opens`, async ({
    context,
  }) => {
    await context.addInitScript(() => localStorage.setItem('algevia:v2:settings', JSON.stringify({ language: 'en' })));
    const site = await twoReleases();
    try {
      let page = await context.newPage();
      await page.goto(site.url);
      await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).active, null, { timeout: 30_000 });
      await page.reload();
      await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
      const shells = () =>
        page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith('algevia-shell-')));
      expect(await shells()).toHaveLength(1);

      site.publish();
      await page.reload();
      await expect(page.getByText('A new version is available')).toBeVisible({ timeout: 60_000 });
      expect(await shells()).toHaveLength(2);

      site.off();
      if (way === 'with the button') await page.getByRole('button', { name: 'Reload', exact: true }).click();
      else {
        await page.close();
        page = await context.newPage();
        await page.goto(`${site.url}#/tools`);
      }
      // (the page reloads itself when the new version is in charge; it cannot be asked at that moment)
      await expect.poll(() => shells().catch(() => null), { timeout: 30_000 }).toEqual(['algevia-shell-000000000002']);
      await page.reload();
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('meta[name=release]')).toHaveAttribute('content', '2');
    } finally {
      site.off();
    }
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

test('G07: lessons and exercises are chosen one by one, read and searched offline, updated and removed; personal records stay', async ({
  page,
  context,
}) => {
  test.setTimeout(75_000);
  await page.addInitScript(() => localStorage.setItem('algevia:v2:settings', JSON.stringify({ language: 'en' })));
  await page.goto('./#/dashboard');
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).active, null, { timeout: 30_000 });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  // records of this device: an unfinished puzzle, a note, a bookmark, a favourite
  await page.goto('./#/logic?k=futoshiki&l=1&s=keep1');
  await page.getByTestId('logic-play').locator('[data-cell]:not(.font-bold)').first().click();
  await page.keyboard.press('1');
  await page.goto('./#/workspace');
  await page.getByRole('button', { name: 'New note' }).click();
  await page.getByTestId('note-title').fill('Kept');
  await page.getByTestId('note-save-ws').click();
  await page.goto('./#/learn?l=les-det-2x2');
  await expect(page.getByTestId('example').first()).toBeVisible();
  await page.getByTestId('bookmark').first().click();
  const records = () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((ok) => {
        const q = indexedDB.open('algevia-results');
        q.onsuccess = () => ok(q.result);
      });
      const out: Record<string, unknown[]> = {};
      for (const s of [...db.objectStoreNames])
        out[s] = await new Promise((ok) => {
          const q = db.transaction(s).objectStore(s).getAll();
          q.onsuccess = () => ok(q.result);
        });
      db.close();
      return { ...out, local: Object.entries(localStorage).sort() } as Record<string, unknown[]>;
    });
  await expect.poll(async () => (await records()).sessions?.length).toBe(1);

  await page.goto('./#/offline');
  const pack = (id: string) => page.locator(`[data-pack="${id}"]`);
  // one lesson was read: its subject is partly there, nothing else is, and nothing was downloaded by itself
  await expect(pack('dom-math')).toHaveAttribute('data-status', 'part');
  for (const id of ['dom-cs', 'dom-data', 'dom-ai', 'all-math', 'all-cs', 'print-fonts'])
    await expect(pack(id)).toHaveAttribute('data-status', 'none');
  await page.getByTestId('offline-lessons').getByRole('button', { name: 'Computer Science', exact: true }).click();
  const subject = page.locator('[data-testid=offline-lessons] li li [data-pack]').first();
  const id = (await subject.getAttribute('data-pack'))!;
  await pack(id).getByRole('button', { name: 'Download' }).click();
  await expect(pack(id)).toHaveAttribute('data-status', 'current', { timeout: 60_000 });
  await expect(pack('dom-cs')).toHaveAttribute('data-status', 'part');
  // one category of an extension dataset alone (before Release Z it did not open offline)
  await page.getByTestId('offline-exercises').getByRole('button', { name: 'Computer Science', exact: true }).click();
  await pack('CS01').getByRole('button', { name: 'Download' }).click();
  await expect(pack('CS01')).toHaveAttribute('data-status', 'current', { timeout: 60_000 });
  await pack('print-fonts').getByRole('button', { name: 'Download' }).click();
  await expect(pack('print-fonts')).toHaveAttribute('data-status', 'current', { timeout: 60_000 });

  await (await context.newCDPSession(page)).send('Network.clearBrowserCache');
  await context.setOffline(true);
  await page.reload();
  await expect(pack(id)).toHaveCount(0); // closed again
  await expect(pack('dom-cs')).toHaveAttribute('data-status', 'part');
  const lesson = await page.evaluate(async (s) => {
    const x = await (await fetch('data/learn/manifest.json')).json();
    for (const d of x.domains) for (const q of d.subjects) if (q.id === s) return q.topics.find((t: { lessons: [] }) => t.lessons.length).lessons[0]; // prettier-ignore
  }, id);
  await page.goto(`./#/learn?l=${lesson.id}`);
  await expect(page.getByTestId('example').first()).toBeVisible();
  // the search knows concepts, terms and formulas offline too
  await page.keyboard.press('Control+k');
  await page.getByTestId('search-input').fill('bayes');
  await expect(page.getByTestId('search').getByRole('option').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.goto('./#/cs?c=CS01');
  await page.getByRole('button', { name: 'New batch' }).click();
  await expect(page.locator('[data-testid=exercise]').first()).toBeVisible();
  // a lesson that is not stored says so and leads to the downloads
  await page.goto('./#/learn?l=les-derivative');
  await page.getByTestId('learn-failed').getByRole('link', { name: 'Offline content' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Offline content' })).toBeVisible();
  // a download without a connection ends with a reason
  await pack('dom-ai').getByRole('button', { name: 'Download' }).click();
  await expect(page.getByText(/stopped: no connection/)).toBeVisible();
  await context.setOffline(false);

  await page.reload();
  const before = await records();
  expect(before.items.length).toBeGreaterThan(2); // the note, the bookmark, the reading place
  await page.getByTestId('offline-remove-all').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove all downloads' }).click();
  for (const q of ['dom-math', 'dom-cs', 'all-cs', 'print-fonts'])
    await expect(pack(q)).toHaveAttribute('data-status', 'none');
  const left = () =>
    page.evaluate(async () => {
      let n = 0;
      for (const k of await caches.keys()) if (/data|learn/.test(k)) n += (await (await caches.open(k)).keys()).length;
      return n;
    });
  await expect.poll(left).toBe(0);
  expect(await records()).toEqual(before);
  await page.goto('./#/workspace');
  await expect(page.locator('#ws-notes')).toContainText('Kept');
});
