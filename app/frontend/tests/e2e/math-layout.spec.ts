// Regression tests for AUD-005 (math typography independent of UI fonts) and AUD-006 (batch layout).
import { test, expect, type Page } from '@playwright/test';
import { FIXTURE, injectFixture, platformFontsIn, registryFonts } from '../helpers/mathprobe.ts';

async function useSettings(page: Page, s: Record<string, unknown>) {
  await page.goto('./#/dashboard');
  await page.evaluate((v) => localStorage.setItem('algevia:v2:settings', JSON.stringify(v)), s);
  await page.reload();
  await page.locator('main').waitFor();
}

async function batch(page: Page, cat: string, level: string, quantity = '10') {
  await page.goto('./#/dashboard');
  await page.goto('./#/math');
  await page.locator('select').first().selectOption(cat);
  await page.locator('select').nth(1).selectOption(level);
  await page.locator('select').nth(2).selectOption(quantity);
  await page.locator('input.code').first().fill('regression');
  await page.getByRole('button', { name: /New batch|دفعة جديدة/ }).click();
  await expect(page.locator('[data-testid=exercise]').first()).toBeVisible();
}

test.describe('AUD-005 mathematical typography', () => {
  test('every glyph inside a formula is drawn with a KaTeX font, under every Arabic and English UI font', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'uses the Chromium DevTools protocol to read the fonts actually used');
    const runs = [
      ...registryFonts('arabic').map((font) => ({ lang: 'ar', key: 'arabic', font })),
      ...registryFonts('latin').map((font) => ({ lang: 'en', key: 'english', font })),
    ];
    expect(runs.length).toBeGreaterThanOrEqual(27);
    const problems: string[] = [];
    for (const r of runs) {
      await useSettings(page, { language: r.lang, [r.key]: { family: r.font } });
      await page.goto('./#/math');
      await injectFixture(page);
      for (const f of await platformFontsIn(page, '#math-fixture'))
        if (!f.family.startsWith('KaTeX_')) problems.push(`${r.lang}/${r.font}: ${f.glyphs} glyph(s) in ${f.family} (${f.sample.slice(0, 20)})`);
    }
    expect(problems).toEqual([]);
  });

  test('digits and operators keep KaTeX_Main and the ≠ glyph is present (computed style, any browser)', async ({ page }) => {
    for (const [lang, key, font] of [['ar', 'arabic', 'aref-ruqaa'], ['en', 'english', 'merriweather']] as const) {
      await useSettings(page, { language: lang, [key]: { family: font } });
      await page.goto('./#/math');
      await injectFixture(page);
      const res = await page.evaluate(() => {
        const katex = [...document.querySelectorAll('#math-fixture .katex-html *')].filter((e) =>
          [...e.childNodes].some((c) => c.nodeType === 3 && /[0-9=+−×÷±≤≥∞]/.test(c.textContent ?? '')),
        );
        return {
          count: katex.length,
          notKatex: katex.map((e) => getComputedStyle(e).fontFamily).filter((f) => !f.startsWith('KaTeX_')),
          neq: [...document.querySelectorAll('#math-fixture .katex-html *')].some((e) => (e.textContent ?? '').includes('')),
        };
      });
      expect(res.count).toBeGreaterThan(30);
      expect(res.notKatex).toEqual([]);
      expect(res.neq).toBe(true);
    }
    expect(FIXTURE.some((f) => f.tex.includes('\\neq'))).toBe(true);
  });

  test('the ≠ in a real Cramer worked solution uses KaTeX fonts with a decorative Arabic UI font', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'uses the Chromium DevTools protocol');
    await useSettings(page, { language: 'ar', arabic: { family: 'aref-ruqaa' } });
    await batch(page, 'C02', '3', '10');
    await page.locator('[data-testid=exercise]').first().locator('button[aria-expanded]').first().click();
    const sol = page.locator('[data-testid=solution]').first();
    await expect(sol).toBeVisible();
    expect(await sol.locator('.katex-html').evaluateAll((els) => els.some((e) => (e.textContent ?? '').includes('')))).toBe(true);
    const foreign = (await platformFontsIn(page, '[data-testid=solution]')).filter((f) => !f.family.startsWith('KaTeX_'));
    expect(foreign).toEqual([]);
  });
});
