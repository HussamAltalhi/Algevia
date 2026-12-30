// FB-09 (owner feedback, D-62): Results History — every learning session, newest first, with search, filters,
// sorting, pagination, details down to each question or puzzle, review of incorrect answers, retry and repeat
// (always as NEW sessions; the original result is never changed), puzzle reconstruction and CSV/JSON export.
import { practiceUnfinished, puzzleUnfinished } from '../../learning/continuity.ts';
import type { Difficulty } from '../../core/types.ts';
import { LOGIC_KINDS, type LogicKind } from '../../engines/logic/common.ts';
import { doneOf, isCs, isRunningTest, levelText, puzzleEnd, sessionName, topicOf } from '../sessionname.ts';
import { useHashValue } from '../useHashParam.ts';
import { openLogic } from '../logic/open.ts';
import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Download, RotateCcw, Trash2 } from 'lucide-react';
import type { Exercise } from '../../core/types.ts';
import { ALL_CATEGORIES } from '../../engines/catalog.ts';
import { CROSSWORD_LEGACY_VERSION, generateCrossword } from '../../engines/puzzles/crossword.ts';
import { generateWordSearch, type WsDifficulty, type WsSize } from '../../engines/puzzles/wordsearch.ts';
import { generatePasswordWordSearch } from '../../engines/puzzles/wordsearch-password.ts';
import type { SudokuPuzzle } from '../../engines/puzzles/sudoku.ts';
import { dictVersionOf, loadDictionary } from '../../data/dictionaries.ts';
import { download } from '../../data/io.ts';
import { answerSpec } from '../../learning/assess.ts';
import { setLaunch } from '../../learning/launch.ts';
import { itemMatches, mentalAnswers, scoredOutcome, sessionMatches } from '../../learning/metrics.ts';
import { resolveRef, type Resolved } from '../../learning/record.ts';
import { CUSTOM_ITEM, isCustom, type CustomRecord } from '../../learning/custom.ts';
import { deleteSession, getItem, useSessions } from '../../learning/store.ts';
import { checkInWorker } from '../editor/check.ts';
import {
  isPuzzleKind,
  type LearningSession,
  type MathItem,
  type MathSummary,
  type PuzzleItem,
} from '../../learning/types.ts';
import { AnswerText, OutcomeBadge } from '../assessment.tsx';
import { Btn, Card, Field, LevelBadge, Select, useT } from '../kit.tsx';
import { MathTex, Steps } from '../math.tsx';
import { EmptyState, Loading, PageHeader, Pager } from '../parts.tsx';
import { PuzzlePlayer, type AnyPuzzle } from '../player.tsx';
import { FilterBar, useHistoryFilters } from './PerformancePage.tsx';
import { SectionTable } from './ExamRun.tsx';
import { fmtDuration } from './MathAssess.tsx';
import { QuestionTex } from '../Diagram.tsx';

type Sort = 'new' | 'old' | 'best' | 'worst' | 'long';
const PAGE = 20;

const pctOf = (s: LearningSession) => (s.summary.percent === null || isRunningTest(s) ? -1 : s.summary.percent);

