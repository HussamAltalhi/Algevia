// Algevia 4.0 Release X (D08, D-87): the revision session (docs/ASSESSMENT.md §29). Each part uses what already exists: the
// practice runner, the flashcard round, the questions and summaries of the lessons. The page keeps which part is open,
// so a reload continues, and shows one result per part without a total.
import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { ulid } from '../../cloud/ulid.ts';
import type { Exercise } from '../../core/types.ts';
import { findPlace, loadLessons, useLoaded } from '../../learn/content.ts';
import { cardsOf } from '../../learn/decks.ts';
import { cardQueue, cardState, openedLesson, type Grade } from '../../learn/records.ts';
import { practiceExercises, recentIds, reviewExercises } from '../../learning/adaptive.ts';
import { MAX_RESUME, resolveBatch } from '../../learning/continuity.ts';
import { practiceFor, WEAK_QUESTIONS } from '../../learning/nextsteps.ts';
import { minutesPerQuestion } from '../../learning/plan.ts';
import { addDays, dueEntries } from '../../learning/review.ts';
import {
  openPart,
  PARTS,
  planRevision,
  planSize,
  readRevision,
  REVISION_KIND,
  type RevisionInput,
  type RevisionPart,
  type RevisionRun,
} from '../../learning/revision.ts';
import { getItem, getSession, putItem } from '../../learning/store.ts';
import { clockNow } from '../../learning/timer.ts';
import type { LearningSession, SessionOrigin } from '../../learning/types.ts';
import { weaknesses } from '../../learning/weakness.ts';
import { deleteWorkspaceItem } from '../../learning/workspace.ts';
import { Btn, Card, DeleteButton, Field, focusIt, Select, useT } from '../kit.tsx';
import { Round } from '../learn/CardsPage.tsx';
import { ReadingSelect, Say, Show, SomeMissing, Txt } from '../learn/content.tsx';
import { CheckView } from '../learn/LessonView.tsx';
import { lessonHref, linkButton, textLink } from '../learn/shared.tsx';
import { World, type WorldData } from '../learn/world.tsx';
import { fmtDay } from '../learning.tsx';
import { Alert, PageHeader } from '../parts.tsx';
import { PracticeRunner } from './MathAssess.tsx';

type Run = RevisionRun & { id: string };
const MINUTES = [10, 15, 20, 30, 45, 60];
/** A finished lesson is offered for a recap again after this many days. */
const RECAP_AFTER = 14;

// changes to one session follow each other, so that an answer given while another is saved is not lost
let queue: Promise<unknown> = Promise.resolve();
function change(id: string, f: (r: RevisionRun) => RevisionRun): Promise<void> {
  const next = queue.then(async () => {
    const r = readRevision((await getItem(id))?.data);
    if (r) await putItem({ id, kind: REVISION_KIND, updatedAt: Date.now(), data: f(r) });
  });
  queue = next.catch(() => {});
  return next;
}

// ------------------------------------------------------------------ what is available

function available(w: WorldData): Omit<RevisionInput, 'minutes' | 'parts'> {
  const { k, now } = w;
  const weak = weaknesses(w.map, w.states, k.bank);
  const missed = [...k.checks].sort((a, b) => a[1].lastAt - b[1].lastAt).filter(([, s]) => s.missed.length);
  const old = [...k.lessons]
    .filter(([, r]) => r.finishedAt && Math.max(r.finishedAt, r.lastAt) < addDays(now, -RECAP_AFTER))
    .sort((a, b) => a[1].lastAt - b[1].lastAt)
    .map(([l]) => l);
  const recap = [...weak.flatMap((c) => w.map.get(c.id)!.lesson ?? []), ...missed.map(([l]) => l), ...old];
  const started = [...k.cards].flatMap(([id, r]) => (cardState(r) ? [id] : []));
  return {
    minutesPerQuestion: minutesPerQuestion(k.sessions),
    mistakes: dueEntries(k.bank, now)
      .slice(0, MAX_RESUME)
      .map((e) => e.key),
    checks: missed.flatMap(([lesson, s]) => s.missed.map((check) => ({ lesson, check }))),
    cards: cardQueue(started, k.cards, now, 0),
    recap: [...new Set(recap)].filter((l) => findPlace(w.x, l)),
    practice: weak
      .slice(0, MAX_RESUME / WEAK_QUESTIONS)
      .map((c) => ({ ...practiceFor(w.map.get(c.id)!.tests!, k.mastery, WEAK_QUESTIONS), concept: c.id })),
  };
}
const count = (a: ReturnType<typeof available>, p: RevisionPart) =>
  p === 'practice' ? a.practice.reduce((n, x) => n + x.n, 0) : a[p].length;

