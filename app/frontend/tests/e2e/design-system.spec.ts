// Algevia 4.0 Release S (H01–H12): menu, drawer, search, dialogs, the arrangement of Home, page frame, chart tables — in a real
// browser, in both reading directions.
import { expect, test, type Page } from '@playwright/test';
import { labHref, LABS } from '../../src/labs/registry.ts';
import { ROUTES } from '../../src/ui/nav.ts';

async function open(page: Page, hash: string, settings: Record<string, unknown>) {
  await page.goto('./#/typography');
  await page.evaluate((s) => localStorage.setItem('algevia:v2:settings', JSON.stringify(s)), settings);
  await page.goto(`./?s=${hash.replace(/\W/g, '')}#/${hash}`);
  await page.locator('main h1').waitFor();
}
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('the desktop menu: groups close and stay closed, the current group never hides, icons only on request', async ({
  page,
}) => {
  await open(page, 'dashboard', { language: 'en' });
  const menu = page.getByRole('navigation', { name: 'Menu' });
  const puzzles = menu.getByRole('button', { name: 'Puzzles' });
  await expect(puzzles).toHaveAttribute('aria-expanded', 'true');
  await puzzles.click();
  await expect(menu.getByRole('link', { name: 'Sudoku' })).toHaveCount(0);
  await page.reload();
  await expect(puzzles).toHaveAttribute('aria-expanded', 'false');
  await page.goto('./#/sudoku');
  await expect(menu.getByRole('link', { name: 'Sudoku' })).toHaveAttribute('aria-current', 'page');
  const wide = (await menu.boundingBox())!.width;
  await page.getByTestId('nav-rail').click();
  expect((await menu.boundingBox())!.width).toBeLessThan(wide / 2);
  // the names stay for screen readers and as tooltips
  await expect(menu.getByRole('link', { name: 'Logic Puzzles' })).toHaveAttribute('title', 'Logic Puzzles');
  await page.reload();
  const rail = page.getByTestId('nav-rail');
  await expect(rail).toHaveAttribute('aria-pressed', 'true');
  // a page near the end of the list, opened by its address: its entry comes into view, and the button never leaves it (D-90)
  await page.setViewportSize({ width: 1280, height: 620 });
  for (const wideMenu of [false, true]) {
    if (wideMenu) await rail.click();
    for (const [hash, name] of [
      ['feedback', 'Feedback notebook'],
      ['dashboard', 'Home'],
      ['workspace', 'My Workspace'],
    ]) {
      await page.goto(`./#/${hash}`);
      const entry = menu.getByRole('link', { name, exact: true });
      await expect(entry).toHaveAttribute('aria-current', 'page');
      const [item, button] = [(await entry.boundingBox())!, (await rail.boundingBox())!];
      expect(item.y, name).toBeGreaterThanOrEqual(48);
      expect(item.y + item.height, name).toBeLessThanOrEqual(button.y);
      expect(button.y + button.height).toBeLessThanOrEqual(620);
      expect(await page.evaluate(() => scrollY)).toBe(0); // the page itself does not move
    }
  }
});

