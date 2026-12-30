// FB-08 (owner feedback, D-62): Performance Dashboard — real results from this device's learning history (and the
// owner's synced history when cloud sync is on). Distinct from the library Dashboard, which describes the corpus.
import '../../i18n/personal.strings.ts';
import { PUZZLE_KINDS } from '../../learning/types.ts';
import { LOGIC_KINDS } from '../../engines/logic/common.ts';

import { Suspense, useMemo, useState } from 'react';
import { ALL_CATEGORIES } from '../../engines/catalog.ts';
import {
  ALL_FILTERS,
  computeMetrics,
  dayOf,
  lastDays,
  MIN_EVIDENCE,
  STRONG_PERCENT,
  type Bucket,
  type Filters,
} from '../../learning/metrics.ts';
import { useSessions } from '../../learning/store.ts';
import { dirOf } from '../i18n.ts';
import { Card, Field, Select, useT } from '../kit.tsx';
import { ChartFrame, EmptyState, Loading, PageHeader, TableFrame, Tabs } from '../parts.tsx';
import { useHashValue } from '../useHashParam.ts';
import { Stat, fmtDuration } from './MathAssess.tsx';
import { LearningInsights } from './Insights.tsx';
import { ProgressReport } from './Progress.tsx';
import { later } from '../later.ts';

/** Logic puzzles (Release F) get a row once one has been played; the three original kinds always have one. */
const LOGIC: readonly string[] = LOGIC_KINDS;

type Period = 'all' | '7' | '30' | 'custom';
const DAY = 86_400_000;
const toInput = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const fromInput = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
};

export function useHistoryFilters() {
  const [period, setPeriod] = useState<Period>('all');
  const [from, setFrom] = useState(() => toInput(Date.now() - 29 * DAY));
  const [to, setTo] = useState(() => toInput(Date.now()));
  const [rest, setRest] = useState<Omit<Filters, 'from' | 'to'>>(ALL_FILTERS);
  const filters: Filters = useMemo(() => {
    if (period === 'all') return { ...rest, from: null, to: null };
    if (period === 'custom') return { ...rest, from: fromInput(from), to: fromInput(to) + DAY };
    return { ...rest, ...lastDays(Number(period)) };
  }, [period, from, to, rest]);
  return { period, setPeriod, from, setFrom, to, setTo, rest, setRest, filters };
}

