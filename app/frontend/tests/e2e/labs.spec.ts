// Algevia 4.0 Release W (D-86): the laboratories (B01–B15) and tools (E01–E12) in the browser. Every entry is opened in
// both languages, on a phone and on a wide screen, with every view and every example. What an entry calculates is tested
// in tests/unit/labs*.test.ts.
import { expect, test, type Page } from '@playwright/test';
import { STRINGS } from '../../src/i18n/strings.ts';
import { labHref, LABS } from '../../src/labs/registry.ts';

async function open(page: Page, hash: string, settings: Record<string, unknown> = { language: 'en' }) {
  await page.addInitScript((s) => {
    if (sessionStorage.getItem('seeded')) return;
    localStorage.setItem('algevia:v2:settings', JSON.stringify(s));
    sessionStorage.setItem('seeded', '1');
  }, settings);
  await page.goto(`./${hash.startsWith('#') ? hash : `#/${hash}`}`);
}
/** Errors of the page, and requests that would leave it. */
function watch(page: Page) {
  const bad: string[] = [];
  page.on('pageerror', (e) => bad.push(`error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && bad.push(`console: ${m.text()}`));
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (/^https?:|^wss?:/.test(u.protocol) && u.hostname !== '127.0.0.1') bad.push(`request: ${r.url()}`);
  });
  return bad;
}
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** The view without the application's own English sentences that say "undefined"; "f(1) = undefined" is one of them. */
const SENTENCES = Object.values(STRINGS.en).filter((s) => /\S undefined|undefined \S/.test(s));
const leaks = (text: string) =>
  SENTENCES.reduce((rest, s) => rest.replaceAll(s, ''), text.replace(/f\(\S{1,12}\) = undefined/g, '')).match(
    /\bundefined\b|\[object|labs\.\w+\./g,
  );
for (const lang of ['en', 'ar'] as const)
  for (const x of LABS)
    test(`${x.req} ${x.id} (${lang}): every view and example works, fits and says how exact it is`, async ({
      page,
    }) => {
      const bad = watch(page);
      const phone = lang === 'ar';
      await page.setViewportSize(phone ? { width: 360, height: 800 } : { width: 1280, height: 900 });
      await open(page, labHref(x), { language: lang, theme: phone ? 'dark' : 'light' });
      await expect(page.getByRole('heading', { level: 1, name: x.title[lang], exact: true })).toBeVisible();
      const view = page.getByTestId('lab-view');
      await expect(view).toBeVisible();
      const tabs = page.getByTestId('lab-tabs').getByRole('tab');
      for (let i = 0; i < Math.max(1, await tabs.count()); i++) {
        if (await tabs.count()) {
          await tabs.nth(i).click();
          await expect(tabs.nth(i)).toHaveAttribute('aria-selected', 'true'); // the view changes together with the tab
        }
        await expect(page.getByTestId('lab-exact')).toContainText(/\S{3}/);
        const presets = page.locator('[data-testid^=preset-]');
        for (let k = 0; k < Math.max(1, await presets.count()); k++) {
          if (await presets.count()) {
            await presets.nth(k).click();
            await expect(presets.nth(k)).toHaveAttribute('aria-pressed', 'true');
          }
          await expect(view).toContainText(/\S/);
          const at = `view ${i + 1}, example ${k + 1}`;
          expect(leaks(await view.innerText()), at).toBeNull();
          expect(await view.locator('.katex-error').count(), at).toBe(0);
          expect(await sideways(page), at).toBeLessThanOrEqual(0);
        }
        await page.getByTestId('lab-reset').click();
        await expect(view).toContainText(/\S/);
      }
      await expect(page.getByTestId('lab-links').getByRole('link').first()).toBeVisible();
      expect(bad).toEqual([]);
    });

test('the menu, the lists, the search, a lesson and a category lead to a laboratory', async ({ page }) => {
  await open(page, 'dashboard');
  const menu = page.getByRole('navigation', { name: 'Menu' }).first();
  await menu.getByRole('link', { name: 'Interactive labs' }).click();
  await expect(page.locator('main [data-lab]')).toHaveCount(LABS.filter((x) => x.kind === 'lab').length);
  await menu.getByRole('link', { name: 'Tools', exact: true }).click();
  await expect(page.locator('main [data-lab]')).toHaveCount(LABS.filter((x) => x.kind === 'tool').length);
  await page.getByRole('button', { name: 'Search' }).click();
  await page.getByTestId('search-input').fill('subnet calc');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Subnet calculator' })).toBeVisible();
  await page.goto('./#/learn?l=les-gaussian-elimination');
  await page.getByTestId('lesson-practice').getByRole('link', { name: 'Laboratory: Linear algebra' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Linear algebra' })).toBeVisible();
  await page.goto('./#/cs?c=CS13');
  await page.getByTestId('lab-link').getByRole('link', { name: 'Operating systems' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Operating systems' })).toBeVisible();
  await page.goto('./#/labs?l=no-such');
  await expect(page.getByText('This laboratory does not exist.')).toBeVisible();
});

test('B01: steps by keyboard, an example, an invalid entry and Reset; the address keeps the view', async ({ page }) => {
  await open(page, 'labs?l=linear-algebra');
  const steps = page.getByTestId('steps');
  await expect(steps).toHaveAttribute('data-step', '0');
  await page.getByTestId('step-slider').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(steps).toHaveAttribute('data-step', '2');
  await expect(page.getByTestId('step-label')).toHaveText('Step 3 of 10');
  await page.getByTestId('step-last').press('Enter');
  await expect(page.getByTestId('step-next')).toBeDisabled();
  await page.getByRole('button', { name: 'No solution' }).click();
  await expect(page.getByTestId('system-solution')).toContainText('None: row 3');
  await page.getByTestId('[A|b]-2-3').fill('9');
  await expect(page.getByTestId('system-solution')).toContainText('Infinitely many');
  await page.getByTestId('[A|b]-2-3').fill('9/0');
  await expect(page.getByTestId('fix-input')).toBeVisible();
  await expect(page.getByTestId('system-solution')).toHaveCount(0);
  await page.getByTestId('lab-reset').click();
  await expect(page.getByTestId('system-solution')).toContainText('None: row 3');
  await page.getByRole('tab', { name: 'Determinant' }).click();
  await expect(page).toHaveURL(/p=determinant$/);
  await page.reload();
  await expect(page.getByTestId('det-result')).toBeVisible();
});

test('B08: the sandbox answers and explains a query, and refuses everything that is not one read-only query', async ({
  page,
}) => {
  const bad = watch(page);
  await open(page, 'labs?l=sql');
  const sql = page.getByTestId('lab-sql');
  await sql.fill('SELECT 6 * 7 AS answer');
  await page.getByTestId('lab-sql-run').click();
  await expect(page.getByTestId('lab-sql-result')).toContainText('42');
  await page.getByTestId('lab-sql-explain').click();
  await expect(page.getByTestId('lab-sql-plan')).toContainText('SCAN');
  for (const x of [
    'DROP TABLE member',
    'SELECT 1; SELECT 2',
    "/* -- */ ATTACH (/*…*/ SELECT ':memory:') AS y",
    'EXPLAIN SELECT 1',
    "ATTACH DATABASE 'x' AS y",
    'PRAGMA table_list',
    "SELECT load_extension('x')",
  ])
    for (const button of ['lab-sql-run', 'lab-sql-explain']) {
      await sql.fill(x);
      await page.getByTestId(button).click();
      await expect(page.getByTestId('lab-sql-error'), `${x} (${button})`).toBeVisible();
      await sql.fill('SELECT 1 AS one');
      await page.getByTestId('lab-sql-run').click();
      await expect(page.getByTestId('lab-sql-result')).toContainText('one');
    }
  expect(bad).toEqual([]);
});

test('B09, B13, B15: a map by keyboard, a machine without decision, a pattern that is slow elsewhere', async ({
  page,
}) => {
  await open(page, 'labs?l=digital-logic&p=karnaugh');
  await page.getByTestId('map-from').fill('A');
  await page.getByTestId('map-fill').click();
  await expect(page.getByTestId('map-groups').getByRole('row')).toHaveCount(2);
  await page.getByTestId('cell-0').focus();
  await page.keyboard.press('1');
  await expect(page.getByTestId('map-groups').getByRole('row')).toHaveCount(3);
  await page.goto('./#/labs?l=automata&p=turing');
  await page.getByRole('button', { name: 'Never halts' }).click();
  await expect(page.getByTestId('tm-verdict')).toContainText('not a rejection');
  await page.goto('./#/labs?l=regular-expressions&p=match');
  await page.getByTestId('regex').fill('(a*)*b');
  await page.getByTestId('regex-words').fill(`${'a'.repeat(40)}\naab`);
  await expect(page.getByTestId('regex-table')).toContainText('no');
  await expect(page.getByTestId('regex-table')).toContainText('yes');
});

test('E01, E02, E05, E09, E10: a value in, the known result out; a hostile formula stays harmless', async ({
  page,
}) => {
  const bad = watch(page);
  await open(page, 'tools?l=scientific-calculator');
  await page.getByTestId('calc').fill('1/3 + 1/6');
  await expect(page.getByTestId('calc-exact')).toContainText('2');
  await expect(page.getByTestId('calc-decimal')).toContainText('0.5');
  await page.goto('./#/tools?l=subnet-calculator');
  await page.getByTestId('ip4').fill('192.0.2.77');
  await page.getByTestId('ip4-prefix').fill('27');
  await expect(page.getByTestId('ip4-network')).toContainText('192.0.2.64/27');
  await expect(page.getByTestId('ip4-facts')).toContainText('192.0.2.94');
  await page.goto('./#/tools?l=text-encoding&p=base64');
  await page.getByTestId('b64-text').fill('foobar');
  await expect(page.getByTestId('b64-out')).toContainText('Zm9vYmFy');
  await page.goto('./#/tools?l=latex-editor');
  await page.getByTestId('tex').fill('\\href{javascript:alert(1)}{x} \\includegraphics{https://example.com/a.png}');
  await expect(page.getByTestId('tex-problem')).toBeVisible();
  expect(await page.getByTestId('lab-view').locator('a, img, script, iframe').count()).toBe(0);
  expect(bad).toEqual([]);
});
