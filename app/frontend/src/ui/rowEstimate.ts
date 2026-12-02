// R-013: the height an exercise row will probably have, for rows the browser has not laid out yet (content-visibility).
// A row far from the viewport takes this size until it is shown; the browser then keeps its real size. With a
// constant estimate the page grew by ~20,000 px as a 250-row page with open solutions was scrolled, and the last row
// moved away from a reader jumping to it. Coefficients fitted on 2,880 measured rows (12 categories, Arabic and
// English, 1440 and 390 px; 90 % of estimates within ±20 %, sums exact).
import type { Exercise } from '../core/types.ts';

const lines = (tex: string | undefined) => (tex ? 1 + (tex.match(/\\\\/g) ?? []).length : 0);

const WIDE = { base: 102, question: 9, answer: 0, open: 13, step: 31, stepLine: 22 };
const NARROW = { base: 201, question: 14, answer: 17, open: 59, step: 43, stepLine: 18 };

/** Estimated row height in CSS pixels at 100 % interface scale. */
export function estimateRowPx(ex: Exercise, answerShown: boolean, solutionOpen: boolean, narrow: boolean): number {
  const k = narrow ? NARROW : WIDE;
  let h = k.base + k.question * lines(ex.question.latex) + (answerShown ? k.answer * lines(ex.answer.latex) : 0);
  if (solutionOpen) {
    h += k.open + k.step * ex.solutionSteps.length;
    for (const s of ex.solutionSteps) h += k.stepLine * lines(s.tex);
  }
  return Math.round(h);
}
