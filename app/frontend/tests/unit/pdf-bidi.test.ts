// R-014: on a right-to-left PDF line every word is split into runs drawn in the right font and order. A word with
// Arabic letters used to be drawn whole with the Arabic font, whose files are Arabic-only subsets: the "(" of
// "(المحيط" (all fonts but Amiri), the ")" of "العربي)", the ":" of "قال:" and the digits of "1187م" printed as
// boxes. Neutral words such as "...)" were drawn left to right without mirroring.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { describe, expect, it } from 'vitest';
import { visualRuns } from '../../src/pdf/bidi.ts';
import { guardNullAnchors } from '../../src/pdf/fontkitFix.ts';
import { PDF_ARABIC_FONTS, PDF_LATIN_FONTS } from '../../src/pdf/fonts.ts';

const FRONT = resolve(import.meta.dirname, '../..');
type Font = { layout: (s: string) => { glyphs: { id: number }[] } };
const load = (id: string, subset: 'arabic' | 'latin', weight = 400) => {
  const f = fontkit.create(
    readFileSync(join(`node_modules/@fontsource/${id}/files/${id}-${subset}-${weight}-normal.woff`)),
  );
  guardNullAnchors(f); // as the PDF builder does (R-015)
  return f as unknown as Font;
};
function join(p: string) {
  return resolve(FRONT, p);
}
// dictionary 2.0 (frozen, replays) and 3.0 (new puzzles, D-69): both are printed
const dict = (lang: 'ar' | 'en') =>
  [`${lang}.json`, `${lang}-3.json`].flatMap(
    (f) =>
      (
        JSON.parse(readFileSync(join(`public/data/dictionaries/${f}`), 'utf8')) as {
          entries: { clue: string; length: number }[];
        }
      ).entries,
  );
// every word the crossword PDF prints on an Arabic page: numbered clues with their length, headings, title, page label
const AR_WORDS = [
  ...new Set([
    ...dict('ar').flatMap((e, i) => `${i + 1}. ${e.clue} (${e.length} - 2)`.split(/\s+/)),
    ...'Algevia — كلمات متقاطعة مفتاح الحل سودوكو أفقي عمودي الصفحة 12'.split(' '),
  ]),
];
const EN_WORDS = [...new Set(dict('en').flatMap((e, i) => `${i + 1}. ${e.clue} (${e.length})`.split(/\s+/)))];
const notdef = (f: Font, s: string) => f.layout(s).glyphs.some((g) => g.id === 0);

describe('visualRuns (one word on an RTL line, left to right as drawn)', () => {
  const v = (t: string) => visualRuns(t, true).map((r) => `${r.arabic ? 'ar' : 'la'}:${r.text}`);
  it('splits brackets and punctuation from Arabic letters and mirrors them', () => {
    expect(v('(المحيط')).toEqual(['ar:المحيط', 'la:)']);
    expect(v('العربي)')).toEqual(['la:(', 'ar:العربي']);
    expect(v('قال:')).toEqual(['la::', 'ar:قال']);
  });
  it('keeps digits and Latin letters left to right', () => {
    expect(v('1187م')).toEqual(['ar:م', 'la:1187']);
    expect(v('H2O')).toEqual(['la:H2O']);
    expect(v('2030')).toEqual(['la:2030']);
  });
  it('neutrals take the line direction: mirrored and reversed', () => {
    expect(v('...)')).toEqual(['la:(...']);
    expect(v('(...')).toEqual(['la:...)']);
    expect(v('(6)')).toEqual(['la:(6)']);
    expect(v('1.')).toEqual(['la:.1']); // "1." read from the right, as a browser shows it
    expect(v('—')).toEqual(['la:—']);
  });
  it('plain Arabic words stay one run; LTR lines are unchanged', () => {
    expect(v('الرياض')).toEqual(['ar:الرياض']);
    expect(visualRuns('(6)', false)).toEqual([{ text: '(6)', arabic: false }]);
    expect(visualRuns('1.', false)).toEqual([{ text: '1.', arabic: false }]);
  });
  it('the runs of a word hold exactly its characters', () => {
    for (const w of AR_WORDS) {
      const runs = visualRuns(w, true);
      expect([...runs.map((r) => r.text).join('')].sort().join(''), w).toBe(
        [...w.replace(/[()[\]{}<>«»]/g, (c) => ({ '(': ')', ')': '(' })[c as '(' | ')'] ?? c)].sort().join(''),
      );
    }
  });
});

describe('every printed word has a glyph in the font that draws it (no boxes)', () => {
  it('the defect: the Arabic font files have no ")", ":" or digits — whole-word drawing gave boxes', () => {
    for (const id of PDF_ARABIC_FONTS)
      for (const w of ['العربي)', 'قال:', '1187م']) expect(notdef(load(id, 'arabic'), w), `${id} ${w}`).toBe(true);
  });
  const latin = PDF_LATIN_FONTS.flatMap((id) => [load(id, 'latin', 400), load(id, 'latin', 700)]);
  for (const id of PDF_ARABIC_FONTS) {
    it(`Arabic clues in ${id}`, () => {
      const ar = load(id, 'arabic');
      const missing: string[] = [];
      for (const w of AR_WORDS)
        for (const r of visualRuns(w, true))
          for (const f of r.arabic ? [ar] : latin) if (notdef(f, r.text)) missing.push(`${w} → ${r.text}`);
      expect(missing).toEqual([]);
    });
  }
  it('English clues in every Latin font', () => {
    const missing = EN_WORDS.flatMap((w) =>
      visualRuns(w, false).flatMap((r) => latin.filter((f) => notdef(f, r.text)).map(() => w)),
    );
    expect([...new Set(missing)]).toEqual([]);
  });
});
