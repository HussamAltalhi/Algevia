// Algevia 4.0 Release T (D-83): the Learning Center in the browser, requirements A01–A12.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { LearnIndex, DomainReference } from '../../src/learn/types.ts';
import { PUZZLE_KINDS } from '../../src/learning/types.ts';

const index = JSON.parse(
  readFileSync(fileURLToPath(new URL('../../public/data/learn/manifest.json', import.meta.url)), 'utf8'),
) as LearnIndex;
const references = index.domains.map(
  (d) =>
    JSON.parse(
      readFileSync(fileURLToPath(new URL(`../../public/data/learn/${d.id}/reference.json`, import.meta.url)), 'utf8'),
    ) as DomainReference,
);
const formulas = references.flatMap((r) => r.formulas);
const terms = references.flatMap((r) => r.terms);
const subjects = index.domains.flatMap((d) => d.subjects.filter((s) => s.topics.some((t) => t.lessons.length)));

async function open(page: Page, hash: string, settings: Record<string, unknown> = { language: 'en' }) {
  await page.addInitScript((s) => {
    if (sessionStorage.getItem('seeded')) return;
    localStorage.setItem('algevia:v2:settings', JSON.stringify(s));
    sessionStorage.setItem('seeded', '1');
  }, settings);
  await page.goto(`./#/${hash}`);
}
const learnRequests = (page: Page) => {
  const seen: string[] = [];
  page.on('request', (r) => {
    const m = /\/data\/learn\/([^?]+)/.exec(r.url());
    if (m) seen.push(m[1]);
  });
  return seen;
};

test('A01: menu → Learning Center → subject → lesson; each step loads only what it opens; links can be shared', async ({
  page,
}) => {
  const asked = learnRequests(page);
  await open(page, 'dashboard');
  await page.getByRole('navigation', { name: 'Menu' }).first().getByRole('link', { name: 'Learning Center' }).click();
  for (const s of subjects) await expect(page.locator(`main a[href="#/learn?s=${s.id}"]`)).toBeVisible();
  expect(new Set(asked)).toEqual(new Set(['manifest.json']));
  await page.getByRole('link', { name: 'Linear algebra' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Linear algebra' })).toBeVisible();
  expect(asked.filter((f) => f.includes('les-'))).toEqual([]);
  await page.locator('[data-lesson=les-det-2x2]').click();
  await expect(page.getByTestId('example')).toHaveCount(5);
  expect([...new Set(asked.filter((f) => f.includes('les-')))]).toEqual(['dom-math/les-det-2x2.json']);
  await page.reload();
  await expect(page.getByTestId('example')).toHaveCount(5);
  await page.goto('./#/learn?l=les-no-such');
  await expect(page.getByText('There is no lesson or subject at this address.')).toBeVisible();
});

test('A01: a category leads to its lesson', async ({ page }) => {
  await open(page, 'math?c=C32', { language: 'ar' });
  await page.getByTestId('lesson-link').getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1, name: 'منطق القضايا' })).toBeVisible();
  await page.goto('./#/cs?c=CS01');
  await expect(page.getByTestId('lesson-link').getByRole('link')).toHaveAttribute(
    'href',
    '#/learn?l=les-binary-arithmetic',
  );
});

test('F01: every puzzle type leads to its tutorial, and the tutorial back to the puzzle', async ({ page }) => {
  await open(page, 'dashboard');
  const topics = index.domains.find((d) => d.id === 'dom-puzzles')!.subjects.flatMap((s) => s.topics);
  expect(topics.flatMap((t) => t.covers ?? []).sort()).toEqual([...PUZZLE_KINDS].sort());
  const own: Record<string, string> = { sudoku: 'sudoku', crossword: 'crosswords', wordsearch: 'wordsearch' };
  for (const { covers, lessons: tutorials } of topics) {
    const kind = covers![0];
    await page.goto(`./#/${own[kind] ?? `logic?k=${kind}&l=1&s=tutorial`}`);
    const links = page.getByTestId('lesson-link').getByRole('link');
    await expect(links).toHaveCount(tutorials.length); // Sudoku has two
    for (const [i, lesson] of tutorials.entries()) {
      await expect(links.nth(i)).toHaveAttribute('href', `#/learn?l=${lesson.id}`);
      await links.nth(i).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(lesson.title.en);
      // calculations and jumbled letters need no board
      if (kind !== 'mental' && kind !== 'anagram') await expect(page.getByTestId('board').first()).toBeVisible();
      await expect(page.getByTestId('lesson-practice').getByRole('link')).toHaveAttribute(
        'href',
        // a lesson for a level opens that level
        own[kind]
          ? `#/${own[kind]}${lesson.id === 'les-puzzle-sudoku-advanced' ? '?l=5' : ''}`
          : new RegExp(`k=${kind}&`),
      );
      await page.goBack();
    }
  }
});

