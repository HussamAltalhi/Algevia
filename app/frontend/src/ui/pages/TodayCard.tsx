// Release A (D-63): the learning part of Home — continue an unfinished test, reviews due, the Daily Challenge,
// a recommended practice, optional goals and streak, recent activity and quick links. Everything is derived from the
// local learning sessions; nothing is shown that the history does not support.
import { useEffect, useMemo, useState } from 'react';
import { Brain, CalendarClock, Flame, Play, Target } from 'lucide-react';
import { ALL_CATEGORIES } from '../../engines/math/registry.ts';
import {
  categoryNeed,
  DEFAULT_SMART,
  materialize,
  normalizeConfig,
  planSmart,
  recentIds,
  type SmartConfig,
} from '../../learning/adaptive.ts';
import {
  DAILY_SIZE,
  dailyExercises,
  dailyStatus,
  dateKey,
  GOALS_ID,
  normalizeGoals,
  progress,
  type Goals,
} from '../../learning/daily.ts';
import { setLaunch } from '../../learning/launch.ts';
import { masteryOf } from '../../learning/mastery.ts';
import { dueEntries, queueCounts } from '../../learning/review.ts';
import { getItem, putItem } from '../../learning/store.ts';
import { Btn, Card, useT } from '../kit.tsx';
import { catName, reasonText, startPractice, useLearning } from '../learning.tsx';
import { reviewExercises } from '../../learning/adaptive.ts';

const ALL = ALL_CATEGORIES.map((c) => c.id);

