// Algevia 4.0 Release T (A02, A08, A09): one lesson. The parts follow docs/EDUCATIONAL_CONTENT_SPEC.md §4; a part without
// content does not appear. Opening, the place where reading stopped and finishing are recorded as reading, never as mastery.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BookOpenCheck, ChevronDown } from 'lucide-react';
import { findPlace, loadLessonPage, useLoaded, type Place } from '../../learn/content.ts';
import { conceptMap, prerequisitesOf, studyFirst } from '../../learn/graph.ts';
import { plainText } from '../../learn/inline.ts';
import { answeredCheck, finishLesson, openedLesson, useLessonRecords } from '../../learn/records.ts';
import { labHref, LABS } from '../../labs/registry.ts';
import { viewTitle } from '../../labs/views.ts';
import type { DomainReference, LearnIndex, Path, PubCheck, PubExample, PubLesson } from '../../learn/types.ts';
import { answerSpec, assess, emptyAnswer, type Assessment, type TypedAnswer } from '../../learning/assess.ts';
import { AnswerForm, OutcomeBadge } from '../assessment.tsx';
import { Btn, Card, useT } from '../kit.tsx';
import { MathTex } from '../math.tsx';
import { catName } from '../learning.tsx';
import { Alert, linkButton, PageHeader } from '../parts.tsx';
import { useShortcuts } from '../shortcuts.ts';
import { useHashValue } from '../useHashParam.ts';
import { BookmarkButton } from './BookmarkButton.tsx';
import { ContentNotes } from './ContentNotes.tsx';
import { relatedGroups } from './RelatedTopics.tsx';
import { Blocks, CodeView, Say, Txt } from './content.tsx';
import { ReadingSelect, Show, useWords } from './names.tsx';
import { ConceptLine, LessonStatus, lessonHref, partName, textLink, useTrail, useRecords } from './shared.tsx';
import { useReadingPlace } from './useReadingPlace.ts';

/** A part reading can stop at. Its name stands in the address (&at=…) and in the record of the lesson. */
const Part = ({ at, children }: { at: string; children: ReactNode }) => (
  <div data-part={at} tabIndex={-1} className="scroll-mt-16 outline-none">
    {children}
  </div>
);

/** A worked example. The steps are opened one by one, so that the learner can try each before reading it. */
export function ExampleView({ e, n, open = false }: { e: PubExample; n?: number; open?: boolean }) {
  const t = useT();
  const [shown, setShown] = useState(open ? e.steps.length + 1 : 0);
  const all = e.steps.length + 1; // the steps and the result
  return (
    <article className="flex flex-col gap-3" data-testid="example" id={e.id}>
      <h3 className="flex gap-1.5 font-semibold">
        {n !== undefined && <span>{`${n}.`}</span>}
        <Say b={e.title} />
      </h3>
      <Blocks list={e.problem} />
      {/* always there, so that a new step is announced */}
      <div aria-live="polite" className="empty:hidden">
        {shown > 0 && (
          <ol className="flex flex-col gap-2.5" aria-label={t('learn.example.solution')}>
            {e.steps.slice(0, shown).map((s, i) => (
              <li key={i} className="flex min-w-0 flex-col gap-1 border-s-2 border-line ps-3">
                <Txt b={s.text} as="div" />
                {s.math && <MathTex tex={s.math} display />}
                {s.code && <CodeView code={s.code} />}
                {s.board && <Blocks list={[{ board: s.board }]} />}
              </li>
            ))}
            {shown >= all && (
              <li
                className="rounded-md border border-success/40 bg-success-soft px-3 py-2"
                data-testid="example-result"
              >
                <Txt b={e.result} as="div" />
              </li>
            )}
          </ol>
        )}
      </div>
      {shown < all && (
        <div className="no-print flex flex-wrap gap-2">
          <Btn onClick={() => setShown(shown + 1)} data-testid="example-next">
            <ChevronDown size={14} aria-hidden />
            {t(
              shown === 0
                ? 'learn.example.first'
                : shown < e.steps.length
                  ? 'learn.example.next'
                  : 'learn.example.result',
            )}
          </Btn>
          <Btn variant="ghost" onClick={() => setShown(all)} data-testid="example-all">
            {t('learn.example.all')}
          </Btn>
        </div>
      )}
      {e.checked === 'review' && <p className="text-xs text-sub">{t('learn.checked.review')}</p>}
    </article>
  );
}

