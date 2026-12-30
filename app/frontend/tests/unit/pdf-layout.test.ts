// AUD-020: two crosswords per page — placement keeps the order, fills halves, and gives a crossword whose clues do not
// fit half a page a page of its own.
import { describe, expect, it } from 'vitest';
import { placeCrosswords, wrapWords } from '../../src/pdf/layout.ts';

describe('placeCrosswords', () => {
  it('one per page: every crossword starts a new page', () => {
    expect(placeCrosswords([true, true, false], 1)).toEqual([
      { newPage: true, slot: 'full' },
      { newPage: true, slot: 'full' },
      { newPage: true, slot: 'full' },
    ]);
  });

  it('two per page: halves are filled in order', () => {
    expect(placeCrosswords([true, true, true], 2)).toEqual([
      { newPage: true, slot: 0 },
      { newPage: false, slot: 1 },
      { newPage: true, slot: 0 },
    ]);
  });

  it('two per page: a crossword that does not fit half a page gets its own page and the next starts a new page', () => {
    expect(placeCrosswords([true, false, true, true, false], 2)).toEqual([
      { newPage: true, slot: 0 },
      { newPage: true, slot: 'full' },
      { newPage: true, slot: 0 },
      { newPage: false, slot: 1 },
      { newPage: true, slot: 'full' },
    ]);
  });

  it('page count for n crosswords that all fit is ceil(n / 2)', () => {
    for (let n = 0; n <= 9; n++) {
      const pages = placeCrosswords(new Array<boolean>(n).fill(true), 2).filter((p) => p.newPage).length;
      expect(pages).toBe(Math.ceil(n / 2));
    }
  });
});

// FB-01/FB-02 (owner feedback, D-62): Sudoku per-page counts 1–9 in both orientations, exact margins down to 0 and
// the shelf packing of compact answer keys.
import {
  KEY_HEAD_PT,
  RULES_LINE,
  SUDOKU_PER_PAGE,
  belowRules,
  clampMargin,
  contentBox,
  flowKeys,
  gridArrangement,
  mm,
  packShelves,
  pageDims,
  sudokuLayoutFits,
  type Box,
} from '../../src/pdf/layout.ts';

describe('Sudoku page layouts', () => {
  for (const orientation of ['portrait', 'landscape'] as const)
    for (const pageSize of ['A4', 'Letter'] as const)
      it(`${pageSize} ${orientation}: every count 1–9 fits a 9×9 legibly at margins 0 and 15 mm`, () => {
        for (const marginMm of [0, 15])
          for (const n of SUDOKU_PER_PAGE) {
            const r = sudokuLayoutFits(9, n, { pageSize, orientation, marginMm });
            expect(r.fits, `${n} @ ${marginMm}`).toBe(true);
            expect(r.cols * r.rows).toBeGreaterThanOrEqual(n);
          }
      });

  it('landscape swaps the page dimensions', () => {
    expect(pageDims({ pageSize: 'A4', orientation: 'landscape' })).toEqual([841.89, 595.28]);
  });

  it('margins are exact and clamped to 0–30 mm in 0.5 mm steps; 0 leaves no hidden margin', () => {
    expect(clampMargin(-3)).toBe(0);
    expect(clampMargin(31)).toBe(30);
    expect(clampMargin(12.3)).toBe(12.5);
    const o = {
      pageSize: 'A4' as const,
      orientation: 'portrait' as const,
      titleSize: 16,
      pageNumbers: true,
      gridLine: 0.6,
    };
    const zero = contentBox({ ...o, marginMm: 0 });
    // only half of the thickest grid line is kept back from the paper edge (so the outer line is not cut)
    expect(zero.x0).toBeCloseTo(0.75, 5);
    expect(zero.x1).toBeCloseTo(595.28 - 0.75, 5);
    const ten = contentBox({ ...o, marginMm: 10 });
    expect(ten.x0 - zero.x0).toBeCloseTo(mm(10), 5);
  });

  it('the chosen arrangement keeps every grid inside the content box', () => {
    const box = contentBox({
      pageSize: 'A4',
      orientation: 'landscape',
      marginMm: 0,
      titleSize: 16,
      pageNumbers: true,
      gridLine: 0.6,
    });
    for (let n = 1; n <= 9; n++) {
      const a = gridArrangement(n, box, 9);
      expect(a.cols * a.cell * 9 + (a.cols - 1) * 14).toBeLessThanOrEqual(box.x1 - box.x0 + 1e-6);
      expect(a.rows * (a.cell * 9 + 12) + (a.rows - 1) * 14).toBeLessThanOrEqual(box.y1 - box.y0 + 1e-6);
    }
  });
});

describe('answer-key shelf packing', () => {
  const box: Box = { x0: 0, y0: 0, x1: 300, y1: 300 };
  const items = Array.from({ length: 10 }, () => ({ w: 90, h: 100 }));

  it('fills rows in reading order and breaks pages, every item inside the box', () => {
    const p = packShelves(items, box, false, 10);
    expect(p.slice(0, 3).map((x) => x.x)).toEqual([0, 100, 200]);
    expect(new Set(p.map((x) => x.page))).toEqual(new Set([0, 1]));
    for (const x of p) {
      expect(x.x).toBeGreaterThanOrEqual(0);
      expect(x.x + 90).toBeLessThanOrEqual(300 + 1e-6);
      expect(x.yTop - 100).toBeGreaterThanOrEqual(0 - 1e-6);
    }
    expect(p.filter((x) => x.page === 0)).toHaveLength(6); // 3 per row, 2 rows of 100 + gap fit in 300
  });

  it('right to left for Arabic workbooks', () => {
    const p = packShelves(items.slice(0, 3), box, true, 10);
    expect(p.map((x) => x.x)).toEqual([210, 110, 10]);
  });
});

