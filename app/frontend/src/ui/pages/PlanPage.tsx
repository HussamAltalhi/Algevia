// Algevia 4.0 Release X (D02, D09, D-87): the study plan and the learning goals (docs/ASSESSMENT.md §28). Only the choices
// are stored; the schedule, the progress and the dates are computed from the records whenever the page is shown. Nothing
// here is ever overdue: a missed day only changes the next schedule.
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { ulid } from '../../cloud/ulid.ts';
import { ALL_CATEGORIES } from '../../engines/catalog.ts';
import { cardState } from '../../learn/records.ts';
import { allPlaces, pathsByDomain } from '../../learn/places.ts';
import type { Path } from '../../learn/types.ts';
import { categoryNeed, reviewExercises } from '../../learning/adaptive.ts';
import { masteryOf } from '../../learning/mastery.ts';
import { dayOf } from '../../learning/metrics.ts';
import {
  CARD_MINUTES,
  categoryReached,
  categoryTurn,
  forecast,
  goalOrder,
  LEARNING_GOALS_ID,
  MAX_GOALS,
  measuredPace,
  minutesPerQuestion,
  normalizeLearningGoals,
  normalizePlan,
  PLAN_ID,
  schedule,
  usedToday,
  type CategoryWork,
  type GoalKind,
  type LearningGoal,
  type PlanItem,
  type ScheduleInput,
  type StudyPlan,
} from '../../learning/plan.ts';
import { dueEntries } from '../../learning/review.ts';
import { useItems } from '../../learning/store.ts';
import { useChoice } from '../choice.ts';
import { stillHere } from '../arrive.ts';
import { Btn, Card, DeleteButton, Field, Select, useT } from '../kit.tsx';
import { useWords } from '../learn/names.tsx';
import { dateOf, GoalState, progressOf, targetText } from '../learn/goals.tsx';
import { textLink } from '../learn/shared.tsx';
import {
  openPractice,
  planSteps,
  PracticeButton,
  StepRow,
  useStepText,
  World,
  type WorldData,
} from '../learn/world.tsx';
import { catName, fmtDay, startPractice } from '../learning.tsx';
import { FieldError, Loading, PageHeader, linkButton } from '../parts.tsx';
import { PathSelect } from './DiagnosticPage.tsx';

type T = ReturnType<typeof useT>;
const goalsData = (goals: LearningGoal[]) => ({ goals });
const planData = (p: StudyPlan) => p;
/** Questions of one turn of a category goal. */
const TURN = 5;
const isCategory = (id: string) => ALL_CATEGORIES.some((c) => c.id === id);

// ------------------------------------------------------------------ from the records to a schedule

function planInput(w: WorldData, plan: StudyPlan, goals: LearningGoal[]) {
  const { k, x, now } = w;
  const today = dayOf(now);
  const each = minutesPerQuestion(k.sessions);
  const { queue, proposed } = planSteps(w, plan, goals);
  const works = goals.filter((g) => g.kind === 'category' && isCategory(g.target));
  const categories = works.flatMap((g): CategoryWork[] =>
    categoryReached(k.mastery, g)
      ? []
      : [{ goal: g.id, category: g.target, lastAt: masteryOf(k.mastery, g.target).lastAt, n: TURN }],
  );
  const turn = categoryTurn(plan, each, TURN);
  const isToday = (at: number) => dayOf(at) === today;
  const cardsToday = [...k.cards.values()].flat().filter((r) => isToday(r.at)).length;
  const minutes = new Map(allPlaces(x).map((p) => [p.entry.id, p.entry.minutes]));
  const input: ScheduleInput = {
    plan,
    now,
    used: usedToday(
      k.sessions,
      [...k.lessons].flatMap(([l, r]) => (isToday(r.finishedAt ?? 0) ? [minutes.get(l) ?? 0] : [])),
      cardsToday,
      now,
    ),
    today: {
      reviews: k.bank.flatMap((e) => e.reviews).filter((r) => isToday(r.at)).length * each + cardsToday * CARD_MINUTES,
      category: works.some((g) => k.events.filter((e) => e.ref.category === g.target && isToday(e.at)).length >= turn),
    },
    mistakes: k.bank.filter((e) => !e.removed).map((e) => e.due),
    cards: [...k.cards.values()].flatMap((r) => cardState(r)?.due ?? []),
    minutesPerQuestion: each,
    categories,
    queue,
  };
  return { input, proposed };
}

// ------------------------------------------------------------------ the days