for (const language of ['en', 'ar'] as const)
  test(`${language}: the phone drawer keeps the focus, closes with Escape and gives the focus back`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await open(page, 'dashboard', { language });
    const button = page.locator('header button[aria-haspopup=dialog]').first();
    await button.focus();
    await page.keyboard.press('Enter');
    const drawer = page.getByTestId('drawer');
    await expect(drawer).toBeVisible();
    const box = (await drawer.boundingBox())!;
    expect(language === 'ar' ? 360 - (box.x + box.width) : box.x).toBeLessThanOrEqual(0.5); // at the reading start
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press('Tab');
      // the browser's own controls may take a turn (body); a control of the page behind never does
      expect(
        await page.evaluate(() => {
          const e = document.activeElement!;
          return e === document.body || !!e.closest('dialog');
        }),
      ).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(button).toBeFocused();
    await button.click();
    await drawer.locator('a[href="#/tests"]').click();
    await expect(drawer).toBeHidden();
    await expect(page).toHaveURL(/#\/tests$/);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

test('search: Ctrl+K, by name in either language or by identifier, opens a category, a laboratory and a puzzle', async ({
  page,
}) => {
  await open(page, 'dashboard', { language: 'en' });
  const find = async (q: string) => {
    await page.keyboard.press('Control+k');
    await expect(page.getByTestId('search-input')).toBeFocused();
    await page.getByTestId('search-input').fill(q);
  };
  await find('c07');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/math\?c=C07$/);
  await expect(page.locator('main select').first()).toHaveValue('C07');
  await find('CS02');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Computer Science' })).toBeVisible();
  await expect(page.locator('main select').first()).toHaveValue('CS02');
  await find('الجبر الخطي'); // also the name of a subject and its study guide (Release Z)
  await page.getByRole('option', { name: 'Laboratory' }).first().click();
  await expect(page).toHaveURL(/#\/labs\?l=linear-algebra/);
  await expect(page.getByRole('heading', { level: 1, name: 'Linear algebra' })).toBeVisible();
  await find('sum grid');
  await page.getByRole('option').first().click();
  await expect(page.getByTestId('logic-id')).toContainText('KAK');
  await find('zzqx');
  await expect(page.getByTestId('search')).toContainText('Nothing found.');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('search')).toHaveCount(0);
});

test('Home: hide and move parts by keyboard, kept after a reload, back to the default', async ({ page }) => {
  await open(page, 'dashboard', { language: 'en' });
  const order = () =>
    page.evaluate(() => [...document.querySelectorAll('main [data-widget]')].map((e) => e.getAttribute('data-widget')));
  const all = await order();
  expect(all).toHaveLength(12);
  await page.getByTestId('home-arrange').click();
  await page.getByTestId('widget-datasets').getByRole('checkbox').uncheck();
  const up = page.getByRole('button', { name: 'Move “Library” up' });
  for (let i = all.indexOf('library'); i > 0; i--) await up.press('Enter');
  await expect(up).toBeDisabled();
  await expect(page.getByTestId('home-preset-standard')).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('home-arrange')).toBeFocused();
  const mine = ['library', ...all.filter((w) => w !== 'library' && w !== 'datasets')];
  expect(await order()).toEqual(mine);
  await page.reload();
  await page.getByTestId('home-arrange').waitFor();
  expect(await order()).toEqual(mine);
  // a ready-made arrangement replaces the own one, which can be brought back until the dialog is closed
  await page.getByTestId('home-arrange').click();
  await page.getByTestId('home-preset-puzzles').click();
  expect((await order())[0]).toBe('puzzles');
  await page.getByTestId('home-mine').click();
  expect(await order()).toEqual(mine);
  await expect(page.getByTestId('home-mine')).toHaveCount(0);
  // also after the ready-made one was changed, and after another one
  await page.getByTestId('home-preset-puzzles').click();
  await page.getByTestId('widget-daily').getByRole('checkbox').uncheck();
  await expect(page.getByTestId('home-mine')).toBeVisible();
  await page.getByTestId('home-preset-short').click();
  await page.getByTestId('home-mine').click();
  expect(await order()).toEqual(mine);
  await page.getByTestId('home-preset-standard').click();
  await page.keyboard.press('Escape');
  expect(await order()).toEqual(all);
});

test('resetting the settings asks in a dialog; Escape means no; the result is a notice', async ({ page }) => {
  await open(page, 'settings', { language: 'en', theme: 'dark', density: 'expanded' });
  const reset = page.getByTestId('settings-reset');
  const theme = () => page.evaluate(() => JSON.parse(localStorage.getItem('algevia:v2:settings')!).density);
  await reset.click();
  await expect(page.getByTestId('confirm')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('confirm')).toBeHidden();
  await expect(reset).toBeFocused();
  expect(await theme()).toBe('expanded');
  await reset.click();
  await page.getByTestId('confirm-yes').click();
  await expect(page.getByTestId('toast')).toContainText('Settings reset');
  expect(await theme()).toBe('compact');
});

