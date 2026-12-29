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
  SUDOKU_PER_PAGE,
  clampMargin,
  contentBox,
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
