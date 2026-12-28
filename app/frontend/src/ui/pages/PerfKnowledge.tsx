// Algevia 4.0 Release X (D04, D06, D-87): the Performance view of what is known, concept by concept (docs/ASSESSMENT.md
// §24–§26, §31). Every row names its evidence; reading has a column of its own and is never counted as shown.
import { useMemo, useState, type ReactNode } from 'react';
import { allPlaces } from '../../learn/places.ts';
import { shown, STATUSES, type ConceptState } from '../../learning/concepts.ts';
import { dayOf } from '../../learning/metrics.ts';
import { practiceFor, WEAK_QUESTIONS } from '../../learning/nextsteps.ts';
import { pathProgress } from '../../learning/pathprogress.ts';
import { addDays, reviewCompletion } from '../../learning/review.ts';
import { missedConcepts, weaknesses, type Weakness } from '../../learning/weakness.ts';
import { isFinished } from '../knowledge.ts';
import { Btn, Card, Field, Select, useT } from '../kit.tsx';
import { useWords } from '../learn/content.tsx';
import { lessonHref, linkButton, textLink } from '../learn/shared.tsx';
import {
  ConceptLink,
  openPractice,
  pathSteps,
  PracticeButton,
  practiceReason,
  StatusLabel,
  World,
  type WorldData,
} from '../learn/world.tsx';
import { fmtDay } from '../learning.tsx';
import { Pager, TableFrame } from '../parts.tsx';

const th = 'py-1 pe-3 font-normal';
const Head = ({ cols }: { cols: [string, boolean][] }) => (
  <thead className="text-xs text-sub">
    <tr>
      {cols.map(([label, end]) => (
        <th key={label} scope="col" className={`${th} ${end ? 'text-end' : 'text-start'}`}>
          {label}
        </th>
      ))}
    </tr>
  </thead>
);

// ------------------------------------------------------------------ weak areas

