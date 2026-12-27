// Algevia 4.0 Release T (A01, A12): the Learning Center. The address says what is open, so every place can be linked:
// #/learn · #/learn?s=<subject> (lessons, or its study guide with &g=1) · #/learn?l=<lesson>.
import { useEffect, useState } from 'react';
import { CloudDownload, Trash2 } from 'lucide-react';
import {
  allPlaces,
  domainBytes,
  domainFiles,
  findPlace,
  loadIndex,
  loadLesson,
  loadReference,
  removeDomain,
  storeDomain,
  storedCount,
  useLoaded,
} from '../../learn/content.ts';
import { useLessonRecords, type LessonRecords } from '../../learn/records.ts';
import type { IndexDomain, LearnIndex } from '../../learn/types.ts';
import { Btn, Card, MathTex, formatBytes, useT } from '../kit.tsx';
import { catName } from '../learning.tsx';
import { notify } from '../overlay.tsx';
import { EmptyState, PageHeader, ProgressBar, Tabs } from '../parts.tsx';
import { useHashValue } from '../useHashParam.ts';
import { ReadingSelect, Say, Show, Txt, useWords } from './content.tsx';
import LessonView, { puzzleHref } from './LessonView.tsx';
import { LessonRow, lessonHref, subjectHref, textLink, tile } from './shared.tsx';

type Subject = IndexDomain['subjects'][number];
const lessonsOf = (s: Subject) => s.topics.flatMap((t) => t.lessons);
const finishedIn = (s: Subject, r: LessonRecords | null) => lessonsOf(s).filter((l) => r?.get(l.id)?.finishedAt).length;

/** Keep a whole domain on the device, or remove it (learning records are never touched). */
function Keep({ d }: { d: IndexDomain }) {
  const t = useT();
  const total = domainFiles(d).length;
  const [stored, setStored] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const count = () => void storedCount(d).then(setStored);
  useEffect(count, [d]);
  if (stored === null || typeof caches === 'undefined') return null;
  const run = async (f: () => Promise<void>, done: string) => {
    setBusy('…');
    try {
      await f();
      notify(t(done));
    } catch {
      notify(t('learn.keep.failed'), 'danger');
    }
    setBusy(null);
    count();
  };
  return (
    <span
      className="flex items-center gap-2 text-xs text-sub"
      data-testid="keep"
      data-stored={stored}
      data-total={total}
    >
      {stored >= total ? (
        <>
          {t('learn.keep.stored')}
          <Btn variant="ghost" onClick={() => void run(() => removeDomain(d), 'learn.keep.removed')} disabled={!!busy}>
            <Trash2 size={14} aria-hidden /> {t('learn.keep.remove')}
          </Btn>
        </>
      ) : (
        <Btn
          onClick={() => void run(() => storeDomain(d, (a, b) => setBusy(`${a}/${b}`)), 'learn.keep.done')}
          disabled={!!busy}
        >
          <CloudDownload size={14} aria-hidden />
          {busy ?? t('learn.keep.store', { size: formatBytes(domainBytes(d)) })}
        </Btn>
      )}
    </span>
  );
}

function Center({ x }: { x: LearnIndex }) {
  const t = useT();
  const records = useLessonRecords();
  const open = allPlaces(x)
    .filter((p) => records?.get(p.entry.id) && !records.get(p.entry.id)!.finishedAt)
    .sort((a, b) => records!.get(b.entry.id)!.lastAt - records!.get(a.entry.id)!.lastAt)
    .slice(0, 3);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="learn" title={t('nav.learn')} />
      {open.length > 0 && (
        <Card title={t('learn.continue')}>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3" data-testid="learn-continue">
            {open.map((p) => (
              <LessonRow key={p.entry.id} entry={p.entry} r={records!.get(p.entry.id)} />
            ))}
          </div>
        </Card>
      )}
      {x.domains
        .filter((d) => d.subjects.some((s) => lessonsOf(s).length))
        .map((d) => (
          <Card key={d.id} title={<Say b={d.title} />} actions={<Keep d={d} />}>
            <Txt b={d.summary} className="mb-3 text-sm text-sub" />
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {d.subjects
                .filter((s) => lessonsOf(s).length)
                .map((s) => {
                  const n = lessonsOf(s).length;
                  const f = finishedIn(s, records);
                  const label = t('learn.finishedOf', { f, n });
                  return (
                    <li key={s.id}>
                      <a href={subjectHref(s.id)} className={`${tile} h-full`} data-subject={s.id}>
                        <span className="font-medium">
                          <Say b={s.title} />
                        </span>
                        <span className="mb-1.5 mt-1 block text-xs text-sub">{label}</span>
                        <ProgressBar value={f} max={n} label={label} />
                      </a>
                    </li>
                  );
                })}
            </ul>
          </Card>
        ))}
    </div>
  );
}

