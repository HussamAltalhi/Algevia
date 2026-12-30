import { test, expect, chromium, type Page } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { outputDir } from '../../scripts/evidence.ts';
import { generateCrossword, type DictEntry } from '../../src/engines/puzzles/crossword.ts';
import { ROUTES } from '../../src/ui/nav.ts';
import { STRINGS } from '../../src/i18n/strings.ts';
import { generateMemory } from '../../src/engines/logic/memory.ts';
import { generateNumberSearch } from '../../src/engines/logic/numsearch.ts';
import { generateSliding } from '../../src/engines/logic/sliding.ts';
import { generateSudokuBatch } from '../../src/engines/puzzles/sudoku.ts';
import { generatePasswordWordSearch } from '../../src/engines/puzzles/wordsearch-password.ts';

// reports/local/latest/{screenshots,pdf-samples}/ (git-ignored); ALGEVIA_EVIDENCE=1: the tracked reports/… (AUD-018)
const SHOTS = outputDir('screenshots');
const PDFS = outputDir('pdf-samples');

async function setLocal(page: Page, settings: Record<string, unknown>) {
  await page.addInitScript((s) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('algevia:v2:settings', JSON.stringify(s));
      sessionStorage.setItem('seeded', '1');
    }
  }, settings);
}
async function loadBatch(page: Page, opts: { category?: string; level?: string; quantity?: string } = {}) {
  // a fresh page: the practice page now keeps its batch when the user comes back (AUD-013), and a batch still on
  // screen would satisfy the wait below before the new one arrives
  await page.goto('./#/math');
  await page.reload();
  if (opts.category) await page.locator('select').first().selectOption(opts.category);
  if (opts.level) await page.locator('select').nth(1).selectOption(opts.level);
  if (opts.quantity) await page.locator('select').nth(2).selectOption(opts.quantity);
  await page.getByRole('button', { name: /New batch|دفعة جديدة/ }).click();
  await expect(page.locator('[data-testid=exercise]').first()).toBeVisible();
}
const ids = (page: Page) =>
  page.locator('[data-testid=exercise]').evaluateAll((els) => els.map((e) => e.getAttribute('data-id')));

test('dashboard reports actual verified counts (Arabic, light + dark)', async ({ page }) => {
  await setLocal(page, { language: 'ar', theme: 'light' });
  await page.goto('./#/dashboard');
  // baseline 2.1.0 (51,000) + extension 3.0.0 (10,500, Release C) + extension 3.1.0 (6,000, Algevia 3.1 Release J),
  // each counted from its own SymPy-stamped manifests
  await expect(page.getByTestId('verified-count')).toHaveText('100,000');
  await expect(page.getByTestId('verified-split')).toContainText('51,000');
  await expect(page.getByTestId('verified-split')).toContainText('10,500');
  await expect(page.getByTestId('verified-split')).toContainText('6,000');
  await expect(page.getByTestId('dataset-badge')).toHaveCount(22); // + 13 categories of dataset 3.2.0 (Release O)
  // Computer Science 1.0.0 (Release D, D-66) is shown apart and never added to the mathematics count above
  await expect(page.getByTestId('cs-verified')).toHaveText('29,000'); // CS 1.0.0 + 1.1.0 (Release K) + 1.2.0 (Release P)
  await expect(page.getByTestId('cs-badge')).toHaveCount(29);
  // every mathematics dataset version is named, not only the first extension (live 3.2.0 showed 2.1.0 + 3.0.0)
  await expect(page.getByTestId('dash-versions')).toContainText('2.1.0 + 3.0.0 + 3.1.0');
  await expect(page.getByTestId('dash-versions')).toContainText('1.0.0 + 1.1.0 + 1.2.0'); // CS (Release P)
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.screenshot({ path: SHOTS + 'dashboard-ar-light.png', fullPage: true });
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('algevia:v2:settings')!);
    localStorage.setItem('algevia:v2:settings', JSON.stringify({ ...s, theme: 'dark' }));
  });
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.screenshot({ path: SHOTS + 'dashboard-ar-dark.png' });
});

test('batch: side-by-side answers, individual and global visibility never regenerate', async ({ page }) => {
  await setLocal(page, { language: 'en', theme: 'light', density: 'compact' });
  await loadBatch(page, { category: 'C04' });
  const rows = page.locator('[data-testid=exercise]');
  await expect(rows).toHaveCount(50);
  const before = await ids(page);
  // answers hidden by default
  await expect(page.locator('[data-testid=answer]').first()).toHaveText('Hidden');
  await page.screenshot({ path: SHOTS + 'batch-en-hidden.png' });
  // reveal one answer: only that one is revealed
  await rows
    .nth(1)
    .getByRole('button', { name: /^Show answer/ })
    .click();
  await expect(rows.nth(1).locator('[data-testid=answer] .katex')).toBeVisible();
  await expect(rows.nth(0).locator('[data-testid=answer]')).toHaveText('Hidden');
  await expect(rows.nth(2).locator('[data-testid=answer]')).toHaveText('Hidden');
  // individual solution
  await rows
    .nth(0)
    .getByRole('button', { name: /^Show solution/ })
    .click();
  await expect(rows.nth(0).locator('[data-testid=solution]')).toBeVisible();
  // global show / hide
  await page.getByRole('button', { name: 'Show all answers' }).click();
  await expect(page.locator('[data-testid=answer]', { hasText: 'Hidden' })).toHaveCount(0);
  await page.screenshot({ path: SHOTS + 'batch-en-revealed.png' });
  await page.getByRole('button', { name: 'Hide all answers' }).click();
  await expect(page.locator('[data-testid=answer]', { hasText: 'Hidden' })).toHaveCount(50);
  await expect(page.locator('[data-testid=solution]')).toHaveCount(0); // hiding answers also hides solutions
  await page.getByRole('button', { name: 'Expand all solutions' }).click();
  await expect(page.locator('[data-testid=solution]')).toHaveCount(50);
  await page.screenshot({ path: SHOTS + 'batch-en-solutions.png' });
  await page.getByRole('button', { name: 'Collapse all solutions' }).click();
  await expect(page.locator('[data-testid=solution]')).toHaveCount(0);
  // ids and order preserved through every visibility change and mode change
  expect(await ids(page)).toEqual(before);
  await page.getByTestId('mode').selectOption('questions');
  await expect(page.locator('[data-testid=exercise]')).toHaveCount(50);
  expect(await ids(page)).toEqual(before);
  await page.getByTestId('mode').selectOption('batch');
  expect(await ids(page)).toEqual(before);
});

// AUD-030: compact density shows a shared instruction once above the table and a one-line id line, so a screen of the
// list holds 14 one-line exercises at 1366 × 900 (94 px rows before: 9 per screen, 8 in Arabic; 4 on first load, now 6).
test('compact batch rows: shared instruction once, at least 12 one-line exercises per screen (AUD-030)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const use = async (v: Record<string, unknown>) => {
    await page.goto('./#/dashboard');
    await page.evaluate((x) => localStorage.setItem('algevia:v2:settings', JSON.stringify(x)), v);
  };
  const visible = () =>
    page.evaluate(() => {
      const rows = [...document.querySelectorAll<HTMLElement>('[data-testid=exercise]')];
      // the first row just below the sticky header; count the rows wholly visible between header and screen bottom
      const top = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
      window.scrollBy(0, rows[0].getBoundingClientRect().top - top);
      return {
        rows: rows.filter((e) => {
          const b = e.getBoundingClientRect();
          return b.top >= top - 1 && b.bottom <= innerHeight;
        }).length,
        perRow: document.querySelectorAll('[data-testid=exercise] .batch-q > p').length,
      };
    });
  for (const lang of ['en', 'ar'] as const) {
    await use({ language: lang, density: 'compact' });
    await loadBatch(page, { category: 'C04' });
    await expect(page.getByTestId('batch-instruction')).toHaveCount(1);
    const v = await visible();
    expect(v.perRow).toBe(0);
    expect(v.rows, lang).toBeGreaterThanOrEqual(12); // 14 measured (en and ar); 9 and 8 before
    if (lang === 'en') await page.screenshot({ path: SHOTS + 'batch-en-compact-dense.png' });
  }
  // other densities keep the instruction on every row
  await use({ language: 'en', density: 'comfortable' });
  await loadBatch(page, { category: 'C04' });
  await expect(page.getByTestId('batch-instruction')).toHaveCount(0);
  expect((await visible()).perRow).toBe(50);
  // a page whose exercises have different instructions (mixed practice) keeps them on every row
  await use({ language: 'en', density: 'compact' });
  await page.goto('./#/mixed');
  await page.reload();
  await page.getByRole('button', { name: /New batch/ }).click();
  await expect(page.locator('[data-testid=exercise]').first()).toBeVisible();
  const texts = await page.locator('[data-testid=exercise] .batch-q > p').allTextContents();
  expect(new Set(texts).size).toBeGreaterThan(1);
  await expect(page.getByTestId('batch-instruction')).toHaveCount(0);
});

test('single, questions-only and detailed-solution modes; keyboard shortcuts', async ({ page }) => {
  await setLocal(page, { language: 'en' });
  await loadBatch(page, { category: 'C13' });
  const modeSel = page.getByTestId('mode');
  await modeSel.selectOption('single');
  await expect(page.getByRole('button', { name: 'Next exercise' })).toBeVisible();
  await page.getByRole('button', { name: 'Next exercise' }).click();
  await expect(page.getByText('2 / 50')).toBeVisible();
  await page.getByRole('button', { name: 'Generate new exercise' }).click();
  await expect(page.getByText('3 / 51')).toBeVisible();
  await page.screenshot({ path: SHOTS + 'single-en.png' });
  await modeSel.selectOption('solutions');
  await page.keyboard.press('Alt+KeyE');
  await expect(page.locator('ol li').first()).toBeVisible();
  await page.screenshot({ path: SHOTS + 'solutions-mode-en-matrix.png' });
  await modeSel.selectOption('batch');
  await page.keyboard.press('Alt+KeyA');
  await expect(page.locator('[data-testid=answer]', { hasText: 'Hidden' })).toHaveCount(0);
  await page.keyboard.press('Alt+KeyH');
  await expect(page.locator('[data-testid=answer]', { hasText: 'Hidden' })).toHaveCount(50);
  // shortcuts are disabled while typing in a text field
  await page.getByLabel('Filter (ID or text)').fill('');
  await page.getByLabel('Filter (ID or text)').press('Alt+KeyA');
  await expect(page.locator('[data-testid=answer]', { hasText: 'Hidden' })).toHaveCount(50);
});

test('generate-new uses a worker and expanded density renders large matrices', async ({ page }) => {
  await setLocal(page, { language: 'ar', density: 'expanded' });
  await page.goto('./#/math');
  await page.locator('select').first().selectOption('C14');
  await page.locator('select').nth(3).selectOption('generate');
  await page.getByRole('button', { name: 'دفعة جديدة' }).click();
  await expect(page.locator('[data-testid=exercise]')).toHaveCount(50);
  await page.getByRole('button', { name: 'إظهار كل الإجابات' }).click();
  await page.screenshot({ path: SHOTS + 'batch-ar-expanded-matrix-equality.png' });
});

test('copy questions-only never includes answers', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await setLocal(page, { language: 'en' });
  await loadBatch(page, { category: 'C01-A', quantity: '10' });
  await page.getByRole('button', { name: 'Show all answers' }).click();
  await page.getByRole('button', { name: /^Copy batch/ }).click();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('C01-A-L3');
  expect(text).not.toMatch(/^= /m);
});

test('typography: required Arabic fonts load, selections independent, persisted, no CDN', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('http://127.0.0.1:4173')) external.push(r.url());
  });
  await setLocal(page, { language: 'ar', theme: 'light' });
  await page.goto('./#/typography');
  for (const [id, family] of [
    ['aref-ruqaa', 'Aref Ruqaa'],
    ['aref-ruqaa-ink', 'Aref Ruqaa Ink'],
    ['baloo-bhaijaan-2', 'Baloo Bhaijaan 2'],
  ]) {
    await page.getByTestId('font-arabic').selectOption(id);
    await expect(page.getByTestId('font-status-arabic')).toContainText('تم تحميل الخط');
    const ok = await page.evaluate((f) => document.fonts.check(`16px "${f}"`, 'ألجيفيا'), family);
    expect(ok).toBe(true);
    const fam = await page.getByTestId('preview-ar').evaluate((e) => getComputedStyle(e).fontFamily);
    expect(fam).toContain(family);
    await page.getByTestId('preview-ar').screenshot({ path: SHOTS + `font-${id}.png` });
  }
  // English and code selections do not change the Arabic font
  await page.getByTestId('font-english').selectOption('merriweather');
  await expect(page.getByTestId('font-status-english')).toContainText('تم تحميل الخط');
  await page.getByTestId('font-code').selectOption('fira-code');
  await expect(page.getByTestId('font-status-code')).toContainText('تم تحميل الخط');
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('algevia:v2:settings')!));
  expect(s.arabic.family).toBe('baloo-bhaijaan-2');
  expect(s.english.family).toBe('merriweather');
  expect(s.code.family).toBe('fira-code');
  expect(await page.getByTestId('preview-en').evaluate((e) => getComputedStyle(e).fontFamily)).toContain(
    'Merriweather',
  );
  expect(await page.getByTestId('preview-code').evaluate((e) => getComputedStyle(e).direction)).toBe('ltr');
  // math keeps KaTeX fonts regardless of UI font
  const mathFont = await page
    .locator('[data-testid=preview-math] .katex')
    .first()
    .evaluate((e) => getComputedStyle(e).fontFamily);
  expect(mathFont).toContain('KaTeX');
  await page.screenshot({ path: SHOTS + 'typography-ar.png', fullPage: true });
  await page.reload();
  await expect(page.getByTestId('font-arabic')).toHaveValue('baloo-bhaijaan-2');
  expect(external).toEqual([]);
});

// AUD-023: choosing a font started two loads at once (the app shell applies the setting, the typography page shows its
// status); the second found the face before its @font-face rule was in place and reported "failed" until the first
// finished. Every status line is recorded while each of the 34 fonts is chosen for the first time in the session.
test('typography: a newly chosen font goes from "loading" to "loaded", never "failed" on the way (AUD-023)', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await setLocal(page, { language: 'en', theme: 'light' });
  await page.goto('./#/typography');
  const parts = ['arabic', 'english', 'code'] as const;
  for (const part of parts) await expect(page.getByTestId(`font-status-${part}`)).toContainText('Font loaded');
  await page.evaluate((ids) => {
    const w = window as unknown as { statusLog: Record<string, string[]> };
    w.statusLog = Object.fromEntries(ids.map((p) => [p, []]));
    const read = () => {
      for (const part of ids) {
        const text = document.querySelector(`[data-testid=font-status-${part}]`)?.textContent ?? '';
        const s = /loaded/.test(text) ? 'loaded' : /failed/.test(text) ? 'failed' : 'loading';
        const log = w.statusLog[part]; // read each time: the test starts a new log for every font
        if (log[log.length - 1] !== s) log.push(s);
      }
    };
    new MutationObserver(read).observe(document.body, { childList: true, subtree: true, characterData: true });
  }, parts);
  const sequences: string[] = [];
  for (const part of parts) {
    const select = page.getByTestId(`font-${part}`);
    const initial = await select.inputValue();
    const ids = (
      await select.locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value))
    ).filter((id) => id !== initial);
    for (const id of [...ids, initial]) {
      await page.evaluate(
        (p) => ((window as unknown as { statusLog: Record<string, string[]> }).statusLog[p] = []),
        part,
      );
      await select.selectOption(id);
      await expect(page.getByTestId(`font-status-${part}`)).toContainText(/Font loaded|Font failed/);
      const log = await page.evaluate(
        (p) => (window as unknown as { statusLog: Record<string, string[]> }).statusLog[p],
        part,
      );
      // a font chosen back after it was loaded may leave the line unchanged: then its sequence is the current status
      const shown = (await page.getByTestId(`font-status-${part}`).textContent())!;
      sequences.push(`${id}: ${(log.length ? log : [/loaded/.test(shown) ? 'loaded' : shown]).join('>')}`);
    }
  }
  expect(sequences.length).toBe(34); // every font once; each block's own font last, when it is chosen back
  expect(sequences.filter((s) => !/: (loading>)?loaded$/.test(s))).toEqual([]);
});

// page.route() does not see requests that the service worker answers. In CI's Chromium the worker sometimes took
// control first and downloaded the blocked font itself (it was then in the worker's font cache: "available offline"),
// so the failure path was never exercised (deploy run 46598673436). Without a service worker every font request is
// the page's own and the block always applies (Playwright's documented remedy for request interception).
test.describe('font loading failure', () => {
  test.use({ serviceWorkers: 'block' });
  test('falls back without breaking the page', async ({ page }) => {
    await setLocal(page, { language: 'ar' });
    await page.route('**/*aref-ruqaa-ink*.woff*', (r) => r.abort());
    await page.goto('./#/typography');
    await page.getByTestId('font-arabic').selectOption('aref-ruqaa-ink');
    await expect(page.getByTestId('font-status-arabic')).toContainText('تعذر تحميل الخط');
    await expect(page.getByTestId('preview-ar')).toBeVisible();
    expect(await page.evaluate(() => navigator.serviceWorker.controller)).toBeNull();
  });
});

test.describe('interface polish (AUD-022, AUD-024, AUD-025, AUD-026)', () => {
  /** WCAG contrast of an element's border against the first opaque background behind it. */
  const borderContrast = (page: Page, selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => {
        const rgb = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number);
        const lum = (c: number[]) => {
          const [r, g, b] = c.slice(0, 3).map((v) => {
            const x = v / 255;
            return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        let p = el.parentElement;
        let bg = [255, 255, 255];
        while (p) {
          const c = rgb(getComputedStyle(p).backgroundColor);
          if (c.length === 3 || (c.length === 4 && c[3] === 1)) {
            bg = c;
            break;
          }
          p = p.parentElement;
        }
        const a = lum(rgb(getComputedStyle(el).borderTopColor));
        const b = lum(bg);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      });

  test('a skip link reaches the content first; form controls have borders of at least 3:1 (AUD-022)', async ({
    page,
  }) => {
    for (const theme of ['light', 'dark']) {
      await page.goto('./#/dashboard');
      await page.evaluate((v) => localStorage.setItem('algevia:v2:settings', JSON.stringify(v)), {
        language: 'ar',
        theme,
      });
      await page.goto('./#/math');
      await page.reload();
      await page.locator('main select').first().waitFor();
      await page.keyboard.press('Tab');
      const skip = page.locator(':focus');
      await expect(skip).toHaveText('تخطَّ إلى المحتوى');
      await expect(skip).toBeInViewport();
      await page.keyboard.press('Enter');
      expect(await page.evaluate(() => document.activeElement?.id)).toBe('main-content');
      expect(await page.evaluate(() => location.hash)).toBe('#/math'); // the hash router is not disturbed
      for (const control of ['main select', 'main input.code'])
        expect(await borderContrast(page, control), `${theme} ${control}`).toBeGreaterThanOrEqual(3);
    }
  });

  test.describe('on a touch screen', () => {
    test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
    test('buttons, selects and inputs are at least 44 px tall (AUD-022)', async ({ page }) => {
      await setLocal(page, { language: 'ar' });
      await page.goto('./#/math');
      await page.locator('main select').first().waitFor();
      expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
      const small = await page.evaluate(() =>
        [...document.querySelectorAll('header button, main button, main select, main input')]
          .filter((e) => !['checkbox', 'radio', 'range', 'file', 'hidden'].includes((e as HTMLInputElement).type))
          .filter((e) => (e as HTMLElement).offsetParent !== null)
          .map((e) => ({ e: e.outerHTML.slice(0, 60), h: e.getBoundingClientRect().height }))
          .filter((x) => x.h < 44),
      );
      expect(small).toEqual([]);
    });
  });

  test('no English label or message in the Arabic interface (AUD-024)', async ({ page }) => {
    await setLocal(page, { language: 'ar', theme: 'light' });
    await page.goto('./#/dashboard');
    await expect(page.locator('main th').first()).toBeHidden(); // the table of all categories opens on request (D-90)
    await page.getByTestId('datasets-open').click();
    await expect(page.locator('main th').first()).toBeVisible();
    expect(await page.locator('main th').allTextContents()).not.toContain('ID');
    await page.goto('./#/math');
    await expect(page.getByRole('button', { name: 'بذرة جديدة' })).toBeVisible();
    await loadBatch(page, { quantity: '10' }); // the copy controls come with a batch
    const formats = await page.locator('main select:has(option[value=plain]) option').allTextContents();
    expect(formats).toContain('نص عادي');
    expect(formats).not.toContain('Plain text');
    // an import error names its reason in Arabic
    const bad = JSON.stringify({ format: 'algevia-batch', schemaVersion: '9.9', exercises: [] });
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles({ name: 'old.json', mimeType: 'application/json', buffer: Buffer.from(bad) });
    await expect(page.getByText('الملف ليس دفعة صالحة لألجيفيا: إصدار المخطط 9.9 غير مدعوم')).toBeVisible();
    // a settings file that switches the language: the confirmation is shown in the new language
    await page.goto('./#/settings');
    await expect(page.getByRole('button', { name: 'استعادة الافتراضي' })).toBeVisible(); // the settings page, not the last one
    const settingsFile = { format: 'algevia-settings', version: 1, settings: { language: 'en' }, favorites: [] };
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles({
        name: 's.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(settingsFile)),
      });
    await expect(page.getByText('Imported successfully')).toBeVisible();
  });

  test('"Reset to defaults" asks first and keeps the interface language (AUD-025)', async ({ page }) => {
    await setLocal(page, { language: 'en', theme: 'dark', density: 'comfortable' });
    await page.goto('./#/settings');
    const ask = page.getByTestId('confirm');
    const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('algevia:v2:settings')!));
    await page.getByRole('button', { name: 'Reset to defaults' }).click();
    await expect(ask).toContainText('Reset all settings');
    await ask.getByRole('button', { name: 'Cancel' }).click();
    await expect(ask).toBeHidden();
    expect((await stored()).theme).toBe('dark'); // dismissed: nothing changed
    await page.getByRole('button', { name: 'Reset to defaults' }).click();
    await page.getByTestId('confirm-yes').click();
    await expect.poll(async () => (await stored()).theme).toBe('system');
    const s = await stored();
    expect(s.language).toBe('en');
    expect(s.density).toBe('compact'); // the default again
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');
  });

  test('the offline card is accurate on the first visit and after it (AUD-026)', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    const seen: string[] = [];
    await page.exposeFunction('reportOffline', (s: string) => seen.push(s));
    await page.addInitScript(() => {
      new MutationObserver(() => {
        const el = document.querySelector('[data-testid=offline-status]');
        if (el) (window as unknown as { reportOffline: (s: string) => void }).reportOffline(el.textContent ?? '');
      }).observe(document, { childList: true, subtree: true, characterData: true });
    });
    await page.goto('./#/dashboard'); // first visit: no service worker controls the page yet
    await expect(page.getByTestId('offline-status')).toHaveText('Ready for offline use', { timeout: 20_000 });
    expect(seen.filter((s) => /not installed|production build/.test(s))).toEqual([]);
    // a category that is not downloaded says so instead of showing a bare dash
    await page.getByTestId('datasets-open').click();
    await expect(page.locator('main table').getByLabel('Not downloaded', { exact: true }).first()).toBeVisible();
  });
});