test('A01: a page whose lesson is not written yet shows no empty link', async ({ page }) => {
  await page.route('**/data/learn/manifest.json*', (route) => {
    const x = structuredClone(index);
    for (const d of x.domains) for (const s of d.subjects) for (const q of s.topics) q.lessons = [];
    return route.fulfill({ json: x });
  });
  await open(page, 'sudoku');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByTestId('lesson-link')).toHaveCount(0);
});

for (const [language, theme, width] of [
  ['ar', 'dark', 360],
  ['en', 'light', 768],
  ['ar', 'light', 1280],
  ['en', 'dark', 360],
] as const)
  for (const domain of index.domains)
    test(`A02, A11: every lesson of ${domain.id} in ${language}, ${theme}, ${width} px, one language and both`, async ({
      page,
    }) => {
      const lessons = domain.subjects.flatMap((s) => s.topics.flatMap((t) => t.lessons));
      test.slow();
      const errors: string[] = [];
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      page.on('pageerror', (e) => errors.push(e.message));
      await page.setViewportSize({ width, height: 900 });
      await open(page, 'learn', { language, theme });
      const problems: string[] = [];
      for (const reading of ['app', 'both'])
        for (const l of lessons) {
          await page.goto(`./#/learn?l=${l.id}`);
          await expect(page.getByRole('heading', { level: 1 })).toContainText(l.title[language]);
          await expect(page.getByTestId('example').first()).toBeVisible();
          await page.getByTestId('reading-mode').selectOption(reading);
          while (await page.getByTestId('example-all').count()) await page.getByTestId('example-all').first().click();
          const r = await page.evaluate(() => {
            const main = document.querySelector('main')!;
            // every text of the page, also in titles and buttons (Release AA: titles of examples were left out here)
            const text: string[] = [];
            const walk = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
            while (walk.nextNode())
              if (!walk.currentNode.parentElement!.closest('.katex,pre,code')) text.push(walk.currentNode.nodeValue!);
            return {
              over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
              katex: main.querySelectorAll('.katex-error').length,
              // a puzzle board is read as a whole: it never needs sideways scrolling, not even on a phone
              wideBoards: [...main.querySelectorAll('[data-testid=board]')].filter(
                (e) => e.scrollWidth > e.parentElement!.clientWidth,
              ).length,
              markup: text.filter((s) => /\$[^\d]|`|\\[a-z]|\blearn\.\w/.test(s)).slice(0, 2),
              wrongWay: [...main.querySelectorAll('pre,code,.katex')].filter(
                (e) => getComputedStyle(e).direction !== 'ltr',
              ).length,
              pairs: [...main.querySelectorAll('[data-testid=bi]')].map((e) => {
                const [a, b] = [...e.children].map((c) => c.getBoundingClientRect());
                return b.top >= a.bottom - 1 ? 'below' : Math.abs(a.top - b.top) < 1 ? 'beside' : 'crooked';
              }),
            };
          });
          const layout = new Set(r.pairs);
          const wanted = reading === 'app' ? [] : [width < 768 ? 'below' : 'beside'];
          if (
            r.over > 0 ||
            r.katex ||
            r.wideBoards ||
            r.markup.length ||
            r.wrongWay ||
            [...layout].join() !== wanted.join()
          )
            problems.push(`${l.id} ${reading}: ${JSON.stringify({ ...r, pairs: [...layout] })}`);
        }
      expect(problems).toEqual([]);
      expect(errors).toEqual([]);
    });

test('A02, A03, A08: steps on request, checks, finishing; the path moves on and mastery stays as it was', async ({
  page,
}) => {
  await open(page, 'paths?p=pth-linear-algebra-start');
  await expect(page.getByTestId('path-position')).toHaveText('0 of 5 lessons finished');
  const next = page.getByTestId('step').first();
  await expect(next).toHaveAttribute('data-step', 'lesson:les-linear-equation');
  // a lesson opened from its path is read as part of the path (Release Z, G04)
  await expect(next.getByTestId('step-go')).toHaveAttribute(
    'href',
    '#/learn?l=les-linear-equation&p=pth-linear-algebra-start',
  );
  await page.goto('./#/learn?l=les-linear-system');
  await expect(page.getByTestId('prerequisites').locator('[data-evidence=none]')).toHaveCount(1);
  await expect(page.getByTestId('study-first').getByRole('link')).toHaveAttribute(
    'href',
    '#/learn?l=les-linear-equation',
  );
  await page.getByTestId('study-first').getByRole('link').click();
  // until then the examples are those of the lesson before
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('First-degree equations');
  const example = page.getByTestId('example').first();
  await expect(example.getByRole('listitem')).toHaveCount(0);
  await example.getByTestId('example-next').click();
  await expect(example.getByRole('listitem')).toHaveCount(1);
  await expect(example.getByTestId('example-result')).toHaveCount(0);
  await example.getByTestId('example-all').click();
  await expect(example.getByTestId('example-result')).toBeVisible();
  const check = page
    .getByTestId('check')
    .filter({ has: page.getByRole('radio') })
    .first();
  await check.getByRole('radio').first().check();
  await check.getByTestId('check-submit').click();
  await expect(check.getByTestId('check-outcome')).toHaveAttribute('data-ok', /true|false/);
  await page.getByRole('button', { name: 'I finished reading' }).click();
  await expect(page.getByTestId('lesson-status')).toHaveAttribute('data-state', 'finished');
  await page.goto('./#/paths?p=pth-linear-algebra-start');
  await expect(page.getByTestId('path-position')).toHaveText('1 of 5 lessons finished');
  // the finished lesson is not a step again; practice that shows the concept may come before the next lesson
  await expect(page.locator('[data-step="lesson:les-linear-equation"]')).toHaveCount(0);
  await expect(page.locator('[data-step="lesson:les-linear-system"]').getByTestId('step-go')).toHaveAttribute(
    'href',
    '#/learn?l=les-linear-system&p=pth-linear-algebra-start',
  );
  await page.goto('./#/learn?l=les-linear-system');
  await expect(page.getByTestId('prerequisites').locator('[data-evidence=read], [data-evidence=checked]')).toHaveCount(
    1,
  );
  await expect(page.getByTestId('study-first')).toHaveCount(0);
  // reading leaves no learning session: accuracy, mastery and the Mistake Bank have nothing to count
  const kinds = await page.evaluate(
    () =>
      new Promise<Record<string, unknown[]>>((res, rej) => {
        const q = indexedDB.open('algevia-results');
        q.onerror = () => rej(q.error);
        q.onsuccess = () => {
          const tx = q.result.transaction(['sessions', 'items']);
          const s = tx.objectStore('sessions').getAllKeys();
          const i = tx.objectStore('items').getAllKeys();
          tx.oncomplete = () => res({ sessions: s.result, items: i.result });
        };
      }),
  );
  expect(kinds.sessions).toEqual([]);
  expect(kinds.items.sort()).toEqual(['lesson:les-linear-equation', 'lesson:les-linear-system']);
});

test('A03: every path is listed once, under the domain of the lesson it leads to', async ({ page }) => {
  await open(page, 'paths');
  await expect(page.locator('[data-path]')).toHaveCount(index.paths.length);
  let listed = 0;
  for (const d of index.domains) {
    const lessons = new Set(d.subjects.flatMap((s) => s.topics.flatMap((t) => t.lessons.map((l) => l.id))));
    const paths = index.paths.filter((p) => lessons.has(p.lessons.at(-1)!));
    listed += paths.length;
    const group = page.getByRole('region', { name: d.title.en, exact: true });
    if (!paths.length) await expect(group).toHaveCount(0);
    for (const p of paths) await expect(group.locator(`[data-path=${p.id}]`)).toBeVisible();
  }
  expect(listed).toBe(index.paths.length);
});

test('A03: a path leads to its optional diagnostic and locks nothing', async ({ page }) => {
  await open(page, 'paths?p=pth-computer-numbers');
  await page.getByTestId('path-diagnose').click();
  await expect(page.getByTestId('diagnostic-path-select')).toHaveValue('pth-computer-numbers');
  await expect(page.getByTestId('diagnostic-result')).toContainText('Not enough evidence'); // more in personal.spec.ts
  await page.getByTestId('diagnostic-path').click();
  await page.locator('[data-lesson=les-binary-arithmetic]').click();
  await expect(page.getByTestId('example').first()).toBeVisible();
});

test('A04, A05: formulas and terms are found in both languages', async ({ page }) => {
  await open(page, 'formulas', { language: 'ar' });
  await expect(page.getByTestId('formula')).toHaveCount(formulas.length);
  await expect(page.locator('main .katex-error')).toHaveCount(0);
  await page.getByRole('searchbox').fill('كرامر');
  await expect(page.getByTestId('formula')).toHaveCount(1);
  await page.getByRole('searchbox').fill('cramer');
  await expect(page.getByTestId('formula')).toHaveCount(1);
  await page.getByTestId('formula-toggle').click();
  await expect(page.getByTestId('example')).toHaveCount(1);
  await page.goto('./#/glossary');
  await expect(page.locator('[data-term]')).toHaveCount(terms.length);
  await page.getByRole('searchbox').fill('محدد');
  await expect(page.locator('[data-term=trm-determinant]')).toBeVisible();
  await page.getByRole('searchbox').fill('determinant');
  await expect(page.locator('[data-term=trm-determinant]')).toBeVisible();
  // like the search of the whole app (D-90): with the article, in the plural, by its other name, and nearly right
  for (const q of ['المحدد', 'determinants', 'مححدد مصفوفة']) {
    await page.getByRole('searchbox').fill(q);
    await expect(page.locator('[data-term=trm-determinant]'), q).toBeVisible();
    expect(await page.locator('[data-term]').count(), q).toBeLessThan(40);
  }
  // the lessons of a term stand under the subject whose meaning they use
  const cards = page.locator('[data-term=trm-determinant] [data-subject=sub-linear-algebra] a');
  expect(await cards.count()).toBeGreaterThan(2);
  await page.goto('./#/glossary?t=trm-join');
  await expect(page.locator('[data-term]')).toHaveCount(1);
});

test('A04, A05, A06: formulas, terms and cards can be narrowed to a domain or a subject', async ({ page }) => {
  // an entry belongs to a subject when a lesson of that subject uses it
  const lessonsOf = new Map(
    index.domains.flatMap((d) =>
      d.subjects.map((s) => [s.id, new Set(s.topics.flatMap((t) => t.lessons.map((l) => l.id)))] as const),
    ),
  );
  const uses = (sub: string, e: { lessons: string[] }) => e.lessons.some((l) => lessonsOf.get(sub)!.has(l));
  const cs = references[index.domains.findIndex((d) => d.id === 'dom-cs')];
  const inNetworks = terms.filter((x) => uses('sub-networks', x)).length;
  const inAlgebra = formulas.filter((x) => uses('sub-algebra', x)).length;
  expect(Math.min(inNetworks, inAlgebra)).toBeGreaterThan(0);

  await open(page, 'glossary', { language: 'ar' });
  await page.getByTestId('term-subject').selectOption('sub-networks');
  await expect(page.locator('[data-term]')).toHaveCount(inNetworks);
  await page.getByTestId('term-subject').selectOption('dom-cs');
  await expect(page.locator('[data-term]')).toHaveCount(cs.terms.length);
  await page.goto('./#/formulas');
  await page.getByTestId('formula-subject').selectOption('sub-algebra');
  await expect(page.getByTestId('formula')).toHaveCount(inAlgebra);
  await page.goto('./#/cards');
  await page.getByTestId('cards-kind').selectOption('formulas');
  await page.getByTestId('cards-subject').selectOption('sub-algebra');
  await expect(page.getByTestId('cards.total')).toHaveText(String(inAlgebra));
});

test('A06: a round of flashcards; the next day is announced', async ({ page }) => {
  await open(page, 'cards');
  await page.getByTestId('cards-kind').selectOption('formulas');
  await page.getByTestId('cards-subject').selectOption('sub-number-theory');
  const n = Number(await page.getByTestId('cards.total').textContent());
  expect(n).toBeGreaterThan(1);
  await page.getByTestId('cards-start').click();
  await page.getByTestId('card-turn').click();
  await expect(page.getByTestId('card-back')).toBeVisible();
  await page.getByTestId('grade-again').click(); // comes back at the end of the round
  for (let i = 0; i < n; i++) {
    await page.getByTestId('card-turn').click();
    await page.getByTestId('grade-good').click();
  }
  await expect(page.getByTestId('cards-result')).toHaveText(`Known: ${n - 1} · with effort: 0 · not known: 1`);
  await page.getByRole('button', { name: 'Back to the cards' }).click();
  const tomorrow = await page.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toLocaleDateString('en', { year: 'numeric', month: 'short', day: 'numeric' });
  });
  await expect(page.getByTestId('cards-none')).toHaveText(`Nothing due today. Next review: ${tomorrow}.`);
});

test('A07: the concept map works by keyboard, and the list says the same', async ({ page }) => {
  await open(page, 'concepts');
  await page.getByTestId('concepts-subject').selectOption('sub-linear-algebra');
  const map = page.getByTestId('concept-map');
  await expect(map.locator('[data-edge]').first()).toBeAttached();
  const edges = await map.locator('[data-edge]').evaluateAll((l) => l.map((e) => e.getAttribute('data-edge')));
  await map.locator('[data-concept=con-det-2x2]').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('concept')).toHaveAttribute('data-id', 'con-det-2x2');
  await expect(page).toHaveURL(/#\/concepts\?c=con-det-2x2$/);
  await expect(map.locator('[data-concept=con-det-2x2]')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('tab', { name: 'List' }).click();
  const listed = await page
    .getByTestId('concept-list')
    .evaluate((list) =>
      [...list.querySelectorAll('[data-item]')].flatMap((li) =>
        [...li.querySelectorAll('a[href*="?c="]')].map(
          (a) => `${a.getAttribute('href')!.split('?c=')[1]}>${li.getAttribute('data-item')}`,
        ),
      ),
    );
  expect(listed.sort()).toEqual(edges.sort());
  await page.getByTestId('concept-lesson').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/determinant/i);
});

test('A10: the tutor accepts any correct line, rejects a wrong one with a reason, and says what it cannot read', async ({
  page,
}) => {
  await open(page, 'tutor?k=equation');
  await page.getByTestId('tutor-own').click();
  await page.locator('main input').first().fill('2(x+3)=10');
  await page.getByTestId('tutor-own-start').click();
  const line = page.getByTestId('tutor-line-0');
  const state = page.getByTestId('tutor-verdict').locator('[data-state]');
  const enter = async (s: string) => {
    await line.fill(s);
    await page.getByTestId('tutor-check').click();
  };
  await enter('2x+3=10');
  await expect(state).toHaveAttribute('data-state', 'wrong');
  await enter('sin(x)=1');
  await expect(state).toHaveAttribute('data-state', 'unsupported');
  await enter('x+3=5'); // divided first: not the usual way, but right
  await expect(state).toHaveAttribute('data-state', 'accepted');
  await page.getByTestId('tutor-hint').click();
  await expect(page.getByTestId('tutor-hints').getByRole('paragraph')).toHaveCount(1);
  await page.getByTestId('tutor-solution').click();
  await expect(page.getByTestId('tutor-worked').getByRole('listitem').last()).toContainText('2');
  await enter('x=2');
  await expect(page.getByTestId('tutor-done')).toBeVisible();
});

test('A12: the study guide is made of the lessons, formulas and terms of a subject', async ({ page }) => {
  await open(page, 'learn?s=sub-linear-algebra&g=1');
  const guide = page.getByTestId('guide');
  await expect(guide).toBeVisible();
  for (const name of ["Cramer's rule", 'determinant', 'augmented matrix'])
    await expect(guide.getByText(name).first()).toBeVisible();
  await expect(guide.locator('.katex').first()).toBeVisible();
  await expect(guide.getByTestId('guide-assessment')).toContainText('How to check yourself:'); // and with what (§9)
  expect((await guide.getByTestId('guide-assessment').textContent())!.length).toBeGreaterThan(60);
});

test('offline: the index is there, a lesson that was read opens, an unread one says so, a kept domain is complete', async ({
  page,
  context,
}) => {
  await open(page, 'learn');
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).active, null, { timeout: 30_000 });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  // the pages of the shell are all precached; the lessons are not
  expect(await page.evaluate(async () => (await (await caches.open('algevia-learn-v1')).keys()).length)).toBe(0);
  await page.goto('./#/learn?l=les-cramer');
  await expect(page.getByTestId('example')).toHaveCount(5);
  await page.goto('./#/learn');
  const cs = page.locator('[data-pack=dom-cs]');
  await cs.getByRole('button', { name: 'Download' }).click();
  await expect(cs).toContainText('Available offline', { timeout: 60_000 });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.clearBrowserCache');
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('link', { name: 'Linear algebra' })).toBeVisible();
  await page.goto('./#/learn?l=les-cramer');
  await expect(page.getByTestId('example')).toHaveCount(5);
  await page.goto('./#/learn?l=les-sql-select');
  await expect(page.getByTestId('example')).toHaveCount(5);
  await page.goto('./#/learn?l=les-det-2x2');
  await expect(page.getByTestId('learn-failed')).toContainText('not stored on this device');
  await expect(page.getByTestId('example')).toHaveCount(0);
  // the page says which lesson it is, where it belongs and how to get it (D-90)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/determinant/i);
  await expect(page.getByTestId('crumbs').getByRole('link', { name: 'Linear algebra' })).toBeVisible();
  await expect(page.getByTestId('learn-failed').getByRole('link')).toHaveAttribute('href', '#/offline');
  // the references of one domain are here, and the lists say which are not
  for (const [hash, item, whole] of [
    ['glossary', '[data-term=trm-join]'],
    ['formulas', '[data-testid=formula]'],
    ['concepts', '[data-testid=concept-map]', 'names and links of all concepts are stored with every domain'],
  ]) {
    await page.goto(`./#/${hash}`);
    await expect(page.locator(item).first(), hash).toBeVisible();
    if (whole) await expect(page.getByTestId('learn-missing'), whole).toHaveCount(0);
    if (whole) continue;
    await expect(page.getByTestId('learn-missing'), hash).toContainText('Artificial Intelligence');
    await expect(page.getByTestId('learn-missing').getByRole('link')).toHaveAttribute('href', '#/offline');
  }
  await context.setOffline(false);
});

// Algevia 4.0 Release AA (D-90): found by the review of all pages, kept by these tests

/** The signs of `text`, where it stands among other words, are drawn from left to right. */
async function drawnFromLeft(page: Page, text: string) {
  const edges = await page.locator('main').evaluate((main, text) => {
    const walk = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const i = n.textContent!.indexOf(text);
      if (i < 0 || !n.parentElement!.checkVisibility() || n.parentElement!.closest('.katex, code, pre')) continue;
      return [...text].map((_, k) => {
        const r = document.createRange();
        r.setStart(n, i + k);
        r.setEnd(n, i + k + 1);
        return r.getBoundingClientRect().left;
      });
    }
    return [];
  }, text);
  expect(edges.length, `${text} stands on the page`).toBe(text.length);
  expect(edges, text).toEqual([...edges].sort((a, b) => a - b));
}
test('sizes, dates and C# keep their order among Arabic words', async ({ page }) => {
  await open(page, 'learn?l=les-programming-fundamentals', { language: 'ar' });
  await page.getByTestId('lesson').waitFor();
  await drawnFromLeft(page, 'C#');
  await page.goto('./#/learn?l=les-cofactor-matrix');
  await expect(page.locator('[data-lesson=les-cofactor-matrix]')).toBeVisible();
  await drawnFromLeft(page, '3×3');
  await page.goto('./#/learn?l=les-subnetting');
  await expect(page.locator('[data-lesson=les-subnetting]')).toBeVisible();
  const day = /\d{4}-\d\d-\d\d/.exec((await page.locator('main').textContent())!)![0];
  await drawnFromLeft(page, day);
});

test('a drawing runs from the left in Arabic, too: a negative cost has its sign in front (D-90)', async ({ page }) => {
  await open(page, 'learn?l=les-graph-algorithms', { language: 'ar' });
  const label = page.getByTestId('diagram-label').filter({ hasText: '-4' });
  await expect(label).toHaveCount(1);
  const [sign, digit] = await label.evaluate((e: SVGTextElement) => [0, 1].map((i) => e.getExtentOfChar(i).x));
  expect(sign).toBeLessThan(digit); // before: "4-"
});

test('formulas are in the page as MathML for screen readers, without the source in LaTeX', async ({ page }) => {
  await open(page, 'learn?l=les-det-2x2');
  for (const hash of ['learn?l=les-det-2x2', 'formulas', 'tutor?k=equation']) {
    await page.goto(`./#/${hash}`);
    await expect(page.locator('main .katex').first()).toBeVisible();
    // added when the browser has nothing else to do, so that a page of formulas is not slower to draw
    await expect
      .poll(() =>
        page.evaluate(
          () => [...document.querySelectorAll('main .katex')].filter((k) => !k.querySelector('math')).length,
        ),
      )
      .toBe(0);
    await expect(page.locator('main .katex annotation')).toHaveCount(0);
    expect(await page.locator('main .katex-html:not([aria-hidden=true])').count()).toBe(0);
  }
});

test('A10: truth tables: a hint names the column, then its rule, then fills it; the worked table solves the rest', async ({
  page,
}) => {
  await open(page, 'tutor?k=table');
  const cells = page.getByTestId('tutor-table').locator('tbody button');
  const hint = page.getByTestId('tutor-hint');
  const said = page.getByTestId('tutor-hints').getByRole('paragraph');
  await expect(cells.first()).toHaveText('');
  await hint.click();
  await expect(said).toHaveCount(1);
  await hint.click();
  await expect(said).toHaveCount(2);
  expect((await cells.allTextContents()).join('')).toBe(''); // the first two stages give no value away
  await hint.click();
  const first = page.getByTestId('tutor-table').locator('[data-testid^=cell-0-]');
  for (const v of await first.allTextContents()) expect(v).toMatch(/^[01]$/);
  await page.getByTestId('tutor-solution').click();
  const worked = await page
    .getByTestId('tutor-worked-table')
    .locator('tbody tr')
    .evaluateAll((l) => l.map((r) => [...r.querySelectorAll('td')].map((d) => d.textContent!.trim())));
  const own = page.getByTestId('tutor-table').locator('tbody tr');
  for (const [k, row] of worked.entries()) {
    const buttons = own.nth(k).getByRole('button');
    const n = await buttons.count();
    for (let i = 0; i < n; i++)
      for (let tries = 0; tries < 2 && (await buttons.nth(i).textContent()) !== row[row.length - n + i]; tries++)
        await buttons.nth(i).click();
  }
  await page.getByTestId('tutor-check').click();
  await expect(page.getByTestId('tutor-done')).toBeVisible();
  await expect(hint).toBeDisabled();
});

test('a lesson: new steps are announced, programs name their language, a drawing returns to its start', async ({
  page,
}) => {
  await open(page, 'learn?l=les-sorting-searching');
  const example = page.getByTestId('example').first();
  const live = example.locator('[aria-live=polite]');
  await expect(live).toBeAttached(); // there before anything is in it: only then a change is read out
  await expect(live.getByRole('listitem')).toHaveCount(0);
  await example.getByTestId('example-next').click();
  await expect(live.getByRole('listitem')).toHaveCount(1);
  await expect(page.getByText('Pseudocode', { exact: true }).first()).toBeVisible();
  await page.goto('./#/learn?l=les-gradient-descent');
  const knob = page.getByTestId('lesson-tool').locator('input[type=range]').first();
  const start = await knob.inputValue();
  await knob.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(knob).not.toHaveValue(start);
  await page.getByTestId('plot-reset').first().click();
  await expect(knob).toHaveValue(start);
});

test('A07: on a phone the map shows the concept that was chosen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  for (const language of ['en', 'ar']) {
    await page.goto('./#/typography');
    await page.evaluate((s) => localStorage.setItem('algevia:v2:settings', JSON.stringify(s)), { language });
    for (const id of ['con-eigenvalue', 'con-det-2x2']) {
      await page.goto(`./?${language}${id}#/concepts?c=${id}`);
      const chosen = page.locator(`[data-concept=${id}]`);
      await expect(chosen).toHaveAttribute('aria-pressed', 'true');
      const [map, item] = [(await page.getByTestId('concept-map').boundingBox())!, (await chosen.boundingBox())!];
      expect(item.x, id).toBeGreaterThanOrEqual(map.x);
      expect(item.x + item.width, id).toBeLessThanOrEqual(map.x + map.width);
    }
  }
});

test.describe('while a lesson is still on its way', () => {
  test.use({ serviceWorkers: 'block' }); // so that the test decides when it arrives
  test('it has its name and place, "next" leads on, and it asks only for the references that it uses', async ({
    page,
  }) => {
    const asked = learnRequests(page);
    await open(page, 'learn?l=les-det-2x2');
    await expect(page.getByTestId('example')).toHaveCount(5);
    expect(asked.filter((f) => f.endsWith('reference.json'))).toEqual(['dom-math/reference.json']);
    let arrive = () => {};
    const gate = new Promise<void>((f) => (arrive = f));
    await page.route(/\/data\/learn\/dom-math\/les-/, async (r) => {
      await gate;
      await r.continue();
    });
    const order = index.domains
      .flatMap((d) => d.subjects)
      .find((s) => s.topics.some((q) => q.lessons.some((l) => l.id === 'les-det-2x2')))!
      .topics.flatMap((q) => q.lessons);
    const i = order.findIndex((l) => l.id === 'les-det-2x2');
    for (const d of [1, 2]) {
      await page.keyboard.press('n');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(order[i + d].title.en);
      await expect(page).toHaveTitle(`${order[i + d].title.en} · Algevia`);
      await expect(page.getByTestId('lesson')).toHaveCount(0);
    }
    await page.keyboard.press('p');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(order[i + 1].title.en);
    arrive();
    await expect(page.locator(`[data-lesson=${order[i + 1].id}]`)).toBeVisible();
  });
});

test('offline on a device that opened nothing before: every page of the Learning Center says what is missing', async ({
  page,
  context,
}) => {
  await open(page, 'dashboard');
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).active, null, { timeout: 30_000 });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  for (const [hash, name] of [
    ['learn', 'Learning Center'],
    ['learn?s=sub-linear-algebra', 'Linear algebra'],
    [
      'learn?l=les-det-2x2',
      index.domains[0].subjects.flatMap((s) => s.topics.flatMap((q) => q.lessons)).find((l) => l.id === 'les-det-2x2')!
        .title.en,
    ],
    ['paths', 'Learning paths'],
    ['concepts', 'Concept map'],
    ['glossary', 'Glossary'],
    ['formulas', 'Formula library'],
    ['cards', 'Flashcards'],
  ]) {
    await page.goto(`./#/${hash}`);
    await expect(page.getByRole('heading', { level: 1 }), hash).toHaveText(name);
    await expect(page.locator('main [aria-busy=true]'), hash).toHaveCount(0);
    if (!['learn', 'learn?s=sub-linear-algebra', 'paths'].includes(hash))
      await expect(page.locator('main').locator('a[href="#/offline"]').first(), hash).toBeVisible();
  }
  await context.setOffline(false);
});