function SubjectView({ d, s }: { d: IndexDomain; s: Subject }) {
  const t = useT();
  const w = useWords();
  const records = useLessonRecords();
  const guide = useHashValue('g') === '1';
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        route="learn"
        title={w(s.title)}
        trail={[{ label: t('nav.learn'), href: '#/learn' }]}
        actions={<ReadingSelect />}
      />
      <Tabs
        label={w(s.title)}
        testId="subject-tabs"
        value={guide ? 'guide' : 'lessons'}
        onChange={(v) => void (location.hash = `${subjectHref(s.id)}${v === 'guide' ? '&g=1' : ''}`)}
        items={[
          { id: 'lessons', label: t('learn.tab.lessons') },
          { id: 'guide', label: t('learn.tab.guide') },
        ]}
      />
      {guide ? (
        <Guide d={d} s={s} />
      ) : (
        s.topics
          .filter((p) => p.lessons.length)
          .map((p) => (
            <Card key={p.id} title={<Say b={p.title} />}>
              <div className="flex flex-col gap-2">
                {p.lessons.map((l) => (
                  <LessonRow key={l.id} entry={l} r={records?.get(l.id)} />
                ))}
                {p.covers && (
                  <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    {p.covers.map((c) =>
                      /^CS?\d/.test(c) ? (
                        <a key={c} href={`#/${c.startsWith('CS') ? 'cs' : 'math'}?c=${c}`} className={textLink}>
                          {t('learn.go.exercises', { name: catName(t, c) })}
                        </a>
                      ) : (
                        <a key={c} href={puzzleHref(c)} className={textLink}>
                          {t('learn.go.puzzle')}
                        </a>
                      ),
                    )}
                  </p>
                )}
              </div>
            </Card>
          ))
      )}
    </div>
  );
}

/** One page to revise a subject from: built from the lessons themselves, so nothing is written twice. */
function Guide({ d, s }: { d: IndexDomain; s: Subject }) {
  const t = useT();
  const other = t.lang === 'ar' ? 'en' : 'ar';
  const got = useLoaded(`guide-${s.id}`, () =>
    Promise.all([Promise.all(lessonsOf(s).map((l) => loadLesson(l.id))), loadReference(d)]).then(([lessons, ref]) => ({
      lessons,
      ref,
    })),
  );
  return (
    <Show of={got} lines={8}>
      {({ lessons, ref }) => {
        const info = ref.subjects.find((q) => q.id === s.id);
        const terms = ref.terms.filter((q) => lessons.some((l) => l.definitions?.includes(q.id)));
        return (
          <div className="flex flex-col gap-4" data-testid="guide">
            {info && (
              <Card title={t('learn.part.objectives')}>
                <ul className="flex list-disc flex-col gap-1 ps-5">
                  {info.objectives.map((o, i) => (
                    <li key={i}>
                      <Txt b={o} as="div" />
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {lessons.map((l) => (
              <Card
                key={l.id}
                title={
                  <a href={lessonHref(l.id)} className={textLink}>
                    <Say b={l.title} />
                  </a>
                }
              >
                <ul className="flex list-disc flex-col gap-1 ps-5">
                  {l.summary.map((b, i) => (
                    <li key={i}>
                      <Txt b={b} as="div" />
                    </li>
                  ))}
                </ul>
                {ref.formulas
                  .filter((f) => l.formulas?.includes(f.id))
                  .map((f) => (
                    <MathTex key={f.id} tex={f.tex} display />
                  ))}
              </Card>
            ))}
            {terms.length > 0 && (
              <Card title={t('learn.part.definitions')}>
                <dl className="grid gap-x-6 gap-y-2 md:grid-cols-2">
                  {terms.map((q) => (
                    <div key={q.id}>
                      <dt className="font-medium">
                        <bdi lang={t.lang}>{q.term[t.lang]}</bdi> · <bdi lang={other}>{q.term[other]}</bdi>
                      </dt>
                      <dd className="text-sm">
                        <Say b={q.definition} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </Card>
            )}
          </div>
        );
      }}
    </Show>
  );
}

export default function LearnPage() {
  const t = useT();
  const index = useLoaded('index', loadIndex);
  const lesson = useHashValue('l');
  const subject = useHashValue('s');
  if (index.state !== 'ready')
    return (
      <div className="flex flex-col gap-4">
        <PageHeader route="learn" title={t('nav.learn')} />
        <Show of={index}>{() => null}</Show>
      </div>
    );
  const x = index.value;
  if (lesson && findPlace(x, lesson)) return <LessonView id={lesson} x={x} />;
  const d = x.domains.find((q) => q.subjects.some((s) => s.id === subject));
  if (d) return <SubjectView d={d} s={d.subjects.find((s) => s.id === subject)!} />;
  if (lesson || subject)
    return (
      <div className="flex flex-col gap-4">
        <PageHeader route="learn" title={t('nav.learn')} />
        <EmptyState action={{ href: '#/learn', label: t('nav.learn') }}>{t('learn.unknown')}</EmptyState>
      </div>
    );
  return <Center x={x} />;
}
