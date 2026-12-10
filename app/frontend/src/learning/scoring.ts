// FB-06 (owner feedback, D-62): scoring rules. Documented in docs/ASSESSMENT.md; tested in tests/unit/learning.test.ts.
//
// Mathematics — one point per question:
//   - correct = every field of the answer matches (all-or-nothing); earns the point;
//   - incorrect (including an incomplete or malformed answer at submission) = 0 points;
//   - unanswered (no field filled) = 0 points, counted separately;
//   - unassessable (an answer shape the checker does not know) = excluded from points and percentages.
//   possible = assessable questions; percent = earned / possible × 100.
//   Test: the answer held at submission is the one scored; solutions stay hidden until then, so revealing cannot
//   inflate a test score. Practice: final correctness = any check was correct; first-attempt accuracy counts only
//   a first check made before any hint or solution; checks after the first are retries; a question where a hint or
//   the solution was shown is "assisted". Retries never replace earlier attempts — every check is kept in order.
// Puzzles are not graded like exams: their percentage is a completion rate (cells, words or target words correct
// out of the total) and is always labelled as such.
import type { LearningSession, MathItem, MathSummary, PuzzleItem, PuzzleSummary, SessionItem } from './types.ts';

export type FinalOutcome = 'correct' | 'incorrect' | 'unanswered' | 'unassessable';

/** The outcome a question counts with in its session's score. */
export function finalOutcome(item: MathItem, mode: LearningSession['mode']): FinalOutcome {
  if (mode === 'test') {
    const o = item.final?.outcome;
    if (!o || o === 'unanswered') return 'unanswered';
    if (o === 'unassessable') return 'unassessable';
    return o === 'correct' ? 'correct' : 'incorrect';
  }
  if (item.attempts.some((a) => a.outcome === 'unassessable')) return 'unassessable';
  if (item.attempts.some((a) => a.outcome === 'correct')) return 'correct';
  return item.attempts.length > 0 ? 'incorrect' : 'unanswered';
}

export const isAssisted = (item: MathItem) => item.hints > 0 || item.revealed;

export function mathSummary(items: MathItem[], mode: LearningSession['mode']): MathSummary {
  const s: MathSummary = {
    kind: 'math',
    questions: items.length,
    assessable: 0,
    answered: 0,
    correct: 0,
    incorrect: 0,
    unanswered: 0,
    unassessable: 0,
    firstAttemptCorrect: 0,
    assisted: 0,
    retries: 0,
    earned: 0,
    possible: 0,
    percent: null,
  };
  for (const it of items) {
    const o = finalOutcome(it, mode);
    if (o === 'unassessable') {
      s.unassessable++;
      continue;
    }
    s.assessable++;
    s.possible += it.points;
    if (o === 'correct') {
      s.correct++;
      s.earned += it.points;
    } else if (o === 'incorrect') s.incorrect++;
    else s.unanswered++;
    if (o !== 'unanswered') s.answered++;
    if (isAssisted(it)) s.assisted++;
    if (mode !== 'test') {
      const first = it.attempts[0];
      if (first && first.outcome === 'correct' && first.hints === 0 && !first.revealed) s.firstAttemptCorrect++;
      s.retries += Math.max(0, it.attempts.length + (it.moreAttempts ?? 0) - 1);
    } else if (o === 'correct' && !isAssisted(it)) s.firstAttemptCorrect++;
  }
  s.percent = s.possible > 0 ? Math.round((s.earned / s.possible) * 1000) / 10 : null;
  return s;
}

export function puzzleSummary(item: PuzzleItem): PuzzleSummary {
  return {
    kind: 'puzzle',
    total: item.total,
    correct: item.correct,
    completed: item.completed,
    assisted: item.hints > 0 || item.revealed,
    percent: item.total > 0 ? Math.round((item.correct / item.total) * 1000) / 10 : null,
  };
}

export function summarize(session: Pick<LearningSession, 'mode' | 'items'>): MathSummary | PuzzleSummary {
  const math = session.items.filter((i): i is MathItem => i.kind === 'math');
  if (math.length || !session.items.length) return mathSummary(math, session.mode);
  return puzzleSummary(session.items[0] as PuzzleItem);
}

export const isMathItem = (i: SessionItem): i is MathItem => i.kind === 'math';