describe('answer keys of several sections one after another (design 3, D-90)', () => {
  const box: Box = { x0: 20, y0: 30, x1: 320, y1: 430 };
  const keys = (n: number, w = 90, h = 100) => Array.from({ length: n }, () => ({ w, h }));
  /** Every item and name inside the box, no two on top of each other, and each name right above a row of its section. */
  const check = (sections: { w: number; h: number }[][], rtl = false) => {
    const { heads, places } = flowKeys(sections, box, rtl, 10);
    const rects = [
      ...heads.map((h) => ({ page: h.page, x0: box.x0, x1: box.x1, y1: h.yTop, y0: h.yTop - KEY_HEAD_PT })),
      ...places.flatMap((ps, s) =>
        ps.map((p, i) => ({
          page: p.page,
          x0: p.x,
          x1: p.x + sections[s][i].w,
          y1: p.yTop,
          y0: p.yTop - sections[s][i].h,
        })),
      ),
    ];
    for (const [i, a] of rects.entries()) {
      expect(a.x0).toBeGreaterThanOrEqual(box.x0 - 1e-6);
      expect(a.x1).toBeLessThanOrEqual(box.x1 + 1e-6);
      expect(a.y0).toBeGreaterThanOrEqual(box.y0 - 1e-6);
      expect(a.y1).toBeLessThanOrEqual(box.y1 + 1e-6);
      for (const b of rects.slice(i + 1))
        expect(a.page !== b.page || a.x1 <= b.x0 || b.x1 <= a.x0 || a.y0 >= b.y1 || b.y0 >= a.y1).toBe(true);
    }
    for (const h of heads)
      expect(places[h.section].some((p) => p.page === h.page && p.yTop === h.yTop - KEY_HEAD_PT)).toBe(true);
    // every section is named on every page it stands on
    places.forEach((ps, s) => {
      const on = new Set(ps.map((p) => p.page));
      expect(heads.filter((h) => h.section === s).map((h) => h.page)).toEqual(sections.length > 1 ? [...on] : []);
    });
    return { heads, places, pages: 1 + Math.max(...rects.map((r) => r.page)) };
  };

  it('short sections share a page instead of taking one each', () => {
    const { pages, heads } = check([keys(2), keys(3), keys(1)]);
    expect(pages).toBe(1);
    expect(heads.map((h) => h.section)).toEqual([0, 1, 2]);
  });
  it('a name is never left alone at the foot, and stands again where its section goes on', () => {
    // two rows of 100 and a name leave 170 of 400: the next section starts there, and its second row turns the page
    const { heads } = check([keys(6), keys(6)]);
    expect(heads.map((h) => [h.section, h.page])).toEqual([[0, 0], [1, 0], [1, 1]]); // prettier-ignore
    // 60 left: no room for a name and a row, so both go to the next page
    expect(check([keys(3, 90, 300), keys(1)]).heads.map((h) => h.page)).toEqual([0, 1]);
  });
  it('one section alone has no name and is packed like before', () => {
    const items = keys(10);
    expect(check([items]).places[0]).toEqual(packShelves(items, box, false, 10));
    expect(flowKeys([items], box, true, 10).places[0]).toEqual(packShelves(items, box, true, 10));
  });
  it('a row moves as a whole with its tallest key; an oversized key still gets a page', () => {
    const { places } = check([
      [
        { w: 90, h: 250 },
        { w: 90, h: 60 },
      ],
      [
        { w: 90, h: 60 },
        { w: 90, h: 200 },
      ],
    ]);
    expect(places[1].map((p) => p.page)).toEqual([1, 1]);
    expect(flowKeys([keys(1), keys(2, 90, 900)], box, false, 10).places[1].map((p) => p.page)).toEqual([1, 1]);
  });
  it('many random sections, both directions', () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
    for (let i = 0; i < 200; i++)
      check(
        Array.from({ length: 1 + rnd(6) }, () =>
          Array.from({ length: 1 + rnd(12) }, () => ({ w: 20 + rnd(280), h: 20 + rnd(350) })),
        ),
        i % 2 === 1,
      );
  });
  it('the band of the rules is taken from the top only, and only when there are rules', () => {
    expect(belowRules(box, '')).toEqual(box);
    const b = belowRules(box, 'word '.repeat(40));
    expect(b).toEqual({ ...box, y1: b.y1 });
    expect((box.y1 - b.y1 - 8) / RULES_LINE).toBeGreaterThanOrEqual(3);
  });
});

describe('wrapWords (clues and instructions)', () => {
  const width = (s: string) => s.length;
  it('fills the lines, loses nothing, and no line is wider than allowed', () => {
    expect(wrapWords('one two three four five', 9, width, 1)).toEqual([['one', 'two'], ['three'], ['four', 'five']]);
    expect(wrapWords('  ', 9, width, 1)).toEqual([]);
  });
  it('cuts a word that is wider than the line (a clue without spaces ran into the next column)', () => {
    const long = 'x'.repeat(120);
    const lines = wrapWords(`see ${long} here`, 30, width, 1);
    for (const l of lines) expect(l.join(' ').length).toBeLessThanOrEqual(30);
    expect(lines.flat().join('')).toBe(`see${long}here`);
    // a letter keeps its marks: Arabic with vowel signs, and signs made of several characters
    for (const x of ['بِسُرْعَةٍ', '👩‍🏫👩‍🏫👩‍🏫']) {
      const parts = wrapWords(x, 6, width, 1).flat();
      expect(parts.join('')).toBe(x);
      for (const y of parts) expect(y).not.toMatch(/^[\p{M}\u200d]/u);
    }
  });
});
