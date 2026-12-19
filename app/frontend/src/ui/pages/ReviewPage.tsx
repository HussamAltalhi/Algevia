// Release A (D-63): the Mistake Bank — every exercise answered incorrectly (or flagged by the owner), its review
// schedule, history, and practice of selected, due or one category's mistakes. Derived from the learning sessions
// (src/learning/review.ts); the owner's choices are review marks (src/learning/marks.ts).
import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Flag, FlagOff, Play, RotateCcw, Undo2, XCircle } from 'lucide-react';
import type { Exercise } from '../../core/types.ts';
import { reviewExercises } from '../../learning/adaptive.ts';
import { answerSpec } from '../../learning/assess.ts';
import { removeFromReview, restoreReview, reviewOn, setFlag } from '../../learning/marks.ts';
import { dayOf } from '../../learning/metrics.ts';
import { resolveRef, type Resolved } from '../../learning/record.ts';
import {
  addDays,
  completedReviews,
  dueEntries,
  dueState,
  queueCounts,
  type ReviewEntry,
  type ReviewEvent,
} from '../../learning/review.ts';
import { resultsMemoryOnly } from '../../learning/store.ts';
import { AnswerText, OutcomeBadge } from '../assessment.tsx';
import { Btn, Card, Field, LevelBadge, MathTex, Select, Steps, useT } from '../kit.tsx';
import { catName, fmtDay, startPractice, useLearning } from '../learning.tsx';
import { Stat } from './MathAssess.tsx';
import { QuestionTex } from '../Diagram.tsx';

type StatusFilter =
  'active' | 'due' | 'overdue' | 'upcoming' | 'learning' | 'reviewing' | 'mastered' | 'flagged' | 'removed';
type Sort = 'due' | 'mistakes' | 'recent' | 'category';
const PAGE = 20;

