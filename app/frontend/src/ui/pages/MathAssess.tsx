// FB-05/FB-06 (owner feedback, D-62): Practice and Test modes on the Mathematics and Mixed Practice pages. Browse
// mode (the existing page) never records anything; these two record learning sessions (src/learning).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Flag, FlagOff, Lightbulb, ListChecks, RotateCcw, Send } from 'lucide-react';
import type { Exercise } from '../../core/types.ts';
import { answerSpec, emptyAnswer, isBlank, type Assessment, assess, type TypedAnswer } from '../../learning/assess.ts';
import {
  addAttempt,
  currentDatasetVersion,
  mathRef,
  newMathItem,
  newSession,
  resolveRef,
  setFinal,
} from '../../learning/record.ts';
import { finalOutcome } from '../../learning/scoring.ts';
import { listSessions, saveSession } from '../../learning/store.ts';
import { useActiveClock } from '../../learning/timer.ts';
import type { LearningSession, MathItem, MathSummary, SessionOrigin, TestConfig } from '../../learning/types.ts';
import { setFlag, useMarks } from '../../learning/marks.ts';
import { exerciseKey } from '../../learning/review.ts';
import { getSession } from '../../learning/store.ts';
import { ReasonChip } from '../learning.tsx';
import { AnswerForm, AnswerText, OutcomeBadge } from '../assessment.tsx';
import { Btn, Card, LevelBadge, MathTex, Steps, useT } from '../kit.tsx';

const blankFor = (ex: Exercise): TypedAnswer => {
  const s = answerSpec(ex);
  return s.assessable ? emptyAnswer(s) : {};
};

