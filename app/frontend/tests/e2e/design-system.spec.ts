// Algevia 4.0 Release S (H01–H12): menu, drawer, search, dialogs, the arrangement of Home, page frame, chart tables — in a real
// browser, in both reading directions.
import { expect, test, type Page } from '@playwright/test';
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
  await expect(page.getByTestId('nav-rail')).toHaveAttribute('aria-pressed', 'true');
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
  await page.getByRole('option', { name: 'Graphing' }).first().click();
  await expect(page.getByRole('tab', { name: 'Linear algebra' })).toHaveAttribute('aria-selected', 'true');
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
  ['en', 360],
  ['ar', 768],
  ['ar', 1920],
] as const)
  test(`every page has the shared frame and no sideways scroll: ${language}, ${width} px`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height: 900 });
    await open(page, 'dashboard', { language });
    for (const r of ROUTES) {
      await page.goto(`./#/${r}`);
      await expect(page.locator('main h1')).toHaveCount(1);
      if (r !== 'dashboard')
        await expect(page.getByTestId('crumbs').locator('[aria-current=page]').first()).toBeAttached();
      expect(await overflow(page), r).toBeLessThanOrEqual(0);
    }
  });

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

test('tabs have one tab stop and follow the reading direction; charts show their values as a table', async ({
  page,
}) => {
  await open(page, 'viz?t=probability', { language: 'ar' });
  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  await expect(tab('الاحتمالات')).toHaveAttribute('aria-selected', 'true');
  await tab('الاحتمالات').focus();
  await page.keyboard.press('ArrowLeft'); // leftwards is onwards in Arabic
  await expect(tab('الرياضيات المتقطعة')).toBeFocused();
  await expect(tab('الرياضيات المتقطعة')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('histogram')).toBeVisible();
  expect(await page.getByTestId('viz-tabs').locator('[tabindex="0"]').count()).toBe(1);
  const table = page.getByTestId('chart-table').first();
  await table.locator('summary').click();
  const cells = table.locator('tbody tr td:nth-child(2)');
  await expect(cells.first()).toBeVisible(); // the rows are drawn after the click, not with it
  const observed = await cells.allTextContents();
  const trials = Number(await page.getByTestId('prob-trials').inputValue());
  expect(observed.map(Number).reduce((a, b) => a + b, 0)).toBe(trials); // the table holds every trial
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