/** A knowledge check: options, or a typed answer judged by the same rules as an exercise. */
export function CheckView({ k, n, onAnswer }: { k: PubCheck; n: number; onAnswer?: (ok: boolean) => void }) {
  const t = useT();
  const [picked, setPicked] = useState<number[]>([]);
  const spec = useMemo(
    () =>
      k.form === undefined
        ? null
        : answerSpec({ category: '', answer: { value: { form: k.form } } } as unknown as Parameters<
            typeof answerSpec
          >[0]),
    [k.form],
  );
  const [typed, setTyped] = useState<TypedAnswer>(() => (spec?.assessable ? emptyAnswer(spec) : {}));
  const [done, setDone] = useState<{ ok: boolean; a?: Assessment } | null>(null);
  const [hold, setHold] = useState<Assessment | null>(null); // an answer that cannot be read yet
  const many = (k.correct?.length ?? 0) > 1;
  const check = () => {
    if (k.options) {
      const ok = picked.length === k.correct!.length && picked.every((i) => k.correct!.includes(i));
      setDone({ ok });
      onAnswer?.(ok);
      return;
    }
    if (!spec?.assessable) return;
    const a = assess(spec, typed);
    if (a.outcome !== 'correct' && a.outcome !== 'incorrect') return setHold(a);
    setHold(null);
    setDone({ ok: a.outcome === 'correct', a });
    onAnswer?.(a.outcome === 'correct');
  };
  return (
    <fieldset
      className="flex min-w-0 flex-col gap-3 border-t border-line pt-3 first:border-0 first:pt-0"
      data-testid="check"
    >
      <legend className="float-start mb-1 w-full font-medium">{t('learn.check.n', { n })}</legend>
      <Blocks list={k.ask} />
      {k.options ? (
        <div className="flex flex-col gap-1.5">
          {many && <p className="text-xs text-sub">{t('learn.check.many')}</p>}
          {k.options.map((o, i) => {
            const right = done && k.correct!.includes(i);
            const wrong = done && picked.includes(i) && !right;
            return (
              <label
                key={i}
                className={`flex cursor-pointer items-start gap-2 rounded-md border px-3 py-2 ${right ? 'border-success bg-success-soft' : wrong ? 'border-danger bg-danger-soft' : 'border-line'}`}
              >
                <input
                  type={many ? 'checkbox' : 'radio'}
                  name={k.id}
                  className="mt-1 h-4 w-4 accent-[rgb(var(--accent))]"
                  checked={picked.includes(i)}
                  disabled={!!done}
                  onChange={() =>
                    setPicked(many ? (picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i]) : [i])
                  }
                />
                <Say b={o} />
              </label>
            );
          })}
        </div>
      ) : (
        spec?.assessable && (
          <AnswerForm
            spec={spec}
            value={typed}
            onChange={setTyped}
            disabled={!!done}
            results={done?.a?.fields ?? hold?.fields}
            idPrefix={k.id}
            onSubmit={check}
          />
        )
      )}
      {hold && <OutcomeBadge outcome={hold.outcome} />}
      {done ? (
        <div className="flex flex-col gap-2" role="status">
          <span data-testid="check-outcome" data-ok={done.ok}>
            <OutcomeBadge outcome={done.ok ? 'correct' : 'incorrect'} />
          </span>
          <Txt b={k.explain} as="div" />
          {!done.ok && (
            <Btn
              className="w-fit"
              onClick={() => {
                setDone(null);
                setPicked([]);
              }}
            >
              {t('learn.check.again')}
            </Btn>
          )}
        </div>
      ) : (
        <Btn className="w-fit" onClick={check} disabled={!!k.options && !picked.length} data-testid="check-submit">
          {t('assess.check')}
        </Btn>
      )}
    </fieldset>
  );
}

