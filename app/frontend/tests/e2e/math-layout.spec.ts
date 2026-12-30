// Regression tests for AUD-005 (math typography independent of UI fonts) and AUD-006 (batch layout).
import { test, expect, type Page } from '@playwright/test';
import {
  FIXTURE,
  inkOutside,
  injectFixture,
  katexFontsLoaded,
  measureFormulas,
  platformFontsIn,
  registryFonts,
  summarize,
} from '../helpers/mathprobe.ts';

async function useSettings(page: Page, s: Record<string, unknown>) {
  await page.goto('./#/dashboard');
  await page.evaluate((v) => localStorage.setItem('algevia:v2:settings', JSON.stringify(v)), s);
  await page.reload();
  await page.locator('main').waitFor();
}

/** The practice page. The style sheet of the formulas comes with it: on Home a formula has no KaTeX font yet. */
async function openMath(page: Page) {
  await page.goto('./#/math');
  await page.locator('select').first().waitFor();
}

async function batch(page: Page, cat: string, level: string, quantity = '10') {
  // a fresh page: the practice page now keeps its batch when the user comes back (AUD-013), and a batch still on
  // screen would satisfy the wait below before the new one arrives
  await page.goto('./#/math');
  await page.reload();
  await page.locator('select').first().selectOption(cat);
  await page.locator('select').nth(1).selectOption(level);
  await page.locator('select').nth(2).selectOption(quantity);
  await page.locator('input.code').first().fill('regression');
  await page.getByRole('button', { name: /New batch|دفعة جديدة/ }).click();
  await expect(page.locator('[data-testid=exercise]').first()).toBeVisible();
}

test.describe('AUD-005 mathematical typography', () => {
  // one test per interface language, so that the two halves run side by side (together over 100 s on a busy machine)
  const UI_FONTS = [
    { lang: 'ar', key: 'arabic', fonts: registryFonts('arabic') },
    { lang: 'en', key: 'english', fonts: registryFonts('latin') },
  ];
  test('the font list of the two tests below is complete', () => {
    expect(UI_FONTS.flatMap((x) => x.fonts).length).toBeGreaterThanOrEqual(27);
  });
  for (const { lang, key, fonts } of UI_FONTS)
    test(`every glyph inside a formula is drawn with a KaTeX font, under every UI font (${lang})`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName !== 'chromium', 'uses the Chromium DevTools protocol to read the fonts actually used');
      const problems: string[] = [];
      for (const font of fonts) {
        await useSettings(page, { language: lang, [key]: { family: font } });
        await openMath(page);
        await injectFixture(page);
        for (const f of await platformFontsIn(page, '#math-fixture'))
          if (!f.family.startsWith('KaTeX_'))
            problems.push(`${lang}/${font}: ${f.glyphs} glyph(s) in ${f.family} (${f.sample.slice(0, 20)})`);
      }
      expect(problems).toEqual([]);
    });

  test('digits and operators keep KaTeX_Main and the ≠ glyph is present (computed style, any browser)', async ({
    page,
  }) => {
    for (const [lang, key, font] of [
      ['ar', 'arabic', 'aref-ruqaa'],
      ['en', 'english', 'merriweather'],
    ] as const) {
      await useSettings(page, { language: lang, [key]: { family: font } });
      await openMath(page);
      await injectFixture(page);
      const res = await page.evaluate(() => {
        const katex = [...document.querySelectorAll('#math-fixture .katex-html *')].filter((e) =>
          [...e.childNodes].some((c) => c.nodeType === 3 && /[0-9=+−×÷±≤≥∞]/.test(c.textContent ?? '')),
        );
        return {
          count: katex.length,
          notKatex: katex.map((e) => getComputedStyle(e).fontFamily).filter((f) => !f.startsWith('KaTeX_')),
          neq: [...document.querySelectorAll('#math-fixture .katex-html *')].some((e) =>
            (e.textContent ?? '').includes(''),
          ),
        };
      });
      expect(res.count).toBeGreaterThan(30);
      expect(res.notKatex).toEqual([]);
      expect(res.neq).toBe(true);
    }
    expect(FIXTURE.some((f) => f.tex.includes('\\neq'))).toBe(true);
  });

  test('the ≠ in a real Cramer worked solution uses KaTeX fonts with a decorative Arabic UI font', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'uses the Chromium DevTools protocol');
    await useSettings(page, { language: 'ar', arabic: { family: 'aref-ruqaa' } });
    await batch(page, 'C02', '3', '10');
    await page.locator('[data-testid=exercise]').first().locator('button[aria-expanded]').first().click();
    const sol = page.locator('[data-testid=solution]').first();
    await expect(sol).toBeVisible();
    expect(
      await sol.locator('.katex-html').evaluateAll((els) => els.some((e) => (e.textContent ?? '').includes(''))),
    ).toBe(true);
    await katexFontsLoaded(page);
    const foreign = (await platformFontsIn(page, '[data-testid=solution]')).filter(
      (f) => !f.family.startsWith('KaTeX_'),
    );
    expect(foreign).toEqual([]);
  });
});

