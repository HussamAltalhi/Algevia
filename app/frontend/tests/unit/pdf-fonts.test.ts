// R-016: every PDF font choice draws visible Arabic letters. Aref Ruqaa Ink is a colour font (COLR/CPAL): its glyphs
// are colour layers fontkit cannot draw, so its outlines were empty and Arabic text was invisible in the PDF. The PDF
// now draws the outlines of Aref Ruqaa (the same letterforms, in black) when Aref Ruqaa Ink is chosen.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { describe, expect, it } from 'vitest';
import { guardNullAnchors } from '../../src/pdf/fontkitFix.ts';
import { PDF_ARABIC_FONTS, pdfOutlineFont } from '../../src/pdf/fonts.ts';

const FRONT = resolve(import.meta.dirname, '../..');
type Font = {
  layout: (s: string) => { glyphs: { path: { toSVG: () => string } }[]; positions: { xAdvance: number }[] };
};
const load = (id: string) => {
  const f = fontkit.create(
    readFileSync(resolve(FRONT, `node_modules/@fontsource/${id}/files/${id}-arabic-400-normal.woff`)),
  );
  guardNullAnchors(f);
  return f as unknown as Font;
};
// dictionary 2.0 (frozen, replays) and 3.0 (new puzzles, D-69): both are printed
const entries = ['ar.json', 'ar-3.json'].flatMap(
  (f) =>
    (
      JSON.parse(readFileSync(resolve(FRONT, `public/data/dictionaries/${f}`), 'utf8')) as {
        entries: { word: string; clue: string }[];
      }
    ).entries,
);
// answers (grid letters and joined forms), clue words and the labels printed on Arabic pages, Arabic letters only
const WORDS = [
  ...new Set([
    ...entries.flatMap((e) => [e.word, ...e.word]),
    ...entries.flatMap((e) => e.clue.split(/\s+/)),
    ...'كلمات متقاطعة مفتاح الحل سودوكو أفقي عمودي الصفحة'.split(' '),
  ]),
]
  .map((w) => w.replace(/[^؀-ۿ]/g, ''))
  .filter(Boolean);
/** Words in which a glyph that takes up space has no outline (drawn as nothing). */
const invisible = (f: Font) =>
  WORDS.filter((w) => {
    const r = f.layout(w);
    return r.glyphs.some((g, i) => r.positions[i].xAdvance > 0 && !g.path.toSVG().trim());
  });

describe('PDF Arabic fonts draw visible letters (R-016)', () => {
  it('the defect: Aref Ruqaa Ink itself has no outlines (colour font)', () => {
    expect(invisible(load('aref-ruqaa-ink')).length).toBe(WORDS.length);
  });
  it('Aref Ruqaa Ink is drawn with Aref Ruqaa; every other font with itself', () => {
    expect(pdfOutlineFont('aref-ruqaa-ink')).toBe('aref-ruqaa');
    for (const id of PDF_ARABIC_FONTS.filter((f) => f !== 'aref-ruqaa-ink')) expect(pdfOutlineFont(id)).toBe(id);
  });
  for (const id of PDF_ARABIC_FONTS)
    it(`${id}: every answer, letter, clue word and label has outlines`, () => {
      expect(invisible(load(pdfOutlineFont(id)))).toEqual([]);
    });
});
