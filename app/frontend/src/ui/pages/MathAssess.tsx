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
import type {
  Confidence,
  LearningSession,
  MathItem,
  MathSummary,
  SessionOrigin,
  TestConfig,
  TestKind,
} from '../../learning/types.ts';
import {
  deadlineOf,
  diagnosticReport,
  kindOf,
  loadTestExercises,
  pace,
  remainingMs,
  SPEED_DEFAULTS,
  TEST_KINDS,
  TIME_LIMITS,
} from '../../learning/tests.ts';
import { saveTemplate, TEMPLATE_KIND, templateConfig, type TestTemplate } from '../../learning/workspace.ts';
import { useItems, type PersonalItem } from '../../learning/store.ts';
import { CollectionPicker, ConfidencePicker, NoteButton } from '../workspace.tsx';
import { setFlag, useMarks } from '../../learning/marks.ts';
import { exerciseKey } from '../../learning/review.ts';
import { getSession } from '../../learning/store.ts';
import { ReasonChip } from '../learning.tsx';
import { leaveStatus, MAX_RESUME } from '../../learning/continuity.ts';
import { AnswerForm, AnswerText, OutcomeBadge } from '../assessment.tsx';
import { Btn, Card, Field, LevelBadge, MathTex, Select, Steps, useT } from '../kit.tsx';
import { catName } from '../learning.tsx';
import { QuestionTex } from '../Diagram.tsx';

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
  /** Release B: how sure the owner is (recorded with the first check only) */
  confidence?: Confidence;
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
  resume,
}: {
  items: Exercise[];
  single: boolean;
  language: 'ar' | 'en';
  /** Release A: Smart Practice, review or Daily Challenge batch (recorded in the session; reasons shown) */
  origin?: SessionOrigin;
  /** Release N (D-76): a paused practice of exactly this batch, continued as the same session */
  resume?: LearningSession | null;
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
  // the batch changed (or the runner unmounts): complete the current session, or keep it paused (active) when some
  // exercise of its stored batch was not tried yet (Release N, learning/continuity.ts); a new one starts on the next
  // action
  useEffect(() => {
    return () => {
      const s = session.current;
      session.current = null;
      if (s && s.items.length) {
        const status = leaveStatus(s);
        void saveSession({
          ...s,
          status,
          updatedAt: Date.now(),
          activeMs: clock.ms(),
          ...(status === 'completed' ? { endedAt: Date.now() } : {}),
        });
      }
    };
  }, [items, clock]);
  // Release N: continue a paused practice — the same session (id, items, answers, active time) for the same batch
  const resumed = useRef(false);
  useEffect(() => {
    if (!resume || resumed.current || session.current || resume.status !== 'active') return;
    const ids = items.map((e) => e.id).join(',');
    if (!resume.batch || resume.batch.map((r) => r.id).join(',') !== ids) return;
    resumed.current = true;
    session.current = resume;
    clock.reset(resume.activeMs);
    const restored: Record<string, PracticeState> = {};
    for (const it of resume.items) {
      if (it.kind !== 'math') continue;
      const ex = items.find((e) => e.id === it.ref.id);
      if (!ex) continue;
      const lastAttempt = it.attempts[it.attempts.length - 1];
      restored[ex.id] = {
        answer: lastAttempt?.answer ?? blankFor(ex),
        last: lastAttempt ? assess(answerSpec(ex), lastAttempt.answer) : null,
        notice: null,
        steps: it.revealed ? ex.solutionSteps.length : Math.min(ex.solutionSteps.length, it.hints),
        revealed: it.revealed,
      };
    }
    // after this commit (the batch reset above runs while rendering)
    queueMicrotask(() => setState(restored));
  }, [resume, items, clock]);
  // Release N: Smart Practice may plan a length; it is a guide shown beside the batch and never ends the session
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!origin?.minutes) return;
    const id = window.setInterval(() => setTick((x) => x + 1), 15_000);
    return () => window.clearInterval(id);
  }, [origin?.minutes]);

  const record = useCallback(
    async (ex: Exercise, change: (it: MathItem) => MathItem) => {
      const dataset = await currentDatasetVersion();
      let s = session.current;
      if (!s) {
        clock.reset();
        s = newSession('math', 'practice', language, [], origin ? { origin } : {});
        // Release N: the batch is kept (up to MAX_RESUME exercises) so an unfinished practice can be resumed
        if (items.length <= MAX_RESUME) s = { ...s, batch: items.map((e) => mathRef(e, dataset)) };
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
    [clock, language, origin, items],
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
    void record(ex, (it) => {
      const next = addAttempt(it, ex, cur.answer).item;
      // Release B: the confidence given before the first check belongs to that check (later ones are retries)
      return it.attempts.length === 0 && cur.confidence ? { ...next, confidence: cur.confidence } : next;
    });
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
          <CollectionPicker ex={ex} />
        </div>
        <p className="mb-1 text-xs text-sub">{t(ex.question.instructionKey)}</p>
        <div className="py-2">
          <QuestionTex ex={ex} display />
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
            {!cur.last && (
              <div className="mt-2">
                <ConfidencePicker
                  value={cur.confidence}
                  onChange={(c) => patch(ex.id, ex, { confidence: c })}
                  idPrefix={ex.id}
                />
              </div>
            )}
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
        <div className="mt-2">
          <NoteButton ex={ex} />
        </div>
      </article>
    );
  };

  if (!items.length) return <p className="text-sub">{t('practice.empty')}</p>;
  // D-72: answers typed as expressions (roots, i, √) get their own note; each field also shows its accepted notation
  const practiceNote = items.some(
    (e) => e.answer.value && typeof e.answer.value === 'object' && 'form' in e.answer.value,
  )
    ? 'assess.practiceNoteForms'
    : 'assess.practiceNote';
  const usedMin = Math.floor(clock.ms() / 60_000);
  const planLine = origin?.minutes ? (
    <p className="text-sm" role="status" data-testid="practice-plan">
      {t(usedMin >= origin.minutes ? 'practice.planReached' : 'practice.plan', { m: origin.minutes, u: usedMin })}
    </p>
  ) : null;
  const pauseNote = items.length <= MAX_RESUME ? <p className="text-xs text-sub">{t('practice.pauseNote')}</p> : null;
  if (single) {
    const i = Math.min(index, items.length - 1);
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-sub">{t(practiceNote)}</p>
        {planLine}
        {pauseNote}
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
      <p className="text-sm text-sub">{t(practiceNote)}</p>
      {planLine}
      {pauseNote}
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
  // Release B: test kind, time limit, speed-drill size, templates and the clock of a timed test
  const [kind, setKind] = useState<TestKind>('standard');
  const [limit, setLimit] = useState(0);
  const [speedQty, setSpeedQty] = useState<number>(SPEED_DEFAULTS.quantity);
  const [tplName, setTplName] = useState('');
  const [tplMsg, setTplMsg] = useState<string | null>(null);
  const templates = ((useItems(TEMPLATE_KIND) ?? []) as PersonalItem<TestTemplate>[]).sort(
    (a, b) => b.updatedAt - a.updatedAt,
  );
  const [now, setNow] = useState(() => Date.now());
  const submitting = useRef(false);

  /** The configuration of a new test from the page's selection and the choices above. */
  const setupConfig = (): TestConfig => {
    const base: TestConfig = {
      ...config,
      ...(kind !== 'standard' ? { kind } : {}),
      ...(limit > 0 ? { timeLimitMin: limit } : {}),
    };
    if (kind === 'diagnostic') return { ...base, quantity: config.categories.length * 2 };
    if (kind === 'speed') return { ...base, quantity: Math.min(100, Math.max(1, speedQty)) };
    return { ...base, quantity: qty };
  };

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
      submitting.current = false;
      setNow(Date.now());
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
      const cfg = setupConfig();
      const list =
        kind === 'diagnostic' ? await loadTestExercises(cfg) : (await load(cfg.quantity)).slice(0, cfg.quantity);
      if (!list.length) throw new Error(t('practice.empty'));
      await begin(list, { ...cfg, quantity: list.length });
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
    submitting.current = false;
    setNow(Date.now());
    setPhase('running');
    setBusy(false);
  };

  /** Release B: start a saved template (a fresh seed: new questions each time). */
  const startTemplate = async (tp: TestTemplate) => {
    setBusy(true);
    setNotice(null);
    try {
      const cfg = templateConfig(tp);
      const list = await loadTestExercises(cfg);
      if (!list.length) throw new Error(t('practice.empty'));
      await begin(list, { ...cfg, quantity: list.length });
    } catch (e) {
      setNotice(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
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

  const submit = async (reason?: 'timeUp') => {
    if (!session || submitting.current) return;
    submitting.current = true;
    const d = deadlineOf(session);
    // a timed test that ran out while the app was closed ends at its deadline, not when it was reopened
    const end = reason === 'timeUp' && d !== null ? Math.min(Date.now(), d) : Date.now();
    const done = await persist(session, answers, current, {
      status: 'completed',
      endedAt: end,
      ...(reason ? { endReason: reason } : {}),
    });
    setSession(done);
    setPhase('done');
    setOpen(new Set());
  };

  // Release B: the clock of a timed test (wall time from the start); at zero the held answers are submitted
  const deadline = session && (phase === 'running' || phase === 'review') ? deadlineOf(session) : null;
  useEffect(() => {
    if (deadline === null) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [deadline]);
  useEffect(() => {
    if (deadline !== null && now >= deadline) void submit('timeUp');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- submit reads the current answers when it runs
  }, [deadline, now]);

  /** Release B: change one question's mark or confidence (saved with the held answers). */
  const updateItem = (i: number, change: (it: MathItem) => MathItem) => {
    if (!session) return;
    const next = {
      ...session,
      items: session.items.map((it, k) => (k === i && it.kind === 'math' ? change(it) : it)),
    };
    setSession(next);
    void persist(next, answers, current);
  };
  const discard = async (s: LearningSession) => {
    await saveSession({ ...s, status: 'abandoned', endedAt: Date.now() });
    setResumable(null);
  };

  const unanswered = useMemo(() => exercises.filter((ex) => isBlank(answers[ex.id])).length, [exercises, answers]);

  if (phase === 'setup')
    return (
      <Card title={t('assess.test.title')}>
        <p className="text-sm text-sub">{t('assess.test.intro', { n: setupConfig().quantity })}</p>
        {kind === 'standard' && config.quantity > 100 && (
          <p className="mt-1 text-xs text-sub">{t('assess.test.capped')}</p>
        )}
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <Field label={t('test.kind')}>
            <Select
              value={kind}
              data-testid="test-kind"
              onChange={(e) => {
                const k = e.target.value as TestKind;
                setKind(k);
                if (k === 'speed' && limit === 0) setLimit(SPEED_DEFAULTS.timeLimitMin);
              }}
            >
              {TEST_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`test.kind.${k}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('test.timeLimit')}>
            <Select value={limit} data-testid="test-time-limit" onChange={(e) => setLimit(Number(e.target.value))}>
              {TIME_LIMITS.map((m) => (
                <option key={m} value={m}>
                  {m ? t('test.minutes', { n: m }) : t('test.untimed')}
                </option>
              ))}
            </Select>
          </Field>
          {kind === 'speed' && (
            <Field label={t('test.speedQty')}>
              <input
                type="number"
                min={1}
                max={100}
                value={speedQty}
                onChange={(e) => setSpeedQty(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                className="focus-ring w-24 rounded-md border border-control bg-surface px-2 py-1.5 text-sm"
                data-testid="speed-qty"
              />
            </Field>
          )}
        </div>
        <p className="mt-1 text-xs text-sub" data-testid="test-kind-help">
          {t(`test.kindHelp.${kind}`, { n: config.categories.length })}
          {limit > 0 ? ` ${t('test.timedHelp', { n: limit })}` : ''}
        </p>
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
        <div className="mt-4 flex flex-col gap-2 border-t border-line pt-3" data-testid="test-templates">
          <h3 className="text-sm font-semibold">{t('test.templates')}</h3>
          {templates.length === 0 && <p className="text-xs text-sub">{t('test.templatesNone')}</p>}
          <div className="flex flex-wrap gap-2">
            {templates.map((tp) => (
              <Btn key={tp.id} onClick={() => void startTemplate(tp.data)} disabled={busy} data-testid="template-start">
                {tp.data.name}
              </Btn>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              className="focus-ring h-8 w-48 rounded-md border border-control bg-surface px-2 text-sm"
              value={tplName}
              maxLength={80}
              placeholder={t('test.templateName')}
              aria-label={t('test.templateName')}
              onChange={(e) => setTplName(e.target.value)}
              data-testid="template-name"
            />
            <Btn
              onClick={() =>
                void saveTemplate(tplName || t(`test.kind.${kind}`), setupConfig()).then(() => {
                  setTplMsg(t('test.templateSaved'));
                  setTplName('');
                })
              }
              data-testid="template-save"
            >
              {t('test.templateSave')}
            </Btn>
            {tplMsg && (
              <span className="text-xs text-sub" role="status">
                {tplMsg}
              </span>
            )}
          </div>
        </div>
      </Card>
    );

  if (!session) return null;
  const left = remainingMs(session, now);
  const timer =
    phase !== 'done' && left !== null ? (
      <p
        className={`text-sm ${left < 60_000 ? 'font-semibold text-accent' : 'text-sub'}`}
        role="timer"
        aria-live={left < 60_000 ? 'polite' : 'off'}
        data-testid="test-timer"
      >
        {t('test.timeLeft', { time: fmtDuration(left) })}
      </p>
    ) : null;
  const markedCount = session.items.filter((it) => it.kind === 'math' && it.marked).length;

  const navigator = (
    <nav aria-label={t('assess.test.questions')} className="flex flex-wrap gap-1" data-testid="test-nav">
      {exercises.map((ex, i) => {
        const blank = isBlank(answers[ex.id]);
        const marked = (session.items[i] as MathItem | undefined)?.marked === true;
        return (
          <button
            key={ex.id}
            type="button"
            onClick={() => go(i)}
            aria-current={phase === 'running' && i === current ? 'step' : undefined}
            aria-label={`${t('assess.test.question')} ${i + 1}${blank ? ` (${t('assess.outcome.unanswered')})` : ''}${marked ? ` (${t('test.marked')})` : ''}`}
            data-marked={marked || undefined}
            className={`focus-ring relative h-8 min-w-8 rounded-md border px-1.5 text-sm ${phase === 'running' && i === current ? 'border-accent bg-accent text-accent-ink' : blank ? 'border-control bg-surface' : 'border-accent/60 bg-accent/10'} ${marked ? 'border-dashed ring-2 ring-accent/50' : ''}`}
          >
            {i + 1}
            {marked && <Flag size={9} aria-hidden className="absolute -top-1 end-0" />}
          </button>
        );
      })}
    </nav>
  );

  if (phase === 'done') {
    const sum = session.summary as MathSummary;
    const p = pace(session);
    const tk = kindOf(session.config);
    const diag = tk === 'diagnostic' ? diagnosticReport(session) : [];
    const conf = session.items.filter((it): it is MathItem => it.kind === 'math' && !!it.confidence);
    const confRow = (c: Confidence) => {
      const xs = conf.filter((it) => it.confidence === c);
      return { n: xs.length, ok: xs.filter((it) => finalOutcome(it, 'test') === 'correct').length };
    };
    return (
      <div className="flex flex-col gap-3">
        <Card title={t('assess.test.result')}>
          <p className="mb-2 text-xs text-sub" data-testid="test-kind-label">
            {t(`test.kind.${tk}`)}
            {session.config?.timeLimitMin ? ` · ${t('test.minutes', { n: session.config.timeLimitMin })}` : ''}
          </p>
          {session.endReason === 'timeUp' && (
            <p className="mb-2 text-sm font-semibold" role="status" data-testid="time-up">
              {t('test.timeUpNote')}
            </p>
          )}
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
            {deadlineOf(session) !== null && <Stat label={t('test.timeUsed')} value={fmtDuration(p.usedMs)} />}
            <Stat
              label={t('test.secondsPerAnswer')}
              value={p.secondsPerAnswer === null ? '—' : `${p.secondsPerAnswer} s`}
            />
            {tk === 'speed' && (
              <Stat
                label={t('test.perMinute')}
                value={p.perMinute === null ? '—' : String(p.perMinute)}
                testId="test-pace"
              />
            )}
          </div>
          {conf.length > 0 && (
            <p className="mt-2 text-sm" data-testid="test-confidence">
              {(['sure', 'unsure', 'guess'] as Confidence[])
                .map((c) => ({ c, ...confRow(c) }))
                .filter((r) => r.n > 0)
                .map((r) => t('test.confLine', { label: t(`conf.${r.c}`), ok: r.ok, n: r.n }))
                .join(' · ')}
            </p>
          )}
          {diag.length > 0 && (
            <table className="mt-3 w-full text-sm" data-testid="diagnostic-report">
              <thead>
                <tr className="text-start text-xs text-sub">
                  <th className="text-start">{t('test.diag.category')}</th>
                  <th className="text-start">{t('test.diag.results')}</th>
                  <th className="text-start">{t('test.diag.placement')}</th>
                  <th className="text-start">{t('test.diag.next')}</th>
                </tr>
              </thead>
              <tbody>
                {diag.map((r) => (
                  <tr key={r.category} className="border-t border-line" data-testid="diagnostic-row">
                    <td className="py-1">{catName(t, r.category)}</td>
                    <td>{r.results.map((x) => `L${x.level}: ${t(`assess.outcome.${x.outcome}`)}`).join(' · ')}</td>
                    <td>{t(`test.diag.${r.placement}`)}</td>
                    <td dir="ltr">{`L${r.suggestedLevel}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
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
              <QuestionTex ex={ex} display />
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
        {timer}
        {navigator}
        {markedCount > 0 && (
          <p className="mt-2 text-sm text-sub" role="status">
            {t('test.markedCount', { n: markedCount })}
          </p>
        )}
        <ol className="mt-3 flex flex-col gap-2" data-testid="test-review">
          {exercises.map((ex, i) => {
            const spec = answerSpec(ex);
            const blank = isBlank(answers[ex.id]);
            return (
              <li key={ex.id} className="flex flex-wrap items-center gap-2 text-sm">
                <button type="button" className="focus-ring font-semibold underline" onClick={() => go(i)}>
                  {t('assess.test.question')} {i + 1}
                </button>
                {(session.items[i] as MathItem | undefined)?.marked && (
                  <span className="inline-flex items-center gap-1 text-xs text-accent" data-testid="review-marked">
                    <Flag size={11} aria-hidden /> {t('test.marked')}
                  </span>
                )}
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
      {timer}
      {navigator}
      <div className="mt-3" data-testid="test-question" data-id={ex.id}>
        <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
          <code className="text-sub">{ex.id}</code>
          <LevelBadge level={ex.difficulty} />
        </div>
        <p className="mb-1 text-xs text-sub">{t(ex.question.instructionKey)}</p>
        <div className="py-2">
          <QuestionTex ex={ex} display />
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
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {spec.assessable && (
            <ConfidencePicker
              value={(session.items[current] as MathItem | undefined)?.confidence}
              onChange={(c) =>
                updateItem(current, (it) => {
                  const { confidence: _old, ...rest } = it;
                  void _old;
                  return c ? { ...rest, confidence: c } : rest;
                })
              }
              idPrefix={`q${current}`}
            />
          )}
          <button
            type="button"
            className="focus-ring inline-flex items-center gap-1 rounded-full border border-control px-2 py-0.5 text-xs"
            aria-pressed={(session.items[current] as MathItem | undefined)?.marked === true}
            onClick={() => updateItem(current, (it) => ({ ...it, marked: !it.marked }))}
            data-testid="mark-question"
          >
            <Flag size={12} aria-hidden />{' '}
            {t((session.items[current] as MathItem | undefined)?.marked ? 'test.unmark' : 'test.mark')}
          </button>
        </div>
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
