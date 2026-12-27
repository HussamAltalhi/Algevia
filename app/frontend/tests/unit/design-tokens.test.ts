// Design System 2.0 (H01, H06): the tokens of src/index.css. Contrast is computed (WCAG 2.2), never judged by eye, and
// the pages may use tokens only, so that both themes and every later change reach the whole app.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../../src', import.meta.url));
const css = readFileSync(join(SRC, 'index.css'), 'utf8');
type Rgb = [number, number, number];
const block = (selector: string): Record<string, Rgb> => {
  const body = new RegExp(`^${selector.replace('.', '\\.')} \\{([\\s\\S]*?)^\\}`, 'm').exec(css)![1];
  return Object.fromEntries(
    [...body.matchAll(/--([\w-]+): (\d+) (\d+) (\d+);/g)].map((m) => [m[1], [+m[2], +m[3], +m[4]] as Rgb]),
  );
};
const light = block(':root');
const dark = { ...light, ...block('.dark') };
const lum = (c: Rgb) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const mix = (a: Rgb, alpha: number, b: Rgb) => a.map((v, i) => v * alpha + b[i] * (1 - alpha)) as Rgb;

const TEXT: [string, string][] = [
  ...['ink', 'sub', 'accent', 'success', 'warning', 'danger', 'info'].flatMap((t) =>
    ['bg', 'surface', 'muted'].map((b) => [t, b] as [string, string]),
  ),
  ['accent-ink', 'accent'],
  ['bar-ink', 'bar'],
  ['bar-sub', 'bar'],
  ...['success', 'warning', 'danger', 'info'].flatMap((s) => [
    [s, `${s}-soft`] as [string, string],
    ['ink', `${s}-soft`] as [string, string],
  ]),
];
// borders of controls and marks of graphs (WCAG 1.4.11)
const MARKS: [string, string][] = ['control', 'viz-1', 'viz-2', 'viz-3', 'accent'].flatMap((t) =>
  ['bg', 'surface'].map((b) => [t, b] as [string, string]),
);

describe.each([
  ['light', light],
  ['dark', dark],
])('design tokens, %s theme', (_, t) => {
  it.each(TEXT)('text %s on %s is at least 4.5:1', (a, b) => {
    expect(contrast(t[a], t[b])).toBeGreaterThanOrEqual(4.5);
  });
  it.each(MARKS)('control or mark %s on %s is at least 3:1', (a, b) => {
    expect(contrast(t[a], t[b])).toBeGreaterThanOrEqual(3);
  });
  it('the tinted current item keeps readable text', () => {
    for (const base of ['surface', 'bg'])
      expect(contrast(t.accent, mix(t.accent, 0.1, t[base]))).toBeGreaterThanOrEqual(4.5);
  });
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9])('ink on highlighter %i is at least 4.5:1', (i) => {
    expect(contrast(t.ink, mix(t[`mark-${i}`], 0.7, t.surface))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('design tokens in use', () => {
  it('the measure itself is right', () => {
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5);
    expect(contrast([119, 119, 119], [255, 255, 255])).toBeCloseTo(4.48, 2);
  });
  it('pages use tokens, not fixed palette colours', () => {
    const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'));
    expect(files.length).toBeGreaterThan(30);
    const fixed =
      /\b(?:bg|text|border|ring|fill|stroke|from|to|divide|outline)-(?:(?:red|green|amber|yellow|blue|emerald|rose|slate|gray|zinc|neutral|stone|orange|lime|indigo|sky|cyan|teal|purple|violet|fuchsia|pink)-\d+|white|black)\b|#[0-9a-f]{6}\b/gi;
    const found = files.flatMap((f) =>
      [...readFileSync(join(SRC, f), 'utf8').matchAll(fixed)].map((m) => `${f.replace(/\\/g, '/')}: ${m[0]}`),
    );
    // the preview frame of a printed page is paper: white in both themes
    expect(found).toEqual(['ui/pages/Workbook.tsx: bg-white']);
  });
});
