// Evidence tool for the design system (Algevia 4.0 Release S, H01–H12): every page in six language/theme/width
// combinations, with measurements that do not depend on taste — sideways overflow, text contrast (WCAG 2.2 AA),
// console errors and the time until a page shows its heading. Run it before and after a change on the same data:
//   VISUAL_OUT=../../reports/visual/<label> npx playwright test --config tests/visual/visual.config.ts pages --workers=4
// One JSON file per combination; `node scripts/compare-visual.ts <before> <after>` prints the differences.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { ROUTES } from '../../src/ui/nav.ts';
import { outputDir } from '../../scripts/evidence.ts';

const OUT = process.env.VISUAL_OUT ? process.env.VISUAL_OUT.replace(/\/?$/, '/') : outputDir('visual', false);
mkdirSync(OUT, { recursive: true });

const COMBOS = [
  { language: 'en', theme: 'light', width: 1366, height: 900 },
  { language: 'ar', theme: 'dark', width: 1366, height: 900 },
  { language: 'ar', theme: 'light', width: 360, height: 800 },
  { language: 'en', theme: 'dark', width: 360, height: 800 },
  { language: 'ar', theme: 'light', width: 768, height: 1024 },
  { language: 'en', theme: 'dark', width: 1024, height: 768 },
] as const;

/** Visible texts whose contrast with the painted background is below AA. Gradients and images are skipped. */
function lowContrast(): { text: string; ratio: number; need: number; color: string; on: string }[] {
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const rgba = (c: string): number[] => {
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillStyle = '#000';
    canvas.fillStyle = c;
    canvas.fillRect(0, 0, 1, 1);
    const d = canvas.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  };
  const over = (a: number[], b: number[]) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const lum = (c: number[]) => {
    const f = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const out = new Map<string, { text: string; ratio: number; need: number; color: string; on: string }>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.textContent!.trim();
    const el = n.parentElement!;
    if (!text || el.closest('script,style,svg,[aria-hidden=true],:disabled,[aria-disabled=true]')) continue;
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const s = getComputedStyle(el);
    const layers: number[][] = [];
    let opacity = 1;
    let image = false;
    for (let e: Element | null = el; e; e = e.parentElement) {
      const c = getComputedStyle(e);
      opacity *= Number(c.opacity);
      if (c.backgroundImage !== 'none') image = true;
      const b = rgba(c.backgroundColor);
      if (b[3] > 0) layers.push(b);
      if (b[3] === 1) break;
    }
    if (image) continue;
    const bg = layers.reverse().reduce((a, b) => over(b, a), [255, 255, 255, 1]);
    const c = rgba(s.color);
    const fg = over([c[0], c[1], c[2], c[3] * opacity], bg);
    const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a);
    const ratio = (hi + 0.05) / (lo + 0.05);
    const px = parseFloat(s.fontSize);
    const need = px >= 24 || (px >= 18.66 && Number(s.fontWeight) >= 700) ? 3 : 4.5;
    if (ratio < need - 0.005) {
      const key = `${s.color}|${bg.map(Math.round).join()}`;
      if (!out.has(key))
        out.set(key, {
          text: text.slice(0, 40),
          ratio: +ratio.toFixed(2),
          need,
          color: s.color,
          on: `rgb(${bg.slice(0, 3).map(Math.round).join(' ')})`,
        });
    }
  }
  return [...out.values()];
}

async function measure(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  return { overflow, contrast: await page.evaluate(lowContrast) };
}

test('the measurements report planted defects', async ({ page }) => {
  await page.goto('./#/settings');
  await page.locator('main h1, main h2').first().waitFor();
  const clean = await measure(page);
  await page.evaluate(() => {
    const p = document.createElement('p');
    p.textContent = 'faint planted text';
    p.style.cssText = 'color:#aaa;background:#fff;width:calc(100vw + 40px)';
    document.querySelector('main')!.append(p);
  });
  const bad = await measure(page);
  expect(clean).toEqual({ overflow: 0, contrast: [] });
  expect(bad.overflow).toBeGreaterThanOrEqual(40);
  expect(bad.contrast.map((x) => x.text)).toEqual(['faint planted text']);
});

for (const c of COMBOS) {
  const label = `${c.language}-${c.theme}-${c.width}`;
  test(`every page: ${label}`, async ({ page }) => {
    await page.setViewportSize({ width: c.width, height: c.height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    await page.goto('./');
    await page.evaluate((v) => localStorage.setItem('algevia:v2:settings', JSON.stringify(v)), {
      version: 1,
      language: c.language,
      theme: c.theme,
    });
    const pages: Record<string, unknown> = {};
    for (const route of ROUTES) {
      await page.goto(`./?v=${route}#/${route}`); // another query: a real load, not a hash change
      const t0 = Date.now();
      await page.locator('main h1, main h2').first().waitFor();
      const headingMs = Date.now() - t0;
      await page.evaluate(() => document.fonts.ready);
      await page.waitForLoadState('networkidle');
      pages[route] = { headingMs, ...(await measure(page)) };
      await page.screenshot({ path: `${OUT}${label}-${route}.png` });
    }
    writeFileSync(`${OUT}pages-${label}.json`, JSON.stringify({ label, errors, pages }, null, 1));
  });
}
