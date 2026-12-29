// Regression tests for AUD-008: a bad record or a render error must never blank the whole app.
import fs from 'node:fs';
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

test.describe('AUD-008 robustness', () => {
  test('a batch file whose records lack "verification" is rejected with a message and the app keeps working', async ({
    page,
  }) => {
    await useSettings(page, { language: 'en' });
    const chunk = await (await page.request.get('./data/mathematics/cramers-rule/level-3/part-001.json')).json();
    const exercises = chunk.exercises.slice(0, 3).map((e: Record<string, unknown>) => {
      const x = { ...e };
      delete x.verification; // the exact file that blanked the app in the 2026-11-26 audit
      return x;
    });
    await page.goto('./#/math');
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.locator('input[type=file]').setInputFiles({
      name: 'no-verification.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({ format: 'algevia-batch', schemaVersion: '2.0', exported: '2026-11-30T00:00:00Z', exercises }),
      ),
    });
    await expect(page.getByText(/not a valid Algevia batch: exercise #1 is invalid/)).toBeVisible();
    await expect(page.locator('[data-testid=exercise]')).toHaveCount(0);
    // the page still works: a new batch loads and a solution opens
    await batch(page, 'C02', '3');
    await page.locator('[data-testid=exercise]').first().locator('button[aria-expanded]').first().click();
    await expect(page.locator('[data-testid=solution]').first()).toContainText('Verification');
    expect(errors).toEqual([]);
  });

  test('a render error inside a page shows a recoverable message, not a blank app (Arabic and English)', async ({
    page,
  }) => {
    for (const [lang, title, retry] of [
      ['en', /Something went wrong on this page/, /Try again/],
      ['ar', /حدث خطأ في هذه الصفحة/, /إعادة المحاولة/],
    ] as const) {
      await useSettings(page, { language: lang });
      await batch(page, 'C02', '3');
      // fault injection: make the verification line's list join throw while React renders it
      await page.evaluate(() => {
        const orig = Array.prototype.join;
        (window as unknown as { __restoreJoin: () => void }).__restoreJoin = () => {
          Array.prototype.join = orig;
        };
        Array.prototype.join = function (this: unknown[], sep?: string) {
          // only the verification line joins check names such as "integer_solution" with ', '
          if (sep === ', ' && this.some((x) => typeof x === 'string' && /^[a-z]+_[a-z_]+$/.test(x)))
            throw new Error('injected render failure');
          return orig.call(this, sep);
        };
      });
      await page.locator('[data-testid=exercise]').first().locator('button[aria-expanded]').first().click();
      const alert = page.getByRole('alert').filter({ hasText: title });
      await expect(alert).toBeVisible();
      await expect(alert).toContainText('injected render failure');
      await expect(page.locator('nav')).toBeVisible(); // the shell survived
      await page.evaluate(() => (window as unknown as { __restoreJoin: () => void }).__restoreJoin());
      await alert.getByRole('button', { name: retry }).click();
      await expect(page.getByRole('alert')).toHaveCount(0);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      // navigating away and back also clears the error
      await page.goto('./#/dashboard');
      await expect(page.getByTestId('verified-count')).toHaveText('100,000');
    }
  });
});

test.describe('a file of the app that did not arrive', () => {
  test.use({ serviceWorkers: 'block' }); // so that the test decides what arrives
  test('Release Z: "Try again" opens the page once the file is there (before, the failure was kept)', async ({
    page,
  }) => {
    await useSettings(page, { language: 'en' });
    const file = /\/assets\/LabsPage-/;
    await page.route(file, (r) => r.abort());
    await page.goto('./#/tools');
    const alert = page.getByRole('alert').filter({ hasText: 'Something went wrong on this page' });
    await expect(alert).toBeVisible();
    await page.unroute(file);
    await alert.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Tools' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
  for (const [what, file, key] of [
    ['search', /\/assets\/SearchDialog-/, 'Control+k'],
    ['list of shortcuts', /\/assets\/ShortcutList-/, '?'],
  ] as const)
    test(`Release Z: when the ${what} did not arrive the app stays and says so`, async ({ page }) => {
      const runs = () => expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
      await useSettings(page, { language: 'en' });
      await runs();
      await page.route(file, (r) => r.abort());
      await page.keyboard.press(key);
      await expect(page.getByTestId('toast')).toContainText('This window could not be opened. Reload the page');
      await runs();
      await page.unroute(file);
      await page.reload();
      await runs();
      await page.keyboard.press(key);
      await expect(page.getByRole('dialog')).toBeVisible();
    });
});

test.describe('AUD-012 imported exercises are re-checked', () => {
  const batchFile = (exercises: unknown[]) =>
    Buffer.from(
      JSON.stringify({ format: 'algevia-batch', schemaVersion: '2.0', exported: '2026-11-30T00:00:00Z', exercises }),
    );

  test('a published exercise whose answer was edited is rejected; an untouched one is shown as "imported"', async ({
    page,
  }) => {
    await useSettings(page, { language: 'en' });
    const chunk = await (await page.request.get('./data/mathematics/cramers-rule/level-3/part-001.json')).json();
    const original = chunk.exercises.slice(0, 3);
    const tampered = structuredClone(original);
    tampered[1].answer.latex = '987654321';
    tampered[1].answer.plainText = '987654321';
    await page.goto('./#/math');
    await page
      .locator('input[type=file]')
      .setInputFiles({ name: 'tampered.json', mimeType: 'application/json', buffer: batchFile(tampered) });
    await expect(
      page.getByText(/not a valid Algevia batch: exercise #2 \(C02-L3-\d{6}\) differs from the published exercise/),
    ).toBeVisible();
    await expect(page.locator('[data-testid=exercise]')).toHaveCount(0);

    await page
      .locator('input[type=file]')
      .setInputFiles({ name: 'original.json', mimeType: 'application/json', buffer: batchFile(original) });
    await expect(page.locator('[data-testid=exercise]')).toHaveCount(3);
    await expect(page.locator('[data-testid=imported]')).toHaveCount(3);
    await expect(page.locator('[data-testid=imported]').first()).toHaveAttribute(
      'title',
      /identical to the published exercise/,
    );
  });

  test('offline import falls back to the independent verifier and is visibly flagged', async ({ page, context }) => {
    await useSettings(page, { language: 'ar' });
    const chunk = await (await page.request.get('./data/mathematics/cramers-rule/level-3/part-001.json')).json();
    await page.goto('./#/math');
    await page.locator('select').first().waitFor();
    await context.setOffline(true);
    await page.locator('input[type=file]').setInputFiles({
      name: 'offline.json',
      mimeType: 'application/json',
      buffer: batchFile(chunk.exercises.slice(0, 2)),
    });
    await expect(page.locator('[data-testid=exercise]')).toHaveCount(2);
    await expect(page.locator('[data-testid=imported]').first()).toHaveAttribute('data-check', 'verifier');
    await context.setOffline(false);
  });

  // R-011: a file exported before the exercises were updated is refused, and the current version of the refused
  // exercises is offered instead (from the published data, never from the file)
  const C01 = './data/mathematics/determinants-2x2/level-1/part-001.json';
  /** As exported before R-008: the older generator version, and the worked solution without its first step. */
  const beforeUpdate = (e: { generatorVersion: string; solutionSteps: unknown[] }) => ({
    ...e,
    generatorVersion: '2.0.0',
    solutionSteps: e.solutionSteps.slice(1),
  });

  test('an exercise exported before an update: the current version is offered, and loaded only when accepted (R-011)', async ({
    page,
  }) => {
    await useSettings(page, { language: 'en' });
    const published = (await (await page.request.get(C01)).json()).exercises.slice(0, 3);
    const file = structuredClone(published);
    file[1] = beforeUpdate(file[1]);
    await page.goto('./#/math');
    const offer = page.locator('[data-testid=import-offer]');
    const importFile = () =>
      page
        .locator('input[type=file]')
        .setInputFiles({ name: 'before-update.json', mimeType: 'application/json', buffer: batchFile(file) });

    await importFile();
    await expect(offer).toContainText(`exercise #2 (${published[1].id}) differs from the published exercise`);
    await expect(offer).toContainText('1 of its 3 exercises differ from their current version');
    await expect(page.locator('[data-testid=exercise]')).toHaveCount(0); // nothing is loaded before the user accepts
    await offer.getByRole('button', { name: 'Cancel' }).click();
    await expect(offer).toHaveCount(0);
    await expect(page.locator('[data-testid=exercise]')).toHaveCount(0);

    await importFile();
    await offer.getByRole('button', { name: 'Load the current version' }).click();
    await expect(offer).toHaveCount(0);
    await expect(page.locator('[data-testid=exercise]')).toHaveCount(3);
    await expect(
      page.getByText(
        'Imported 3 exercises; each one was checked again before being shown. 1 of them are the current version',
      ),
    ).toBeVisible();
    const badges = page.locator('[data-testid=imported]');
    await expect(badges.nth(0)).toHaveAttribute('data-check', 'corpus');
    await expect(badges.nth(1)).toHaveAttribute('data-check', 'current');
    await expect(badges.nth(1)).toContainText('current version');
    await expect(badges.nth(2)).toHaveAttribute('data-check', 'corpus');
    await expect(page.locator('[data-testid=exercise]').nth(1)).toContainText(published[1].id);
    // the exported batch holds the published record, not the file's older copy
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: /Save batch/ }).click();
    const exported = JSON.parse(fs.readFileSync(await (await download).path(), 'utf8'));
    expect(exported.exercises).toEqual(published);
  });

  test('a refused file with an exercise that has no current version offers nothing (R-011)', async ({ page }) => {
    await useSettings(page, { language: 'ar' });
    const file = (await (await page.request.get(C01)).json()).exercises.slice(0, 3);
    file[0] = beforeUpdate(file[0]);
    file[2] = { ...file[2], id: 'C01-A-L1-999999' };
    await page.goto('./#/math');
    await page
      .locator('input[type=file]')
      .setInputFiles({ name: 'unknown.json', mimeType: 'application/json', buffer: batchFile(file) });
    await expect(page.getByText(/الملف ليس دفعة صالحة لألجيفيا: التمرين رقم 1 .*ورُفض 1 تمرينًا آخر أيضًا/)).toBeVisible();
    await expect(page.locator('[data-testid=import-offer]')).toHaveCount(0);
    await expect(page.locator('[data-testid=exercise]')).toHaveCount(0);
  });
});