export const fmtDuration = (ms: number) => {
  const s = Math.round(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${m}:${String(sec).padStart(2, '0')}`;
};

// ------------------------------------------------------------------------------------------------ practice

interface PracticeState {
  answer: TypedAnswer;
  last: Assessment | null;
  /** feedback for a check that was not recorded (empty, incomplete, malformed) */
  notice: string | null;
  steps: number;
  revealed: boolean;
}

/**
 * Practice mode: type an answer, check it, retry, ask for the next solution step (a hint) or the whole solution.
 * The learning session for this batch is created on the first check, hint or reveal (browsing alone records nothing)
 * and completed when the batch changes or the owner leaves the mode.
 */
export function PracticeRunner({
  items,
  single,
  language,
  origin,
}: {
  items: Exercise[];
  single: boolean;
  language: 'ar' | 'en';
  /** Release A: Smart Practice, review or Daily Challenge batch (recorded in the session; reasons shown) */
  origin?: SessionOrigin;
}) {
  const t = useT();
  const clock = useActiveClock();
  const marks = useMarks();
  const flagged = useMemo(() => new Set((marks ?? []).filter((m) => m.flaggedAt).map((m) => m.key)), [marks]);
  const [state, setState] = useState<Record<string, PracticeState>>({});
  const [index, setIndex] = useState(0);
  const [page, setPage] = useState(0);
  const session = useRef<LearningSession | null>(null);
  const PAGE = 10;

  // a new batch starts from blank answers (state adjusted while rendering, as React recommends)
  const [shownItems, setShownItems] = useState(items);
  if (shownItems !== items) {
    setShownItems(items);
    setState({});
    setIndex(0);
    setPage(0);
  }
  // the batch changed (or the runner unmounts): complete the current session; a new one starts on the next action
  useEffect(() => {
    return () => {
      const s = session.current;
      session.current = null;
      if (s && s.items.length)
        void saveSession({ ...s, status: 'completed', endedAt: Date.now(), activeMs: clock.ms() });
    };
  }, [items, clock]);

  const record = useCallback(
    async (ex: Exercise, change: (it: MathItem) => MathItem) => {
      const dataset = await currentDatasetVersion();
      let s = session.current;
      if (!s) {
        clock.reset();
        s = newSession('math', 'practice', language, [], origin ? { origin } : {});
      }
      const at = s.items.findIndex((i) => i.kind === 'math' && i.ref.id === ex.id);
      const prev = at >= 0 ? (s.items[at] as MathItem) : newMathItem(ex, dataset);
      const next = change(prev);
      const list = [...s.items];
      if (at >= 0) list[at] = next;
      else list.push(next);
      s = { ...s, items: list, updatedAt: Date.now(), activeMs: clock.ms() };
      session.current = s;
      session.current = await saveSession(s);
    },
    [clock, language, origin],
  );

  const st = (id: string, ex: Exercise): PracticeState =>
    state[id] ?? { answer: blankFor(ex), last: null, notice: null, steps: 0, revealed: false };
  const patch = (id: string, ex: Exercise, p: Partial<PracticeState>) =>
    setState((x) => ({ ...x, [id]: { ...st(id, ex), ...p } }));

  const check = (ex: Exercise) => {
    const cur = st(ex.id, ex);
    const spec = answerSpec(ex);
    const a = assess(spec, cur.answer);
    if (a.outcome === 'unanswered' || a.outcome === 'incomplete' || a.outcome === 'malformed') {
      patch(ex.id, ex, { notice: t(`assess.notice.${a.outcome}`), last: a.outcome === 'malformed' ? a : cur.last });
      return;
    }
    patch(ex.id, ex, { last: a, notice: null });
    void record(ex, (it) => addAttempt(it, ex, cur.answer).item);
  };
  const hint = (ex: Exercise) => {
    const cur = st(ex.id, ex);
    const steps = Math.min(ex.solutionSteps.length, cur.steps + 1);
    patch(ex.id, ex, { steps });
    void record(ex, (it) => ({ ...it, hints: Math.max(it.hints, steps) }));
  };
  const reveal = (ex: Exercise) => {
    patch(ex.id, ex, { revealed: true, steps: ex.solutionSteps.length });
    void record(ex, (it) => ({ ...it, revealed: true }));
  };

  const card = (ex: Exercise, n: number) => {
    const spec = answerSpec(ex);
    const cur = st(ex.id, ex);
    return (
      <article
        key={ex.id}
        className="rounded-lg border border-line bg-surface p-3"
        data-testid="practice-item"
        data-id={ex.id}
      >
        <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold">{n}.</span>
          <code className="text-sub">{ex.id}</code>
          <LevelBadge level={ex.difficulty} />
          {origin?.reasons?.[ex.id] && <ReasonChip reason={origin.reasons[ex.id]} />}
          <FlagButton ex={ex} on={flagged.has(exerciseKey(ex))} />
        </div>
        <p className="mb-1 text-xs text-sub">{t(ex.question.instructionKey)}</p>
        <div className="py-2">
          <MathTex tex={ex.question.latex} display />
        </div>
        {spec.assessable ? (
          <>
            <AnswerForm
              spec={spec}
              value={cur.answer}
              onChange={(v) => patch(ex.id, ex, { answer: v, last: null, notice: null })}
              results={cur.last?.fields}
              idPrefix={ex.id}
              onSubmit={() => check(ex)}
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Btn variant="primary" onClick={() => check(ex)} data-testid="check">
                <ListChecks size={14} /> {t('assess.check')}
              </Btn>
              {cur.last?.outcome === 'incorrect' && (
                <Btn onClick={() => patch(ex.id, ex, { answer: blankFor(ex), last: null })} data-testid="retry">
                  <RotateCcw size={14} /> {t('assess.retry')}
                </Btn>
              )}
              {cur.steps < ex.solutionSteps.length && !cur.revealed && (
                <Btn variant="ghost" onClick={() => hint(ex)} data-testid="hint">
                  <Lightbulb size={14} /> {t('assess.hint')}
                </Btn>
              )}
              {!cur.revealed && (
                <Btn variant="ghost" onClick={() => reveal(ex)} data-testid="reveal">
                  {t('practice.showSolution')}
                </Btn>
              )}
              {cur.last && (cur.last.outcome === 'correct' || cur.last.outcome === 'incorrect') && (
                <OutcomeBadge outcome={cur.last.outcome} />
              )}
              {cur.notice && (
                <span className="text-sm text-sub" role="status">
                  {cur.notice}
                </span>
              )}
            </div>
          </>
        ) : (
          <p className="text-sm text-sub" data-testid="unassessable">
            {t('assess.unassessable')}
          </p>
        )}
        {(cur.steps > 0 || cur.revealed) && (
          <div className="mt-2 rounded-md bg-muted/50 p-2" data-testid="practice-steps">
            {cur.revealed && (
              <div className="mb-1 text-sm">
                <span className="text-sub">{t('practice.col.answer')}: </span>
                <MathTex tex={ex.answer.latex} />
              </div>
            )}
            <Steps steps={ex.solutionSteps.slice(0, cur.revealed ? undefined : cur.steps)} />
          </div>
        )}
      </article>
    );
  };

  if (!items.length) return <p className="text-sub">{t('practice.empty')}</p>;
  if (single) {
    const i = Math.min(index, items.length - 1);
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-sub">{t('assess.practiceNote')}</p>
        {card(items[i], i + 1)}
        <div className="flex flex-wrap items-center gap-2">
          <Btn onClick={() => setIndex(Math.max(0, i - 1))} disabled={i === 0}>
            {t.lang === 'ar' ? <ChevronRight size={14} /> : <ChevronLeft size={14} />} {t('practice.prevEx')}
          </Btn>
          <span className="text-sm text-sub">{`${i + 1} / ${items.length}`}</span>
          <Btn onClick={() => setIndex(Math.min(items.length - 1, i + 1))} disabled={i >= items.length - 1}>
            {t('practice.nextEx')} {t.lang === 'ar' ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
          </Btn>
        </div>
      </div>
    );
  }
  const pages = Math.max(1, Math.ceil(items.length / PAGE));
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-sub">{t('assess.practiceNote')}</p>
      {items.slice(page * PAGE, (page + 1) * PAGE).map((ex, k) => card(ex, page * PAGE + k + 1))}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Btn onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}>
          {t('common.prev')}
        </Btn>
        <span>{`${t('common.page')} ${page + 1} ${t('common.of')} ${pages}`}</span>
        <Btn onClick={() => setPage((p) => Math.min(pages - 1, p + 1))} disabled={page >= pages - 1}>
          {t('common.next')}
        </Btn>
      </div>
    </div>
  );
}

/** Release A: flag an exercise for (additional) review in the Mistake Bank, or unflag it. */
function FlagButton({ ex, on }: { ex: Exercise; on: boolean }) {
  const t = useT();
  return (
    <button
      type="button"
      className="focus-ring ms-auto inline-flex items-center gap-1 rounded px-1 text-xs text-sub hover:bg-muted"
      aria-pressed={on}
      onClick={() => void currentDatasetVersion().then((d) => setFlag(mathRef(ex, d), !on))}
      data-testid="flag-review"
    >
      {on ? <FlagOff size={12} aria-hidden /> : <Flag size={12} aria-hidden />}{' '}
      {t(on ? 'review.unflag' : 'review.flag')}
    </button>
  );
}

// ------------------------------------------------------------------------------------------------ test

type Phase = 'setup' | 'running' | 'review' | 'done';

export function TestRunner({
  config,
  load,
  language,
  launch,
  onRetryIncorrect,
}: {
  /** the page's current selection, used for a new test */
  config: TestConfig;
  /** loads the exercises of a new test from the page's selection */
  load: (quantity: number) => Promise<Exercise[]>;
  language: 'ar' | 'en';
  /** a test repeated from Results History */
  launch?: { exercises: Exercise[]; repeatOf?: string; config?: TestConfig; resume?: string } | null;
  onRetryIncorrect: (exercises: Exercise[]) => void;
}) {
  const t = useT();
  const clock = useActiveClock();
  const [phase, setPhase] = useState<Phase>('setup');
  const [session, setSession] = useState<LearningSession | null>(null);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<string, TypedAnswer>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [resumable, setResumable] = useState<LearningSession | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const questionStart = useRef(0);
  const qty = Math.min(100, Math.max(1, config.quantity));

  useEffect(() => {
    void listSessions().then((all) =>
      setResumable(all.find((s) => s.activity === 'math' && s.mode === 'test' && s.status === 'active') ?? null),
    );
  }, [phase]);

  const begin = useCallback(
    async (list: Exercise[], cfg: TestConfig, repeatOf?: string) => {
      const dataset = await currentDatasetVersion();
      clock.reset();
      questionStart.current = clock.ms();
      const s = await saveSession(
        newSession(
          'math',
          'test',
          language,
          list.map((ex) => newMathItem(ex, dataset)),
          {
            config: cfg,
            ...(repeatOf ? { repeatOf } : {}),
          },
        ),
      );
      setExercises(list);
      setAnswers(Object.fromEntries(list.map((ex) => [ex.id, blankFor(ex)])));
      setSession(s);
      setCurrent(0);
      setConfirm(false);
      setPhase('running');
    },
    [clock, language],
  );

  const launched = useRef(false);
  useEffect(() => {
    if (launch && !launch.resume && !launched.current) {
      launched.current = true;
      void begin(launch.exercises, launch.config ?? { ...config, quantity: launch.exercises.length }, launch.repeatOf);
    }
  }, [launch, begin, config]);

  const start = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const list = (await load(qty)).slice(0, qty);
      if (!list.length) throw new Error(t('practice.empty'));
      await begin(list, { ...config, quantity: list.length });
    } catch (e) {
      setNotice(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  };

  const resume = async (s: LearningSession) => {
    setBusy(true);
    setNotice(null);
    const list: Exercise[] = [];
    for (const it of s.items) {
      if (it.kind !== 'math') continue;
      const r = await resolveRef(it.ref);
      if (!r.ex) {
        setBusy(false);
        setNotice(t(r.reason === 'offline' ? 'assess.resumeOffline' : 'assess.resumeMissing'));
        return;
      }
      list.push(r.ex);
    }
    clock.reset(s.activeMs);
    questionStart.current = clock.ms();
    setExercises(list);
    setAnswers(
      Object.fromEntries(list.map((ex, i) => [ex.id, (s.items[i] as MathItem).final?.answer ?? blankFor(ex)])),
    );
    setSession(s);
    setCurrent(0);
    setPhase('running');
    setBusy(false);
  };

  // Release A: "Continue test" on Home resumes that unfinished test directly
  useEffect(() => {
    if (!launch?.resume || launched.current) return;
    launched.current = true;
    void getSession(launch.resume).then((s) => {
      if (s && s.status === 'active' && s.mode === 'test') void resume(s);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the hand-over
  }, [launch]);

  /** Save the held answers (and the time spent on the current question) — the test can be resumed from here. */
  const persist = useCallback(
    async (s: LearningSession, ans: Record<string, TypedAnswer>, at: number, extra: Partial<LearningSession> = {}) => {
      const now = clock.ms();
      const spent = now - questionStart.current;
      questionStart.current = now;
      const items = s.items.map((it, i) => {
        if (it.kind !== 'math') return it;
        const ex = exercises[i];
        const withTime = i === at ? { ...it, activeMs: it.activeMs + Math.max(0, spent) } : it;
        return ex ? setFinal(withTime, ex, ans[ex.id] ?? {}) : withTime;
      });
      const next = await saveSession({ ...s, items, updatedAt: Date.now(), activeMs: now, ...extra });
      setSession(next);
      return next;
    },
    [clock, exercises],
  );

  const go = (i: number) => {
    if (session) void persist(session, answers, current);
    setCurrent(Math.max(0, Math.min(exercises.length - 1, i)));
    setPhase('running');
  };

  const submit = async () => {
    if (!session) return;
    const done = await persist(session, answers, current, { status: 'completed', endedAt: Date.now() });
    setSession(done);
    setPhase('done');
    setOpen(new Set());
  };
  const discard = async (s: LearningSession) => {
    await saveSession({ ...s, status: 'abandoned', endedAt: Date.now() });
    setResumable(null);
  };

  const unanswered = useMemo(() => exercises.filter((ex) => isBlank(answers[ex.id])).length, [exercises, answers]);

  if (phase === 'setup')
    return (
      <Card title={t('assess.test.title')}>
        <p className="text-sm text-sub">{t('assess.test.intro', { n: qty })}</p>
        {config.quantity > 100 && <p className="mt-1 text-xs text-sub">{t('assess.test.capped')}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Btn variant="primary" onClick={() => void start()} disabled={busy} data-testid="start-test">
            {t('assess.test.start')}
          </Btn>
          {resumable && (
            <>
              <Btn onClick={() => void resume(resumable)} disabled={busy} data-testid="resume-test">
                {t('assess.test.resume', {
                  n: resumable.items.length,
                  when: new Date(resumable.startedAt).toLocaleString(t.lang === 'ar' ? 'ar' : 'en'),
                })}
              </Btn>
              <Btn variant="ghost" onClick={() => void discard(resumable)} disabled={busy}>
                {t('assess.test.discard')}
              </Btn>
            </>
          )}
        </div>
        {notice && (
          <p className="mt-2 text-sm text-sub" role="status">
            {notice}
          </p>
        )}
      </Card>
    );

  if (!session) return null;

  const navigator = (
    <nav aria-label={t('assess.test.questions')} className="flex flex-wrap gap-1" data-testid="test-nav">
      {exercises.map((ex, i) => {
        const blank = isBlank(answers[ex.id]);
        return (
          <button
            key={ex.id}
            type="button"
            onClick={() => go(i)}
            aria-current={phase === 'running' && i === current ? 'step' : undefined}
            aria-label={`${t('assess.test.question')} ${i + 1}${blank ? ` (${t('assess.outcome.unanswered')})` : ''}`}
            className={`focus-ring h-8 min-w-8 rounded-md border px-1.5 text-sm ${phase === 'running' && i === current ? 'border-accent bg-accent text-accent-ink' : blank ? 'border-control bg-surface' : 'border-accent/60 bg-accent/10'}`}
          >
            {i + 1}
          </button>
        );
      })}
    </nav>
  );

  if (phase === 'done') {
    const sum = session.summary as MathSummary;
    return (
      <div className="flex flex-col gap-3">
        <Card title={t('assess.test.result')}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="test-summary">
            <Stat label={t('assess.score')} value={`${sum.earned} / ${sum.possible}`} />
            <Stat
              label={t('assess.percent')}
              value={sum.percent === null ? '—' : `${sum.percent}%`}
              testId="test-percent"
            />
            <Stat label={t('assess.outcome.correct')} value={String(sum.correct)} />
            <Stat label={t('assess.outcome.incorrect')} value={String(sum.incorrect)} />
            <Stat label={t('assess.outcome.unanswered')} value={String(sum.unanswered)} />
            <Stat label={t('assess.time')} value={fmtDuration(session.activeMs)} />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn onClick={() => void begin(exercises, session.config ?? config, session.id)} data-testid="retake">
              <RotateCcw size={14} /> {t('assess.test.retake')}
            </Btn>
            {sum.incorrect + sum.unanswered > 0 && (
              <Btn
                onClick={() =>
                  onRetryIncorrect(
                    exercises.filter((_, i) => finalOutcome(session.items[i] as MathItem, 'test') !== 'correct'),
                  )
                }
              >
                {t('assess.retryIncorrect')}
              </Btn>
            )}
            <Btn variant="ghost" onClick={() => setPhase('setup')}>
              {t('assess.test.new')}
            </Btn>
          </div>
        </Card>
        {exercises.map((ex, i) => {
          const it = session.items[i] as MathItem;
          const spec = answerSpec(ex);
          const o = finalOutcome(it, 'test');
          const isOpen = open.has(ex.id);
          return (
            <article key={ex.id} className="rounded-lg border border-line bg-surface p-3" data-testid="review-item">
              <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold">{i + 1}.</span>
                <code className="text-sub">{ex.id}</code>
                <LevelBadge level={ex.difficulty} />
                <OutcomeBadge outcome={o === 'unassessable' ? 'unassessable' : o} />
              </div>
              <MathTex tex={ex.question.latex} display />
              {spec.assessable && (
                <p className="mt-1 text-sm">
                  <span className="text-sub">{t('assess.yourAnswer')}: </span>
                  <AnswerText spec={spec} value={it.final?.answer} />
                </p>
              )}
              <p className="mt-1 text-sm">
                <span className="text-sub">{t('assess.correctAnswer')}: </span>
                <MathTex tex={ex.answer.latex} />
              </p>
              <Btn
                variant="ghost"
                className="mt-1"
                aria-expanded={isOpen}
                onClick={() =>
                  setOpen((x) => {
                    const n = new Set(x);
                    if (n.has(ex.id)) n.delete(ex.id);
                    else n.add(ex.id);
                    return n;
                  })
                }
              >
                {isOpen ? t('practice.hideSolution') : t('practice.showSolution')}
              </Btn>
              {isOpen && <Steps steps={ex.solutionSteps} />}
            </article>
          );
        })}
      </div>
    );
  }

  if (phase === 'review')
    return (
      <Card title={t('assess.test.reviewTitle')}>
        {navigator}
        <ol className="mt-3 flex flex-col gap-2" data-testid="test-review">
          {exercises.map((ex, i) => {
            const spec = answerSpec(ex);
            const blank = isBlank(answers[ex.id]);
            return (
              <li key={ex.id} className="flex flex-wrap items-center gap-2 text-sm">
                <button type="button" className="focus-ring font-semibold underline" onClick={() => go(i)}>
                  {t('assess.test.question')} {i + 1}
                </button>
                {blank ? (
                  <span className="text-sub">{t('assess.outcome.unanswered')}</span>
                ) : spec.assessable ? (
                  <AnswerText spec={spec} value={answers[ex.id]} />
                ) : null}
              </li>
            );
          })}
        </ol>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {unanswered > 0 && !confirm ? (
            <Btn variant="primary" onClick={() => setConfirm(true)} data-testid="submit-test">
              <Send size={14} /> {t('assess.test.submit')}
            </Btn>
          ) : (
            <Btn
              variant="primary"
              onClick={() => void submit()}
              data-testid={confirm ? 'submit-anyway' : 'submit-test'}
            >
              <Send size={14} /> {confirm ? t('assess.test.submitAnyway') : t('assess.test.submit')}
            </Btn>
          )}
          <Btn variant="ghost" onClick={() => go(current)}>
            {t('assess.test.backToQuestions')}
          </Btn>
          {unanswered > 0 && (
            <span className="text-sm text-sub" role="status">
              {t('assess.test.unansweredWarn', { n: unanswered })}
            </span>
          )}
        </div>
      </Card>
    );

  const ex = exercises[current];
  const spec = answerSpec(ex);
  return (
    <Card title={`${t('assess.test.question')} ${current + 1} / ${exercises.length}`}>
      {navigator}
      <div className="mt-3" data-testid="test-question" data-id={ex.id}>
        <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
          <code className="text-sub">{ex.id}</code>
          <LevelBadge level={ex.difficulty} />
        </div>
        <p className="mb-1 text-xs text-sub">{t(ex.question.instructionKey)}</p>
        <div className="py-2">
          <MathTex tex={ex.question.latex} display />
        </div>
        {spec.assessable ? (
          <AnswerForm
            spec={spec}
            value={answers[ex.id] ?? emptyAnswer(spec)}
            onChange={(v) => setAnswers((a) => ({ ...a, [ex.id]: v }))}
            idPrefix={ex.id}
            onSubmit={() => go(current + 1)}
          />
        ) : (
          <p className="text-sm text-sub">{t('assess.unassessable')}</p>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Btn onClick={() => go(current - 1)} disabled={current === 0}>
          {t.lang === 'ar' ? <ChevronRight size={14} /> : <ChevronLeft size={14} />} {t('common.prev')}
        </Btn>
        <Btn onClick={() => go(current + 1)} disabled={current >= exercises.length - 1} data-testid="test-next">
          {t('common.next')} {t.lang === 'ar' ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
        </Btn>
        <Btn
          variant="primary"
          onClick={() => {
            void persist(session, answers, current);
            setPhase('review');
          }}
          data-testid="review-test"
        >
          {t('assess.test.review')}
        </Btn>
      </div>
      <p className="mt-2 text-xs text-sub">{t('assess.test.hiddenNote')}</p>
    </Card>
  );
}

export function Stat({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div className="rounded-md border border-line p-2">
      <div className="text-xs text-sub">{label}</div>
      <div className="text-lg font-semibold" data-testid={testId} dir="ltr">
        {value}
      </div>
    </div>
  );
}
