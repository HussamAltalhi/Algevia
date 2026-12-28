// Shared browser probes for mathematical typography (AUD-005) and formula layout (AUD-005/AUD-006).
// Used by the regression spec (tests/e2e/math-layout.spec.ts) and the evidence tool (tests/visual/*.visual.ts).
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import katex from 'katex';

/** Representative formulas: every symbol class the brief lists plus the shapes the corpus uses. */
export const FIXTURE: { label: string; tex: string }[] = [
  { label: 'neq (corpus form)', tex: 'D = -64 \\neq 0' },
  { label: 'relations', tex: 'a = b,\\; a \\neq b,\\; x \\le y,\\; x \\ge y' },
  { label: 'operators', tex: '\\pm 3,\\; 5 - 2,\\; 2 \\times 3,\\; 6 \\div 2,\\; a\\cdot b' },
  {
    label: 'roots and big operators',
    tex: '\\sqrt{2},\\; \\sqrt[3]{x},\\; \\sum_{i=1}^{n} i,\\; \\int_{0}^{1} x\\,dx',
  },
  { label: 'constants', tex: '\\pi,\\; \\infty,\\; 0123456789' },
  { label: 'fractions, powers, indices', tex: '\\frac{1}{2} + \\dfrac{3}{4} - x^{2} + a_{ij} + A^{-1} + A^{T}' },
  { label: 'matrix', tex: 'A = \\begin{bmatrix} 1 & -2 & \\frac{3}{2} \\\\ 3 & 4 & -5 \\end{bmatrix}' },
  { label: 'determinant', tex: '\\begin{vmatrix} 1 & 2 \\\\ 3 & 4 \\end{vmatrix} = -2' },
  { label: 'augmented', tex: '\\left[\\begin{array}{rr|r} 2 & 3 & 27 \\\\ -6 & -5 & -61 \\end{array}\\right]' },
  { label: 'brackets', tex: '\\left( x + 1 \\right) \\left[ x \\right] \\left\\{ x \\right\\} |x|' },
];

const OPTS = { throwOnError: false, trust: false, strict: 'ignore' as const, output: 'html' as const };

/** Insert the fixture into <main> exactly as the app's MathTex component renders it. */
export async function injectFixture(page: Page, display = false) {
  const html = FIXTURE.map(
    (f) =>
      `<p data-fixture="${f.label}"><span dir="ltr" class="math ${display ? 'math-block' : ''}">${katex.renderToString(f.tex, { ...OPTS, displayMode: display })}</span></p>`,
  ).join('');
  await page.evaluate((h) => {
    document.getElementById('math-fixture')?.remove();
    const d = document.createElement('section');
    d.id = 'math-fixture';
    // inkOutside looks at 16 px around a formula: the page's own content (the arrow of the breadcrumb) stays out of them
    d.style.paddingBottom = '32px';
    d.innerHTML = h;
    document.querySelector('main')!.prepend(d);
  }, html);
  await katexFontsLoaded(page);
}

/** Wait until every KaTeX font face has finished loading and the page has re-laid out.
 * `document.fonts.ready` alone is not enough over a network: it can resolve before layout has even requested the
 * faces, and the first measurement then sees KaTeX's own CSS fallbacks (Times New Roman, Cambria Math). */
