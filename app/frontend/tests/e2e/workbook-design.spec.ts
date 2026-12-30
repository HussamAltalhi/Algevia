// Algevia 4.0 (H11): a workbook stored with an earlier page design rebuilds exactly as it was. The page contents of both
// entries were hashed on version 3.5.1 (`main` b21298e) for design 1 and on the last release before design 3 (D-90,
// `main` 9bf1515) for design 2; creation dates are not part of a page.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { PDFArray, PDFDocument, PDFRawStream, decodePDFRawStream, type PDFObject } from 'pdf-lib';
import { outputPath } from '../../scripts/evidence.ts';

const base = {
  pageSize: 'A4',
  orientation: 'portrait',
  margin: 15,
  gridLine: 0.6,
  fontScale: 0.55,
  pageNumbers: true,
  ids: true,
  answerKey: 'appended',
  keyLayout: 'compact',
  cover: false,
  coverTitle: '',
  inkSaving: false,
  spacing: 'standard',
};
const ENTRIES = {
  en: {
    seed: 'classic-en',
    config: {
      ...base,
      cover: true,
      coverTitle: 'Family workbook',
      sections: [
        { type: 'sudoku', size: 9, level: 2, qty: 4, perPage: 2 },
        { type: 'crossword', lang: 'en', level: 2, theme: '', qty: 1, perPage: 1 },
        {
          type: 'wordsearch',
          lang: 'en',
          size: 10,
          difficulty: 'easy',
          words: 8,
          theme: '',
          qty: 2,
          perPage: 1,
          mode: 'password',
          pwlen: null,
          clue: true,
        },
        { type: 'logic', kind: 'kakuro', level: 1, qty: 2, perPage: 2 },
      ],
    },
  },
  ar: {
    seed: 'classic-ar',
    config: {
      ...base,
      orientation: 'landscape',
      margin: 5,
      keyLayout: 'full',
      sections: [
        { type: 'wordsearch', lang: 'ar', size: 10, difficulty: 'easy', words: 8, theme: '', qty: 2, perPage: 2 },
        { type: 'crossword', lang: 'ar', level: 1, theme: '', qty: 1, perPage: 1 },
      ],
    },
  },
} as const;
const PINNED = {
  en: '2216b60ac18d3d08d5f6aaf965a02d2a2ad814898948f9fcac5c190d42d37952',
  ar: '545e8f40e9ce6585b61aa4674920e2ae4435f83f2336dbda8ce9c991a6b153f8',
};
const PINNED_2 = {
  en: 'e9fd52b7c6e5dde640d6a8ee2db95da273961dfbb1969e6449f24b2e891b0be0',
  ar: '3a806aabcd9d27221488562b1b378ce1bbdaede9075954b0295f3d42194e4a89',
};

/** One hash over the drawing commands of every page, in order. */
async function pageHash(bytes: Buffer): Promise<{ hash: string; pages: number }> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const h = createHash('sha256');
  for (const p of doc.getPages()) {
    const c = p.node.Contents() as PDFObject | undefined;
    const parts = c instanceof PDFArray ? c.asArray().map((r) => doc.context.lookup(r)) : [c];
    for (const s of parts) if (s instanceof PDFRawStream) h.update(decodePDFRawStream(s).decode());
    h.update(`|${p.getWidth()}x${p.getHeight()}|`);
  }
  return { hash: h.digest('hex'), pages: doc.getPageCount() };
}
async function rebuilt(page: Page, lang: 'en' | 'ar', extra: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(new Date('2026-12-20T10:00:00'));
  await page.goto('./#/typography');
  const { seed, config } = ENTRIES[lang];
  const entry = { at: 1, seed, config: { ...config, ...extra }, produced: 9, requested: 9, dict: '3.0' };
  await page.evaluate(
    ([e, language]) => {
      localStorage.setItem('algevia:v2:settings', JSON.stringify({ language }));
      localStorage.setItem('algevia.workbook.history', JSON.stringify([e]));
    },
    [entry, lang] as const,
  );
  await page.goto('./?w=1#/workbook');
  await page.getByTestId('wb-history').getByRole('button').first().click();
  const frame = page.getByTestId('pdf-preview');
  await expect(frame).toHaveAttribute('src', /^blob:/, { timeout: 120_000 });
  const b64 = await frame.evaluate(async (f) => {
    const b = await (await fetch((f as HTMLIFrameElement).src)).blob();
    return new Promise<string>((r) => {
      const x = new FileReader();
      x.onload = () => r(String(x.result).split(',')[1]);
      x.readAsDataURL(b);
    });
  });
  return Buffer.from(b64, 'base64');
}

for (const lang of ['en', 'ar'] as const)
  test(`${lang}: a workbook stored by an earlier version rebuilds exactly`, async ({ page }) => {
    const got = await pageHash(await rebuilt(page, lang));
    expect(got.hash).toBe(PINNED[lang]);
    // its page design is shown, so a new workbook built from these settings is a deliberate choice
    await expect(page.getByTestId('wb-design')).toHaveValue('1');
  });

for (const lang of ['en', 'ar'] as const)
  test(`${lang}: the refined design keeps the pages of the classic one and is remembered`, async ({ page }) => {
    const classic = await rebuilt(page, lang);
    const refined = await rebuilt(page, lang, { design: 2 });
    writeFileSync(outputPath(`pdf-samples/workbook-refined-${lang}.pdf`), refined);
    writeFileSync(outputPath(`pdf-samples/workbook-classic-${lang}.pdf`), classic);
    const [a, b] = [await pageHash(classic), await pageHash(refined)];
    expect(b.pages).toBe(a.pages);
    expect(b.hash).toBe(PINNED_2[lang]);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('algevia.workbook.history')!));
    expect(stored[0].config.design).toBe(2);
    // the same entry again gives the same pages
    expect((await pageHash(await rebuilt(page, lang, { design: 2 }))).hash).toBe(b.hash);
  });

test('design 3: rules above logic puzzles and shared key pages, both remembered (D-90)', async ({ page }) => {
  const second = await pageHash(await rebuilt(page, 'en', { design: 2 }));
  const file = await rebuilt(page, 'en', { design: 3, rules: true });
  writeFileSync(outputPath('pdf-samples/workbook-design-3-en.pdf'), file);
  const third = await pageHash(file);
  // four sections with compact keys: one page of answers instead of four
  expect(second.pages - third.pages).toBe(3);
  await expect(page.getByTestId('wb-design')).toHaveValue('3');
  // a stored workbook of design 2 stays selectable; a new one is offered design 3 or the classic one
  await expect(page.getByTestId('wb-design').locator('option')).toHaveCount(2);
  const rules = page.getByRole('checkbox', { name: 'Rules above logic puzzles' });
  await expect(rules).toBeChecked();
  expect((await pageHash(await rebuilt(page, 'en', { design: 3, rules: true }))).hash).toBe(third.hash);
  const bare = await pageHash(await rebuilt(page, 'en', { design: 3, rules: false }));
  await expect(rules).not.toBeChecked();
  expect(bare.pages).toBe(third.pages);
  expect(bare.hash).not.toBe(third.hash);
  await rebuilt(page, 'en', { design: 2 });
  await expect(page.getByTestId('wb-design').locator('option')).toHaveCount(3);
  await expect(rules).toHaveCount(0);
});
