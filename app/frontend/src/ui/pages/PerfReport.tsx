// Algevia 4.0 Release X (D05, D-87): the learning report of a period beside the one before it (docs/ASSESSMENT.md §31).
// Screen, Markdown and JSON show the same rows of src/learning/report.ts; the file is made on this device.
import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { download } from '../../data/io.ts';
import { conceptMap } from '../../learn/graph.ts';
import type { DomainReference } from '../../learn/types.ts';
import { dateKey } from '../../learning/daily.ts';
import { dayOf } from '../../learning/metrics.ts';
import {
  learningReport,
  reportJson,
  reportMarkdown,
  type LearningReport,
  type ReportWords,
  type SectionKey,
  type Value,
} from '../../learning/report.ts';
import { addDays } from '../../learning/review.ts';
import { useKnowledge } from '../knowledge.ts';
import { Btn, Card, Field, Select, useT } from '../kit.tsx';
import { useWords } from '../learn/content.tsx';
import { useReferences } from '../learn/world.tsx';
import { catName, fmtDay } from '../learning.tsx';
import { EmptyState, Loading, TableFrame } from '../parts.tsx';
import { fmtDuration } from './MathAssess.tsx';

const DAYS = [7, 30, 90, 365];
const isEmpty = (v: Value) => (v.k === 'time' ? !v.ms : v.k === 'count' ? !v.v : !v.n);

/** Number and percentage stay together; a mean with its number of tests may wrap. */
const Shown = ({ v, text }: { v: Value; text: string }) => (
  <bdi className={v.k === 'score' ? '' : 'whitespace-nowrap'}>{text}</bdi>
);

function useReportWords(r: LearningReport | null, all: DomainReference[] | null): ReportWords {
  const t = useT();
  const say = useWords();
  const names = useMemo(() => new Map((all ?? []).flatMap((d) => d.concepts).map((c) => [c.id, c.name])), [all]);
  const value = (v: Value): string => {
    if (v.k === 'time') return fmtDuration(v.ms);
    if (v.k === 'count') return String(v.v);
    if (v.k === 'score') return v.pct === null ? '—' : t('rep.mean', { pct: v.pct, n: v.n });
    return v.n ? `${v.correct}/${v.n}${v.pct === null ? '' : ` · ${v.pct}%`}` : '—';
  };
  const day = (ms: number) => fmtDay(t, ms);
  return {
    title: `Algevia: ${t('rep.title')}`,
    period: r
      ? t('rep.range', {
          a: day(r.from),
          b: day(addDays(r.to, -1)),
          c: day(r.previousFrom),
          d: day(addDays(r.from, -1)),
        })
      : '',
    head: [t('rep.measure'), t('rep.now'), t('rep.before')],
    section: (k) => t(`rep.s.${k}`),
    row: (_, k) => t(`rep.r.${k}`),
    note: (k: SectionKey) => t(`rep.n.${k === 'math' || k === 'cs' ? 'exercises' : k}`),
    value,
    changes: {
      title: t('rep.changes'),
      category: (id) => catName(t, id),
      concept: (id) => (names.has(id) ? say(names.get(id)!) : id),
      none: t('rep.changes.none'),
    },
    level: (l) => t(`st.${l}`),
    arrow: t.lang === 'ar' ? '←' : '→',
  };
}

export default function ReportView() {
  const t = useT();
  const k = useKnowledge();
  const refs = useReferences();
  const [days, setDays] = useState(30);
  const [now] = useState(() => Date.now());
  // without every domain the concepts would be incomplete, so they are left out and the page says so
  const all = refs.state === 'ready' && !refs.value.missing.length ? refs.value.all : null;
  const map = useMemo(() => all && conceptMap(all), [all]);
  const waiting = !k || refs.state === 'loading';
  const r = useMemo(
    () =>
      waiting
        ? null
        : learningReport({
            sessions: k.sessions,
            bank: k.bank,
            lessons: k.lessons,
            cards: k.cards,
            answers: k.answers,
            map,
            from: addDays(dayOf(now), 1 - days),
            days,
            now,
          }),
    [waiting, k, map, days, now],
  );
  const words = useReportWords(r, all);
  if (!r) return <Loading lines={6} />;
  const name = `algevia-report-${dateKey(r.from)}-${dateKey(addDays(r.to, -1))}`;
  const empty = r.sections.every((s) => s.rows.every((x) => isEmpty(x.now) && isEmpty(x.before)));
  const changes = [
    ...r.categories.map((c) => ({ ...c, name: words.changes.category(c.id) })),
    ...(r.concepts ?? []).map((c) => ({ ...c, name: words.changes.concept(c.id) })),
  ];
  return (
    <>
      <Card title={t('rep.title')}>
        <div className="flex flex-wrap items-end gap-3">
          <Field label={t('rep.period')}>
            <Select value={days} onChange={(e) => setDays(Number(e.target.value))} data-testid="report-days">
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {t(d <= 10 ? 'rep.days.few' : 'rep.days', { n: d })}
                </option>
              ))}
            </Select>
          </Field>
          <Btn
            onClick={() => download(`${name}.md`, reportMarkdown(r, words), 'text/markdown')}
            data-testid="report-markdown"
          >
            <Download size={14} aria-hidden /> {t('rep.markdown')}
          </Btn>
          <Btn onClick={() => download(`${name}.json`, reportJson(r))} data-testid="report-json">
            <Download size={14} aria-hidden /> {t('rep.json')}
          </Btn>
        </div>
        <p className="mt-3 text-sm text-sub">{words.period}</p>
      </Card>
      {empty ? (
        <EmptyState testId="report-empty">{t('rep.empty')}</EmptyState>
      ) : (
        <>
          {r.sections.map((s) => (
            <Card key={s.key} title={words.section(s.key)}>
              <TableFrame label={words.section(s.key)}>
                <table className="w-full text-sm" data-testid={`report-${s.key}`}>
                  <thead className="text-xs text-sub">
                    <tr>
                      {words.head.map((h, i) => (
                        <th key={h} scope="col" className={`py-1 font-normal ${i ? 'w-[27%] text-end' : 'text-start'}`}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {s.rows.map((x) => (
                      <tr key={x.key} className="border-t border-line" data-row={x.key}>
                        <th scope="row" className="py-1 pe-3 text-start font-normal">
                          {words.row(s.key, x.key)}
                        </th>
                        <td className="py-1 text-end tabular-nums">
                          <Shown v={x.now} text={words.value(x.now)} />
                        </td>
                        <td className="py-1 ps-3 text-end tabular-nums text-sub">
                          <Shown v={x.before} text={words.value(x.before)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableFrame>
              <p className="mt-2 text-sm text-sub">{words.note(s.key)}</p>
            </Card>
          ))}
          <Card title={t('rep.changes')}>
            {changes.length ? (
              <ul className="flex flex-col gap-1 text-sm" data-testid="report-changes">
                {changes.map((c) => (
                  <li key={c.id} data-id={c.id}>
                    {`${c.name}: ${words.level(c.from)} ${words.arrow} ${words.level(c.to)}`}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sub">{t('rep.changes.none')}</p>
            )}
            {!r.concepts && <p className="mt-2 text-sm text-sub">{t('rep.changes.noLessons')}</p>}
          </Card>
        </>
      )}
    </>
  );
}