/** Required concepts, what is recorded about them, and what to study first (A08). */
function Before({ l, refs, x }: { l: PubLesson; refs: DomainReference[]; x: LearnIndex }) {
  const t = useT();
  const records = useRecords();
  const m = useMemo(() => conceptMap(refs), [refs]);
  const direct = [...new Set(l.teaches.flatMap((c) => m.get(c)?.requires ?? []))].filter((c) => !l.teaches.includes(c));
  const concepts = direct.flatMap((c) => m.get(c) ?? []);
  const deeper = prerequisitesOf(m, l.teaches).filter((c) => !direct.includes(c.id));
  if (!concepts.length || !records) return null;
  const first = studyFirst(m, l.teaches, records).flatMap((id) => findPlace(x, id) ?? []);
  return (
    <Part at="before">
      <Card title={t('learn.part.before')}>
        <div className="flex flex-col gap-3" data-testid="prerequisites">
          <ul className="flex flex-col gap-1.5">
            {concepts.map((c) => (
              <li key={c.id}>
                <ConceptLine c={c} records={records} />
              </li>
            ))}
          </ul>
          {deeper.length > 0 && (
            <details className="text-sm">
              <summary className="focus-ring w-fit cursor-pointer rounded text-sub hover:text-ink">
                {t('learn.before.deeper', { n: deeper.length })}
              </summary>
              <ul className="mt-1.5 flex flex-col gap-1.5">
                {deeper.map((c) => (
                  <li key={c.id}>
                    <ConceptLine c={c} records={records} />
                  </li>
                ))}
              </ul>
            </details>
          )}
          {first.length > 0 && (
            <p className="text-sm leading-7" data-testid="study-first">
              {t('learn.before.first')}{' '}
              {first.map((p, i) => (
                <span key={p.entry.id}>
                  {i > 0 && (t.lang === 'ar' ? '، ' : ', ')}
                  <a href={lessonHref(p.entry.id)} className={textLink}>
                    {p.entry.title[t.lang]}
                  </a>
                </span>
              ))}
            </p>
          )}
        </div>
      </Card>
    </Part>
  );
}

const PUZZLE_PAGE: Record<string, string> = { sudoku: 'sudoku', crossword: 'crosswords', wordsearch: 'wordsearch' };
/** A page with its level chosen, or a new puzzle of a logic type. */
export const puzzleHref = (kind: string, level?: number) =>
  PUZZLE_PAGE[kind] ? `#/${PUZZLE_PAGE[kind]}${level ? `?l=${level}` : ''}` : `#/logic?k=${kind}&l=${level ?? 1}`;
const isCs = (c: string) => c.startsWith('CS');

