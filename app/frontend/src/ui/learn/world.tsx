// Algevia 4.0 Release X (D-87): what the personal-learning pages share. `World` loads the lessons' reference data and the
// records once; `StepRow` shows one next step with its reason and starts it.
import '../../i18n/personal.strings.ts';
import { useMemo, useState, type ReactNode } from 'react';
import { findPlace, loadIndex, loadReferences, useLoaded } from '../../learn/content.ts';
import type { ConceptMap } from '../../learn/graph.ts';
import type { DomainReference, LearnIndex, Path } from '../../learn/types.ts';
import { practiceExercises, recentIds } from '../../learning/adaptive.ts';
import type { ConceptState, ConceptStatus } from '../../learning/concepts.ts';
import { dateKey } from '../../learning/daily.ts';
import { nextSteps, type NextStep, type PracticeSpec, type StepWhy } from '../../learning/nextsteps.ts';
import { diagnosticPlan, placeLessons, type LessonPlacement } from '../../learning/placement.ts';
import { minutesPerQuestion } from '../../learning/plan.ts';
import type { Reason } from '../../learning/types.ts';
import { isFinished, useConceptStates, useKnowledge, type Knowledge } from '../knowledge.ts';
import { Btn, useT } from '../kit.tsx';
import { catName, startPractice } from '../learning.tsx';
import { Loading } from '../parts.tsx';
import { Show, useWords } from './content.tsx';
import { lessonHref, linkButton, MissingNote, textLink } from './shared.tsx';

type T = ReturnType<typeof useT>;

export interface WorldData {
  x: LearnIndex;
  all: DomainReference[];
  k: Knowledge;
  map: ConceptMap;
  states: Map<string, ConceptState>;
  /** the moment the page was opened */
  now: number;
}
export const useReferences = () =>
  useLoaded('refs', () => Promise.all([loadIndex(), loadReferences()]).then(([x, r]) => ({ x, ...r })));

function Ready({ x, all, children }: { x: LearnIndex; all: DomainReference[]; children: (w: WorldData) => ReactNode }) {
  const k = useKnowledge();
  const c = useConceptStates(k, all);
  const [now] = useState(() => Date.now());
  const w = useMemo(() => (k && c ? { x, all, k, ...c, now } : null), [x, all, k, c, now]);
  return w ? children(w) : <Loading lines={6} />;
}
export function World({ children }: { children: (w: WorldData) => ReactNode }) {
  const got = useReferences();
  return (
    <Show of={got}>
      {({ x, all, missing }) => (
        <>
          <MissingNote x={x} missing={missing} />
          <Ready x={x} all={all}>
            {children}
          </Ready>
        </>
      )}
    </Show>
  );
}

/** The latest diagnostic placement of a path and what to do next on it. */
export function pathSteps(
  path: Pick<Path, 'lessons'>,
  w: WorldData,
  /** also the lessons a diagnostic found known (for the goal of finishing every lesson) */
  every = false,
): { place: LessonPlacement[]; steps: NextStep[] } {
  const plan = diagnosticPlan(path.lessons, w.x, w.all);
  const place = placeLessons(plan, w.x, w.k.sessions, w.k.runs);
  const steps = nextSteps({
    before: plan.before,
    path: path.lessons,
    map: w.map,
    states: w.states,
    mastery: w.k.mastery,
    finished: isFinished(w.k),
    placement: new Map(place.filter((p) => !every || p.placement !== 'known').map((p) => [p.lesson, p])),
    lessonMinutes: (l) => findPlace(w.x, l)?.entry.minutes ?? 0,
    minutesPerQuestion: minutesPerQuestion(w.k.sessions),
    now: w.now,
  });
  return { place, steps };
}

export function whyText(t: T, w: StepWhy): string {
  if (w.code === 'placed') return t(`why.placed.${w.placement}`);
  if (w.code === 'weak') return t('why.weak', { c: w.correct, n: w.n });
  if (w.code === 'little' || w.code === 'missed') return t(`why.${w.code}`, { n: w.n });
  return t(`why.${w.code}`);
}
export const practiceReason = (s: { why: StepWhy; practice?: PracticeSpec }): Reason =>
  s.why.code === 'weak'
    ? { code: 'conceptWeak', n: Math.round((s.why.correct / s.why.n) * 100), level: s.practice!.level }
    : { code: 'conceptLittle', n: s.why.code === 'little' ? s.why.n : 0, level: s.practice!.level };