export function FilterBar({
  f,
  showLanguage = true,
}: {
  f: ReturnType<typeof useHistoryFilters>;
  showLanguage?: boolean;
}) {
  const t = useT();
  const catName = (id: string) => {
    const c = ALL_CATEGORIES.find((x) => x.id === id);
    return c ? (t.lang === 'ar' ? c.nameAr : c.nameEn) : id;
  };
  const set = (p: Partial<Omit<Filters, 'from' | 'to'>>) => f.setRest((r) => ({ ...r, ...p }));
  const dateInput = 'focus-ring rounded-md border border-control bg-surface px-2 py-1.5 text-sm';
  return (
    <div className="flex flex-wrap items-end gap-3" data-testid="filters">
      <Field label={t('perf.period')}>
        <Select value={f.period} onChange={(e) => f.setPeriod(e.target.value as Period)} data-testid="filter-period">
          <option value="all">{t('perf.period.all')}</option>
          <option value="7">{t('perf.period.7')}</option>
          <option value="30">{t('perf.period.30')}</option>
          <option value="custom">{t('perf.period.custom')}</option>
        </Select>
      </Field>
      {f.period === 'custom' && (
        <>
          <Field label={t('perf.from')}>
            <input
              type="date"
              value={f.from}
              onChange={(e) => e.target.value && f.setFrom(e.target.value)}
              className={dateInput}
            />
          </Field>
          <Field label={t('perf.to')}>
            <input
              type="date"
              value={f.to}
              onChange={(e) => e.target.value && f.setTo(e.target.value)}
              className={dateInput}
            />
          </Field>
        </>
      )}
      <Field label={t('perf.activity')}>
        <Select
          value={f.rest.activity}
          onChange={(e) => set({ activity: e.target.value as Filters['activity'] })}
          data-testid="filter-activity"
        >
          <option value="all">{t('common.all')}</option>
          <option value="math">{t('perf.activity.exercises')}</option>
          <option value="sudoku">{t('nav.sudoku')}</option>
          <option value="crossword">{t('nav.crosswords')}</option>
          <option value="wordsearch">{t('nav.wordsearch')}</option>
          {LOGIC_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`logic.kind.${k}`)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t('perf.mode')}>
        <Select value={f.rest.mode} onChange={(e) => set({ mode: e.target.value as Filters['mode'] })}>
          <option value="all">{t('common.all')}</option>
          <option value="practice">{t('assess.activity.practice')}</option>
          <option value="test">{t('assess.activity.test')}</option>
          <option value="play">{t('perf.mode.play')}</option>
        </Select>
      </Field>
      <Field label={t('perf.domain')}>
        <Select
          value={f.rest.domain ?? 'all'}
          onChange={(e) =>
            set({ domain: e.target.value === 'all' ? undefined : (e.target.value as 'math' | 'cs'), category: 'all' })
          }
          data-testid="filter-domain"
        >
          <option value="all">{t('common.all')}</option>
          <option value="math">{t('perf.activity.math')}</option>
          <option value="cs">{t('nav.cs')}</option>
        </Select>
      </Field>
      <Field label={t('common.category')}>
        <Select value={f.rest.category} onChange={(e) => set({ category: e.target.value })}>
          <option value="all">{t('common.all')}</option>
          {ALL_CATEGORIES.filter((c) => !f.rest.domain || /^CS\d/.test(c.id) === (f.rest.domain === 'cs')).map((c) => (
            <option key={c.id} value={c.id}>{`${c.id} · ${catName(c.id)}`}</option>
          ))}
        </Select>
      </Field>
      <Field label={t('common.difficulty')}>
        <Select
          value={String(f.rest.difficulty)}
          onChange={(e) => set({ difficulty: e.target.value === 'all' ? 'all' : Number(e.target.value) })}
        >
          <option value="all">{t('common.all')}</option>
          {[1, 2, 3, 4, 5].map((l) => (
            <option key={l} value={l}>{`L${l} · ${t(`level.${l}`)}`}</option>
          ))}
        </Select>
      </Field>
      {showLanguage && (
        <Field label={t('perf.language')}>
          <Select value={f.rest.language} onChange={(e) => set({ language: e.target.value as Filters['language'] })}>
            <option value="all">{t('common.all')}</option>
            <option value="ar">العربية</option>
            <option value="en">English</option>
          </Select>
        </Field>
      )}
    </div>
  );
}

/** Single-series horizontal bars (accuracy 0–100 %), with the counts as text and a hover title; the table below
 * each chart is its text alternative. */
