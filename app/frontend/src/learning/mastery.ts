// Release A (D-63): a personal mastery estimate per category and per category × level, from genuine outcomes only.
// It is a learning aid, not a credential. Rules (docs/ASSESSMENT.md §12):
//   evidence   = independent scored outcomes: the first check of a practice question made with no hint or solution
//                shown, and the submitted answers of tests. Assisted answers, browsing, revealed solutions and
//                unanswered questions are never evidence (assisted answers are only counted, for display).
//   one per exercise per day: a second answer to the same exercise on the same calendar day is ignored (repeating a
//                question right after seeing its answer says nothing new); sessions count once (by id), so
//                synchronised copies cannot double the evidence.
//   window     = the most recent 20 outcomes of a cell (category × level), 30 of a whole category.
//   level      = none (0 outcomes) · insufficient (< 5) · developing (accuracy < 70 %) · proficient (≥ 70 %) ·
//                strong (≥ 90 % over ≥ 10 outcomes answered on ≥ 3 different days).
import { collectEvents, type ReviewEvent } from './review.ts';
import { dayOf } from './metrics.ts';
import type { LearningSession } from './types.ts';

export type MasteryLevel = 'none' | 'insufficient' | 'developing' | 'proficient' | 'strong';
export const MIN_OUTCOMES = 5;
export const STRONG_OUTCOMES = 10;
export const STRONG_DAYS = 3;
export const CELL_WINDOW = 20;
export const CATEGORY_WINDOW = 30;

export interface Mastery {
  level: MasteryLevel;
  /** outcomes in the window */
  n: number;
  correct: number;
  /** correct / n × 100 (one decimal), null without evidence */
  accuracy: number | null;
  /** distinct days in the window */
  days: number;
  /** assisted answers (not evidence; shown so the owner sees them) */
  assisted: number;
  lastAt: number | null;
}

export interface MasteryMap {
  /** category id → overall */
  category: Map<string, Mastery>;
  /** "category|level" → cell */
  cell: Map<string, Mastery>;
  /** independent outcomes in the whole history */
  totalEvidence: number;
}

export const cellKey = (category: string, level: number) => `${category}|${level}`;

export function classify(outcomes: ReviewEvent[], window: number, assisted: number): Mastery {
  const recent = outcomes.slice(-window);
  const n = recent.length;
  const correct = recent.filter((e) => e.result === 'correct').length;
  const days = new Set(recent.map((e) => dayOf(e.at))).size;
  const accuracy = n ? Math.round((correct / n) * 1000) / 10 : null;
  let level: MasteryLevel;
  if (n === 0) level = 'none';
  else if (n < MIN_OUTCOMES) level = 'insufficient';
  else if (accuracy! < 70) level = 'developing';
  else if (accuracy! >= 90 && n >= STRONG_OUTCOMES && days >= STRONG_DAYS) level = 'strong';
  else level = 'proficient';
  return { level, n, correct, accuracy, days, assisted, lastAt: n ? recent[n - 1].at : null };
}

/** Independent outcomes, at most one per exercise per day, oldest first. */
export function evidence(events: ReviewEvent[]): ReviewEvent[] {
  const seen = new Set<string>();
  return events.filter((e) => {
    if (e.result === 'assisted') return false;
    const k = `${e.key}@${dayOf(e.at)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function computeMastery(sessions: LearningSession[]): MasteryMap {
  const events = collectEvents(sessions);
  const ev = evidence(events);
  const byCat = new Map<string, ReviewEvent[]>();
  const byCell = new Map<string, ReviewEvent[]>();
  const assistedCat = new Map<string, number>();
  const assistedCell = new Map<string, number>();
  for (const e of events)
    if (e.result === 'assisted') {
      assistedCat.set(e.ref.category, (assistedCat.get(e.ref.category) ?? 0) + 1);
      const k = cellKey(e.ref.category, e.ref.difficulty);
      assistedCell.set(k, (assistedCell.get(k) ?? 0) + 1);
    }
  for (const e of ev) {
    (byCat.get(e.ref.category) ?? byCat.set(e.ref.category, []).get(e.ref.category)!).push(e);
    const k = cellKey(e.ref.category, e.ref.difficulty);
    (byCell.get(k) ?? byCell.set(k, []).get(k)!).push(e);
  }
  const category = new Map<string, Mastery>();
  const cell = new Map<string, Mastery>();
  for (const c of new Set([...byCat.keys(), ...assistedCat.keys()]))
    category.set(c, classify(byCat.get(c) ?? [], CATEGORY_WINDOW, assistedCat.get(c) ?? 0));
  for (const k of new Set([...byCell.keys(), ...assistedCell.keys()]))
    cell.set(k, classify(byCell.get(k) ?? [], CELL_WINDOW, assistedCell.get(k) ?? 0));
  return { category, cell, totalEvidence: ev.length };
}

export const NO_EVIDENCE: Mastery = {
  level: 'none',
  n: 0,
  correct: 0,
  accuracy: null,
  days: 0,
  assisted: 0,
  lastAt: null,
};
export const masteryOf = (m: MasteryMap, category: string, level?: number): Mastery =>
  (level === undefined ? m.category.get(category) : m.cell.get(cellKey(category, level))) ?? NO_EVIDENCE;