test.describe('AUD-006 batch presentation', () => {
  const CASES = [
    { cat: 'C07', level: '5' }, // 4×4 augmented matrices, fractions in the steps
    { cat: 'C02', level: '3' }, // 3×3 determinants
    { cat: 'C13', level: '5' }, // fractional inverses
  ];

  test('no formula is hidden when it would fit, no stray scrollbars, no page-level horizontal scroll', async ({
    page,
  }) => {
    const problems: string[] = [];
    for (const lang of ['en', 'ar']) {
      await useSettings(page, { language: lang });
      for (const width of [360, 768, 1024, 1440])
        for (const c of CASES) {
          await page.setViewportSize({ width, height: 900 });
          await batch(page, c.cat, c.level);
          await page.getByRole('button', { name: /Show all answers|إظهار كل الإجابات/ }).click();
          await page.locator('[data-testid=exercise]').first().locator('button[aria-expanded]').first().click();
          await page.evaluate(() => document.fonts.ready);
          const { boxes, pageOverflow } = await measureFormulas(page);
          const s = summarize(boxes);
          const at = `${lang}/${c.cat}-L${c.level}/${width}px`;
          if (pageOverflow > 0) problems.push(`${at}: page scrolls horizontally by ${pageOverflow}px`);
          if (s.hiddenButFits)
            problems.push(
              `${at}: ${s.hiddenButFits} formula(s) partly hidden although the layout could show them whole`,
            );
          if (s.strayScrollbars) problems.push(`${at}: ${s.strayScrollbars} formula(s) with a 1–4px scrollbar`);
          if (s.notScrollable) problems.push(`${at}: ${s.notScrollable} overflowing formula(s) cannot be scrolled`);
        }
    }
    expect(problems).toEqual([]);
  });

  test('answer and solution sit beside the question when the formula fits and below it when it does not', async ({
    page,
  }) => {
    await useSettings(page, { language: 'en' });
    const beside = async () =>
      page
        .locator('[data-testid=exercise]')
        .first()
        .evaluate((row) => {
          const q = row.querySelector('.batch-q')!.getBoundingClientRect();
          const a = row.querySelector('.batch-a')!.getBoundingClientRect();
          return Math.abs(a.top - q.top) < 2;
        });
    await page.setViewportSize({ width: 1440, height: 900 });
    await batch(page, 'C07', '5');
    expect(await beside()).toBe(true);
    // the wrapping container is presentational: each row still exposes number, exercise, answer and solution cells
    const table = page.getByRole('table');
    await expect(table.getByRole('columnheader')).toHaveCount(4);
    await expect(table.getByRole('row').nth(1).getByRole('cell')).toHaveCount(4);
    await page.setViewportSize({ width: 1024, height: 900 });
    expect(await beside()).toBe(false); // the 4×4 system needs the whole line at 1024 px
    await batch(page, 'C04', '1');
    expect(await beside()).toBe(true); // a one-line equation keeps the side-by-side layout
  });

  test('no visible ink of any formula is cut off (cases braces, brackets, fractions, limits)', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await useSettings(page, { language: 'en' });
    await batch(page, 'C07', '5', '10');
    await page.locator('[data-testid=exercise]').first().locator('button[aria-expanded]').first().click();
    await injectFixture(page);
    await page
      .locator('[data-testid=exercise]')
      .first()
      .evaluate((el) => el.setAttribute('data-probe-row', ''));
    const cut = await inkOutside(page, '#math-fixture .math, [data-probe-row] .math');
    expect(cut.checked).toBeGreaterThan(20);
    expect(cut.cut).toEqual([]);
    // the probe sees a real cut: the last formula of the fixture without its room above and below
    await page.addStyleTag({ content: '#math-fixture p:last-child .math{padding-block:0;height:0.8em}' });
    expect((await inkOutside(page, '#math-fixture p:last-child .math')).cut).toHaveLength(1);
  });

  test('a genuinely wide formula scrolls inside its own box and can be reached from the keyboard', async ({
    page,
    browserName,
  }) => {
    // since R-017 every published formula fits a 360 px phone (drawn at ≥ 81 % if needed); on a 320 px phone the
    // widest matrix-equality questions would need less than 81 %: drawn at 81 %, the rest scrolls in its own box
    await page.setViewportSize({ width: 320, height: 800 });
    await useSettings(page, { language: 'ar' });
    await batch(page, 'C14', '5');
    await page.evaluate(() => document.fonts.ready);
    // the list starts below the controls on a small phone: bring every row near the screen once so it is measured
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 400) {
        scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 25));
      }
    });
    const q = page.locator('[data-testid=exercise] .batch-q .math[style*="--fit: 0.81"]').first();
    await q.scrollIntoViewIfNeeded();
    await expect(q).toBeVisible();
    const m = await q.evaluate((el) => ({
      over: el.scrollWidth - el.clientWidth,
      ox: getComputedStyle(el).overflowX,
      // the formula box stays inside the screen (at 320 px a form field above the list overflows by 3 px: R-018)
      outside: Math.max(0, -el.getBoundingClientRect().left, el.getBoundingClientRect().right - innerWidth),
    }));
    expect(m.over).toBeGreaterThan(0);
    expect(m.ox).toBe('auto');
    expect(m.outside).toBeLessThanOrEqual(0);
    await q.evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
    expect(await q.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    if (browserName === 'chromium') {
      // Chromium/Edge make scroll containers without focusable content keyboard-focusable
      expect(
        await q.evaluate((el) => {
          (el as HTMLElement).focus();
          return document.activeElement === el;
        }),
      ).toBe(true);
    }
  });
});

