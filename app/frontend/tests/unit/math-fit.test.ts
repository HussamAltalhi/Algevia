// R-017: the scale that fits a formula a little wider than its space on a phone, never below 81 %.
import { describe, expect, it } from 'vitest';
import { MIN_FIT, fitScale } from '../../src/ui/mathFit.ts';

describe('fitScale', () => {
  it('a formula that fits keeps its size', () => {
    expect(fitScale(300, 322)).toBeNull();
    expect(fitScale(322, 322)).toBeNull();
  });
  it('a slightly wider formula is scaled to the space, rounded down', () => {
    expect(fitScale(350, 322)).toBe(0.92); // 0.92
    expect(fitScale(3000, 2999)).toBe(0.999);
    const s = fitScale(377, 322)!;
    expect(377 * s).toBeLessThanOrEqual(322);
  });
  it('never below 81 %: a much wider formula is drawn at 81 % and scrolls', () => {
    expect(MIN_FIT).toBe(0.81);
    expect(fitScale(500, 322)).toBe(MIN_FIT);
    expect(fitScale(10000, 1)).toBe(MIN_FIT);
  });
  it('no space measured (hidden or skipped element) changes nothing', () => {
    expect(fitScale(377, 0)).toBeNull();
    expect(fitScale(0, 0)).toBeNull();
  });
});