test('sudoku 4×4/6×6/9×9 generation and solution toggle', async ({ page }) => {
  await setLocal(page, { language: 'en' });
  await page.goto('./#/sudoku');
  for (const size of ['4', '6', '9']) {
    await page.locator('select').first().selectOption(size);
    await page.getByRole('button', { name: 'Generate' }).click();
    await expect(page.locator('[data-testid=sudoku-grid]')).toHaveCount(4, { timeout: 60_000 });
  }
  await page.getByRole('button', { name: 'Show solution' }).first().click();
  await page.screenshot({ path: SHOTS + 'sudoku-9x9-en.png', fullPage: true });
});

test('Arabic crossword renders RTL with numbering on the right', async ({ page }) => {
  await setLocal(page, { language: 'ar' });
  await page.goto('./#/crosswords');
  await page.getByRole('button', { name: 'توليد' }).click();
  const grid = page.getByTestId('crossword-grid');
  await expect(grid).toBeVisible();
  expect(await grid.evaluate((e) => getComputedStyle(e).direction)).toBe('rtl');
  await page.screenshot({ path: SHOTS + 'crossword-ar.png', fullPage: true });
  await page.getByRole('button', { name: 'إظهار الحل' }).click();
  await page.screenshot({ path: SHOTS + 'crossword-ar-solution.png', fullPage: true });
});

async function capturePdf(page: Page, name: string) {
  const src = await page.getByTestId('pdf-preview').getAttribute('src');
  const b64 = await page.evaluate(async (u) => {
    const buf = new Uint8Array(await (await fetch(u!)).arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i++) s += String.fromCharCode(buf[i]);
    return btoa(s);
  }, src);
  const bytes = Buffer.from(b64, 'base64');
  writeFileSync(PDFS + name + '.pdf', bytes);
  return bytes;
}

/** Renders the requested pages (screenshot evidence); returns the page count and, for every page, the pixels of its
 * footer strip (PDF text is drawn as outlines, so page numbers are compared as images — AUD-020). */
async function renderPdf(page: Page, bytes: Buffer, name: string, pages: number[]) {
  const pdfjs = join('node_modules', 'pdfjs-dist', 'legacy', 'build');
  await page.route('http://pdf.local/**', (r) => {
    const f = r.request().url().split('/').pop()!;
    if (f === 'doc.pdf') return r.fulfill({ body: bytes, contentType: 'application/pdf' });
    if (f === 'index.html')
      return r.fulfill({
        body: '<!doctype html><body style="margin:0;background:#888"></body>',
        contentType: 'text/html',
      });
    return r.fulfill({ body: readFileSync(join(pdfjs, f)), contentType: 'text/javascript' });
  });
  await page.goto('http://pdf.local/index.html');
  const { count, footers } = await page.evaluate(async (pg) => {
    // @ts-expect-error runtime import from routed URL
    const pdfjsLib = await import('http://pdf.local/pdf.mjs');
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'http://pdf.local/pdf.worker.mjs';
    const doc = await pdfjsLib.getDocument('http://pdf.local/doc.pdf').promise;
    for (const n of pg) {
      if (n > doc.numPages) continue;
      const p = await doc.getPage(n);
      const vp = p.getViewport({ scale: 1.4 });
      const c = document.createElement('canvas');
      c.width = vp.width;
      c.height = vp.height;
      c.style.display = 'block';
      c.style.marginBottom = '8px';
      document.body.appendChild(c);
      await p.render({ canvasContext: c.getContext('2d')!, viewport: vp }).promise;
    }
    const footers: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const p = await doc.getPage(n);
      const vp = p.getViewport({ scale: 1 });
      const c = document.createElement('canvas');
      c.width = vp.width;
      c.height = vp.height;
      await p.render({ canvasContext: c.getContext('2d')!, viewport: vp }).promise;
      const strip = document.createElement('canvas');
      strip.width = vp.width;
      strip.height = 60; // the page number sits about 45 pt above the bottom edge with 15 mm margins
      strip.getContext('2d')!.drawImage(c, 0, vp.height - 60, vp.width, 60, 0, 0, vp.width, 60);
      footers.push(strip.toDataURL());
    }
    return { count: doc.numPages as number, footers };
  }, pages);
  await page.screenshot({ path: SHOTS + `pdf-${name}.png`, fullPage: true });
  return { count, footers };
}

/** AUD-020: page numbers run 1..n across puzzles and the appended key (no two footers alike), and the combined PDF
 * keeps Algevia's metadata (it is no longer re-saved by a merge). */
async function expectContinuousNumbering(bytes: Buffer, footers: string[]) {
  expect(new Set(footers).size).toBe(footers.length);
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  expect(doc.getProducer()).toBe('Algevia (pdf-lib, fontkit)');
  expect(doc.getCreator()).toBe('Algevia');
}

/** Workbook Builder section `i` (0-based) — FB-04: every section has its own type and parameters. */
const wbSection = (page: Page, i = 0) => page.getByTestId('wb-section').nth(i);
async function wbSet(page: Page, i: number, label: string | RegExp, value: string) {
  await wbSection(page, i).getByRole('combobox', { name: label }).selectOption(value);
}
async function buildPdf(page: Page, name: string, button = 'Build PDF') {
  await page.getByRole('button', { name: button }).click();
  await expect(page.getByTestId('pdf-preview')).toBeVisible({ timeout: 120_000 });
  return capturePdf(page, name);
}
const pageSizes = async (bytes: Buffer) =>
  (await PDFDocument.load(bytes, { updateMetadata: false })).getPages().map((p) => [p.getWidth(), p.getHeight()]);

test('Sudoku PDF workbook with appended compact answer key', async ({ page }) => {
  await setLocal(page, { language: 'en' });
  await page.goto('./#/workbook');
  await wbSet(page, 0, 'Quantity', '5');
  await wbSection(page, 0).getByTestId('wb-per-page').selectOption('4');
  await expect(page.getByTestId('wb-key-layout')).toHaveValue('compact'); // FB-02: compact keys by default
  const bytes = await buildPdf(page, 'sudoku-9x9-4pp');
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  const { count, footers } = await renderPdf(page, bytes, 'sudoku', [1, 3]);
  expect(count).toBe(3); // 5 puzzles at 4 per page (2 pages) + the 5 compact solutions on 1 page
  await expectContinuousNumbering(bytes, footers); // the key page says "Page 3", not "Page 1"
});

test('Sudoku 1–9 per page, landscape, 0 mm margin (FB-01)', async ({ page }) => {
  await setLocal(page, { language: 'en' });
  await page.goto('./#/workbook');
  const per = wbSection(page, 0).getByTestId('wb-per-page');
  // a 9×9 Sudoku stays legible at every count from 1 to 9
  await expect(per.locator('option')).toHaveCount(9);
  expect(await per.locator('option').allTextContents()).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
  await wbSet(page, 0, 'Quantity', '10');
  await per.selectOption('9');
  await page.getByRole('combobox', { name: 'Orientation' }).selectOption('landscape');
  await page.getByTestId('wb-margin').fill('0');
  await expect(page.getByTestId('wb-margin-note')).toBeVisible();
  await page.getByTestId('wb-key-layout').selectOption('full');
  const bytes = await buildPdf(page, 'sudoku-9pp-landscape-0mm');
  const sizes = await pageSizes(bytes);
  expect(sizes.every(([w, h]) => w > h)).toBe(true); // every page landscape
  // 10 puzzles at 9 per page = 2 pages; the full-size key uses the same arrangement = 2 pages
  expect(sizes.length).toBe(4);
  await renderPdf(page, bytes, 'sudoku-9pp-landscape-0mm', [1, 3]);
});

test('crossword PDF two per page with appended keys: compact and full (AUD-020, FB-02)', async ({ page }) => {
  await setLocal(page, { language: 'en' });
  await page.goto('./#/workbook');
  await wbSet(page, 0, 'Puzzle type', 'crossword');
  await wbSet(page, 0, 'Language', 'en');
  await wbSet(page, 0, 'Difficulty', '1');
  await wbSet(page, 0, 'Quantity', '5');
  await wbSection(page, 0).getByTestId('wb-per-page').selectOption('2');
  await expect(page.getByText('Two per page:')).toBeVisible();
  const compact = await buildPdf(page, 'crossword-en-2pp');
  await expect(page.getByTestId('wb-shortfall')).toHaveCount(0);
  const { count, footers } = await renderPdf(page, compact, 'crossword-en-2pp', [1, 4]);
  // level-1 crosswords fit half a page: 5 puzzles on 3 pages, then 5 compact solution grids on 1 page
  expect(count).toBe(4);
  await expectContinuousNumbering(compact, footers);

  await page.goto('./#/workbook');
  await wbSet(page, 0, 'Puzzle type', 'crossword');
  await wbSet(page, 0, 'Language', 'en');
  await wbSet(page, 0, 'Difficulty', '1');
  await wbSet(page, 0, 'Quantity', '5');
  await wbSection(page, 0).getByTestId('wb-per-page').selectOption('2');
  await page.getByTestId('wb-key-layout').selectOption('full');
  const full = await buildPdf(page, 'crossword-en-2pp-full-key');
  expect((await pageSizes(full)).length).toBe(6); // the full key repeats the puzzle layout: 3 + 3 pages
});

// aref-ruqaa-ink: a colour font, printed with Aref Ruqaa outlines and a note on the page (R-016)
for (const font of ['noto-naskh-arabic', 'aref-ruqaa', 'aref-ruqaa-ink']) {
  test(`Arabic crossword PDF (${font}) renders shaped RTL clues`, async ({ page }) => {
    await setLocal(page, {
      language: 'ar',
      pdf: { arabicFont: font, englishFont: 'noto-sans', gridFont: 'noto-sans', clueSize: 11, titleSize: 16 },
    });
    await page.goto('./#/workbook');
    await wbSet(page, 0, 'نوع اللغز', 'crossword');
    await wbSet(page, 0, 'العدد', '1');
    await wbSection(page, 0)
      .getByTestId('wb-per-page')
      .selectOption(font === 'aref-ruqaa' ? '2' : '1'); // both layouts (AUD-020)
    await expect(page.getByTestId('pdf-ink-note')).toHaveCount(font === 'aref-ruqaa-ink' ? 1 : 0);
    const bytes = await buildPdf(page, `crossword-ar-${font}`, 'إنشاء PDF');
    const { count, footers } = await renderPdf(page, bytes, `crossword-ar-${font}`, [1, 2]);
    expect(count).toBe(2);
    await expectContinuousNumbering(bytes, footers);
  });
}

test('workbook with Sudoku, crossword and word-search sections, reordered, with a cover (FB-03, FB-04)', async ({
  page,
}) => {
  await setLocal(page, { language: 'en' });
  await page.goto('./#/workbook');
  await page.getByRole('button', { name: 'Word Search', exact: true }).click();
  await page.getByRole('button', { name: 'Crossword', exact: true }).click();
  await expect(page.getByTestId('wb-section')).toHaveCount(3);
  // move the crossword (3rd) above the word search (2nd), then remove the Sudoku section
  await wbSection(page, 2).getByRole('button', { name: 'Move section up' }).click();
  await expect(wbSection(page, 1).getByRole('combobox', { name: 'Puzzle type' })).toHaveValue('crossword');
  await wbSection(page, 0).getByRole('button', { name: 'Remove section' }).click();
  await expect(page.getByTestId('wb-section')).toHaveCount(2);
  await wbSet(page, 0, 'Language', 'en');
  await wbSection(page, 0).getByRole('spinbutton', { name: 'Custom' }).fill('2'); // any count via "Custom"
  await wbSet(page, 1, 'Language', 'en');
  await wbSection(page, 1).getByTestId('wb-ws-mode').selectOption('classic'); // the classic game still prints
  await wbSection(page, 1).getByRole('spinbutton', { name: 'Custom' }).fill('3');
  await wbSection(page, 1).getByTestId('wb-per-page').selectOption('1');
  await page.getByRole('checkbox', { name: 'Cover page with contents' }).check();
  const bytes = await buildPdf(page, 'workbook-mixed-cover');
  const { count } = await renderPdf(page, bytes, 'workbook-mixed-cover', [1, 4, 6]);
  // cover + 2 crosswords (1 per page) + 3 word searches (1 per page) + the compact keys of both on one page (D-90)
  expect(count).toBe(1 + 2 + 3 + 1);
});

test('responsive layouts (tablet and mobile)', async ({ page }) => {
  await setLocal(page, { language: 'ar' });
  for (const [w, h, name] of [
    [820, 1180, 'tablet'],
    [390, 844, 'mobile'],
  ] as const) {
    await page.setViewportSize({ width: w, height: h });
    await loadBatch(page, { category: 'C02' });
    await page.getByRole('button', { name: 'إظهار كل الإجابات' }).click();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
    await page.screenshot({ path: SHOTS + `batch-ar-${name}.png` });
  }
});

// R-018: on small phones the practice controls shown with a batch were wider than the screen — the filter field
// (Arabic: 311 px, by default 20 characters wide) and the "Display" select beside its label — so the whole page
// scrolled sideways (Arabic +3 px at 320, +43 at 280; English +32 at 280).
test('practice controls fit a small phone: no sideways page scroll at 280–360 px (R-018)', async ({ page }) => {
  const problems: string[] = [];
  for (const lang of ['ar', 'en']) {
    await page.goto('./#/dashboard');
    await page.evaluate((l) => localStorage.setItem('algevia:v2:settings', JSON.stringify({ language: l })), lang);
    for (const width of [280, 300, 320, 360])
      for (const route of ['math', 'mixed']) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`./#/${route}`);
        await page.reload();
        await page.getByRole('button', { name: /New batch|دفعة جديدة/ }).click();
        await expect(page.locator('[data-testid=exercise]').first()).toBeVisible();
        const r = await page.evaluate(() => {
          const vw = document.documentElement.clientWidth;
          // besides the page width: no control may reach past the screen edge (formulas scroll in their own box)
          const outside = [...document.querySelectorAll<HTMLElement>('main *')]
            .filter((e) => !e.closest('.math'))
            .filter((e) => {
              const b = e.getBoundingClientRect();
              return b.width > 0 && (b.right > vw + 0.5 || b.left < -0.5);
            })
            .map((e) => `${e.tagName.toLowerCase()} ${(e.closest('label')?.textContent ?? '').slice(0, 20)}`);
          return { over: document.documentElement.scrollWidth - innerWidth, outside: [...new Set(outside)] };
        });
        if (r.over > 0) problems.push(`${lang}/${width}px/#/${route}: page +${r.over}px`);
        if (r.outside.length) problems.push(`${lang}/${width}px/#/${route}: outside ${r.outside.join(', ')}`);
      }
  }
  expect(problems).toEqual([]);
});

// R-019: the list of downloads (in Settings until Release Z) sized its single grid column to the widest row, so on
// phones the page scrolled sideways (Arabic +25 px at 360, +105 at 280; English +128 at 390, +238 at 280) and in the
// two-column layout English names were squeezed to 14 px (768) or 30 px (1024). Rows wrap: name first, status and
// buttons on their own line when both do not fit.
test('the list of downloads fits phones and keeps names readable (R-019)', async ({ page }) => {
  const problems: string[] = [];
  for (const lang of ['ar', 'en']) {
    await page.goto('./#/dashboard');
    await page.evaluate((l) => localStorage.setItem('algevia:v2:settings', JSON.stringify({ language: l })), lang);
    for (const width of [280, 320, 360, 390, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('./#/offline');
      await page.reload();
      const groups = page.locator('main li > div > button[aria-expanded=false]');
      await expect(groups).toHaveCount(9); // seven domains of lessons, mathematics and computer science
      await groups.evaluateAll((els) => els.forEach((e) => (e as HTMLElement).click()));
      await expect(page.locator('main li li:has(code)')).toHaveCount(66); // 37 mathematics + 29 computer science (Releases D, J, K, O, P)
      const r = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const rows = [...document.querySelectorAll<HTMLElement>('main li li')];
        const outside = rows.filter((row) =>
          [row, ...row.querySelectorAll<HTMLElement>('*')].some((e) => {
            const b = e.getBoundingClientRect();
            return b.width > 0 && (b.right > vw + 0.5 || b.left < -0.5);
          }),
        ).length;
        const names = rows.map((row) => row.firstElementChild!.getBoundingClientRect().width);
        return { over: document.documentElement.scrollWidth - innerWidth, outside, minName: Math.min(...names) };
      });
      if (r.over > 0) problems.push(`${lang}/${width}px: page +${r.over}px`);
      if (r.outside) problems.push(`${lang}/${width}px: ${r.outside} rows reach past the screen`);
      if (r.minName < 100) problems.push(`${lang}/${width}px: a name is only ${Math.round(r.minName)} px wide`);
    }
  }
  expect(problems).toEqual([]);
});

test('direct navigation, hash routing and invalid batch import', async ({ page }) => {
  await page.goto('./#/settings');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.goto('./#/does-not-exist');
  await expect(page.getByTestId('verified-count')).toBeVisible();
  await setLocal(page, { language: 'en' });
  await page.goto('./#/math');
  await page.reload();
  await page.locator('input[type=file]').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      '{"format":"algevia-batch","schemaVersion":"2.0","exercises":[{"id":"<img src=x onerror=alert(1)>"}]}',
    ),
  });
  await expect(page.getByText(/not a valid Algevia batch/)).toBeVisible();
});

// O-09 default-off guard (CL-002): the optional cloud layer (Worker + D1, IndexedDB sync) must not exist for anyone
// who has not turned it on. A default build keeps today's CSP, creates no IndexedDB database and never calls another
// origin while practising, generating, changing settings and reloading.
test('cloud features are off by default: unchanged CSP, no IndexedDB database, no cross-origin request (O-09)', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await setLocal(page, { language: 'en' });
  await page.goto('./#/dashboard');
  await expect(page.getByTestId('verified-count')).toHaveText('100,000');
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("connect-src 'self' blob:;");
  await loadBatch(page, { category: 'C13' });
  await page.getByTestId('mode').selectOption('single');
  await page.getByRole('button', { name: 'Generate new exercise' }).click(); // in-browser generation (Web Worker)
  await expect(page.locator('code', { hasText: /^G-/ })).toBeVisible();
  await page.goto('./#/settings');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.goto('./#/typography');
  await page.reload();
  await expect(page.getByTestId('font-status-arabic')).toContainText('Font loaded');
  const databases = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
  expect(databases).toEqual([]);
  const origin = new URL(page.url()).origin;
  const crossOrigin = requests.filter((u) => /^https?:/.test(u) && new URL(u).origin !== origin);
  expect(crossOrigin).toEqual([]);
});