for (const [language, width] of [
  ['en', 320],
  ['en', 360],
  ['ar', 768],
  ['en', 1024],
  ['ar', 1920],
] as const)
  test(`every page has the shared frame, no sideways scroll and no field over another: ${language}, ${width} px`, async ({
    page,
  }) => {
    test.slow();
    await page.setViewportSize({ width, height: 900 });
    await open(page, 'dashboard', { language });
    for (const r of ROUTES) {
      await page.goto(`./#/${r}`);
      await expect(page.locator('main h1')).toHaveCount(1);
      if (r !== 'dashboard')
        await expect(page.getByTestId('crumbs').locator('[aria-current=page]').first()).toBeAttached();
      // a section of each kind: its quantity ran into the next field at 360 and at 1024 px
      if (r === 'workbook')
        for (const kind of ['crossword', 'wordsearch', 'logic']) await page.getByTestId(`wb-add-${kind}`).click();
      expect(await overflow(page), r).toBeLessThanOrEqual(0);
      expect(await page.evaluate(fieldsOverFields), r).toEqual([]);
    }
  });
/** Pairs of controls that cover each other. */
function fieldsOverFields(): string[] {
  const all = [
    ...document.querySelectorAll<HTMLElement>('main :is(input:not([type=hidden]), select, button, textarea)'),
  ]
    .filter((e) => e.checkVisibility() && !e.closest('[role=grid], .board, .sr-only'))
    .map((e) => ({ e, b: e.getBoundingClientRect() }))
    .filter(({ b }) => b.width > 2);
  const name = (e: HTMLElement) => e.ariaLabel || e.textContent!.slice(0, 30) || e.id || e.tagName;
  return all.flatMap(({ e, b }, i) =>
    all
      .slice(i + 1)
      .filter(({ b: c }) => Math.min(b.right, c.right) - Math.max(b.left, c.left) > 1.5)
      .filter(({ b: c }) => Math.min(b.bottom, c.bottom) - Math.max(b.top, c.top) > 1.5)
      .map((o) => `${name(e)} over ${name(o.e)}`),
  );
}

