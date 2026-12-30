// The four small parts of Home about today (Release A, D-63): reviews due, the Daily Challenge with the puzzle pack, a
// recommended practice, and goals.
import { Suspense, useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import { ALL_CATEGORIES } from '../../engines/catalog.ts';
import {
  DEFAULT_SMART,
  materialize,
  mostNeeded,
  normalizeConfig,
  planSmart,
  recentIds,
  reviewExercises,
  type SmartConfig,
} from '../../learning/adaptive.ts';
import {
  DAILY_SIZE,
  dailyExercises,
  dailyStatus,
  GOALS_ID,
  normalizeGoals,
  progress,
  type Goals as GoalSettings,
} from '../../learning/daily.ts';
import { normalizePack, PACK_ITEM, packOptionsOf, packPlan, packStatus } from '../../learning/pack.ts';
import { comingReviews, dueEntries, queueCounts } from '../../learning/review.ts';
import { useChoice } from '../choice.ts';
import { stillHere } from '../arrive.ts';
import { Btn, NumInput, useT } from '../kit.tsx';
import { catName, fmtDay, reasonText, startPractice } from '../learning.tsx';
import { Dialog } from '../overlay.tsx';
import { Loading, ProgressBar } from '../parts.tsx';
import { LINK, Part } from './Part.tsx';
import { learningGoals, useAction, type HomeData } from './widgets.ts';
import { later } from '../later.ts';

const LearningGoals = later(() => import('./Learning.tsx').then((m) => ({ default: m.LearningGoals })));

const ALL = ALL_CATEGORIES.map((c) => c.id);
const dataOf = <V,>(h: HomeData, id: string) => h.prefs.find((i) => i.id === id)?.data as V | undefined;

export function Reviews({ h }: { h: HomeData }) {
  const t = useT();
  const { busy, notice, run } = useAction();
  const n = useMemo(() => queueCounts(h.k.bank, h.now), [h]);
  const coming = useMemo(() => comingReviews(h.k.bank, h.now), [h]);
  const due = n.overdue + n.today;
  const start = async () => {
    const here = stillHere();
    const got = await reviewExercises(dueEntries(h.k.bank, h.now), h.now);
    if (here()) startPractice(got.exercises, { kind: 'review', reasons: got.reasons });
    return got.exercises.length > 0;
  };
  return (
    <Part
      w="reviews"
      notice={notice}
      actions={
        <>
          <Btn
            variant="primary"
            onClick={() => run(start, t('review.noneLoaded'))}
            disabled={!due || busy}
            data-testid="home-review"
          >
            <Play size={14} aria-hidden /> {t('home.reviewNow')}
          </Btn>
          <a href="#/review" className={LINK}>
            {t('nav.review')}
          </a>
        </>
      }
    >
      <p className="text-2xl font-semibold tabular-nums" data-testid="home-due">
        {due}
      </p>
      <p className="text-xs text-sub">
        {n.overdue ? t('home.overdue', { n: n.overdue }) : t('home.reviewsTotal', { n: n.active })}
      </p>
      {coming.next !== null && (
        <p className="mt-1 text-sm" data-testid="home-coming">
          {[t('day.next', { d: fmtDay(t, coming.next) }), coming.week ? t('day.week', { n: coming.week }) : '']
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
    </Part>
  );
}

export function Daily({ h }: { h: HomeData }) {
  const t = useT();
  const { busy, notice, run } = useAction();
  const { sessions } = h.k;
  const day = useMemo(() => dailyStatus(sessions, h.today), [sessions, h.today]);
  // Release Y: the puzzle pack of today, with the choices it was started with or the stored ones
  const pack = useMemo(() => {
    const wish = () => normalizePack(dataOf(h, PACK_ITEM), 'en');
    const plan = packPlan(h.today, packOptionsOf(h.k.sessions, h.today) ?? wish());
    const done = packStatus(h.k.sessions, h.today, plan).filter((p) => p.state === 'done');
    return { n: done.length, total: plan.length };
  }, [h]);
  const start = async () => {
    const here = stillHere();
    const list = await dailyExercises(h.today);
    if (!here()) return true;
    startPractice(list, {
      kind: 'daily',
      date: h.today,
      reasons: Object.fromEntries(list.map((e) => [e.id, { code: 'daily' as const }])),
    });
    return list.length > 0;
  };
  const label = { notStarted: 'home.dailyStart', started: 'home.dailyContinue', done: 'home.dailyAgain' }[day.state];
  return (
    <Part
      w="daily"
      notice={notice}
      actions={
        <>
          <Btn onClick={() => run(start, t('smart.noneLoaded'))} disabled={busy} data-testid="home-daily-start">
            <Play size={14} aria-hidden /> {t(label)}
          </Btn>
          <a href="#/pack" className={LINK} data-testid="home-pack">
            {t('home.pack', { n: pack.n, total: pack.total })}
          </a>
        </>
      }
    >
      <p className="font-semibold" data-testid="home-daily" data-state={day.state}>
        {day.state === 'done' ? t('home.dailyDone') : t('home.dailyProgress', { n: day.answered, total: DAILY_SIZE })}
      </p>
      <p className="text-xs text-sub">{t('home.dailyNote')}</p>
    </Part>
  );
}

export function Practice({ h }: { h: HomeData }) {
  const t = useT();
  const { busy, notice, run } = useAction();
  const { mastery, bank, events } = h.k;
  const rec = useMemo(() => mostNeeded(mastery, ALL), [mastery]);
  const start = async () => {
    const here = stillHere();
    const cfg = normalizeConfig(dataOf<Partial<SmartConfig>>(h, 'smart') ?? DEFAULT_SMART, ALL);
    const plan = planSmart(cfg, bank, mastery, ALL, h.today, h.now);
    const got = await materialize(plan, h.today, recentIds(events, h.now));
    if (!here()) return true;
    startPractice(got.exercises, {
      kind: 'smart',
      reasons: got.reasons,
      ...(cfg.minutes ? { minutes: cfg.minutes } : {}),
    });
    return got.exercises.length > 0;
  };
  return (
    <Part
      w="practice"
      notice={notice}
      actions={
        <>
          <Btn onClick={() => run(start, t('smart.noneLoaded'))} disabled={busy} data-testid="home-smart">
            <Play size={14} aria-hidden /> {t('home.smartStart')}
          </Btn>
          <a href="#/smart" className={LINK}>
            {t('nav.smart')}
          </a>
        </>
      }
    >
      <p className="font-semibold">{catName(t, rec.category)}</p>
      <p className="text-xs text-sub" data-testid="home-rec">
        {reasonText(t, rec.reason)}
      </p>
    </Part>
  );
}

const same = (g: GoalSettings) => g;
export function Goals({ h }: { h: HomeData }) {
  const t = useT();
  const [goals, setGoals] = useChoice(h.prefs, GOALS_ID, normalizeGoals, same);
  const [editing, setEditing] = useState(false);
  const now = useMemo(() => progress(h.k.sessions, h.now), [h]);
  const mine = useMemo(() => learningGoals(h), [h]);
  const minutes = Math.round(now.weekMs / 60000);
  const save = (p: Partial<GoalSettings>) => setGoals(normalizeGoals({ ...goals, ...p }));
  const box = (key: 'enabled' | 'streak', label: string, testId?: string) => (
    <label className="inline-flex items-center gap-1.5">
      <input
        type="checkbox"
        checked={goals[key]}
        onChange={(e) => save({ [key]: e.target.checked })}
        data-testid={testId}
      />
      {label}
    </label>
  );
  const number = (key: 'dailyQuestions' | 'weeklyMinutes', max: number, label: string) => (
    <label className="flex flex-col gap-1">
      <span className="text-sub">{label}</span>
      <NumInput min={1} max={max} value={goals[key]} onValue={(n) => save({ [key]: n })} data-testid={`home-${key}`} />
    </label>
  );
  return (
    <Part
      w="goals"
      actions={
        <>
          <Btn onClick={() => setEditing(true)} data-testid="home-goals-edit">
            {t('home.goalsEdit')}
          </Btn>
          <a href="#/plan" className={LINK} data-testid="home-plan">
            {t('plan.home')}
          </a>
        </>
      }
    >
      <div className="flex flex-wrap items-start gap-x-8 gap-y-3">
        {(goals.enabled || goals.streak) && (
          <ul className="flex min-w-0 grow basis-56 flex-col gap-1.5 text-sm" data-testid="home-goals">
            {goals.enabled && (
              <>
                <li>
                  {t('home.goalToday', { n: now.questionsToday, g: goals.dailyQuestions })}
                  <ProgressBar value={now.questionsToday} max={goals.dailyQuestions} label={t('home.goalDaily')} />
                </li>
                <li>
                  {t('home.goalWeek', { n: minutes, g: goals.weeklyMinutes })}
                  <ProgressBar value={minutes} max={goals.weeklyMinutes} label={t('home.goalWeekly')} />
                </li>
              </>
            )}
            {goals.streak && <li data-testid="home-streak">{t('home.streak', { n: now.streak })}</li>}
          </ul>
        )}
        {mine.length > 0 && (
          <Suspense fallback={<Loading lines={2} />}>
            <LearningGoals h={h} goals={mine} />
          </Suspense>
        )}
      </div>
      {!goals.enabled && !goals.streak && !mine.length && <p className="text-sm text-sub">{t('home.goalsNone')}</p>}
      <Dialog open={editing} onClose={() => setEditing(false)} title={t('home.goals')}>
        <div className="flex flex-col gap-4 text-sm">
          {box('enabled', t('home.goalsOn'), 'goals-enabled')}
          <div className="flex flex-wrap gap-4">
            {number('dailyQuestions', 500, t('home.goalDaily'))}
            {number('weeklyMinutes', 5000, t('home.goalWeekly'))}
          </div>
          {box('streak', t('home.streakOn'))}
          <p className="max-w-prose text-xs text-sub">{t('home.goalsNote')}</p>
        </div>
      </Dialog>
    </Part>
  );
}