test.describe('practice view defects (AUD-019, AUD-010, AUD-013)', () => {
  test('AUD-019: "Generate new exercise" shows the new exercise while a filter is active', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await loadBatch(page, { category: 'C13' });
    const [, , third] = await ids(page);
    await page.getByTestId('mode').selectOption('single');
    await page.getByLabel('Filter (ID or text)').fill(third!);
    await expect(page.getByText('1 / 1')).toBeVisible();
    await page.getByRole('button', { name: 'Generate new exercise' }).click();
    // the generated exercise does not match the filter: the filter is cleared and the new exercise shown after it
    await expect(page.getByText('4 / 51')).toBeVisible();
    await expect(page.locator('code', { hasText: /^G-/ })).toBeVisible();
    await expect(page.getByLabel('Filter (ID or text)')).toHaveValue('');
    await page.getByRole('button', { name: 'Previous exercise' }).click();
    await expect(page.locator('code', { hasText: third! })).toBeVisible();
  });

  test('AUD-010: one click switches the theme in all four start states, and the icon matches', async ({ browser }) => {
    const cases = [
      { theme: 'dark', os: 'light', dark: true },
      { theme: 'light', os: 'dark', dark: false },
      { theme: 'system', os: 'dark', dark: true },
      { theme: 'system', os: 'light', dark: false },
    ] as const;
    for (const c of cases) {
      const context = await browser.newContext({ colorScheme: c.os, serviceWorkers: 'block' });
      const page = await context.newPage();
      await setLocal(page, { language: 'en', theme: c.theme });
      await page.goto('./#/dashboard');
      const html = page.locator('html');
      const toggle = page.getByRole('button', { name: 'Theme' });
      const expectState = async (dark: boolean) => {
        await expect(html, `${c.theme}/${c.os}`).toHaveClass(dark ? /\bdark\b/ : /^(?!.*\bdark\b)/);
        // the button shows what a click will switch to: the sun in dark mode, the moon in light mode
        await expect(toggle.locator(dark ? 'svg.lucide-sun' : 'svg.lucide-moon'), `${c.theme}/${c.os}`).toBeVisible();
      };
      await expectState(c.dark);
      if (c.theme === 'system') {
        // "system" follows a change of the computer's setting while the app is open
        await page.emulateMedia({ colorScheme: c.os === 'dark' ? 'light' : 'dark' });
        await expectState(!c.dark);
        await page.emulateMedia({ colorScheme: c.os });
        await expectState(c.dark);
      }
      await toggle.click();
      await expectState(!c.dark);
      await toggle.click();
      await expectState(c.dark);
      await context.close();
    }
  });

  test('AUD-013: the batch, its answers, page and mode survive navigation between pages', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await loadBatch(page, { category: 'C04', quantity: '100' });
    await page.getByLabel('Filter (ID or text)').fill('C04'); // matches all 100; a filter change returns to page 1
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByText('Page 2 of 2')).toBeVisible();
    const before = await ids(page);
    await page.getByRole('button', { name: `Show answer ${before[0]}` }).click();
    await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name: 'Home' }).click();
    await expect(page.getByTestId('verified-count')).toBeVisible();
    // the mixed-practice page has its own batch
    await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name: 'Mixed Practice' }).click();
    await expect(page.locator('[data-testid=exercise]')).toHaveCount(0);
    await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name: 'Mathematics' }).click(); // Home also links it
    await expect(page.getByText('Page 2 of 2')).toBeVisible();
    expect(await ids(page)).toEqual(before);
    await expect(page.locator('[data-testid=answer]').first()).not.toContainText('Hidden');
    await expect(page.locator('[data-testid=answer]', { hasText: 'Hidden' })).toHaveCount(49);
    await expect(page.getByLabel('Filter (ID or text)')).toHaveValue('C04');
    await expect(page.locator('select').first()).toHaveValue('C04');
  });
});

// ---------------------------------------------------------------- FB-03, FB-05–FB-09 (owner feedback, D-62)

const dbNames = (page: Page) => page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));

test.describe('learning results (FB-05–FB-09)', () => {
  test('browse records nothing; practice checks, retries and hints are recorded on this device only', async ({
    page,
  }) => {
    const requests: string[] = [];
    page.on('request', (r) => requests.push(r.url()));
    await setLocal(page, { language: 'en' });
    await loadBatch(page, { category: 'C04', quantity: '10' });
    await page.getByTestId('exercise').first().click();
    expect(await dbNames(page)).toEqual([]); // browsing (the original page) records nothing
    await page.getByRole('radio', { name: 'Practice' }).click();
    const item = page.getByTestId('practice-item').first();
    await item.locator('input').first().fill('999999');
    await item.getByTestId('check').click();
    await expect(item.getByTestId('outcome')).toHaveText(/Incorrect/);
    await item.getByTestId('retry').click();
    await item.getByTestId('hint').click();
    await expect(item.getByTestId('practice-steps')).toBeVisible();
    await item.locator('input').first().fill('abc');
    await item.getByTestId('check').click();
    await expect(item.getByRole('status')).toContainText('not numbers'); // malformed: not recorded as an attempt
    expect(await dbNames(page)).toEqual(['algevia-results']);
    await page.getByRole('radio', { name: 'Browse' }).click(); // completes the practice session
    await page.goto('./#/history');
    const row = page.getByTestId('history-row').first();
    await expect(row).toContainText('Mathematics · Practice');
    await expect(row.getByTestId('row-score')).toHaveText('0/1 · 0%');
    await row.getByRole('button').first().click();
    await expect(row.getByTestId('history-item')).toHaveCount(1);
    await expect(row.getByTestId('history-item')).toContainText('Attempt 1');
    const origin = new URL(page.url()).origin;
    expect(requests.filter((u) => /^https?:/.test(u) && new URL(u).origin !== origin)).toEqual([]);
  });

  test('test mode: hidden answers, navigation, review, submit with unanswered, summary, retake and history', async ({
    page,
  }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/math');
    await page.locator('select').first().selectOption('C01-A');
    await page.locator('select').nth(2).selectOption('10');
    await page.getByRole('radio', { name: 'Test' }).click();
    await page.getByTestId('start-test').click();
    await expect(page.getByTestId('test-nav').getByRole('button')).toHaveCount(10);
    await expect(page.getByText('Correct answer')).toHaveCount(0); // nothing revealed before submission
    await page.getByTestId('test-question').locator('input').first().fill('999999');
    await page.getByTestId('test-next').click();
    await page.getByTestId('review-test').click();
    await expect(page.getByTestId('test-review')).toContainText('Unanswered');
    await page.getByTestId('submit-test').click();
    await page.getByTestId('submit-anyway').click();
    const summary = page.getByTestId('test-summary');
    await expect(summary).toContainText('0 / 10');
    await expect(page.getByTestId('test-percent')).toHaveText('0%');
    await expect(page.getByTestId('review-item')).toHaveCount(10);
    await expect(page.getByTestId('review-item').first()).toContainText('Correct answer');
    await page.getByTestId('retake').click(); // a new session; the submitted one stays as it is
    await expect(page.getByTestId('test-question')).toBeVisible();
    await page.goto('./#/history');
    await page.getByTestId('filter-activity').selectOption('math');
    const rows = page.getByTestId('history-row');
    await expect(rows).toHaveCount(2); // the submitted test and the retake in progress
    await expect(rows.filter({ hasText: 'Completed' }).getByTestId('row-score')).toHaveText('0/10 · 0%');
    await page.goto('./#/performance');
    await expect(page.getByTestId('perf-tests')).toHaveText('1');
    await expect(page.getByTestId('perf-answered')).toHaveText('1');
    await expect(page.getByTestId('perf-unanswered')).toHaveText('9');
    await expect(page.getByTestId('perf-accuracy')).toHaveText('0%');
  });

  test('word search: find every word by dragging, completion recorded as a puzzle (not a score)', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/wordsearch');
    await page.getByTestId('ws-mode').selectOption('classic'); // 3.5.1: Hidden Password is the default game
    await page.getByRole('combobox', { name: 'Language' }).selectOption('en');
    await page.getByRole('combobox', { name: 'Difficulty' }).selectOption('hard');
    await page.getByTestId('ws-generate').click();
    const grid = page.getByTestId('ws-grid');
    await expect(grid).toBeVisible();
    const n = await page.getByTestId('ws-words').locator('li').count();
    const size = Math.sqrt(await grid.locator('[data-r]').count());
    const cell = (r: number, c: number) => grid.locator(`[data-r="${r}"][data-c="${c}"]`);
    const words = page.getByTestId('ws-words');
    for (let k = 0; k < n; k++) {
      // a wrong-direction drag may spell another listed word that shares the start letter: that word is then found
      // early, so stop once every word is found and wait for this word specifically, not for any word
      if ((await words.locator('li[data-found="false"]').count()) === 0) break;
      await page.getByRole('button', { name: 'Hint' }).click(); // marks the first letter of the next word
      const start = grid.locator('.ring-2').first();
      const r = Number(await start.getAttribute('data-r'));
      const c = Number(await start.getAttribute('data-c'));
      const word = (await words.locator('li[data-found="false"]').first().textContent()) ?? '';
      const target = words.locator('li').filter({ hasText: new RegExp(`^${word}$`) });
      const len = [...word].length;
      for (const [dr, dc] of [
        [0, 1],
        [1, 0],
        [1, 1],
        [-1, 1],
        [0, -1],
        [-1, 0],
        [1, -1],
        [-1, -1],
      ]) {
        const er = r + dr * (len - 1);
        const ec = c + dc * (len - 1);
        if (er < 0 || ec < 0 || er >= size || ec >= size) continue;
        await cell(r, c).hover();
        await page.mouse.down();
        await cell(er, ec).hover();
        await page.mouse.up();
        if ((await target.getAttribute('data-found')) === 'true') break;
      }
    }
    await expect(page.getByTestId('ws-progress')).toContainText(`${n} of ${n} words found`);
    await expect(page.getByTestId('ws-progress')).toContainText('All words found!');
    await page.goto('./#/performance');
    const ws = page.getByTestId('perf-puzzles').getByRole('row', { name: /Word Search/ });
    await expect(ws).toContainText('100%');
    await expect(page.getByTestId('perf-answered')).toHaveText('0'); // puzzles never enter mathematics accuracy
  });
});

/** A wrong but complete answer: every field of the question gets the same (wrong) number. */
async function answerWrong(item: ReturnType<Page['getByTestId']>) {
  for (const input of await item.locator('input').all()) await input.fill('999999');
  await item.getByTestId('check').click();
  await expect(item.getByTestId('outcome')).toHaveText(/Incorrect/);
}

/** The first question answered by typing. Smart Practice and the Daily Challenge draw their questions by date, so the
 * first one may ask for an option or an order, where answerWrong has nothing to fill in. */
const typedItem = (page: Page) =>
  page
    .getByTestId('practice-item')
    .filter({ has: page.locator('input:not([type=radio]):not([type=checkbox])') })
    .first();

