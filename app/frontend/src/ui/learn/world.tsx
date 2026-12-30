// Algevia 4.0 Release X (D-87): what the personal-learning pages share. `World` loads the lessons' reference data and the
// records once; `StepRow` shows one next step with its reason and starts it.
import '../../i18n/personal.strings.ts';
import { useMemo, useState, type ReactNode } from 'react';
import { findPlace, loadIndex, loadReferences, useLoaded } from '../../learn/content.ts';
import { pathsByDomain } from '../../learn/places.ts';
import type { ConceptMap } from '../../learn/graph.ts';
import type { DomainReference, GraphConcept, LearnIndex, Path, PubConcept } from '../../learn/types.ts';
import { practiceExercises, recentIds } from '../../learning/adaptive.ts';
import type { ConceptState, ConceptStatus } from '../../learning/concepts.ts';
import { dateKey } from '../../learning/daily.ts';
import { nextSteps, type NextStep, type PracticeSpec, type StepWhy } from '../../learning/nextsteps.ts';
import {
  askedPaths,
  diagnosticPlan,
  placeLessons,
  startingPoint,
  type LessonPlacement,
} from '../../learning/placement.ts';
import {
  buildQueue,
  goalOrder,
  minutesPerQuestion,
  type LearningGoal,
  type QueueStep,
  type StudyPlan,
} from '../../learning/plan.ts';
import type { Reason } from '../../learning/types.ts';
import { isFinished, useConceptStates, useKnowledge, type Knowledge } from '../knowledge.ts';
import { stillHere } from '../arrive.ts';
import { Btn, useT } from '../kit.tsx';
import { catName, fmtDay, startPractice } from '../learning.tsx';
import { Loading, linkButton } from '../parts.tsx';
import { Show, useWords } from './names.tsx';
import { lessonHref, MissingNote, textLink } from './shared.tsx';

type T = ReturnType<typeof useT>;

/** What the rules read. Home builds it from the small graph.json, the pages from the reference files. */
export interface Rules {
  x: LearnIndex;
  all: { concepts: GraphConcept[] }[];
  k: Knowledge;
  map: ConceptMap;
  states: ReadonlyMap<string, ConceptState>;
  /** the moment the page was opened */
  now: number;
}
export interface WorldData extends Rules {
  all: DomainReference[];
  map: ConceptMap<PubConcept>;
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
  w: Rules,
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

/** Finishing lessons needs only the path's own lessons, also those a diagnostic found known: the goal counts them. */
function goalSteps(g: LearningGoal, p: Path, w: Rules): NextStep[] {
  const { steps } = pathSteps(p, w, g.kind === 'lessons');
  return g.kind === 'lessons' ? steps.filter((s) => s.kind === 'lesson' && p.lessons.includes(s.lesson)) : steps;
}
const isLesson = (s: NextStep) => s.kind === 'lesson';
/** The first path of the chosen domains that has such a step left. */
function firstPath(w: Rules, plan: StudyPlan, wanted: (s: NextStep) => boolean) {
  for (const { d, paths } of pathsByDomain(w.x)) {
    if (plan.domains.length && !plan.domains.includes(d.id)) continue;
    for (const p of paths) {
      const steps = pathSteps(p, w).steps;
      if (steps.some(wanted)) return { p, steps };
    }
  }
  return null;
}
/** What the study plan works on (docs/ASSESSMENT.md §28): the paths of the goals, else the first path with a step left. */
export function planSteps(
  w: Rules,
  plan: StudyPlan,
  goals: LearningGoal[],
): { queue: QueueStep[]; proposed: Path | null } {
  const parts = goalOrder(goals).flatMap((g) => {
    const p = g.kind === 'category' ? undefined : w.x.paths.find((q) => q.id === g.target);
    return p ? [{ goal: g.id as string | null, path: p.id, steps: goalSteps(g, p, w) }] : [];
  });
  const first = parts.length ? null : firstPath(w, plan, () => true);
  if (first) parts.push({ goal: null, path: first.p.id, steps: first.steps });
  return { queue: buildQueue(parts), proposed: first?.p ?? null };
}
/** Release Z (G09): the next lessons in the order of the study plan; when its paths have none left, those of the first
 *  path that has. Lessons already begun are left out: Home lists them under "Continue learning". */
export function nextLessons(
  w: Rules,
  plan: StudyPlan,
  goals: LearningGoal[],
  n: number,
): { step: NextStep; path: Path }[] {
  const fresh = (s: NextStep) => isLesson(s) && !w.k.lessons.has(s.lesson);
  const found = planSteps(w, plan, goals).queue.filter(fresh);
  const more = found.length ? null : firstPath(w, plan, fresh);
  return (found.length ? found : (more?.steps ?? []).filter(fresh).map((s) => ({ ...s, path: more!.p.id })))
    .slice(0, n)
    .map((step) => ({ step, path: w.x.paths.find((p) => p.id === step.path)! }));
}
/** Every path a diagnostic was answered for, with its placement and the time of its last diagnostic. */
export function diagnosed(w: Rules): { p: Path; place: LessonPlacement[]; at: number }[] {
  const asked = askedPaths(w.k.sessions, w.k.runs);
  return (
    w.x.paths
      .filter((p) => asked.has(p.id))
      .map((p) => ({ p, place: pathSteps(p, w).place, at: asked.get(p.id)! }))
      // answers to questions the path no longer asks say nothing about it
      .filter((r) => r.place.some((q) => q.at !== null))
  );
}
/** Where a diagnostic suggests to begin, and why. */
export function StartHere({ place, x }: { place: LessonPlacement[]; x: LearnIndex }) {
  const t = useT();
  const say = useWords();
  const start = startingPoint(place);
  const lesson = start.lesson ? findPlace(x, start.lesson)?.entry : undefined;
  if (!lesson) return <p>{t(`dia.${start.why}`)}</p>;
  return (
    <div>
      <a href={lessonHref(lesson.id)} className={textLink}>
        {t('dia.start', { name: say(lesson.title) })}
      </a>
      <p>{t(`dia.why.${start.why}`)}</p>
    </div>
  );
}
export function placementText(t: T, r: { place: LessonPlacement[]; at: number }): string {
  const n = (...list: LessonPlacement['placement'][]) => r.place.filter((q) => list.includes(q.placement)).length;
  return t('pv.dia.row', {
    d: fmtDay(t, r.at),
    k: n('known'),
    p: n('partly'),
    s: n('start'),
    u: n('unanswered', 'notAsked'),
  });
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
  const here = stillHere();
  const got = await practiceExercises(specs, `${dateKey(now)}|${k.events.length}`, recentIds(k.events, now));
  if (here()) startPractice(got.exercises, { kind: 'smart', reasons: got.reasons });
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
export function StepRow({
  s,
  w,
  note,
  path,
  first = false,
}: {
  s: NextStep;
  w: WorldData;
  note?: string;
  /** the learning path the step belongs to */
  path?: Path;
  first?: boolean;
}) {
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
          href={lessonHref(s.lesson, {
            path: path?.lessons.includes(s.lesson) ? path.id : undefined,
            at: s.kind === 'check' ? 'checks' : undefined,
          })}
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