function useItemText(w: WorldData) {
  const t = useT();
  const step = useStepText(w);
  return (i: PlanItem): string => {
    if (i.kind === 'step') return step(i.step);
    if (i.kind === 'category') return t('plan.item.category', { name: catName(t, i.work.category), n: i.n });
    return t(`plan.item.${i.kind}`, { n: i.n });
  };
}
const minutesText = (t: T, i: PlanItem) =>
  [
    t('learn.minutes', { n: Math.max(1, Math.round(i.minutes)) }),
    i.kind === 'step' && i.rest > 0 ? t('plan.part', { n: Math.round(i.rest) }) : '',
  ]
    .filter(Boolean)
    .join(' · ');

function TodayItem({ i, w, first }: { i: PlanItem; w: WorldData; first: boolean }) {
  const t = useT();
  const text = useItemText(w)(i);
  if (i.kind === 'step') return <StepRow s={i.step} w={w} note={minutesText(t, i)} first={first} />;
  const review = async (n: number) => {
    const here = stillHere();
    const got = await reviewExercises(dueEntries(w.k.bank, w.now).slice(0, n), w.now);
    if (here()) startPractice(got.exercises, { kind: 'review', reasons: got.reasons });
    return got.exercises.length > 0;
  };
  const practise = (c: CategoryWork, n: number) => {
    const { level, reason } = categoryNeed(w.k.mastery, c.category);
    return openPractice([{ category: c.category, level, types: null, n, reason }], w.k, w.now);
  };
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2" data-testid="plan-item" data-kind={i.kind}>
      <p className="min-w-0 flex-1 basis-60 font-medium">{text}</p>
      <span className="text-xs text-sub">{minutesText(t, i)}</span>
      {i.kind === 'cards' ? (
        <a href="#/cards" className={linkButton(first)} aria-label={`${t('step.go')}: ${text}`}>
          {t('step.go')}
        </a>
      ) : (
        <PracticeButton
          start={() => (i.kind === 'category' ? practise(i.work, i.n) : review(i.n))}
          label={t('step.go')}
          name={text}
          primary={first}
          testId="plan-go"
        />
      )}
    </div>
  );
}

function Today({ input, proposed, w }: { input: ScheduleInput; proposed: Path | null; w: WorldData }) {
  const t = useT();
  const say = useWords();
  const days = useMemo(() => schedule(input), [input]);
  const today = days[0];
  const next = days.find((d, i) => i > 0 && d.study);
  const note: ReactNode = !input.plan.days.length
    ? t('plan.noDays')
    : !today.study
      ? next && t('plan.today.off', { day: fmtDay(t, next.day) })
      : today.budget <= 0
        ? t('plan.today.done')
        : !today.items.length && t('plan.today.none');
  return (
    <Card
      title={t('plan.today')}
      actions={
        <a href="#/revision" className={`${textLink} text-sm`}>
          {t('nav.revision')}
        </a>
      }
    >
      {today.study && (
        <p className="mb-3 text-sm text-sub" data-testid="plan-budget">
          {t('plan.today.budget', { left: today.budget, n: input.plan.minutes })}
        </p>
      )}
      {note && <p data-testid="plan-note">{note}</p>}
      <ul className="flex flex-col divide-y divide-line" data-testid="plan-today">
        {today.items.map((i, n) => (
          <li key={i.kind === 'step' ? i.step.id : i.kind} className="py-3 first:pt-0">
            <TodayItem i={i} w={w} first={n === 0} />
          </li>
        ))}
      </ul>
      {proposed && (
        <p className="mt-2 text-sm text-sub" data-testid="plan-proposed">
          <a href={`#/paths?p=${proposed.id}`} className={textLink}>
            {t('plan.proposed', { name: say(proposed.title) })}
          </a>
        </p>
      )}
    </Card>
  );
}