test.describe('intelligent learning (Release A, D-63)', () => {
  test('mistake bank: an incorrect answer is listed, scheduled, re-dated, flagged and practised with its reason', async ({
    page,
  }) => {
    await setLocal(page, { language: 'en' });
    await loadBatch(page, { category: 'C04', quantity: '10' });
    await page.getByRole('radio', { name: 'Practice' }).click();
    const item = page.getByTestId('practice-item').first();
    const id = await item.getAttribute('data-id');
    await item.locator('input').first().fill('999999');
    await item.getByTestId('check').click();
    await expect(item.getByTestId('outcome')).toHaveText(/Incorrect/);
    await page.goto('./#/review'); // leaving the page completes the practice session
    await expect(page.getByTestId('rv-total')).toHaveText('1');
    await expect(page.getByTestId('rv-upcoming')).toHaveText('1'); // due tomorrow
    const entry = page.getByTestId('review-entry');
    await expect(entry).toHaveCount(1);
    await expect(entry).toContainText(id!);
    await expect(entry.getByTestId('entry-mistakes')).toHaveText('Mistakes: 1');
    await expect(entry.getByTestId('entry-due')).toHaveAttribute('data-due', 'upcoming');
    await entry.getByRole('button', { expanded: false }).click();
    const details = page.getByTestId('review-details');
    await expect(details).toContainText('999999'); // the original answer is kept
    await expect(details.getByTestId('entry-history').locator('li')).toHaveCount(1);
    await details.getByTestId('entry-today').click(); // the owner's date overrides the schedule
    await expect(page.getByTestId('rv-today')).toHaveText('1');
    await expect(details).toContainText('date set by you');
    await page.goto('./#/dashboard');
    await expect(page.getByTestId('home-due')).toHaveText('1');
    await page.getByTestId('home-review').click();
    await expect(page).toHaveURL(/#\/math/);
    const again = page.getByTestId('practice-item');
    await expect(again).toHaveCount(1);
    await expect(again).toHaveAttribute('data-id', id!);
    await expect(again.getByTestId('reason')).toHaveText('Review due today');
    await again.getByTestId('flag-review').click();
    await expect(again.getByTestId('flag-review')).toHaveAttribute('aria-pressed', 'true');
    await page.goto('./#/review');
    await page.getByTestId('review-status').selectOption('flagged');
    await expect(page.getByTestId('review-entry')).toHaveCount(1);
    await page.getByTestId('review-status').selectOption('removed');
    await expect(page.getByTestId('review-empty')).toBeVisible();
  });

  test('smart practice and daily challenge: an explained plan, practice with reasons, origin kept in history', async ({
    page,
  }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/smart');
    await expect(page.getByTestId('smart-fallback')).toBeVisible(); // no history: balanced, and it says so
    await page.getByTestId('smart-count').fill('6');
    await expect(page.getByTestId('smart-slot')).toHaveCount(6);
    await expect(page.getByTestId('smart-plan').getByTestId('reason').first()).toHaveText('Balanced selection');
    // D-90: one category is chosen with two clicks, not by unticking sixty-five; nothing ticked stands for all
    const box = page.getByTestId('smart-category');
    await expect(box.and(page.locator(':checked'))).toHaveCount(66);
    await page.getByTestId('smart-none').click();
    await expect(box.and(page.locator(':checked'))).toHaveCount(0);
    await expect(page.getByTestId('smart-slot')).toHaveCount(6);
    await page.locator('[data-testid=smart-category][data-category=C04]').check();
    const kinds = () => page.getByTestId('smart-slot').allInnerTexts();
    await expect.poll(async () => (await kinds()).every((x) => x.includes('First-Degree Equations'))).toBe(true);
    await page.getByTestId('smart-all').click();
    await expect(box.and(page.locator(':checked'))).toHaveCount(66);
    await expect(page.getByTestId('mastery-row')).toHaveCount(0); // nothing answered; all of them on request
    await page.getByTestId('mastery-all').check();
    await expect(page.getByTestId('mastery-row')).toHaveCount(66); // 37 mathematics + 29 computer science
    await expect(page.getByTestId('mastery-overall').first()).toHaveAttribute('data-level', 'none');
    await page.getByTestId('smart-start').click();
    await expect(page).toHaveURL(/#\/math/);
    const items = page.getByTestId('practice-item');
    await expect(items).toHaveCount(6);
    await expect(items.getByTestId('reason')).toHaveCount(6);
    await answerWrong(typedItem(page));
    await page.goto('./#/history');
    await expect(page.getByTestId('history-row').first().getByTestId('row-origin')).toHaveText('Smart Practice');
    await page.goto('./#/dashboard');
    await expect(page.getByTestId('home-daily')).toHaveAttribute('data-state', 'notStarted');
    await page.getByTestId('home-daily-start').click();
    await expect(page).toHaveURL(/#\/math/);
    await expect(page.getByTestId('practice-item')).toHaveCount(5);
    await expect(page.getByTestId('practice-item').getByTestId('reason').first()).toHaveText('Daily Challenge');
    await answerWrong(typedItem(page));
    await page.goto('./#/dashboard');
    await expect(page.getByTestId('home-daily')).toHaveAttribute('data-state', 'started');
    await expect(page.getByTestId('home-daily')).toHaveText('Answered: 1 of 5');
    // goals are off until the owner turns them on
    await page.getByTestId('home-goals-edit').click();
    await page.getByTestId('goals-enabled').check();
    await expect(page.getByTestId('home-goals')).toContainText('Questions today: 2 / 10');
  });

  test('Arabic: the new pages are fully translated and fit a phone', async ({ page }) => {
    await setLocal(page, { language: 'ar' });
    await page.setViewportSize({ width: 360, height: 800 });
    for (const r of ['dashboard', 'smart', 'review']) {
      await page.goto(`./#/${r}`);
      await expect(page.locator('main h1')).toBeVisible();
      await page.waitForTimeout(300);
      const text = await page.locator('main').innerText();
      // ids, digits and the Latin letters of category names (e.g. 2×2) are allowed; English words are not
      expect(text.match(/\b(?!LTR|RTL|ID|SQL|C\d|CS\d)[A-Za-z]{3,}\b/g) ?? [], r).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), r).toBeLessThanOrEqual(0);
    }
  });
});

test.describe('tests, confidence, workspace and insights (Release B, D-63)', () => {
  test('speed drill: a timed test with marks and confidence is submitted by the clock and reported', async ({
    page,
  }) => {
    await page.clock.install();
    await setLocal(page, { language: 'en' });
    await page.goto('./#/math');
    await page.locator('select').first().selectOption('C04');
    await page.getByRole('radio', { name: 'Test' }).click();
    await page.getByTestId('test-kind').selectOption('speed');
    await expect(page.getByTestId('test-time-limit')).toHaveValue('5'); // a speed drill is timed by default
    await page.getByTestId('speed-qty').fill('3');
    await page.getByTestId('start-test').click();
    await expect(page.getByTestId('test-nav').getByRole('button')).toHaveCount(3);
    await expect(page.getByTestId('test-timer')).toContainText('Time left');
    const q = page.getByTestId('test-question');
    await q.getByTestId('confidence-sure').click();
    await expect(q.getByTestId('confidence-sure')).toHaveAttribute('aria-pressed', 'true');
    await q.getByTestId('mark-question').click();
    await expect(q.getByTestId('mark-question')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('test-nav').getByRole('button').first()).toHaveAttribute('data-marked', 'true');
    await q.locator('input').first().fill('999999');
    await page.getByTestId('review-test').click();
    await expect(page.getByTestId('review-marked')).toHaveCount(1);
    await page.clock.fastForward('06:00'); // past the 5-minute limit: the held answers are submitted
    await expect(page.getByTestId('time-up')).toBeVisible();
    await expect(page.getByTestId('test-kind-label')).toHaveText('Speed drill · 5 min');
    await expect(page.getByTestId('test-pace')).toBeVisible();
    await expect(page.getByTestId('test-confidence')).toHaveText('Sure: 0 of 1 correct');
    await expect(page.getByTestId('test-summary')).toContainText('0 / 3');
    await page.goto('./#/performance');
    await expect(page.getByTestId('ins-tests')).toContainText('Speed drill');
    await expect(page.getByTestId('calib-sure')).toContainText('0%');
    await expect(page.getByTestId('ins-map-row')).toHaveCount(1); // only the category that was answered
    await page.getByTestId('ins-map-all').check();
    await expect(page.getByTestId('ins-map-row')).toHaveCount(66); // 37 mathematics + 29 computer science
  });

  test('diagnostic test: two questions per category and a placement for each', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/math');
    await page.locator('select').first().selectOption('C01-A');
    await page.getByRole('radio', { name: 'Test' }).click();
    await page.getByTestId('test-kind').selectOption('diagnostic');
    await expect(page.getByTestId('test-kind-help')).toContainText('levels 2 and 4');
    await page.getByTestId('start-test').click();
    await expect(page.getByTestId('test-nav').getByRole('button')).toHaveCount(2);
    await page.getByTestId('review-test').click();
    await page.getByTestId('submit-test').click();
    await page.getByTestId('submit-anyway').click();
    const row = page.getByTestId('diagnostic-row');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('Not placed yet');
    await expect(row).toContainText('L1');
  });

  test('workspace: collect, note, practise a collection, save and start a template, export and delete', async ({
    page,
  }) => {
    await setLocal(page, { language: 'en' });
    await loadBatch(page, { category: 'C04', quantity: '10' });
    await page.getByRole('radio', { name: 'Practice' }).click();
    const item = page.getByTestId('practice-item').first();
    const id = await item.getAttribute('data-id');
    await item.getByTestId('add-to-collection').click();
    await item.getByTestId('new-collection-name').fill('Drill');
    await item.getByTestId('new-collection').click();
    await expect(item.getByText('Added.')).toBeVisible();
    await item.getByTestId('confidence-unsure').click();
    await answerWrong(item);
    await item.getByTestId('note-toggle').click();
    await item.getByTestId('note-text').fill('Check the sign first');
    await item.getByTestId('note-save').click();
    await expect(item.getByText('Saved.')).toBeVisible();

    await page.goto('./#/workspace');
    const col = page.getByTestId('collection');
    await expect(col).toHaveCount(1);
    await expect(col).toContainText('Drill');
    await expect(col).toContainText('1 / 150 exercises');
    await expect(page.getByTestId('note')).toContainText('Check the sign first');
    // the note is named after its exercise; the reference beside it says the category and opens the exercise
    await expect(page.getByTestId('note').getByRole('heading')).toHaveText(id!);
    await expect(page.getByTestId('note-ref')).toHaveText('First-Degree Equations');
    await expect(page.getByTestId('note-ref')).toHaveAccessibleName(new RegExp(id!));
    await col.getByTestId('collection-practice').click();
    await expect(page).toHaveURL(/#\/math/);
    await expect(page.getByTestId('practice-item')).toHaveCount(1);
    await expect(page.getByTestId('practice-item')).toHaveAttribute('data-id', id!);
    await answerWrong(page.getByTestId('practice-item').first());
    await page.goto('./#/history');
    await expect(page.getByTestId('history-row').first().getByTestId('row-origin')).toHaveText('Collection');

    await page.goto('./#/math');
    await page.getByRole('radio', { name: 'Test' }).click();
    await page.getByTestId('test-kind').selectOption('diagnostic');
    await page.getByTestId('template-name').fill('Check-up');
    await page.getByTestId('template-save').click();
    await expect(page.getByText('Template saved.')).toBeVisible();
    await page.goto('./#/workspace');
    await expect(page.getByTestId('ws-templates')).toContainText('Check-up');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('ws-export').click()]);
    const exported = JSON.parse(readFileSync(await download.path(), 'utf8')) as {
      format: string;
      items: { kind: string }[];
    };
    expect(exported.format).toBe('algevia-workspace');
    expect(exported.items.map((i) => i.kind).sort()).toEqual(
      expect.arrayContaining(['collection', 'note', 'test-template']),
    );
    await page.getByTestId('ws-template-start').click();
    await expect(page).toHaveURL(/#\/math/);
    await expect(page.getByTestId('test-nav').getByRole('button')).toHaveCount(2);

    await page.goto('./#/workspace');
    await page.getByTestId('collection-name').click();
    await page.getByTestId('collection-delete').click();
    await page.getByTestId('collection-delete-confirm').click();
    await expect(page.getByTestId('collection')).toHaveCount(0);
    await page.goto('./#/performance');
    await expect(page.getByTestId('calib-unsure')).toContainText('0%');
  });

  test('Arabic: My Workspace and the test set-up are translated and fit a phone', async ({ page }) => {
    await setLocal(page, { language: 'ar' });
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('./#/workspace');
    await expect(page.locator('main h1')).toHaveText('مساحة عملي');
    await page.waitForTimeout(300);
    const text = await page.locator('main').innerText();
    expect(text.match(/\b(?!LTR|RTL|ID|JSON|C\d)[A-Za-z]{3,}\b/g) ?? []).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.goto('./#/math');
    await page.getByRole('radio', { name: 'اختبار' }).click();
    await expect(page.getByTestId('test-kind')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
});

// ---------------------------------------------------------------- Algevia 3.0 Release C (D-65)

/** The published answer of an extension exercise, read from the dataset files the app serves. */
const publishedAnswer = (page: Page, id: string) =>
  page.evaluate(async (id) => {
    const root = await (await fetch('data/mathematics-ext/manifest.json')).json();
    const c = root.categories.find((x: { id: string }) => x.id === id.split('-L')[0]);
    const man = await (await fetch(`data/${c.manifest}`)).json();
    const f = man.files.find((x: { firstId: string; lastId: string }) => x.firstId <= id && id <= x.lastId);
    const doc = await (await fetch(`data/${c.manifest.replace('manifest.json', '')}${f.path}`)).json();
    return doc.exercises.find((e: { id: string }) => e.id === id).answer.value as { value?: number; values?: number[] };
  }, id);

test.describe('new verified mathematics (Release C, D-65)', () => {
  test('published eigenvalue exercises load from the extension dataset and are assessed exactly', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await loadBatch(page, { category: 'C19', quantity: '10' });
    const first = page.getByTestId('exercise').first();
    expect(await first.getAttribute('data-id')).toMatch(/^C19-L[1-5]-\d{6}$/);
    await expect(first.locator('.katex').first()).toBeVisible();
    await page.getByRole('radio', { name: 'Practice' }).click();
    const item = page.getByTestId('practice-item').first();
    const id = (await item.getAttribute('data-id'))!;
    const { values } = await publishedAnswer(page, id);
    const inputs = item.getByTestId('answer-form').locator('input');
    await expect(inputs).toHaveCount(values!.length);
    for (const [i, v] of values!.entries()) await inputs.nth(i).fill(String(v));
    await item.getByTestId('check').click();
    await expect(item.getByTestId('outcome')).toHaveText(/Correct/);
  });

  test('one-value answers (modular arithmetic), Arabic RTL with Arabic-Indic digits', async ({ page }) => {
    await setLocal(page, { language: 'ar' });
    await loadBatch(page, { category: 'C16', quantity: '10' });
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('select').first().locator('option:checked')).toContainText('الحساب المعياري');
    await page.getByRole('radio', { name: 'تدريب' }).click();
    const item = page.getByTestId('practice-item').first();
    const { value } = await publishedAnswer(page, (await item.getAttribute('data-id'))!);
    const arabic = String(value).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
    await item.getByTestId('answer-form').locator('input').fill(arabic);
    await item.getByTestId('check').click();
    await expect(item.getByTestId('outcome')).toHaveAttribute('data-outcome', 'correct');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test('generation options (AUD-014): a chosen subcategory and matrix size; impossible options say so', async ({
    page,
  }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/math');
    await page.reload();
    await page.locator('select').first().selectOption('C07');
    await page.locator('select').nth(1).selectOption('mixed'); // 2×2 to 4×4 systems: the size option is offered
    await page.locator('select').nth(2).selectOption('10');
    await page.getByLabel('Source').selectOption('generate');
    await page.getByTestId('gen-options').locator('summary').click();
    await page.getByTestId('gen-dimension').selectOption('4');
    await page.getByTestId('gen-subcategory').selectOption('gauss_jordan_4x4');
    await expect(page.getByTestId('gen-active')).toContainText('2 active');
    await page.getByRole('button', { name: 'New batch' }).click();
    await expect(page.getByTestId('exercise')).toHaveCount(10);
    await page.getByLabel('Filter (ID or text)').fill('gauss_jordan_4x4');
    await expect(page.getByTestId('exercise')).toHaveCount(10); // every exercise has the chosen subcategory
    await page.getByLabel('Filter (ID or text)').fill('');
    await page.getByTestId('gen-min').fill('5');
    await page.getByTestId('gen-max').fill('4');
    // impossible options are named before anything is generated (Release O, D-77)
    await expect(page.getByTestId('gen-problem')).toBeVisible();
    await page.getByRole('button', { name: 'New batch' }).click();
    await expect(page.getByTestId('gen-problem')).toBeVisible();
    await expect(page.getByTestId('exercise')).toHaveCount(10); // the previous batch is kept, nothing new generated
    await page.getByTestId('gen-reset').click();
    await expect(page.getByTestId('gen-active')).toHaveCount(0);
  });
});

// ---------------------------------------------------------------- Algevia 3.0 Release D (D-66)

/** The published answer of a Computer Science exercise, read from the dataset files the app serves. */
const publishedCsAnswer = (page: Page, id: string) =>
  page.evaluate(async (id) => {
    // CS01–CS09 are in cs/ (1.0.0), CS10–CS16 in cs-11/ (1.1.0, Release K), CS17–CS29 in cs-12/ (1.2.0, Release P)
    const n = Number(id.slice(2, 4));
    const root = await (
      await fetch(n >= 17 ? 'data/cs-12/manifest.json' : n >= 10 ? 'data/cs-11/manifest.json' : 'data/cs/manifest.json')
    ).json();
    const c = root.categories.find((x: { id: string }) => x.id === id.split('-L')[0]);
    const man = await (await fetch(`data/${c.manifest}`)).json();
    const f = man.files.find((x: { firstId: string; lastId: string }) => x.firstId <= id && id <= x.lastId);
    const doc = await (await fetch(`data/${c.manifest.replace('manifest.json', '')}${f.path}`)).json();
    return doc.exercises.find((e: { id: string }) => e.id === id).answer.value as {
      value?: number;
      sequence?: number[];
      form?: { t: 'choice'; k: number; options: unknown[] };
    };
  }, id);

async function loadCs(page: Page, category: string) {
  await page.goto('./#/cs');
  await page.reload();
  await page.locator('select').first().selectOption(category);
  await page.locator('select').nth(2).selectOption('10');
  await page.getByRole('button', { name: /New batch|دفعة جديدة/ }).click();
  await expect(page.getByTestId('exercise').first()).toBeVisible();
}

test.describe('Computer Science (Release D, D-66)', () => {
  test('its own page and categories; ordered answers are assessed exactly; mathematics lists no CS', async ({
    page,
  }) => {
    await setLocal(page, { language: 'en' });
    await loadCs(page, 'CS04');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Computer Science');
    await expect(page.locator('select').first().locator('option')).toHaveCount(29); // CS01–CS29 (Releases D, K, P)
    expect(await page.getByTestId('exercise').first().getAttribute('data-id')).toMatch(/^CS04-L[1-5]-\d{6}$/);
    await expect(page.getByTestId('exercise').first().locator('.katex').first()).toBeVisible();
    await page.getByRole('radio', { name: 'Practice' }).click();
    const item = page.getByTestId('practice-item').first();
    const ans = await publishedCsAnswer(page, (await item.getAttribute('data-id'))!);
    const inputs = item.getByTestId('answer-form').locator('input');
    const expected = ans.sequence ?? [ans.value!];
    await expect(inputs).toHaveCount(expected.length);
    for (const [i, v] of expected.entries()) await inputs.nth(i).fill(String(v));
    await item.getByTestId('check').click();
    await expect(item.getByTestId('outcome')).toHaveAttribute('data-outcome', 'correct');
    await page.goto('./#/math');
    await expect(page.locator('select').first().locator('option[value^="CS"]')).toHaveCount(0);
    await expect(page.locator('select').first().locator('option')).toHaveCount(37);
  });

  test('Arabic RTL: an IPv4 answer is four fields; code and tables render without overflow', async ({ page }) => {
    await setLocal(page, { language: 'ar' });
    await loadCs(page, 'CS07');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('علوم الحاسوب');
    await page.getByRole('radio', { name: 'تدريب' }).click();
    const item = page.getByTestId('practice-item').first();
    const ans = await publishedCsAnswer(page, (await item.getAttribute('data-id'))!);
    const expected = ans.sequence ?? [ans.value!];
    const inputs = item.getByTestId('answer-form').locator('input');
    await expect(inputs).toHaveCount(expected.length);
    for (const [i, v] of expected.entries()) await inputs.nth(i).fill(String(v));
    await item.getByTestId('check').click();
    await expect(item.getByTestId('outcome')).toHaveAttribute('data-outcome', 'correct');
    await loadCs(page, 'CS03');
    await expect(page.getByTestId('exercise').first().locator('.katex').first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});

// ---------------------------------------------------------------- Algevia 3.1 Release K (D-73)

test.describe('Computer Science 1.1.0 (Release K, D-73)', () => {
  test('a multiple-choice question: a wrong option is incorrect, the published one is correct', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/cs');
    await page.reload();
    await page.locator('select').first().selectOption('CS11');
    await page.locator('select').nth(1).selectOption('4');
    await page.locator('select').nth(2).selectOption('10');
    await page.getByRole('button', { name: 'New batch' }).click();
    await expect(page.getByTestId('exercise').first()).toBeVisible();
    await page.getByRole('radio', { name: 'Practice' }).click();
    const item = page.getByTestId('practice-item').first();
    const id = (await item.getAttribute('data-id'))!;
    expect(id).toMatch(/^CS11-L4-\d{6}$/);
    const ans = await publishedCsAnswer(page, id);
    expect(ans.form?.t).toBe('choice');
    const group = item.getByRole('radiogroup', { name: 'Choose one' });
    await expect(group.getByRole('radio')).toHaveCount(ans.form!.options.length);
    await group
      .getByRole('radio')
      .nth((ans.form!.k + 1) % ans.form!.options.length)
      .check();
    await item.getByTestId('check').click();
    await expect(item.getByTestId('outcome')).toHaveAttribute('data-outcome', 'incorrect');
    await group.getByRole('radio').nth(ans.form!.k).check();
    await item.getByTestId('check').click();
    await expect(item.getByTestId('outcome')).toHaveAttribute('data-outcome', 'correct');
  });

  test('the SQL sandbox runs the exercise query locally, read-only, one SELECT, with a time limit', async ({
    page,
  }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/cs');
    await page.reload();
    await page.locator('select').first().selectOption('CS10');
    await page.locator('select').nth(1).selectOption('1');
    await page.getByRole('combobox', { name: 'Display' }).selectOption('single');
    await page.getByRole('button', { name: 'New batch' }).click();
    const box = page.getByTestId('sql-sandbox');
    await box.locator('summary').click();
    const input = box.getByTestId('sql-input');
    await expect(input).toHaveValue(/^SELECT/);
    const result = box.getByTestId('sql-result');
    await box.getByTestId('sql-run').click();
    await expect(result).toContainText(/Result: \d+ row\(s\)/);
    await input.fill('DELETE FROM emp');
    await box.getByTestId('sql-run').click();
    await expect(result).toHaveText('Only SELECT queries (optionally starting with WITH) can run here.');
    await input.fill('WITH x AS (SELECT 1) DELETE FROM emp');
    await box.getByTestId('sql-run').click();
    await expect(result).toContainText('The sandbox is read-only');
    await input.fill('SELECT 1; SELECT 2');
    await box.getByTestId('sql-run').click();
    await expect(result).toHaveText('Run one statement at a time.');
    await input.fill('WITH RECURSIVE r(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM r) SELECT count(*) FROM r');
    await box.getByTestId('sql-run').click();
    await expect(result).toHaveText('Stopped after 3 s.', { timeout: 8000 });
    await input.fill('SELECT COUNT(*) AS n FROM emp');
    await box.getByTestId('sql-run').click();
    await expect(result).toContainText('Result: 1 row(s)');
  });
});

// ---------------------------------------------------------------- Algevia 3.5 Release P (D-78)

type CsForm =
  | { t: 'multi'; ks: number[] }
  | { t: 'match'; map: number[] }
  | { t: 'order'; order: number[] }
  | { t: 'table'; cells: ({ g: string } | { a: { t: 'num'; c: string[] } | { t: 'tok'; v: string } })[][] }
  | { t: 'rows' };

/** The published records of CS 1.2.0 with these ids (answer form and data), read from the files the app serves. */
const publishedCs12 = (page: Page, ids: string[]) =>
  page.evaluate(async (ids) => {
    const root = await (await fetch('data/cs-12/manifest.json')).json();
    const out: Record<string, { form: unknown; data: Record<string, unknown> }> = {};
    for (const id of ids) {
      const c = root.categories.find((x: { id: string }) => x.id === id.split('-L')[0]);
      const man = await (await fetch(`data/${c.manifest}`)).json();
      const f = man.files.find((x: { firstId: string; lastId: string }) => x.firstId <= id && id <= x.lastId);
      const doc = await (await fetch(`data/${c.manifest.replace('manifest.json', '')}${f.path}`)).json();
      const e = doc.exercises.find((x: { id: string }) => x.id === id);
      out[id] = { form: e.answer.value.form, data: e.data };
    }
    return out;
  }, ids);

/** Load a practice batch of 10 and return the first item whose published answer has the wanted form. */
async function practiceItemWith(page: Page, category: string, level: string, form: CsForm['t']) {
  await page.goto('./#/cs');
  await page.reload();
  await page.locator('select').first().selectOption(category);
  await page.locator('select').nth(1).selectOption(level);
  await page.locator('select').nth(2).selectOption('10');
  await page.getByRole('button', { name: /New batch|دفعة جديدة/ }).click();
  await expect(page.getByTestId('exercise').first()).toBeVisible();
  await page.getByRole('radio', { name: /^(Practice|تدريب)$/ }).click();
  const items = page.getByTestId('practice-item');
  await expect(items).toHaveCount(10);
  const ids = await items.evaluateAll((els) => els.map((e) => e.getAttribute('data-id')!));
  const recs = await publishedCs12(page, ids);
  const i = ids.findIndex((id) => (recs[id].form as CsForm | undefined)?.t === form);
  expect(i, `${category} L${level}: no ${form} answer in the batch`).toBeGreaterThanOrEqual(0);
  return { item: items.nth(i), id: ids[i], form: recs[ids[i]].form as CsForm, data: recs[ids[i]].data };
}

test.describe('Computer Science 1.2.0 (Release P, D-78)', () => {
  test('multiple selection, matching and ordering: a wrong answer is incorrect, the published one correct', async ({
    page,
  }) => {
    await setLocal(page, { language: 'en' });
    // multiple selection (CS18 L1 implied dependencies)
    {
      const { item, id, form } = await practiceItemWith(page, 'CS18', '1', 'multi');
      const ks = (form as Extract<CsForm, { t: 'multi' }>).ks;
      const boxes = item.getByTestId(`ans-${id}-multi`).getByRole('checkbox');
      await boxes.nth(ks[0]).check();
      if (ks.length === 1) await boxes.nth(ks[0] === 0 ? 1 : 0).check();
      await item.getByTestId('check').click();
      await expect(item.getByTestId('outcome')).toHaveAttribute('data-outcome', 'incorrect');
      const n = await boxes.count();
      for (let k = 0; k < n; k++) await boxes.nth(k).setChecked(ks.includes(k));
      await item.getByTestId('check').click();
      await expect(item.getByTestId('outcome')).toHaveAttribute('data-outcome', 'correct');
    }
    // matching (CS21 L1 events → transitions)
    {
      const { item, id, form } = await practiceItemWith(page, 'CS21', '1', 'match');
      const map = (form as Extract<CsForm, { t: 'match' }>).map;
      for (const [i, k] of map.entries()) await item.getByTestId(`ans-${id}-match-${i}`).selectOption(String(k));
      await item.getByTestId('check').click();
      await expect(item.getByTestId('outcome')).toHaveAttribute('data-outcome', 'correct');
    }
    // ordering with the move buttons (CS20 L1 BFS order); the graph is drawn under the question
    {
      const { item, id, form } = await practiceItemWith(page, 'CS20', '1', 'order');
      await expect(item.getByTestId('question-diagram')).toBeVisible();
      const order = (form as Extract<CsForm, { t: 'order' }>).order;
      const shown = () =>
        item
          .getByTestId(`ans-${id}-order-item`)
          .evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-item'))));
      for (let j = 0; j < order.length; j++) {
        let p = (await shown()).indexOf(order[j]);
        while (p > j) await item.getByTestId(`ans-${id}-order-up-${p--}`).click();
      }
      expect(await shown()).toEqual(order);
      await item.getByTestId('check').click();
      await expect(item.getByTestId('outcome')).toHaveAttribute('data-outcome', 'correct');
    }
  });

  test('SQL lab: a written query is run locally and assessed by its result', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    const { item, id, data, form } = await practiceItemWith(page, 'CS19', '1', 'rows');
    const table = (data.tables as { name: string }[])[0].name;
    const cols = (form as unknown as { cols: number }).cols;
    const lab = item.getByTestId(`ans-${id}-sql`);
    const query = lab.getByTestId(`ans-${id}-sql-query`);
    // a SELECT with one column too many: run, then the difference is named
    await query.fill(`SELECT ${Array.from({ length: cols + 1 }, (_, i) => i).join(', ')} FROM ${table}`);
    await lab.getByTestId(`ans-${id}-sql-run`).click();
    await expect(lab).toContainText(/Your result: \d+ row\(s\)/); // the worker has answered
    await item.getByTestId('check').click();
    await expect(item.getByTestId('outcome')).toHaveAttribute('data-outcome', 'incorrect');
    await expect(lab.getByTestId(`ans-${id}-sql-diff`)).toHaveAttribute('data-reason', 'columns');
    // a statement that is not a SELECT never runs
    await query.fill('DELETE FROM emp');
    await lab.getByTestId(`ans-${id}-sql-run`).click();
    await expect(lab.getByTestId(`ans-${id}-sql-error`)).toBeVisible();
    // the reference query of the record gives the expected rows
    await query.fill(String(data.ref));
    await lab.getByTestId(`ans-${id}-sql-run`).click();
    await expect(lab).toContainText(/Your result: \d+ row\(s\)/); // the worker has answered
    await item.getByTestId('check').click();
    await expect(item.getByTestId('outcome')).toHaveAttribute('data-outcome', 'correct');
  });

  test('SQL lab: a slow engine download is waited for; the 3 s limit counts only the query', async ({ page }) => {
    // the WebAssembly file arrives after 4.5 s (an uncached first use on a slow line took 3.1 s live): the query must
    // still run, because the time limit starts when the engine is ready
    let delayed = 0;
    await page.context().route('**/*.wasm', async (route) => {
      delayed++;
      await new Promise((r) => setTimeout(r, 4500));
      await route.continue();
    });
    await setLocal(page, { language: 'en' });
    const { item, id, data } = await practiceItemWith(page, 'CS19', '2', 'rows');
    const lab = item.getByTestId(`ans-${id}-sql`);
    await lab.getByTestId(`ans-${id}-sql-query`).fill(String(data.ref));
    await lab.getByTestId(`ans-${id}-sql-run`).click();
    await expect(lab).toContainText(/Your result: \d+ row\(s\)/, { timeout: 15_000 });
    await expect(lab.getByTestId(`ans-${id}-sql-error`)).toHaveCount(0);
    expect(delayed).toBeGreaterThan(0); // the download really was slow
    await item.getByTestId('check').click();
    await expect(item.getByTestId('outcome')).toHaveAttribute('data-outcome', 'correct');
  });

  test('Arabic RTL: a table answer (Banker’s Need) is assessed; diagrams and tables fit the page', async ({ page }) => {
    await setLocal(page, { language: 'ar' });
    const { item, id, form } = await practiceItemWith(page, 'CS22', '4', 'table');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const cells = (form as Extract<CsForm, { t: 'table' }>).cells.flat().flatMap((c) => ('a' in c ? [c.a] : []));
    const inputs = item.getByTestId(`ans-${id}-table`).locator('input');
    await expect(inputs).toHaveCount(cells.length);
    for (const [j, a] of cells.entries()) await inputs.nth(j).fill(a.t === 'num' ? a.c[0] : a.v);
    await item.getByTestId('check').click();
    await expect(item.getByTestId('outcome')).toHaveAttribute('data-outcome', 'correct');
    await practiceItemWith(page, 'CS25', '3', 'table');
    await expect(page.getByTestId('question-diagram').first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});

// ---------------------------------------------------------------- Algevia 3.0 Release E (D-67)

test.describe('graphing and visualisation (Release E, D-67)', () => {
  test('functions: plotted from the safe parser, roots found, code is refused with a message', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/viz');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Graphing & Visualisation');
    await page.getByTestId('fn-f').fill('x^2 - 4');
    await page.getByTestId('fn-g').fill('');
    await expect(page.getByTestId('fn-facts')).toContainText('Roots of f: −2;  2');
    await expect(page.getByTestId('plot').locator('path[stroke="rgb(var(--viz-1))"]').first()).toBeVisible();
    await page.getByTestId('fn-g').fill('alert(1)');
    await expect(page.getByTestId('fn-g-error')).toHaveText('Unknown name “alert” at position 1.');
    await page.getByTestId('fn-g').fill('a x');
    await expect(page.getByTestId('param-a')).toBeVisible(); // a parameter gets a slider
    await expect(page.getByTestId('fn-facts')).toContainText('Intersections of f and g');
  });

  test('functions: a rounded value is marked, an exact one is not; examples open their own window', async ({
    page,
  }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/viz');
    const facts = page.getByTestId('fn-facts');
    await expect(facts).toContainText('Roots of f: ≈ −1.41421;  ≈ 1.41421'); // x² − 2
    await expect(facts).toContainText('y-intercept of f: (0, −2)');
    await page.getByRole('button', { name: 'Two lines' }).click();
    await expect(facts).toContainText('Intersections of f and g: (2, 1)'); // 2x − 3 = −x/2 + 2
    await page.getByRole('button', { name: 'Which grows fastest?' }).click();
    await expect(facts).toContainText('Intersections of g and h: (2, 4);  (4, 16)'); // x² = 2^x
    await expect(page.getByLabel('y to')).toHaveValue('70');
    await expect(page.getByTestId('plot')).toHaveAttribute(
      'aria-label',
      /^Graphs: f\(x\) = x\*ln\(x\)\/ln\(2\); g\(x\) = x\^2/,
    );
    await page.reload(); // the address names the example
    await expect(page.getByLabel('y to')).toHaveValue('70');
  });

  test('calculus: Simpson is exact for x², the tangent slope is the symbolic derivative', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/labs?l=calculus');
    await page.getByTestId('calc-f').fill('x^3');
    await page.getByTestId('calc-x0').fill('2');
    await expect(page.getByTestId('calc-slope')).toContainText('12');
    const integral = page.getByRole('tab', { name: 'Definite integral' });
    await integral.click();
    await expect(integral).toHaveAttribute('aria-selected', 'true'); // until then the field is that of the tangent
    await page.getByTestId('calc-f').fill('x^2');
    await page.getByTestId('int-a').fill('0');
    await page.getByTestId('int-b').fill('3');
    await page.getByTestId('int-n').fill('2');
    await page.getByTestId('int-rule').selectOption('simpson');
    await expect(page.getByTestId('integral-approx')).toContainText(': ≈ 9');
    await expect(page.getByTestId('integral-ref')).toContainText(': ≈ 9');
  });

  test('probability, linear algebra and discrete tools give exact results', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/labs?l=probability');
    await expect(page.getByTestId('prob-event')).toContainText('≈0.27778'); // P(two dice ≥ 9) = 5/18
    await page.goto('./#/labs?l=linear-algebra&p=plane');
    await expect(page.getByTestId('lin-eigen')).toContainText('λ1=3');
    await page.goto('./#/labs?l=digital-logic');
    await expect(page.getByTestId('minterms')).toContainText('F = 1 in 2 of 4 rows');
    await page.goto('./#/labs?l=automata');
    await expect(page.getByTestId('dfa-result')).toContainText('Accepted');
    await page.getByTestId('dfa-w').fill('abba');
    await expect(page.getByTestId('dfa-result')).toContainText('Rejected');
  });

  test('Arabic: the old addresses lead to the laboratories, the plane stays left-to-right, nothing overflows a phone', async ({
    page,
  }) => {
    await setLocal(page, { language: 'ar' });
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('./#/viz?t=functions');
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toHaveText('الرسوم البيانية والتمثيل');
    await expect(page.getByTestId('plot').locator('..')).toHaveAttribute('dir', 'ltr');
    await expect(page.getByTestId('drawings').getByRole('link')).toHaveCount(13);
    for (const [old, name, now] of [
      ['calculus', 'التفاضل والتكامل', '#/labs?l=calculus&p=derivative'],
      ['linear', 'الجبر الخطي', '#/labs?l=linear-algebra&p=plane'],
      ['vectors', 'الجبر الخطي', '#/labs?l=linear-algebra&p=space'],
      ['probability', 'الاحتمالات', '#/labs?l=probability&p=dice'],
      ['discrete', 'المنطق الرقمي', '#/labs?l=digital-logic&p=circuit'],
    ]) {
      await page.goto('./#/typography');
      await expect(page.getByTestId('plot')).toHaveCount(0);
      await page.goto(`./#/viz?t=${old}`);
      await expect(page.getByTestId('lab-view'), old).toBeVisible();
      await expect(heading).toHaveText(name);
      expect(await page.evaluate(() => location.hash)).toBe(now);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), old).toBeLessThanOrEqual(0);
      await page.goBack(); // the old address is no step of its own
      await expect(page.getByTestId('lab-view')).toHaveCount(0);
      expect(await page.evaluate(() => location.hash)).toBe('#/typography');
    }
  });
});

test.describe('logic puzzles (Release F, D-68)', () => {
  test('an identity link reproduces the puzzle; keyboard input, check, hints to completion; recorded in History', async ({
    page,
  }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/logic?k=futoshiki&l=1&s=e2e');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Logic Puzzles');
    await expect(page.getByRole('tab', { name: 'Inequality grid' })).toHaveAttribute('aria-selected', 'true');
    const id = page.getByTestId('logic-id');
    await expect(id).toHaveText(/^FUT-L1-[0-9A-F]{8}$/);
    const first = await id.textContent();
    await page.reload();
    await expect(id).toHaveText(first!); // same kind, level and seed → the same puzzle
    const play = page.getByTestId('logic-play');
    const empty = play.locator('[data-cell]:not(.font-bold)').first();
    await empty.click();
    await page.keyboard.press('9'); // out of range for a 4×4 grid: ignored
    await expect(empty).toHaveText('');
    await page.keyboard.press('1');
    await expect(empty).toHaveText('1');
    await page.keyboard.press('Backspace');
    await expect(empty).toHaveText('');
    await page.getByTestId('logic-check').click();
    await expect(page.getByTestId('logic-status')).toContainText('0 incorrect');
    // a hint names a place, then the reason, then the value: at most three clicks for each cell (Release Y, F10)
    for (let k = 0; k < 48 && !(await page.getByTestId('logic-status').textContent())!.includes('Solved'); k++)
      await page.getByTestId('logic-hint').click();
    await expect(page.getByTestId('logic-status')).toContainText('Solved — every rule holds.');
    await expect(page.getByTestId('logic-hint')).toBeDisabled();
    await page.goto('./#/history');
    const row = page.getByTestId('history-row').first();
    await expect(row).toContainText('Inequality grid');
    await expect(row.getByTestId('row-status')).toHaveText('Solved with help');
    await row.getByRole('button').first().click();
    await page.getByTestId('rebuild-puzzle').click();
    await page.getByRole('button', { name: /Play again/ }).click();
    await expect(page.getByTestId('logic-play')).toHaveAttribute('data-kind', 'futoshiki');
  });

  test('nonogram: shade and mark cells by pointer and keyboard; reveal is recorded as assisted', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/logic?k=nonogram&l=1&s=pic');
    const cells = page.getByTestId('logic-play').locator('[data-cell]');
    await expect(cells).toHaveCount(25);
    await cells.nth(0).click();
    await expect(cells.nth(0)).toHaveAttribute('aria-label', /Shade$/);
    await page.getByRole('button', { name: 'Mark empty' }).click();
    await cells.nth(1).click();
    await expect(cells.nth(1)).toHaveAttribute('aria-label', /Mark empty$/);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press(' ');
    await expect(cells.nth(2)).toHaveAttribute('aria-label', /Shade$/);
    await page.getByTestId('logic-reveal').click();
    await page.getByTestId('logic-reveal-confirm').click();
    await expect(page.getByTestId('logic-status')).toContainText('Solution revealed');
    await page.goto('./#/performance');
    await expect(page.getByTestId('perf-puzzles')).toContainText('Picture logic');
  });

  test('every kind generates at every level from the page, and a saved puzzle survives a reload', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/logic?k=kakuro&l=1&s=all');
    for (const [tab, kind] of [
      ['Sum grid', 'kakuro'],
      ['Picture logic', 'nonogram'],
      ['Arithmetic cages', 'cages'],
      ['Inequality grid', 'futoshiki'],
      ['Magic square', 'magic'],
      ['Letter sums', 'cryptarithm'],
    ]) {
      await page.getByRole('tab', { name: tab }).click();
      await expect(page.getByTestId('logic-play')).toHaveAttribute('data-kind', kind);
      await page.getByTestId('logic-level').selectOption('5');
      // the level stays 5 from kind to kind: the puzzle before is still on screen until the new one is generated
      await expect(page.getByTestId('logic-level')).toBeEnabled();
      await expect(page.getByTestId('logic-id')).toHaveText(new RegExp(`-L5-[0-9A-F]{8}$`));
      await expect(page.getByTestId('logic-rules')).not.toBeEmpty();
    }
    await page.getByTestId('logic-save').click();
    const saved = await page.getByTestId('logic-id').textContent();
    await page.reload();
    await expect(page.getByTestId('logic-saved').getByRole('link')).toHaveCount(1);
    await page.getByTestId('logic-saved').getByRole('link').click();
    await expect(page.getByTestId('logic-id')).toHaveText(saved!);
  });

  test('Arabic: translated, boards stay left-to-right and nothing overflows a phone', async ({ page }) => {
    await setLocal(page, { language: 'ar' });
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('./#/logic?k=kakuro&l=5&s=phone');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('ألغاز منطقية');
    for (const name of [
      'شبكة المجاميع',
      'الصورة المنطقية',
      'الأقفاص الحسابية',
      'شبكة المتباينات',
      'المربع السحري',
      'جمع الحروف',
    ]) {
      await page.getByTestId('logic-type').selectOption({ label: name }); // one list on a phone, tabs on a wider screen
      await expect(page.getByTestId('logic-play')).toBeVisible();
      await page.getByTestId('logic-level').selectOption('5');
      await expect(page.getByTestId('logic-level')).toBeEnabled(); // the new puzzle is there
      await expect(page.getByTestId('logic-id')).toHaveText(/-L5-/);
      await expect(page.getByTestId('logic-board')).toHaveAttribute('dir', 'ltr');
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(0);
    }
  });
});

