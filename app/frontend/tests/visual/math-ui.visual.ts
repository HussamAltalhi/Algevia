// Evidence tool for AUD-005 (math typography) and AUD-006 (batch layout): screenshots + metrics.json.
// Run the same spec before and after a change and compare reports/visual/<label>/metrics.json.
// Without VISUAL_OUT the results go to reports/local/latest/visual/ (git-ignored, AUD-018); tracked visual evidence is
// always a named folder, chosen on purpose with VISUAL_OUT.
import { test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { outputDir, shown } from '../../scripts/evidence.ts';
import {
  inkOutside,
  injectFixture,
  measureFormulas,
  platformFontsIn,
  registryFonts,
  summarize,
} from '../helpers/mathprobe.ts';

const OUT = process.env.VISUAL_OUT ? process.env.VISUAL_OUT.replace(/\/?$/, '/') : outputDir('visual', false);
mkdirSync(OUT, { recursive: true });
// The label is a relative path: metrics.json may be committed as evidence, and absolute paths name this machine.
const metrics: Record<string, unknown> = {
  label: process.env.VISUAL_OUT ? OUT : `${shown(OUT)}/`,
  date: new Date().toISOString(),
};
const save = () => writeFileSync(OUT + 'metrics.json', JSON.stringify(metrics, null, 1));

const WIDTHS = [360, 390, 768, 1024, 1280, 1440, 1920];
const CASES = [
  { cat: 'C07', level: '5', name: 'gauss-jordan-L5' }, // 4×4 augmented matrices, fractions in steps
  { cat: 'C02', level: '3', name: 'cramer-L3' }, // 3×3 determinants, \neq in steps
  { cat: 'C13', level: '5', name: 'matrix-eq-L5' }, // fractional inverses
];

async function settings(page: Page, s: Record<string, unknown>) {
  await page.goto('./#/dashboard');
  await page.evaluate((v) => localStorage.setItem('algevia:v2:settings', JSON.stringify(v)), s);
  await page.reload(); // settings are read at start-up
  await page.locator('main').waitFor();
}

async function batch(page: Page, cat: string, level: string, quantity = '10', expand = 2) {
  // a fresh page: the practice page keeps its batch, mode and filters when the user comes back (AUD-013), so a mode
  // chosen in the previous round would still be selected
  await page.goto('./#/math');
  await page.reload();
  await page.locator('select').first().selectOption(cat);
  await page.locator('select').nth(1).selectOption(level);
  await page.locator('select').nth(2).selectOption(quantity);
  await page.locator('input.code').first().fill('visual-evidence');
  await page.getByRole('button', { name: /New batch|دفعة جديدة/ }).click();
  await page.locator('[data-testid=exercise]').first().waitFor();
  await page.getByRole('button', { name: /Show all answers|إظهار كل الإجابات/ }).click();
  for (let i = 0; i < expand; i++)
    await page.locator('[data-testid=exercise]').nth(i).locator('button[aria-expanded]').first().click();
  await page.evaluate(() => document.fonts.ready);
}

const consoleErrors: string[] = [];
test.beforeEach(({ page }) => {
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', (e) => consoleErrors.push(String(e).slice(0, 200)));
});
test.afterAll(() => {
  metrics.consoleErrors = consoleErrors;
  save();
});

async function shotRows(page: Page, file: string, rows = 2) {
  await page.addStyleTag({ content: 'header{position:static!important}' });
  const box = await page.evaluate((n) => {
    const els = [...document.querySelectorAll('[data-testid=exercise]')].slice(0, n);
    const a = els[0].getBoundingClientRect();
    const b = els[els.length - 1].getBoundingClientRect();
    const t = (document.querySelector('[role=table]') ?? els[0]).getBoundingClientRect();
    return {
      x: Math.max(0, t.left),
      y: a.top + window.scrollY,
      width: Math.min(t.width, window.innerWidth),
      height: b.bottom - a.top,
    };
  }, rows);
  await page.screenshot({ path: OUT + file, clip: { ...box, height: Math.min(box.height, 2400) }, fullPage: true });
}

test('AUD-006 layout matrix: widths × languages × wide categories', async ({ page }) => {
  const res: Record<string, unknown> = {};
  for (const lang of ['ar', 'en']) {
    await settings(page, { language: lang, theme: 'light', density: 'comfortable' });
    for (const c of CASES)
      for (const w of WIDTHS) {
        await page.setViewportSize({ width: w, height: 900 });
        await batch(page, c.cat, c.level);
        const { boxes, pageOverflow } = await measureFormulas(page);
        res[`${lang}/${c.name}/${w}`] = { pageOverflow, ...summarize(boxes) };
        if (c.cat === 'C07' || w === 1024 || w === 390) await shotRows(page, `layout-${lang}-${c.name}-${w}.png`);
      }
  }
  metrics.layout = res;
  save();
});

test('AUD-006 visible ink cut off by the formula box (pixel comparison, 1440 px)', async ({ page }) => {
  const res: Record<string, unknown> = {};
  await page.setViewportSize({ width: 1440, height: 900 });
  await settings(page, { language: 'en', theme: 'light' });
  for (const c of CASES) {
    await batch(page, c.cat, c.level, '10', 2);
    await page
      .locator('[data-testid=exercise]')
      .nth(0)
      .evaluate((el) => el.setAttribute('data-probe-row', ''));
    await page
      .locator('[data-testid=exercise]')
      .nth(1)
      .evaluate((el) => el.setAttribute('data-probe-row', ''));
    res[c.name] = await inkOutside(page, '[data-probe-row] .math');
  }
  await page.goto('./#/math');
  await injectFixture(page);
  res.fixture = await inkOutside(page, '#math-fixture .math');
  metrics.inkCut = res;
  save();
});

test('AUD-006 single-exercise view and detailed-solutions mode', async ({ page }) => {
  const res: Record<string, unknown> = {};
  for (const lang of ['ar', 'en'])
    for (const w of [360, 1024, 1440]) {
      await settings(page, { language: lang, theme: 'light' });
      await page.setViewportSize({ width: w, height: 900 });
      for (const mode of ['single', 'solutions']) {
        await batch(page, 'C07', '5', '10', 0);
        await page.getByTestId('mode').selectOption(mode);
        if (mode === 'single') await page.locator('main button[aria-expanded]').last().click();
        else await page.locator('[data-testid=exercise]').first().locator('button[aria-expanded]').first().click();
        const m = await page.evaluate(() => {
          const ms = [...document.querySelectorAll<HTMLElement>('main .math')];
          const over = ms.filter((x) => x.scrollWidth - x.clientWidth > 0);
          return {
            formulas: ms.length,
            overflowing: over.length,
            stray: over.filter((x) => x.scrollWidth - x.clientWidth <= 4).length,
            pageOverflow: document.documentElement.scrollWidth - innerWidth,
          };
        });
        res[`${lang}/${mode}/${w}`] = m;
        if (w !== 1024) {
          await page.addStyleTag({ content: 'header{position:static!important}' });
          await page.locator('main').screenshot({ path: OUT + `view-${mode}-${lang}-${w}.png` });
        }
      }
    }
  metrics.views = res;
  save();
});

test('AUD-006 zoom equivalents (1280 px window at 125 % and 200 %)', async ({ browser }) => {
  const res: Record<string, unknown> = {};
  for (const [zoom, w, dpr] of [
    [100, 1280, 1],
    [125, 1024, 1.25],
    [200, 640, 2],
  ] as const)
    for (const lang of ['ar', 'en']) {
      const ctx = await browser.newContext({
        viewport: { width: w, height: Math.round(900 / (zoom / 100)) },
        deviceScaleFactor: dpr,
      });
      const page = await ctx.newPage();
      await settings(page, { language: lang, theme: 'light' });
      await batch(page, 'C07', '5');
      const { boxes, pageOverflow } = await measureFormulas(page);
      res[`${lang}/zoom${zoom}`] = { cssViewport: w, deviceScaleFactor: dpr, pageOverflow, ...summarize(boxes) };
      await shotRows(page, `zoom${zoom}-${lang}-gauss-jordan-L5.png`, 1);
      await ctx.close();
    }
  metrics.zoom = res;
  save();
});

test('AUD-005 fonts actually used inside formulas, for every UI font preference', async ({ page }) => {
  const res: Record<string, unknown> = {};
  const runs = [
    ...registryFonts('arabic').map((f) => ({ lang: 'ar', key: 'arabic', font: f })),
    ...registryFonts('latin').map((f) => ({ lang: 'en', key: 'english', font: f })),
  ];
  for (const r of runs) {
    await settings(page, { language: r.lang, theme: 'light', [r.key]: { family: r.font } });
    await page.goto('./#/math');
    await page.locator('main').waitFor();
    await injectFixture(page);
    await page.waitForTimeout(150);
    await page.evaluate(() => document.fonts.ready);
    const used = await platformFontsIn(page, '#math-fixture');
    const foreign = used.filter((u) => !u.family.startsWith('KaTeX_'));
    res[`${r.lang}/${r.font}`] = {
      foreignFonts: foreign,
      katexFonts: used
        .filter((u) => u.family.startsWith('KaTeX_'))
        .map((u) => u.family)
        .sort(),
    };
    if (
      ['aref-ruqaa', 'aref-ruqaa-ink', 'baloo-bhaijaan-2', 'noto-sans-arabic', 'inter', 'merriweather'].includes(r.font)
    )
      await page.locator('#math-fixture').screenshot({ path: OUT + `fonts-${r.lang}-${r.font}.png` });
  }
  // the real ≠ in a Cramer worked solution (Arabic UI, decorative font)
  await settings(page, { language: 'ar', theme: 'light', arabic: { family: 'aref-ruqaa' } });
  await page.setViewportSize({ width: 1280, height: 900 });
  await batch(page, 'C02', '3', '10', 1);
  const sol = page.locator('[data-testid=solution]').first();
  await sol.screenshot({ path: OUT + 'cramer-solution-ar-aref-ruqaa.png' });
  const used = await platformFontsIn(page, '[data-testid=solution]');
  res['ar/cramer-solution'] = { foreignFonts: used.filter((u) => !u.family.startsWith('KaTeX_')) };
  metrics.fonts = res;
  metrics.fontsSummary = {
    preferencesTested: runs.length,
    preferencesWithForeignFontsInMath: Object.values(res).filter(
      (v) => (v as { foreignFonts: unknown[] }).foreignFonts.length > 0,
    ).length,
  };
  save();
});

test('AUD-006 rendering performance at realistic and maximum page sizes', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await settings(page, { language: 'en', theme: 'light' });
  const res: Record<string, unknown> = {};
  for (const [quantity, perPage] of [
    ['50', '50'],
    ['1000', '250'],
    ['5000', '250'],
  ] as const) {
    await page.goto('./#/math');
    await page.locator('select').first().selectOption('C07');
    await page.locator('select').nth(1).selectOption('5');
    await page.locator('select').nth(2).selectOption(quantity);
    await page.locator('input.code').first().fill('visual-evidence');
    const pp = page.locator('select:has(option[value="250"])').last();
    const t0 = Date.now();
    await page.getByRole('button', { name: /New batch/ }).click();
    await page.locator('[data-testid=exercise]').first().waitFor();
    const tLoad = Date.now() - t0;
    if (perPage !== '50') await pp.selectOption(perPage);
    await page
      .locator('[data-testid=exercise]')
      .nth(Number(perPage) - 1)
      .waitFor();
    const t1 = Date.now();
    await page.getByRole('button', { name: /Show all answers/ }).click();
    await page.getByRole('button', { name: /Expand all solutions/ }).click();
    await page
      .locator('[data-testid=solution]')
      .nth(Number(perPage) - 1)
      .waitFor();
    const layout = await page.evaluate(() => {
      const s = performance.now();
      void document.body.offsetHeight;
      return performance.now() - s;
    });
    const tExpand = Date.now() - t1;
    const { boxes } = await measureFormulas(page);
    res[`${quantity}x${perPage}`] = {
      loadMs: tLoad,
      showAndExpandAllMs: tExpand,
      forcedLayoutMs: Math.round(layout),
      rows: Number(perPage),
      formulas: boxes.length,
    };
  }
  metrics.performance = res;
  save();
});