function Ahead({ input, w }: { input: ScheduleInput; w: WorldData }) {
  const t = useT();
  const text = useItemText(w);
  // the days after the last planned item are one line, not a list of empty days
  const { days, rest } = useMemo(() => {
    const study = schedule(input)
      .slice(1)
      .filter((d) => d.study);
    const used = study.reduce((n, d, i) => (d.items.length ? i + 1 : n), 0);
    return { days: study.slice(0, used), rest: used < study.length };
  }, [input]);
  return (
    <Card title={t('plan.ahead')}>
      <ul className="flex flex-col divide-y divide-line" data-testid="plan-days">
        {days.map((d) => (
          <li key={d.day} className="flex flex-col gap-1 py-2 first:pt-0 sm:flex-row sm:gap-4" data-testid="plan-day">
            <span className="w-36 shrink-0 text-sm font-medium">
              {new Date(d.day).toLocaleDateString(t.lang, { weekday: 'long', day: 'numeric', month: 'short' })}
            </span>
            {d.items.length ? (
              <ul className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
                {d.items.map((i) => (
                  <li key={i.kind === 'step' ? i.step.id : i.kind} className="flex flex-wrap justify-between gap-x-4">
                    <span className="min-w-0">{text(i)}</span>
                    <span className="text-xs text-sub">{minutesText(t, i)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <span className="text-sm text-sub">{t('plan.free')}</span>
            )}
          </li>
        ))}
      </ul>
      {rest && (
        <p className={`text-sm text-sub ${days.length ? 'border-t border-line pt-2' : ''}`} data-testid="plan-rest">
          {t(days.length ? 'plan.rest' : 'plan.free')}
        </p>
      )}
      {!input.plan.days.length && <p>{t('plan.noDays')}</p>}
      <p className="mt-2 text-sm text-sub">
        {t('plan.ahead.note')}{' '}
        {t('plan.pace', {
          n: input.minutesPerQuestion,
          source: t(measuredPace(w.k.sessions) === null ? 'plan.pace.default' : 'plan.pace.own'),
        })}
      </p>
    </Card>
  );
}

// ------------------------------------------------------------------ goals

type Level = NonNullable<LearningGoal['level']>;
const LevelField = ({ value, onChange }: { value: Level; onChange: (v: Level) => void }) => {
  const t = useT();
  return (
    <Field label={t('goal.level')}>
      <Select value={value} onChange={(e) => onChange(e.target.value as Level)} data-testid="goal-level">
        <option value="proficient">{t('mastery.proficient')}</option>
        <option value="strong">{t('mastery.strong')}</option>
      </Select>
    </Field>
  );
};
const DateField = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => {
  const t = useT();
  return (
    <Field label={t('goal.date')}>
      <input
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid="goal-date"
        className="focus-ring rounded-md border border-control bg-surface px-2 py-1.5 text-sm"
      />
    </Field>
  );
};
const sameGoal = (a: Pick<LearningGoal, 'kind' | 'target' | 'level'>, b: LearningGoal) =>
  a.kind === b.kind && a.target === b.target && (a.kind !== 'category' || a.level === b.level);

/** The date and, for a category, the level. What a goal is about stays: another subject is another goal. */
function EditGoal({
  g,
  others,
  onSave,
}: {
  g: LearningGoal;
  others: LearningGoal[];
  onSave: (g: LearningGoal) => void;
}) {
  const t = useT();
  const [level, setLevel] = useState<Level>(g.level ?? 'proficient');
  const [date, setDate] = useState(g.date ?? '');
  const next: LearningGoal = {
    id: g.id,
    kind: g.kind,
    target: g.target,
    ...(g.kind === 'category' ? { level } : {}),
    ...(date ? { date } : {}),
    createdAt: g.createdAt,
  };
  const exists = others.some((o) => sameGoal(next, o));
  return (
    <div className="flex w-full flex-wrap items-end gap-3" data-testid="goal-edit-form">
      {g.kind === 'category' && <LevelField value={level} onChange={setLevel} />}
      <DateField value={date} onChange={setDate} />
      <Btn variant="primary" onClick={() => onSave(next)} disabled={exists} data-testid="goal-edit-save">
        {t('goal.change.save')}
      </Btn>
      {exists && <FieldError>{t('goal.exists')}</FieldError>}
    </div>
  );
}
function GoalRow({
  g,
  w,
  end,
  others,
  onChange,
  onDelete,
}: {
  g: LearningGoal;
  w: WorldData;
  /** the estimated last day; undefined: nothing left to plan, or no study day */
  end: number | null | undefined;
  others: LearningGoal[];
  onChange: (g: LearningGoal) => void;
  onDelete: () => void;
}) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const opener = useRef<HTMLSpanElement>(null);
  const reached = !!progressOf(g, w)?.reached;
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-1 py-3 first:pt-0" data-testid="goal" data-goal={g.id}>
      <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
        <GoalState g={g} w={w} />
        {(g.date || (end !== undefined && !reached)) && (
          <span className="text-sm text-sub" data-testid="goal-dates">
            {[
              targetText(t, g),
              reached || end === undefined
                ? ''
                : end === null
                  ? t('goal.far')
                  : t('goal.forecast', { d: fmtDay(t, end) }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        )}
        {g.date && !reached && end && end > dateOf(g.date) ? (
          <span className="text-sm text-sub" data-testid="goal-later">
            {t('goal.later')}
          </span>
        ) : null}
      </div>
      <span ref={opener} className="flex gap-1">
        <Btn variant="ghost" onClick={() => setEditing(!editing)} aria-expanded={editing} data-testid="goal-edit">
          {t('goal.change')}
        </Btn>
        <DeleteButton onDelete={onDelete} testId="goal-delete" />
      </span>
      {editing && (
        <EditGoal
          g={g}
          others={others}
          onSave={(next) => {
            onChange(next);
            setEditing(false);
            opener.current?.querySelector('button')?.focus();
          }}
        />
      )}
    </li>
  );
}

function NewGoal({ w, goals, onAdd }: { w: WorldData; goals: LearningGoal[]; onAdd: (g: LearningGoal) => void }) {
  const t = useT();
  const [kind, setKind] = useState<GoalKind>('understanding');
  const [path, setPath] = useState('');
  const [category, setCategory] = useState('');
  const [level, setLevel] = useState<Level>('proficient');
  const [date, setDate] = useState('');
  const target = kind === 'category' ? category : path;
  const exists = goals.some((g) => sameGoal({ kind, target, level }, g));
  const add = () =>
    onAdd({
      id: ulid(),
      kind,
      target,
      ...(kind === 'category' ? { level } : {}),
      ...(date ? { date } : {}),
      createdAt: Date.now(),
    });
  return (
    <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3" data-testid="goal-form">
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t('goal.kind')}>
          <Select value={kind} onChange={(e) => setKind(e.target.value as GoalKind)} data-testid="goal-kind">
            {(['understanding', 'lessons', 'category'] as const).map((k) => (
              <option key={k} value={k}>
                {t(`goal.kind.${k}`)}
              </option>
            ))}
          </Select>
        </Field>
        {kind === 'category' ? (
          <>
            <Field label={t('goal.category.which')} className="min-w-0 max-w-full">
              <Select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                data-testid="goal-category"
                className="max-w-full"
              >
                <option value="">{t('goal.category.choose')}</option>
                {ALL_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>{`${c.id} · ${catName(t, c.id)}`}</option>
                ))}
              </Select>
            </Field>
            <LevelField value={level} onChange={setLevel} />
          </>
        ) : (
          <PathSelect x={w.x} value={path} onChange={setPath} label={t('dia.path')} testId="goal-path" />
        )}
        <DateField value={date} onChange={setDate} />
        <Btn variant="primary" onClick={add} disabled={!target || exists} data-testid="goal-save">
          {t('goal.save')}
        </Btn>
      </div>
      {exists && target && <FieldError>{t('goal.exists')}</FieldError>}
    </div>
  );
}

function Goals({
  w,
  goals,
  ends,
  onChange,
}: {
  w: WorldData;
  goals: LearningGoal[];
  ends: Map<string, number | null>;
  onChange: (goals: LearningGoal[]) => void;
}) {
  const t = useT();
  const [adding, setAdding] = useState(false);
  const opener = useRef<HTMLSpanElement>(null);
  const full = goals.length >= MAX_GOALS;
  return (
    <Card
      title={t('goal.title')}
      actions={
        <span ref={opener}>
          <Btn onClick={() => setAdding(!adding)} aria-expanded={adding} disabled={full} data-testid="goal-add">
            {t('goal.add')}
          </Btn>
        </span>
      }
    >
      {goals.length ? (
        <ul className="flex flex-col divide-y divide-line">
          {goalOrder(goals).map((g) => (
            <GoalRow
              key={g.id}
              g={g}
              w={w}
              end={ends.get(g.id)}
              others={goals.filter((q) => q.id !== g.id)}
              onChange={(next) => onChange(goals.map((q) => (q.id === g.id ? next : q)))}
              onDelete={() => onChange(goals.filter((q) => q.id !== g.id))}
            />
          ))}
        </ul>
      ) : (
        <p className="text-sub" data-testid="goals-none">
          {t('goal.none')}
        </p>
      )}
      {full && <p className="mt-2 text-sm text-sub">{t('goal.full')}</p>}
      {adding && !full && (
        <NewGoal
          w={w}
          goals={goals}
          onAdd={(g) => {
            onChange([...goals, g]);
            setAdding(false);
            opener.current?.querySelector('button')?.focus();
          }}
        />
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ the choices

const MINUTE_CHOICES = [10, 15, 20, 30, 45, 60, 90, 120, 180, 240];
const SHARES = [0, 10, 20, 30, 40, 50, 75, 100];
const withValue = (list: number[], v: number) => [...new Set([...list, v])].sort((a, b) => a - b);
function Choices({ w, plan, onChange }: { w: WorldData; plan: StudyPlan; onChange: (p: StudyPlan) => void }) {
  const t = useT();
  const say = useWords();
  const set = (p: Partial<StudyPlan>) => onChange(normalizePlan({ ...plan, ...p }));
  const toggle = <V,>(list: V[], v: V) => (list.includes(v) ? list.filter((q) => q !== v) : [...list, v]);
  const box = (label: string, checked: boolean, change: () => void, testId: string) => (
    <label key={testId} className="inline-flex items-center gap-1.5 text-sm">
      <input type="checkbox" checked={checked} onChange={change} data-testid={testId} />
      {label}
    </label>
  );
  return (
    <Card title={t('plan.settings')}>
      <div className="flex flex-col gap-4">
        <fieldset>
          <legend className="mb-1 text-sm text-sub">{t('plan.days')}</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {[0, 1, 2, 3, 4, 5, 6].map((d) =>
              box(
                // 1 January 2023 was a Sunday
                new Date(2023, 0, 1 + d).toLocaleDateString(t.lang, { weekday: 'long' }),
                plan.days.includes(d),
                () => set({ days: toggle(plan.days, d) }),
                `plan-day-${d}`,
              ),
            )}
          </div>
        </fieldset>
        <div className="flex flex-wrap items-end gap-3">
          <Field label={t('plan.minutes')}>
            <Select
              value={plan.minutes}
              onChange={(e) => set({ minutes: Number(e.target.value) })}
              data-testid="plan-minutes"
            >
              {withValue(MINUTE_CHOICES, plan.minutes).map((m) => (
                <option key={m} value={m}>
                  {t('learn.minutes', { n: m })}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('plan.share')}>
            <Select
              value={plan.share}
              onChange={(e) => set({ share: Number(e.target.value) })}
              data-testid="plan-share"
            >
              {withValue(SHARES, plan.share).map((s) => (
                <option key={s} value={s}>{`${s}%`}</option>
              ))}
            </Select>
          </Field>
        </div>
        <fieldset>
          <legend className="mb-1 text-sm text-sub">{t('plan.reviews')}</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {box(t('plan.mistakes'), plan.mistakes, () => set({ mistakes: !plan.mistakes }), 'plan-mistakes')}
            {box(t('plan.cards'), plan.cards, () => set({ cards: !plan.cards }), 'plan-cards')}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1 text-sm text-sub">{t('plan.domains')}</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {pathsByDomain(w.x).map(({ d }) =>
              box(say(d.title), plan.domains.includes(d.id), () => set({ domains: toggle(plan.domains, d.id) }), d.id),
            )}
          </div>
          <p className="mt-1 text-sm text-sub">{t('plan.domains.note')}</p>
        </fieldset>
      </div>
    </Card>
  );
}

function Plan({
  w,
  plan,
  goals,
  setPlan,
  setGoals,
}: {
  w: WorldData;
  plan: StudyPlan;
  goals: LearningGoal[];
  setPlan: (p: StudyPlan) => void;
  setGoals: (g: LearningGoal[]) => void;
}) {
  const { input, proposed } = useMemo(() => planInput(w, plan, goals), [w, plan, goals]);
  const ends = useMemo(() => forecast(input), [input]);
  return (
    <>
      <Today input={input} proposed={proposed} w={w} />
      <Goals w={w} goals={goals} ends={ends} onChange={setGoals} />
      <Ahead input={input} w={w} />
      <Choices w={w} plan={plan} onChange={setPlan} />
    </>
  );
}

export default function PlanPage() {
  const t = useT();
  const prefs = useItems('pref');
  const [plan, setPlan] = useChoice(prefs, PLAN_ID, normalizePlan, planData);
  const [goals, setGoals] = useChoice(prefs, LEARNING_GOALS_ID, normalizeLearningGoals, goalsData);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="plan" title={t('nav.plan')} intro={t('plan.intro')} />
      <World>
        {(w) =>
          plan && goals ? (
            <Plan w={w} plan={plan} goals={goals} setPlan={setPlan} setGoals={setGoals} />
          ) : (
            <Loading lines={6} />
          )
        }
      </World>
    </div>
  );
}