test.describe('puzzle groups B and C (Release L, D-74)', () => {
  test('every new kind generates at every level from its group, with rules', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/logic?k=futoshiki&l=1&s=lall');
    for (const [tab, kind] of [
      ['Number path (diagonals)', 'numberpath'],
      ['Number path (sides only)', 'consecutive'],
      ['Number search', 'numsearch'],
      ['Logic grid', 'logicgrid'],
      ['Number patterns', 'pattern'],
      ['Mine detection', 'mines'],
      ['Sliding tiles', 'sliding'],
      ['Memory pairs', 'memory'],
      ['Chess puzzles', 'chess'],
      ['Cryptograms', 'cryptogram'],
      ['Anagrams', 'anagram'],
      ['Arithmetic crossword', 'arithcross'],
      ['Mental arithmetic', 'mental'],
    ]) {
      await page.getByRole('tab', { name: tab, exact: true }).click();
      await expect(page.getByTestId('logic-play')).toHaveAttribute('data-kind', kind);
      for (const level of ['1', '5']) {
        await page.getByTestId('logic-level').selectOption(level);
        await expect(page.getByTestId('logic-level')).toBeEnabled(); // the new puzzle is there
        await expect(page.getByTestId('logic-id')).toHaveText(new RegExp(`-L${level}-[0-9A-F]{8}$`));
      }
      await expect(page.getByTestId('logic-rules')).not.toBeEmpty();
    }
    await expect(page.getByRole('tablist')).toHaveCount(4);
  });

  test('number search: selecting a number from its first to its last digit finds it', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    const p = generateNumberSearch(1, 'e2e')!;
    await page.goto('./#/logic?k=numsearch&l=1&s=e2e');
    await expect(page.getByTestId('logic-id')).toHaveText(p.id);
    const cell = (r: number, c: number) => page.getByTestId('numsearch-grid').locator(`[data-cell="${r * p.n + c}"]`);
    const x = p.targets[0];
    const L = x.digits.length - 1;
    await cell(x.r, x.c).click();
    await expect(page.getByTestId('logic-status')).toContainText('now select the last digit');
    await cell(x.r + x.dr * L, x.c + x.dc * L).click();
    await expect(page.getByTestId('logic-status')).toContainText(`1 of ${p.targets.length} correct`);
    await expect(page.getByTestId('numsearch-list').locator('li').first()).toHaveClass(/line-through/);
    await page.getByTestId('logic-reveal').click();
    await page.getByTestId('logic-reveal-confirm').click();
    await expect(page.getByTestId('logic-status')).toContainText('Solution revealed');
  });

  test('sliding tiles: the stored solution solves the board; restart puts it back', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    const p = generateSliding(1, 'e2e')!;
    await page.goto('./#/logic?k=sliding&l=1&s=e2e');
    await expect(page.getByTestId('logic-id')).toHaveText(p.id);
    await expect(page.getByTestId('sliding-moves')).toContainText(`fewest possible: ${p.optimal}`);
    for (const tile of p.solution) await page.getByTestId('sliding-board').locator(`[data-tile="${tile}"]`).click();
    await expect(page.getByTestId('logic-status')).toContainText('Solved');
    await expect(page.getByTestId('sliding-moves')).toContainText(`moves: ${p.solution.length}`);
    await page.getByTestId('logic-restart').click();
    await expect(page.getByTestId('sliding-moves')).toContainText('moves: 0');
    await page.getByTestId('logic-hint').click();
    await expect(page.getByTestId('sliding-board').locator('[data-hinted]')).toHaveCount(1);
  });

  test('memory pairs: matching partners are found; the result is recorded', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    const p = generateMemory(1, 'e2e')!;
    await page.goto('./#/logic?k=memory&l=1&s=e2e');
    await expect(page.getByTestId('logic-id')).toHaveText(p.id);
    const card = (i: number) => page.getByTestId('memory-board').locator(`[data-card="${i}"]`);
    const done = new Set<number>();
    for (let i = 0; i < p.cards.length; i++) {
      if (done.has(i)) continue;
      await card(i).click();
      await card(p.partner[i]).click();
      done.add(i).add(p.partner[i]);
    }
    await expect(page.getByTestId('logic-status')).toContainText('Solved');
    await expect(page.getByTestId('memory-moves')).toContainText(`turns: ${p.cards.length / 2}`);
    await page.goto('./#/performance');
    await expect(page.getByTestId('perf-puzzles')).toContainText('Memory pairs');
  });

  test('logic grid and mines solve by hints; Arabic phone layout has no overflow', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    const runs = [
      ['logicgrid', 2, 'LGR'],
      ['mines', 2, 'MIN'],
      ['pattern', 3, 'PAT'],
    ] as const;
    for (const [kind, level, prefix] of runs) {
      await page.goto(`./#/logic?k=${kind}&l=${level}&s=e2e`);
      // a hash change keeps the page: wait until the new puzzle replaced the previous (solved) one
      await expect(page.getByTestId('logic-id')).toHaveText(new RegExp(`^${prefix}-L${level}-`));
      await expect(page.getByTestId('logic-status')).not.toContainText('Solved');
      for (let k = 0; k < 120 && (await page.getByTestId('logic-hint').isEnabled()); k++)
        await page.getByTestId('logic-hint').click();
      await expect(page.getByTestId('logic-status')).toContainText('Solved — every rule holds.');
    }
    await expect(page.getByTestId('pattern-rule').first()).toContainText('Rule:');
    await setLocal(page, { language: 'ar' });
    await page.setViewportSize({ width: 360, height: 800 });
    for (const k of ['numberpath', 'numsearch', 'logicgrid', 'pattern', 'mines', 'sliding', 'memory']) {
      await page.goto(`./#/logic?k=${k}&l=5&s=phone`);
      await expect(page.getByTestId('logic-id')).toHaveText(/-L5-/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), k).toBeLessThanOrEqual(0);
    }
  });
});

test.describe('refinements (Release M, D-75)', () => {
  test('a puzzle result of a kind from a newer version is listed and explained; nothing fails', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await setLocal(page, { language: 'en' });
    // a real result first (the app creates its own database), then a copy that names a kind this version lacks,
    // as a newer app version would sync it
    await page.goto('./#/logic?k=magic&l=1&s=newer');
    await expect(page.getByTestId('logic-id')).toHaveText(/^MAG-L1-/);
    await page.getByTestId('logic-reveal').click();
    await page.getByTestId('logic-reveal-confirm').click();
    const copied = () =>
      page.evaluate(
        () =>
          new Promise<boolean>((res) => {
            const r = indexedDB.open('algevia-results');
            r.onupgradeneeded = () => r.transaction?.abort();
            r.onerror = () => res(false);
            r.onsuccess = () => {
              const db = r.result;
              if (!db.objectStoreNames.contains('sessions')) {
                db.close();
                return res(false);
              }
              const tx = db.transaction('sessions', 'readwrite');
              const st = tx.objectStore('sessions');
              const q = st.getAll();
              let found = false;
              q.onsuccess = () => {
                const s = q.result.find((x: { activity: string }) => x.activity === 'magic');
                if (!s) return;
                found = true;
                st.put({
                  ...s,
                  id: `${s.id}-newer`,
                  activity: 'tangram',
                  items: [{ ...s.items[0], kind: 'tangram', ref: { ...s.items[0].ref, id: 'TAN-L1-00000000' } }],
                });
              };
              tx.oncomplete = () => {
                db.close();
                res(found);
              };
            };
          }),
      );
    await expect.poll(copied).toBe(true);
    await page.goto('./#/history');
    const row = page.locator('[data-testid="history-row"][data-session$="-newer"]');
    await expect(row).toContainText('Puzzle from a newer version (tangram)');
    await row.locator('button').first().click();
    await expect(row.getByTestId('rebuild-newer')).toContainText('recorded by a newer version');
    await expect(row.getByTestId('rebuild-puzzle')).toHaveCount(0);
    // the known result still rebuilds; Performance and the Dashboard still open
    await page.goto('./#/performance');
    await expect(page.getByTestId('perf-puzzles')).toContainText('Magic square');
    await page.goto('./#/dashboard');
    await expect(page.getByTestId('verified-count')).toHaveText('100,000');
    expect(errors).toEqual([]);
  });

  test('Practice offers rare subcategories from the measured table, marked rare', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/math');
    await page.reload();
    await page.locator('select').first().selectOption('C13');
    await page.locator('select').nth(1).selectOption('3');
    await page.getByLabel('Source').selectOption('generate');
    await page.getByTestId('gen-options').locator('summary').click();
    const opts = await page.getByTestId('gen-subcategory').locator('option').allTextContents();
    expect(opts).toEqual(expect.arrayContaining(['fractional_2x2 · rare', 'fractional_3x3 · rare', 'AX_3x3']));
  });

  test('the Workbook prints the six Release L boards with a compact key; sliding, memory and mental arithmetic stay screen-only', async ({
    page,
  }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/workbook');
    const kinds = ['numberpath', 'consecutive', 'numsearch', 'logicgrid', 'pattern', 'mines'];
    for (let i = 0; i < kinds.length; i++) await page.getByTestId('wb-add-logic').click();
    await wbSection(page, 0).getByRole('button', { name: 'Remove section' }).click();
    const offered = await wbSection(page, 0)
      .getByTestId('wb-logic-kind')
      .locator('option')
      .evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
    expect(offered).toEqual(expect.arrayContaining(kinds));
    expect(offered).not.toContain('sliding');
    expect(offered).not.toContain('memory');
    expect(offered).not.toContain('mental');
    for (let i = 0; i < kinds.length; i++) {
      await wbSection(page, i).getByTestId('wb-logic-kind').selectOption(kinds[i]);
      await wbSet(page, i, 'Difficulty', '5'); // the largest boards
      await wbSection(page, i).getByRole('spinbutton', { name: 'Custom' }).fill('2');
      const per = wbSection(page, i).getByTestId('wb-per-page');
      expect(await per.locator('option').allTextContents()).toEqual(expect.arrayContaining(['1', '2']));
      await per.selectOption('1');
    }
    await expect(page.getByTestId('wb-screen-only')).toContainText('Sliding tiles, Memory pairs, Mental arithmetic');
    const bytes = await buildPdf(page, 'workbook-release-l-boards');
    const { count, footers } = await renderPdf(page, bytes, 'workbook-release-l', [7, 13, 14, 15, 16, 17, 18]);
    expect(count).toBeGreaterThan(12); // 12 puzzle pages and the compact key
    await expectContinuousNumbering(bytes, footers);
  });

  test('an Arabic Workbook prints the logic grid with Arabic clues, right to left', async ({ page }) => {
    await setLocal(page, { language: 'ar' });
    await page.goto('./#/workbook');
    await page.getByTestId('wb-add-logic').click();
    await wbSection(page, 0).getByRole('button', { name: 'حذف القسم' }).click();
    await wbSection(page, 0).getByTestId('wb-logic-kind').selectOption('logicgrid');
    await wbSection(page, 0).getByRole('spinbutton').first().fill('1');
    const bytes = await buildPdf(page, 'workbook-logicgrid-ar', 'إنشاء PDF');
    const { count } = await renderPdf(page, bytes, 'workbook-logicgrid-ar', [1, 2]);
    expect(count).toBe(2);
  });
});