export default function ReviewPage() {
  const t = useT();
  const data = useLearning();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [status, setStatus] = useState<StatusFilter>('active');
  const [sort, setSort] = useState<Sort>('due');
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  const bank = useMemo(() => data?.bank ?? [], [data]);
  const counts = queueCounts(bank, now);
  const categories = useMemo(() => [...new Set(bank.map((e) => e.ref.category))].sort(), [bank]);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const match = (e: ReviewEntry) => {
      if (cat !== 'all' && e.ref.category !== cat) return false;
      if (needle && !`${e.ref.id} ${catName(t, e.ref.category)}`.toLowerCase().includes(needle)) return false;
      const d = dueState(e, now);
      switch (status) {
        case 'removed':
          return e.removed;
        case 'active':
          return !e.removed;
        case 'due':
          return !e.removed && d !== 'upcoming';
        case 'overdue':
        case 'upcoming':
          return !e.removed && d === status;
        case 'flagged':
          return !e.removed && e.flagged;
        default:
          return !e.removed && e.status === status;
      }
    };
    const last = (e: ReviewEntry) => Math.max(0, ...e.events.filter((x) => x.result === 'incorrect').map((x) => x.at));
    const cmp: Record<Sort, (a: ReviewEntry, b: ReviewEntry) => number> = {
      due: (a, b) => a.due - b.due,
      mistakes: (a, b) => b.mistakes - a.mistakes || a.due - b.due,
      recent: (a, b) => last(b) - last(a),
      category: (a, b) => a.ref.category.localeCompare(b.ref.category) || a.ref.difficulty - b.ref.difficulty,
    };
    return bank.filter(match).sort((a, b) => cmp[sort](a, b) || (a.key < b.key ? -1 : 1));
  }, [bank, q, cat, status, sort, now, t]);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  // a change of filter or sort goes back to the first page (adjusted while rendering, as React recommends)
  const [filterKey, setFilterKey] = useState('');
  const key = `${q}|${cat}|${status}|${sort}`;
  if (key !== filterKey) {
    setFilterKey(key);
    setPage(0);
  }
  const shown = list.slice(page * PAGE, (page + 1) * PAGE);

  const practise = async (entries: ReviewEntry[]) => {
    if (!entries.length) return;
    setBusy(true);
    setNotice(null);
    const m = await reviewExercises(entries, now);
    setBusy(false);
    if (!m.exercises.length) {
      setNotice(t('review.noneLoaded'));
      return;
    }
    startPractice(m.exercises, { kind: 'review', reasons: m.reasons });
  };
  const due = dueEntries(bank, now);
  const recent = completedReviews(bank, addDays(dayOf(now), -29));

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">{t('nav.review')}</h1>
      <p className="text-sm text-sub">{t('review.intro')}</p>
      {resultsMemoryOnly() && <p className="text-sm text-sub">{t('results.memoryOnly')}</p>}
      {!data ? (
        <p className="text-sub">{t('common.loading')}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            <Stat label={t('review.overdue')} value={String(counts.overdue)} testId="rv-overdue" />
            <Stat label={t('review.today')} value={String(counts.today)} testId="rv-today" />
            <Stat label={t('review.upcoming')} value={String(counts.upcoming)} testId="rv-upcoming" />
            <Stat label={t('review.status.mastered')} value={String(counts.mastered)} testId="rv-mastered" />
            <Stat label={t('review.total')} value={String(counts.active)} testId="rv-total" />
          </div>
          <Card>
            <div className="flex flex-wrap items-center gap-2">
              <Btn
                variant="primary"
                onClick={() => void practise(due)}
                disabled={busy || !due.length}
                data-testid="practise-due"
              >
                <Play size={14} /> {t('review.practiseDue', { n: due.length })}
              </Btn>
              <Btn
                onClick={() => void practise(list.filter((e) => selected.has(e.key)))}
                disabled={busy || !selected.size}
                data-testid="practise-selected"
              >
                {t('review.practiseSelected', { n: selected.size })}
              </Btn>
              {cat !== 'all' && (
                <Btn
                  onClick={() => void practise(list.filter((e) => !e.removed))}
                  disabled={busy || !list.some((e) => !e.removed)}
                  data-testid="practise-category"
                >
                  {t('review.practiseCategory', { c: catName(t, cat) })}
                </Btn>
              )}
              {busy && <span className="text-sm text-sub">{t('common.loading')}</span>}
              {notice && (
                <span className="text-sm text-sub" role="status">
                  {notice}
                </span>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <Field label={t('history.search')} className="min-w-0 max-w-full">
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value.slice(0, 60))}
                  placeholder={t('history.searchHint')}
                  className="focus-ring min-w-0 max-w-full rounded-md border border-control bg-surface px-2 py-1.5 text-sm"
                  data-testid="review-search"
                />
              </Field>
              <Field label={t('common.category')}>
                <Select value={cat} onChange={(e) => setCat(e.target.value)} data-testid="review-category">
                  <option value="all">{t('common.all')}</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {catName(t, c)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('review.statusLabel')}>
                <Select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as StatusFilter)}
                  data-testid="review-status"
                >
                  {(
                    [
                      'active',
                      'due',
                      'overdue',
                      'upcoming',
                      'learning',
                      'reviewing',
                      'mastered',
                      'flagged',
                      'removed',
                    ] as const
                  ).map((s) => (
                    <option key={s} value={s}>
                      {t(`review.filter.${s}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('history.sort')}>
                <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} data-testid="review-sort">
                  {(['due', 'mistakes', 'recent', 'category'] as const).map((s) => (
                    <option key={s} value={s}>
                      {t(`review.sort.${s}`)}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </Card>
          {!list.length ? (
            <Card>
              <p className="text-sub" data-testid="review-empty">
                {bank.length ? t('history.noMatch') : t('review.empty')}
              </p>
            </Card>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="text-sub" role="status">
                  {t('review.count', { n: list.length })}
                </span>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={shown.every((e) => selected.has(e.key))}
                    onChange={(e) =>
                      setSelected((s) => {
                        const n = new Set(s);
                        for (const x of shown) {
                          if (e.target.checked) n.add(x.key);
                          else n.delete(x.key);
                        }
                        return n;
                      })
                    }
                  />
                  {t('review.selectPage')}
                </label>
              </div>
              <ol className="flex flex-col gap-2" data-testid="review-list">
                {shown.map((e) => (
                  <EntryRow
                    key={e.key}
                    e={e}
                    now={now}
                    open={open === e.key}
                    toggle={() => setOpen((x) => (x === e.key ? null : e.key))}
                    selected={selected.has(e.key)}
                    select={(on) =>
                      setSelected((s) => {
                        const n = new Set(s);
                        if (on) n.add(e.key);
                        else n.delete(e.key);
                        return n;
                      })
                    }
                    practise={() => void practise([e])}
                  />
                ))}
              </ol>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Btn onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}>
                  {t('common.prev')}
                </Btn>
                <span>{`${t('common.page')} ${page + 1} ${t('common.of')} ${pages}`}</span>
                <Btn onClick={() => setPage((p) => Math.min(pages - 1, p + 1))} disabled={page >= pages - 1}>
                  {t('common.next')}
                </Btn>
              </div>
            </>
          )}
          <Card title={t('review.recent')}>
            {!recent.length ? (
              <p className="text-sm text-sub">{t('review.recentEmpty')}</p>
            ) : (
              <ul className="flex flex-col gap-1 text-sm" data-testid="review-recent">
                {recent.slice(0, 30).map(({ entry, event }) => (
                  <li key={`${entry.key}@${event.at}`} className="flex flex-wrap items-center gap-2">
                    <span className="text-sub">{new Date(event.at).toLocaleString(t.lang === 'ar' ? 'ar' : 'en')}</span>
                    <code className="text-xs">{entry.ref.id}</code>
                    <EventBadge e={event} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <details className="rounded-lg border border-line bg-surface p-3 text-sm">
            <summary className="cursor-pointer font-medium">{t('review.how')}</summary>
            <ul className="mt-2 list-disc ps-5 text-sub">
              {(['1', '2', '3', '4', '5'] as const).map((k) => (
                <li key={k}>{t(`review.rule.${k}`)}</li>
              ))}
            </ul>
          </details>
        </>
      )}
    </div>
  );
}

function EventBadge({ e }: { e: ReviewEvent }) {
  const t = useT();
  return e.result === 'assisted' ? (
    <span className="rounded border border-line px-1 text-xs">{t('review.result.assisted')}</span>
  ) : (
    <OutcomeBadge outcome={e.result} />
  );
}

function DueText({ e, now }: { e: ReviewEntry; now: number }) {
  const t = useT();
  if (e.removed) return <span className="text-sub">{t('review.filter.removed')}</span>;
  const d = dueState(e, now);
  const cls = d === 'overdue' ? 'text-red-700 dark:text-red-400' : d === 'today' ? 'font-semibold' : 'text-sub';
  return (
    <span className={cls} data-testid="entry-due" data-due={d}>
      {d === 'today'
        ? t('review.dueToday')
        : t(d === 'overdue' ? 'review.dueWasOn' : 'review.dueOn', { d: fmtDay(t, e.due) })}
    </span>
  );
}

function EntryRow({
  e,
  now,
  open,
  toggle,
  selected,
  select,
  practise,
}: {
  e: ReviewEntry;
  now: number;
  open: boolean;
  toggle: () => void;
  selected: boolean;
  select: (on: boolean) => void;
  practise: () => void;
}) {
  const t = useT();
  return (
    <li className="rounded-lg border border-line bg-surface" data-testid="review-entry" data-key={e.key}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3 text-sm">
        <input
          type="checkbox"
          checked={selected}
          onChange={(x) => select(x.target.checked)}
          aria-label={t('review.select', { id: e.ref.id })}
        />
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className="focus-ring flex flex-1 flex-wrap items-center gap-x-3 gap-y-1 text-start"
        >
          <code className="text-xs text-sub">{e.ref.id}</code>
          <span>{catName(t, e.ref.category)}</span>
          <LevelBadge level={e.ref.difficulty} />
          <span className="text-sub" data-testid="entry-mistakes">
            {t('review.mistakes', { n: e.mistakes })}
          </span>
          <span className="text-xs">{t(`review.status.${e.status}`)}</span>
          {e.flagged && <Flag size={14} aria-label={t('review.flagged')} className="text-accent" />}
          <DueText e={e} now={now} />
          <span className="ms-auto">{open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</span>
        </button>
      </div>
      {open && <EntryDetails e={e} now={now} practise={practise} />}
    </li>
  );
}

function EntryDetails({ e, now, practise }: { e: ReviewEntry; now: number; practise: () => void }) {
  const t = useT();
  const [r, setR] = useState<Resolved | null>(null);
  const [sol, setSol] = useState(false);
  const [date, setDate] = useState('');
  useEffect(() => {
    let alive = true;
    void resolveRef(e.ref).then((x) => {
      if (alive) setR(x);
    });
    return () => {
      alive = false;
    };
  }, [e.ref]);
  const ex: Exercise | null = r?.ex ?? null;
  const spec = ex ? answerSpec(ex) : null;
  const first = e.firstMistake;
  const later = (n: number) => void reviewOn(e.ref, addDays(dayOf(now), n));
  return (
    <div className="border-t border-line p-3" data-testid="review-details">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Btn variant="primary" onClick={practise} disabled={e.removed} data-testid="entry-practise">
          <Play size={14} /> {t('review.practiseThis')}
        </Btn>
        {!e.removed && (
          <>
            <Btn onClick={() => void reviewOn(e.ref, now)} data-testid="entry-today">
              {t('review.reviewToday')}
            </Btn>
            {[1, 3, 7].map((n) => (
              <Btn key={n} variant="ghost" onClick={() => later(n)} data-testid={`entry-postpone-${n}`}>
                {t('review.postpone', { n })}
              </Btn>
            ))}
            <label className="inline-flex items-center gap-1 text-sm">
              <span className="text-sub">{t('review.pickDate')}</span>
              <input
                type="date"
                value={date}
                onChange={(x) => {
                  setDate(x.target.value);
                  const [y, m, d] = x.target.value.split('-').map(Number);
                  if (y && m && d) void reviewOn(e.ref, new Date(y, m - 1, d).getTime());
                }}
                className="focus-ring rounded-md border border-control bg-surface px-2 py-1 text-sm"
                data-testid="entry-date"
              />
            </label>
            <Btn variant="ghost" onClick={() => void setFlag(e.ref, !e.flagged)} data-testid="entry-flag">
              {e.flagged ? <FlagOff size={14} /> : <Flag size={14} />} {t(e.flagged ? 'review.unflag' : 'review.flag')}
            </Btn>
            {e.overridden && (
              <Btn variant="ghost" onClick={() => void restoreReview(e.ref)} data-testid="entry-reset">
                <RotateCcw size={14} /> {t('review.useSchedule')}
              </Btn>
            )}
            <Btn variant="ghost" onClick={() => void removeFromReview(e.ref)} data-testid="entry-remove">
              <XCircle size={14} /> {t('review.remove')}
            </Btn>
          </>
        )}
        {e.removed && (
          <Btn onClick={() => void restoreReview(e.ref)} data-testid="entry-restore">
            <Undo2 size={14} /> {t('review.restore')}
          </Btn>
        )}
      </div>
      <p className="mb-2 text-xs text-sub">
        {t('review.scheduleLine', {
          box: e.box,
          days: e.intervalDays,
          lapses: e.lapses,
          last: e.lastReviewedAt ? new Date(e.lastReviewedAt).toLocaleDateString(t.lang === 'ar' ? 'ar' : 'en') : '—',
        })}
        {e.overridden && ` · ${t('review.overridden')}`}
      </p>
      {!r ? (
        <p className="text-sm text-sub">{t('common.loading')}</p>
      ) : !ex ? (
        <p className="text-sm text-sub">
          {t(r.ex === null && r.reason === 'offline' ? 'history.offline' : 'history.missing')}
        </p>
      ) : (
        <>
          {'changed' in r && r.changed && <p className="text-xs text-sub">{t('history.changed')}</p>}
          <p className="text-xs text-sub">{t(ex.question.instructionKey)}</p>
          <QuestionTex ex={ex} display />
          {first && spec?.assessable && (
            <p className="text-sm">
              <span className="text-sub">
                {t('review.firstAnswer', { d: new Date(first.at).toLocaleDateString(t.lang === 'ar' ? 'ar' : 'en') })}
                :{' '}
              </span>
              <AnswerText spec={spec} value={first.answer} />
            </p>
          )}
          <Btn variant="ghost" onClick={() => setSol((x) => !x)} data-testid="entry-solution">
            {t(sol ? 'practice.hideSolution' : 'practice.showSolution')}
          </Btn>
          {sol && (
            <div className="mt-1 rounded-md bg-muted/50 p-2">
              <div className="mb-1 text-sm">
                <span className="text-sub">{t('practice.col.answer')}: </span>
                <MathTex tex={ex.answer.latex} />
              </div>
              <Steps steps={ex.solutionSteps} />
            </div>
          )}
        </>
      )}
      <h3 className="mt-3 text-sm font-semibold">{t('review.history')}</h3>
      <ol className="mt-1 flex flex-col gap-1 text-sm" data-testid="entry-history">
        {e.events.map((ev) => (
          <li key={`${ev.sessionId}@${ev.at}`} className="flex flex-wrap items-center gap-2">
            <span className="text-sub">{new Date(ev.at).toLocaleString(t.lang === 'ar' ? 'ar' : 'en')}</span>
            <span className="text-xs text-sub">{t(`assess.activity.${ev.mode}`)}</span>
            <EventBadge e={ev} />
            {ev.wrongChecks > 1 && (
              <span className="text-xs text-sub">{t('review.wrongChecks', { n: ev.wrongChecks })}</span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