test('drawings of lessons are laid out for a phone: no letter below 9.5 px, and a finger moves the page', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await open(page, 'learn', { language: 'ar' });
  for (const id of ['les-gradient-descent', 'les-det-2x2', 'les-graph-theory', 'les-finite-automata']) {
    await page.goto(`./#/learn?l=${id}`);
    await expect(page.locator(`[data-lesson=${id}]`)).toBeVisible();
    const all = page.getByTestId('example-all');
    while (await all.count()) await all.first().click(); // a button leaves when its example is open
    const seen = await page.locator('main').evaluate((main) =>
      [...main.querySelectorAll('svg')]
        .filter((s) => s.querySelector('text'))
        .map((s) => ({
          least: Math.min(
            ...[...s.querySelectorAll('text')].map(
              (t) => parseFloat(getComputedStyle(t).fontSize) * (s.getScreenCTM()?.a ?? 1),
            ),
          ),
          touch: getComputedStyle(s).touchAction,
        })),
    );
    expect(seen.length, id).toBeGreaterThan(0);
    for (const s of seen) {
      expect(s.least, id).toBeGreaterThan(9.5);
      expect(s.touch, id).not.toBe('none');
    }
  }
});

test('glossary: "See also" shows its term, also when the address names it already (D-90)', async ({ page }) => {
  await open(page, 'glossary?t=trm-matrix');
  const shown = page.locator('[data-term]');
  await expect(shown).toHaveCount(1);
  await page.getByTestId('term-search').fill('matrix');
  await expect.poll(() => shown.count()).toBeGreaterThan(3);
  await shown.locator('a[href="#/glossary?t=trm-matrix"]').first().click();
  await expect(shown).toHaveCount(1);
  await expect(shown).toHaveAttribute('data-term', 'trm-matrix');
  await expect(page.getByTestId('term-search')).toHaveValue('');
});