export async function katexFontsLoaded(page: Page) {
  await page.evaluate(async () => {
    void document.body.offsetHeight;
    const faces = [...document.fonts].filter((f) => f.family.replace(/["']/g, '').startsWith('KaTeX_'));
    await Promise.all(faces.map((f) => f.load().catch(() => undefined)));
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

export interface FontUse {
  family: string;
  glyphs: number;
  sample: string;
}

/** Fonts the browser actually used to draw text inside the matching .katex trees (Chromium CDP). */
export async function platformFontsIn(page: Page, rootSelector: string): Promise<FontUse[]> {
  const n = await page.evaluate((sel) => {
    let k = 0;
    for (const root of document.querySelectorAll(sel))
      for (const el of root.querySelectorAll('.katex-html *')) {
        const own = [...el.childNodes].some((c) => c.nodeType === 3 && (c.textContent ?? '').trim() !== '');
        if (own) el.setAttribute('data-probe', String(k++));
        else el.removeAttribute('data-probe');
      }
    return k;
  }, rootSelector);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
  const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '[data-probe]' });
  const out = new Map<string, FontUse>();
  for (const nodeId of nodeIds) {
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
    const attrs = await cdp.send('DOM.getAttributes', { nodeId });
    const i = attrs.attributes.indexOf('data-probe');
    const text = await page.evaluate(
      (id) => document.querySelector(`[data-probe="${id}"]`)?.textContent ?? '',
      attrs.attributes[i + 1],
    );
    for (const f of fonts) {
      const cur = out.get(f.familyName) ?? { family: f.familyName, glyphs: 0, sample: '' };
      cur.glyphs += f.glyphCount;
      if (cur.sample.length < 40) cur.sample += text;
      out.set(f.familyName, cur);
    }
  }
  await cdp.detach();
  if (nodeIds.length !== n) throw new Error(`probe mismatch ${nodeIds.length} != ${n}`);
  return [...out.values()];
}

/** Font ids from the registry (parsed as text: the module itself uses Vite-only import.meta.glob). An entry may be
 * written on one line or, as Prettier writes the longer ones, one property per line. */
export function registryFonts(script: 'arabic' | 'latin'): string[] {
  const src = readFileSync(new URL('../../src/typography/fonts.ts', import.meta.url), 'utf8');
  return [...src.matchAll(/\{\s*id: '([^']+)',\s*family: '[^']+',\s*script: '(\w+)'/g)]
    .filter((m) => m[2] === script)
    .map((m) => m[1]);
}

export interface FormulaBox {
  where: 'question' | 'answer' | 'solution' | 'other';
  row: number;
  scrollW: number;
  clientW: number;
  overflow: number; // scrollWidth - clientWidth: > 0 means the formula is a scroll container with hidden content
  overflowX: string;
  cellW: number; // width available to the formula's block (its cell or solution panel)
  rowW: number; // full row width (what a stacked layout could give it)
  avail: number; // widest space the layout can give this formula (whole question/answer line, or the solution panel)
  vOverflow: number; // scrollHeight - clientHeight (includes KaTeX's invisible .pstrut struts — informational only)
  glyphClipV: number; // px of visible text (glyph boxes, via Range) cut off above/below the formula box by overflow-y: hidden
}

/** Measure every rendered formula inside the batch list. */
export async function measureFormulas(page: Page): Promise<{ boxes: FormulaBox[]; pageOverflow: number }> {
  return page.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-testid=exercise]')];
    const boxes = [] as FormulaBox[];
    // R-009: one Range for every text node. A Range stays live (the browser updates it on every DOM change) until it
    // is garbage-collected; one per text node — tens of thousands on a 250-row page — made the next DOM change of the
    // page take about a minute, which was measured as the app's load time.
    const range = document.createRange();
    rows.forEach((row, r) => {
      for (const m of row.querySelectorAll<HTMLElement>('.math')) {
        const where = m.closest('[data-testid=solution]')
          ? 'solution'
          : m.closest('[data-testid=answer]')
            ? 'answer'
            : m.closest('[role=cell]') || m.closest('article')
              ? 'question'
              : 'other';
        const cell = (m.closest('[role=cell]') ??
          m.closest('[data-testid=solution]') ??
          m.closest('article') ??
          row) as HTMLElement;
        const cs = getComputedStyle(cell);
        const inner = cell.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        // widest possible space: the whole flex line (batch-main) minus this cell's own non-formula overhead
        const line = (m.closest('[data-testid=solution]') ?? m.closest('.batch-main')) as HTMLElement | null;
        const parent = m.parentElement as HTMLElement;
        const overhead =
          cell.clientWidth -
          parent.clientWidth +
          (parent === cell ? parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) : 0);
        const ms = getComputedStyle(m);
        // negative inline margins let the formula's box (padding box) extend past its parent's content edge
        const marginGain = -(parseFloat(ms.marginLeft) + parseFloat(ms.marginRight));
        const avail =
          (line
            ? line.matches('[data-testid=solution]')
              ? line.clientWidth -
                parseFloat(getComputedStyle(line).paddingLeft) -
                parseFloat(getComputedStyle(line).paddingRight)
              : line.clientWidth - overhead
            : (row as HTMLElement).clientWidth - 64) + marginGain;
        const mb = m.getBoundingClientRect();
        let clip = 0;
        const walker = document.createTreeWalker(m, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          if (!(n.textContent ?? '').replace(/[\u200B\s]/g, '')) continue;
          range.selectNodeContents(n);
          for (const rc of range.getClientRects())
            if (rc.height > 0) clip = Math.max(clip, mb.top - rc.top, rc.bottom - mb.bottom);
        }
        boxes.push({
          where,
          row: r,
          scrollW: m.scrollWidth,
          clientW: m.clientWidth,
          overflow: m.scrollWidth - m.clientWidth,
          overflowX: getComputedStyle(m).overflowX,
          cellW: Math.round(inner),
          rowW: (row as HTMLElement).clientWidth,
          avail: Math.round(avail),
          vOverflow: m.scrollHeight - m.clientHeight,
          glyphClipV: Math.round(Math.max(0, clip) * 10) / 10,
        });
      }
    });
    range.detach(); // a no-op in current browsers; the Range is released with this function's scope
    return { boxes, pageOverflow: document.documentElement.scrollWidth - window.innerWidth };
  });
}

