// FB-05/FB-06 (owner feedback, D-62): Practice and Test modes on the Mathematics and Mixed Practice pages. Browse
// mode (the existing page) never records anything; these two record learning sessions (src/learning).
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react';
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
import { clockNow, useActiveClock } from '../../learning/timer.ts';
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
  loadTest,
  loadTestExercises,
  mergeTest,
  pace,
  remainingMs,
  SPEED_DEFAULTS,
  TEST_KINDS,
  TIME_LIMITS,
} from '../../learning/tests.ts';
import { saveTemplate, TEMPLATE_KIND, templateConfig, type TestTemplate } from '../../learning/workspace.ts';
import { subscribeResults, useItems, type PersonalItem } from '../../learning/store.ts';
import { CollectionPicker, ConfidencePicker, NoteButton } from '../workspace.tsx';
import { setFlag, useMarks } from '../../learning/marks.ts';
import { exerciseKey } from '../../learning/review.ts';
import { getSession } from '../../learning/store.ts';
import { ReasonChip } from '../learning.tsx';
import { leaveStatus, MAX_RESUME } from '../../learning/continuity.ts';
import { AnswerForm, AnswerText, OutcomeBadge } from '../assessment.tsx';
import { Btn, Card, ConfirmBtn, Field, LevelBadge, NumInput, Select, useT } from '../kit.tsx';
import { MathTex, Steps } from '../math.tsx';
import { Loading, Pager, TableFrame, linkButton } from '../parts.tsx';
import { catName } from '../learning.tsx';
import { QuestionTex } from '../Diagram.tsx';
import { examOf, examPhase, sectionRanges } from '../../learning/exam.ts';
import { ExamBreak, ExamIntro, examParts, SectionTable } from './ExamRun.tsx';

