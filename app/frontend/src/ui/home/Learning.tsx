// The parts of Home that need the lessons (Algevia 4.0 Release Z, G09). They load after the page is shown and compute with
// the rules of the study plan, the diagnostic and Performance; graph.json stands in for the large reference files.
import { useMemo, type ReactNode } from 'react';
import { conceptMap } from '../../learn/graph.ts';
import { findPlace, loadGraph, loadIndex, useLoaded } from '../../learn/content.ts';
import type { Graph, LearnIndex } from '../../learn/types.ts';
import { conceptStates, countGroups, GROUPS } from '../../learning/concepts.ts';
import {
  LEARNING_GOALS_ID,
  normalizeLearningGoals,
  normalizePlan,
  PLAN_ID,
  type LearningGoal,
} from '../../learning/plan.ts';
import { isFinished } from '../knowledge.ts';
import { useT } from '../kit.tsx';
import { Show, useWords } from '../learn/names.tsx';
import { continueReading } from '../learn/ContinueReading.tsx';
import { GoalState, targetText } from '../learn/goals.tsx';
import { lessonHref } from '../learn/shared.tsx';
import { diagnosed, nextLessons, placementText, StartHere, whyText, type Rules } from '../learn/world.tsx';
import { EmptyState } from '../parts.tsx';
import { LINK, Part } from './Part.tsx';
import type { HomeData } from './widgets.ts';

const LESSONS = 3;

const loadRules = () => Promise.all([loadIndex(), loadGraph()]).then(([x, g]) => ({ x, all: [g] }));
/** Several parts ask for the same calculation: it runs once for the same records. */
const known = new WeakMap<HomeData, Rules>();
function rulesOf(h: HomeData, x: LearnIndex, all: Graph[]): Rules {
  let w = known.get(h);
  if (!w) {
    const map = conceptMap(all);
    const states = conceptStates(map.values(), h.k.events, h.k.checks, isFinished(h.k));
    known.set(h, (w = { x, all, k: h.k, map, states, now: h.now }));
  }
  return w;
}
function WithRules({ h, children }: { h: HomeData; children: (w: Rules) => ReactNode }) {
  const got = useLoaded('graph', loadRules);
  return (
    <Show of={got} lines={3}>
      {({ x, all }) => children(rulesOf(h, x, all))}
    </Show>
  );
}

/** Lessons and learning paths that are begun; `nothing` when none is. */
export function Reading({ h, nothing }: { h: HomeData; nothing: ReactNode }) {
  const got = useLoaded('index', loadIndex);
  return (
    <Show of={got} lines={2}>
      {(x) => continueReading(x, h.k.lessons, { lessons: 2, paths: 1, narrow: true }) ?? nothing}
    </Show>
  );
}

export function Lessons({ h }: { h: HomeData }) {
  const t = useT();
  return (
    <Part
      w="lessons"
      actions={
        <>
          <a href="#/paths" className={LINK}>
            {t('nav.paths')}
          </a>
          <a href="#/diagnostic" className={LINK}>
            {t('nav.diagnostic')}
          </a>
        </>
      }
    >
      <WithRules h={h}>{(w) => <NextLessons h={h} w={w} />}</WithRules>
    </Part>
  );
}
function NextLessons({ h, w }: { h: HomeData; w: Rules }) {
  const t = useT();
  const say = useWords();
  const list = useMemo(() => {
    const pref = (id: string) => h.prefs.find((i) => i.id === id)?.data;
    return nextLessons(w, normalizePlan(pref(PLAN_ID)), normalizeLearningGoals(pref(LEARNING_GOALS_ID)), LESSONS);
  }, [h, w]);
  if (!list.length)
    return <EmptyState action={{ href: '#/plan', label: t('nav.plan') }}>{t('home.lessons.none')}</EmptyState>;
  const paths = [...new Set(list.map((l) => l.path))];
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col divide-y divide-line" data-testid="home-lessons">
        {list.map(({ step, path }) => {
          const { entry } = findPlace(w.x, step.lesson)!;
          return (
            <li key={entry.id} className="flex flex-wrap items-baseline gap-x-3 py-2 first:pt-0" data-lesson={entry.id}>
              <a
                href={lessonHref(entry.id, { path: path.lessons.includes(entry.id) ? path.id : undefined })}
                className="focus-ring min-w-0 flex-1 rounded font-medium text-accent underline underline-offset-2 hover:no-underline"
              >
                {say(entry.title)}
              </a>
              <span className="text-xs text-sub">{t('learn.minutes', { n: entry.minutes })}</span>
              <span className="w-full text-sm text-sub">{whyText(t, step.why)}</span>
            </li>
          );
        })}
      </ul>
      {paths.map((p) => (
        <a key={p.id} href={`#/paths?p=${p.id}`} className={`${LINK} w-fit`}>
          {t('home.lessons.path', { name: say(p.title) })}
        </a>
      ))}
    </div>
  );
}