// Algevia 4.0 Release AA: found by a sweep of all pages, kept by this test
const EVERY: [string, string[]][] = [
  ['pages', [...ROUTES]],
  [
    'laboratories, tools and charts',
    [
      ...LABS.map((l) => labHref(l).slice(2)),
      'learn?d=dom-cs',
      'learn?s=sub-linear-algebra',
      'learn?l=les-det-2x2',
      'paths?p=pth-linear-algebra-start',
    ],
  ],
];
test.describe('on a touch screen', () => {
  test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });
  for (const [what, addresses] of EVERY)
    test(`every control has a name and room for a finger, headings follow one another: ${what}`, async ({ page }) => {
      test.slow();
      await open(page, 'typography', { language: 'ar', theme: 'light' });
      const faults: string[] = [];
      for (const a of addresses) {
        await page.goto(`./?p=${a.replace(/\W/g, '')}#/${a}`);
        await page.locator('main h1').waitFor();
        await page.waitForLoadState('networkidle');
        for (const f of await page.evaluate(controlFaults)) faults.push(`${a}: ${f}`);
      }
      expect(faults).toEqual([]);
    });
  for (const language of ['ar', 'en'])
    test(`the bar at the top has room for all its buttons from 320 px on: ${language}`, async ({ page }) => {
      await open(page, 'dashboard', { language });
      for (const width of [320, 360, 390, 430]) {
        await page.setViewportSize({ width, height: 700 });
        const bar = page.locator('header').first();
        await expect(bar.getByRole('link', { name: language === 'ar' ? 'ألجيفيا' : 'Algevia' })).toBeVisible();
        const faults = await bar.evaluate((h) => {
          const shown = [...h.querySelectorAll('a,button')].filter((e) => e.checkVisibility());
          const box = shown.map((e) => e.getBoundingClientRect());
          return box.flatMap((a, i) => [
            ...(a.left < 0 || a.right > innerWidth ? [`outside: ${shown[i].getAttribute('aria-label')}`] : []),
            ...box
              .slice(i + 1)
              .filter((b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1)
              .map(() => `overlap after ${shown[i].getAttribute('aria-label') ?? 'home'}`),
          ]);
        });
        expect(faults, `${width} px`).toEqual([]);
        expect(await overflow(page), `${width} px`).toBeLessThanOrEqual(0);
      }
    });
});
/** Controls without a name or smaller than the design system promises (docs/DESIGN_SYSTEM.md), levels left out, ids used twice. */
function controlFaults(): string[] {
  const out: string[] = [];
  const seen = (e: Element) => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 0;
  const text = (e: Element | null | undefined) => (e?.textContent ?? '').trim();
  const say = (e: Element) =>
    `${e.tagName.toLowerCase()} ${e.id || (e as HTMLElement).dataset.testid || text(e).slice(0, 40)}`;
  const name = (e: Element) =>
    e.getAttribute('aria-label') ||
    (e.getAttribute('aria-labelledby') ?? '')
      .split(/\s+/)
      .map((i) => text(document.getElementById(i)))
      .join('') ||
    [...((e as HTMLInputElement).labels ?? [])].map(text).join('') ||
    (e.matches('input,select,textarea') ? '' : text(e)) ||
    e.getAttribute('title');
  const height = (e: Element) => e.getBoundingClientRect().height + 0.5;
  for (const e of document.querySelectorAll('a[href],button,select,textarea,summary,input:not([type=hidden])')) {
    if (!seen(e) || e.closest('.sr-only, [role=grid], .board')) continue;
    if (!name(e)) out.push(`no name: ${say(e)}`);
    const box = e.matches('[type=checkbox],[type=radio]') ? e.closest('label') : null;
    if ((box || e.matches('button,select,input,summary,.link-btn')) && height(box ?? e) < 44)
      out.push(`${Math.round(height(box ?? e))} px: ${say(e)}`);
  }
  let last = 0;
  for (const h of document.querySelectorAll('main :is(h1,h2,h3,h4)')) {
    if (!seen(h)) continue;
    const level = Number(h.tagName[1]);
    if (level > last + 1) out.push(`h${last} is followed by ${say(h)}`);
    last = level;
  }
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
  for (const id of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) out.push(`id twice: ${id}`);
  return out;
}