function Bars({ rows, label }: { rows: { name: string; b: Bucket }[]; label: string }) {
  const t = useT();
  if (!rows.length) return <p className="text-sm text-sub">{t('perf.noData')}</p>;
  return (
    <TableFrame label={label}>
      <table className="w-full text-sm" aria-label={label}>
        <thead className="text-xs text-sub">
          <tr>
            <th className="py-1 text-start font-normal">{t('perf.col.group')}</th>
            <th className="py-1 text-start font-normal">{t('perf.accuracy')}</th>
            <th className="py-1 text-end font-normal">{t('perf.col.counts')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ name, b }) => (
            <tr key={b.key} title={`${name}: ${b.correct}/${b.answered} (${b.accuracy ?? 0}%)`}>
              <td className="py-1 pe-2">{name}</td>
              <td className="w-1/4 py-1 sm:w-2/5">
                <div className="h-3 w-full rounded-sm bg-muted" aria-hidden="true">
                  <div className="h-3 rounded-e-[4px] bg-accent" style={{ width: `${b.accuracy ?? 0}%` }} />
                </div>
              </td>
              <td className="py-1 ps-2 text-end whitespace-nowrap tabular-nums" dir="ltr">
                {`${b.accuracy ?? 0}% · ${b.correct}/${b.answered}`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableFrame>
  );
}

/** Answered questions per day (column height) — single series; each column has a hover title and the day's
 * accuracy; the last 60 days with activity at most. */
function Timeline({ days }: { days: { day: number; answered: number; correct: number; accuracy: number | null }[] }) {
  const t = useT();
  const shown = days.slice(-60);
  if (!shown.length) return <p className="text-sm text-sub">{t('perf.noData')}</p>;
  const max = Math.max(...shown.map((d) => d.answered), 1);
  const W = Math.max(shown.length * 14, 120);
  const H = 96;
  const fmt = (ms: number) =>
    new Date(ms).toLocaleDateString(t.lang === 'ar' ? 'ar' : 'en', { month: 'short', day: 'numeric' });
  return (
    <ChartFrame
      label={t('perf.overTime')}
      table={() => ({
        head: [t('perf.col.day'), t('perf.answered'), t('perf.accuracy')],
        rows: shown.map((d) => [fmt(d.day), d.answered, d.accuracy === null ? '—' : `${d.accuracy}%`]),
      })}
    >
      <div className="overflow-x-auto" dir="ltr">
        <svg width={W} height={H + 18} role="img" aria-label={t('perf.overTime')} className="text-accent">
          <line x1={0} x2={W} y1={H} y2={H} className="stroke-line" strokeWidth={1} />
          {shown.map((d, i) => {
            const h = Math.max(2, (d.answered / max) * (H - 6));
            return (
              <g key={d.day}>
                <title>{`${fmt(d.day)}: ${d.answered} · ${d.accuracy ?? 0}%`}</title>
                <rect x={i * 14 + 3} y={H - h} width={8} height={h + 4} rx={4} fill="currentColor" />
                <rect x={i * 14} y={0} width={14} height={H} fill="transparent" />
              </g>
            );
          })}
          <text x={0} y={H + 14} className="fill-current text-[11px] text-sub">
            {fmt(shown[0].day)}
          </text>
          {shown.length > 1 && (
            <text x={W} y={H + 14} textAnchor="end" className="fill-current text-[11px] text-sub">
              {fmt(shown[shown.length - 1].day)}
            </text>
          )}
        </svg>
      </div>
    </ChartFrame>
  );
}

const KnowledgeView = later(() => import('./PerfKnowledge.tsx'));
const ReportView = later(() => import('./PerfReport.tsx'));
const AchievementsView = later(() => import('./PerfAchievements.tsx'));
const VIEWS = ['overview', 'knowledge', 'report', 'achievements'] as const;
type View = (typeof VIEWS)[number];

/** Release X (D-87): the overview stays as it was; three more views answer other questions. */
export default function PerformancePage() {
  const t = useT();
  const at = useHashValue('v') as View | null;
  const view: View = at && VIEWS.includes(at) ? at : 'overview';
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="performance" title={t('nav.performance')} intro={t('perf.intro')} />
      <Tabs
        label={t('pv.views')}
        testId="performance-view"
        value={view}
        onChange={(v) => void (location.hash = v === 'overview' ? '#/performance' : `#/performance?v=${v}`)}
        items={VIEWS.map((id) => ({ id, label: t(`pv.${id}`) }))}
      />
      <Suspense fallback={<Loading lines={6} />}>
        {view === 'overview' && <Overview />}
        {view === 'knowledge' && <KnowledgeView />}
        {view === 'report' && <ReportView />}
        {view === 'achievements' && <AchievementsView />}
      </Suspense>
    </div>
  );
}