// R-010: a 4×4 system and its augmented matrix were one formula about twice as wide as a phone, scrolled sideways.
// The pieces now wrap (system above matrix) and the system's operator columns are tighter on narrow screens, so the
// whole question is visible at 360 and 390 px and at 200 % zoom (640 px); a wide screen keeps them side by side.
test.describe('R-010 systems on phones', () => {
  const pieceTops = (page: Page, sel: string) =>
    page
      .locator(sel)
      .first()
      .evaluate((m) => {
        const tops = [...m.querySelectorAll(':scope > .katex, :scope > .katex-display')].map((k) =>
          Math.round(k.getBoundingClientRect().top),
        );
        return { tops, overflow: m.scrollWidth - m.clientWidth, split: m.classList.contains('math-split') };
      });

  test('4×4 Gauss-Jordan and Gaussian questions fit a phone and 200 % zoom without sideways scrolling', async ({
    page,
  }) => {
    const problems: string[] = [];
    for (const lang of ['en', 'ar'])
      for (const width of [360, 390, 640])
        for (const cat of ['C07', 'C08']) {
          await useSettings(page, { language: lang });
          await page.setViewportSize({ width, height: 900 });
          await batch(page, cat, '5');
          const { boxes, pageOverflow } = await measureFormulas(page);
          const q = boxes.filter((b) => b.where === 'question');
          const over = q.filter((b) => b.overflow > 0);
          if (q.length !== 10) problems.push(`${lang}/${cat}/${width}px: ${q.length} questions measured`);
          if (over.length)
            problems.push(
              `${lang}/${cat}/${width}px: ${over.length} question(s) scroll, up to ${Math.max(...over.map((b) => b.overflow))}px`,
            );
          if (pageOverflow > 0) problems.push(`${lang}/${cat}/${width}px: page scrolls by ${pageOverflow}px`);
        }
    expect(problems).toEqual([]);
  });

  test('system and matrix stack on a phone and stay side by side on a wide screen; single view too', async ({
    page,
  }) => {
    await useSettings(page, { language: 'en' });
    await page.setViewportSize({ width: 360, height: 900 });
    await batch(page, 'C07', '5');
    const phone = await pieceTops(page, '[data-testid=exercise] .batch-q .math');
    expect(phone.split).toBe(true);
    expect(phone.tops).toHaveLength(2);
    expect(phone.tops[1]).toBeGreaterThan(phone.tops[0] + 20); // the matrix is below the system
    await page.getByTestId('mode').selectOption('single'); // display mode
    const single = await pieceTops(page, 'main .math-block');
    expect(single.overflow).toBeLessThanOrEqual(0);
    expect(single.tops[1]).toBeGreaterThan(single.tops[0] + 20);

    await page.setViewportSize({ width: 1440, height: 900 });
    await batch(page, 'C07', '5');
    const wide = await pieceTops(page, '[data-testid=exercise] .batch-q .math');
    expect(Math.abs(wide.tops[1] - wide.tops[0])).toBeLessThan(20); // one line, as before
    await page.getByTestId('mode').selectOption('single');
    const wideSingle = await pieceTops(page, 'main .math-block');
    expect(Math.abs(wideSingle.tops[1] - wideSingle.tops[0])).toBeLessThan(20);
  });
});