function Practise({ l }: { l: PubLesson }) {
  const t = useT();
  const w = useWords();
  const p = l.practice ?? {};
  const links: [string, string][] = [
    ...(p.categories ?? []).flatMap((c): [string, string][] => [
      [`#/${isCs(c) ? 'cs' : 'math'}?c=${c}`, t('learn.go.exercises', { name: catName(t, c) })],
      [`#/tests?c=${c}`, t('learn.go.test', { name: catName(t, c) })],
    ]),
    ...(p.tutor
      ? [[`#/tutor?k=${p.tutor}`, t('learn.go.tutor', { name: t(`tutor.kind.${p.tutor}`) })] as [string, string]]
      : []),
    ...(p.puzzle ? [[puzzleHref(p.puzzle, p.level), t('learn.go.puzzle')] as [string, string]] : []),
    // the laboratories and tools name their lessons themselves (labs/registry.ts), so lessons need no change
    ...LABS.filter((x) => x.lessons.includes(l.id)).map((x): [string, string] => [
      labHref(x, x.at[l.id]),
      t(x.kind === 'lab' ? 'learn.go.lab' : 'learn.go.tool', { name: w(viewTitle(x, x.at[l.id])) }),
    ]),
  ];
  if (!links.length) return null;
  return (
    <Card title={t('learn.part.practice')}>
      <ul className="flex flex-wrap gap-2" data-testid="lesson-practice">
        {links.map(([href, label]) => (
          <li key={href}>
            <a href={href} className={linkButton()}>
              {label}
            </a>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Lesson({
  l,
  place,
  next,
  path,
  x,
  refs,
}: {
  l: PubLesson & { older?: boolean };
  place: Place;
  next: Place['entry'] | undefined;
  /** the learning path it is read in, which then decides what comes next */
  path: Path | undefined;
  x: LearnIndex;
  refs: DomainReference[];
}) {
  const t = useT();
  const w = useWords();
  const records = useLessonRecords();
  const record = records?.get(l.id);
  // "Go on at …" names the place of the last visit for as long as the lesson is open; this visit stores its own
  const [last, setLast] = useState<{ part?: string } | null>(null);
  if (records && !last) setLast({ part: record?.place?.part });
  useEffect(() => void openedLesson(l.id, undefined, path?.id), [l.id, path?.id]);
  const terms = (l.definitions ?? []).flatMap((id) => refs.flatMap((r) => r.terms).find((q) => q.id === id) ?? []);
  const formulas = (l.formulas ?? []).flatMap((id) => refs.flatMap((r) => r.formulas).find((q) => q.id === id) ?? []);
  const related = relatedGroups(x, [l.id], l.related);
  const card = (key: string, body: ReactNode) => <Card title={t(`learn.part.${key}`)}>{body}</Card>;
  const part = (key: string, body: ReactNode) => <Part at={key}>{card(key, body)}</Part>;
  // #/learn?l=…&at=<part> opens the lesson at a part: its questions, or where reading stopped
  const root = useRef<HTMLDivElement>(null);
  const jumped = useReadingPlace(l.id, root, !!record && !record.finishedAt, last?.part);
  const goTo = useCallback(
    (name: string) => {
      const el = root.current?.querySelector<HTMLElement>(`[data-part="${CSS.escape(name)}"]`);
      el?.scrollIntoView({ block: 'start' });
      el?.focus({ preventScroll: true });
      jumped();
    },
    [jumped],
  );
  const at = useHashValue('at');
  useEffect(() => {
    if (at) goTo(at);
  }, [at, goTo]);
  const stop = record?.finishedAt ? undefined : last?.part;
  const numbered = /^([se])(\d+)$/.exec(stop ?? '');
  const title = numbered && (numbered[1] === 's' ? l.theory : l.examples)[Number(numbered[2]) - 1]?.title;
  const stopped = numbered ? title && plainText(w(title)) : partName(t, stop);
  const bullets = (list: PubLesson['summary']) => (
    <ul className="flex list-disc flex-col gap-1.5 ps-5">
      {list.map((b, i) => (
        <li key={i}>
          <Txt b={b} as="div" />
        </li>
      ))}
    </ul>
  );
  return (
    <div ref={root} className="flex flex-col gap-4" data-testid="lesson" data-lesson={l.id}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-sub">
        {w(place.topic.title) !== w(l.title) && <span>{w(place.topic.title)}</span>}
        <span>{t(`learn.level.${l.level}`)}</span>
        <span>{t('learn.minutes', { n: l.minutes })}</span>
        <LessonStatus r={record} />
      </div>
      {stop && stopped && (
        <a
          href={lessonHref(l.id, { path: path?.id, at: stop })}
          onClick={() => goTo(stop)}
          className={`${linkButton()} no-print`}
          data-testid="lesson-resume"
          data-part-name={stop}
        >
          {t('learn.at.go', { part: stopped })}
        </a>
      )}
      {l.older && <Alert tone="warning">{t('learn.older')}</Alert>}
      <Card>
        <Blocks list={l.intro} />
      </Card>
      {part('objectives', bullets(l.objectives))}
      <Before l={l} refs={refs} x={x} />
      {terms.length > 0 &&
        part(
          'definitions',
          <dl className="flex flex-col gap-3">
            {terms.map((q) => (
              <div key={q.id}>
                <dt className="font-medium">
                  <a href={`#/glossary?t=${q.id}`} className={textLink}>
                    <Say b={q.term} />
                  </a>
                </dt>
                <dd>
                  <Txt b={q.definition} as="div" />
                </dd>
              </div>
            ))}
          </dl>,
        )}
      {l.theory.map((s, i) => (
        <Part key={i} at={`s${i + 1}`}>
          <Card title={<Say b={s.title} />}>
            <Blocks list={s.body} />
          </Card>
        </Part>
      ))}
      {formulas.length > 0 &&
        part(
          'formulas',
          <ul className="flex flex-col gap-3">
            {formulas.map((f) => (
              <li key={f.id} className="min-w-0">
                <a href={`#/formulas?f=${f.id}`} className={textLink}>
                  <Say b={f.name} />
                </a>
                <MathTex tex={f.tex} display />
              </li>
            ))}
          </ul>,
        )}
      {card(
        'examples',
        <div className="flex flex-col gap-6 divide-y divide-line [&>*+*]:pt-5">
          {l.examples.map((e, i) => (
            <Part key={e.id} at={`e${i + 1}`}>
              <ExampleView e={e} n={i + 1} />
            </Part>
          ))}
        </div>,
      )}
      {l.applications && part('applications', <Blocks list={l.applications} />)}
      {l.mistakes &&
        part(
          'mistakes',
          <ul className="flex flex-col gap-3">
            {l.mistakes.map((m, i) => (
              <li key={i} className="flex flex-col gap-1 border-s-2 border-warning ps-3">
                <Txt b={m.wrong} as="div" className="text-sub" />
                <Txt b={m.right} as="div" />
              </li>
            ))}
          </ul>,
        )}
      {part('summary', bullets(l.summary))}
      {part(
        'checks',
        <div className="flex flex-col gap-5">
          {l.checks.map((k, i) => (
            <CheckView key={k.id} k={k} n={i + 1} onAnswer={(ok) => void answeredCheck(l.id, k.id, ok)} />
          ))}
        </div>,
      )}
      <Practise l={l} />
      <div className="no-print flex flex-wrap items-center gap-3">
        <Btn
          variant={record?.finishedAt ? 'default' : 'primary'}
          aria-pressed={!!record?.finishedAt}
          onClick={() => void finishLesson(l.id, record?.finishedAt ? null : l.version)}
          data-testid="lesson-finish"
        >
          <BookOpenCheck size={15} aria-hidden /> {t(record?.finishedAt ? 'learn.unfinish' : 'learn.finish')}
        </Btn>
        {next && (
          <a href={lessonHref(next.id, { path: path?.id })} className={linkButton()} data-testid="lesson-next">
            {t('learn.next', { name: w(next.title) })}
          </a>
        )}
      </div>
      {related && card('related', related)}
      {l.references &&
        card(
          'references',
          <ul className="flex flex-col gap-1 text-sm" dir="ltr">
            {l.references.map((r) => (
              <li key={r.id}>
                {`${r.by} (${r.year}). `}
                {r.url ? (
                  <a href={r.url} rel="noreferrer noopener" target="_blank" className={textLink}>
                    {r.title}
                  </a>
                ) : (
                  <cite>{r.title}</cite>
                )}
                {r.version ? `, ${r.version}` : ''}
                {r.accessed ? ` · ${t('learn.accessed', { date: r.accessed })}` : ''}
              </li>
            ))}
          </ul>,
        )}
      <p className="text-xs text-sub">
        {t(`learn.provenance.${l.provenance.data}`)} {t('learn.edition', { n: l.version })}
      </p>
    </div>
  );
}

/** The index knows the name and the place of a lesson, so its heading is there before the lesson, or without it. */
export default function LessonView({ id, x }: { id: string; x: LearnIndex }) {
  const t = useT();
  const w = useWords();
  const place = findPlace(x, id)!;
  const got = useLoaded(`lesson-${id}`, () => loadLessonPage(id));
  const asked = useHashValue('p'); // #/learn?l=…&p=<path>
  const path = x.paths.find((p) => p.id === asked && p.lessons.includes(id));
  const trail = useTrail(place.domain, { domain: true, subject: place.subject });
  const of = { type: 'lesson' as const, id, title: place.entry.title };
  // the lessons before and after this one, also while it loads or when it is not on the device
  const order = path?.lessons ?? place.subject.topics.flatMap((q) => q.lessons.map((e) => e.id));
  const near = (d: number) => {
    const to = order[order.indexOf(id) + d];
    return to ? findPlace(x, to)?.entry : undefined;
  };
  const go = (d: number) => {
    const e = near(d);
    if (e) location.assign(lessonHref(e.id, { path: path?.id }));
  };
  useShortcuts('reading', { next: () => go(1), previous: () => go(-1) });
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        route="learn"
        title={w(place.entry.title)}
        trail={
          path
            ? [
                { label: t('nav.paths'), href: '#/paths' },
                { label: w(path.title), href: `#/paths?p=${path.id}` },
              ]
            : trail
        }
        actions={
          <>
            <ReadingSelect />
            <BookmarkButton of={of} page />
            <ContentNotes of={of} />
          </>
        }
      />
      <Show of={got}>
        {({ l, refs }) => <Lesson l={l} place={place} next={near(1)} path={path} x={x} refs={refs} />}
      </Show>
    </div>
  );
}
