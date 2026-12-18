// Release A (D-63): shared pieces of the Mistake Bank, Smart Practice and Home learning cards.
import { useMemo } from 'react';
import type { Exercise } from '../core/types.ts';
import { ALL_CATEGORIES } from '../engines/math/registry.ts';
import { setLaunch } from '../learning/launch.ts';
import { computeMastery, type Mastery } from '../learning/mastery.ts';
import { useMarks } from '../learning/marks.ts';
import { buildBank, collectEvents } from '../learning/review.ts';
import { useSessions } from '../learning/store.ts';
import type { Reason, SessionOrigin } from '../learning/types.ts';
import { useT } from './kit.tsx';

type T = ReturnType<typeof useT>;

export const catName = (t: T, id: string) => {
  const c = ALL_CATEGORIES.find((x) => x.id === id);
  return c ? (t.lang === 'ar' ? c.nameAr : c.nameEn) : id;
};

/** Sessions, marks and everything derived from them (null while loading). */
export function useLearning() {
  const sessions = useSessions();
  const marks = useMarks();
  return useMemo(() => {
    if (!sessions || !marks) return null;
    return {
      sessions,
      marks,
      events: collectEvents(sessions),
      bank: buildBank(sessions, marks),
      mastery: computeMastery(sessions),
    };
  }, [sessions, marks]);
}

export function reasonText(t: T, r: Reason): string {
  return t(`reason.${r.code}`, { n: r.n ?? 0, level: r.level ?? '' });
}

export function ReasonChip({ reason }: { reason: Reason }) {
  const t = useT();
  return (
    <span className="rounded bg-accent/10 px-1.5 py-0.5 text-xs text-accent" data-testid="reason">
      {reasonText(t, reason)}
    </span>
  );
}

export const MASTERY_CLS: Record<Mastery['level'], string> = {
  none: 'text-sub',
  insufficient: 'text-sub',
  developing: 'text-red-700 dark:text-red-400',
  proficient: 'text-ink',
  strong: 'text-green-700 dark:text-green-400',
};
export function MasteryLabel({ m, testId }: { m: Mastery; testId?: string }) {
  const t = useT();
  return (
    <span className={`text-xs ${MASTERY_CLS[m.level]}`} data-testid={testId} data-level={m.level}>
      <span className="font-medium">{t(`mastery.${m.level}`)}</span>
      {m.n > 0 && (
        <span className="block tabular-nums text-sub" dir="ltr">
          {`${m.correct}/${m.n} · ${m.accuracy}%`}
        </span>
      )}
    </span>
  );
}

/** A day (local midnight) as a short local date. */
export const fmtDay = (t: T, day: number) =>
  new Date(day).toLocaleDateString(t.lang === 'ar' ? 'ar' : 'en', { year: 'numeric', month: 'short', day: 'numeric' });

/** Open a practice batch on the Mathematics page, recording where it came from. */
export function startPractice(exercises: Exercise[], origin: SessionOrigin) {
  if (!exercises.length) return;
  setLaunch({ activity: 'practice', exercises, origin });
  location.hash = '#/math';
}