export function TodayCard() {
  const t = useT();
  const data = useLearning();
  const [now] = useState(() => Date.now());
  const [goals, setGoals] = useState<Goals | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    void getItem<Partial<Goals>>(GOALS_ID).then((i) => setGoals(normalizeGoals(i?.data)));
  }, []);
  const saveGoals = (p: Partial<Goals>) => {
    const g = normalizeGoals({ ...goals, ...p });
    setGoals(g);
    void putItem({ id: GOALS_ID, kind: 'pref', updatedAt: Date.now(), data: g });
  };
  const today = dateKey(now);
  const derived = useMemo(() => {
    if (!data) return null;
    const counts = queueCounts(data.bank, now);
    const daily = dailyStatus(data.sessions, today);
    const prog = progress(data.sessions, now);
    const unfinished = data.sessions.find((s) => s.activity === 'math' && s.mode === 'test' && s.status === 'active');
    // recommendation: the category that needs practice most (weight, then lower accuracy, then registry order)
    const rec = ALL_CATEGORIES.map((c, i) => ({ c: c.id, i, need: categoryNeed(data.mastery, c.id) }))
      .map((x) => ({ ...x, acc: masteryOf(data.mastery, x.c).accuracy ?? 101 }))
      .sort((a, b) => b.need.weight - a.need.weight || a.acc - b.acc || a.i - b.i)[0];
    const recent = data.sessions.filter((s) => s.status !== 'abandoned').slice(0, 3);
    return { counts, daily, prog, unfinished, rec, recent };
  }, [data, now, today]);

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setNotice(null);
    try {
      await fn();
    } catch (e) {
      setNotice(String((e as Error).message ?? e));
    } finally {
      setBusy(null);
    }
  };
  const reviewDue = () =>
    run('review', async () => {
      const m = await reviewExercises(dueEntries(data!.bank, now), now);
      if (!m.exercises.length) throw new Error(t('review.noneLoaded'));
      startPractice(m.exercises, { kind: 'review', reasons: m.reasons });
    });
  const daily = () =>
    run('daily', async () => {
      const list = await dailyExercises(today);
      if (!list.length) throw new Error(t('smart.noneLoaded'));
      startPractice(list, {
        kind: 'daily',
        date: today,
        reasons: Object.fromEntries(list.map((e) => [e.id, { code: 'daily' as const }])),
      });
    });
  const smart = () =>
    run('smart', async () => {
      const stored = await getItem<Partial<SmartConfig>>('smart');
      const cfg = normalizeConfig(stored?.data ?? DEFAULT_SMART, ALL);
      const plan = planSmart(cfg, data!.bank, data!.mastery, ALL, today, now);
      const m = await materialize(plan, today, recentIds(data!.events, now));
      if (!m.exercises.length) throw new Error(t('smart.noneLoaded'));
      startPractice(m.exercises, { kind: 'smart', reasons: m.reasons });
    });
  const resume = (id: string) => {
    setLaunch({ activity: 'test', exercises: [], resume: id });
    location.hash = '#/math';
  };

  if (!data || !derived || !goals) return null;
  const { counts, prog, unfinished, rec, recent } = derived;
  const due = counts.overdue + counts.today;
  const minutes = Math.round(prog.weekMs / 60000);
  return (
    <section className="flex flex-col gap-3" aria-label={t('home.today')} data-testid="today">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="flex items-center gap-1.5 text-sm text-sub">
            <CalendarClock size={14} aria-hidden /> {t('home.reviews')}
          </p>
          <p className="text-2xl font-semibold" data-testid="home-due">
            {due}
          </p>
          <p className="text-xs text-sub">
            {counts.overdue ? t('home.overdue', { n: counts.overdue }) : t('home.reviewsTotal', { n: counts.active })}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Btn variant="primary" onClick={() => void reviewDue()} disabled={!due || !!busy} data-testid="home-review">
              <Play size={14} /> {t('home.reviewNow')}
            </Btn>
            <a href="#/review" className="focus-ring self-center text-sm underline">
              {t('nav.review')}
            </a>
          </div>
        </Card>
        <Card>
          <p className="flex items-center gap-1.5 text-sm text-sub">
            <Target size={14} aria-hidden /> {t('home.daily')}
          </p>
          <p className="font-semibold" data-testid="home-daily" data-state={derived.daily.state}>
            {derived.daily.state === 'done'
              ? t('home.dailyDone')
              : t('home.dailyProgress', { n: derived.daily.answered, total: DAILY_SIZE })}
          </p>
          <p className="text-xs text-sub">{t('home.dailyNote')}</p>
          <Btn className="mt-2" onClick={() => void daily()} disabled={!!busy} data-testid="home-daily-start">
            <Play size={14} />{' '}
            {t(
              derived.daily.state === 'notStarted'
                ? 'home.dailyStart'
                : derived.daily.state === 'done'
                  ? 'home.dailyAgain'
                  : 'home.dailyContinue',
            )}
          </Btn>
        </Card>
        <Card>
          <p className="flex items-center gap-1.5 text-sm text-sub">
            <Brain size={14} aria-hidden /> {t('home.recommended')}
          </p>
          <p className="font-semibold">{catName(t, rec.c)}</p>
          <p className="text-xs text-sub" data-testid="home-rec">
            {reasonText(t, rec.need.reason)}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Btn onClick={() => void smart()} disabled={!!busy} data-testid="home-smart">
              <Play size={14} /> {t('home.smartStart')}
            </Btn>
            <a href="#/smart" className="focus-ring self-center text-sm underline">
              {t('nav.smart')}
            </a>
          </div>
        </Card>
        <Card>
          {unfinished ? (
            <>
              <p className="text-sm text-sub">{t('home.continue')}</p>
              <p className="text-sm">
                {t('home.unfinishedTest', {
                  n: unfinished.items.length,
                  when: new Date(unfinished.startedAt).toLocaleString(t.lang === 'ar' ? 'ar' : 'en'),
                })}
              </p>
              <Btn className="mt-2" variant="primary" onClick={() => resume(unfinished.id)} data-testid="home-resume">
                <Play size={14} /> {t('home.resume')}
              </Btn>
            </>
          ) : (
            <>
              <p className="flex items-center gap-1.5 text-sm text-sub">
                <Flame size={14} aria-hidden /> {t('home.goals')}
              </p>
              {goals.enabled ? (
                <ul className="text-sm" data-testid="home-goals">
                  <li>{t('home.goalToday', { n: prog.questionsToday, g: goals.dailyQuestions })}</li>
                  <li>{t('home.goalWeek', { n: minutes, g: goals.weeklyMinutes })}</li>
                  {goals.streak && <li data-testid="home-streak">{t('home.streak', { n: prog.streak })}</li>}
                </ul>
              ) : (
                <p className="text-xs text-sub">{t('home.goalsOff')}</p>
              )}
              <Btn className="mt-2" variant="ghost" onClick={() => setEditing((x) => !x)} data-testid="home-goals-edit">
                {t('home.goalsEdit')}
              </Btn>
            </>
          )}
        </Card>
      </div>
      {editing && (
        <Card title={t('home.goals')}>
          <div className="flex flex-wrap items-end gap-3 text-sm">
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={goals.enabled}
                onChange={(e) => saveGoals({ enabled: e.target.checked })}
                data-testid="goals-enabled"
              />
              {t('home.goalsOn')}
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sub">{t('home.goalDaily')}</span>
              <input
                type="number"
                min={1}
                max={500}
                value={goals.dailyQuestions}
                onChange={(e) => saveGoals({ dailyQuestions: Number(e.target.value) })}
                className="focus-ring w-24 rounded-md border border-control bg-surface px-2 py-1.5"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sub">{t('home.goalWeekly')}</span>
              <input
                type="number"
                min={1}
                max={5000}
                value={goals.weeklyMinutes}
                onChange={(e) => saveGoals({ weeklyMinutes: Number(e.target.value) })}
                className="focus-ring w-24 rounded-md border border-control bg-surface px-2 py-1.5"
              />
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={goals.streak} onChange={(e) => saveGoals({ streak: e.target.checked })} />
              {t('home.streakOn')}
            </label>
          </div>
          <p className="mt-2 text-xs text-sub">{t('home.goalsNote')}</p>
        </Card>
      )}
      {busy && <p className="text-sm text-sub">{t('common.loading')}</p>}
      {notice && (
        <p className="text-sm text-sub" role="status">
          {notice}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="text-sub">{t('home.quick')}</span>
        {(['math', 'smart', 'sudoku', 'crosswords', 'wordsearch', 'logic'] as const).map((r) => (
          <a key={r} href={`#/${r}`} className="focus-ring underline">
            {t(`nav.${r === 'math' ? 'mathematics' : r}`)}
          </a>
        ))}
        {recent.length > 0 && (
          <a href="#/history" className="focus-ring ms-auto text-sub underline" data-testid="home-recent">
            {t('home.recent', {
              when: new Date(recent[0].updatedAt).toLocaleString(t.lang === 'ar' ? 'ar' : 'en'),
            })}
          </a>
        )}
      </div>
    </section>
  );
}