function WeakRow({ c, w, first }: { c: Weakness; w: WorldData; first: boolean }) {
  const t = useT();
  const say = useWords();
  const concept = w.map.get(c.id)!;
  const practice = practiceFor(concept.tests!, w.k.mastery, WEAK_QUESTIONS);
  const reason = practiceReason({ why: { code: 'weak', correct: c.correct, n: c.n }, practice });
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2 py-3 first:pt-0" data-testid="weak" data-concept={c.id}>
      <div className="flex min-w-0 flex-1 basis-60 flex-col gap-0.5">
        <span className="font-medium">
          <ConceptLink id={c.id} w={w} />
        </span>
        <span className="text-sm" data-testid="weak-evidence">
          {t('pv.weak.evidence', {
            c: c.correct,
            n: c.n,
            d: c.lastAt === null ? '—' : fmtDay(t, c.lastAt),
            levels: c.levels.join(', '),
          })}
        </span>
        {c.openMistakes > 0 && (
          <a href="#/review" className={`${textLink} w-fit text-sm`}>
            {t('pv.weak.mistakes', { n: c.openMistakes })}
          </a>
        )}
        {c.gaps.length > 0 && (
          <span className="flex flex-wrap items-baseline gap-x-3 text-sm text-sub">
            {t('pv.weak.gaps')}
            {c.gaps.map((g) => (
              <span key={g.id} className="inline-flex flex-wrap items-baseline gap-x-1">
                <ConceptLink id={g.id} w={w} /> <StatusLabel s={g.status} />
              </span>
            ))}
          </span>
        )}
        {c.root !== c.id && (
          <span className="text-sm font-medium" data-testid="weak-root">
            {t('pv.weak.root', { name: say(w.map.get(c.root)!.name) })}
          </span>
        )}
      </div>
      <PracticeButton
        start={() => openPractice([{ ...practice, reason }], w.k, w.now)}
        label={t('pv.weak.practise')}
        name={say(concept.name)}
        primary={first}
        testId="weak-practise"
      />
    </li>
  );
}
function Weak({ w }: { w: WorldData }) {
  const t = useT();
  const list = useMemo(() => weaknesses(w.map, w.states, w.k.bank), [w]);
  const missed = useMemo(() => missedConcepts(w.map, w.states), [w]);
  const lessons = [...new Set(missed.map((id) => w.map.get(id)!.lesson!))];
  const say = useWords();
  const title = new Map(allPlaces(w.x).map((p) => [p.entry.id, p.entry.title]));
  return (
    <>
      <Card title={t('pv.weak')}>
        {list.length ? (
          <ul className="flex flex-col divide-y divide-line">
            {list.map((c, i) => (
              <WeakRow key={c.id} c={c} w={w} first={i === 0} />
            ))}
          </ul>
        ) : (
          <p className="text-sub" data-testid="weak-none">
            {t('pv.weak.none')}
          </p>
        )}
      </Card>
      {lessons.length > 0 && (
        <Card title={t('pv.missed')}>
          <p className="mb-2 text-sm text-sub">{t('pv.missed.note')}</p>
          <ul className="flex flex-col gap-1.5" data-testid="missed">
            {lessons.map((l) => (
              <li key={l}>
                <a href={`${lessonHref(l)}&at=checks`} className={textLink}>
                  {say(title.get(l)!)}
                </a>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

// ------------------------------------------------------------------ subjects

const GROUPS = ['shown', 'weak', 'little', 'read', 'none'] as const;
type Group = (typeof GROUPS)[number];
/** Each concept stands in exactly one column. */
export function groupOf(s: ConceptState): Group {
  if (shown(s)) return 'shown';
  if (s.status === 'developing' || s.status === 'missed') return 'weak';
  if (s.status === 'insufficient' || s.status === 'checked') return 'little';
  return s.status === 'read' ? 'read' : 'none';
}
function Subjects({ w }: { w: WorldData }) {
  const t = useT();
  const say = useWords();
  const [every, setEvery] = useState(false);
  const all = useMemo(() => {
    const subject = new Map(allPlaces(w.x).map((p) => [p.entry.id, p.subject]));
    const out = new Map<string, { title: string; n: Record<Group, number> }>();
    for (const c of w.map.values()) {
      const s = c.lesson && subject.get(c.lesson);
      if (!s) continue;
      const row = out.get(s.id) ?? { title: say(s.title), n: { shown: 0, weak: 0, little: 0, read: 0, none: 0 } };
      row.n[groupOf(w.states.get(c.id)!)]++;
      out.set(s.id, row);
    }
    return [...out].map(([id, r]) => ({ id, ...r, total: GROUPS.reduce((n, g) => n + r.n[g], 0) }));
  }, [w, say]);
  const recorded = all.filter((r) => r.n.none < r.total);
  const rows = every ? all : recorded;
  return (
    <Card title={t('pv.topics')}>
      {rows.length > 0 ? (
        <TableFrame label={t('pv.topics')}>
          <table className="w-full min-w-[34rem] text-sm" data-testid="subjects">
            <Head
              cols={[
                [t('pv.col.subject'), false],
                [t('pv.col.total'), true],
                ...GROUPS.map((g): [string, boolean] => [t(`pv.col.${g}`), true]),
              ]}
            />
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-line" data-subject={r.id}>
                  <th scope="row" className="py-1 pe-3 text-start font-normal">
                    <a href={`#/learn?s=${r.id}`} className={textLink}>
                      {r.title}
                    </a>
                  </th>
                  <td className="py-1 pe-3 text-end tabular-nums">{r.total}</td>
                  {GROUPS.map((g) => (
                    <td key={g} className={`py-1 pe-3 text-end tabular-nums ${r.n[g] ? '' : 'text-sub'}`}>
                      {r.n[g]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
      ) : (
        <p className="text-sub">{t('pv.topics.none')}</p>
      )}
      {recorded.length < all.length && (
        <Btn
          variant="ghost"
          className="-ms-2.5 mt-1"
          onClick={() => setEvery(!every)}
          aria-expanded={every}
          data-testid="subjects-all"
        >
          {every ? t('pv.topics.fewer') : t('pv.topics.all', { n: all.length })}
        </Btn>
      )}
      {rows.length > 0 && <p className="mt-2 text-sm text-sub">{t('pv.topics.note')}</p>}
    </Card>
  );
}

// ------------------------------------------------------------------ every concept

const PAGE = 25;
function Concepts({ w }: { w: WorldData }) {
  const t = useT();
  const [filter, setFilter] = useState('recorded');
  const [page, setPage] = useState(0);
  const silent = (s: ConceptState) => s.status === 'none' || s.status === 'assumed';
  const list = [...w.states.values()]
    .filter((s) => (filter === 'all' ? true : filter === 'recorded' ? !silent(s) : s.status === filter))
    .sort((a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status));
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  return (
    <Card title={t('pv.concepts')}>
      <Field label={t('pv.concepts.filter')} className="mb-3 w-fit">
        <Select
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setPage(0);
          }}
          data-testid="concept-filter"
        >
          <option value="recorded">{t('pv.concepts.recorded')}</option>
          <option value="all">{t('common.all')}</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`st.${s}`)}
            </option>
          ))}
        </Select>
      </Field>
      {list.length ? (
        <>
          <TableFrame label={t('pv.concepts')}>
            <table className="w-full min-w-[34rem] text-sm">
              <Head
                cols={[
                  [t('pv.col.concept'), false],
                  [t('pv.col.status'), false],
                  [t('pv.col.exercises'), false],
                  [t('pv.col.checks'), false],
                ]}
              />
              <tbody>
                {list.slice(page * PAGE, (page + 1) * PAGE).map((s) => (
                  <tr key={s.id} className="border-t border-line" data-testid="concept" data-concept={s.id}>
                    <th scope="row" className="py-1 pe-3 text-start font-normal">
                      <ConceptLink id={s.id} w={w} />
                    </th>
                    <td className="py-1 pe-3">
                      <StatusLabel s={s.status} />
                    </td>
                    <td className="py-1 pe-3 tabular-nums">
                      {s.exercises?.n ? t('st.answers', { c: s.exercises.correct, n: s.exercises.n }) : '—'}
                    </td>
                    <td className="py-1 pe-3 tabular-nums">
                      {s.checks ? t('st.answers', { c: s.checks.right, n: s.checks.asked }) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableFrame>
          <Pager page={page} pages={pages} onPage={setPage} className="mt-3" />
        </>
      ) : (
        <p className="text-sub">{t('learn.nothing')}</p>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ paths, diagnostics, reviews

function Paths({ w }: { w: WorldData }) {
  const t = useT();
  const say = useWords();
  const rows = w.x.paths
    .map((p) => ({ p, r: pathProgress(p.lessons, w.map, w.states, isFinished(w.k)) }))
    .filter(({ r }) => r.finished > 0 || r.shown > 0);
  return (
    <Card title={t('pv.paths')}>
      {rows.length ? (
        <TableFrame label={t('pv.paths')}>
          <table className="w-full text-sm" data-testid="path-progress">
            <Head
              cols={[
                [t('pv.col.path'), false],
                [t('pv.col.finished'), true],
                [t('pv.col.conceptsShown'), true],
              ]}
            />
            <tbody>
              {rows.map(({ p, r }) => (
                <tr key={p.id} className="border-t border-line">
                  <th scope="row" className="py-1 pe-3 text-start font-normal">
                    <a href={`#/paths?p=${p.id}`} className={textLink}>
                      {say(p.title)}
                    </a>
                  </th>
                  <td className="py-1 pe-3 text-end tabular-nums" dir="ltr">{`${r.finished}/${r.lessons}`}</td>
                  <td className="py-1 pe-3 text-end tabular-nums" dir="ltr">{`${r.shown}/${r.concepts}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
      ) : (
        <p className="text-sub">{t('pv.paths.none')}</p>
      )}
    </Card>
  );
}
function Diagnostics({ w }: { w: WorldData }) {
  const t = useT();
  const say = useWords();
  const asked = new Set([
    ...w.k.runs.map((r) => r.path),
    ...w.k.sessions.flatMap((s) => (s.status === 'completed' && s.config?.path ? [s.config.path] : [])),
  ]);
  const rows = w.x.paths
    .filter((p) => asked.has(p.id))
    .map((p) => {
      const { place } = pathSteps(p, w);
      const n = (k: string) => place.filter((q) => q.placement === k).length;
      const at = Math.max(...place.map((q) => q.at ?? 0));
      return { p, at, k: n('known'), pl: n('partly'), s: n('start'), u: n('unanswered') + n('notAsked') };
    })
    // answers to questions the path no longer asks say nothing about it
    .filter((r) => r.at > 0);
  return (
    <Card title={t('pv.dia')}>
      {rows.length ? (
        <ul className="flex flex-col gap-2" data-testid="diagnostics">
          {rows.map((r) => (
            <li key={r.p.id} className="text-sm">
              <a href={`#/diagnostic?p=${r.p.id}`} className={`${textLink} font-medium`}>
                {say(r.p.title)}
              </a>
              <span className="block text-sub">
                {t('pv.dia.row', { d: fmtDay(t, r.at), k: r.k, p: r.pl, s: r.s, u: r.u })}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sub">{t('pv.dia.none')}</p>
          <a href="#/diagnostic" className={linkButton()}>
            {t('nav.diagnostic')}
          </a>
        </div>
      )}
    </Card>
  );
}
function Reviews({ w }: { w: WorldData }): ReactNode {
  const t = useT();
  const today = dayOf(w.now);
  const r = reviewCompletion(w.k.bank, addDays(today, -30), addDays(today, 1), w.now);
  return (
    <Card title={t('pv.reviews')}>
      <p data-testid="review-completion">
        {r.scheduled
          ? t('pv.reviews.row', { c: r.onTime, n: r.scheduled, l: r.late, o: r.open })
          : t('pv.reviews.none')}
      </p>
    </Card>
  );
}

export default function KnowledgeView() {
  return (
    <World>
      {(w) => (
        <>
          <Weak w={w} />
          <Subjects w={w} />
          <Paths w={w} />
          <div className="grid gap-4 lg:grid-cols-2">
            <Diagnostics w={w} />
            <Reviews w={w} />
          </div>
          <Concepts w={w} />
        </>
      )}
    </World>
  );
}
