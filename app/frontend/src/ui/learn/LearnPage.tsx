// Algevia 4.0 Release T (A01, A12): the Learning Center. The address says what is open, so every place can be linked:
// #/learn · #/learn?d=<domain> · #/learn?s=<subject> (lessons, or its study guide with &g=1) · #/learn?l=<lesson>.
import { findPlace, loadGuide, loadIndex, useLoaded } from '../../learn/content.ts';
import { useLessonRecords, type LessonRecords } from '../../learn/records.ts';
import type { IndexDomain, LearnIndex } from '../../learn/types.ts';
import { Card, useT } from '../kit.tsx';
import { MathTex } from '../math.tsx';
import { catName } from '../learning.tsx';
import { domainPack, PackControls, useLearnStates } from '../offline.tsx';
import { EmptyState, PageHeader, ProgressBar, Tabs } from '../parts.tsx';
import { useShowDomain } from '../place.ts';
import { useHashValue } from '../useHashParam.ts';
import { Say, Txt } from './content.tsx';
import { Name, ReadingSelect, Show, useWords } from './names.tsx';
import { continueReading } from './ContinueReading.tsx';
import LessonView, { puzzleHref } from './LessonView.tsx';
import { LessonRow, lessonHref, subjectHref, textLink, tile, useTrail } from './shared.tsx';

type Subject = IndexDomain['subjects'][number];
const lessonsOf = (s: Subject) => s.topics.flatMap((t) => t.lessons);
const finishedIn = (s: Subject, r: LessonRecords | null) => lessonsOf(s).filter((l) => r?.get(l.id)?.finishedAt).length;

/** Keep a whole domain on the device (G07); learning records are never touched. */
function Keep({ x, d, states }: { x: LearnIndex; d: IndexDomain; states: ReturnType<typeof useLearnStates> }) {
  const t = useT();
  if (!states || typeof caches === 'undefined') return null;
  return <PackControls pack={domainPack(t, x, d)} state={states[d.id]} />;
}

function Subjects({ d, records }: { d: IndexDomain; records: LessonRecords | null }) {
  const t = useT();
  return (
    <>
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
                    <Name b={s.title} />
                  </span>
                  <span className="mb-1.5 mt-1 block text-xs text-sub">{label}</span>
                  <ProgressBar value={f} max={n} label={label} />
                </a>
              </li>
            );
          })}
      </ul>
    </>
  );
}
function DomainView({ x, d }: { x: LearnIndex; d: IndexDomain }) {
  const states = useLearnStates(x);
  const w = useWords();
  const records = useLessonRecords();
  return (
    <div className="flex flex-col gap-4" data-testid="domain" data-domain={d.id}>
      <PageHeader route="learn" title={w(d.title)} trail={useTrail(d)} actions={<Keep x={x} d={d} states={states} />} />
      <Card>
        <Subjects d={d} records={records} />
      </Card>
    </div>
  );
}
function Center({ x }: { x: LearnIndex }) {
  const t = useT();
  const records = useLessonRecords();
  const open = continueReading(x, records);
  const states = useLearnStates(x);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="learn" title={t('nav.learn')} />
      {open && <Card title={t('learn.continue')}>{open}</Card>}
      {x.domains
        .filter((d) => d.subjects.some((s) => lessonsOf(s).length))
        .map((d) => (
          <Card key={d.id} title={<Name b={d.title} />} actions={<Keep x={x} d={d} states={states} />}>
            <Subjects d={d} records={records} />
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
      <PageHeader route="learn" title={w(s.title)} trail={useTrail(d, { domain: true })} actions={<ReadingSelect />} />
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
        <Card>
          {/* by topic, without headings: nearly every topic is one lesson of the same name, and a lesson says its topic */}
          <ul className="flex flex-col gap-3" data-testid="subject-lessons">
            {s.topics
              .filter((p) => p.lessons.length)
              .map((p) => (
                <li key={p.id} className="flex flex-col gap-1.5">
                  {p.lessons.map((l) => (
                    <LessonRow key={l.id} entry={l} r={records?.get(l.id)} />
                  ))}
                  {p.covers && (
                    <p className="flex flex-wrap gap-x-4 gap-y-1 px-3 text-sm">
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
                </li>
              ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

/** One page to revise a subject from: built from the lessons themselves, so nothing is written twice. */
function Guide({ d, s }: { d: IndexDomain; s: Subject }) {
  const t = useT();
  const other = t.lang === 'ar' ? 'en' : 'ar';
  const got = useLoaded(`guide-${s.id}`, () => loadGuide(d, s));
  return (
    <Show of={got} lines={8}>
      {({ own, lessons, refs }) => {
        const info = own.subjects.find((q) => q.id === s.id);
        const formulas = refs.flatMap((r) => r.formulas);
        const terms = refs.flatMap((r) => r.terms).filter((q) => lessons.some((l) => l.definitions?.includes(q.id)));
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
                <p className="mt-3 text-sm" data-testid="guide-assessment">
                  <span className="text-sub">{t('learn.part.assessment')}:</span>{' '}
                  {info.assessment.map((a, i) => (
                    <Say key={i} b={a} />
                  ))}
                </p>
              </Card>
            )}
            {lessons.map((l) => (
              <Card
                key={l.id}
                title={
                  <a href={lessonHref(l.id)} className={textLink}>
                    <Name b={l.title} />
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
                {formulas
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
  const domain = useHashValue('d');
  const x = index.state === 'ready' ? index.value : null;
  const place = x && lesson ? findPlace(x, lesson) : undefined;
  const d = x?.domains.find((q) => q.subjects.some((s) => s.id === subject));
  const whole = x?.domains.find((q) => q.id === domain);
  useShowDomain((place?.domain ?? d ?? whole)?.id ?? null);
  if (!x)
    return (
      <div className="flex flex-col gap-4">
        <PageHeader route="learn" title={t('nav.learn')} />
        <Show of={index}>{() => null}</Show>
      </div>
    );
  if (lesson && place) return <LessonView key={lesson} id={lesson} x={x} />;
  if (d) return <SubjectView d={d} s={d.subjects.find((s) => s.id === subject)!} />;
  if (whole) return <DomainView x={x} d={whole} />;
  if (lesson || subject || domain)
    return (
      <div className="flex flex-col gap-4">
        <PageHeader route="learn" title={t('nav.learn')} />
        <EmptyState action={{ href: '#/learn', label: t('nav.learn') }}>{t('learn.unknown')}</EmptyState>
      </div>
    );
  return <Center x={x} />;
}
