// Algevia 4.0 Release X (D08, D-87): one revision session made of parts that keep their own results
// (docs/ASSESSMENT.md §29). Mistakes and practice are ordinary practice sessions (same runner, same scoring, origins
// "review" and "smart"); cards go to the flashcard schedule; questions are first answers of the day; a recap is reading.
// No total score is formed, because the parts measure different things.
import type { CheckAnswer } from './concepts.ts';
import type { PracticeSpec } from './nextsteps.ts';

export const REVISION_KIND = 'revision';
export const PARTS = ['mistakes', 'checks', 'cards', 'recap', 'practice'] as const;
export type RevisionPart = (typeof PARTS)[number];

export interface RevisionPlan {
  /** Mistake Bank keys, most overdue first */
  mistakes: string[];
  checks: { lesson: string; check: string }[];
  cards: string[];
  /** lessons whose summary is read again */
  recap: string[];
  practice: (PracticeSpec & { concept: string })[];
}
export interface RevisionRun {
  at: number;
  minutes: number;
  plan: RevisionPlan;
  /** parts the learner finished or left */
  done: Partial<Record<RevisionPart, number>>;
  /** learning sessions of the two practice parts */
  sessions: { mistakes?: string; practice?: string };
  answers: { lesson: string; check: string; ok: boolean; at: number }[];
  /** cards: how often each grade was given */
  cards: { again: number; hard: number; good: number };
  endedAt?: number;
}

export interface RevisionInput {
  minutes: number;
  /** parts the learner wants */
  parts: readonly RevisionPart[];
  minutesPerQuestion: number;
  mistakes: readonly string[];
  checks: readonly { lesson: string; check: string }[];
  cards: readonly string[];
  recap: readonly string[];
  /** weak concepts, most important first; each gets questions in turn */
  practice: readonly (PracticeSpec & { concept: string })[];
}
/** Cards are planned in small groups, so that a turn is worth its time. */
export const CARD_GROUP = 4;
export const PART_MINUTES = { checks: 1.5, card: 0.5, recap: 3 } as const;

/**
 * Shares the minutes: the part with the least time so far gets its next item (ties in the order of PARTS) while that item
 * still fits. The same records and minutes give the same session.
 */
export function planRevision(x: RevisionInput): { plan: RevisionPlan; minutes: Record<RevisionPart, number> } {
  const plan: RevisionPlan = { mistakes: [], checks: [], cards: [], recap: [], practice: [] };
  const minutes: Record<RevisionPart, number> = { mistakes: 0, checks: 0, cards: 0, recap: 0, practice: 0 };
  const asked = x.practice.map(() => 0);
  const room = x.practice.reduce((n, p) => n + p.n, 0);
  const next: Record<RevisionPart, () => { cost: number; take: () => void } | null> = {
    mistakes: () =>
      plan.mistakes.length < x.mistakes.length
        ? { cost: x.minutesPerQuestion, take: () => void plan.mistakes.push(x.mistakes[plan.mistakes.length]) }
        : null,
    checks: () =>
      plan.checks.length < x.checks.length
        ? { cost: PART_MINUTES.checks, take: () => void plan.checks.push(x.checks[plan.checks.length]) }
        : null,
    cards: () => {
      const group = x.cards.slice(plan.cards.length, plan.cards.length + CARD_GROUP);
      return group.length
        ? { cost: group.length * PART_MINUTES.card, take: () => void plan.cards.push(...group) }
        : null;
    },
    recap: () =>
      plan.recap.length < x.recap.length
        ? { cost: PART_MINUTES.recap, take: () => void plan.recap.push(x.recap[plan.recap.length]) }
        : null,
    practice: () => {
      const sum = asked.reduce((a, b) => a + b, 0);
      if (sum >= room) return null;
      // the concept with the fewest questions so far that still has room
      const low = Math.min(...asked.filter((n, k) => n < x.practice[k].n));
      const i = asked.findIndex((n, k) => n === low && n < x.practice[k].n);
      return { cost: x.minutesPerQuestion, take: () => void asked[i]++ };
    },
  };
  let left = x.minutes;
  for (;;) {
    const open = PARTS.filter((p) => x.parts.includes(p)).flatMap((p) => {
      const n = next[p]();
      return n && n.cost <= left + 1e-9 ? [{ p, ...n }] : [];
    });
    if (!open.length) break;
    const pick = open.reduce((a, b) => (minutes[b.p] < minutes[a.p] - 1e-9 ? b : a));
    pick.take();
    minutes[pick.p] += pick.cost;
    left -= pick.cost;
  }
  plan.practice = x.practice.flatMap((p, i) => (asked[i] ? [{ ...p, n: asked[i] }] : []));
  return { plan, minutes };
}
export const planSize = (p: RevisionPlan): Record<RevisionPart, number> => ({
  mistakes: p.mistakes.length,
  checks: p.checks.length,
  cards: p.cards.length,
  recap: p.recap.length,
  practice: p.practice.reduce((n, x) => n + x.n, 0),
});
/** The part to continue with: the first with content that was neither finished nor left. */
export const openPart = (r: RevisionRun): RevisionPart | null =>
  r.endedAt ? null : (PARTS.find((p) => planSize(r.plan)[p] > 0 && !r.done[p]) ?? null);

/** Stored values are untrusted. */
export function readRevision(x: unknown): RevisionRun | null {
  const o = x as Partial<RevisionRun> | null;
  if (!o || typeof o !== 'object' || !Number.isFinite(o.at) || !Number.isFinite(o.minutes)) return null;
  const p = o.plan as Partial<RevisionPlan> | undefined;
  if (!p || PARTS.some((k) => !Array.isArray(p[k]))) return null;
  const texts = (v: unknown[]) => v.filter((s): s is string => typeof s === 'string');
  const plan: RevisionPlan = {
    mistakes: texts(p.mistakes!),
    checks: p.checks!.filter((c) => !!c && typeof c.lesson === 'string' && typeof c.check === 'string'),
    cards: texts(p.cards!),
    recap: texts(p.recap!),
    practice: p.practice!.filter(
      (q) =>
        !!q &&
        typeof q.concept === 'string' &&
        typeof q.category === 'string' &&
        [1, 2, 3, 4, 5].includes(q.level) &&
        Number.isInteger(q.n) &&
        q.n > 0 &&
        (q.types === null || (Array.isArray(q.types) && q.types.every((s) => typeof s === 'string'))),
    ),
  };
  const answers = (Array.isArray(o.answers) ? o.answers : []).filter(
    (a) =>
      !!a &&
      typeof a.lesson === 'string' &&
      typeof a.check === 'string' &&
      typeof a.ok === 'boolean' &&
      Number.isFinite(a.at),
  );
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
  return {
    at: o.at!,
    minutes: o.minutes!,
    plan,
    done: o.done && typeof o.done === 'object' ? o.done : {},
    sessions: o.sessions && typeof o.sessions === 'object' ? o.sessions : {},
    answers,
    cards: { again: n(o.cards?.again), hard: n(o.cards?.hard), good: n(o.cards?.good) },
    ...(Number.isFinite(o.endedAt) ? { endedAt: o.endedAt } : {}),
  };
}
export const revisionAnswers = (runs: readonly RevisionRun[]): CheckAnswer[] => runs.flatMap((r) => r.answers);