test.describe('workbook and dictionaries (Release G, D-69)', () => {
  test('logic sections: all six kinds, mixed levels, ink saving, wide spacing, full answer keys', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/workbook');
    const kinds = ['kakuro', 'nonogram', 'cages', 'futoshiki', 'magic', 'cryptarithm'];
    for (let i = 0; i < kinds.length; i++) await page.getByTestId('wb-add-logic').click();
    await wbSection(page, 0).getByRole('button', { name: 'Remove section' }).click(); // the default Sudoku section
    await expect(page.getByTestId('wb-section')).toHaveCount(6);
    for (let i = 0; i < kinds.length; i++) {
      await wbSection(page, i).getByTestId('wb-logic-kind').selectOption(kinds[i]);
      await wbSection(page, i).getByRole('spinbutton', { name: 'Custom' }).fill('2');
      // the hardest level of every kind still fits 1, 2 and 4 boards per page
      const per = wbSection(page, i).getByTestId('wb-per-page');
      expect(await per.locator('option').allTextContents()).toEqual(expect.arrayContaining(['1', '2', '4']));
      await per.selectOption('2');
    }
    await wbSet(page, 0, 'Difficulty', 'mixed');
    await page.getByRole('checkbox', { name: 'Ink saving (grey instead of black)' }).check();
    await page.getByTestId('wb-spacing').selectOption('wide');
    await page.getByTestId('wb-key-layout').selectOption('full');
    const bytes = await buildPdf(page, 'workbook-logic-ink-saving');
    const { count, footers } = await renderPdf(page, bytes, 'workbook-logic', [1, 3, 7]);
    // 6 sections × 2 boards at 2 per page = 6 pages; the full-size key repeats that layout = 6 pages
    expect(count).toBe(12);
    await expectContinuousNumbering(bytes, footers);
  });

  test('templates are kept across reloads; a history entry rebuilds the same workbook from its seed', async ({
    page,
  }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/workbook');
    await wbSet(page, 0, 'Puzzle type', 'logic');
    await wbSection(page, 0).getByTestId('wb-logic-kind').selectOption('kakuro');
    await page.getByTestId('wb-template-name').fill('Kakuro practice');
    await page.getByTestId('wb-template-save').click();
    await page.reload();
    await expect(page.getByTestId('wb-templates')).toContainText('Kakuro practice');
    await expect(wbSection(page, 0).getByRole('combobox', { name: 'Puzzle type' })).toHaveValue('sudoku');
    await page.getByTestId('wb-templates').getByRole('button', { name: 'Use' }).click();
    await expect(wbSection(page, 0).getByTestId('wb-logic-kind')).toHaveValue('kakuro');
    const first = await buildPdf(page, 'workbook-template-first');
    const seed = await page.getByTestId('wb-seed').locator('code').textContent();
    await expect(page.getByTestId('wb-history').locator('li')).toHaveCount(1);
    await expect(page.getByTestId('wb-history')).toContainText(seed!);
    // change the configuration, then rebuild from history: the stored settings and seed come back
    await wbSet(page, 0, 'Puzzle type', 'sudoku');
    const src = await page.getByTestId('pdf-preview').getAttribute('src');
    await page.getByTestId('wb-history').getByRole('button', { name: 'Rebuild' }).click();
    await expect(page.getByTestId('pdf-preview')).not.toHaveAttribute('src', src!, { timeout: 120_000 });
    await expect(wbSection(page, 0).getByTestId('wb-logic-kind')).toHaveValue('kakuro');
    await expect(page.getByTestId('wb-seed').locator('code')).toHaveText(seed!);
    const again = await capturePdf(page, 'workbook-template-rebuilt');
    // the same puzzles: the files differ only in their creation and modification dates. Neither a count of changed
    // bytes nor the file length can show that (the dates sit in a compressed object stream, so another second can
    // change both): give both files the same dates and the re-saved files must be identical.
    const undated = async (b: Uint8Array) => {
      const d = await PDFDocument.load(b, { updateMetadata: false });
      d.setCreationDate(new Date(0));
      d.setModificationDate(new Date(0));
      return Buffer.from(await d.save({ updateFieldAppearances: false })).toString('base64');
    };
    expect(await undated(again)).toBe(await undated(first));
  });

  test('a crossword recorded before D-69 (no dictionary version) still replays from the frozen dictionary 2.0', async ({
    page,
  }) => {
    const dict = (f: string) =>
      (JSON.parse(readFileSync(`public/data/dictionaries/${f}`, 'utf8')) as { entries: DictEntry[] }).entries;
    const old = generateCrossword(dict('en.json'), 'en', 2, 'before-d69')!;
    // the reason 2.0 is kept: the same seed gives a different puzzle from dictionary 3.0
    expect(generateCrossword(dict('en-3.json'), 'en', 2, 'before-d69')?.fingerprint).not.toBe(old.fingerprint);
    await setLocal(page, { language: 'en' });
    await page.goto('./#/crosswords');
    await page.getByRole('button', { name: 'Generate' }).click();
    await page.getByTestId('cw-solve').click();
    await page.getByTestId('crossword-play').locator('input').first().click();
    await page.keyboard.press('A');
    const crosswordRef = () =>
      page.evaluate(
        () =>
          new Promise<{ params: Record<string, unknown> } | null>((res) => {
            // never create the database: an empty one made here would block the app's own upgrade (CI race)
            const r = indexedDB.open('algevia-results');
            r.onupgradeneeded = () => r.transaction?.abort();
            r.onerror = () => res(null);
            r.onsuccess = () => {
              const db = r.result;
              if (!db.objectStoreNames.contains('sessions')) {
                db.close();
                return res(null);
              }
              const q = db.transaction('sessions').objectStore('sessions').getAll();
              q.onsuccess = () => {
                const s = q.result.find((x: { activity: string }) => x.activity === 'crossword');
                db.close();
                res(s ? s.items[0].ref : null);
              };
            };
          }),
      );
    await expect.poll(crosswordRef).not.toBeNull();
    expect((await crosswordRef())!.params.dict).toBe('3.0'); // new puzzles record their dictionary
    // make the stored record look like one saved before D-69: a 2.0 crossword with no dictionary version
    await page.evaluate(
      (ref) =>
        new Promise<void>((res) => {
          const r = indexedDB.open('algevia-results');
          r.onsuccess = () => {
            const db = r.result;
            const tx = db.transaction('sessions', 'readwrite');
            const st = tx.objectStore('sessions');
            const q = st.getAll();
            q.onsuccess = () => {
              const s = q.result.find((x: { activity: string }) => x.activity === 'crossword');
              s.items[0].ref = ref;
              st.put(s);
            };
            tx.oncomplete = () => {
              db.close();
              res();
            };
          };
        }),
      {
        id: old.id,
        fingerprint: old.fingerprint,
        generatorVersion: old.generatorVersion,
        seed: old.seed,
        language: 'en',
        params: { level: 2, theme: null },
      },
    );
    await page.goto('./#/history');
    await page.reload();
    await page
      .getByRole('button', { name: /^Crosswords/ })
      .first()
      .click();
    await page.getByTestId('rebuild-puzzle').click();
    await expect(page.getByRole('button', { name: /Play again/ })).toBeVisible();
    await expect(page.getByText('The puzzle could not be rebuilt exactly')).toHaveCount(0);
  });
});

test.describe('navigation, Home and the feedback notebook (Release H, D-70)', () => {
  test('the menu is grouped, every earlier route still opens, and Home lists every section', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/dashboard');
    const menu = page.getByRole('navigation', { name: 'Menu' }).first();
    for (const g of [
      'Learn',
      'Mathematics',
      'Laboratories',
      'Assessment',
      'Performance',
      'Puzzles',
      'My Workspace',
      'Settings',
    ])
      await expect(menu.getByRole('button', { name: g, exact: true })).toHaveAttribute('aria-expanded', 'true');
    // each group is a labelled list, so a screen reader announces the group with its pages
    await expect(menu.getByRole('list', { name: 'Puzzles' }).getByRole('link')).toHaveCount(6);
    const sections = page.getByTestId('home-sections');
    const routes = [
      'learn',
      'paths',
      'tutor',
      'cards',
      'formulas',
      'glossary',
      'concepts',
      'math',
      'mixed',
      'cs',
      'viz',
      'smart',
      'review',
      'sudoku',
      'crosswords',
      'wordsearch',
      'logic',
      'pack',
      'editor',
      'workbook',
      'performance',
      'history',
      'workspace',
      'favorites',
      'feedback',
      'typography',
      'settings',
    ];
    for (const r of routes) await expect(sections.locator(`a[href="#/${r}"]`)).toHaveCount(1);
    // old links keep working: a deep link with parameters still opens its page
    await page.goto('./#/logic?k=kakuro&l=2&s=h1');
    await expect(page.getByRole('heading', { name: 'Logic Puzzles', level: 1 })).toBeVisible();
    await expect(menu.locator('a[aria-current="page"]')).toHaveAttribute('href', '#/logic');
    // an unknown route still falls back to Home
    await page.goto('./#/no-such-page');
    await expect(page.getByTestId('home-sections')).toBeVisible();
  });

  test('notes are kept on the device, filtered, exported and deleted; nothing is sent', async ({ page }) => {
    const sent: string[] = [];
    page.on('request', (r) => {
      if (!r.url().startsWith('http://localhost') && !r.url().startsWith('http://127.0.0.1')) sent.push(r.url());
      if (['POST', 'PUT', 'PATCH'].includes(r.method())) sent.push(`${r.method()} ${r.url()}`);
    });
    await setLocal(page, { language: 'en' });
    await page.goto('./#/feedback');
    await expect(page.getByTestId('fb-privacy')).toContainText('never synchronised or sent');
    await expect(page.getByTestId('fb-save')).toBeDisabled();
    await page.getByTestId('fb-type').selectOption('bug');
    await page.getByTestId('fb-area').selectOption('logic');
    await page.getByTestId('fb-text').fill('Kakuro: the hint should name the run.\n# not a heading');
    await page.getByTestId('fb-save').click();
    await expect(page.getByTestId('fb-saved')).toBeVisible();
    await page.getByTestId('fb-text').fill('Second note');
    await page.getByTestId('fb-save').click();
    await expect(page.getByTestId('fb-note')).toHaveCount(2);
    // kept across a reload (IndexedDB on this device)
    await page.reload();
    await expect(page.getByTestId('fb-note')).toHaveCount(2);
    await expect(page.getByTestId('fb-note').nth(1)).toContainText('Problem');
    await expect(page.getByTestId('fb-note').nth(1)).toContainText('Logic Puzzles');
    // done notes move out of the open list
    await page.getByTestId('fb-note').nth(1).getByTestId('fb-mark-done').click();
    await expect(page.getByTestId('fb-note')).toHaveCount(1);
    await expect(page.getByTestId('fb-filter-done')).toHaveText('Resolved (1)');
    // exports: JSON (every note) and Markdown (open first, text quoted)
    const [json] = await Promise.all([page.waitForEvent('download'), page.getByTestId('fb-export-json').click()]);
    const doc = JSON.parse(readFileSync(await json.path(), 'utf8')) as {
      format: string;
      notes: { text: string; status: string; area: string; type: string }[];
    };
    expect(doc.format).toBe('algevia-feedback');
    expect(doc.notes.map((n) => n.status).sort()).toEqual(['done', 'open']);
    expect(doc.notes.find((n) => n.status === 'done')).toMatchObject({ type: 'bug', area: 'logic' });
    const [md] = await Promise.all([page.waitForEvent('download'), page.getByTestId('fb-export-md').click()]);
    const text = readFileSync(await md.path(), 'utf8');
    expect(text.indexOf('## Open (1)')).toBeLessThan(text.indexOf('## Resolved (1)'));
    expect(text).toContain('> # not a heading');
    // Release M (D-75): edit the open note (title, priority, status, text), then find it by search
    await page.getByTestId('fb-note').first().getByTestId('fb-edit').click();
    await page.getByTestId('fb-edit-title').fill('Second, edited');
    await page.getByTestId('fb-edit-priority').selectOption('high');
    await page.getByTestId('fb-edit-status').selectOption('in_progress');
    await page.getByTestId('fb-edit-text').fill('Second note, now longer');
    await page.getByTestId('fb-edit-save').click();
    await page.getByTestId('fb-filter-in_progress').click();
    await expect(page.getByTestId('fb-note')).toHaveCount(1);
    await expect(page.getByTestId('fb-note-title')).toHaveText('Second, edited');
    await expect(page.getByTestId('fb-note-priority')).toHaveText('High priority');
    await expect(page.getByTestId('fb-edited')).toBeVisible();
    await page.reload();
    await page.getByTestId('fb-filter-all').click();
    await page.getByTestId('fb-search').fill('longer');
    await expect(page.getByTestId('fb-note')).toHaveCount(1);
    await expect(page.getByTestId('fb-note')).toContainText('Second note, now longer');
    await page.getByTestId('fb-search').fill('');
    // delete asks once more
    await page.getByTestId('fb-filter-all').click();
    await page.getByTestId('fb-delete').first().click();
    await page.getByTestId('fb-delete-confirm').click();
    await expect(page.getByTestId('fb-note')).toHaveCount(1);
    expect(sent).toEqual([]);
  });

  test('Arabic: the notebook and Home are right-to-left without horizontal overflow on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await setLocal(page, { language: 'ar' });
    await page.goto('./#/feedback');
    await expect(page.getByRole('heading', { name: 'دفتر الملاحظات', level: 1 })).toBeVisible();
    await page.getByTestId('fb-text').fill('ملاحظة تجريبية');
    await page.getByTestId('fb-save').click();
    await expect(page.getByTestId('fb-note')).toContainText('ملاحظة تجريبية');
    expect(await page.evaluate(() => document.documentElement.dir)).toBe('rtl');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.goto('./#/dashboard');
    await expect(page.getByTestId('home-sections')).toContainText('الألغاز');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
});

// ---------------------------------------------------------------- Algevia 3.1 Release J (D-72)
test.describe('answer forms (Release J, D-72): exact roots, complex numbers and probabilities', () => {
  /** The stored answer form of a 3.1.0 exercise, read from the dataset files the app serves. */
  const publishedForm = (page: Page, id: string) =>
    page.evaluate(async (id) => {
      const root = await (await fetch('data/mathematics-31/manifest.json')).json();
      const c = root.categories.find((x: { id: string }) => x.id === id.split('-L')[0]);
      const man = await (await fetch(`data/${c.manifest}`)).json();
      const f = man.files.find((x: { firstId: string; lastId: string }) => x.firstId <= id && id <= x.lastId);
      const doc = await (await fetch(`data/${c.manifest.replace('manifest.json', '')}${f.path}`)).json();
      return doc.exercises.find((e: { id: string }) => e.id === id).answer as { plainText: string };
    }, id);

  test('quadratic roots typed in any order with √, read back in a preview, and a wrong root refused', async ({
    page,
  }) => {
    await setLocal(page, { language: 'en' });
    await loadBatch(page, { category: 'C21', level: '3', quantity: '10' });
    expect(await page.getByTestId('exercise').first().getAttribute('data-id')).toMatch(/^C21-L3-\d{6}$/);
    await page.getByRole('radio', { name: 'Practice' }).click();
    const item = page.getByTestId('practice-item').first();
    const id = (await item.getAttribute('data-id'))!;
    const roots = (await publishedForm(page, id)).plainText.split(', ');
    expect(roots).toHaveLength(2);
    const input = item.getByTestId('answer-form').locator('input');
    await expect(input).toHaveCount(1);
    // a wrong second root: incorrect, never malformed
    await input.fill(`${roots[0]}, 1000`);
    await expect(item.getByTestId(/-preview$/)).toContainText('Read as');
    await item.getByTestId('check').click();
    await expect(item.getByTestId('outcome')).toHaveAttribute('data-outcome', 'incorrect');
    await item.getByTestId('retry').click();
    await input.fill(`${roots[1]}, ${roots[0]}`.replace(/√(\d+)/g, 'sqrt($1)'));
    await expect(item.getByTestId(/-preview$/).locator('.katex')).toBeVisible();
    await item.getByTestId('check').click();
    await expect(item.getByTestId('outcome')).toHaveAttribute('data-outcome', 'correct');
  });

  test('complex numbers and probabilities in Arabic (RTL), Arabic-Indic digits accepted', async ({ page }) => {
    await setLocal(page, { language: 'ar' });
    for (const cat of ['C22', 'C23']) {
      await loadBatch(page, { category: cat, quantity: '10' });
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      await page.getByRole('radio', { name: 'تدريب' }).click();
      const item = page.getByTestId('practice-item').first();
      const { plainText } = await publishedForm(page, (await item.getAttribute('data-id'))!);
      const arabic = plainText.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
      await item.getByTestId('answer-form').locator('input').fill(arabic);
      await item.getByTestId('check').click();
      await expect(item.getByTestId('outcome')).toHaveAttribute('data-outcome', 'correct');
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    }
  });
});

test.describe('personal learning experience (Algevia 3.5 Release N, D-76)', () => {
  test('a practice left unfinished is paused, continued from Home as the same session, and ended', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await loadBatch(page, { category: 'C04', quantity: '10' });
    await page.getByRole('radio', { name: 'Practice' }).click();
    await expect(page.getByText(/pauses this practice/)).toBeVisible();
    const first = page.getByTestId('practice-item').first();
    const id = await first.getAttribute('data-id');
    await answerWrong(first);
    await page.goto('./#/dashboard'); // leaving pauses it (9 of 10 exercises not tried)
    const item = page.getByTestId('continue-item');
    await expect(item).toHaveCount(1);
    await expect(item).toHaveAttribute('data-kind', 'practice');
    await expect(item).toContainText('1 of 10 tried');
    await item.getByTestId('continue-resume').click();
    await expect(page).toHaveURL(/#\/math/);
    const again = page.getByTestId('practice-item');
    await expect(again).toHaveCount(10);
    await expect(again.first()).toHaveAttribute('data-id', id!);
    await expect(again.first().getByTestId('outcome')).toHaveText(/Incorrect/); // its answer is back
    await answerWrong(again.nth(1));
    await page.goto('./#/history');
    await expect(page.getByTestId('history-row')).toHaveCount(1); // one session, never two
    await expect(page.getByTestId('history-row').first().getByTestId('row-score')).toHaveText('0/2 · 0%');
    await page.goto('./#/workspace');
    await expect(page.getByTestId('ws-hub')).toBeVisible();
    const paused = page.getByTestId('continue-item');
    await expect(paused).toContainText('2 of 10 tried');
    await paused.getByTestId('continue-end').click();
    await expect(paused.getByRole('button', { name: 'Cancel' })).toBeFocused(); // it cannot be undone, so it asks
    await page.keyboard.press('Escape');
    await expect(paused.getByTestId('continue-end')).toBeFocused();
    await paused.getByTestId('continue-end').click();
    await paused.getByTestId('continue-end-confirm').click();
    await expect(page.getByTestId('continue-item')).toHaveCount(0);
    await expect(page.getByTestId('ws-recent').locator('li')).toHaveCount(1);
  });

  test('a logic board is paused and continued with its cells', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/logic?k=nonogram&l=1&s=n1');
    const cells = page.getByTestId('logic-play').locator('[data-cell]');
    await expect(cells).toHaveCount(25);
    await cells.nth(0).click();
    await expect(cells.nth(0)).toHaveAttribute('aria-label', /Shade$/);
    await page.goto('./#/dashboard');
    const item = page.getByTestId('continue-item');
    await expect(item).toHaveAttribute('data-kind', 'puzzle');
    await item.getByTestId('continue-resume').click();
    await expect(page).toHaveURL(/#\/logic\?k=nonogram&l=1&s=n1/);
    await expect(cells.nth(0)).toHaveAttribute('aria-label', /Shade$/); // the board is back as it was left
    await expect(cells.nth(1)).not.toHaveAttribute('aria-label', /Shade$|Mark empty$/);
  });

  test('Tests page: a custom distribution, a template and repeated tests side by side', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/tests');
    await page.getByTestId('tests-level-mode').selectOption('percent');
    await page.getByTestId('tests-dist-1').fill('50');
    await expect(page.getByTestId('tests-dist-result')).toHaveText('The percentages must add up to exactly 100.');
    await expect(page.getByTestId('tests-start')).toBeDisabled();
    await page.getByTestId('tests-level-mode').selectOption('counts');
    for (const [l, v] of [
      ['1', '2'],
      ['2', '0'],
      ['3', '1'],
      ['4', '0'],
      ['5', '0'],
    ])
      await page.getByTestId(`tests-dist-${l}`).fill(v);
    await expect(page.getByTestId('tests-dist-result')).toHaveText('3 questions: L1: 2 · L3: 1');
    await page.getByTestId('tests-template-name').fill('Three');
    await page.getByTestId('tests-save-template').click();
    await expect(page.getByTestId('tests-templates').locator('li')).toHaveCount(1);
    for (let run = 0; run < 2; run++) {
      await page.goto('./#/tests');
      await page.getByTestId('tests-template-start').click();
      await expect(page).toHaveURL(/#\/math/);
      await expect(page.getByTestId('test-nav').getByRole('button')).toHaveCount(3);
      await page.getByTestId('review-test').click();
      await page.getByTestId('submit-test').click();
      await page.getByTestId('submit-anyway').click();
      await expect(page.getByTestId('test-percent')).toHaveText('0%');
    }
    await page.goto('./#/tests');
    await expect(page.getByTestId('tests-compare-run')).toHaveCount(2);
    await expect(page.getByTestId('tests-compare-run').nth(0).locator('td').nth(3)).toHaveText('—');
    await expect(page.getByTestId('tests-compare-run').nth(1).locator('td').nth(3)).toHaveText('0'); // same score
    await expect(page.getByTestId('tests-compare-run').nth(1).locator('td').nth(6)).toHaveText('L1.7'); // (1+1+3)/3
  });

  test('Performance 3.0: accuracy split, trends, calendar, coverage and the subject filter; Arabic fits a phone', async ({
    page,
  }) => {
    await setLocal(page, { language: 'en' });
    await loadBatch(page, { category: 'C04', quantity: '10' });
    await page.getByRole('radio', { name: 'Practice' }).click();
    await answerWrong(page.getByTestId('practice-item').first());
    await page.goto('./#/performance');
    await expect(page.getByTestId('prog-first')).toContainText('— (0/1)'); // below 5 answers: no percentage
    await expect(page.getByTestId('prog-final')).toContainText('(0/1)');
    await expect(page.getByTestId('prog-trends').locator('tbody tr')).toHaveCount(1);
    await page.getByTestId('prog-grain').selectOption('month');
    await expect(page.getByTestId('prog-trends').locator('tbody tr')).toHaveCount(1);
    await expect(page.getByTestId('prog-calendar').locator('[data-active]')).toHaveCount(1);
    await expect(page.getByTestId('prog-coverage')).toContainText('1 / 37');
    await page.getByTestId('filter-domain').selectOption('cs');
    await expect(page.getByTestId('prog-first')).toContainText('— (0/0)');
    await page.setViewportSize({ width: 375, height: 800 });
    await page.evaluate(() => localStorage.setItem('algevia:v2:settings', JSON.stringify({ language: 'ar' })));
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByTestId('prog-split')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });

  test('a note refers to a category and a saved puzzle configuration', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/workspace');
    await page.getByTestId('ws-new-note').click();
    await page.getByTestId('note-title').fill('Limits');
    await page.getByTestId('note-link-add').click();
    await page.getByTestId('note-link-picker').getByTestId('search-input').fill('C04');
    await page.keyboard.press('Enter');
    await page.getByTestId('note-save-ws').click();
    await expect(page.getByTestId('note').getByTestId('note-link')).toContainText('C04');
    await page.reload();
    await expect(page.getByTestId('note').getByTestId('note-link')).toContainText('C04');
  });
});

