// Algevia 4.0 Release X (D07, D-87): the screens an exam adds to the test runner (MathAssess.tsx): the instructions before
// the start, the break and the results per section. Which section is open is decided by src/learning/exam.ts alone.
import '../../i18n/exam.strings.ts';
import { examMinutes, sectionResults } from '../../learning/exam.ts';
import type { ExamSpec, LearningSession, TestConfig } from '../../learning/types.ts';
import { Btn, Card, useT } from '../kit.tsx';
import { TableFrame } from '../parts.tsx';

type T = ReturnType<typeof useT>;
export const sectionName = (t: T, e: ExamSpec, i: number) => e.sections[i].title || t('exam.section', { n: i + 1 });
export const levelName = (t: T, level: number | 'mixed') =>
  level === 'mixed' ? t('tests.level.mixed') : `${t('common.level')} ${level}`;

/** A configuration whose exam cannot be run with these questions becomes an ordinary test. */
export function examParts(
  config: TestConfig,
  counts: readonly number[] | undefined,
  questions: number,
): { config: TestConfig; counts: number[] | null } {
  const { exam, ...plain } = config;
  if (!exam) return { config, counts: null };
  const fits =
    Array.isArray(exam.sections) &&
    counts?.length === exam.sections.length &&
    counts.every((n) => n > 0) &&
    counts.reduce((a, b) => a + b, 0) === questions;
  return fits ? { config, counts: [...counts] } : { config: plain, counts: null };
}

export function ExamIntro({ exam, counts, onStart }: { exam: ExamSpec; counts: number[]; onStart: () => void }) {
  const t = useT();
  const minutes = examMinutes(exam);
  const n = counts.reduce((a, b) => a + b, 0);
  const asked = exam.sections.reduce((a, s) => a + s.quantity, 0);
  return (
    <Card title={exam.title || t('exam.tab.exam')} arrive>
      <div className="flex flex-col gap-4" data-testid="exam-intro">
        {exam.instructions && <p className="max-w-prose whitespace-pre-line">{exam.instructions}</p>}
        <TableFrame label={t('exam.build')}>
          <table className="w-full text-sm">
            <thead className="text-xs text-sub">
              <tr>
                <th className="py-1 text-start font-normal">{t('exam.section.title')}</th>
                <th className="py-1 text-start font-normal">{t('common.level')}</th>
                <th className="py-1 text-end font-normal">{t('tests.quantity')}</th>
                <th className="py-1 text-end font-normal">{t('test.timeLimit')}</th>
              </tr>
            </thead>
            <tbody>
              {exam.sections.map((s, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="py-1">{sectionName(t, exam, i)}</td>
                  <td className="py-1">{levelName(t, s.level)}</td>
                  <td className="py-1 text-end tabular-nums">{counts[i]}</td>
                  <td className="py-1 text-end tabular-nums">
                    {s.minutes ? t('test.minutes', { n: s.minutes }) : t('test.untimed')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
        <ul className="flex list-disc flex-col gap-1 ps-5 text-sm">
          <li>{t('exam.total', { n, time: minutes ? t('test.minutes', { n: minutes }) : t('exam.untimed') })}</li>
          {n < asked && <li>{t('exam.fewer', { n, q: asked })}</li>}
          <li>{t(`exam.review.${exam.review}`)}</li>
          {exam.sections.length > 1 && (
            <li>
              {t('exam.break')}: {exam.breakMin ? t('test.minutes', { n: exam.breakMin }) : t('exam.break.none')}
            </li>
          )}
          <li>{t(exam.sections.some((s) => s.minutes) ? 'exam.ready' : 'exam.ready.untimed')}</li>
        </ul>
        <Btn variant="primary" className="w-fit" onClick={onStart} data-testid="exam-begin">
          {t('exam.begin')}
        </Btn>
      </div>
    </Card>
  );
}

export function ExamBreak({ left, onSkip }: { left: string; onSkip: () => void }) {
  const t = useT();
  return (
    <Card title={t('exam.onBreak')} arrive>
      <div className="flex flex-col gap-3" data-testid="exam-break">
        <p role="timer">{t('exam.onBreak.note', { time: left })}</p>
        <Btn variant="primary" className="w-fit" onClick={onSkip} data-testid="exam-skip-break">
          {t('exam.skipBreak')}
        </Btn>
      </div>
    </Card>
  );
}

/** One row per section, with the outcomes and the denominator of the score above it. */
export function SectionTable({ s }: { s: LearningSession }) {
  const t = useT();
  const rows = sectionResults(s);
  if (!rows.length) return null;
  return (
    <TableFrame label={t('exam.sections')}>
      <table className="mt-3 w-full text-sm" data-testid="exam-sections">
        <caption className="pb-1 text-start text-xs text-sub">{t('exam.sections')}</caption>
        <thead className="text-xs text-sub">
          <tr>
            <th className="py-1 text-start font-normal">{t('exam.section.title')}</th>
            <th className="py-1 text-end font-normal">{t('assess.outcome.correct')}</th>
            <th className="py-1 text-end font-normal">{t('assess.outcome.incorrect')}</th>
            <th className="py-1 text-end font-normal">{t('assess.outcome.unanswered')}</th>
            <th className="py-1 text-end font-normal">{t('assess.score')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-line" data-testid="exam-section-row">
              <td className="py-1">{sectionName(t, s.config!.exam!, i)}</td>
              <td className="py-1 text-end tabular-nums">{r.correct}</td>
              <td className="py-1 text-end tabular-nums">{r.incorrect}</td>
              <td className="py-1 text-end tabular-nums">{r.unanswered}</td>
              <td className="py-1 text-end tabular-nums" dir="ltr">
                {`${r.correct}/${r.assessable}${r.percent === null ? '' : ` · ${r.percent}%`}`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableFrame>
  );
}