export default function HistoryPage() {
  const t = useT();
  const sessions = useSessions();
  const f = useHistoryFilters();
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('new');
  const [paging, setPaging] = useState({ key: '', page: 0 });
  const [open, setOpen] = useState<string | null>(null);
  // a link to one result (from a note, the search, Home) shows that one, whatever the filters say
  const asked = useHashValue('s');
  const [folded, setFolded] = useState<string | null>(null);
  const catName = (id: string) => {
    const c = ALL_CATEGORIES.find((x) => x.id === id);
    return c ? (t.lang === 'ar' ? c.nameAr : c.nameEn) : id;
  };

  const list = useMemo(() => {
    if (!sessions) return [];
    const needle = q.trim().toLowerCase();
    const out = sessions.filter((s) => {
      if (!sessionMatches(s, { ...f.filters, mode: f.filters.mode })) return false;
      if (s.status === 'abandoned') return false;
      const math = s.items.filter((i): i is MathItem => i.kind === 'math');
      if ((f.filters.domain || f.filters.category !== 'all') && !math.some((i) => itemMatches(i, f.filters)))
        return false;
      if (f.filters.difficulty !== 'all') {
        const lv = f.filters.difficulty;
        const ok = math.length
          ? math.some((i) => i.ref.difficulty === lv)
          : (s.items[0] as PuzzleItem | undefined)?.ref.params.difficulty === lv ||
            (s.items[0] as PuzzleItem | undefined)?.ref.params.level === lv;
        if (!ok) return false;
      }
      if (!needle) return true;
      return s.items.some((i) =>
        i.kind === 'math'
          ? i.ref.id.toLowerCase().includes(needle) ||
            i.ref.category.toLowerCase().includes(needle) ||
            catName(i.ref.category).toLowerCase().includes(needle)
          : i.ref.id.toLowerCase().includes(needle),
      );
    });
    const cmp: Record<Sort, (a: LearningSession, b: LearningSession) => number> = {
      new: (a, b) => b.startedAt - a.startedAt,
      old: (a, b) => a.startedAt - b.startedAt,
      best: (a, b) => pctOf(b) - pctOf(a) || b.startedAt - a.startedAt,
      worst: (a, b) => pctOf(a) - pctOf(b) || b.startedAt - a.startedAt,
      long: (a, b) => b.activeMs - a.activeMs,
    };
    return out.sort(cmp[sort]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- catName depends on the language only
  }, [sessions, f.filters, q, sort, t.lang]);
  // any change of filters, search or sort returns to the first page
  const pageKey = JSON.stringify([f.filters, q, sort]);
  const page = paging.key === pageKey ? paging.page : 0;
  const setPage = (fn: (p: number) => number) => setPaging({ key: pageKey, page: fn(page) });
  // "now" for the ended/in-progress label, fixed when the list is shown
  const [now] = useState(() => Date.now());
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const shown = list.slice(page * PAGE, (page + 1) * PAGE);

  const exportJson = () => {
    // what a device notes about the account's version of a puzzle (Release Z) is no result
    const sessions = list.map((s) => ({ ...s, cloud: undefined }));
    download(
      `algevia-results-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify({ format: 'algevia-results', version: 1, sessions }, null, 2),
    );
  };
  const exportCsv = () => {
    const rows = [
      [
        'session',
        'started',
        'activity',
        'mode',
        'status',
        'item',
        'category',
        'difficulty',
        'outcome',
        'attempts',
        'assisted',
        'points',
        'possible',
        'active_seconds',
        // Release Y: puzzles made in the editor, which count in no statistic; empty for exercises
        'own_puzzle',
      ],
    ];
    for (const s of list)
      for (const i of s.items) {
        if (i.kind === 'math') {
          const o = isRunningTest(s) ? '' : scoredOutcome(i, s.mode);
          rows.push([
            s.id,
            new Date(s.startedAt).toISOString(),
            s.activity,
            s.mode,
            s.status,
            i.ref.id,
            i.ref.category,
            String(i.ref.difficulty),
            o,
            String(i.attempts.length + (i.moreAttempts ?? 0) + (s.mode === 'test' && i.final ? 1 : 0)),
            String(i.hints > 0 || i.revealed),
            o && String(o === 'correct' ? i.points : 0),
            String(o === 'unassessable' ? 0 : i.points),
            String(Math.round(i.activeMs / 1000)),
            '',
          ]);
        } else
          rows.push([
            s.id,
            new Date(s.startedAt).toISOString(),
            s.activity,
            s.mode,
            s.status,
            i.ref.id,
            '',
            String(i.ref.params.difficulty ?? i.ref.params.level ?? ''),
            i.completed ? 'completed' : 'incomplete',
            '',
            String(i.hints > 0 || i.revealed),
            String(i.correct),
            String(i.total),
            String(Math.round(s.activeMs / 1000)),
            String(isCustom(s)),
          ]);
      }
    const csv = rows
      .map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(','))
      .join('\n');
    download(`algevia-results-${new Date().toISOString().slice(0, 10)}.csv`, `\uFEFF${csv}`, 'text/csv');
  };

  if (asked) {
    const one = sessions?.find((s) => s.id === asked);
    const all = { href: '#/history', label: t('history.all') };
    return (
      <div className="flex flex-col gap-4">
        <PageHeader route="history" title={t('nav.history')} />
        {!sessions ? (
          <Loading lines={4} />
        ) : !one ? (
          <EmptyState testId="history-gone" action={all}>
            {t('history.gone')}
          </EmptyState>
        ) : (
          <>
            <a href={all.href} className="focus-ring w-fit rounded text-accent underline" data-testid="history-all">
              {all.label}
            </a>
            <ol data-testid="history-list">
              <SessionRow
                key={one.id}
                s={one}
                now={now}
                open={folded !== one.id}
                toggle={() => setFolded((x) => (x === one.id ? null : one.id))}
              />
            </ol>
          </>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="history" title={t('nav.history')} intro={t('history.intro')} />
      <Card>
        <FilterBar f={f} />
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <Field label={t('history.search')} className="min-w-0 max-w-full">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value.slice(0, 60))}
              placeholder={t('history.searchHint')}
              className="focus-ring min-w-0 max-w-full rounded-md border border-control bg-surface px-2 py-1.5 text-sm"
              data-testid="history-search"
            />
          </Field>
          <Field label={t('history.sort')}>
            <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} data-testid="history-sort">
              <option value="new">{t('history.sort.new')}</option>
              <option value="old">{t('history.sort.old')}</option>
              <option value="best">{t('history.sort.best')}</option>
              <option value="worst">{t('history.sort.worst')}</option>
              <option value="long">{t('history.sort.long')}</option>
            </Select>
          </Field>
          <Btn onClick={exportCsv} disabled={!list.length}>
            <Download size={14} /> CSV
          </Btn>
          <Btn onClick={exportJson} disabled={!list.length}>
            <Download size={14} /> JSON
          </Btn>
        </div>
      </Card>
      {!sessions ? (
        <Loading lines={4} />
      ) : !list.length ? (
        <EmptyState
          testId="history-empty"
          action={sessions.length ? undefined : { href: '#/smart', label: t('nav.smart') }}
        >
          {sessions.length ? t('history.noMatch') : t('history.empty')}
        </EmptyState>
      ) : (
        <>
          <p className="text-sm text-sub" role="status">
            {t('history.count', { n: list.length })}
          </p>
          <ol className="flex flex-col gap-2" data-testid="history-list">
            {shown.map((s) => (
              <SessionRow
                now={now}
                key={s.id}
                s={s}
                open={open === s.id}
                toggle={() => setOpen((x) => (x === s.id ? null : s.id))}
              />
            ))}
          </ol>
          <Pager page={page} pages={pages} onPage={(p) => setPage(() => p)} />
        </>
      )}
    </div>
  );
}

const isLogicKind = (k: string): k is LogicKind => (LOGIC_KINDS as readonly string[]).includes(k);

function SessionRow({ s, open, toggle, now }: { s: LearningSession; open: boolean; toggle: () => void; now: number }) {
  const t = useT();
  const when = new Date(s.startedAt).toLocaleString(t.lang === 'ar' ? 'ar' : 'en');
  const sum = s.summary;
  // accuracy of a round of mental arithmetic: of the answers given, not of all questions (§33)
  const given = s.activity === 'mental' ? mentalAnswers(s.items[0] as PuzzleItem) : 0;
  // a practice session is open while its batch is on screen; after an hour without activity it is shown as ended,
  // unless it can be continued (Release N: a test, a paused practice or a paused logic board), then as paused
  const status =
    s.status === 'active' && now - s.updatedAt > 3_600_000
      ? s.mode === 'test' || practiceUnfinished(s) || puzzleUnfinished(s)
        ? 'paused'
        : 'ended'
      : s.status;
  const end = sum.kind === 'math' ? null : (puzzleEnd(s) ?? (status === 'ended' ? 'ended' : null));
  const topic = topicOf(t, s);
  return (
    <li className="rounded-lg border border-line bg-surface" data-testid="history-row" data-session={s.id}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="focus-ring flex w-full flex-wrap items-center gap-x-4 gap-y-1 p-3 text-start text-sm"
      >
        <span className="font-semibold">{sessionName(t, s)}</span>
        {topic && <span data-testid="row-topic">{topic}</span>}
        <span className="text-sub">{when}</span>
        {isRunningTest(s) ? (
          <span data-testid="row-score">
            {t('cont.answered', { a: (sum as MathSummary).answered, n: s.items.length })}
          </span>
        ) : sum.kind === 'math' ? (
          <span data-testid="row-score" dir="ltr" className="tabular-nums">
            {`${sum.earned}/${sum.possible}${sum.percent === null ? '' : ` · ${sum.percent}%`}`}
          </span>
        ) : (
          <span data-testid="row-score" className="tabular-nums">
            {t('history.completion')}: <bdi dir="ltr">{`${doneOf(s)}/${sum.total}`}</bdi>
          </span>
        )}
        {given > 0 && (
          <span className="text-sub" data-testid="row-mental">
            {t('perf.col.counts')}:{' '}
            <bdi dir="ltr" className="tabular-nums">
              {`${sum.correct}/${given} · ${Math.round((sum.correct / given) * 1000) / 10}%`}
            </bdi>
          </span>
        )}
        {sum.kind === 'math' && !isRunningTest(s) && (
          <span className="text-sub">
            {t('history.counts', { c: sum.correct, i: sum.incorrect, u: sum.unanswered, a: sum.assisted })}
          </span>
        )}
        <span className="text-sub">{fmtDuration(s.activeMs)}</span>
        <span className="text-xs text-sub" data-testid="row-status">
          {t(end ? `session.end.${end}` : `history.status.${status}`)}
        </span>
        {s.repeatOf && <span className="text-xs text-sub">{t('history.repeat')}</span>}
        {isCustom(s) && (
          <span className="text-xs text-sub" data-testid="row-custom">
            {t('history.custom')}
          </span>
        )}
        {s.origin && (
          <span className="text-xs text-sub" data-testid="row-origin">
            {t(`history.origin.${s.origin.kind}`)}
          </span>
        )}
        <span className="ms-auto">{open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</span>
      </button>
      {open && <SessionDetails s={s} />}
    </li>
  );
}

function SessionDetails({ s }: { s: LearningSession }) {
  const t = useT();
  const [resolved, setResolved] = useState<Resolved[] | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [onlyWrong, setOnlyWrong] = useState(false);
  const running = isRunningTest(s);
  const math = running ? [] : s.items.filter((i): i is MathItem => i.kind === 'math');
  useEffect(() => {
    let alive = true;
    if (math.length)
      void Promise.all(math.map((i) => resolveRef(i.ref))).then((r) => {
        if (alive) setResolved(r);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per session
  }, [s.id]);

  const exs = (pred: (i: MathItem) => boolean): Exercise[] =>
    resolved ? math.flatMap((i, k) => (pred(i) && resolved[k].ex ? [resolved[k].ex as Exercise] : [])) : [];
  const wrong = (i: MathItem) =>
    scoredOutcome(i, s.mode) !== 'correct' || (s.mode !== 'test' && !i.attempts.some((a) => a.outcome === 'correct'));
  const go = (activity: 'practice' | 'test', list: Exercise[]) => {
    setLaunch({ activity, exercises: list, repeatOf: s.id, config: s.config, counts: s.exam?.counts });
    location.hash = isCs(s) ? '#/cs' : '#/math';
  };

  return (
    <div className="border-t border-line p-3" data-testid="history-details">
      <div className="mb-3 flex flex-wrap gap-2">
        {math.length > 0 && (
          <>
            <Btn
              onClick={() => go('practice', exs(wrong))}
              disabled={!resolved || !exs(wrong).length}
              data-testid="retry-incorrect"
            >
              <RotateCcw size={14} /> {t('assess.retryIncorrect')}
            </Btn>
            {s.mode === 'test' && (
              <Btn
                onClick={() =>
                  go(
                    'test',
                    exs(() => true),
                  )
                }
                disabled={!resolved || exs(() => true).length !== math.length}
                data-testid="repeat-test"
              >
                <RotateCcw size={14} /> {t('history.repeatTest')}
              </Btn>
            )}
            <label className="inline-flex items-center gap-1.5 text-sm">
              <input type="checkbox" checked={onlyWrong} onChange={(e) => setOnlyWrong(e.target.checked)} />
              {t('history.onlyIncorrect')}
            </label>
          </>
        )}
        {running && (
          <Btn
            variant="primary"
            onClick={() => {
              setLaunch({ activity: 'test', exercises: [], resume: s.id });
              location.hash = isCs(s) ? '#/cs' : '#/math';
            }}
            data-testid="history-resume"
          >
            {t('home.resume')}
          </Btn>
        )}
        <span className="ms-auto" />
        {confirmDelete ? (
          <>
            <span className="text-sm text-sub">{t('history.deleteConfirm')}</span>
            <Btn onClick={() => void deleteSession(s.id)} data-testid="delete-confirm">
              <Trash2 size={14} /> {t('history.delete')}
            </Btn>
            <Btn variant="ghost" onClick={() => setConfirmDelete(false)}>
              {t('practice.cancel')}
            </Btn>
          </>
        ) : (
          <Btn variant="ghost" onClick={() => setConfirmDelete(true)}>
            <Trash2 size={14} /> {t('history.delete')}
          </Btn>
        )}
      </div>
      {!running && <SectionTable s={s} />}
      {running ? (
        <p className="text-sm text-sub">{t('history.running')}</p>
      ) : math.length > 0 ? (
        !resolved ? (
          <Loading lines={2} />
        ) : (
          <ol className="flex flex-col gap-3">
            {math.map((it, k) =>
              onlyWrong && !wrong(it) ? null : (
                <MathItemReview key={k} n={k + 1} it={it} r={resolved[k]} mode={s.mode} />
              ),
            )}
          </ol>
        )
      ) : (
        <PuzzleReview s={s} />
      )}
    </div>
  );
}

function MathItemReview({ n, it, r, mode }: { n: number; it: MathItem; r: Resolved; mode: LearningSession['mode'] }) {
  const t = useT();
  const [sol, setSol] = useState(false);
  const o = scoredOutcome(it, mode);
  const ex = r.ex;
  const spec = ex ? answerSpec(ex) : null;
  const attempts = mode === 'test' ? (it.final ? [it.final] : []) : it.attempts;
  return (
    <li className="rounded-md border border-line p-2" data-testid="history-item">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold">{n}.</span>
        <code className="text-sub">{it.ref.id}</code>
        <LevelBadge level={it.ref.difficulty} />
        <OutcomeBadge outcome={o} />
        {(it.hints > 0 || it.revealed) && (
          <span className="rounded border border-line px-1">{t('history.assisted')}</span>
        )}
        {mode !== 'test' && attempts.length > 1 && (
          <span className="text-sub">{t('history.attempts', { n: attempts.length + (it.moreAttempts ?? 0) })}</span>
        )}
        {it.activeMs > 0 && <span className="text-sub">{fmtDuration(it.activeMs)}</span>}
      </div>
      {!ex ? (
        <p className="mt-1 text-sm text-sub">
          {t(r.ex === null && r.reason === 'offline' ? 'history.offline' : 'history.missing')}
        </p>
      ) : (
        <>
          {'changed' in r && r.changed && <p className="mt-1 text-xs text-sub">{t('history.changed')}</p>}
          <QuestionTex ex={ex} display />
          {spec?.assessable &&
            attempts.map((a, i) => (
              <p key={i} className="text-sm">
                <span className="text-sub">
                  {mode === 'test' ? t('assess.yourAnswer') : t('history.attemptN', { n: i + 1 })}:{' '}
                </span>
                <AnswerText spec={spec} value={a.answer} />{' '}
                <OutcomeBadge
                  outcome={
                    a.outcome === 'correct' ? 'correct' : a.outcome === 'unanswered' ? 'unanswered' : 'incorrect'
                  }
                />
              </p>
            ))}
          <p className="text-sm">
            <span className="text-sub">{t('assess.correctAnswer')}: </span>
            <MathTex tex={ex.answer.latex} />
          </p>
          <Btn variant="ghost" aria-expanded={sol} onClick={() => setSol((x) => !x)}>
            {sol ? t('practice.hideSolution') : t('practice.showSolution')}
          </Btn>
          {sol && <Steps steps={ex.solutionSteps} />}
        </>
      )}
    </li>
  );
}

/** Rebuilds a puzzle from its record: Sudoku from the snapshot, crosswords and word searches from their seed and
 * parameters (checked against the recorded fingerprint). Playing it again starts a new session. */
function PuzzleReview({ s }: { s: LearningSession }) {
  const t = useT();
  const it = s.items[0] as PuzzleItem;
  const end = puzzleEnd(s);
  const [puzzle, setPuzzle] = useState<AnyPuzzle | null | 'failed'>(null);
  // the generator version this app has, when it differs from the one the result names (Release M, D-75)
  const [current, setCurrent] = useState<string | null>(null);
  const [play, setPlay] = useState(false);
  // a puzzle regenerated from its seed is the recorded one only when the fingerprints agree
  const same = <T extends { fingerprint: string; generatorVersion: string }>(g: T | null): T | 'failed' => {
    if (g && g.fingerprint === it.ref.fingerprint) return g;
    if (g && g.generatorVersion !== it.ref.generatorVersion) setCurrent(g.generatorVersion);
    return 'failed';
  };
  const rebuild = async () => {
    try {
      if (it.ref.params.custom != null) {
        // Release Y: from the stored puzzle; one that was changed or deleted since is not the played one any more
        const id = String(it.ref.params.custom);
        const input = (await getItem<CustomRecord>(`${CUSTOM_ITEM}:${id}`))?.data.input;
        const r = input ? await checkInWorker(input) : null;
        const p = r && typeof r === 'object' ? r.puzzle : null;
        setPuzzle(same(p && { ...p, custom: id }));
      } else if (it.kind === 'sudoku' && it.ref.snapshot) {
        const N = Number(it.ref.params.size) as 4 | 6 | 9;
        const digits = (s: string) => [...s].map(Number);
        const puzzle = digits(it.ref.snapshot.puzzle);
        setPuzzle({
          id: it.ref.id,
          size: N,
          difficulty: Number(it.ref.params.difficulty) as 1,
          puzzle,
          solution: digits(it.ref.snapshot.solution),
          clues: puzzle.filter(Boolean).length,
          hardestTechnique: 'naked_single',
          techniqueCounts: {},
          verification: { uniqueA: true, uniqueB: true, solutionValid: true, cluesMatchSolution: true },
          seed: it.ref.seed,
          generatorVersion: it.ref.generatorVersion,
          fingerprint: it.ref.fingerprint,
        } as SudokuPuzzle);
      } else if (it.kind === 'crossword' && it.ref.language && dictVersionOf(it.ref.params.dict)) {
        // the dictionary version it was made from (none recorded = 2.0, before D-69)
        const dict = dictVersionOf(it.ref.params.dict)!;
        const entries = await loadDictionary(it.ref.language, dict);
        const c = generateCrossword(
          entries,
          it.ref.language,
          Number(it.ref.params.level) as 1,
          it.ref.seed,
          (it.ref.params.theme as string | null) ?? null,
          undefined,
          it.ref.generatorVersion === CROSSWORD_LEGACY_VERSION, // recorded before D-69: the old candidate order
        );
        const r = same(c);
        setPuzzle(r === 'failed' ? r : { ...r, dict });
      } else if (it.kind === 'wordsearch' && it.ref.language && dictVersionOf(it.ref.params.dict)) {
        const dict = dictVersionOf(it.ref.params.dict)!;
        const entries = await loadDictionary(it.ref.language, dict);
        // Hidden Password (3.5.1, D-80): regenerated with its own generator; a classic record stays classic
        const w =
          it.ref.params.mode === 'password'
            ? generatePasswordWordSearch(entries, {
                language: it.ref.language,
                size: Number(it.ref.params.size) as WsSize,
                difficulty: it.ref.params.difficulty as WsDifficulty,
                theme: (it.ref.params.theme as string | null) ?? null,
                length: it.ref.params.pwlen == null ? null : Number(it.ref.params.pwlen),
                seed: it.ref.seed,
              }).puzzle
            : generateWordSearch(entries, {
                language: it.ref.language,
                size: Number(it.ref.params.size) as WsSize,
                difficulty: it.ref.params.difficulty as WsDifficulty,
                words: Number(it.ref.params.words),
                theme: (it.ref.params.theme as string | null) ?? null,
                seed: it.ref.seed,
              });
        const r = same(w);
        setPuzzle(r === 'failed' ? r : { ...r, dict });
      } else if (isLogicKind(it.kind)) {
        // Release F: regenerate from kind, level and seed; the fingerprint proves it is the same puzzle
        // (Release Y: with the language, word list or options it was made from)
        const { result } = await openLogic(
          it.kind as LogicKind,
          Number(it.ref.params.level) as Difficulty,
          it.ref.seed,
          {
            language: it.ref.language,
            ...(it.ref.params.dict == null ? {} : { dict: it.ref.params.dict }),
            ...(it.ref.params.options == null ? {} : { options: String(it.ref.params.options) }),
          },
        );
        setPuzzle(same(result));
      } else setPuzzle('failed');
    } catch {
      setPuzzle('failed');
    }
  };
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p>
        <code className="text-sub">{it.ref.id}</code>
        {levelText(t, it) && ` · ${levelText(t, it)}`} · {t('history.completion')}:{' '}
        <bdi dir="ltr">{`${doneOf(s)}/${it.total}`}</bdi>
        {end && ` · ${t(`session.end.${end}`)}`}
        {it.hints > 0 && ` · ${t('session.hints', { n: it.hints })}`}
      </p>
      {!isPuzzleKind(it.kind) ? (
        <p className="text-sub" data-testid="rebuild-newer">
          {t('history.newerKindNote')}
        </p>
      ) : (
        puzzle === null && (
          <Btn onClick={() => void rebuild()} className="w-fit" data-testid="rebuild-puzzle">
            {t('history.rebuild')}
          </Btn>
        )
      )}
      {puzzle === 'failed' && (
        <p className="text-sub" data-testid="rebuild-failed">
          {it.ref.params.custom != null
            ? t('history.customGone')
            : current
              ? t('history.otherGenerator', { recorded: it.ref.generatorVersion, current })
              : t('history.rebuildFailed')}
        </p>
      )}
      {puzzle && puzzle !== 'failed' && !play && (
        <Btn onClick={() => setPlay(true)} className="w-fit">
          {t('history.playAgain')}
        </Btn>
      )}
      {puzzle && puzzle !== 'failed' && play && (
        // Release Y: the shared player, which shows the clues of a crossword too (they were missing here)
        <PuzzlePlayer kind={it.kind} puzzle={puzzle} />
      )}
    </div>
  );
}
