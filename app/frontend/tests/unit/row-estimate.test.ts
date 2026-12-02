// R-013: the estimated height of a row not laid out yet follows what the row will show.
import { describe, expect, it } from 'vitest';
import { generateBatch } from '../../src/engines/math/registry.ts';
import { estimateRowPx } from '../../src/ui/rowEstimate.ts';

describe('R-013 row height estimate', () => {
  const [small] = generateBatch({ categoryId: 'C04', difficulty: 1, quantity: 1, seed: 'r013' }).exercises;
  const [large] = generateBatch({ categoryId: 'C07', difficulty: 5, quantity: 1, seed: 'r013' }).exercises;

  it('grows with what is shown: question < answer < open solution', () => {
    for (const ex of [small, large])
      for (const narrow of [false, true]) {
        const q = estimateRowPx(ex, false, false, narrow);
        const a = estimateRowPx(ex, true, false, narrow);
        const s = estimateRowPx(ex, true, true, narrow);
        expect(a).toBeGreaterThanOrEqual(q);
        expect(s).toBeGreaterThan(a);
      }
  });

  it('is taller on a narrow screen, and for a longer worked solution', () => {
    expect(estimateRowPx(large, true, true, true)).toBeGreaterThan(estimateRowPx(large, true, true, false));
    expect(estimateRowPx(large, true, true, false)).toBeGreaterThan(estimateRowPx(small, true, true, false));
  });

  it('a Gauss-Jordan 4×4 solution is estimated at several hundred pixels, a collapsed row near 100', () => {
    expect(estimateRowPx(large, true, true, false)).toBeGreaterThan(500);
    const collapsed = estimateRowPx(small, false, false, false);
    expect(collapsed).toBeGreaterThan(90);
    expect(collapsed).toBeLessThan(160);
  });

  it('AUD-030: a compact row, and one whose instruction is shown above the table, are estimated shorter', () => {
    for (const narrow of [false, true]) {
      const full = estimateRowPx(small, false, false, narrow); // default: instruction on the row, not compact
      const compact = estimateRowPx(small, false, false, narrow, { compact: true, instruction: true });
      const shared = estimateRowPx(small, false, false, narrow, { compact: true, instruction: false });
      expect(compact).toBeLessThan(full);
      expect(shared).toBeLessThan(compact);
    }
    // measured 2026-12-02 at 1366 px: a one-line compact row with a shared instruction is 59 px (61 in Arabic)
    const oneLine = estimateRowPx(small, false, false, false, { compact: true, instruction: false });
    expect(oneLine / 59).toBeGreaterThan(0.8);
    expect(oneLine / 59).toBeLessThan(1.2);
  });
});
