// Algevia 3.0 Release B (D-63): Performance Dashboard 2.0 — learning insights under the FB-08 metrics: the mastery
// map, the Mistake Bank workload and retention, confidence calibration and test results by kind
// (docs/ASSESSMENT.md §16). The period filter applies to calibration, tests and retention; the mastery map and the
// workload describe the present.
import { TableFrame } from '../parts.tsx';
import { useMemo, useState } from 'react';
import { calibration } from '../../learning/tests.ts';
import { masteryMap, reviewInsight, testBreakdown } from '../../learning/insights.ts';
import { sessionMatches, type Filters } from '../../learning/metrics.ts';
import { Card, useT } from '../kit.tsx';
import { catName, MASTERY_CLS, useLearning } from '../learning.tsx';
import { Stat } from './MathAssess.tsx';

const pct = (v: number | null) => (v === null ? '—' : `${v}%`);

export function LearningInsights({ filters }: { filters: Filters }) {
  const t = useT();
  const data = useLearning();
  const [all, setAll] = useState(false);
  const view = useMemo(() => {
    if (!data) return null;
    const inPeriod = data.sessions.filter((s) => sessionMatches(s, filters));
    return {
      map: masteryMap(data.sessions),
      review: reviewInsight(data.bank, filters.from ?? 0),
      calib: calibration(inPeriod),
      tests: testBreakdown(inPeriod),
    };
  }, [data, filters]);
  if (!view) return null;
  const { map, review, calib, tests } = view;
  // a category nobody has answered yet says nothing: its row is shown on request
  const rows = all ? map : map.filter((r) => r.cells.some((c) => c.n));
  return (
    <section className="flex flex-col gap-4" data-testid="insights">
      <h2 className="text-lg font-semibold">{t('ins.title')}</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={t('ins.review')}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" data-testid="ins-review">
            <Stat label={t('review.overdue')} value={String(review.overdue)} />
            <Stat label={t('review.today')} value={String(review.today)} />
            <Stat label={t('review.upcoming')} value={String(review.upcoming)} />
            <Stat label={t('review.status.mastered')} value={String(review.mastered)} />
            <Stat label={t('ins.reviewsDone')} value={String(review.reviews)} />
            <Stat label={t('ins.retention')} value={pct(review.retention)} testId="ins-retention" />
          </div>
          <p className="mt-2 text-xs text-sub">{t('ins.retentionNote')}</p>
        </Card>
        <Card title={t('ins.calibration')}>
          <TableFrame label={t('ins.calibration')}>
            <table className="w-full text-sm" data-testid="ins-calibration">
              <thead className="text-xs text-sub">
                <tr>
                  <th className="py-1 text-start font-normal">{t('ins.confidence')}</th>
                  <th className="py-1 text-end font-normal">{t('ins.answers')}</th>
                  <th className="py-1 text-end font-normal">{t('assess.outcome.correct')}</th>
                  <th className="py-1 text-end font-normal">{t('perf.accuracy')}</th>
                </tr>
              </thead>
              <tbody>
                {calib.map((r) => (
                  <tr key={r.confidence} className="border-t border-line" data-testid={`calib-${r.confidence}`}>
                    <td className="py-1">{t(`conf.${r.confidence}`)}</td>
                    <td className="py-1 text-end tabular-nums">{r.n}</td>
                    <td className="py-1 text-end tabular-nums">{r.correct}</td>
                    <td className="py-1 text-end tabular-nums" dir="ltr">
                      {pct(r.percent)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableFrame>
          <p className="mt-2 text-xs text-sub">{t('ins.calibrationNote')}</p>
        </Card>
      </div>
      <Card title={t('ins.tests')}>
        {tests.length === 0 ? (
          <p className="text-sm text-sub">{t('ins.noTests')}</p>
        ) : (
          <TableFrame label={t('ins.tests')}>
            <table className="w-full text-sm" data-testid="ins-tests">
              <thead className="text-xs text-sub">
                <tr>
                  <th className="py-1 text-start font-normal">{t('test.kind')}</th>
                  <th className="py-1 text-start font-normal">{t('test.timeLimit')}</th>
                  <th className="py-1 text-end font-normal">{t('perf.testsCompleted')}</th>
                  <th className="py-1 text-end font-normal">{t('perf.averageScore')}</th>
                  <th className="py-1 text-end font-normal">{t('test.perMinute')}</th>
                  <th className="py-1 text-end font-normal">{t('ins.timeUp')}</th>
                </tr>
              </thead>
              <tbody>
                {tests.map((r) => (
                  <tr key={`${r.kind}|${r.timed}`} className="border-t border-line">
                    <td className="py-1">{t(`test.kind.${r.kind}`)}</td>
                    <td className="py-1">{t(r.timed ? 'ins.timed' : 'test.untimed')}</td>
                    <td className="py-1 text-end tabular-nums">{r.tests}</td>
                    <td className="py-1 text-end tabular-nums" dir="ltr">
                      {pct(r.meanPercent)}
                    </td>
                    <td className="py-1 text-end tabular-nums" dir="ltr">
                      {r.perMinute ?? '—'}
                    </td>
                    <td className="py-1 text-end tabular-nums">{r.timeUp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableFrame>
        )}
        <p className="mt-2 text-xs text-sub">{t('ins.testsNote')}</p>
      </Card>
      <Card title={t('ins.map')}>
        <label className="mb-2 inline-flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} data-testid="ins-map-all" />
          {t('dash.showAll', { n: map.length })}
        </label>
        <TableFrame label={t('ins.map')}>
          <table className="w-full min-w-[28rem] text-xs" data-testid="ins-map">
            <thead className="text-sub">
              <tr>
                <th className="py-1 text-start font-normal">{t('test.diag.category')}</th>
                {[1, 2, 3, 4, 5].map((l) => (
                  <th key={l} className="py-1 text-center font-normal" dir="ltr">{`L${l}`}</th>
                ))}
                <th className="py-1 text-start font-normal">{t('ins.overall')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.category} className="border-t border-line" data-testid="ins-map-row">
                  <td className="py-1">{catName(t, row.category)}</td>
                  {row.cells.map((c) => (
                    <td
                      key={c.level}
                      className={`py-1 text-center tabular-nums ${MASTERY_CLS[c.mastery]}`}
                      title={t(`mastery.${c.mastery}`)}
                      aria-label={`L${c.level}: ${t(`mastery.${c.mastery}`)}${c.n ? `, ${c.percent}% (${c.n})` : ''}`}
                      data-level={c.mastery}
                      dir="ltr"
                    >
                      {c.n ? `${c.percent}%` : '·'}
                    </td>
                  ))}
                  <td className={`py-1 ${MASTERY_CLS[row.overall]}`}>{t(`mastery.${row.overall}`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
        <p className="mt-2 text-xs text-sub">{t('ins.mapNote')}</p>
      </Card>
    </section>
  );
}
