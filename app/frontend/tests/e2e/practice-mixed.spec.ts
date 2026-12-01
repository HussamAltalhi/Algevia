// Regression test for AUD-007: a mixed-difficulty batch from the verified corpus draws from every level.
import { test, expect, type Page } from '@playwright/test';

async function useSettings(page: Page, s: Record<string, unknown>) {
  await page.goto('./#/dashboard');
  await page.evaluate((v) => localStorage.setItem('algevia:v2:settings', JSON.stringify(v)), s);
  await page.reload();
  await page.locator('main').waitFor();
}

async function batch(page: Page, cat: string, level: string, quantity = '10', seed = 'robustness') {
  // a fresh page: the practice page now keeps its batch when the user comes back (AUD-013), and a batch still on
  // screen would satisfy the wait below before the new one arrives
  await page.goto('./#/math');
  await page.reload();
  await page.locator('select').first().selectOption(cat);
  await page.locator('select').nth(1).selectOption(level);
  await page.locator('select').nth(2).selectOption(quantity);
  await page.locator('input.code').first().fill(seed);
  await page.getByRole('button', { name: /New batch|دفعة جديدة/ }).click();
  await expect(page.locator('[data-testid=exercise]').first()).toBeVisible();
}

test.describe('AUD-007 mixed difficulty in the interface', () => {
  test('a 50-exercise mixed batch from the verified corpus shows several levels', async ({ page }) => {
    await useSettings(page, { language: 'en' });
    for (const [cat, seed] of [
      ['C04', 'mixed-a'],
      ['C13', 'mixed-b'],
      ['C07', 'mixed-c'],
    ]) {
      await batch(page, cat, 'mixed', '50', seed);
      await expect(page.locator('[data-testid=exercise]')).toHaveCount(50);
      const levels = await page
        .locator('[data-testid=exercise]')
        .evaluateAll((rows) => [...new Set(rows.map((r) => /L(\d)/.exec(r.getAttribute('data-id') ?? '')?.[1]))]);
      expect(levels.length, `${cat}: ${levels.join(',')}`).toBeGreaterThanOrEqual(4);
    }
  });
});
