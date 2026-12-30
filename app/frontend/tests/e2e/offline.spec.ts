import { test, expect, type BrowserContext, type Page } from '@playwright/test';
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
  // with the way to the downloads beside it (D-90)
  await expect(page.locator('main').getByRole('link', { name: 'Offline content' })).toHaveAttribute(
    'href',
    '#/offline',
  );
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
/** The build as two releases, one after the other, from a server like GitHub Pages: the browser may keep every answer for
 * ten minutes, the scripts of the release before are gone, and for a while the start page can still be the old one. */
async function twoReleases() {
  const dist = join(import.meta.dirname, '../../dist');
  const shell = JSON.parse(readFileSync(join(dist, 'precache-manifest.json'), 'utf8')) as {
    version: string;
    files: string[];
  };
  const scripts = new Set(shell.files.filter((f) => f.startsWith('assets/')).map((f) => f.slice(7)));
  let release = 1;
  let late = false;
  /** Scripts and styles are named by their content: in the second release all of them have another name. */
  const renamed = (s: string) =>
    s.replace(
      /([\w.-]+-[\w-]{8})(\.\w+)/g,
      (all, name: string, ext: string) => (scripts.has(all) ? name + '~2' + ext : all), // (a sign that no name of a build contains)
    );
  const second = (path: string, s: string) => {
    const t = renamed(s).replaceAll(shell.version, '000000000002');
    if (path !== '/index.html') return t;
    return t
      .replace('<head>', '<head><meta name="release" content="2">')
      .replace(/(name="built" content=")(\d+)/, (_, a: string, n: string) => a + (Number(n) + 1));
  };
  const server = createServer((req, res) => {
    const path = new URL(req.url!, 'http://x').pathname.replace(/^\/$/, '/index.html');
    const two = release === 2 && !(late && path === '/index.html');
    const name = path.replace(/~2(\.\w+)$/, '$1');
    const file = join(dist, name);
    const gone = scripts.has(name.replace('/assets/', '')) && two !== (name !== path);
    if (!file.startsWith(dist) || !existsSync(file) || gone) return void res.writeHead(404).end();
    const type = TYPES[extname(file)] ?? 'application/octet-stream';
    const body = readFileSync(file);
    res.writeHead(200, { 'content-type': type, 'cache-control': 'max-age=600' });
    res.end(two && /javascript|css|html|json/.test(type) ? second(name, body.toString()) : body);
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
    publish: () => void (release = 2),
    /** the start page of the first release is still delivered */
    late: (on: boolean) => void (late = on),
    off: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}
/** Opens the first release and waits until it works offline. */
async function firstRelease(context: BrowserContext, url: string) {
  await context.addInitScript(() => localStorage.setItem('algevia:v2:settings', JSON.stringify({ language: 'en' })));
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).active, null, { timeout: 30_000 });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  expect(await shells(page)).toHaveLength(1);
  return page;
}
const shells = (page: Page) =>
  page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith('algevia-shell-')));
const offered = (page: Page) => page.getByText('A new version is available');
/** Waits until the waiting version is in charge, as it is soon after the last page of the app was closed. Nobody opens the
 *  app again before that; a test does, and in that very moment the browser can stop the version before although it has to
 *  answer: with a test tool attached to the workers the page then never opens (Chromium issue 589233823, Playwright
 *  issue 44287), otherwise it can stay empty until it is reloaded. */
async function takenOver(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const state = new Map<string, string>();
  cdp.on('ServiceWorker.workerVersionUpdated', (e) => e.versions.forEach((v) => state.set(v.versionId, v.status)));
  await cdp.send('ServiceWorker.enable');
  await expect
    .poll(() => [...state.values()].filter((s) => s !== 'redundant'), { timeout: 30_000 })
    .toEqual(['activated']);
  await cdp.detach();
}
/** The app runs, and it is this release. */
const runs = async (page: Page, release: 1 | 2) => {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('meta[name=release]')).toHaveCount(release - 1);
};

for (const way of ['with the button', 'at the next start'] as const)
  for (const line of ['with a connection', 'without one'] as const)
    test(`Release Z: a new version takes over ${way} ${line}, and the app opens with and without a connection`, async ({
      context,
    }) => {
      const site = await twoReleases();
      try {
        let page = await firstRelease(context, site.url);
        site.publish();
        // found without loading the page again: its first version is what the browser keeps for ten minutes
        await page.evaluate(async () => void (await (await navigator.serviceWorker.ready).update()));
        await expect(offered(page)).toBeVisible({ timeout: 60_000 });
        expect(await shells(page)).toHaveLength(2);

        if (line === 'without one') site.off();
        if (way === 'with the button') await page.getByRole('button', { name: 'Reload', exact: true }).click();
        else {
          await page.close();
          page = await context.newPage();
          await takenOver(page);
          await page.goto(`${site.url}#/tools`);
        }
        // (the page reloads itself when the new version is in charge; it cannot be asked at that moment)
        await expect
          .poll(() => shells(page).catch(() => null), { timeout: 30_000 })
          .toEqual(['algevia-shell-000000000002']);
        await runs(page, 2);
        site.off();
        await page.reload();
        await runs(page, 2);
        await page.goto(site.url + labHref(LABS[0])); // a page whose script was not loaded before
        await expect(page.getByRole('heading', { level: 1, name: LABS[0].title.en, exact: true })).toBeVisible();
        await expect(page.getByTestId('lab-view')).toContainText(/\S/);
      } finally {
        site.off();
      }
    });

test('Release Z: a server that still delivers the start page of the version before neither spoils the new version nor stops the app', async ({
  context,
}) => {
  const site = await twoReleases();
  try {
    const page = await firstRelease(context, site.url);
    const look = () =>
      page.evaluate(async () => {
        const reg = await navigator.serviceWorker.ready;
        await reg.update().catch(() => undefined);
        while (reg.installing) await new Promise((r) => setTimeout(r, 50));
        return !!reg.waiting;
      });
    site.publish();
    site.late(true);
    expect(await look()).toBe(false); // the files do not belong together: not installed
    await page.reload();
    await runs(page, 1);
    site.late(false);
    expect(await look()).toBe(true); // tried again
    await page.getByRole('button', { name: 'Reload', exact: true }).click();
    await expect.poll(() => shells(page).catch(() => null)).toEqual(['algevia-shell-000000000002']);
    await runs(page, 2);
    // the old start page once more; its scripts are gone from the server and from this device
    site.late(true);
    await page.reload();
    await runs(page, 2);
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