function Overview() {
  const t = useT();
  const sessions = useSessions();
  const f = useHistoryFilters();
  const m = useMemo(() => (sessions ? computeMetrics(sessions, f.filters) : null), [sessions, f.filters]);
  // Release K (D-73): mathematics and Computer Science are counted apart (CS is never mathematics)
  const mm = useMemo(
    () => (sessions ? computeMetrics(sessions, { ...f.filters, domain: 'math' }) : null),
    [sessions, f.filters],
  );
  const mc = useMemo(
    () => (sessions ? computeMetrics(sessions, { ...f.filters, domain: 'cs' }) : null),
    [sessions, f.filters],
  );
  const catName = (id: string) => {
    const c = ALL_CATEGORIES.find((x) => x.id === id);
    return c ? `${c.id} · ${t.lang === 'ar' ? c.nameAr : c.nameEn}` : id;
  };
  const pct = (v: number | null) => (v === null ? '—' : `${v}%`);
  const rated = (b: Bucket) => (
    <li key={b.key}>
      <bdi dir={dirOf(t.lang, catName(b.key))}>{catName(b.key)}</bdi>
      {' — '}
      <bdi dir="ltr">{pct(b.accuracy)}</bdi>
    </li>
  );

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <FilterBar f={f} />
      </Card>
      {!m ? (
        <Loading lines={4} />
      ) : m.sessions === 0 ? (
        <EmptyState testId="perf-empty" action={{ href: '#/smart', label: t('nav.smart') }}>
          {t('perf.empty')}
        </EmptyState>
      ) : (
        <>
          {f.filters.domain !== 'cs' && (
            <>
              <Card title={t('perf.math')}>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" data-testid="perf-stats">
                  <Stat label={t('perf.attempts')} value={String(mm!.attempts)} testId="perf-attempts" />
                  <Stat label={t('perf.answered')} value={String(mm!.answered)} testId="perf-answered" />
                  <Stat label={t('perf.uniqueSolved')} value={String(mm!.uniqueSolved)} testId="perf-unique" />
                  <Stat label={t('assess.outcome.correct')} value={String(mm!.correct)} testId="perf-correct" />
                  <Stat label={t('assess.outcome.incorrect')} value={String(mm!.incorrect)} testId="perf-incorrect" />
                  <Stat
                    label={t('assess.outcome.unanswered')}
                    value={String(mm!.unanswered)}
                    testId="perf-unanswered"
                  />
                  <Stat label={t('perf.accuracy')} value={pct(mm!.accuracy)} testId="perf-accuracy" />
                  <Stat label={t('perf.testsCompleted')} value={String(mm!.testsCompleted)} testId="perf-tests" />
                  <Stat label={t('perf.averageScore')} value={pct(mm!.averageScore)} testId="perf-average" />
                  <Stat label={t('perf.bestScore')} value={pct(mm!.bestScore)} testId="perf-best" />
                  <Stat label={t('perf.studyTime')} value={fmtDuration(mm!.mathMs)} testId="perf-time" />
                  <Stat
                    label={t('perf.timePerQuestion')}
                    value={mm!.msPerQuestion === null ? '—' : fmtDuration(mm!.msPerQuestion)}
                  />
                  <Stat
                    label={t('perf.assisted')}
                    value={`${mm!.assisted} / ${mm!.assisted + mm!.unassisted}`}
                    testId="perf-assisted"
                  />
                  <Stat label={t('perf.correctedAfterRetry')} value={String(mm!.correctedAfterRetry)} />
                </div>
                <p className="mt-2 text-xs text-sub">{t('perf.definitions')}</p>
              </Card>
            </>
          )}
          {mc && mc.questions > 0 && f.filters.domain !== 'math' && (
            <Card title={t('nav.cs')}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" data-testid="perf-cs-stats">
                <Stat label={t('perf.attempts')} value={String(mc.attempts)} />
                <Stat label={t('perf.answered')} value={String(mc.answered)} testId="perf-cs-answered" />
                <Stat label={t('perf.uniqueSolved')} value={String(mc.uniqueSolved)} />
                <Stat label={t('assess.outcome.correct')} value={String(mc.correct)} testId="perf-cs-correct" />
                <Stat label={t('assess.outcome.incorrect')} value={String(mc.incorrect)} />
                <Stat label={t('assess.outcome.unanswered')} value={String(mc.unanswered)} />
                <Stat label={t('perf.accuracy')} value={pct(mc.accuracy)} />
                <Stat label={t('perf.testsCompleted')} value={String(mc.testsCompleted)} />
                <Stat label={t('perf.averageScore')} value={pct(mc.averageScore)} />
                <Stat label={t('perf.studyTime')} value={fmtDuration(mc.mathMs)} testId="perf-cs-time" />
                <Stat
                  label={t('perf.timePerQuestion')}
                  value={mc.msPerQuestion === null ? '—' : fmtDuration(mc.msPerQuestion)}
                />
              </div>
              <p className="mt-2 text-xs text-sub">{t('perf.csApart')}</p>
            </Card>
          )}
          <ProgressReport sessions={sessions!} filters={f.filters} />
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title={t('perf.byCategory')}>
              <Bars label={t('perf.byCategory')} rows={m.byCategory.map((b) => ({ name: catName(b.key), b }))} />
            </Card>
            <Card title={t('perf.byDifficulty')}>
              <Bars
                label={t('perf.byDifficulty')}
                rows={m.byDifficulty.map((b) => ({ name: `L${b.key} · ${t(`level.${b.key}`)}`, b }))}
              />
            </Card>
            <Card title={t('perf.overTime')}>
              <Timeline days={m.byDay} />
              <p className="mt-1 text-xs text-sub">{t('perf.overTimeNote')}</p>
            </Card>
            <Card title={t('perf.strengths')}>
              {m.strongest.length + m.needsPractice.length === 0 ? (
                <p className="text-sm text-sub">{t('perf.notEnough', { n: MIN_EVIDENCE })}</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <h3 className="mb-1 text-sm font-semibold">{t('perf.strongest')}</h3>
                    <ul className="text-sm" data-testid="perf-strongest">
                      {m.strongest.length ? m.strongest.map(rated) : <li className="text-sub">—</li>}
                    </ul>
                  </div>
                  <div>
                    <h3 className="mb-1 text-sm font-semibold">{t('perf.needsPractice')}</h3>
                    <ul className="text-sm" data-testid="perf-weakest">
                      {m.needsPractice.length ? m.needsPractice.map(rated) : <li className="text-sub">—</li>}
                    </ul>
                  </div>
                  <p className="text-xs text-sub sm:col-span-2">
                    {t('perf.strengthsNote', { n: MIN_EVIDENCE, p: STRONG_PERCENT })}
                  </p>
                </div>
              )}
            </Card>
          </div>
          <LearningInsights filters={f.filters} />
          <Card title={t('perf.puzzles')}>
            <TableFrame label={t('perf.puzzles')}>
              <table className="w-full text-sm" data-testid="perf-puzzles">
                <thead className="text-xs text-sub">
                  <tr>
                    <th className="py-1 text-start font-normal">{t('perf.col.puzzle')}</th>
                    <th className="py-1 text-end font-normal">{t('perf.played')}</th>
                    <th className="py-1 text-end font-normal">{t('perf.completed')}</th>
                    <th className="py-1 text-end font-normal">{t('perf.completionRate')}</th>
                    <th className="py-1 text-end font-normal">{t('perf.avgProgress')}</th>
                    <th className="py-1 text-end font-normal">{t('perf.assisted')}</th>
                  </tr>
                </thead>
                <tbody>
                  {PUZZLE_KINDS.filter((k) => !LOGIC.includes(k) || m.puzzles[k].played > 0).map((k) => {
                    const p = m.puzzles[k];
                    return (
                      <tr key={k}>
                        <td className="py-1">
                          {k === 'sudoku' || k === 'crossword' || k === 'wordsearch'
                            ? t(k === 'sudoku' ? 'nav.sudoku' : k === 'crossword' ? 'nav.crosswords' : 'nav.wordsearch')
                            : t(`logic.kind.${k}`)}
                        </td>
                        <td className="py-1 text-end tabular-nums">{p.played}</td>
                        <td className="py-1 text-end tabular-nums">{p.completed}</td>
                        <td className="py-1 text-end tabular-nums" dir="ltr">
                          {p.played ? `${Math.round((p.completed / p.played) * 1000) / 10}%` : '—'}
                        </td>
                        <td className="py-1 text-end tabular-nums" dir="ltr">
                          {pct(p.avgPercent)}
                        </td>
                        <td className="py-1 text-end tabular-nums">{p.assisted}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableFrame>
            {m.mental.answered > 0 && (
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm" data-testid="perf-mental">
                <span className="font-semibold">{t('logic.kind.mental')}</span>
                <span>
                  {t('perf.col.counts')}:{' '}
                  <bdi dir="ltr" className="tabular-nums">
                    {`${m.mental.correct} / ${m.mental.answered}`}
                  </bdi>
                </span>
                <span>
                  {t('perf.accuracy')}: <bdi dir="ltr">{pct(m.mental.accuracy)}</bdi>
                </span>
                <span>
                  {t('perf.mental.time')}: {t('perf.mental.seconds', { n: (m.mental.msPerAnswer! / 1000).toFixed(1) })}
                </span>
              </p>
            )}
            <p className="mt-2 text-xs text-sub">{t('perf.puzzleNote')}</p>
          </Card>
        </>
      )}
    </div>
  );
}

export { dayOf };
