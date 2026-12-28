// Algevia 4.0 Release T (A03): learning paths. The position follows from the finished lessons; nothing is locked. The
// diagnostic asks one question per lesson and only suggests where to start; it records nothing.
import { useState } from 'react';
import { findPlace, loadIndex, loadLesson, useLoaded, type Place } from '../../learn/content.ts';
import { nextInPath, suggestedStart } from '../../learn/graph.ts';
import { useLessonRecords } from '../../learn/records.ts';
import type { LearnIndex, Path } from '../../learn/types.ts';
import { Btn, Card, useT } from '../kit.tsx';
import { Alert, EmptyState, PageHeader, ProgressBar } from '../parts.tsx';
import { useHashValue } from '../useHashParam.ts';
import { ReadingSelect, Say, Show, Txt, useWords } from './content.tsx';
import { CheckView } from './LessonView.tsx';
import { LessonRow, lessonHref, textLink, tile } from './shared.tsx';

function Diagnostic({ p, x }: { p: Path; x: LearnIndex }) {
  const t = useT();
  const w = useWords();
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const got = useLoaded(`diag-${p.id}`, () => Promise.all(p.lessons.map((l) => loadLesson(l))));
  const correct = new Set(Object.keys(answers).filter((k) => answers[k]));
  const start = suggestedStart(p.lessons, correct);
  const place = start ? findPlace(x, start) : undefined;
  return (
    <Card title={t('paths.diagnostic')}>
      <p className="mb-3 text-sm text-sub">{t('paths.diagnostic.note')}</p>
      <Show of={got}>
        {(lessons) => (
          <div className="flex flex-col gap-5" data-testid="diagnostic">
            {lessons.map((l, i) => (
              <div key={l.id} className="flex flex-col gap-2">
                <span className="text-xs text-sub">
                  <Say b={l.title} />
                </span>
                <CheckView k={l.checks[0]} n={i + 1} onAnswer={(ok) => setAnswers((a) => ({ [l.id]: ok, ...a }))} />
              </div>
            ))}
            {Object.keys(answers).length === lessons.length && (
              <Alert tone="success" testId="diagnostic-result">
                {place ? (
                  <a href={lessonHref(place.entry.id)} className={textLink}>
                    {t('paths.startAt', { name: w(place.entry.title) })}
                  </a>
                ) : (
                  t('paths.allKnown')
                )}
              </Alert>
            )}
          </div>
        )}
      </Show>
    </Card>
  );
}

function PathView({ p, x }: { p: Path; x: LearnIndex }) {
  const t = useT();
  const w = useWords();
  const records = useLessonRecords();
  const [diagnose, setDiagnose] = useState(false);
  const finished = (l: string) => !!records?.get(l)?.finishedAt;
  const places = p.lessons.flatMap((l): Place[] => {
    const q = findPlace(x, l);
    return q ? [q] : [];
  });
  const next = nextInPath(p.lessons, finished);
  const n = p.lessons.filter(finished).length;
  const label = t('learn.finishedOf', { f: n, n: p.lessons.length });
  const target = places.find((q) => q.entry.id === next);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        route="paths"
        title={w(p.title)}
        trail={[{ label: t('nav.paths'), href: '#/paths' }]}
        actions={<ReadingSelect />}
      />
      <Txt b={p.summary} className="text-sub" />
      <div className="flex max-w-md flex-col gap-1 text-sm">
        <span data-testid="path-position">{label}</span>
        <ProgressBar value={n} max={p.lessons.length} label={label} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {target && (
          <a
            href={lessonHref(target.entry.id)}
            data-testid="path-next"
            className="focus-ring rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-ink hover:opacity-90"
          >
            {t('learn.next', { name: w(target.entry.title) })}
          </a>
        )}
        <Btn onClick={() => setDiagnose(!diagnose)} aria-expanded={diagnose} data-testid="path-diagnose">
          {t('paths.diagnostic')}
        </Btn>
      </div>
      {diagnose && <Diagnostic p={p} x={x} />}
      <ol className="flex flex-col gap-2">
        {places.map((q) => (
          <li key={q.entry.id}>
            <LessonRow entry={q.entry} r={records?.get(q.entry.id)} />
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Paths listed under the domain of their last lesson, the goal; many of them start in another domain. */
const byDomain = (x: LearnIndex) =>
  x.domains
    .map((d) => ({
      d,
      paths: x.paths.filter((p) => findPlace(x, p.lessons[p.lessons.length - 1])?.domain.id === d.id),
    }))
    .filter((g) => g.paths.length);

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
            byDomain(x).map(({ d, paths }) => (
              <section key={d.id} aria-labelledby={`paths-${d.id}`} className="flex flex-col gap-3">
                <h2 id={`paths-${d.id}`} className="text-lg font-semibold">
                  <Say b={d.title} />
                </h2>
                <ul className="grid gap-3 md:grid-cols-2">
                  {paths.map((q) => (
                    <li key={q.id}>
                      <a href={`#/paths?p=${q.id}`} className={`${tile} h-full`} data-path={q.id}>
                        <span className="font-medium">
                          <Say b={q.title} />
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