test('breadcrumbs: the group lists its pages; Escape closes the list and keeps the place', async ({ page }) => {
  await open(page, 'review', { language: 'ar' });
  const group = page.getByTestId('crumbs').getByRole('button', { name: 'التقييم' });
  await group.click();
  await expect(page.getByTestId('crumbs').getByRole('link', { name: 'الاختبارات' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(group).toBeFocused();
  await expect(group).toHaveAttribute('aria-expanded', 'false');
  await group.click();
  await page.getByTestId('crumbs').getByRole('link', { name: 'الاختبارات' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'الاختبارات' })).toBeVisible();
});

test('the academies of the menu open their part of the Learning Center and stay marked in its lessons', async ({
  page,
}) => {
  await open(page, 'dashboard', { language: 'en' });
  const menu = page.getByRole('navigation', { name: 'Menu' });
  const marked = menu.locator('[aria-current=page]');
  const crumbs = page.getByTestId('crumbs');
  await menu.getByRole('link', { name: 'Artificial Intelligence' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Artificial Intelligence' })).toBeVisible();
  await expect(marked).toHaveText('Artificial Intelligence');
  await expect(crumbs).toHaveText(/^Home\s*Data & AI Academy\s*Artificial Intelligence$/);
  // a lesson opened by its own address: only the page knows the domain
  await page.goto('./?fresh#/learn?l=les-clustering');
  await expect(page.getByTestId('lesson')).toBeVisible();
  await expect(marked).toHaveText('Artificial Intelligence');
  await expect(crumbs.getByRole('link', { name: 'Artificial Intelligence' })).toHaveAttribute(
    'href',
    '#/learn?d=dom-ai',
  );
  await crumbs.getByRole('button', { name: 'Data & AI Academy' }).click();
  await crumbs.getByRole('link', { name: 'Data', exact: true }).click();
  await expect(marked).toHaveText('Data');
  // a domain without an entry of its own belongs to the Learning Center
  await page.goto('./#/learn?d=dom-math');
  await expect(marked).toHaveText('Learning Center');
  await expect(crumbs).toHaveText(/^Home\s*Learn\s*Learning Center\s*Mathematics$/);
  await page.goto('./#/math');
  await expect(marked).toHaveText('Mathematics');
});

test('tabs have one tab stop and follow the reading direction; charts show their values as a table', async ({
  page,
}) => {
  await open(page, 'labs?l=probability', { language: 'ar' });
  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  await expect(tab('النرد والنقود')).toHaveAttribute('aria-selected', 'true');
  await tab('النرد والنقود').focus();
  await page.keyboard.press('ArrowLeft'); // leftwards is onwards in Arabic
  await expect(tab('التوزيعات')).toBeFocused();
  await expect(tab('التوزيعات')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('histogram')).toBeVisible();
  expect(await page.getByTestId('lab-tabs').locator('[tabindex="0"]').count()).toBe(1);
  const table = page.getByTestId('chart-table').first();
  await table.locator('summary').click();
  const cells = table.locator('tbody tr td:nth-child(2)');
  await expect(cells.first()).toBeVisible(); // the rows are drawn after the click, not with it
  const observed = await cells.allTextContents();
  const trials = Number(await page.getByTestId('prob-trials').inputValue());
  expect(observed.map(Number).reduce((a, b) => a + b, 0)).toBe(trials); // the table holds every trial
});

test('fields, choices and buttons in one line have one height, whatever the Arabic font (D-90)', async ({ page }) => {
  for (const family of ['noto-sans-arabic', 'aref-ruqaa', 'baloo-bhaijaan-2']) {
    const arabic = { family, size: 16, weight: 400, lineHeight: 1.7 };
    await open(page, 'history', { language: 'ar', arabic });
    await expect(page.getByRole('combobox').first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const high = await page
      .locator('main select, main input[type=text], main button:has-text("CSV")')
      .evaluateAll((els) => els.map((e) => (e as HTMLElement).offsetHeight));
    expect(high.length, family).toBeGreaterThan(8);
    expect([...new Set(high)], family).toEqual([34]);
  }
});

test('motion stops when the system asks for less of it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'dashboard', { language: 'en' });
  expect(
    await page.evaluate(() =>
      Math.max(
        ...getComputedStyle(document.querySelector('main button')!).transitionDuration.split(',').map(parseFloat),
      ),
    ),
  ).toBe(0);
});

// Algevia 4.0 Release AA (D-90): how a page opens. Before, the next page began where the one before had been left.
test.describe('how a page opens', () => {
  const at = (page: Page) => page.evaluate(() => Math.round(scrollY));
  const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });

  test('a link opens the page at its top, names the tab and puts the focus on the heading; Back returns to the place', async ({
    page,
  }) => {
    await open(page, 'glossary', { language: 'en' });
    const menu = page.getByRole('navigation', { name: 'Menu' });
    // the first page: the keyboard begins at the top, with the way past the menu
    await expect(page).toHaveTitle('Glossary · Algevia');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
    const places: number[] = [];
    const down = async (y: number) => {
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThan(y + 1000);
      await page.mouse.move(900, 500);
      await page.mouse.wheel(0, y);
      await expect.poll(() => at(page)).toBeGreaterThan(y - 50);
      places.push(await at(page));
    };
    await down(2400);
    await menu.getByRole('link', { name: 'Formula library' }).click();
    await expect(page).toHaveTitle('Formula library · Algevia');
    await expect(heading(page, 'Formula library')).toBeFocused();
    expect(await at(page)).toBe(0);
    await down(1500);
    // the page is known already, and still it begins at its top
    await menu.getByRole('link', { name: 'Glossary' }).click();
    await expect(heading(page, 'Glossary')).toBeFocused();
    expect(await at(page)).toBe(0);
    // Back and Forward: where the reader was, although the lists are drawn a moment after the page
    await page.goBack();
    await expect(heading(page, 'Formula library')).toBeVisible();
    await expect.poll(() => at(page)).toBe(places[1]);
    await page.goBack();
    await expect(heading(page, 'Glossary')).toBeVisible();
    await expect.poll(() => at(page)).toBe(places[0]);
    await expect(page).toHaveTitle('Glossary · Algevia');
    await page.goForward();
    await expect(heading(page, 'Formula library')).toBeVisible();
    await expect.poll(() => at(page)).toBe(places[1]);
  });

  test('a choice on a page moves nothing; a part that asks for the focus keeps it', async ({ page }) => {
    await open(page, 'labs?l=linear-algebra', { language: 'en' });
    await page.setViewportSize({ width: 1366, height: 400 });
    await page.mouse.move(900, 300);
    await page.mouse.wheel(0, 60);
    await expect.poll(() => at(page)).toBe(60);
    const tab = page.getByTestId('lab-tabs').getByRole('tab').nth(1);
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    expect(await at(page)).toBe(60);
    await expect(tab).toBeFocused();
    // an own note, opened from the search: the note is what the reader looked for, not the name of the page
    await page.goto('./#/workspace');
    await page.getByTestId('ws-new-note').click();
    await page.getByTestId('note-body').fill('Rows before columns');
    await page.getByTestId('note-save-ws').click();
    await expect(page.getByTestId('note')).toHaveCount(1);
    await page.goto('./#/glossary');
    await expect(heading(page, 'Glossary')).toBeFocused();
    await page.keyboard.press('Control+k');
    await page.getByTestId('search-input').fill('rows before');
    await page.getByRole('option', { name: /Rows before columns/ }).click();
    await expect(page).toHaveURL(/#\/workspace\?n=/);
    await expect(page.getByTestId('note').first()).toContainText('Rows before columns');
    await expect(heading(page, 'My Workspace')).not.toBeFocused();
    expect(await page.evaluate(() => document.activeElement?.closest('main')?.id)).toBe('main-content');
  });

  test('"Back" twice in a moment: the second page is not moved to the place of the first', async ({ page }) => {
    await open(page, 'typography', { language: 'en' });
    await page.goto('./#/dashboard'); // never moved: it has no place of its own
    await expect(heading(page, 'Home')).toBeVisible();
    await page.goto('./#/glossary');
    await expect(page.locator('[data-term]').first()).toBeVisible();
    await page.mouse.move(900, 500);
    await page.mouse.wheel(0, 2400);
    await expect.poll(() => at(page)).toBeGreaterThan(2300);
    await page.goto('./#/plan');
    await expect(heading(page, 'Study plan')).toBeVisible();
    const seen = await page.evaluate(async () => {
      const back = (ms: number) =>
        new Promise<number>((ok) => {
          addEventListener('hashchange', () => setTimeout(() => ok(Math.round(scrollY)), ms), { once: true });
          history.back();
        });
      const glossary = await back(100);
      const home = await back(1500);
      return { glossary, home, room: document.documentElement.scrollHeight - innerHeight };
    });
    await expect(heading(page, 'Home')).toBeVisible();
    expect(seen.glossary).toBeGreaterThan(2300);
    expect(seen.room).toBeGreaterThan(200);
    expect(seen.home).toBe(0);
  });

  test.describe('while something is still on its way', () => {
    test.use({ serviceWorkers: 'block' });
    test('who goes to another page while a test is prepared stays there', async ({ page }) => {
      await open(page, 'tests', { language: 'en' });
      let go = () => {};
      const wait = new Promise<void>((ok) => (go = ok));
      let asked = 0;
      await page.route(/\/data\/mathematics\/.*part-/, async (r) => {
        asked++;
        await wait;
        await r.continue();
      });
      await page.getByTestId('tests-start').click();
      await expect.poll(() => asked).toBeGreaterThan(0);
      await page.goto('./#/glossary');
      await expect(heading(page, 'Glossary')).toBeVisible();
      go();
      await page.waitForTimeout(1200);
      await expect(page).toHaveURL(/#\/glossary$/);
      await expect(heading(page, 'Glossary')).toBeVisible();
    });
  });

  test.describe('before the application itself has arrived', () => {
    test.use({ serviceWorkers: 'block' });
    test('the page has the chosen language, direction and theme already', async ({ page }) => {
      await open(page, 'dashboard', { language: 'en', theme: 'dark' });
      await page.route(/\/assets\/index-[^/]+\.js/, () => undefined); // never answered
      const ground = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      const dark = await ground();
      const root = page.locator('html');
      for (const [settings, lang, dir, isDark] of [
        [{ language: 'en', theme: 'dark' }, 'en', 'ltr', true],
        [{ language: 'ar', theme: 'light' }, 'ar', 'rtl', false],
      ] as const) {
        await page.evaluate((s) => localStorage.setItem('algevia:v2:settings', JSON.stringify(s)), settings);
        await page.goto(`./?first=${lang}#/dashboard`, { waitUntil: 'commit' });
        await page.locator('#root').waitFor({ state: 'attached' });
        await expect(root).toHaveAttribute('lang', lang);
        await expect(root).toHaveAttribute('dir', dir);
        expect(await root.evaluate((e) => e.classList.contains('dark'))).toBe(isDark);
        await expect.poll(ground).toMatch(isDark ? new RegExp(dark.replace(/[()]/g, '\\$&')) : /^(?!.*undefined).+/);
        if (!isDark) expect(await ground()).not.toBe(dark);
      }
      // it belongs to what is kept for working offline
      const kept = await (await page.request.get('./precache-manifest.json')).text();
      expect(kept).toContain('first.js');
    });
  });
});

test('a table or program that goes on sideways shows it at its edge, on the colour of its own ground (D-90)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  for (const theme of ['light', 'dark']) {
    await open(page, 'learn?l=les-sql-advanced', { language: 'en', theme });
    await page.getByTestId('lesson').waitFor();
    const seen = await page.evaluate(() => {
      const plain = (c: string) => c.replace(/\s+/g, '').replace('rgba', 'rgb').replace(/,1\)$/, ')');
      const ground = (e: Element): string => {
        const c = getComputedStyle(e).backgroundColor;
        return /,\s*0\)$/.test(c) ? ground(e.parentElement!) : plain(c);
      };
      return [...document.querySelectorAll('main .x-scroll')].map((e) => {
        const image = getComputedStyle(e).backgroundImage;
        return { tag: e.tagName, ground: ground(e), cover: plain(/rgba?\([^)]*\)/.exec(image)?.[0] ?? '') };
      });
    });
    expect(new Set(seen.map((x) => x.tag))).toEqual(new Set(['PRE', 'DIV']));
    for (const x of seen) expect(x.cover, `${theme} ${x.tag}`).toBe(x.ground);
  }
});
