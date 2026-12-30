// Algevia 3.5 Release N (D-76): Performance Dashboard 3.0 — the sections added under the FB-08 metrics and the
// Release B insights: accuracy split, trends by day/week/month, learning calendar, study time, coverage, personal
// records and test history (learning/progress.ts has every definition and denominator). Charts are small inline SVG
// and CSS, single series, each with a text or table equivalent; nothing is fetched, so everything works offline.
import { TableFrame } from '../parts.tsx';
import { useMemo, useState } from 'react';
import { parseMental } from '../../engines/logic/mental.ts';
import { ALL_CATEGORIES } from '../../engines/catalog.ts';
import type { Filters } from '../../learning/metrics.ts';
import {
  MIN_RATE,
  accuracySplit,
  answeredRecords,
  coverage,
  learningCalendar,
  matchedSessions,
  periodSeries,
  personalRecords,
  studySplit,
  testTrend,
  type Grain,
  type Rate,
} from '../../learning/progress.ts';
import type { LearningSession } from '../../learning/types.ts';
import { Card, Field, Select, useT } from '../kit.tsx';
import { levelName, puzzleName } from '../sessionname.ts';
import { Stat, fmtDuration } from './MathAssess.tsx';

const num = (v: number) => v.toLocaleString('en');

export function ProgressReport({ sessions, filters }: { sessions: LearningSession[]; filters: Filters }) {
  const t = useT();
  const [grain, setGrain] = useState<Grain>('week');
  const matched = useMemo(() => matchedSessions(sessions, filters), [sessions, filters]);
  const recs = useMemo(() => answeredRecords(matched, filters), [matched, filters]);
  const split = useMemo(() => accuracySplit(recs), [recs]);
  const series = useMemo(() => periodSeries(matched, recs, grain).slice(-12), [matched, recs, grain]);
  const calendar = useMemo(() => learningCalendar(matched, recs), [matched, recs]);
  const study = useMemo(() => studySplit(matched), [matched]);
  const cover = useMemo(() => coverage(recs, ALL_CATEGORIES), [recs]);
  const records = useMemo(() => personalRecords(matched, recs), [matched, recs]);
  const tests = useMemo(() => testTrend(matched).slice(-15).reverse(), [matched]);
  const locale = t.lang === 'ar' ? 'ar' : 'en';
  const date = (ms: number, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) =>
    new Date(ms).toLocaleDateString(locale, o);
  const periodLabel = (ms: number) =>
    grain === 'month'
      ? date(ms, { month: 'long', year: 'numeric' })
      : grain === 'week'
        ? t('prog.weekOf', { d: date(ms) })
        : date(ms);
  const rateText = (r: Rate) => (r.pct === null ? `— (${r.correct}/${r.n})` : `${r.pct}% (${r.correct}/${r.n})`);
  const catName = (id: string) => {
    const c = ALL_CATEGORIES.find((x) => x.id === id);
    return c ? `${c.id} · ${t.lang === 'ar' ? c.nameAr : c.nameEn}` : id;
  };
  /** the options of a round of mental arithmetic; times are compared only within them */
  const roundText = (options: string) => {
    const o = parseMental(options);
    const ops = `\u2066${o.ops.map((x) => ({ '+': '+', '-': '−', '*': '×', '/': '÷' })[x]).join(' ')}\u2069`;
    return t('prog.rec.round', { n: o.count, ops }) + (o.limit ? ` · ${t('prog.rec.limit', { n: o.limit })}` : '');
  };
  const studyTotal = study.math + study.cs + study.puzzles;

  return (
    <>
      <Card title={t('prog.split')}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="prog-split">
          <Stat label={t('prog.firstAttempt')} value={rateText(split.firstAttempt)} testId="prog-first" />
          <Stat label={t('prog.final')} value={rateText(split.final)} testId="prog-final" />
          <Stat label={t('prog.independent')} value={rateText(split.independent)} testId="prog-independent" />
          <Stat label={t('prog.assistedAcc')} value={rateText(split.assisted)} testId="prog-assisted" />
        </div>
        <p className="mt-2 text-xs text-sub">{t('prog.splitNote', { n: MIN_RATE })}</p>
      </Card>

      <Card title={t('prog.trends')}>
        <div className="mb-2 flex flex-wrap items-end gap-3">
          <Field label={t('prog.grain')}>
            <Select value={grain} onChange={(e) => setGrain(e.target.value as Grain)} data-testid="prog-grain">
              <option value="day">{t('prog.grain.day')}</option>
              <option value="week">{t('prog.grain.week')}</option>
              <option value="month">{t('prog.grain.month')}</option>
            </Select>
          </Field>
        </div>
        {series.length === 0 ? (
          <p className="text-sm text-sub">{t('perf.noData')}</p>
        ) : (
          <TableFrame label={t('prog.trends')}>
            <table className="w-full min-w-[34rem] text-sm" data-testid="prog-trends">
              <caption className="sr-only">{t('prog.trends')}</caption>
              <thead className="text-xs text-sub">
                <tr>
                  <th className="py-1 text-start font-normal">{t('prog.col.period')}</th>
                  <th className="py-1 text-end font-normal">{t('perf.answered')}</th>
                  <th className="w-1/4 py-1 ps-4 text-start font-normal">{t('perf.accuracy')}</th>
                  <th className="py-1 text-end font-normal">{t('prog.col.answerTime')}</th>
                  <th className="py-1 text-end font-normal">{t('prog.col.meanLevel')}</th>
                  <th className="py-1 text-end font-normal">{t('perf.studyTime')}</th>
                </tr>
              </thead>
              <tbody>
                {series.map((r) => (
                  <tr key={r.start} className="border-t border-line">
                    <td className="py-1 pe-2">{periodLabel(r.start)}</td>
                    <td className="py-1 text-end tabular-nums">{num(r.answered)}</td>
                    <td className="py-1 ps-4">
                      <div className="flex items-center gap-2">
                        <div className="h-2.5 w-full rounded-sm bg-muted" aria-hidden="true">
                          {r.accuracy.pct !== null && (
                            <div className="h-2.5 rounded-e-[4px] bg-accent" style={{ width: `${r.accuracy.pct}%` }} />
                          )}
                        </div>
                        <span className="shrink-0 tabular-nums" dir="ltr">
                          {r.accuracy.pct === null ? '—' : `${r.accuracy.pct}%`}
                        </span>
                      </div>
                    </td>
                    <td className="py-1 text-end tabular-nums">
                      {r.msPerAnswer === null ? '—' : fmtDuration(r.msPerAnswer)}
                    </td>
                    <td className="py-1 text-end tabular-nums" dir="ltr">
                      {r.meanLevel === null ? '—' : `L${r.meanLevel}`}
                    </td>
                    <td className="py-1 text-end tabular-nums">{fmtDuration(r.studyMs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableFrame>
        )}
        <p className="mt-2 text-xs text-sub">{t('prog.trendsNote', { n: MIN_RATE })}</p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Card title={t('prog.calendar')}>
          <Calendar days={calendar} />
        </Card>
        <Card title={t('prog.studySplit')}>
          {studyTotal === 0 ? (
            <p className="text-sm text-sub">{t('perf.noData')}</p>
          ) : (
            <dl className="flex flex-col gap-1.5 text-sm" data-testid="prog-study">
              {(
                [
                  ['perf.activity.math', study.math],
                  ['nav.cs', study.cs],
                  ['perf.puzzles', study.puzzles],
                  ['prog.mode.practice', study.byMode.practice],
                  ['prog.mode.test', study.byMode.test],
                  ['prog.mode.play', study.byMode.play],
                ] as const
              ).map(([k, ms], i) => (
                <div key={k} className={`grid grid-cols-[8rem_1fr_auto] items-center gap-2 ${i === 3 ? 'mt-2' : ''}`}>
                  <dt>{t(k)}</dt>
                  <div className="h-2.5 rounded-sm bg-muted" aria-hidden="true">
                    <div
                      className="h-2.5 rounded-e-[4px] bg-accent"
                      style={{ width: `${Math.round((ms / studyTotal) * 100)}%` }}
                    />
                  </div>
                  <dd className="tabular-nums">{`${fmtDuration(ms)} · ${Math.round((ms / studyTotal) * 100)}%`}</dd>
                </div>
              ))}
            </dl>
          )}
        </Card>

        <Card title={t('prog.coverage')}>
          <div className="flex flex-col gap-3 text-sm" data-testid="prog-coverage">
            {cover.map((c) => (
              <div key={c.domain}>
                <p className="font-semibold">
                  {t(c.domain === 'math' ? 'perf.activity.math' : 'nav.cs')}
                  {': '}
                  <span className="tabular-nums" dir="ltr">{`${c.practised} / ${c.total}`}</span>
                </p>
                {Object.keys(c.levels).length > 0 && (
                  <ul className="mt-1 flex flex-col gap-0.5 text-xs">
                    {Object.entries(c.levels).map(([id, lv]) => (
                      <li key={id}>
                        {catName(id)}
                        {' — '}
                        <span dir="ltr">{lv.map((l) => `L${l}`).join(' ')}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {c.unpractised.length > 0 && (
                  <details className="mt-1 text-xs">
                    <summary className="cursor-pointer text-sub">
                      {t('prog.unpractised', { n: c.unpractised.length })}
                    </summary>
                    <p className="mt-1">{c.unpractised.map(catName).join(' · ')}</p>
                  </details>
                )}
              </div>
            ))}
          </div>
        </Card>

        <Card title={t('prog.records')}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm" data-testid="prog-records">
            <dt className="text-sub">{t('prog.rec.bestTest')}</dt>
            <dd>
              {records.bestTest
                ? `${records.bestTest.pct}% · ${t('prog.questions', { n: records.bestTest.questions })} · ${date(records.bestTest.at)}`
                : '—'}
            </dd>
            <dt className="text-sub">{t('prog.rec.bestDay')}</dt>
            <dd>{records.bestDay ? `${records.bestDay.answered} · ${date(records.bestDay.day)}` : '—'}</dd>
            <dt className="text-sub">{t('prog.rec.streak')}</dt>
            <dd>{t('prog.days', { n: records.longestStreak, c: records.currentStreak })}</dd>
            <dt className="text-sub">{t('prog.rec.run')}</dt>
            <dd className="tabular-nums">{records.longestRun}</dd>
          </dl>
          {records.fastest.length > 0 && (
            <>
              <h3 className="mt-3 mb-1 text-sm font-semibold">{t('prog.rec.fastest')}</h3>
              <ul className="text-sm" data-testid="prog-fastest">
                {records.fastest.map((f) => (
                  <li key={f.key}>
                    {[puzzleName(t, f.kind), levelName(t, f.kind, f.level), f.options && roundText(f.options)]
                      .filter(Boolean)
                      .join(' · ')}
                    {` — ${fmtDuration(f.ms)} · ${date(f.at)}`}
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="mt-2 text-xs text-sub">{t('prog.recordsNote')}</p>
        </Card>
      </div>

      <Card title={t('prog.tests')}>
        {tests.length === 0 ? (
          <p className="text-sm text-sub">{t('prog.noTests')}</p>
        ) : (
          <TableFrame label={t('prog.tests')}>
            <table className="w-full min-w-[30rem] text-sm" data-testid="prog-tests">
              <caption className="sr-only">{t('prog.tests')}</caption>
              <thead className="text-xs text-sub">
                <tr>
                  <th className="py-1 text-start font-normal">{t('prog.col.date')}</th>
                  <th className="py-1 text-start font-normal">{t('prog.col.kind')}</th>
                  <th className="py-1 text-end font-normal">{t('prog.col.questions')}</th>
                  <th className="py-1 text-end font-normal">{t('prog.col.score')}</th>
                  <th className="py-1 text-end font-normal">{t('prog.col.change')}</th>
                  <th className="py-1 text-end font-normal">{t('prog.col.time')}</th>
                </tr>
              </thead>
              <tbody>
                {tests.map((p) => (
                  <tr key={p.id} className="border-t border-line">
                    <td className="py-1 pe-2">{date(p.at)}</td>
                    <td className="py-1">{`${t(`test.kind.${p.kind}`)}${p.timed ? ` · ${t('prog.timed')}` : ''}`}</td>
                    <td className="py-1 text-end tabular-nums">{p.questions}</td>
                    <td className="py-1 text-end tabular-nums" dir="ltr">{`${p.pct}%`}</td>
                    <td className="py-1 text-end tabular-nums" dir="ltr">
                      {p.delta === null ? '—' : `${p.delta > 0 ? '+' : ''}${p.delta}`}
                    </td>
                    <td className="py-1 text-end tabular-nums">{fmtDuration(p.activeMs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableFrame>
        )}
        <p className="mt-2 text-xs text-sub">{t('prog.testsNote')}</p>
      </Card>
    </>
  );
}

/** Where the calendar is wider than the page it opens at the newest weeks. */
const toNewest = (el: HTMLDivElement | null) => {
  if (el) el.scrollLeft = el.scrollWidth;
};
/** 26 weeks × 7 days, Monday at the top; cell shade by study time (four steps), each cell titled with its values. */
function Calendar({ days }: { days: ReturnType<typeof learningCalendar> }) {
  const t = useT();
  const max = Math.max(...days.map((d) => d.studyMs), 1);
  const activeDays = days.filter((d) => d.studyMs > 0).length;
  const step = (ms: number) => (ms <= 0 ? 0 : Math.min(4, Math.ceil((ms / max) * 4)));
  const OPACITY = ['', 'opacity-25', 'opacity-50', 'opacity-75', 'opacity-100'];
  const weeks = days.length / 7;
  const fmt = (ms: number) =>
    new Date(ms).toLocaleDateString(t.lang === 'ar' ? 'ar' : 'en', { day: 'numeric', month: 'short' });
  return (
    <div>
      <div className="max-w-full overflow-x-auto" dir="ltr" ref={toNewest}>
        <div
          className="grid w-max grid-flow-col gap-[3px]"
          style={{ gridTemplateRows: 'repeat(7, 0.75rem)', gridTemplateColumns: `repeat(${weeks}, 0.75rem)` }}
          role="img"
          aria-label={t('prog.calendarSummary', { n: activeDays, w: weeks })}
          data-testid="prog-calendar"
        >
          {days.map((d) => (
            <div
              key={d.day}
              title={`${fmt(d.day)}: ${fmtDuration(d.studyMs)} · ${t('prog.answeredN', { n: d.answered })}`}
              className={`rounded-[3px] ${d.studyMs > 0 ? `bg-accent ${OPACITY[step(d.studyMs)]}` : 'bg-muted'}`}
              data-active={d.studyMs > 0 || undefined}
            />
          ))}
        </div>
      </div>
      <p className="mt-2 text-xs text-sub">{t('prog.calendarSummary', { n: activeDays, w: weeks })}</p>
    </div>
  );
}
