// AUD-020: two crosswords per page — placement keeps the order, fills halves, and gives a crossword whose clues do not
// fit half a page a page of its own.
import { describe, expect, it } from 'vitest';
import { placeCrosswords } from '../../src/pdf/layout.ts';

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
