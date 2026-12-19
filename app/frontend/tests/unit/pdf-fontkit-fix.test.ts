// R-015: fontkit crashed on Aref Ruqaa Ink's final "ج" (a NULL mark anchor). The guard makes such a subtable not
// apply (as HarfBuzz does) and changes nothing for any other font or word. Own file: the guard patches fontkit's
// shared GPOS processor, so the unguarded state must be measured before anything applies it.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { describe, expect, it } from 'vitest';
import { guardNullAnchors } from '../../src/pdf/fontkitFix.ts';
import { PDF_ARABIC_FONTS } from '../../src/pdf/fonts.ts';

const FRONT = resolve(import.meta.dirname, '../..');
type Font = {
  layout: (s: string) => {
    glyphs: { id: number }[];
    positions: { xAdvance: number; xOffset: number; yOffset: number }[];
  };
};
const load = (id: string) =>
  fontkit.create(
    readFileSync(resolve(FRONT, `node_modules/@fontsource/${id}/files/${id}-arabic-400-normal.woff`)),
  ) as unknown as Font;
// dictionary 2.0 (frozen, replays) and 3.0 (new puzzles, D-69): both are printed
const entries = ['ar.json', 'ar-3.json'].flatMap(
  (f) =>
    (
      JSON.parse(readFileSync(resolve(FRONT, `public/data/dictionaries/${f}`), 'utf8')) as {
        entries: { word: string; clue: string }[];
      }
    ).entries,
);
// what the crossword PDF shapes with the Arabic font: clue words, headings, and every answer letter alone (grid cells)
const WORDS = [
  ...new Set([
    ...entries.flatMap((e) => e.clue.split(/\s+/)),
    ...entries.flatMap((e) => [...e.word]),
    ...'كلمات متقاطعة مفتاح الحل سودوكو أفقي عمودي الصفحة'.split(' '),
  ]),
].filter((w) => /[؀-ۿ]/.test(w));
const shape = (f: Font, w: string) => {
  try {
    const r = f.layout(w);
    return JSON.stringify([r.glyphs.map((g) => g.id), r.positions]);
  } catch (e) {
    return `THROWS ${(e as Error).message}`;
  }
};

describe('fontkit NULL mark anchors (R-015)', () => {
  const fonts = Object.fromEntries(PDF_ARABIC_FONTS.map((id) => [id, load(id)]));
  const before = Object.fromEntries(PDF_ARABIC_FONTS.map((id) => [id, WORDS.map((w) => shape(fonts[id], w))]));

  it('the defect: without the guard Aref Ruqaa Ink throws on final "ج" (and only that font throws)', () => {
    const ink = before['aref-ruqaa-ink'];
    expect(ink[WORDS.indexOf('ج')]).toMatch(/^THROWS .*xCoordinate/);
    expect(ink[WORDS.indexOf('الخليج')]).toMatch(/^THROWS/);
    for (const id of PDF_ARABIC_FONTS.filter((f) => f !== 'aref-ruqaa-ink'))
      expect(
        before[id].filter((s) => s.startsWith('THROWS')),
        id,
      ).toEqual([]);
  });

  it('with the guard every word and letter shapes in every Arabic font; nothing that shaped before changes', () => {
    for (const id of PDF_ARABIC_FONTS) guardNullAnchors(fonts[id]);
    guardNullAnchors(fonts['aref-ruqaa-ink']); // a second call is harmless
    for (const id of PDF_ARABIC_FONTS) {
      const after = WORDS.map((w) => shape(fonts[id], w));
      expect(
        after.filter((s) => s.startsWith('THROWS')),
        id,
      ).toEqual([]);
      const changed = WORDS.filter((_, i) => !before[id][i].startsWith('THROWS') && before[id][i] !== after[i]);
      expect(changed, id).toEqual([]);
    }
  });
});