export function summarize(boxes: FormulaBox[]) {
  const over = boxes.filter((b) => b.overflow > 0);
  return {
    formulas: boxes.length,
    overflowing: over.length,
    strayScrollbars: over.filter((b) => b.overflow <= 4).length, // 1-4 px: content actually fits, scrollbar is an artefact
    hiddenPxMax: over.reduce((m, b) => Math.max(m, b.overflow), 0),
    avoidable: over.filter((b) => b.scrollW <= b.rowW - 64).length, // would fit if the row gave the formula its full width
    hiddenButFits: over.filter((b) => b.scrollW <= b.avail).length, // overflowing although the layout could show it whole
    verticalClipped: boxes.filter((b) => b.glyphClipV > 0.5).length, // visible glyphs cut off vertically
    glyphClipMaxPx: boxes.reduce((m, b) => Math.max(m, b.glyphClipV), 0),
    strutOverflowOnly: boxes.filter((b) => b.vOverflow > 0 && b.glyphClipV <= 0.5).length, // invisible struts only
    notScrollable: boxes.filter((b) => b.overflow > 0 && b.overflowX !== 'auto' && b.overflowX !== 'scroll').length,
    byWhere: Object.fromEntries(
      ['question', 'answer', 'solution'].map((w) => [w, over.filter((b) => b.where === w).length]),
    ),
  };
}

/** Pixel check for clipping: screenshot thin bands just outside each formula's box with the formula's normal
 * overflow and with overflow:visible. Any difference means ink of the formula was being cut off (AUD-006). */
export async function inkOutside(page: Page, selector: string, band = 16): Promise<{ checked: number; cut: string[] }> {
  await page.addStyleTag({ content: 'header{position:static!important}' }); // keep the sticky header out of the bands
  const loc = page.locator(selector);
  const n = await loc.count();
  const cut: string[] = [];
  let checked = 0;
  for (let i = 0; i < n; i++) {
    const m = loc.nth(i);
    // in the middle of the screen, so that the bands can be taken from the screen: a full-page picture costs many times more
    await m.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
    const b0 = await m.boundingBox();
    if (!b0 || b0.width < 2 || b0.height < 2) continue;
    const { sy, w, h } = await page.evaluate(() => ({ sy: scrollY, w: innerWidth, h: innerHeight }));
    const onScreen = b0.x + b0.width + band <= w && b0.y >= band && b0.y + b0.height + band <= h;
    const b = onScreen ? b0 : { ...b0, y: b0.y + sy };
    const bands = [
      { x: b.x, y: b.y - band, width: b.width, height: band },
      { x: b.x, y: b.y + b.height, width: b.width, height: band },
      { x: b.x - band, y: b.y, width: band, height: b.height },
      { x: b.x + b.width, y: b.y, width: band, height: b.height },
    ].filter((c) => c.x >= 0 && c.y >= 0);
    const shoot = () =>
      Promise.all(bands.map((clip) => page.screenshot({ clip, fullPage: !onScreen, animations: 'disabled' })));
    const before = await shoot();
    await m.evaluate((el) => {
      (el as HTMLElement).style.overflow = 'visible';
    });
    const after = await shoot();
    await m.evaluate((el) => {
      (el as HTMLElement).style.overflow = '';
    });
    checked++;
    const sides = before
      .map((x, k) => (x.equals(after[k]) ? '' : ['top', 'bottom', 'left', 'right'][k]))
      .filter(Boolean);
    if (sides.length) cut.push(`${(await m.textContent())?.slice(0, 30)} — ink cut at ${sides.join('/')}`);
  }
  return { checked, cut };
}
