// Algevia 4.0 Release X (D01, D-87): the diagnostic of a learning path (docs/ASSESSMENT.md §26). Exercises run in the test
// runner of every other test; lessons without exercises are asked here. The page only reads the placement from the
// answers (src/learning/placement.ts) and suggests where to start.
import { useRef, useState } from 'react';
import { ulid } from '../../cloud/ulid.ts';
import { findPlace, loadLessons, useLoaded } from '../../learn/content.ts';
import { pathsByDomain } from '../../learn/places.ts';
import type { LearnIndex, Path } from '../../learn/types.ts';
import { setLaunch } from '../../learning/launch.ts';
import {
  DIAGNOSTIC_KIND,
  diagnosticPlan,
  nextCheck,
  placeLessons,
  startingPoint,
  type DiagnosticRun,
  type LessonPlacement,
} from '../../learning/placement.ts';
import type { CheckAnswer } from '../../learning/concepts.ts';
import { putItem } from '../../learning/store.ts';
import { loadTestExercises } from '../../learning/tests.ts';
import { clockNow } from '../../learning/timer.ts';
import type { LearningSession, TestConfig } from '../../learning/types.ts';
import { stillHere } from '../arrive.ts';
import { Btn, Card, Field, Select, useT } from '../kit.tsx';
import { Name, ReadingSelect, Show, SomeMissing, useWords } from '../learn/names.tsx';
import { CheckView } from '../learn/LessonView.tsx';
import { lessonHref, textLink } from '../learn/shared.tsx';
import { PracticeButton, StartHere, World, type WorldData } from '../learn/world.tsx';
import { fmtDay } from '../learning.tsx';
import { Alert, PageHeader, linkButton } from '../parts.tsx';
import { useHashValue } from '../useHashParam.ts';

const go = (hash: string) => void (location.hash = hash);
const pageOf = (categories: readonly string[]) => (categories.every((c) => /^CS\d/.test(c)) ? '#/cs' : '#/math');

export function PathSelect({
  x,
  value,
  onChange,
  label,
  testId,
}: {
  x: LearnIndex;
  value: string;
  onChange: (id: string) => void;
  label: string;
  testId: string;
}) {
  const t = useT();
  const say = useWords();
  return (
    <Field label={label} className="min-w-0 max-w-full">
      <Select value={value} onChange={(e) => onChange(e.target.value)} data-testid={testId} className="max-w-full">
        <option value="">{t('dia.choose')}</option>
        {pathsByDomain(x).map(({ d, paths }) => (
          <optgroup key={d.id} label={say(d.title)}>
            {paths.map((p) => (
              <option key={p.id} value={p.id}>
                {say(p.title)}
              </option>
            ))}
          </optgroup>
        ))}
      </Select>
    </Field>
  );
}

/** The exercise part: two questions per category, in the ordinary test runner. */
function Exercises({ path, categories, w }: { path: string; categories: string[]; w: WorldData }) {
  const t = useT();
  const mine = w.k.sessions.filter((s) => s.mode === 'test' && s.config?.path === path);
  const open = mine.find((s) => s.status === 'active');
  const start = async () => {
    const here = stillHere();
    const cfg: TestConfig = {
      categories,
      level: 'mixed',
      quantity: categories.length * 2,
      source: 'corpus',
      seed: `diagnostic-${Date.now()}`,
      kind: 'diagnostic',
      path,
    };
    const generated: TestConfig = { ...cfg, source: 'generate' };
    const got = await loadTestExercises(cfg)
      .then((exercises) => ({ exercises, config: cfg }))
      // offline without the datasets: the same generators make the questions here
      .catch(async () => ({ exercises: await loadTestExercises(generated), config: generated }));
    if (!got.exercises.length) return false;
    if (!here()) return true;
    setLaunch({ activity: 'test', ...got, config: { ...got.config, quantity: got.exercises.length } });
    go(pageOf(categories));
    return true;
  };
  const resume = (s: LearningSession) => {
    setLaunch({ activity: 'test', exercises: [], resume: s.id });
    go(pageOf(categories));
  };
  return (
    <Card title={t('dia.exercises')}>
      <p className="mb-3 text-sm text-sub">{t('dia.exercises.note', { n: categories.length * 2 })}</p>
      {open ? (
        <Btn variant="primary" onClick={() => resume(open)} data-testid="diagnostic-resume">
          {t('dia.exercises.resume')}
        </Btn>
      ) : (
        <PracticeButton
          start={start}
          label={t(mine.some((s) => s.status === 'completed') ? 'dia.exercises.again' : 'dia.exercises.start')}
          primary
          testId="diagnostic-start"
        />
      )}
    </Card>
  );
}

