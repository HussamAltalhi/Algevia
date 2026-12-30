// R-016: every PDF font choice draws visible Arabic letters. Aref Ruqaa Ink is a colour font (COLR/CPAL): its glyphs
// are colour layers fontkit cannot draw, so its outlines were empty and Arabic text was invisible in the PDF. The PDF
// now draws the outlines of Aref Ruqaa (the same letterforms, in black) when Aref Ruqaa Ink is chosen.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { describe, expect, it } from 'vitest';
import { guardNullAnchors } from '../../src/pdf/fontkitFix.ts';
import { PRINTABLE_KINDS } from '../../src/engines/logic/index.ts';
import { translate } from '../../src/i18n/strings.ts';
import '../../src/i18n/puzzles.strings.ts';
import { PDF_ARABIC_FONTS, PDF_LATIN_FONTS, pdfOutlineFont } from '../../src/pdf/fonts.ts';
import { RULES_PT, mm, pageDims, rulesLines, wrapWords } from '../../src/pdf/layout.ts';

const FRONT = resolve(import.meta.dirname, '../..');
type Font = {
  unitsPerEm: number;
  layout: (s: string) => { glyphs: { path: { toSVG: () => string } }[]; positions: { xAdvance: number }[] };
};
const load = (id: string, script = 'arabic') => {
  const f = fontkit.create(
    readFileSync(resolve(FRONT, `node_modules/@fontsource/${id}/files/${id}-${script}-400-normal.woff`)),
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

// Design 3 (D-90): the lines above logic puzzles are planned from the length of the text, before a font is known.
describe('the printed rules of logic puzzles keep a readable size', () => {
  for (const [lang, fonts] of [
    ['en', PDF_LATIN_FONTS],
    ['ar', PDF_ARABIC_FONTS],
  ] as const)
    for (const id of new Set(fonts.map(pdfOutlineFont)))
      it(`${lang}, ${id}: at least 8 of ${RULES_PT} points on every page format`, () => {
        const f = load(id, lang === 'ar' ? 'arabic' : 'latin');
        const latin = load('noto-sans', 'latin');
        const known = new Map<string, number>();
        const em = (w: string) => {
          if (!known.has(w)) {
            const by = lang === 'ar' && !/[؀-ۿ]/.test(w) ? latin : f;
            known.set(w, by.layout(w).positions.reduce((a, p) => a + p.xAdvance, 0) / by.unitsPerEm);
          }
          return known.get(w)!;
        };
        for (const [orientation, margin] of [
          ['portrait', 15],
          ['landscape', 15],
          ['portrait', 30],
        ] as const) {
          const x1 = pageDims({ pageSize: 'A4', orientation })[0] - 2 * mm(margin);
          for (const kind of PRINTABLE_KINDS) {
            const text = translate(lang, `logic.rules.${kind}`);
            const planned = rulesLines(text, { x0: 0, x1, y0: 0, y1: 700 });
            const lines = wrapWords(text, x1, (w) => em(w) * 8, em(' ') * 8).length;
            // smaller letters also stand on closer lines
            expect(lines * (8 / RULES_PT), `${kind} ${orientation} ${margin}`).toBeLessThanOrEqual(planned);
          }
        }
      });
});