// ---------------------------------------------------------------- Algevia 3.5 Release Q3 (D-79)

test.describe('puzzle and print regression (Release Q3, D-79)', () => {
  test('one workbook prints all 19 printable types at a 30 mm margin with a compact key', async ({ page }) => {
    test.setTimeout(240_000);
    await setLocal(page, { language: 'en' });
    await page.goto('./#/workbook');
    const logic = [
      'kakuro',
      'nonogram',
      'cages',
      'futoshiki',
      'magic',
      'cryptarithm',
      'numberpath',
      'consecutive',
      'numsearch',
      'logicgrid',
      'pattern',
      'mines',
      'chess',
      'cryptogram',
      'anagram',
      'arithcross',
    ];
    await page.getByRole('button', { name: 'Crossword', exact: true }).click();
    await page.getByRole('button', { name: 'Word Search', exact: true }).click();
    for (let i = 0; i < logic.length; i++) await page.getByTestId('wb-add-logic').click();
    await expect(page.getByTestId('wb-section')).toHaveCount(19); // Sudoku, crossword, word search + 16 logic kinds
    await expect(wbSection(page, 0).getByRole('combobox', { name: 'Puzzle type' })).toHaveValue('sudoku');
    await expect(wbSection(page, 1).getByRole('combobox', { name: 'Puzzle type' })).toHaveValue('crossword');
    await expect(wbSection(page, 2).getByRole('combobox', { name: 'Puzzle type' })).toHaveValue('wordsearch');
    // the logic kind list offers exactly the 16 printable kinds; sliding, memory and mental stay screen-only
    const offered = await wbSection(page, 3)
      .getByTestId('wb-logic-kind')
      .locator('option')
      .evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
    expect([...offered].sort()).toEqual([...logic].sort());
    for (let i = 0; i < 19; i++) {
      if (i >= 3)
        await wbSection(page, i)
          .getByTestId('wb-logic-kind')
          .selectOption(logic[i - 3]);
      if (i === 1 || i === 2) await wbSet(page, i, 'Language', 'en');
      await wbSection(page, i).getByRole('spinbutton', { name: 'Custom' }).fill('1');
      await wbSection(page, i).getByTestId('wb-per-page').selectOption('1');
    }
    await page.getByTestId('wb-margin').fill('30');
    await expect(page.getByTestId('wb-key-layout')).toHaveValue('compact');
    const bytes = await buildPdf(page, 'workbook-all-19-30mm');
    const sizes = await pageSizes(bytes);
    expect(sizes.every(([w, h]) => Math.abs(w - 595.28) < 1 && Math.abs(h - 841.89) < 1)).toBe(true); // A4 portrait
    expect(sizes.length).toBeGreaterThan(19); // 19 puzzle pages and the compact key
    // pdf.js renders every page (the footer comparison of other tests assumes 15 mm; here the number sits higher)
    const { count } = await renderPdf(page, bytes, 'workbook-all-19-30mm', [1, 8, 16, 17, 18, 19, 20]);
    expect(count).toBe(sizes.length);
  });

  test('Sudoku per-page choices follow the margin: 1–9 at 0–22 mm, 9 withheld only where it would not be legible', async ({
    page,
  }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/workbook');
    const per = wbSection(page, 0).getByTestId('wb-per-page');
    const values = () => per.locator('option').allTextContents();
    for (const orientation of ['portrait', 'landscape']) {
      await page.getByRole('combobox', { name: 'Orientation' }).selectOption(orientation);
      for (const m of ['0', '22']) {
        await page.getByTestId('wb-margin').fill(m);
        expect(await values()).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
      }
    }
    await page.getByTestId('wb-margin').fill('30');
    expect(await values()).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']); // A4 landscape: 9 fits up to 27 mm
    await page.getByRole('combobox', { name: 'Orientation' }).selectOption('portrait');
    expect(await values()).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
  });
});

test.describe('UI review sweep (Release Q2, D-79)', () => {
  for (const language of ['ar', 'en'] as const)
    for (const theme of ['light', 'dark'] as const)
      test(`every page on a 375 px phone (${language}, ${theme}): no page overflow, no formula error, no console error`, async ({
        page,
      }) => {
        test.setTimeout(120_000);
        const errors: string[] = [];
        page.on('console', (m) => {
          if (m.type() === 'error') errors.push(m.text());
        });
        page.on('pageerror', (e) => errors.push(e.message));
        await setLocal(page, { language, theme });
        await page.setViewportSize({ width: 375, height: 812 });
        await page.goto('./#/dashboard');
        await expect(page.locator('html')).toHaveAttribute('dir', language === 'ar' ? 'rtl' : 'ltr');
        const problems: string[] = [];
        for (const r of ROUTES) {
          await page.goto(`./#/${r}`);
          await expect(page.locator('main')).toBeVisible();
          await page.waitForTimeout(400);
          const res = await page.evaluate(() => {
            const W = document.documentElement.clientWidth;
            const clipped = (e: Element) => {
              for (let p = e.parentElement; p && p !== document.body; p = p.parentElement)
                if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowX)) return true;
              return false;
            };
            const wide = [...document.querySelectorAll('main *')]
              .filter((e) => {
                const b = e.getBoundingClientRect();
                return b.width > 0 && (b.right > W + 1 || b.left < -1) && !clipped(e);
              })
              .slice(0, 3)
              .map((e) => `${e.tagName}[${e.getAttribute('data-testid') ?? ''}]`);
            return {
              over: document.documentElement.scrollWidth - W,
              katex: document.querySelectorAll('.katex-error').length,
              wide,
            };
          });
          if (res.over > 1 || res.katex || res.wide.length)
            problems.push(`${r}: overflow ${res.over}, katex ${res.katex}, ${res.wide.join(' ')}`);
        }
        expect(problems).toEqual([]);
        expect(errors).toEqual([]);
      });
});

test.describe('visualisation completion (Release Q1, D-79)', () => {
  test('functions: domain and vertical asymptotes over the view', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/viz');
    await page.getByTestId('fn-f').fill('sqrt(x-2)');
    await page.getByTestId('fn-g').fill('1/(x-1)');
    await expect(page.getByTestId('fn-domain-f-set')).toHaveText(/^\[2, 6⋯\]$/);
    await expect(page.getByTestId('fn-domain-g-set')).toHaveText(/^\[⋯−6, 1\) ∪ \(1, 6⋯\]$/);
    await expect(page.getByTestId('fn-poles-g')).toHaveText('x ≈ 1');
  });

  test('3D vectors: exact cross product, perpendicularity and the triple product', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/labs?l=linear-algebra&p=space');
    await expect(page.getByTestId('vec3-cross')).toHaveAttribute('data-value', '6,-3,1'); // (1,2,0) × (0,1,3)
    await expect(page.getByTestId('vec3-svg')).toBeVisible();
    await page.getByTestId('vec3-v-0').fill('-2');
    await page.getByTestId('vec3-v-1').fill('1');
    await page.getByTestId('vec3-v-2').fill('0');
    await expect(page.getByTestId('vec3-perp')).toHaveAttribute('data-value', 'true'); // (1,2,0)·(−2,1,0) = 0
    await page.getByTestId('vec3-w-toggle').check();
    await expect(page.getByTestId('vec3-triple')).toBeVisible();
    await expect(page.getByTestId('vec3-results').locator('.katex-error')).toHaveCount(0);
    await page.getByRole('button', { name: 'Parallel' }).click();
    await expect(page.getByTestId('vec3-parallel')).toHaveAttribute('data-value', 'true');
    await expect(page.getByTestId('vec3-triple')).toHaveCount(0);
    await page.getByRole('button', { name: 'Three in one plane' }).click();
    await expect(page.getByTestId('vec3-coplanar')).toHaveAttribute('data-value', 'true');
  });

  test('distributions: exact binomial and uniform probabilities, the normal approximately', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/labs?l=probability&p=distributions');
    await page.getByTestId('dist-n').fill('10');
    await page.getByTestId('dist-pden').fill('2');
    await page.getByTestId('dist-b').fill('7');
    await page.getByTestId('dist-a').fill('3');
    await expect(page.getByTestId('dist-prob')).toContainText('0.890625'); // B(10, 1/2): P(3 ≤ X ≤ 7) = 57/64
    await expect(page.getByTestId('dist-svg').locator('[data-inside="1"]')).toHaveCount(5);
    await page.getByTestId('dist-kind').selectOption('uniform');
    await page.getByTestId('dist-ua').fill('1');
    await page.getByTestId('dist-ub').fill('6');
    await page.getByTestId('dist-a').fill('2');
    await page.getByTestId('dist-b').fill('5');
    await expect(page.getByTestId('dist-prob')).toContainText('0.6666'); // 4/6 = 2/3
    await page.getByTestId('dist-kind').selectOption('normal');
    await page.getByTestId('dist-mu').fill('0');
    await page.getByTestId('dist-sigma').fill('1');
    await page.getByTestId('dist-a').fill('-1');
    await page.getByTestId('dist-b').fill('1');
    await expect(page.getByTestId('dist-prob')).toContainText('0.6827');
    await expect(page.getByTestId('dist-shade')).toBeVisible();
  });

  test('logic circuit: drawn from the truth-table expression; the output follows the inputs', async ({ page }) => {
    await setLocal(page, { language: 'ar' });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('./#/labs?l=digital-logic');
    await page.getByTestId('bool-f').fill("A'B + AB'");
    await expect(page.getByTestId('circuit-gates')).toHaveText('5');
    await expect(page.getByTestId('circuit-out')).toHaveText('0');
    await page.getByTestId('circuit-in-A').click();
    await expect(page.getByTestId('circuit-out')).toHaveText('1');
    await page.getByTestId('circuit-in-B').click();
    await expect(page.getByTestId('circuit-out')).toHaveText('0');
    await page.getByTestId('bool-f').fill('A ^ B ^ C');
    await expect(page.getByTestId('circuit-gates')).toHaveText('1'); // one 3-input XOR (parity)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});

// ------------------------------------------------------------------------------------------------ 3.5.1 (D-80)

/** Every learning session in this browser's results database (read directly, as the app stores them). */
const dbSessions = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ id: string; activity: string; status: string; activeMs: number }[]>((resolve) => {
        const r = indexedDB.open('algevia-results');
        r.onsuccess = () => {
          const db = r.result;
          if (!db.objectStoreNames.contains('sessions')) return resolve([]);
          const q = db.transaction('sessions').objectStore('sessions').getAll();
          q.onsuccess = () => {
            resolve(q.result);
            db.close();
          };
        };
        r.onerror = () => resolve([]);
      }),
  );

interface ResumeCase {
  kind: string;
  /** opens the page and shows a puzzle ready to play */
  open: (page: Page) => Promise<void>;
  /** some progress (a few moves, a hint or pencil marks) */
  progress: (page: Page) => Promise<void>;
  /** the visible state that must come back exactly */
  sig: (page: Page) => Promise<string>;
  /** solves the rest of the puzzle */
  finish: (page: Page) => Promise<void>;
}

const sudokuP = generateSudokuBatch(4, 2, 1, 'r1').puzzles[0];
const cwDict = JSON.parse(readFileSync('public/data/dictionaries/en-3.json', 'utf8')).entries as DictEntry[];
const cwP = generateCrossword(cwDict, 'en', 1, 'r1')!;
const nsP = generateNumberSearch(1, 'r1')!;
const slP = generateSliding(1, 'r1')!;
const memP = generateMemory(1, 'r1')!;

const RESUME_CASES: ResumeCase[] = [
  {
    kind: 'sudoku',
    open: async (page) => {
      await page.goto('./#/sudoku');
      await page.locator('select').first().selectOption('4');
      await page.locator('input[type=number]').fill('1');
      await page.locator('input.code').fill('r1');
      await page.getByRole('button', { name: 'Generate' }).click();
      await page.getByTestId('sudoku-solve').click();
      await expect(page.getByTestId('sudoku-play')).toBeVisible();
    },
    progress: async (page) => {
      const empty = sudokuP.puzzle.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
      const cell = (i: number) => page.getByTestId('sudoku-play').locator(`input[data-cell="${i}"]`);
      await cell(empty[0]).fill(String(sudokuP.solution[empty[0]]));
      await page.getByTestId('sudoku-pencil').click();
      await cell(empty[1]).fill('1');
      await cell(empty[1]).fill('3');
      await page.getByTestId('sudoku-pencil').click();
      await expect(page.locator(`[data-notes="1,3"]`)).toHaveCount(1); // pencil marks are drawn
    },
    sig: (page) =>
      page
        .getByTestId('sudoku-play')
        .evaluate((g) =>
          [...g.querySelectorAll('input')]
            .map((i, k) => `${i.value}${(g.children[k] as HTMLElement).dataset.notes ?? ''}`)
            .join('|'),
        ),
    finish: async (page) => {
      const cells = page.getByTestId('sudoku-play').locator('input');
      for (let i = 0; i < sudokuP.solution.length; i++)
        if (!sudokuP.puzzle[i] && (await cells.nth(i).inputValue()) !== String(sudokuP.solution[i]))
          await cells.nth(i).fill(String(sudokuP.solution[i]));
      await expect(page.getByTestId('sudoku-progress')).toContainText('Solved');
    },
  },
  {
    kind: 'crossword',
    open: async (page) => {
      await page.goto('./#/crosswords');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Crosswords'); // the page before has the same fields
      await page.locator('select').nth(1).selectOption('1');
      await page.locator('input.code').fill('r1');
      await page.getByRole('button', { name: 'Generate' }).click();
      await page.getByTestId('cw-solve').click();
      await expect(page.getByTestId('crossword-play')).toBeVisible();
    },
    progress: async (page) => {
      const w = cwP.words[0];
      for (let k = 0; k < [...w.norm].length; k++)
        await page
          .locator(`[data-rc="${w.r + (w.dir === 'D' ? k : 0)},${w.c + (w.dir === 'A' ? k : 0)}"]`)
          .fill([...w.norm][k]);
      await expect(page.getByTestId('cw-progress')).toContainText(`1 of ${cwP.words.length}`);
    },
    sig: (page) =>
      page
        .getByTestId('crossword-play')
        .evaluate((g) => [...g.querySelectorAll('input')].map((i) => i.value || '.').join('')),
    finish: async (page) => {
      for (let r = 0; r < cwP.rows; r++)
        for (let c = 0; c < cwP.cols; c++) {
          const ch = cwP.grid[r][c];
          if (ch === null) continue;
          const el = page.locator(`[data-rc="${r},${c}"]`);
          if ((await el.inputValue()) !== ch) await el.fill(ch);
        }
      await expect(page.getByTestId('cw-progress')).toContainText('Solved');
    },
  },
  {
    kind: 'numsearch',
    open: async (page) => {
      await page.goto('./#/logic?k=numsearch&l=1&s=r1');
      await expect(page.getByTestId('logic-id')).toHaveText(nsP.id);
    },
    progress: async (page) => {
      const cell = (r: number, c: number) =>
        page.getByTestId('numsearch-grid').locator(`[data-cell="${r * nsP.n + c}"]`);
      for (const x of nsP.targets.slice(0, 2)) {
        const L = x.digits.length - 1;
        await cell(x.r, x.c).click();
        await cell(x.r + x.dr * L, x.c + x.dc * L).click();
      }
      await page.getByTestId('logic-hint').click();
      await expect(page.getByTestId('logic-status')).toContainText(`2 of ${nsP.targets.length} correct`);
    },
    sig: async (page) =>
      (
        await page
          .getByTestId('numsearch-list')
          .locator('li')
          .evaluateAll((l) => l.map((e) => e.className))
      ).join('|') +
      (await page.getByTestId('numsearch-grid').evaluate((g) => g.querySelectorAll('[class*="bg-"]').length)),
    finish: async (page) => {
      const cell = (r: number, c: number) =>
        page.getByTestId('numsearch-grid').locator(`[data-cell="${r * nsP.n + c}"]`);
      for (const x of nsP.targets.slice(2)) {
        const L = x.digits.length - 1;
        await cell(x.r, x.c).click();
        await cell(x.r + x.dr * L, x.c + x.dc * L).click();
      }
      await expect(page.getByTestId('logic-status')).toContainText('Solved');
    },
  },
  {
    kind: 'sliding',
    open: async (page) => {
      await page.goto('./#/logic?k=sliding&l=1&s=r1');
      await expect(page.getByTestId('logic-id')).toHaveText(slP.id);
    },
    progress: async (page) => {
      for (const tile of slP.solution.slice(0, 2))
        await page.getByTestId('sliding-board').locator(`[data-tile="${tile}"]`).click();
      await expect(page.getByTestId('sliding-moves')).toContainText('moves: 2');
    },
    sig: async (page) =>
      (await page.getByTestId('sliding-board').evaluate((b) => [...b.children].map((e) => e.textContent).join(','))) +
      (await page.getByTestId('sliding-moves').innerText()).split('·')[1],
    finish: async (page) => {
      for (const tile of slP.solution.slice(2))
        await page.getByTestId('sliding-board').locator(`[data-tile="${tile}"]`).click();
      await expect(page.getByTestId('logic-status')).toContainText('Solved');
    },
  },
  {
    kind: 'memory',
    open: async (page) => {
      await page.goto('./#/logic?k=memory&l=1&s=r1');
      await expect(page.getByTestId('logic-id')).toHaveText(memP.id);
    },
    progress: async (page) => {
      const card = (i: number) => page.getByTestId('memory-board').locator(`[data-card="${i}"]`);
      await card(0).click();
      await card(memP.partner[0]).click(); // one pair matched
      const other = memP.cards.findIndex((_, i) => i !== 0 && i !== memP.partner[0]);
      await card(other).click(); // an interrupted turn: one card face up when the puzzle is left
      await expect(page.getByTestId('memory-moves')).toContainText('1 of');
    },
    sig: async (page) =>
      (
        await page
          .getByTestId('memory-board')
          .locator('[data-card]')
          .evaluateAll((l) => l.map((e) => (e.className.includes('success') ? 'M' : '-')))
      ).join('') + (await page.getByTestId('memory-moves').innerText()),
    finish: async (page) => {
      const card = (i: number) => page.getByTestId('memory-board').locator(`[data-card="${i}"]`);
      const done = new Set([0, memP.partner[0]]);
      for (let i = 0; i < memP.cards.length; i++) {
        if (done.has(i)) continue;
        await card(i).click();
        await card(memP.partner[i]).click();
        done.add(i).add(memP.partner[i]);
      }
      await expect(page.getByTestId('logic-status')).toContainText('Solved');
    },
  },
];