export function Concepts({ h }: { h: HomeData }) {
  const t = useT();
  return (
    <Part
      w="concepts"
      actions={
        <a href="#/performance?v=knowledge" className={LINK}>
          {t('pv.knowledge')}
        </a>
      }
    >
      <WithRules h={h}>
        {(w) => {
          const taught = [...w.map.values()].filter((c) => c.lesson).map((c) => c.id);
          const n = countGroups(taught, w.states);
          if (n.none === taught.length)
            return <EmptyState action={{ href: '#/learn', label: t('nav.learn') }}>{t('pv.topics.none')}</EmptyState>;
          return (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-5" data-testid="home-concepts">
              {GROUPS.map((g) => (
                <div key={g} data-group={g}>
                  <dt className="text-xs text-sub">{t(`pv.col.${g}`)}</dt>
                  <dd className="text-xl font-semibold tabular-nums">{n[g]}</dd>
                </div>
              ))}
            </dl>
          );
        }}
      </WithRules>
    </Part>
  );
}

export function Diagnostic({ h }: { h: HomeData }) {
  const t = useT();
  const say = useWords();
  return (
    <Part
      w="diagnostic"
      actions={
        <a href="#/performance?v=knowledge" className={LINK}>
          {t('pv.dia')}
        </a>
      }
    >
      <WithRules h={h}>
        {(w) => {
          const last = diagnosed(w).sort((a, b) => b.at - a.at)[0];
          if (!last)
            return (
              <EmptyState action={{ href: '#/diagnostic', label: t('nav.diagnostic') }}>{t('pv.dia.none')}</EmptyState>
            );
          return (
            <div className="flex flex-col gap-2 text-sm" data-testid="home-diagnostic">
              <a href={`#/diagnostic?p=${last.p.id}`} className={`${LINK} w-fit font-medium`}>
                {say(last.p.title)}
              </a>
              <p className="text-sub">{placementText(t, last)}</p>
              <StartHere place={last.place} x={w.x} />
            </div>
          );
        }}
      </WithRules>
    </Part>
  );
}

const GOALS_SHOWN = 2;
/** The nearest goals; the study plan has them all. */
export function LearningGoals({ h, goals }: { h: HomeData; goals: LearningGoal[] }) {
  const t = useT();
  return (
    <div className="flex min-w-0 grow-[2] basis-56 flex-col gap-2">
      <WithRules h={h}>
        {(w) => (
          <ul className="flex flex-wrap gap-x-8 gap-y-3" data-testid="home-learning-goals">
            {goals.slice(0, GOALS_SHOWN).map((g) => (
              <li key={g.id} className="flex min-w-0 grow basis-56 flex-col gap-1">
                <GoalState g={g} w={w} />
                {g.date && <span className="text-sm text-sub">{targetText(t, g)}</span>}
              </li>
            ))}
          </ul>
        )}
      </WithRules>
      {goals.length > GOALS_SHOWN && (
        <a href="#/plan" className={`${LINK} text-sm`} data-testid="home-all-goals">
          {t('goal.all', { n: goals.length })}
        </a>
      )}
    </div>
  );
}
