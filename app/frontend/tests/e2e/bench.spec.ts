import { test, expect } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { outputPath, shown } from '../../scripts/evidence.ts';

// Measured in the real browser (Edge, headless) against the production build. Writes data/benchmark-browser.json in
// reports/local/latest/ (git-ignored); ALGEVIA_EVIDENCE=1 refreshes the tracked reports/data/ copy (AUD-018).
test('browser performance benchmark', async ({ page }) => {
  test.setTimeout(600_000);
  await page.addInitScript(() => localStorage.setItem('algevia:v2:settings', JSON.stringify({ language: 'en' })));
  const results: Record<string, unknown>[] = [];
  for (const cat of ['C04', 'C13']) {
    for (const q of ['50', '100', '500', '1000', '5000']) {
      // a fresh page: a batch kept from the previous round (AUD-013) would end the timing at once
      await page.goto('./#/math');
      await page.reload();
      await page.locator('select').first().selectOption(cat);
      await page.locator('select').nth(1).selectOption('mixed');
      await page.locator('select').nth(2).selectOption(q);
      const t0 = Date.now();
      await page.getByRole('button', { name: 'New batch' }).click();
      await expect(page.locator('[data-testid=exercise]').first()).toBeVisible({ timeout: 120_000 });
      await expect(page.getByText(new RegExp(`^${Number(q)} exercises$`))).toBeVisible({ timeout: 120_000 });
      const loadAndFirstRender = Date.now() - t0;
      const t1 = Date.now();
      await page.getByRole('button', { name: 'Show all answers' }).click();
      await expect(page.locator('[data-testid=answer]', { hasText: 'Hidden' })).toHaveCount(0);
      const toggleAll = Date.now() - t1;
      const t2 = Date.now();
      await page.getByRole('button', { name: 'Expand all solutions' }).click();
      await expect(page.locator('[data-testid=solution]').first()).toBeVisible();
      const expandAll = Date.now() - t2;
      let nextPage = null;
      if (Number(q) > 50) {
        const t3 = Date.now();
        await page.getByRole('button', { name: 'Next', exact: true }).click();
        await expect(page.getByText(/^Page 2 of/)).toBeVisible();
        nextPage = Date.now() - t3;
      }
      const heap = await page.evaluate(
        () => (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null,
      );
      const scroll = await page.evaluate(async () => {
        const s = performance.now();
        for (let i = 0; i < 20; i++) {
          window.scrollBy(0, 400);
          await new Promise((r) => requestAnimationFrame(() => r(null)));
        }
        return performance.now() - s;
      });
      results.push({
        source: 'corpus',
        category: cat,
        quantity: Number(q),
        loadAndFirstRenderMs: loadAndFirstRender,
        showAllAnswersMs: toggleAll,
        expandAllSolutionsMs: expandAll,
        nextPageMs: nextPage,
        scroll20FramesMs: Math.round(scroll),
        jsHeapMB: heap ? Math.round(heap / 1048576) : null,
      });
    }
  }
  // on-demand generation in a Web Worker
  for (const q of ['50', '1000', '5000']) {
    await page.goto('./#/math');
    await page.reload();
    await page.locator('select').first().selectOption('C13');
    await page.locator('select').nth(2).selectOption(q);
    await page.locator('select').nth(3).selectOption('generate');
    const t0 = Date.now();
    await page.getByRole('button', { name: 'New batch' }).click();
    await expect(page.getByText(new RegExp(`^${Number(q)} exercises$`))).toBeVisible({ timeout: 300_000 });
    results.push({
      source: 'worker-generate',
      category: 'C13',
      quantity: Number(q),
      generateValidateRenderMs: Date.now() - t0,
    });
  }
  // font switching
  await page.goto('./#/typography');
  for (const id of ['aref-ruqaa', 'aref-ruqaa-ink', 'baloo-bhaijaan-2', 'cairo']) {
    const t0 = Date.now();
    await page.getByTestId('font-arabic').selectOption(id);
    await expect(page.getByTestId('font-status-arabic')).toContainText('Font loaded');
    results.push({ fontSwitch: id, ms: Date.now() - t0 });
  }
  const file = outputPath('data/benchmark-browser.json');
  writeFileSync(
    file,
    JSON.stringify(
      { date: new Date().toISOString(), browser: 'Microsoft Edge (headless, Playwright channel msedge)', results },
      null,
      1,
    ),
  );
  console.log(`benchmark written to ${shown(file)}`);
});
