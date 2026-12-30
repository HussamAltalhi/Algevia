// Algevia 4.0 Release T (A07): the concept map, drawn from the same prerequisite graph the validator checks. The list
// shows the same facts as text. #/concepts?c=<concept> puts one concept in the middle.
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { findPlace, loadIndex, loadReferences, useLoaded } from '../../learn/content.ts';
import { conceptMap, evidenceFor, layoutMap, prerequisitesOf, type ConceptMap } from '../../learn/graph.ts';
import type { DomainReference, LearnIndex, PubConcept } from '../../learn/types.ts';
import { Card, Field, Select, useT } from '../kit.tsx';
import { EmptyState, PageHeader, Tabs } from '../parts.tsx';
import { useHashValue } from '../useHashParam.ts';
import { BookmarkButton } from './BookmarkButton.tsx';
import { ContentNotes } from './ContentNotes.tsx';
import { Name, ReadingSelect, Show, useWords } from './names.tsx';
import { ConceptLine, EvidenceLabel, lessonHref, MissingNote, textLink, useRecords } from './shared.tsx';

const W = 168;
const H = 56;
const GAP_X = 20;
const GAP_Y = 48;
const ALL = 'all';
const SIZE = { node: W, lane: 12, gap: GAP_X };

function Drawing({
  m,
  ids,
  other,
  chosen,
  onChoose,
}: {
  m: ConceptMap<PubConcept>;
  ids: string[];
  /** prerequisites taught in another subject */
  other: ReadonlySet<string>;
  chosen: string | null;
  onChoose: (id: string) => void;
}) {
  const t = useT();
  const w = useWords();
  const { nodes, edges, ...map } = useMemo(() => layoutMap(m, ids, SIZE), [m, ids]);
  const width = map.width + 8;
  const height = map.layers * (H + GAP_Y) - GAP_Y + 8;
  const place = new Map(nodes.map((n) => [n.id, { x: 4 + n.x, y: 4 + n.layer * (H + GAP_Y) }]));
  const frame = useRef<HTMLDivElement>(null);
  // a map wider than its frame shows the chosen concept in the middle, unless it can be seen already
  useLayoutEffect(() => {
    const el = frame.current;
    const n = nodes.find((q) => q.id === chosen);
    if (!el || !n) return;
    const x = 4 + n.x;
    if (x < el.scrollLeft || x + W > el.scrollLeft + el.clientWidth) el.scrollLeft = x + (W - el.clientWidth) / 2;
  }, [chosen, nodes]);
  const near = chosen
    ? new Set([chosen, ...(m.get(chosen)?.requires ?? []), ...ids.filter((i) => m.get(i)?.requires.includes(chosen))])
    : null;
  return (
    <div
      ref={frame}
      className="focus-ring overflow-auto rounded-md border border-line"
      dir="ltr"
      tabIndex={0}
      role="group"
      aria-label={t('concepts.map')}
      data-testid="concept-map"
    >
      <div className="relative" style={{ width, height }}>
        <svg width={width} height={height} className="absolute inset-0" aria-hidden>
          <defs>
            <marker id="cm-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 0L8 4L0 8z" fill="currentColor" />
            </marker>
          </defs>
          {edges.map(({ from: a, to: b, via }) => {
            const p = place.get(a)!;
            const q = place.get(b)!;
            const on = !chosen || a === chosen || b === chosen;
            // from layer to layer: a curve between two rows, a straight piece through the lane of a row
            let d = `M${p.x + W / 2} ${p.y + H}`;
            [...via.map((x) => x + 4), q.x + W / 2].forEach((x2, i) => {
              const x1 = i ? via[i - 1] + 4 : p.x + W / 2;
              const y1 = p.y + H + i * (H + GAP_Y);
              const y2 = y1 + GAP_Y - (i === via.length ? 2 : 0);
              const bend = GAP_Y / 2;
              d += `C${x1} ${y1 + bend} ${x2} ${y2 - bend} ${x2} ${y2}${i < via.length ? `V${y2 + H}` : ''}`;
            });
            return (
              <path
                key={`${a}>${b}`}
                data-edge={`${a}>${b}`}
                d={d}
                fill="none"
                stroke="currentColor"
                strokeWidth={chosen && on ? 2 : 1.25}
                markerEnd="url(#cm-arrow)"
                className={on ? 'text-sub' : 'text-line'}
              />
            );
          })}
        </svg>
        {nodes.map((n) => {
          const c = m.get(n.id)!;
          const p = place.get(n.id)!;
          return (
            <button
              key={n.id}
              type="button"
              aria-pressed={chosen === n.id}
              onClick={() => onChoose(n.id)}
              data-concept={n.id}
              lang={t.lang}
              dir={t.lang === 'ar' ? 'rtl' : 'ltr'}
              style={{ left: p.x, top: p.y, width: W, height: H }}
              className={`focus-ring absolute flex items-center justify-center rounded-md border px-2 text-center text-xs leading-tight ${
                chosen === n.id
                  ? 'border-accent bg-accent font-semibold text-accent-ink'
                  : `${c.assumed ? 'border-dashed' : ''} border-control ${other.has(n.id) ? 'bg-muted' : 'bg-surface'} hover:border-accent ${near && !near.has(n.id) ? 'text-sub' : ''}`
              }`}
            >
              {w(c.name)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Concepts({ x, all }: { x: LearnIndex; all: DomainReference[] }) {
  const t = useT();
  const w = useWords();
  const records = useRecords();
  const wanted = useHashValue('c');
  const m = useMemo(() => conceptMap(all), [all]);
  const home = (id: string) => all.find((r) => r.concepts.some((c) => c.id === id))?.id;
  const subjectOf = (id: string) => {
    const lesson = m.get(id)?.lesson;
    return lesson ? findPlace(x, lesson)?.subject.id : undefined;
  };
  const subjects = (domain: string) =>
    x.domains.find((d) => d.id === domain)!.subjects.filter((s) => s.topics.some((q) => q.lessons.length));
  const [domain, setDomain] = useState(all[0]?.id ?? '');
  const [part, setPart] = useState<string | null>(null);
  const [view, setView] = useState<'map' | 'list'>('map');
  const here = (wanted && home(wanted)) || domain;
  // one subject at a time, unless the whole domain is asked for: a map of a hundred boxes shows nothing
  const asked = part === ALL || subjects(here).some((s) => s.id === part) ? part : null;
  const subject = asked ?? (wanted && subjectOf(wanted)) ?? subjects(here)[0]?.id ?? ALL;
  const { ids, other } = useMemo(() => {
    const taught = all.find((r) => r.id === here)?.concepts.map((c) => c.id) ?? [];
    const own = subject === ALL ? taught : taught.filter((id) => subjectOf(id) === subject);
    // what they need from elsewhere belongs to the picture: all of it for a domain, the direct needs for a subject
    const before = (
      subject === ALL ? prerequisitesOf(m, own).map((c) => c.id) : own.flatMap((id) => m.get(id)?.requires ?? [])
    ).filter((id, i, l) => !own.includes(id) && l.indexOf(id) === i);
    return { ids: [...before, ...own], other: new Set(before) };
  }, [all, m, here, subject]); // eslint-disable-line react-hooks/exhaustive-deps
  const c = wanted ? m.get(wanted) : undefined;
  const choose = (id: string) => {
    if (part !== ALL) setPart(null); // the map follows the concept into its own subject
    location.hash = `#/concepts?c=${id}`;
  };
  const next = c ? [...m.values()].filter((q) => q.requires.includes(c.id)) : [];
  const names = (list: PubConcept[]) =>
    list.map((q, i) => (
      <span key={q.id}>
        {i > 0 && (t.lang === 'ar' ? '، ' : ', ')}
        <a href={`#/concepts?c=${q.id}`} className={textLink}>
          {w(q.name)}
        </a>
      </span>
    ));
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        {all.length > 1 && (
          <Field label={t('learn.domain')}>
            <Select
              value={here}
              data-testid="concepts-domain"
              onChange={(e) => {
                setDomain(e.target.value);
                setPart(null);
                location.hash = '#/concepts';
              }}
            >
              {all.map((r) => (
                <option key={r.id} value={r.id}>
                  {w(x.domains.find((d) => d.id === r.id)!.title)}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label={t('learn.subject')} className="me-auto">
          <Select
            value={subject}
            data-testid="concepts-subject"
            onChange={(e) => {
              setDomain(here);
              setPart(e.target.value);
              location.hash = '#/concepts';
            }}
          >
            {subjects(here).map((s) => (
              <option key={s.id} value={s.id}>
                {w(s.title)}
              </option>
            ))}
            <option value={ALL}>{t('learn.subject.all')}</option>
          </Select>
        </Field>
        <Tabs
          label={t('nav.concepts')}
          testId="concepts-view"
          value={view}
          onChange={setView}
          items={[
            { id: 'map', label: t('concepts.map') },
            { id: 'list', label: t('concepts.list') },
          ]}
        />
      </div>
      {c && (
        <Card
          title={<Name b={c.name} />}
          actions={
            <span className="flex items-center gap-1">
              <BookmarkButton of={{ type: 'concept', id: c.id, title: c.name }} />
              <ContentNotes of={{ type: 'concept', id: c.id, title: c.name }} />
            </span>
          }
        >
          <div className="flex flex-col gap-2 text-sm" data-testid="concept" data-id={c.id}>
            {records && <EvidenceLabel e={evidenceFor(c, records)} />}
            <p>
              <span className="text-sub">{t('concepts.needs')}</span>{' '}
              {c.requires.length ? names(c.requires.flatMap((r) => m.get(r) ?? [])) : t('concepts.nothing')}
            </p>
            {next.length > 0 && (
              <p>
                <span className="text-sub">{t('concepts.leads')}</span> {names(next)}
              </p>
            )}
            {c.lesson && (
              <a href={lessonHref(c.lesson)} className={`${textLink} w-fit`} data-testid="concept-lesson">
                {t('concepts.lesson')}
              </a>
            )}
          </div>
        </Card>
      )}
      {!ids.length ? (
        <EmptyState>{t('learn.nothing')}</EmptyState>
      ) : view === 'map' ? (
        <>
          <Drawing m={m} ids={ids} other={other} chosen={c?.id ?? null} onChoose={choose} />
          <p className="text-sm text-sub">{t('concepts.legend')}</p>
        </>
      ) : (
        <Card>
          <ul className="flex flex-col divide-y divide-line" data-testid="concept-list">
            {ids.map((id) => {
              const q = m.get(id)!;
              return (
                <li key={id} className="flex flex-col gap-1 py-2 text-sm" data-item={id}>
                  <ConceptLine c={q} records={records} />
                  <span>
                    <span className="text-sub">{t('concepts.needs')}</span>{' '}
                    {q.requires.some((r) => ids.includes(r))
                      ? names(q.requires.flatMap((r) => (ids.includes(r) ? (m.get(r) ?? []) : [])))
                      : t('concepts.nothing')}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );
}

export default function ConceptsPage() {
  const t = useT();
  const got = useLoaded('refs', () => Promise.all([loadIndex(), loadReferences()]).then(([x, r]) => ({ x, ...r })));
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="concepts" title={t('nav.concepts')} actions={<ReadingSelect />} />
      <Show of={got}>
        {({ x, all, missing }) => (
          <>
            {/* names and prerequisites are all that the map needs (learn/content.ts, loadReferences) */}
            <MissingNote x={x} missing={missing.filter((id) => !all.some((r) => r.id === id))} />
            {all.some((r) => r.concepts.length) && <Concepts x={x} all={all.filter((r) => r.concepts.length)} />}
          </>
        )}
      </Show>
    </div>
  );
}