function Questions({ path, lessons, answers: all }: { path: string; lessons: string[]; answers: CheckAnswer[] }) {
  const got = useLoaded(`diag-${path}`, () => loadLessons(lessons));
  // as it was when the questions were opened: an answer given here must not exchange the question under it
  const [before] = useState(all);
  const [run] = useState(() => ({ id: `${DIAGNOSTIC_KIND}:${ulid()}`, at: Date.now() }));
  const answers = useRef<DiagnosticRun['answers']>([]);
  const answered = (lesson: string, check: string, ok: boolean) => {
    if (answers.current.some((a) => a.lesson === lesson)) return; // a second try does not change the placement
    answers.current = [...answers.current, { lesson, check, ok, at: clockNow() }];
    const data: DiagnosticRun = { path, at: run.at, answers: answers.current };
    void putItem({ id: run.id, kind: DIAGNOSTIC_KIND, updatedAt: clockNow(), data });
  };
  return (
    <Show of={got}>
      {(list) => (
        <div className="flex flex-col gap-5" data-testid="diagnostic-checks">
          {list
            .filter((l) => l !== null)
            .map((l, i) => {
              const k = nextCheck(l.id, l.checks, before);
              return (
                <div key={l.id} className="flex flex-col gap-2" data-check={k.id}>
                  <span className="text-xs text-sub">
                    <Name b={l.title} />
                  </span>
                  <CheckView k={k} n={i + 1} onAnswer={(ok) => answered(l.id, k.id, ok)} />
                </div>
              );
            })}
          <SomeMissing list={list} />
        </div>
      )}
    </Show>
  );
}

const PLACE_CLS: Record<LessonPlacement['placement'], string> = {
  known: 'text-success',
  partly: 'text-warning',
  start: 'text-danger',
  unanswered: 'text-sub',
  notAsked: 'text-sub',
};
export const placementKey = (p: LessonPlacement['placement']) => (p === 'start' ? 'dia.startHere' : `dia.${p}`);

function Result({ p, place, w }: { p: Path; place: LessonPlacement[]; w: WorldData }) {
  const t = useT();
  const say = useWords();
  const start = startingPoint(place);
  const asked = place.filter((q) => q.placement !== 'notAsked');
  const last = Math.max(0, ...asked.map((q) => q.at ?? 0));
  const line = (q: LessonPlacement) =>
    q.asked
      .map((a) => {
        const what = a.level === null ? t('dia.question') : t('dia.level', { n: a.level });
        const how = t(`assess.outcome.${a.ok === null ? 'unanswered' : a.ok ? 'correct' : 'incorrect'}`);
        return `${what}: ${how}`;
      })
      .join(' · ');
  return (
    <Card title={t('dia.result')}>
      <Alert
        tone={start.lesson ? 'info' : start.why === 'solved' ? 'success' : 'info'}
        testId="diagnostic-result"
        still={!asked.length}
      >
        <StartHere place={place} x={w.x} />
      </Alert>
      {asked.length > 0 && (
        <>
          <ul className="mt-3 flex flex-col divide-y divide-line">
            {place.map((q) => (
              <li
                key={q.lesson}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2"
                data-testid="placement"
                data-lesson={q.lesson}
                data-placement={q.placement}
              >
                <span className="min-w-0 flex-1 basis-48">
                  <a href={lessonHref(q.lesson)} className={textLink}>
                    {say(findPlace(w.x, q.lesson)!.entry.title)}
                  </a>
                  {q.before && <span className="block text-xs text-sub">{t('dia.before')}</span>}
                </span>
                <span className="text-xs text-sub">{line(q)}</span>
                <span className={`text-sm font-medium ${PLACE_CLS[q.placement]}`}>{t(placementKey(q.placement))}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-sub">{t('dia.last', { d: fmtDay(t, last) })}</p>
        </>
      )}
      <a href={`#/paths?p=${p.id}`} className={`${linkButton()} mt-3`} data-testid="diagnostic-path">
        {t('dia.toPath')}
      </a>
    </Card>
  );
}

function Diagnostic({ p, w }: { p: Path; w: WorldData }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const plan = diagnosticPlan(p.lessons, w.x, w.all);
  return (
    <>
      {plan.categories.length > 0 && <Exercises path={p.id} categories={plan.categories} w={w} />}
      {plan.checks.length > 0 && (
        <Card title={t('dia.checks')}>
          <p className="mb-3 text-sm text-sub">{t('dia.checks.note')}</p>
          {asking ? (
            <Questions path={p.id} lessons={plan.checks} answers={w.k.answers} />
          ) : (
            <Btn
              variant={plan.categories.length ? 'default' : 'primary'}
              onClick={() => setAsking(true)}
              data-testid="diagnostic-questions"
            >
              {t('dia.checks.start', { n: plan.checks.length })}
            </Btn>
          )}
        </Card>
      )}
      <Result p={p} place={placeLessons(plan, w.x, w.k.sessions, w.k.runs)} w={w} />
    </>
  );
}

export default function DiagnosticPage() {
  const t = useT();
  const id = useHashValue('p') ?? '';
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="diagnostic" title={t('nav.diagnostic')} intro={t('dia.intro')} actions={<ReadingSelect />} />
      <World>
        {(w) => {
          const p = w.x.paths.find((q) => q.id === id);
          return (
            <>
              <PathSelect
                x={w.x}
                value={p?.id ?? ''}
                onChange={(v) => go(v ? `#/diagnostic?p=${v}` : '#/diagnostic')}
                label={t('dia.path')}
                testId="diagnostic-path-select"
              />
              {p && <Diagnostic key={p.id} p={p} w={w} />}
            </>
          );
        }}
      </World>
    </div>
  );
}
