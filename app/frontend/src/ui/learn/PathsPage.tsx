// Algevia 4.0 Release T (A03) and X (D03): learning paths. Two measures stand side by side: lessons finished (reading) and
// concepts shown (answers). The next steps carry their reasons; nothing is locked.
import { useState } from 'react';
import { findPlace, loadIndex, useLoaded, type Place } from '../../learn/content.ts';
import { pathsByDomain } from '../../learn/places.ts';
import { useLessonRecords } from '../../learn/records.ts';
import type { LearnIndex, Path } from '../../learn/types.ts';
import { pathProgress } from '../../learning/pathprogress.ts';
import { isFinished } from '../knowledge.ts';
import { Btn, Card, useT } from '../kit.tsx';
import { EmptyState, PageHeader, ProgressBar, linkButton } from '../parts.tsx';
import { useHashValue } from '../useHashParam.ts';
import { BookmarkButton } from './BookmarkButton.tsx';
import { ContentNotes } from './ContentNotes.tsx';
import { Say, Txt } from './content.tsx';
import { Name, ReadingSelect, Show, useWords } from './names.tsx';
import { LessonRow, tile } from './shared.tsx';
import { pathSteps, StepRow, World, type WorldData } from './world.tsx';

const SHOWN = 3;
/** What to do next, from the answers, the finished lessons and the last diagnostic (docs/ASSESSMENT.md §27). */
function NextSteps({ p, w }: { p: Path; w: WorldData }) {
  const t = useT();
  const [all, setAll] = useState(false);
  const { steps } = pathSteps(p, w);
  const { concepts, shown } = pathProgress(p.lessons, w.map, w.states, isFinished(w.k));
  const label = t('path.shown', { n: shown, total: concepts });
  return (
    <Card title={t('step.title')}>
      <div className="mb-4 flex max-w-md flex-col gap-1 text-sm">
        <span data-testid="path-shown">{label}</span>
        <ProgressBar value={shown} max={concepts} label={label} />
      </div>
      {steps.length ? (
        <ol className="flex flex-col divide-y divide-line" data-testid="steps">
          {(all ? steps : steps.slice(0, SHOWN)).map((s, i) => (
            <li key={s.id} className="py-3 first:pt-0">
              <StepRow s={s} w={w} path={p} first={i === 0} />
            </li>
          ))}
        </ol>
      ) : (
        <p data-testid="steps-none">{t('step.none')}</p>
      )}
      {steps.length > SHOWN && (
        <Btn
          variant="ghost"
          className="-ms-2.5"
          onClick={() => setAll(!all)}
          aria-expanded={all}
          data-testid="steps-all"
        >
          {all ? t('step.less') : t('step.more', { n: steps.length })}
        </Btn>
      )}
      <p className="mt-2 text-sm text-sub">{t('step.rule')}</p>
    </Card>
  );
}

function PathView({ p, x }: { p: Path; x: LearnIndex }) {
  const t = useT();
  const w = useWords();
  const records = useLessonRecords();
  const finished = (l: string) => !!records?.get(l)?.finishedAt;
  const places = p.lessons.flatMap((l): Place[] => {
    const q = findPlace(x, l);
    return q ? [q] : [];
  });
  const n = p.lessons.filter(finished).length;
  const label = t('learn.finishedOf', { f: n, n: p.lessons.length });
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        route="paths"
        title={w(p.title)}
        trail={[{ label: t('nav.paths'), href: '#/paths' }]}
        actions={
          <>
            <ReadingSelect />
            <BookmarkButton of={{ type: 'path', id: p.id, title: p.title }} page />
            <ContentNotes of={{ type: 'path', id: p.id, title: p.title }} />
          </>
        }
      />
      <Txt b={p.summary} className="text-sub" />
      <div className="flex max-w-md flex-col gap-1 text-sm">
        <span data-testid="path-position">{label}</span>
        <ProgressBar value={n} max={p.lessons.length} label={label} />
      </div>
      <a href={`#/diagnostic?p=${p.id}`} className={linkButton()} data-testid="path-diagnose">
        {t('paths.diagnostic')}
      </a>
      <World>{(world) => <NextSteps p={p} w={world} />}</World>
      <ol className="flex flex-col gap-2">
        {places.map((q) => (
          <li key={q.entry.id}>
            <LessonRow entry={q.entry} r={records?.get(q.entry.id)} path={p.id} />
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function PathsPage() {
  const t = useT();
  const index = useLoaded('index', loadIndex);
  const records = useLessonRecords();
  const id = useHashValue('p');
  const p = index.state === 'ready' ? index.value.paths.find((q) => q.id === id) : undefined;
  if (p && index.state === 'ready') return <PathView key={p.id} p={p} x={index.value} />;
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="paths" title={t('nav.paths')} />
      <Show of={index}>
        {(x) =>
          x.paths.length ? (
            pathsByDomain(x).map(({ d, paths }) => (
              <section key={d.id} aria-labelledby={`paths-${d.id}`} className="flex flex-col gap-3">
                <h2 id={`paths-${d.id}`} className="text-lg font-semibold">
                  <Name b={d.title} />
                </h2>
                <ul className="grid gap-3 md:grid-cols-2">
                  {paths.map((q) => (
                    <li key={q.id}>
                      <a href={`#/paths?p=${q.id}`} className={`${tile} h-full`} data-path={q.id}>
                        <span className="font-medium">
                          <Name b={q.title} />
                        </span>
                        <span className="mt-1 block text-sm text-sub">
                          <Say b={q.summary} />
                        </span>
                        <span className="mt-2 block text-xs text-sub">
                          {t(`learn.level.${q.level}`)} ·{' '}
                          {t('learn.finishedOf', {
                            f: q.lessons.filter((l) => records?.get(l)?.finishedAt).length,
                            n: q.lessons.length,
                          })}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          ) : (
            <EmptyState>{t('paths.none')}</EmptyState>
          )
        }
      </Show>
    </div>
  );
}