test.describe('resumable puzzles (3.5.1, D-80)', () => {
  for (const c of RESUME_CASES)
    test(`${c.kind}: leave, resume from Home, refresh, resume on its page, complete once`, async ({ page }) => {
      await setLocal(page, { language: 'en' });
      await c.open(page);
      await c.progress(page);
      await expect(page.getByTestId('save-state')).toHaveAttribute('data-state', 'saved');
      const before = await c.sig(page);
      const msBefore = (await dbSessions(page))[0].activeMs;
      // 3. leave its page — 4. resume from Home — 5. exact state
      await page.goto('./#/dashboard');
      await page.waitForTimeout(2500); // time away from the puzzle is never counted
      const item = page.getByTestId('continue-item');
      await expect(item).toHaveCount(1);
      await expect(item).toHaveAttribute('data-kind', 'puzzle');
      await expect(item).toContainText('Paused puzzle');
      const msLeft = (await dbSessions(page))[0].activeMs; // stored when the page was left
      const back = Date.now();
      await item.getByTestId('continue-resume').click();
      await expect.poll(() => c.sig(page)).toBe(before);
      // 6. refresh — 7. the page offers the puzzle again and restores it exactly
      await page.reload();
      await expect(page.getByTestId('resume-offer')).toBeVisible();
      await expect(page.getByTestId('resume-label')).toContainText('Paused puzzle');
      await page.getByTestId('resume-go').click();
      await expect.poll(() => c.sig(page)).toBe(before);
      const sessions = await dbSessions(page);
      expect(sessions).toHaveLength(1); // one session throughout, never a copy
      expect(msLeft).toBeGreaterThanOrEqual(msBefore);
      expect(sessions[0].activeMs).toBeGreaterThanOrEqual(msLeft);
      // at most the time since the return was added, however slow the computer is: the 2.5 s away were not
      expect(sessions[0].activeMs - msLeft).toBeLessThanOrEqual(Date.now() - back);
      // 11. complete it — 12. exactly one completed result
      await c.finish(page);
      await expect.poll(async () => (await dbSessions(page)).map((s) => s.status)).toEqual(['completed']);
      await page.goto('./#/history');
      await expect(page.getByTestId('history-row')).toHaveCount(1);
      await page.goto('./#/dashboard');
      await expect(page.getByTestId('continue-item')).toHaveCount(0);
    });

  test('closing and reopening the browser (persistent profile), offline: every puzzle resumes exactly', async ({
    browser,
  }, info) => {
    test.setTimeout(240_000);
    const dir = mkdtempSync(join(tmpdir(), 'algevia-profile-'));
    const base = (info.project.use.baseURL as string) ?? 'http://127.0.0.1:4173/';
    const launch = () =>
      chromium.launchPersistentContext(dir, {
        channel: info.project.use.channel,
        headless: true,
        viewport: { width: 1366, height: 900 },
      });
    void browser;
    let ctx = await launch();
    let page = ctx.pages()[0] ?? (await ctx.newPage());
    await page.addInitScript(() => {
      if (!localStorage.getItem('algevia:v2:settings'))
        localStorage.setItem('algevia:v2:settings', JSON.stringify({ language: 'en' }));
    });
    await page.goto(base + '#/dashboard');
    await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).active, null, { timeout: 30_000 });
    await page.reload();
    const sigs: Record<string, string> = {};
    for (const c of RESUME_CASES) {
      await c.open(page);
      await c.progress(page);
      await expect(page.getByTestId('save-state')).toHaveAttribute('data-state', 'saved');
      sigs[c.kind] = await c.sig(page);
    }
    await page.goto(base + '#/dashboard');
    await ctx.close(); // 8. the browser is closed
    ctx = await launch();
    await ctx.setOffline(true); // 10. and reopened without a connection
    page = ctx.pages()[0] ?? (await ctx.newPage());
    await page.goto(base + '#/workspace');
    const list = page.getByTestId('unfinished-item');
    await expect(list).toHaveCount(RESUME_CASES.length);
    for (const c of RESUME_CASES) {
      await page.goto(base + '#/workspace');
      await page.getByTestId('unfinished-filter').selectOption(c.kind);
      await expect(list).toHaveCount(1);
      await list.getByTestId('unfinished-resume').click();
      await expect.poll(() => c.sig(page), { message: c.kind }).toBe(sigs[c.kind]); // 9. restored exactly
    }
    // completed offline: one result, and the list no longer offers it
    const sliding = RESUME_CASES.find((c) => c.kind === 'sliding')!;
    await page.goto(base + '#/workspace');
    await page.getByTestId('unfinished-filter').selectOption('sliding');
    await list.getByTestId('unfinished-resume').click();
    await expect.poll(() => sliding.sig(page)).toBe(sigs.sliding);
    await sliding.finish(page);
    await page.goto(base + '#/workspace');
    await expect(list).toHaveCount(RESUME_CASES.length - 1);
    expect((await dbSessions(page)).filter((s) => s.activity === 'sliding').map((s) => s.status)).toEqual([
      'completed',
    ]);
    await ctx.close();
    rmSync(dir, { recursive: true, force: true });
  });

  test('several unfinished puzzles: filter, sort, restart and discard after confirmation', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    for (const s of ['m1', 'm2']) {
      const p = generateSliding(1, s)!;
      await page.goto(`./#/logic?k=sliding&l=1&s=${s}`);
      await expect(page.getByTestId('logic-id')).toHaveText(p.id);
      await page.getByTestId('sliding-board').locator(`[data-tile="${p.solution[0]}"]`).click();
      await expect(page.getByTestId('save-state')).toHaveAttribute('data-state', 'saved');
    }
    // a new puzzle never replaced the first one
    await page.goto('./#/workspace');
    const list = page.getByTestId('unfinished-item');
    await expect(list).toHaveCount(2);
    await page.getByTestId('unfinished-sort').selectOption('old');
    await expect(list.first()).toContainText('Sliding');
    // discard asks first; the session stays in the history as abandoned
    await list.first().getByTestId('unfinished-discard').click();
    await expect(list).toHaveCount(2);
    await list.first().getByTestId('unfinished-discard-confirm').click();
    await expect(list).toHaveCount(1);
    // restart asks first; the attempt is ended (kept), and the same puzzle opens as a new attempt
    await list.first().getByTestId('unfinished-restart').click();
    await list.first().getByTestId('unfinished-restart-confirm').click();
    await expect(page).toHaveURL(/#\/logic\?k=sliding/);
    await expect(page.getByTestId('sliding-moves')).toContainText('moves: 0');
    await expect
      .poll(async () => (await dbSessions(page)).map((s) => s.status).sort())
      .toEqual(['abandoned', 'completed']);
    await page.goto('./#/history');
    await expect(page.getByTestId('history-row')).toHaveCount(1); // abandoned sessions are not listed as results
  });

  test('damaged saved progress is explained, never repaired; it can be discarded', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await page.goto('./#/logic?k=sliding&l=1&s=r1');
    await page.getByTestId('sliding-board').locator(`[data-tile="${slP.solution[0]}"]`).click();
    await expect(page.getByTestId('save-state')).toHaveAttribute('data-state', 'saved');
    // an impossible arrangement (two tiles swapped) written into the play record
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const r = indexedDB.open('algevia-results');
          r.onsuccess = () => {
            const st = r.result.transaction('play', 'readwrite').objectStore('play');
            const g = st.getAll();
            g.onsuccess = () => {
              const rec = g.result[0];
              const b = rec.state.board as number[];
              const i = b.findIndex((v) => v !== 0);
              const j = b.findIndex((v, k) => v !== 0 && k > i);
              [b[i], b[j]] = [b[j], b[i]];
              st.put(rec).onsuccess = () => resolve();
            };
          };
        }),
    );
    await page.goto('./#/workspace');
    await page.getByTestId('unfinished-resume').click();
    await expect(page.getByTestId('resume-problem')).toContainText('damaged or incomplete');
    await expect(page).toHaveURL(/#\/workspace/);
    await page.getByTestId('resume-problem-discard').click();
    await page.getByTestId('resume-problem-discard-confirm').click();
    await expect(page.getByTestId('unfinished-item')).toHaveCount(0);
  });

  test('when the device cannot store data, the puzzle says so instead of losing progress silently', async ({
    page,
  }) => {
    await setLocal(page, { language: 'en' });
    await page.addInitScript(() => {
      indexedDB.open = () => {
        throw new Error('storage disabled');
      };
    });
    await page.goto('./#/logic?k=sliding&l=1&s=r1');
    await page.getByTestId('sliding-board').locator(`[data-tile="${slP.solution[0]}"]`).click();
    await expect(page.getByTestId('save-state')).toHaveAttribute('data-state', 'memory');
    await expect(page.getByTestId('save-state')).toContainText('Unable to save on this device');
  });

  test('Arabic: Sudoku pencil marks and the resume offer read right to left', async ({ page }) => {
    await setLocal(page, { language: 'ar' });
    await page.goto('./#/sudoku');
    await page.locator('select').first().selectOption('4');
    await page.locator('input[type=number]').fill('1');
    await page.locator('input.code').fill('r1');
    await page.getByRole('button', { name: 'توليد' }).click();
    await page.getByTestId('sudoku-solve').click();
    await RESUME_CASES[0].progress(page);
    await expect(page.getByTestId('save-state')).toHaveText('محفوظ على هذا الجهاز');
    await page.reload();
    await expect(page.getByTestId('resume-offer')).toContainText('استئناف اللغز');
    await expect(page.getByTestId('resume-offer')).toContainText('بدء لغز جديد');
    await expect(page.getByTestId('resume-offer')).toContainText('إدارة الألغاز غير المكتملة');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.getByTestId('resume-go').click();
    await expect(page.locator('[data-notes="1,3"]')).toHaveCount(1);
  });
});

test.describe('Hidden Password word search (3.5.1, FB-10)', () => {
  const dictOf = (l: 'en' | 'ar') =>
    JSON.parse(readFileSync(`public/data/dictionaries/${l}-3.json`, 'utf8')).entries as DictEntry[];
  /** drags across one listed word, from its first to its last letter (logical coordinates) */
  const drag = async (page: Page, w: { r: number; c: number; dr: number; dc: number; norm: string }) => {
    const grid = page.getByTestId('ws-grid');
    const n = [...w.norm].length - 1;
    await grid.locator(`[data-r="${w.r}"][data-c="${w.c}"]`).hover();
    await page.mouse.down();
    await grid.locator(`[data-r="${w.r + w.dr * n}"][data-c="${w.c + w.dc * n}"]`).hover();
    await page.mouse.up();
  };
  const open = async (page: Page, lang: 'en' | 'ar', seed: string) => {
    await page.goto('./#/wordsearch');
    await expect(page.getByTestId('ws-mode')).toHaveValue('password'); // the default game
    await page.locator('select').nth(1).selectOption(lang);
    await page.locator('select').nth(2).selectOption('8');
    await page.locator('select').nth(3).selectOption('easy');
    await page.locator('input.code').fill(seed);
    await page.getByTestId('ws-generate').click();
    await expect(page.getByTestId('ws-grid')).toBeVisible();
  };

  for (const lang of ['en', 'ar'] as const)
    test(`${lang}: words, then the password; a wrong guess is kept on resume; one result; explained after solving`, async ({
      page,
    }) => {
      const p = generatePasswordWordSearch(dictOf(lang), {
        language: lang,
        size: 8,
        difficulty: 'easy',
        theme: null,
        seed: `e2e-${lang}`,
      }).puzzle!;
      const pw = p.password!;
      await setLocal(page, { language: lang });
      await open(page, lang, `e2e-${lang}`);
      await expect(page.getByTestId('ws-pw-mode')).toBeVisible();
      await expect(page.getByTestId('ws-pw')).toContainText(String([...pw.norm].length));
      // the password is not on the page before it is solved
      expect(await page.locator('body').innerText()).not.toContain(pw.word);
      for (const w of p.words.slice(0, 2)) await drag(page, w);
      await page.getByTestId('ws-pw-input').fill('x'.repeat([...pw.norm].length));
      await page.getByTestId('ws-pw-check').click();
      await expect(page.getByTestId('ws-pw-feedback')).toBeVisible();
      await expect(page.getByTestId('ws-pw-attempts')).toContainText('1');
      await expect(page.getByTestId('save-state')).toHaveAttribute('data-state', 'saved');
      // refresh: the page offers the paused puzzle; found words and the attempt come back, the password does not
      await page.reload();
      await page.getByTestId('resume-go').click();
      await expect(page.getByTestId('ws-words').locator('li[data-found="true"]')).toHaveCount(2);
      await expect(page.getByTestId('ws-pw-attempts')).toContainText('1');
      expect(await page.locator('body').innerText()).not.toContain(pw.word);
      for (const w of p.words.slice(2)) await drag(page, w);
      await expect(page.getByTestId('ws-words').locator('li[data-found="false"]')).toHaveCount(0);
      // every word found is not completion: the password is never revealed automatically
      expect(await page.locator('body').innerText()).not.toContain(pw.word);
      expect((await dbSessions(page)).map((s) => s.status)).toEqual(['active']);
      await page.getByTestId('ws-pw-input').fill(pw.word);
      await page.getByTestId('ws-pw-check').click();
      await expect(page.getByTestId('ws-pw-result')).toContainText(pw.word);
      await expect(page.getByTestId('ws-pw-explain')).toBeVisible();
      await expect(page.getByTestId('ws-grid').locator('[data-pw]')).toHaveCount([...pw.norm].length);
      await expect.poll(async () => (await dbSessions(page)).map((s) => s.status)).toEqual(['completed']);
      await page.goto('./#/history');
      await expect(page.getByTestId('history-row')).toHaveCount(1);
    });

  test('showing the password counts as assistance; combinations without support explain why', async ({ page }) => {
    await setLocal(page, { language: 'en' });
    await open(page, 'en', 'e2e-show');
    await page.getByTestId('ws-pw-show').click();
    await expect(page.getByTestId('ws-pw-result')).toBeVisible();
    await expect(page.getByTestId('save-state')).toHaveAttribute('data-state', 'saved');
    await page.goto('./#/wordsearch');
    await page.locator('select').nth(2).selectOption('20');
    await page.locator('select').nth(3).selectOption('hard');
    const note = page.getByTestId('ws-pw-unsupported');
    if (await note.count()) await expect(page.getByTestId('ws-generate')).toBeDisabled();
  });
});

test('Hidden Password workbook: Arabic and English question pages with empty boxes, keys with the password', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await setLocal(page, { language: 'en' });
  await page.goto('./#/workbook');
  await page.getByRole('button', { name: 'Word Search', exact: true }).click();
  await page.getByRole('button', { name: 'Word Search', exact: true }).click();
  await wbSection(page, 0).getByRole('button', { name: 'Remove section' }).click();
  await expect(page.getByTestId('wb-section')).toHaveCount(2);
  for (const [i, lang] of [
    [0, 'en'],
    [1, 'ar'],
  ] as const) {
    await wbSet(page, i, 'Language', lang);
    await expect(wbSection(page, i).getByTestId('wb-ws-mode')).toHaveValue('password'); // new sections: Hidden Password
    await expect(wbSection(page, i).getByTestId('wb-ws-pwlen')).toBeVisible();
    await wbSection(page, i).getByRole('spinbutton', { name: 'Custom' }).fill('2');
    await wbSection(page, i).getByTestId('wb-per-page').selectOption('1');
  }
  await wbSection(page, 1).getByTestId('wb-ws-clue').uncheck();
  const bytes = await buildPdf(page, 'workbook-hidden-password');
  const sizes = await pageSizes(bytes);
  expect(sizes.length).toBeGreaterThanOrEqual(4 + 1); // 4 puzzle pages and at least one key page
  const { count } = await renderPdf(page, bytes, 'workbook-hidden-password', [1, 3, sizes.length]);
  expect(count).toBe(sizes.length);
});

// Algevia 4.0 Release AA (D-90): found by the review of all pages, kept by these tests
for (const language of ['en', 'ar'] as const)
  test(`the filter chooses what is shown and changes nothing else, also while practising (${language})`, async ({
    page,
  }) => {
    const s = STRINGS[language];
    await setLocal(page, { language });
    await loadBatch(page, { category: 'C04', level: '1', quantity: '10' });
    const none = page.getByTestId('practice-no-match');
    const filter = page.getByLabel(s['practice.filter']);
    const level = page.getByRole('combobox', { name: s['common.level'], exact: true });
    const clear = () =>
      none.locator('..').getByRole('button', { name: s['practice.clearFilter'], exact: true }).click(); // beside the sentence
    for (const view of ['single', 'batch']) {
      await page.getByRole('combobox', { name: s['practice.mode'], exact: true }).selectOption(view);
      // the batch lists ten exercises; the single view counts them beside the one that it shows
      const shown = () =>
        view === 'batch'
          ? expect(page.getByTestId('exercise')).toHaveCount(10)
          : expect(page.getByText('1 / 10', { exact: true })).toBeVisible();
      await shown();
      for (const narrow of [() => filter.fill('zzz'), () => level.selectOption('5')]) {
        await narrow();
        await expect(none).toContainText('10');
        await expect(page.getByRole('button', { name: s['practice.nextEx'] })).toHaveCount(0);
        await expect(page.getByTestId('exercise')).toHaveCount(0);
        await clear();
        await shown();
        await expect(filter).toHaveValue('');
        await expect(level).toHaveValue('all');
      }
    }
    // one practice, whatever the filter does in between: before, its answers were lost and a second one began
    await page.getByRole('radio', { name: s['assess.activity.practice'] }).click();
    const items = page.getByTestId('practice-item');
    const answer = async (k: number) => {
      for (const input of await items.nth(k).locator('input').all()) await input.fill('999999');
      await items.nth(k).getByTestId('check').click();
      await expect(items.nth(k).getByTestId('outcome')).toBeVisible();
    };
    const id = await items.first().getAttribute('data-id');
    await answer(0);
    await filter.fill('zzz');
    await expect(none).toBeVisible();
    await clear();
    await expect(items.first()).toHaveAttribute('data-id', id!);
    await expect(items.first().getByTestId('outcome')).toBeVisible();
    await answer(1);
    await page.goto('./#/history');
    await expect(page.getByTestId('history-row')).toHaveCount(1);
    await expect(page.getByTestId('row-score')).toContainText('0/2');
  });

test('a number field can be emptied and typed again; what does not fit is corrected on leaving it', async ({
  page,
}) => {
  await setLocal(page, { language: 'en' });
  await page.goto('./#/tests');
  const field = page.getByTestId('tests-quantity');
  const start = await field.inputValue();
  await field.fill('');
  await expect(field).toHaveValue(''); // before, "1" stood here at once and "25" became "125"
  await field.blur();
  await expect(field).toHaveValue(start);
  await field.fill('');
  await field.pressSequentially('25');
  await expect(field).toHaveValue('25');
  await field.fill('500');
  await field.blur();
  await expect(field).toHaveValue('100');
});

test('an answer without a name is shown without one: practice, history, Mistake Bank', async ({ page }) => {
  await setLocal(page, { language: 'en' });
  for (const category of ['C15', 'C19']) {
    await loadBatch(page, { category, level: '1', quantity: '10' });
    await page.getByRole('radio', { name: 'Practice' }).click();
    const item = typedItem(page);
    await answerWrong(item);
    await expect(item).not.toContainText('null');
  }
  for (const [hash, id] of [
    ['history', 'history-row'],
    ['review', 'review-entry'],
  ]) {
    await page.goto(`./#/${hash}`);
    await expect(page.getByTestId(id)).toHaveCount(2);
    for (const entry of await page.getByTestId(id).all()) {
      await entry.getByRole('button', { expanded: false }).first().click();
      await expect(entry).toContainText('999999');
      await expect(entry, hash).not.toContainText('null');
    }
  }
});

// ---------------------------------------------------------------- Algevia 4.0 Release AA (D-90): answer fields

test.describe('answer fields (Release AA, D-90)', () => {
  test.beforeEach(({ page }) => setLocal(page, { language: 'en' }));
  /** Ten exercises to answer; returns the fields of the first one that has such a field. */
  const practise = async (page: Page, category: string, level: string, selector: string) => {
    await page.goto(`./#/${category.startsWith('CS') ? 'cs' : 'math'}`);
    await page.reload();
    await page.locator('select').first().selectOption(category);
    await page.locator('select').nth(1).selectOption(level);
    await page.locator('select').nth(2).selectOption('10');
    await page.locator('input.code').first().fill('typing');
    await page.getByRole('button', { name: 'New batch' }).click();
    await expect(page.getByTestId('exercise')).toHaveCount(10);
    await page.getByRole('radio', { name: 'Practice' }).click();
    const form = page
      .getByTestId('answer-form')
      .filter({ has: page.locator(selector) })
      .first();
    await expect(form).toBeVisible();
    return form.locator(selector);
  };

  // the older tests put a whole answer into a field at once; a reader types one letter after the other
  test('every kind keeps the focus while it is filled in, key by key', async ({ page }) => {
    test.slow();
    const typed = 'input[type=text], input:not([type])';
    for (const [category, level, selector, text] of [
      ['C04', '1', typed, '-12'],
      ['C22', '1', typed, '3/4'],
      ['CS25', '3', '[data-testid$="-table"] input', 'ab1'],
    ] as const) {
      const field = (await practise(page, category, level, selector)).first();
      await field.click();
      await page.keyboard.type(text);
      await expect(field, category).toHaveValue(text);
      await expect(field).toBeFocused();
    }
    const radio = await practise(page, 'CS28', '5', 'input[type=radio]');
    await radio.first().focus();
    for (const i of [1, 2]) {
      await page.keyboard.press('ArrowDown');
      await expect(radio.nth(i)).toBeChecked();
      await expect(radio.nth(i)).toBeFocused();
    }
    const items = await practise(page, 'CS24', '1', '[data-testid$="-order-item"]');
    const moved = (await items.first().getAttribute('data-item'))!;
    await items.first().getByRole('button').last().focus();
    for (const i of [1, 2]) {
      await page.keyboard.press('Enter');
      await expect(items.nth(i)).toHaveAttribute('data-item', moved);
    }
    const held = () => document.activeElement?.closest('[data-item]')?.getAttribute('data-item');
    expect(await page.evaluate(held)).toBe(moved);
  });

  test('a query typed for one question of a test stays with it, also when it was not run', async ({ page }) => {
    await page.goto('./#/cs?c=CS19');
    await page.locator('select').nth(2).selectOption('10');
    await page.getByRole('radio', { name: 'Test' }).click();
    await page.getByTestId('start-test').click();
    const sql = page.locator('[data-testid$="-sql-query"]');
    const before = await sql.inputValue();
    await sql.fill('SELECT 1');
    await page.getByTestId('test-next').click();
    await expect(sql).toHaveValue(before);
    await sql.fill('SELECT 2');
    await page.getByTestId('test-nav').getByRole('button').first().click();
    await expect(sql).toHaveValue('SELECT 1');
  });

  test('a number above the limit counts as the limit while the field still has the focus', async ({ page }) => {
    await page.goto('./#/tests');
    await page.getByTestId('tests-level-mode').selectOption('counts');
    const field = page.getByTestId('tests-dist-1');
    await field.click();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('5000');
    await expect(page.getByTestId('tests-dist-result')).toContainText('100');
    await page.keyboard.press('Tab');
    await expect(field).toHaveValue('100');
  });
});
