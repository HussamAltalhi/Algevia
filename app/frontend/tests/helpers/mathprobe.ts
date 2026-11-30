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
  { label: 'roots and big operators', tex: '\\sqrt{2},\\; \\sqrt[3]{x},\\; \\sum_{i=1}^{n} i,\\; \\int_{0}^{1} x\\,dx' },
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
    (f) => `<p data-fixture="${f.label}"><span dir="ltr" class="math ${display ? 'math-block' : ''}">${katex.renderToString(f.tex, { ...OPTS, displayMode: display })}</span></p>`,
  ).join('');
  await page.evaluate((h) => {
    document.getElementById('math-fixture')?.remove();
    const d = document.createElement('section');
    d.id = 'math-fixture';
    d.innerHTML = h;
    document.querySelector('main')!.prepend(d);
  }, html);
  await page.evaluate(() => document.fonts.ready);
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
    const text = await page.evaluate((id) => document.querySelector(`[data-probe="${id}"]`)?.textContent ?? '', attrs.attributes[i + 1]);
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

/** Font ids from the registry (parsed as text: the module itself uses Vite-only import.meta.glob). */
export function registryFonts(script: 'arabic' | 'latin'): string[] {
  const src = readFileSync(new URL('../../src/typography/fonts.ts', import.meta.url), 'utf8');
  return [...src.matchAll(/\{ id: '([^']+)', family: '[^']+', script: '(\w+)'/g)].filter((m) => m[2] === script).map((m) => m[1]);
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
}

/** Measure every rendered formula inside the batch list. */
export async function measureFormulas(page: Page): Promise<{ boxes: FormulaBox[]; pageOverflow: number }> {
  return page.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-testid=exercise]')];
    const boxes = [] as FormulaBox[];
    rows.forEach((row, r) => {
      for (const m of row.querySelectorAll<HTMLElement>('.math')) {
        const where = m.closest('[data-testid=solution]') ? 'solution' : m.closest('[data-testid=answer]') ? 'answer' : m.closest('[role=cell]') || m.closest('article') ? 'question' : 'other';
        const cell = (m.closest('[role=cell]') ?? m.closest('[data-testid=solution]') ?? m.closest('article') ?? row) as HTMLElement;
        const cs = getComputedStyle(cell);
        const inner = cell.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        boxes.push({ where, row: r, scrollW: m.scrollWidth, clientW: m.clientWidth, overflow: m.scrollWidth - m.clientWidth, overflowX: getComputedStyle(m).overflowX, cellW: Math.round(inner), rowW: (row as HTMLElement).clientWidth });
      }
    });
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
    byWhere: Object.fromEntries(['question', 'answer', 'solution'].map((w) => [w, over.filter((b) => b.where === w).length])),
  };
}