/** The second half of a double click: it must not confirm the question that the first half opened. */
const again = (e: MouseEvent) => e.detail > 1;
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
  items: batch,
  shows,
  noMatch,
  single,
  language,
  origin,
  resume,
  complete,
  onSession,
}: {
  items: Exercise[];
  /** the page's filter: it chooses what is shown, the batch and the session stay the same */
  shows?: (ex: Exercise) => boolean;
  /** what stands there when the filter leaves nothing */
  noMatch?: ReactNode;
  single: boolean;
  language: 'ar' | 'en';
  /** Release A: Smart Practice, review or Daily Challenge batch (recorded in the session; reasons shown) */
  origin?: SessionOrigin;
  /** Release N (D-76): a paused practice of exactly this batch, continued as the same session */
  resume?: LearningSession | null;
  /** Release X, revision: leaving the batch by the page's own "finish" ends the session, even with questions untried */
  complete?: RefObject<boolean>;
  /** Release X: the id of the session, once the first answer is recorded */
  onSession?: (id: string) => void;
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
  const items = useMemo(() => (shows ? batch.filter(shows) : batch), [batch, shows]);

  // a new batch starts from blank answers (state adjusted while rendering, as React recommends)
  const [shownBatch, setShownBatch] = useState(batch);
  if (shownBatch !== batch) {
    setShownBatch(batch);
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
        // eslint-disable-next-line react-hooks/exhaustive-deps -- the value at the moment of leaving is meant
        const status = complete?.current ? 'completed' : leaveStatus(s);
        void saveSession({
          ...s,
          status,
          updatedAt: Date.now(),
          activeMs: clock.ms(),
          ...(status === 'completed' ? { endedAt: Date.now() } : {}),
        });
      }
    };
  }, [batch, clock, complete]);
  // Release N: continue a paused practice — the same session (id, items, answers, active time) for the same batch
  const resumed = useRef(false);
  useEffect(() => {
    if (!resume || resumed.current || session.current || resume.status !== 'active') return;
    const ids = batch.map((e) => e.id).join(',');
    if (!resume.batch || resume.batch.map((r) => r.id).join(',') !== ids) return;
    resumed.current = true;
    session.current = resume;
    clock.reset(resume.activeMs);
    const restored: Record<string, PracticeState> = {};
    for (const it of resume.items) {
      if (it.kind !== 'math') continue;
      const ex = batch.find((e) => e.id === it.ref.id);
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
  }, [resume, batch, clock]);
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
        if (batch.length <= MAX_RESUME) s = { ...s, batch: batch.map((e) => mathRef(e, dataset)) };
        onSession?.(s.id);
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
    [clock, language, origin, batch, onSession],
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

  if (!items.length) return batch.length ? noMatch : <p className="text-sub">{t('practice.empty')}</p>;
  // D-72: answers typed as expressions (roots, i, √) get their own note; each field also shows its accepted notation
  const practiceNote = batch.some(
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
  const pauseNote = batch.length <= MAX_RESUME ? <p className="text-xs text-sub">{t('practice.pauseNote')}</p> : null;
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
          <span className="text-sm text-sub" dir="ltr">{`${i + 1} / ${items.length}`}</span>
          <Btn onClick={() => setIndex(Math.min(items.length - 1, i + 1))} disabled={i >= items.length - 1}>
            {t('practice.nextEx')} {t.lang === 'ar' ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
          </Btn>
        </div>
      </div>
    );
  }
  const pages = Math.max(1, Math.ceil(items.length / PAGE));
  const at = Math.min(page, pages - 1);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-sub">{t(practiceNote)}</p>
      {planLine}
      {pauseNote}
      {items.slice(at * PAGE, (at + 1) * PAGE).map((ex, k) => card(ex, at * PAGE + k + 1))}
      <Pager page={at} pages={pages} onPage={(p) => setPage(p)} />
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

/** ready: the instructions of an exam, before its clock starts (Release X) */
type Phase = 'setup' | 'ready' | 'running' | 'review' | 'done';
interface Ready {
  exercises: Exercise[];
  config: TestConfig;
  counts: number[];
  repeatOf?: string;
}

export function TestRunner({
  config,
  load,
  language,
  launch,
  onRunning,
  onRetryIncorrect,
}: {
  /** the page's current selection, used for a new test */
  config: TestConfig;
  /** loads the exercises of a new test from the page's selection */
  load: (quantity: number) => Promise<Exercise[]>;
  language: 'ar' | 'en';
  /** a test repeated from Results History */
  launch?: {
    exercises: Exercise[];
    repeatOf?: string;
    config?: TestConfig;
    counts?: number[];
    resume?: string;
  } | null;
  /** from the instructions of a test to its submission: the page shows nothing else then */
  onRunning: (running: boolean) => void;
  onRetryIncorrect: (exercises: Exercise[]) => void;
}) {
  const t = useT();
  const clock = useActiveClock();
  const [ready, setReady] = useState<Ready | null>(() => {
    if (!launch?.config || launch.resume) return null;
    const { config: cfg, counts } = examParts(launch.config, launch.counts, launch.exercises.length);
    return counts && { exercises: launch.exercises, config: cfg, counts, repeatOf: launch.repeatOf };
  });
  const [phase, setPhase] = useState<Phase>(ready ? 'ready' : 'setup');
  const underWay = phase === 'ready' || phase === 'running' || phase === 'review';
  useLayoutEffect(() => {
    onRunning(underWay);
    return () => onRunning(false);
  }, [underWay, onRunning]);
  const [session, setSession] = useState<LearningSession | null>(null);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<string, TypedAnswer>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({}); // SQL that was typed, run or not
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
  const starting = useRef(false);
  /** when the break began, on the active clock: a break is not working time */
  const pausedAt = useRef<number | null>(null);
  /** questions whose answer, mark or confidence was changed here and is not stored yet, with the number of the change */
  const touched = useRef(new Map<number, number>());
  /** an answer was typed after the last save */
  const typed = useRef(false);
  const touch = (i: number) => touched.current.set(i, (touched.current.get(i) ?? 0) + 1);
  const newRun = () => {
    submitting.current = false;
    pausedAt.current = null;
    touched.current.clear();
    typed.current = false;
    setDrafts({});
  };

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
    async (list: Exercise[], cfg: TestConfig, repeatOf?: string, counts?: number[]) => {
      if (starting.current) return; // a double click starts one test
      starting.current = true;
      const dataset = await currentDatasetVersion().catch((e: unknown) => {
        starting.current = false;
        throw e;
      });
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
            ...(counts ? { exam: { counts, ended: counts.map(() => null), started: counts.map(() => null) } } : {}),
          },
        ),
      ).finally(() => {
        starting.current = false;
      });
      setExercises(list);
      setAnswers(Object.fromEntries(list.map((ex) => [ex.id, blankFor(ex)])));
      setSession(s);
      setCurrent(0);
      setConfirm(false);
      newRun();
      setNow(Date.now());
      setPhase('running');
    },
    [clock, language],
  );

  /** Starts these questions; an exam shows its instructions first. */
  const startWith = async (list: Exercise[], cfg: TestConfig, counts?: number[], repeatOf?: string) => {
    const e = examParts(cfg, counts, list.length);
    if (!e.counts) return begin(list, e.config, repeatOf);
    setReady({ exercises: list, config: e.config, counts: e.counts, repeatOf });
    setPhase('ready');
  };

  const launched = useRef(false);
  useEffect(() => {
    if (launch && !launch.resume && !launched.current && !ready) {
      launched.current = true;
      const cfg = launch.config ?? { ...config, quantity: launch.exercises.length };
      void begin(launch.exercises, examParts(cfg, launch.counts, launch.exercises.length).config, launch.repeatOf);
    }
  }, [launch, begin, config, ready]);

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
    setCurrent(s.exam?.at ?? 0);
    setConfirm(false);
    newRun();
    setNow(Date.now());
    setPhase('running');
    setBusy(false);
  };

  /** Release B: start a saved template (a fresh seed: new questions each time). */
  const startTemplate = async (tp: TestTemplate) => {
    setBusy(true);
    setNotice(null);
    try {
      const got = await loadTest(templateConfig(tp));
      if (!got.exercises.length) throw new Error(t('practice.empty'));
      await startWith(got.exercises, got.config, got.counts);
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

  /** Takes over what another tab stored for this test (learning/tests.ts, mergeTest). */
  const follow = useCallback(
    (stored: LearningSession) => {
      if (stored.status === 'completed') {
        setSession(stored);
        setOpen(new Set());
        setPhase('done');
        return;
      }
      const own = new Set(touched.current.keys());
      setSession((s) => (s?.status === 'active' ? mergeTest(stored, s, own) : s));
      setAnswers((held) => {
        const next = { ...held };
        exercises.forEach((ex, i) => {
          const it = stored.items[i];
          const v = it?.kind === 'math' ? it.final?.answer : undefined;
          if (v && !own.has(i) && !(isBlank(v) && isBlank(held[ex.id]))) next[ex.id] = v;
        });
        return next;
      });
    },
    [exercises],
  );
  const running = session?.status === 'active' ? session.id : null;
  useEffect(() => {
    if (!running) return;
    let here = true;
    const off = subscribeResults(
      () => void getSession(running).then((s) => here && s && s.status !== 'abandoned' && follow(s)),
    );
    return () => {
      here = false;
      off();
    };
  }, [running, follow]);

  /** Save the held answers (and the time spent on the current question) — the test can be resumed from here. */
  const persist = useCallback(
    async (s: LearningSession, ans: Record<string, TypedAnswer>, at: number, extra: Partial<LearningSession> = {}) => {
      typed.current = false;
      const now = clock.ms();
      const spent = now - questionStart.current;
      questionStart.current = now;
      const items = s.items.map((it, i) => {
        if (it.kind !== 'math') return it;
        const ex = exercises[i];
        const withTime = i === at ? { ...it, activeMs: it.activeMs + Math.max(0, spent) } : it;
        return ex ? setFinal(withTime, ex, ans[ex.id] ?? {}) : withTime;
      });
      const next = { ...s, items, updatedAt: Date.now(), activeMs: now, ...extra };
      // shown at once: a save that ends later must not bring an earlier state back
      setSession(next);
      const own = new Map(touched.current);
      const stored = await getSession(next.id);
      const saved = await saveSession(stored ? mergeTest(stored, next, new Set(own.keys())) : next);
      for (const [i, n] of own) if (touched.current.get(i) === n) touched.current.delete(i);
      // submitted in another tab while this one was still open
      if (saved.status === 'completed' && next.status === 'active') follow(saved);
      return saved;
    },
    [clock, exercises, follow],
  );

  // ---------- Release X (D07): an exam. learning/exam.ts says which section is open; the runner only follows it
  const exam = useMemo(() => (session?.status === 'active' ? examOf(session) : null), [session]);
  const stage = exam && phase === 'running' ? examPhase(exam.spec, exam.marks, session!.startedAt, now) : null;
  const [from, until] =
    exam && stage?.phase === 'section' ? sectionRanges(exam.marks.counts)[stage.section] : [0, exercises.length];
  const at = Math.max(from, Math.min(until - 1, current));
  const forward = exam?.spec.review === 'forward';
  const withMarks = (s: LearningSession, p: Partial<NonNullable<LearningSession['exam']>>): LearningSession => ({
    ...s,
    exam: { ...s.exam!, ...p },
  });

  const go = (i: number) => {
    const next = Math.max(from, Math.min(until - 1, i));
    if (forward && next < at) return;
    if (session) void persist(exam ? withMarks(session, { at: next }) : session, answers, at);
    setCurrent(next);
    setConfirm(false);
    setPhase('running');
  };

  const submit = async (reason?: 'timeUp', ended?: number) => {
    if (!session || submitting.current) return;
    submitting.current = true;
    const d = deadlineOf(session);
    // a timed test that ran out while the app was closed ends at its deadline, not when it was reopened
    const end = ended ?? (reason === 'timeUp' && d !== null ? Math.min(Date.now(), d) : Date.now());
    const done = await persist(session, answers, at, {
      status: 'completed',
      endedAt: end,
      ...(reason ? { endReason: reason } : {}),
    });
    setSession(done);
    setPhase('done');
    setOpen(new Set());
  };

  // typed answers are saved a moment after the last key, and at once when the page is hidden or left
  const saveTyped = useRef(() => {});
  useEffect(() => {
    saveTyped.current = () => {
      if (typed.current && session?.status === 'active' && !submitting.current) void persist(session, answers, at);
    };
  });
  useEffect(() => {
    if (!typed.current) return;
    const id = setTimeout(() => saveTyped.current(), 400);
    return () => clearTimeout(id);
  }, [answers]);
  useEffect(() => {
    const save = () => saveTyped.current();
    const hidden = () => document.visibilityState === 'hidden' && save();
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', hidden);
      save();
    };
  }, []);

  // Release B: the clock of a timed test (wall time from the start); at zero the held answers are submitted
  const deadline = session && !exam && (phase === 'running' || phase === 'review') ? deadlineOf(session) : null;
  const ticking = deadline !== null || stage !== null;
  useEffect(() => {
    if (!ticking) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [ticking]);
  useEffect(() => {
    if (deadline !== null && now >= deadline) void submit('timeUp');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- submit reads the current answers when it runs
  }, [deadline, now]);

  /** The time of a break is taken off the active clock. */
  const endPause = () => {
    if (pausedAt.current === null) return;
    clock.reset(pausedAt.current);
    questionStart.current = clock.ms();
    pausedAt.current = null;
  };
  /** The learner ends the open section (or the break before the next one); the clock may do the same later. */
  const mark = (key: 'ended' | 'started', i: number) => {
    if (!session || !exam) return;
    endPause();
    const list = exam.marks[key].slice();
    while (list.length < i) list.push(null);
    list[i] = Date.now();
    void persist(withMarks(session, { [key]: list }), answers, at);
    setNow(Date.now());
  };
  // a new stage: the held answers are saved, a break is not working time, and the last section submits the exam once
  const stageKey = !stage ? null : stage.phase === 'section' ? `section-${stage.section}` : stage.phase;
  const seen = useRef<string | null>(null);
  useEffect(() => {
    const before = seen.current;
    seen.current = stageKey;
    if (!stage || !session || before === stageKey) return;
    endPause();
    if (stage.phase === 'over') return void submit(stage.timeUp ? 'timeUp' : undefined, stage.endedAt);
    if (stage.phase === 'break') {
      if (before) void persist(session, answers, current);
      pausedAt.current = clock.ms();
      return;
    }
    if (before?.startsWith('section')) void persist(session, answers, current);
    questionStart.current = clock.ms();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the clock is outside React
    setCurrent((c) => Math.max(from, Math.min(until - 1, c)));
    setConfirm(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per stage, with the answers held at that moment
  }, [stageKey]);
  /** Release B: change one question's mark or confidence (saved with the held answers). */
  const updateItem = (i: number, change: (it: MathItem) => MathItem) => {
    if (!session) return;
    touch(i);
    const next = {
      ...session,
      items: session.items.map((it, k) => (k === i && it.kind === 'math' ? change(it) : it)),
    };
    void persist(next, answers, at);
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
              <NumInput min={1} max={100} value={speedQty} onValue={setSpeedQty} data-testid="speed-qty" />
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
              <ConfirmBtn
                label={t('assess.test.discard')}
                yes={t('resume.discard')}
                confirm={t('test.discardConfirm')}
                onConfirm={() => void discard(resumable)}
                disabled={busy}
                testId="discard-test"
              />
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

  if (phase === 'ready' && ready)
    return (
      <ExamIntro
        exam={ready.config.exam!}
        counts={ready.counts}
        onStart={() => void begin(ready.exercises, ready.config, ready.repeatOf, ready.counts)}
      />
    );
  if (!session) return null;
  if (stage?.phase === 'break')
    return <ExamBreak left={fmtDuration(stage.until - now)} onSkip={() => mark('started', stage.next)} />;
  if (stage?.phase === 'over') return <Loading lines={2} />;
  const left = stage ? (stage.deadline === null ? null : Math.max(0, stage.deadline - now)) : remainingMs(session, now);
  const timer =
    phase !== 'done' && left !== null ? (
      <p
        className={`text-sm ${left < 60_000 ? 'font-semibold text-accent' : 'text-sub'}`}
        role="timer"
        aria-live={left < 60_000 ? 'polite' : 'off'}
        data-testid="test-timer"
      >
        {t(stage ? 'exam.timeLeft' : 'test.timeLeft', { time: fmtDuration(left) })}
      </p>
    ) : null;
  const markedCount = session.items.filter((it) => it.kind === 'math' && it.marked).length;

  const navigator = (
    <nav aria-label={t('assess.test.questions')} className="flex flex-wrap gap-1" data-testid="test-nav">
      {exercises.map((ex, i) => {
        if (i < from || i >= until) return null;
        const blank = isBlank(answers[ex.id]);
        const marked = (session.items[i] as MathItem | undefined)?.marked === true;
        return (
          <button
            key={ex.id}
            type="button"
            onClick={() => go(i)}
            disabled={forward && i !== at}
            aria-current={phase === 'running' && i === at ? 'step' : undefined}
            aria-label={`${t('assess.test.question')} ${i + 1}${blank ? ` (${t('assess.outcome.unanswered')})` : ''}${marked ? ` (${t('test.marked')})` : ''}`}
            data-marked={marked || undefined}
            className={`focus-ring relative h-8 min-w-8 rounded-md border px-1.5 text-sm ${phase === 'running' && i === at ? 'border-accent bg-accent text-accent-ink' : blank ? 'border-control bg-surface' : 'border-accent/60 bg-accent/10'} ${marked ? 'border-dashed ring-2 ring-accent/50' : ''}`}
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
        <Card title={t('assess.test.result')} arrive>
          <p className="mb-2 text-xs text-sub" data-testid="test-kind-label">
            {examOf(session) ? <bdi>{session.config!.exam!.title || t('exam.tab.exam')}</bdi> : t(`test.kind.${tk}`)}
            {session.config?.timeLimitMin ? ` · ${t('test.minutes', { n: session.config.timeLimitMin })}` : ''}
          </p>
          {session.endReason === 'timeUp' && (
            <p className="mb-2 text-sm font-semibold" role="status" data-testid="time-up">
              {t('test.timeUpNote')}
            </p>
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="test-summary">
            <Stat label={t('assess.score')} value={`\u2066${sum.earned} / ${sum.possible}\u2069`} />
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
              value={p.secondsPerAnswer === null ? '—' : t('perf.mental.seconds', { n: p.secondsPerAnswer })}
            />
            {tk === 'speed' && (
              <Stat
                label={t('test.perMinute')}
                value={p.perMinute === null ? '—' : String(p.perMinute)}
                testId="test-pace"
              />
            )}
          </div>
          <SectionTable s={session} />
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
            <TableFrame label={t('test.kind.diagnostic')}>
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
            </TableFrame>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {session.config?.path && (
              <a
                href={`#/diagnostic?p=${session.config.path}`}
                className={linkButton(true)}
                data-testid="diagnostic-back"
              >
                {t('dia.back')}
              </a>
            )}
            <Btn
              onClick={() => void startWith(exercises, session.config ?? config, session.exam?.counts, session.id)}
              data-testid="retake"
            >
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
              onClick={(e) => !(confirm && again(e)) && void submit()}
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

  const ex = exercises[at];
  const spec = answerSpec(ex);
  /** An answer typed after the deadline of its section is not taken. */
  const change = (v: TypedAnswer) => {
    if (exam && stage?.phase === 'section') {
      const real = examPhase(exam.spec, exam.marks, session.startedAt, clockNow());
      if (real.phase !== 'section' || real.section !== stage.section) return setNow(clockNow());
    }
    touch(at);
    typed.current = true;
    setAnswers((a) => ({ ...a, [ex.id]: v }));
  };
  const openHere = exercises.slice(from, until).filter((e) => isBlank(answers[e.id])).length;
  const last = !!exam && stage?.phase === 'section' && stage.section === exam.spec.sections.length - 1;
  return (
    // a new section is a new card: what is typed cannot run on into its first question, and its heading gets the focus
    <Card
      key={exam && stage?.phase === 'section' ? `section-${stage.section}` : 'test'}
      title={`${t('assess.test.question')} \u2066${at + 1} / ${exercises.length}\u2069`}
      arrive={!!exam}
    >
      {exam && stage?.phase === 'section' && (
        <p className="mb-1 font-medium" role="status" data-testid="exam-now" data-section={stage.section}>
          {t(exam.spec.sections[stage.section].title ? 'exam.now' : 'exam.now.plain', {
            i: stage.section + 1,
            n: exam.spec.sections.length,
            title: exam.spec.sections[stage.section].title,
          })}
        </p>
      )}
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
            key={ex.id}
            spec={spec}
            value={answers[ex.id] ?? emptyAnswer(spec)}
            onChange={change}
            idPrefix={ex.id}
            onSubmit={() => go(at + 1)}
            draft={drafts[ex.id]}
            onDraft={(sql) => setDrafts((d) => ({ ...d, [ex.id]: sql }))}
          />
        ) : (
          <p className="text-sm text-sub">{t('assess.unassessable')}</p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {spec.assessable && (
            <ConfidencePicker
              value={(session.items[at] as MathItem | undefined)?.confidence}
              onChange={(c) =>
                updateItem(at, (it) => {
                  const { confidence: _old, ...rest } = it;
                  void _old;
                  return c ? { ...rest, confidence: c } : rest;
                })
              }
              idPrefix={`q${at}`}
            />
          )}
          {!forward && (
            <button
              type="button"
              className="focus-ring inline-flex items-center gap-1 rounded-full border border-control px-2 py-0.5 text-xs"
              aria-pressed={(session.items[at] as MathItem | undefined)?.marked === true}
              onClick={() => updateItem(at, (it) => ({ ...it, marked: !it.marked }))}
              data-testid="mark-question"
            >
              <Flag size={12} aria-hidden />{' '}
              {t((session.items[at] as MathItem | undefined)?.marked ? 'test.unmark' : 'test.mark')}
            </button>
          )}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {!forward && (
          <Btn onClick={() => go(at - 1)} disabled={at === from}>
            {t.lang === 'ar' ? <ChevronRight size={14} /> : <ChevronLeft size={14} />} {t('common.prev')}
          </Btn>
        )}
        <Btn onClick={() => go(at + 1)} disabled={at >= until - 1} data-testid="test-next">
          {t(forward ? 'exam.nextQuestion' : 'common.next')}{' '}
          {t.lang === 'ar' ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
        </Btn>
        {exam && stage?.phase === 'section' ? (
          <Btn
            variant={at === until - 1 || confirm ? 'primary' : 'default'}
            onClick={(e) => (!confirm ? setConfirm(true) : !again(e) && mark('ended', stage.section))}
            data-testid={confirm ? 'exam-end-sure' : 'exam-end'}
          >
            {t(`exam.${last ? 'endLast' : 'endSection'}${confirm ? '.sure' : ''}`)}
          </Btn>
        ) : (
          <Btn
            variant="primary"
            onClick={() => {
              void persist(session, answers, at);
              setPhase('review');
            }}
            data-testid="review-test"
          >
            {t('assess.test.review')}
          </Btn>
        )}
        {exam && confirm && (
          <Btn variant="ghost" onClick={() => setConfirm(false)}>
            {t('practice.cancel')}
          </Btn>
        )}
      </div>
      {exam && confirm && openHere > 0 && (
        <p className="mt-2 text-sm" role="status" data-testid="exam-open">
          {t('exam.open', { n: openHere })}
        </p>
      )}
      {forward && <p className="mt-2 text-xs text-sub">{t('exam.forward')}</p>}
      <p className="mt-2 text-xs text-sub">
        {t(stage?.phase === 'section' && stage.deadline !== null ? 'exam.savedNote' : 'assess.test.hiddenNote')}
      </p>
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