test('formula library: a link to a formula opens it, whatever was opened by hand before (D-90)', async ({ page }) => {
  await open(page, `formulas?f=${formulas[0].id}`);
  const toggle = page.getByTestId('formula-toggle');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.goto(`./#/formulas?f=${formulas[1].id}`);
  await expect(page.locator(`[data-formula="${formulas[1].id}"]`)).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
});

test('concept map: a concept of another domain brings its own subject (D-90)', async ({ page }) => {
  await open(page, 'concepts');
  const [domain, subject] = [page.getByTestId('concepts-domain'), page.getByTestId('concepts-subject')];
  await domain.selectOption('dom-math');
  await subject.selectOption({ index: 2 });
  const concept = references[index.domains.findIndex((d) => d.id === 'dom-cs')].concepts[0].id;
  await page.goto(`./#/concepts?c=${concept}`);
  await expect(domain).toHaveValue('dom-cs');
  await expect(subject).toHaveValue(/^sub-/);
  await expect(page.locator(`[data-concept="${concept}"]`)).toBeVisible();
});

test('a study guide holds every term and formula its lessons use, whatever domain they belong to (D-90)', async ({
  page,
}) => {
  type Uses = { definitions?: string[]; formulas?: string[] };
  const guides = index.domains.flatMap((d, i) =>
    d.subjects.map((s) => {
      const lessons = s.topics.flatMap((t) =>
        t.lessons.map(
          (l) =>
            JSON.parse(
              readFileSync(
                fileURLToPath(new URL(`../../public/data/learn/${d.id}/${l.id}.json`, import.meta.url)),
                'utf8',
              ),
            ) as Uses,
        ),
      );
      const used = [...new Set(lessons.flatMap((l) => l.definitions ?? []))];
      const other = used.filter((t) => !references[i].terms.some((q) => q.id === t));
      return { id: s.id, terms: used.length, other: other.length, formulas: lessons.flatMap((l) => l.formulas ?? []) };
    }),
  );
  const g = guides.sort((a, b) => b.other - a.other)[0];
  expect(g.other).toBeGreaterThan(1); // before, just these were missing without a word
  await open(page, `learn?s=${g.id}&g=1`);
  await expect(page.getByTestId('guide').locator('dt')).toHaveCount(g.terms);
  await expect(page.getByTestId('guide').locator('.katex-display')).toHaveCount(g.formulas.length);
});