/** Opens a practice of exactly these exercises; false when none can be loaded on this device. */
export async function openPractice(
  specs: (PracticeSpec & { reason: Reason })[],
  k: Pick<Knowledge, 'events'>,
  now: number,
): Promise<boolean> {
  const got = await practiceExercises(specs, `${dateKey(now)}|${k.events.length}`, recentIds(k.events, now));
  startPractice(got.exercises, { kind: 'smart', reasons: got.reasons });
  return got.exercises.length > 0;
}

/** A button that prepares exercises, says when they are not on this device and cannot be pressed twice. */
export function PracticeButton({
  start,
  label,
  name,
  primary = false,
  testId,
}: {
  start: () => Promise<boolean>;
  label: string;
  /** what it starts, for screen readers when several buttons have the same label */
  name?: string;
  primary?: boolean;
  testId?: string;
}) {
  const t = useT();
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  return (
    <span className="inline-flex flex-col gap-1">
      <Btn
        variant={primary ? 'primary' : 'default'}
        className="w-fit"
        disabled={state === 'busy'}
        aria-label={name && `${label}: ${name}`}
        data-testid={testId}
        onClick={() => {
          setState('busy');
          void start().then(
            (ok) => setState(ok ? 'idle' : 'failed'),
            () => setState('failed'),
          );
        }}
      >
        {label}
      </Btn>
      {state === 'failed' && (
        <span className="text-xs text-danger" role="alert">
          {t('step.failed')}
        </span>
      )}
    </span>
  );
}

export function useStepText(w: WorldData) {
  const t = useT();
  const say = useWords();
  return (s: NextStep): string => {
    const lesson = findPlace(w.x, s.lesson)?.entry.title;
    const concept = s.concept ? w.map.get(s.concept)?.name : undefined;
    return t(`step.${s.kind}`, { name: concept ? say(concept) : lesson ? say(lesson) : s.lesson });
  };
}
/** One step: what, why, how long, and the way to it. */
export function StepRow({ s, w, note, first = false }: { s: NextStep; w: WorldData; note?: string; first?: boolean }) {
  const t = useT();
  const text = useStepText(w)(s);
  return (
    <div
      className="flex flex-wrap items-center gap-x-4 gap-y-2"
      data-testid="step"
      data-step={s.id}
      data-why={s.why.code}
    >
      <div className="min-w-0 flex-1 basis-60">
        <p className="font-medium">{text}</p>
        <p className="text-sm text-sub">{whyText(t, s.why)}</p>
        {s.practice && (
          <p className="text-xs text-sub">
            {t('step.detail', { cat: catName(t, s.practice.category), level: s.practice.level, n: s.practice.n })}
          </p>
        )}
      </div>
      <span className="text-xs text-sub">{note ?? t('learn.minutes', { n: s.minutes })}</span>
      {s.practice ? (
        <PracticeButton
          start={() => openPractice([{ ...s.practice!, reason: practiceReason(s) }], w.k, w.now)}
          label={t('step.go')}
          name={text}
          primary={first}
          testId="step-go"
        />
      ) : (
        <a
          href={s.kind === 'check' ? `${lessonHref(s.lesson)}&at=checks` : lessonHref(s.lesson)}
          aria-label={`${t('step.go')}: ${text}`}
          data-testid="step-go"
          className={linkButton(first)}
        >
          {t('step.go')}
        </a>
      )}
    </div>
  );
}

const STATUS_CLS: Record<ConceptStatus, string> = {
  strong: 'text-success',
  proficient: 'text-success',
  checked: 'text-success',
  developing: 'text-danger',
  missed: 'text-warning',
  insufficient: 'text-sub',
  read: 'text-sub',
  assumed: 'text-sub',
  none: 'text-sub',
};
export function StatusLabel({ s }: { s: ConceptStatus }) {
  const t = useT();
  return (
    <span className={`text-xs font-medium ${STATUS_CLS[s]}`} data-status={s}>
      {t(`st.${s}`)}
    </span>
  );
}
export function ConceptLink({ id, w }: { id: string; w: WorldData }) {
  const say = useWords();
  const c = w.map.get(id);
  if (!c) return <>{id}</>;
  return c.lesson ? (
    <a href={lessonHref(c.lesson)} className={textLink}>
      {say(c.name)}
    </a>
  ) : (
    <>{say(c.name)}</>
  );
}
