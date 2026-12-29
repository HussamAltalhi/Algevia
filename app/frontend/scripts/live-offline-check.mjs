// Offline check of a deployed site or a local build in real Microsoft Edge (Playwright, channel msedge, a fresh
// temporary profile, synthetic data only; D-71). The desktop app's built-in browser pane refuses every service worker,
// so offline behaviour is checked here, never there.
// Usage (from app/frontend): node scripts/live-offline-check.mjs . <site url | dist directory> [--headed]
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
const [, , frontend, target, flag] = process.argv;
const require = createRequire(resolve(frontend, 'package.json')); // an absolute path: createRequire refuses relative ones
const { chromium } = require('@playwright/test');
// target: a site URL, or a dist directory to serve locally (http://127.0.0.1:<port>/, GitHub-Pages-like caching)
let SITE = target;
let server = null;
if (!/^https?:/.test(target)) {
  const { createServer } = await import('node:http');
  const { readFileSync, existsSync, statSync } = await import('node:fs');
  const { extname, normalize } = await import('node:path');
  const types = {
    '.html': 'text/html',
    '.js': 'application/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.woff2': 'font/woff2',
    '.webmanifest': 'application/manifest+json',
  };
  server = createServer((req, res) => {
    const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^[\\/]+/, '');
    let f = join(target, p);
    if (!existsSync(f) || statSync(f).isDirectory()) f = join(target, p, 'index.html');
    if (!existsSync(f)) return res.writeHead(404).end();
    res.writeHead(200, {
      'content-type': types[extname(f)] ?? 'application/octet-stream',
      'cache-control': 'max-age=600',
    });
    res.end(readFileSync(f));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  SITE = `http://127.0.0.1:${server.address().port}/`;
}

const results = [];
const step = async (name, fn) => {
  const t0 = Date.now();
  try {
    const detail = await fn();
    results.push({ name, ok: true, detail, s: ((Date.now() - t0) / 1000).toFixed(1) });
  } catch (e) {
    results.push({
      name,
      ok: false,
      detail: String(e.message || e)
        .split('\n')[0]
        .slice(0, 220),
    });
  }
  const r = results.at(-1);
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail !== undefined ? ' — ' + JSON.stringify(r.detail) : ''}`);
};

const browser = await chromium.launch({ channel: 'msedge', headless: flag !== '--headed' });
const context = await browser.newContext();
const page = await context.newPage();
await page.addInitScript(() => {
  if (!localStorage.getItem('algevia:v2:settings'))
    localStorage.setItem('algevia:v2:settings', JSON.stringify({ language: 'en' }));
});
const go = (h) => page.goto(SITE + h);
const visible = (loc, timeout = 30000) => loc.first().waitFor({ state: 'visible', timeout });

await step('browser', async () => browser.version());
await step('service worker registers and activates', async () => {
  await go('#/dashboard');
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).active, null, { timeout: 60000 });
  return page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).active.scriptURL);
});
await step('page is controlled after reload', async () => {
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30000 });
  return true;
});
await step('app shell cached', async () =>
  page.evaluate(async () => {
    const keys = (await caches.keys()).filter((k) => k.startsWith('algevia-shell-'));
    return { keys, entries: (await (await caches.open(keys[0])).keys()).length };
  }),
);
await step('the stored start page names only stored files', async () =>
  page.evaluate(async () => {
    const [name] = (await caches.keys()).filter((k) => k.startsWith('algevia-shell-'));
    const shell = await caches.open(name);
    const files = (await (await shell.match('index.html')).text()).match(/assets\/[^"']+/g);
    for (const f of files) if (!(await shell.match(f))) throw new Error(`${f} is not in ${name}`);
    return files.length;
  }),
);
/** Downloads one pack of the page "Offline content" (Release Z); `list` and `group` say where it stands. */
const download = async (id, list, group) => {
  await go('#/offline');
  const pack = page.locator(`[data-pack="${id}"]`);
  const open = page.getByTestId(list).getByRole('button', { name: group, exact: true });
  await visible(open);
  if (!(await pack.count())) await open.click();
  await pack.getByRole('button', { name: /^Download/ }).click();
  await visible(page.locator(`[data-pack="${id}"][data-status=current]`), 180000);
  return 'downloaded';
};
await step('download baseline C04 (2.1.0)', () => download('C04', 'offline-exercises', 'Mathematics'));
await step('download extension C15 (3.0.0)', () => download('C15', 'offline-exercises', 'Mathematics'));
await step('download Computer Science CS04', () => download('CS04', 'offline-exercises', 'Computer Science'));
await step('download the lessons of linear algebra', () =>
  download('sub-linear-algebra', 'offline-lessons', 'Mathematics'),
);
await step('data cache entries', async () =>
  page.evaluate(async () => (await (await caches.open('algevia-data-v2')).keys()).length),
);
// visit the puzzle pages online once, as a user would
await step('online: crossword generates', async () => {
  await go('#/crosswords');
  await page.getByRole('button', { name: 'Generate' }).click();
  await visible(page.getByTestId('crossword-grid'));
  return true;
});
await step('online: word search generates', async () => {
  await go('#/wordsearch');
  await page.getByTestId('ws-generate').click();
  await visible(page.getByTestId('ws-grid'));
  return true;
});

await step('clear the HTTP cache (a later day: only the app own caches remain)', async () => {
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.clearBrowserCache');
  return true;
});
await context.setOffline(true);
await step('OFFLINE: reload shows the app', async () => {
  await page.reload();
  await visible(page.getByRole('heading', { level: 1 }));
  return page.getByRole('heading', { level: 1 }).first().innerText();
});
for (const r of [
  'dashboard',
  'offline',
  'learn?l=les-det-2x2',
  'math',
  'cs',
  'smart',
  'review',
  'sudoku',
  'logic',
  'pack',
  'editor',
  'workbook',
  'history',
  'performance',
  'workspace',
  'feedback',
  'settings',
  'viz',
  'labs?l=linear-algebra',
  'tools?l=matrix-calculator',
  'paths?p=pth-linear-algebra-start',
  'plan',
  'diagnostic?p=pth-computer-numbers',
  'revision',
  'tests?v=exam',
  'performance?v=knowledge',
  'performance?v=report',
  'performance?v=achievements',
]) {
  await step(`OFFLINE: route #/${r}`, async () => {
    await go(`#/${r}`);
    await visible(page.getByRole('heading', { level: 1 }));
    const err = await page.getByText(/Something went wrong|Failed to fetch dynamically imported module/).count();
    if (err) throw new Error('error message shown');
    return page.getByRole('heading', { level: 1 }).first().innerText();
  });
}
const batch = async (route, cat) => {
  await go(route);
  await page.locator('select').first().selectOption(cat);
  await page.getByRole('button', { name: 'New batch' }).click();
  await visible(page.getByTestId('exercise'), 60000);
  return `${await page.getByTestId('exercise').count()} exercises`;
};
await step('OFFLINE: the search finds a downloaded lesson and opens it', async () => {
  await go('#/dashboard');
  await page.getByTestId('search-open').click();
  await page.getByTestId('search-input').fill('determinant of a 2x2');
  const hit = page.locator('[data-hit*="les-det-2x2"]');
  await visible(hit);
  await hit.first().click();
  await visible(page.getByTestId('example'));
  return page.getByRole('heading', { level: 1 }).first().innerText();
});
await step('OFFLINE: Home recommends lessons', async () => {
  await go('#/dashboard');
  const lessons = page.getByTestId('home-lessons').getByRole('listitem');
  await visible(lessons);
  return `${await lessons.count()} lessons`;
});
await step('OFFLINE: baseline C04 from downloaded data', () => batch('#/math', 'C04'));
await step('OFFLINE: extension C15 from downloaded data', () => batch('#/math', 'C15'));
await step('OFFLINE: CS04 from downloaded data', () => batch('#/cs', 'CS04'));
await step('OFFLINE: not-downloaded C13 says offline', async () => {
  await go('#/math');
  await page.locator('select').first().selectOption('C13');
  await page.getByRole('button', { name: 'New batch' }).click();
  try {
    await visible(page.getByText(/You are offline/), 15000);
  } catch (e) {
    throw new Error(
      'shown instead: exercises=' +
        (await page.getByTestId('exercise').count()) +
        ' first=' +
        (await page
          .getByTestId('exercise')
          .first()
          .getAttribute('data-id')
          .catch(() => '-')) +
        ' select=' +
        (await page.locator('select').first().inputValue()) +
        ' status=' +
        (await page.locator('[role=status],[role=alert]').allInnerTexts()).join(' / ').slice(0, 300),
      { cause: e },
    );
  }
  return 'graceful message';
});
await step('OFFLINE: Sudoku generates', async () => {
  await go('#/sudoku');
  await page.getByRole('button', { name: 'Generate' }).click();
  await visible(page.getByTestId('sudoku-grid'), 60000);
  return true;
});
await step('OFFLINE: logic puzzle generates', async () => {
  await go('#/logic?k=futoshiki&l=1&s=offline');
  await visible(page.getByTestId('logic-id'));
  return page.getByTestId('logic-id').innerText();
});
await step('OFFLINE: crossword generates', async () => {
  await go('#/crosswords');
  await page.getByRole('button', { name: 'Generate' }).click();
  await visible(page.getByTestId('crossword-grid'), 20000);
  return true;
});
await step('OFFLINE: word search generates', async () => {
  await go('#/wordsearch');
  await page.getByTestId('ws-generate').click();
  await visible(page.getByTestId('ws-grid'), 20000);
  return true;
});
await step(
  'OFFLINE: an exam from downloaded data starts, keeps a typed answer over a reload, and is submitted',
  async () => {
    await go('#/tests?v=exam');
    await page.getByTestId('exam-section-category').first().selectOption('C04');
    await page.getByTestId('exam-section-quantity').first().fill('2');
    await page.getByTestId('exam-prepare').click();
    await page.getByTestId('exam-begin').click();
    const field = page.getByTestId('answer-form').locator('input').first();
    await visible(field, 60000);
    await field.fill('999999');
    await page.waitForTimeout(1500); // typed answers are stored shortly after the last key
    await page.reload();
    await go('#/dashboard');
    await page.getByTestId('home-resume').click();
    await visible(field);
    if ((await field.inputValue()) !== '999999') throw new Error('the typed answer was lost');
    await page.getByTestId('exam-end').click();
    await page.getByTestId('exam-end-sure').click();
    await visible(page.getByTestId('exam-section-row').or(page.getByTestId('retake')));
    return 'typed answer kept, exam submitted';
  },
);
await step('OFFLINE: Smart Practice starts and records an answer', async () => {
  await go('#/smart');
  // the selection changes with the day and may hold any kind of answer: typed fields, options, an order. Answer until
  // one is judged incorrect, which the next two steps need.
  await page.getByTestId('smart-count').fill('10');
  await page.getByTestId('smart-start').click();
  const items = page.getByTestId('practice-item');
  await visible(items, 60000);
  const seen = [];
  for (const item of await items.all()) {
    const typed = item.locator('input:not([type=radio]):not([type=checkbox])');
    if (await typed.count()) for (const input of await typed.all()) await input.fill('999999');
    else {
      const choice = item.locator('input[type=radio], input[type=checkbox]');
      if (!(await choice.count())) continue;
      await choice.first().check();
    }
    await item.getByTestId('check').click();
    const outcome = item.getByTestId('outcome');
    // an answer that is not complete or not readable shows no outcome: go on with the next exercise
    if (
      !(await outcome.waitFor({ timeout: 3000 }).then(
        () => true,
        () => false,
      ))
    )
      continue;
    seen.push(await outcome.innerText());
    if (seen.at(-1).includes('Incorrect')) return `${await items.count()} items; outcomes ${seen.join(', ')}`;
  }
  throw new Error(`no answer was judged incorrect: ${seen.join(', ') || 'nothing was judged'}`);
});
await step('OFFLINE: learning record stored and listed in History', async () => {
  await go('#/history');
  await visible(page.getByTestId('history-row'));
  return `${await page.getByTestId('history-row').count()} row(s)`;
});
await step('OFFLINE: Mistake Bank lists the mistake', async () => {
  await go('#/review');
  await visible(page.locator('[data-testid=review-list] > li'));
  return `${await page.locator('[data-testid=review-list] > li').count()} mistake(s)`;
});
await context.setOffline(false);
await browser.close();
server?.close();
console.log(`\n${results.filter((r) => r.ok).length} passed, ${results.filter((r) => !r.ok).length} failed`);
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
