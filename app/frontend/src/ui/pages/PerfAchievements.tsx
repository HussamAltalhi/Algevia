// Algevia 4.0 Release X (D10, D-87): personal achievements, replayed from the history (docs/ASSESSMENT.md §32). Nothing is
// stored or announced; the page shows the rule, where it stands and when each step was reached.
import { useMemo } from 'react';
import { Check } from 'lucide-react';
import { conceptMap } from '../../learn/graph.ts';
import { achievements, RULES } from '../../learning/achievements.ts';
import { useKnowledge } from '../knowledge.ts';
import { useT } from '../kit.tsx';
import { useReferences } from '../learn/world.tsx';
import { fmtDay } from '../learning.tsx';
import { Loading } from '../parts.tsx';

export default function AchievementsView() {
  const t = useT();
  const k = useKnowledge();
  const refs = useReferences();
  const list = useMemo(() => {
    if (!k || refs.state === 'loading') return null;
    const all = refs.state === 'ready' && !refs.value.missing.length ? refs.value : null;
    return achievements({
      sessions: k.sessions,
      bank: k.bank,
      answers: k.answers,
      paths: all?.x.paths ?? [],
      map: all && conceptMap(all.all),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the loaded value changes only with its state
  }, [k, refs.state]);
  if (!list) return <Loading lines={6} />;
  return (
    <>
      <p className="text-sub">{t('ach.intro')}</p>
      <ul className="grid gap-3 md:grid-cols-2">
        {list.map((a) => (
          <li
            key={a.id}
            className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4"
            data-testid="achievement"
            data-id={a.id}
            data-value={a.value}
          >
            <h2 className="font-semibold">{t(`ach.${a.id}`)}</h2>
            <p className="text-sm text-sub">{t(`ach.${a.id}.rule`)}</p>
            <p className="text-sm">
              {t('ach.now', { n: a.value })}
              {' · '}
              {a.next === null ? t('ach.all') : t('ach.next', { n: a.next })}
            </p>
            <ol className="flex flex-wrap gap-2 text-sm">
              {RULES[a.id].map((step) => {
                const r = a.reached.find((x) => x.step === step);
                return (
                  <li
                    key={step}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 ${r ? 'border-success text-success' : 'border-line text-sub'}`}
                    data-reached={!!r}
                  >
                    {r && <Check size={13} aria-hidden />}
                    {r ? t('ach.reached', { n: step, d: fmtDay(t, r.at) }) : step}
                  </li>
                );
              })}
            </ol>
          </li>
        ))}
      </ul>
      {!list.some((a) => a.id === 'paths') && <p className="text-sm text-sub">{t('ach.noPaths')}</p>}
    </>
  );
}
