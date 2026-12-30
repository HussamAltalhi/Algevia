// Algevia 4.0 (D09, G09): one learning goal and how far it is, in the study plan and on Home (docs/ASSESSMENT.md §28).
import '../../i18n/personal.strings.ts';
import { ALL_CATEGORIES } from '../../engines/catalog.ts';
import { goalProgress, pathProgress, type GoalProgress } from '../../learning/pathprogress.ts';
import type { LearningGoal } from '../../learning/plan.ts';
import { isFinished } from '../knowledge.ts';
import { useT } from '../kit.tsx';
import { catName, fmtDay } from '../learning.tsx';
import { ProgressBar } from '../parts.tsx';
import { useWords } from './names.tsx';
import { textLink } from './shared.tsx';
import type { Rules } from './world.tsx';

export const dateOf = (iso: string) => new Date(`${iso}T00:00:00`).getTime();
/** "Target: 30 Dec 2026"; empty without a target date. */
export const targetText = (t: ReturnType<typeof useT>, g: LearningGoal) =>
  g.date ? t('goal.target', { d: fmtDay(t, dateOf(g.date)) }) : '';

const pathOf = (g: LearningGoal, w: Rules) => w.x.paths.find((q) => q.id === g.target);
/** Null when the path no longer exists. */
export function progressOf(g: LearningGoal, w: Rules): GoalProgress | null {
  const p = pathOf(g, w);
  return goalProgress(g, w.k.mastery, p ? pathProgress(p.lessons, w.map, w.states, isFinished(w.k)) : null);
}
export function GoalState({ g, w }: { g: LearningGoal; w: Rules }) {
  const t = useT();
  const say = useWords();
  const p = pathOf(g, w);
  const s = progressOf(g, w);
  const known = g.kind === 'category' ? ALL_CATEGORIES.some((c) => c.id === g.target) : !!p;
  const line =
    s &&
    (s.unit === 'category'
      ? t('goal.category', { level: t(`mastery.${g.level!}`), now: t(`mastery.${s.mastery.level}`) })
      : t(`goal.${s.unit}`, { n: s.done, total: s.total }));
  return (
    <>
      <span className="text-xs text-sub">{t(`goal.kind.${g.kind}`)}</span>
      <span className="font-medium">
        {p ? (
          <a href={`#/paths?p=${p.id}`} className={textLink}>
            {say(p.title)}
          </a>
        ) : g.kind === 'category' ? (
          catName(t, g.target)
        ) : (
          g.target
        )}
      </span>
      {!known && (
        <span className="text-sm text-sub">{t(g.kind === 'category' ? 'goal.missing.category' : 'goal.missing')}</span>
      )}
      {s && line && known && (
        <>
          <span className="text-sm" data-testid="goal-progress">
            {line}
          </span>
          {s.unit !== 'category' && (
            <span className="max-w-md">
              <ProgressBar value={s.done} max={s.total} label={line} />
            </span>
          )}
          {s.reached && (
            <span className="text-sm font-medium text-success" data-testid="goal-reached">
              {t('goal.reached')}
            </span>
          )}
        </>
      )}
    </>
  );
}
