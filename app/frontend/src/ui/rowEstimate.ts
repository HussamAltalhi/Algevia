// R-013: the height an exercise row will probably have, for rows the browser has not laid out yet (content-visibility).
// A row far from the viewport takes this size until it is shown; the browser then keeps its real size. With a
// constant estimate the page grew by ~20,000 px as a 250-row page with open solutions was scrolled, and the last row
// moved away from a reader jumping to it. Coefficients fitted on 2,880 measured rows (12 categories, Arabic and
// English, 1440 and 390 px; 90 % of estimates within ±20 %, sums exact).
import type { Exercise } from '../core/types.ts';

const lines = (tex: string | undefined) => (tex ? 1 + (tex.match(/\\\\/g) ?? []).length : 0);

const WIDE = { base: 102, question: 9, answer: 0, open: 13, step: 31, stepLine: 22 };
const NARROW = { base: 201, question: 14, answer: 17, open: 59, step: 43, stepLine: 18 };
// AUD-030 (measured, not fitted): the compact id line is shorter, and a row without its own instruction line (shown
// once above the table) is shorter again. The base above was fitted on compact rows with both. Measured 2026-12-02
// (1366 and 390 px, C04 L1 and C07 L5, ar/en): 35 px shorter on both; the wide values also absorb the base's
// over-estimate of one-line rows (one-line compact rows: estimate 66 for 59 real, 4×4 systems 120 for 118).
const COMPACT_META = { wide: 20, narrow: 15 };
const INSTRUCTION = { wide: 25, narrow: 20 };

/** Estimated row height in CSS pixels at 100 % interface scale. */
export function estimateRowPx(
  ex: Exercise,
  answerShown: boolean,
  solutionOpen: boolean,
  narrow: boolean,
  row: { compact: boolean; instruction: boolean } = { compact: false, instruction: true },
): number {
  const k = narrow ? NARROW : WIDE;
  const w = narrow ? 'narrow' : 'wide';
  let h = k.base + k.question * lines(ex.question.latex) + (answerShown ? k.answer * lines(ex.answer.latex) : 0);
  if (row.compact) h -= COMPACT_META[w];
  if (!row.instruction) h -= INSTRUCTION[w];
  if (solutionOpen) {
    h += k.open + k.step * ex.solutionSteps.length;
    for (const s of ex.solutionSteps) h += k.stepLine * lines(s.tex);
  }
  return Math.round(h);
}