function Setup({ w, onStart }: { w: WorldData; onStart: (id: string) => void }) {
  const t = useT();
  const [minutes, setMinutes] = useState(20);
  const [off, setOff] = useState<RevisionPart[]>([]);
  const [a] = useState(() => available(w));
  const has = PARTS.filter((p) => count(a, p) > 0);
  const parts = has.filter((p) => !off.includes(p));
  const { plan, minutes: planned } = planRevision({ ...a, minutes, parts });
  const size = planSize(plan);
  const [busy, setBusy] = useState(false);
  const start = async () => {
    if (busy) return;
    setBusy(true); // a double click starts one session
    const id = `${REVISION_KIND}:${ulid()}`;
    const data: RevisionRun = {
      at: clockNow(),
      minutes,
      plan,
      done: {},
      sessions: {},
      answers: [],
      cards: { again: 0, hard: 0, good: 0 },
    };
    await putItem({ id, kind: REVISION_KIND, updatedAt: data.at, data });
    onStart(id);
  };
  if (!has.length)
    return (
      <Card>
        <p className="mb-3" data-testid="revision-nothing">
          {t('rev.nothing')}
        </p>
        <a href="#/plan" className={linkButton(true)}>
          {t('rev.toPlan')}
        </a>
      </Card>
    );
  return (
    <Card>
      <div className="flex flex-col gap-4">
        <Field label={t('rev.minutes')} className="w-fit">
          <Select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} data-testid="revision-minutes">
            {MINUTES.map((m) => (
              <option key={m} value={m}>
                {t('learn.minutes', { n: m })}
              </option>
            ))}
          </Select>
        </Field>
        <fieldset>
          <legend className="mb-1 text-sm text-sub">{t('rev.parts')}</legend>
          <ul className="flex flex-col gap-2">
            {PARTS.map((p) => (
              <li key={p} className="flex flex-wrap items-baseline gap-x-3" data-testid="revision-part" data-part={p}>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={parts.includes(p)}
                    disabled={!has.includes(p)}
                    onChange={() => setOff(off.includes(p) ? off.filter((q) => q !== p) : [...off, p])}
                  />
                  {t(`rev.part.${p}`)}
                </label>
                <span className="text-sm text-sub">
                  {[
                    t('rev.available', { n: count(a, p) }),
                    size[p] ? t('rev.planned', { n: size[p], m: Math.max(1, Math.round(planned[p])) }) : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        </fieldset>
        <Btn
          variant="primary"
          className="w-fit"
          onClick={() => void start()}
          disabled={busy || !PARTS.some((p) => size[p])}
          data-testid="revision-start"
        >
          {t('rev.start')}
        </Btn>
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ the parts

interface Batch {
  exercises: Exercise[];
  origin: SessionOrigin;
  /** the paused session of this part */
  resume: LearningSession | null;
  /** every question was tried before */
  over: boolean;
}
async function loadBatch(run: Run, part: 'mistakes' | 'practice', w: WorldData): Promise<Batch> {
  const kind = part === 'mistakes' ? 'review' : 'smart';
  const id = run.sessions[part];
  const s = id ? await getSession(id) : undefined;
  if (s?.batch) {
    const got = await resolveBatch(s.batch);
    if (!got.missing)
      return { exercises: got.exercises, origin: s.origin ?? { kind }, resume: s, over: s.status !== 'active' };
  }
  if (part === 'mistakes') {
    const entries = run.plan.mistakes.flatMap((key) => w.k.bank.find((e) => e.key === key) ?? []);
    const { exercises, reasons } = await reviewExercises(entries, run.at);
    return { exercises, origin: { kind, reasons }, resume: null, over: false };
  }
  const specs = run.plan.practice.map((p) => ({
    ...p,
    reason: {
      code: 'conceptWeak' as const,
      n: Math.round(w.states.get(p.concept)?.exercises?.accuracy ?? 0),
      level: p.level,
    },
  }));
  const { exercises, reasons } = await practiceExercises(specs, run.id, recentIds(w.k.events, run.at));
  return { exercises, origin: { kind, reasons }, resume: null, over: false };
}
function Practice({
  run,
  part,
  w,
  finished,
}: {
  run: Run;
  part: 'mistakes' | 'practice';
  w: WorldData;
  finished: RefObject<boolean>;
}) {
  const t = useT();
  const got = useLoaded(`${run.id}-${part}`, () => loadBatch(run, part, w));
  return (
    <Show of={got}>
      {(b) =>
        b.over ? (
          <PartResult run={run} part={part} w={w} />
        ) : b.exercises.length ? (
          <PracticeRunner
            items={b.exercises}
            single={false}
            language={t.lang}
            origin={b.origin}
            resume={b.resume}
            complete={finished}
            onSession={(id) => void change(run.id, (r) => ({ ...r, sessions: { ...r.sessions, [part]: id } }))}
          />
        ) : (
          <Alert tone="warning">{t('step.failed')}</Alert>
        )
      }
    </Show>
  );
}

function Checks({ run }: { run: Run }) {
  // what was answered before a reload is not asked again
  const [open] = useState(() =>
    run.plan.checks.filter((c) => !run.answers.some((a) => a.lesson === c.lesson && a.check === c.check)),
  );
  const got = useLoaded(`${run.id}-checks`, () => loadLessons(open.map((c) => c.lesson)));
  const answered = (lesson: string, check: string, ok: boolean) =>
    void change(run.id, (r) =>
      r.answers.some((a) => a.lesson === lesson && a.check === check)
        ? r
        : { ...r, answers: [...r.answers, { lesson, check, ok, at: Date.now() }] },
    );
  return (
    <Show of={got}>
      {(lessons) => (
        <Card>
          <div className="flex flex-col gap-5">
            {open.map((c, i) => {
              const l = lessons[i];
              const k = l?.checks.find((q) => q.id === c.check);
              return (
                l &&
                k && (
                  <div key={`${c.lesson}|${c.check}`} className="flex flex-col gap-2">
                    <a href={lessonHref(l.id)} className={`${textLink} w-fit text-xs`}>
                      <Say b={l.title} />
                    </a>
                    <CheckView k={k} n={i + 1} onAnswer={(ok) => answered(l.id, k.id, ok)} />
                  </div>
                )
              );
            })}
            <SomeMissing list={lessons} />
          </div>
        </Card>
      )}
    </Show>
  );
}

function Cards({ run, w, onEnd }: { run: Run; w: WorldData; onEnd: () => void }) {
  const [cards] = useState(() => {
    const all = new Map(w.all.flatMap(cardsOf).map((c) => [c.id, c]));
    const fresh = (id: string) => !w.k.cards.get(id)?.some((r) => r.at >= run.at);
    return run.plan.cards.filter(fresh).flatMap((id) => all.get(id) ?? []);
  });
  const graded = (g: Grade) => void change(run.id, (r) => ({ ...r, cards: { ...r.cards, [g]: r.cards[g] + 1 } }));
  return <Round cards={cards} onEnd={onEnd} onGrade={graded} end="rev.next" />;
}

function Recap({ run, w }: { run: Run; w: WorldData }) {
  const t = useT();
  const recall = new Map([...w.map.values()].flatMap((c) => (c.lesson && c.recall ? [[c.lesson, c.recall]] : [])));
  return (
    <div className="flex flex-col gap-3">
      {run.plan.recap.map((id) => {
        const entry = findPlace(w.x, id)?.entry;
        return (
          entry && (
            <Card key={id} title={<Say b={entry.title} />}>
              <ul className="flex list-disc flex-col gap-1.5 ps-5" data-testid="recap">
                {(recall.get(id) ?? []).map((b, i) => (
                  <li key={i}>
                    <Txt b={b} as="div" />
                  </li>
                ))}
              </ul>
              <a href={lessonHref(id)} className={`${textLink} mt-3 inline-block text-sm`}>
                {t('cards.lesson')}
              </a>
            </Card>
          )
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ results

/** The result of one part on its own scale. */
function PartResult({ run, part, w }: { run: Run; part: RevisionPart; w: WorldData }): ReactNode {
  const t = useT();
  const planned = planSize(run.plan)[part];
  if (part === 'recap') return t(run.done.recap ? 'rev.result.recap' : 'rev.result.skipped', { n: planned });
  if (part === 'cards') {
    const { again, hard, good } = run.cards;
    return again + hard + good ? t('rev.result.cards', { again, hard, good }) : t('rev.result.skipped');
  }
  if (part === 'checks')
    return run.answers.length
      ? t('rev.result.answers', {
          c: run.answers.filter((a) => a.ok).length,
          n: run.answers.length,
          p: planned,
        })
      : t('rev.result.skipped');
  const id = run.sessions[part];
  const sum = w.k.sessions.find((s) => s.id === id)?.summary;
  return sum?.kind === 'math'
    ? t('rev.result.practice', { c: sum.firstAttemptCorrect, n: sum.answered, p: planned })
    : t('rev.result.skipped');
}
function Results({ run, w }: { run: Run; w: WorldData }) {
  const t = useT();
  const size = planSize(run.plan);
  return (
    <>
      <dl className="flex flex-col divide-y divide-line">
        {PARTS.filter((p) => size[p]).map((p) => (
          <div
            key={p}
            className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-2"
            data-testid="revision-result"
            data-part={p}
          >
            <dt className="font-medium">{t(`rev.part.${p}`)}</dt>
            <dd className="text-sm">
              <PartResult run={run} part={p} w={w} />
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-sm text-sub">{t('rev.apart')}</p>
    </>
  );
}

function Runner({ run, w, arrive }: { run: Run; w: WorldData; arrive: boolean }) {
  const t = useT();
  const part = openPart(run);
  const size = planSize(run.plan);
  const parts = PARTS.filter((p) => size[p]);
  /** set by the learner's "finish": the practice session of the part is then completed instead of paused */
  const finished = useRef(false);
  if (!part) return null;
  const finish = () => {
    finished.current = true;
    if (part === 'recap') for (const l of run.plan.recap) void openedLesson(l); // read again: the next recap is another
    const at = Date.now();
    void change(run.id, (r) => {
      const next = { ...r, done: { ...r.done, [part]: at } };
      return openPart(next) ? next : { ...next, endedAt: at };
    });
  };
  const end = () => {
    finished.current = true;
    void change(run.id, (r) => ({ ...r, endedAt: Date.now() }));
  };
  return (
    <div className="flex flex-col gap-4" data-testid="revision" data-part={part}>
      <ol className="flex flex-wrap gap-2 text-sm" aria-label={t('rev.parts')}>
        {parts.map((p) => (
          <li
            key={p}
            aria-current={p === part ? 'step' : undefined}
            className={`rounded-md border px-2 py-1 ${p === part ? 'border-accent font-medium' : 'border-line text-sub'}`}
          >
            {`${run.done[p] ? '✓ ' : ''}${t(`rev.part.${p}`)} (${size[p]})`}
          </li>
        ))}
      </ol>
      <h2 className="text-lg font-semibold outline-none" {...(arrive ? { tabIndex: -1, ref: focusIt } : {})}>
        {t(`rev.part.${part}`)}
      </h2>
      {part === 'mistakes' || part === 'practice' ? (
        <Practice key={part} run={run} part={part} w={w} finished={finished} />
      ) : part === 'checks' ? (
        <Checks run={run} />
      ) : part === 'cards' ? (
        <Cards run={run} w={w} onEnd={finish} />
      ) : (
        <Recap run={run} w={w} />
      )}
      <div className="flex flex-wrap gap-2">
        <Btn variant="primary" onClick={finish} data-testid="revision-next">
          {t('rev.next')}
        </Btn>
        <Btn variant="ghost" onClick={end} data-testid="revision-end">
          {t('rev.end')}
        </Btn>
      </div>
    </div>
  );
}

function Revision({ w }: { w: WorldData }) {
  const t = useT();
  const runs = w.k.revisions;
  // a run whose parts are all done is over, also when its end was not stored
  const [first] = useState(() => {
    const r = runs.find((q) => openPart(q));
    return r ? { id: r.id, part: openPart(r) } : null;
  });
  const [current, setCurrent] = useState<string | null>(first?.id ?? null);
  const run = runs.find((r) => r.id === current);
  const part = run && openPart(run);
  // a new runner for every part: each part has its own "finished"; the focus follows, except when the page was just opened
  if (run && part) return <Runner key={part} run={run} w={w} arrive={run.id !== first?.id || part !== first.part} />;
  if (run)
    return (
      <Card title={t('rev.done')} arrive>
        <Results run={run} w={w} />
        <Btn variant="primary" className="mt-3" onClick={() => setCurrent(null)} data-testid="revision-again">
          {t('rev.again')}
        </Btn>
      </Card>
    );
  const past = runs.filter((r) => !openPart(r)).slice(0, 10);
  return (
    <>
      <Setup w={w} onStart={setCurrent} />
      {past.length > 0 && (
        <Card title={t('rev.history')}>
          <ul className="flex flex-col divide-y divide-line">
            {past.map((r) => (
              <li key={r.id} className="flex items-start gap-2 py-1">
                <details className="min-w-0 flex-1">
                  <summary className="focus-ring cursor-pointer rounded py-1">
                    {`${fmtDay(t, r.at)} · ${t('learn.minutes', { n: r.minutes })}`}
                  </summary>
                  <Results run={r} w={w} />
                </details>
                <DeleteButton onDelete={() => void deleteWorkspaceItem(r.id)} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

export default function RevisionPage() {
  const t = useT();
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="revision" title={t('nav.revision')} intro={t('rev.intro')} actions={<ReadingSelect />} />
      <World>{(w) => <Revision w={w} />}</World>
    </div>
  );
}