// Algevia 4.0 Release AA: beside a very short formula the answer had room next to the id line, which broke into pieces
// under it, and the answer lay over the favourite button (3.5.1 as well: 293 px for a row that needs 222)
for (const [language, width] of [
  ['ar', 360],
  ['en', 414],
  ['en', 600],
] as const)
  test(`short exercises on a narrow screen keep their id on one line, nothing lies over a button: ${language}, ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await useSettings(page, { language });
    for (const cat of ['C15', 'C18', 'C22']) {
      await batch(page, cat, '3');
      const faults = await page.locator('[data-testid=exercise]').evaluateAll(async (rows) => {
        const out: string[] = [];
        for (const row of rows) {
          row.scrollIntoView({ block: 'center' });
          await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
          const id = row.querySelector('.batch-meta code')!;
          if (id.getBoundingClientRect().height > 24) out.push(`${id.textContent} is broken into lines`);
          for (const b of row.querySelectorAll('button')) {
            const { left, top, width: w, height: h } = b.getBoundingClientRect();
            for (const [x, y] of [
              [0.5, 0.5],
              [0.15, 0.5],
              [0.85, 0.5],
              [0.5, 0.15],
              [0.5, 0.85],
            ])
              if (!b.contains(document.elementFromPoint(left + w * x, top + h * y)))
                out.push(`${id.textContent}: ${b.ariaLabel ?? b.textContent} is covered at ${x}, ${y}`);
          }
        }
        return out;
      });
      expect(faults, cat).toEqual([]);
    }
  });

// R-017: on phones the row number moves into the id line (the formula gets the row's width) and a formula still
// slightly too wide is drawn smaller, never below 81 %; matrix-equality questions scrolled sideways before (29–33 of
// 50 at 360 px, up to 113 px). Wide screens keep the number column and full-size formulas.
test.describe('R-017 wide formulas on phones', () => {
  const fitted = (page: Page) =>
    page.evaluate(async () => {
      // Every row is brought on screen (content-visibility) and its overflow read there, once no font is loading: a
      // formula fitted before a math font arrived is fitted again when it comes back near the screen, so a reading
      // taken off screen reports formulas that nobody can see (3.5.1 behaves the same when fonts are slow).
      const wide = new Map<Element, string>();
      for (let y = 0; y < document.body.scrollHeight; y += 500) {
        scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 25));
        await document.fonts.ready;
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
        for (const m of document.querySelectorAll<HTMLElement>('[data-testid=exercise] .batch-q .math')) {
          const b = m.getBoundingClientRect();
          if (b.bottom <= 0 || b.top >= innerHeight) continue;
          if (m.scrollWidth > m.clientWidth)
            wide.set(m, `${m.scrollWidth - m.clientWidth} px at ${m.style.getPropertyValue('--fit') || 'unfitted'}`);
          else wide.delete(m);
        }
      }
      const ms = [...document.querySelectorAll<HTMLElement>('[data-testid=exercise] .batch-q .math')];
      const fits = ms.map((m) => parseFloat(m.style.getPropertyValue('--fit') || '1'));
      return {
        n: ms.length,
        // each overflow with the formula's --fit at that moment ("unfitted" = never measured near the screen), so an
        // intermittent failure says whether fitting was skipped or fell short (CL-002 closure, PROGRESS 2026-12-09)
        over: [...wide.values()],
        smaller: fits.filter((f) => f < 1).length,
        min: Math.min(...fits),
        page: document.documentElement.scrollWidth - innerWidth,
      };
    });

  test('matrix-equality questions fit 360 and 390 px phones, drawn at 81 % or more; wide screens unchanged', async ({
    page,
  }) => {
    const problems: string[] = [];
    for (const lang of ['en', 'ar'])
      for (const width of [360, 390, 1440])
        for (const level of ['4', '5']) {
          await useSettings(page, { language: lang });
          await page.setViewportSize({ width, height: 900 });
          await batch(page, 'C14', level, '50');
          await page.evaluate(() => document.fonts.ready);
          const r = await fitted(page);
          const at = `${lang}/C14-L${level}/${width}px`;
          if (r.n !== 50) problems.push(`${at}: ${r.n} questions measured`);
          if (r.over.length) problems.push(`${at}: ${r.over.length} scroll (${r.over.join(', ')})`);
          if (r.min < 0.81) problems.push(`${at}: drawn at ${r.min}`);
          if (width === 1440 && r.smaller) problems.push(`${at}: ${r.smaller} drawn smaller on a wide screen`);
          if (width < 768 && !r.smaller) problems.push(`${at}: nothing drawn smaller (the case this guards)`);
          if (r.page > 0) problems.push(`${at}: page scrolls by ${r.page}px`);
        }
    expect(problems).toEqual([]);
  });

  test('crossing 768 px without reloading: fitted when narrowed, full size again when widened', async ({ page }) => {
    await useSettings(page, { language: 'en' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await batch(page, 'C14', '5', '50');
    await page.evaluate(() => document.fonts.ready);
    expect((await fitted(page)).smaller).toBe(0);
    await page.setViewportSize({ width: 360, height: 900 });
    const phone = await fitted(page);
    expect(phone.smaller).toBeGreaterThan(0);
    expect(phone.over).toEqual([]);
    await page.setViewportSize({ width: 1440, height: 900 });
    expect((await fitted(page)).smaller).toBe(0);
  });

  test('the row number sits in the id line on a phone and in its own column on a wide screen', async ({ page }) => {
    await useSettings(page, { language: 'ar' });
    const layout = () =>
      page
        .locator('[data-testid=exercise]')
        .first()
        .evaluate((row) => {
          const no = row.querySelector('.batch-no')!.getBoundingClientRect();
          const meta = row.querySelector('.batch-meta')!.getBoundingClientRect();
          const q = row.querySelector('.batch-q')!.getBoundingClientRect();
          const r = row.getBoundingClientRect();
          return {
            numberInMetaLine:
              no.top < meta.bottom && no.bottom > meta.top && no.left < meta.right && no.right > meta.left,
            questionWidthShare: q.width / r.width,
          };
        });
    await page.setViewportSize({ width: 360, height: 900 });
    await batch(page, 'C04', '1');
    const phone = await layout();
    expect(phone.numberInMetaLine).toBe(true);
    expect(phone.questionWidthShare).toBeGreaterThan(0.97); // the whole row
    await page.setViewportSize({ width: 1440, height: 900 });
    await batch(page, 'C04', '1');
    expect((await layout()).numberInMetaLine).toBe(false);
  });
});

// R-009: the layout probe used one DOM Range per text node. Ranges stay live until garbage-collected and the browser
// updates every live one on each DOM change, so after measuring a 250-row page the next batch took about a minute —
// measured, and reported, as the app's load time. The probe must leave no more than one Range behind.
test('the formula probe does not leave a live Range per text node (R-009)', async ({ page }) => {
  await useSettings(page, { language: 'en' });
  await batch(page, 'C07', '3', '10');
  await page.evaluate(() => {
    const w = window as unknown as { ranges: number };
    w.ranges = 0;
    const create = document.createRange.bind(document);
    document.createRange = () => {
      w.ranges++;
      return create();
    };
  });
  const { boxes } = await measureFormulas(page);
  expect(boxes.length).toBeGreaterThanOrEqual(10);
  expect(await page.evaluate(() => (window as unknown as { ranges: number }).ranges)).toBeLessThanOrEqual(1);
});

// R-013: with every solution open on a 250-row page, laying out ~4,500 formulas the reader cannot see blocked the page
// for 4–17 s. Rows outside the viewport are now skipped by the browser (content-visibility) until they come near it;
// they keep their place in the page, in find-in-page and in the accessibility tree, and print in full.
test('a 250-row page lays out only the rows near the viewport, and prints them all (R-013)', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await useSettings(page, { language: 'en' });
  await batch(page, 'C07', '5', '1000');
  await page.locator('select:has(option[value="250"])').last().selectOption('250');
  await expect(page.locator('[data-testid=exercise]')).toHaveCount(250);
  await page.getByRole('button', { name: 'Show all answers' }).click();
  await page.getByRole('button', { name: 'Expand all solutions' }).click();
  await expect(page.locator('[data-testid=solution]')).toHaveCount(250);
  const rendered = () =>
    page.locator('[data-testid=exercise]').evaluateAll((rows) =>
      // a row's content, not the row itself: the row keeps its box, what it holds is skipped
      rows.map((r) =>
        (r.querySelector('.math') as Element & { checkVisibility(o: object): boolean }).checkVisibility({
          contentVisibilityAuto: true,
        }),
      ),
    );
  const before = await rendered();
  expect(before[0]).toBe(true); // on screen
  expect(before.filter((v) => !v).length).toBeGreaterThan(200); // far below: skipped
  // the rows not laid out yet take their estimated size: the page is about as long as it will be once all are shown
  const pageHeight = () => page.evaluate(() => document.documentElement.scrollHeight);
  const estimated = await pageHeight();
  await page.emulateMedia({ media: 'print' }); // lays out every row
  await page.emulateMedia({ media: 'screen' }); // each row now remembers its real size
  const real = await pageHeight();
  expect(estimated / real).toBeGreaterThan(0.75);
  expect(estimated / real).toBeLessThan(1.25);
  // a skipped row is rendered as it comes into view, and its formulas measure as before
  await batch(page, 'C07', '5', '1000'); // a fresh page (it reloads): rows not laid out yet
  await page.locator('select:has(option[value="250"])').last().selectOption('250');
  await page.getByRole('button', { name: 'Show all answers' }).click();
  await page.getByRole('button', { name: 'Expand all solutions' }).click();
  await expect(page.locator('[data-testid=solution]')).toHaveCount(250);
  const last = page.locator('[data-testid=exercise]').last();
  await last.scrollIntoViewIfNeeded(); // a reader jumping to the end lands on the last row
  await expect.poll(async () => (await rendered())[249]).toBe(true);
  expect(
    await last
      .locator('.math')
      .first()
      .evaluate((m) => m.getBoundingClientRect().width),
  ).toBeGreaterThan(0);
  // printing lays out every row
  await page.emulateMedia({ media: 'print' });
  expect((await rendered()).every(Boolean)).toBe(true);
  await page.emulateMedia({ media: 'screen' });
});
