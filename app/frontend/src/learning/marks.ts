// Release A (D-63): the owner's review marks — flag for (additional) review, "review on <day>", remove from review,
// restore. Stored as personal items (kind "review", id "review:<exercise key>") in algevia-results; the schedule they
// adjust is computed in review.ts. Marks never change or delete learning sessions.
import { useMemo } from 'react';
import { dayOf } from './metrics.ts';
import { exerciseKey, markId, type ReviewMark } from './review.ts';
import { deleteItem, getItem, putItem, useItems } from './store.ts';
import type { MathRef } from './types.ts';

export const MARK_KIND = 'review';

function omit(m: ReviewMark, ...keys: (keyof ReviewMark)[]): ReviewMark {
  const out = { ...m };
  for (const k of keys) delete out[k];
  return out;
}

async function update(ref: MathRef, change: (m: ReviewMark) => ReviewMark) {
  const key = exerciseKey(ref);
  const prev = (await getItem<ReviewMark>(markId(key)))?.data ?? { key, ref };
  const next = change({ ...prev, ref: prev.ref ?? ref });
  const empty = !next.flaggedAt && !next.dueOverride && !next.removedAt;
  if (empty) await deleteItem(markId(key));
  else await putItem({ id: markId(key), kind: MARK_KIND, updatedAt: Date.now(), data: next });
}

/** Flag (due at once, shown as flagged) or unflag. */
export const setFlag = (ref: MathRef, on: boolean, now = Date.now()) =>
  update(ref, (m) => (on ? { ...m, flaggedAt: now } : omit(m, 'flaggedAt')));

/** Review on a given day (local midnight of any time in it); in force until the next answer. */
export const reviewOn = (ref: MathRef, when: number, now = Date.now()) =>
  update(ref, (m) => ({ ...m, dueOverride: { day: dayOf(when), at: now } }));

/** Remove from the active review list (history kept; a new mistake brings it back). */
export const removeFromReview = (ref: MathRef, now = Date.now()) =>
  update(ref, (m) => ({ ...omit(m, 'flaggedAt', 'dueOverride'), removedAt: now }));

/** Undo "remove" and any date set by hand: the computed schedule applies again. */
export const restoreReview = (ref: MathRef) => update(ref, (m) => omit(m, 'removedAt', 'dueOverride'));

/** Current marks (null while loading). */
export function useMarks(): ReviewMark[] | null {
  const items = useItems(MARK_KIND);
  return useMemo(() => (items ? items.map((i) => i.data as ReviewMark) : null), [items]);
}
