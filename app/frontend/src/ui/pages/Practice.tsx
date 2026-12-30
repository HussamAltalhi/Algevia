import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { SqlSandbox } from '../SqlSandbox.tsx';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  FileDown,
  FileUp,
  Shuffle,
  SortAsc,
  Star,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  X,
} from 'lucide-react';
import type { Difficulty, Exercise } from '../../core/types.ts';
import { ALL_CATEGORIES, CS_DOMAIN_CATEGORIES, MATH_CATEGORIES } from '../../engines/catalog.ts';
import { generators } from '../../engines/load.ts';
import { Rng } from '../../core/rng.ts';
import { loadById, loadFromCorpus } from '../../data/corpus.ts';
import {
  download,
  exportBatch,
  formatExercises,
  ImportError,
  importBatch,
  isNetworkFailure,
  readFileText,
  type CopyContent,
  type CopyFormat,
} from '../../data/io.ts';
import { runInWorker } from '../../workers/client.ts';
import { GenOptionsPanel, applicable, useOptionSpace } from '../GenOptions.tsx';
import { optionProblem, type GenConstraints } from '../../engines/math/options.ts';
import { pushRecent, toggleFavorite, useFavorites, useSettings } from '../../settings/store.ts';
import { Btn, Card, Field, IconBtn, LevelBadge, NumInput, Select, copyText, useT } from '../kit.tsx';
import { MathTex, Steps } from '../math.tsx';
import { LabLink, LessonLink, RelatedLink } from '../lessonLink.tsx';
import { EmptyState, PageHeader, Pager } from '../parts.tsx';
import {
  practiceSession,
  savePracticeSession,
  type Activity,
  type PracticeMode as Mode,
  type PracticeSession,
} from '../practiceSession.ts';
import { useShortcuts } from '../shortcuts.ts';
import { useHashChoice } from '../useHashParam.ts';
import { useLaunch } from '../../learning/launch.ts';
import { PracticeRunner, TestRunner } from './MathAssess.tsx';
import { estimateRowPx } from '../rowEstimate.ts';
import { QuestionTex } from '../Diagram.tsx';
const QUANTITIES = [10, 20, 50, 100, 500, 1000, 5000];
const PAGE_SIZES = [25, 50, 100, 250];
const newSeed = () => Math.random().toString(36).slice(2, 10);

/** Shared state for a practice batch: the list never changes when visibility or display mode changes. */
function useBatch(defaultAnswers: boolean, defaultSolutions: boolean, saved?: PracticeSession) {
  const [items, setItems] = useState<Exercise[]>(saved?.items ?? []);
  const [answers, setAnswers] = useState<Set<string>>(saved?.answers ?? new Set());
  const [solutions, setSolutions] = useState<Set<string>>(saved?.solutions ?? new Set());
  const replace = useCallback(
    (list: Exercise[]) => {
      setItems(list);
      setAnswers(new Set(defaultAnswers ? list.map((e) => e.id) : []));
      setSolutions(new Set(defaultSolutions ? list.map((e) => e.id) : []));
    },
    [defaultAnswers, defaultSolutions],
  );
  const toggle = (set: Set<string>, id: string) => {
    const n = new Set(set);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  };
  return {
    items,
    setItems,
    replace,
    answers,
    solutions,
    toggleAnswer: (id: string) => setAnswers((s) => toggle(s, id)),
    toggleSolution: (id: string) => setSolutions((s) => toggle(s, id)),
    showAllAnswers: () => setAnswers(new Set(items.map((e) => e.id))),
    // Hiding all answers also conceals detailed solutions, which would expose them.
    hideAllAnswers: () => {
      setAnswers(new Set());
      setSolutions(new Set());
    },
    expandAll: () => setSolutions(new Set(items.map((e) => e.id))),
    collapseAll: () => setSolutions(new Set()),
  };
}

export default function Practice({ mixed, domain = 'math' }: { mixed: boolean; domain?: 'math' | 'cs' }) {
  const t = useT();
  const s = useSettings();
  const favs = useFavorites();
  // Release D (D-66): Computer Science has its own page and categories; Mathematics and Mixed Practice list only
  // mathematics, so CS is never counted or mixed in as mathematics
  const domainCats = domain === 'cs' ? CS_DOMAIN_CATEGORIES : MATH_CATEGORIES;
  // AUD-013: start from the state this page had when the user left it (kept in memory for the open tab)
  const sessionKey = domain === 'cs' ? 'cs' : mixed ? 'mixed' : 'math';
  const [saved] = useState(() => practiceSession(sessionKey));
  const [category, setCategory] = useState(saved?.category ?? (domain === 'cs' ? domainCats[0] : domainCats[4]).id);
  useHashChoice(
    'c',
    useCallback(
      (id) => {
        if (domainCats.some((c) => c.id === id)) setCategory(id);
      },
      [domainCats],
    ),
  );
  const [cats, setCats] = useState<string[]>(saved?.cats ?? ['C01-A', 'C04', 'C13']);
  const [level, setLevel] = useState<Difficulty | 'mixed'>(saved?.level ?? (s.defaultLevel as Difficulty | 'mixed'));
  const [qtyChoice, setQtyChoice] = useState<number | 'custom'>(
    saved?.qtyChoice ?? (QUANTITIES.includes(s.defaultQuantity) ? s.defaultQuantity : 'custom'),
  );
  const [custom, setCustom] = useState(saved?.custom ?? s.defaultQuantity);
  const [source, setSource] = useState<'corpus' | 'generate'>(saved?.source ?? 'corpus');
  const [genOpts, setGenOpts] = useState<GenConstraints>(saved?.genOpts ?? {});
  const space = useOptionSpace(category, level);
  // AUD-014: only for generated batches of one category; options the category or level cannot produce are dropped
  const constraints = useMemo(
    () => (!mixed && source === 'generate' ? applicable(genOpts, space) : undefined),
    [mixed, source, genOpts, space],
  );
  const [seed, setSeed] = useState(saved?.seed ?? newSeed());
  const [mode, setMode] = useState<Mode>(saved?.mode ?? 'batch');
  // FB-05: a hand-over from Results History (retry incorrect / repeat a test) opens the right activity
  const launch = useLaunch();
  const [activity, setActivity] = useState<Activity>(launch ? launch.activity : (saved?.activity ?? 'browse'));
  /** a test is under way: the page shows it alone */
  const [testing, setTesting] = useState(false);
  const [filter, setFilter] = useState(saved?.filter ?? '');
  const [levelFilter, setLevelFilter] = useState<number | 'all'>(saved?.levelFilter ?? 'all');
  const [page, setPage] = useState(saved?.page ?? 0);
  const [pageSize, setPageSize] = useState(saved?.pageSize ?? 50);
  const [single, setSingle] = useState(saved?.single ?? 0);
  const [selected, setSelected] = useState<Set<string>>(saved?.selected ?? new Set());
  const [busy, setBusy] = useState<{ n: number; cancel: () => void; label?: string } | null>(null);
  const [notice, setNotice] = useState<ReactNode>(null);
  // R-011: a refused file whose refused exercises all have a current version — the batch to load if the user accepts
  const [offer, setOffer] = useState<{ batch: Exercise[]; text: string; done: string } | null>(null);
  const [copyContent, setCopyContent] = useState<CopyContent>(saved?.copyContent ?? 'q');
  const [copyFormat, setCopyFormat] = useState<CopyFormat>(saved?.copyFormat ?? 'plain');
  const b = useBatch(s.answersVisible, s.solutionsVisible, launch?.activity === 'practice' ? undefined : saved);
  const [launchedItems] = useState(() => (launch?.activity === 'practice' ? launch.exercises : null));
  // Release A: a Smart Practice, review or Daily Challenge batch keeps its origin (and reasons) only while it is the
  // batch on screen — a new batch is ordinary practice
  const launchedIds = useMemo(() => launchedItems?.map((e) => e.id).join(',') ?? null, [launchedItems]);
  const launchedOrigin =
    launch?.origin && launchedIds !== null && b.items.map((e) => e.id).join(',') === launchedIds
      ? launch.origin
      : undefined;
  useEffect(() => {
    if (launchedItems) b.replace(launchedItems);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the hand-over
  }, [launchedItems]);
  useEffect(() => {
    savePracticeSession(sessionKey, {
      category,
      cats,
      level,
      qtyChoice,
      custom,
      source,
      genOpts,
      seed,
      mode,
      activity,
      filter,
      levelFilter,
      page,
      pageSize,
      single,
      selected,
      copyContent,
      copyFormat,
      items: b.items,
      answers: b.answers,
      solutions: b.solutions,
    });
  });
  const filterRef = useRef<HTMLInputElement>(null);
  /** a new exercise is being made; the batch as it is now, for whatever waited for a script */
  const making = useRef(false);
  const latest = useRef(b.items);
  useEffect(() => {
    latest.current = b.items;
  }, [b.items]);
  const fileRef = useRef<HTMLInputElement>(null);
  const quantity = Math.max(1, Math.min(5000, qtyChoice === 'custom' ? custom : qtyChoice));

  const matches = useCallback(
    (e: Exercise) => {
      const f = filter.trim().toLowerCase();
      return (
        (levelFilter === 'all' || e.difficulty === levelFilter) &&
        (!f ||
          e.id.toLowerCase().includes(f) ||
          e.question.plainText.toLowerCase().includes(f) ||
          e.subcategory.includes(f))
      );
    },
    [filter, levelFilter],
  );
  const visible = useMemo(() => b.items.filter(matches), [b.items, matches]);
  const clearFilter = () => {
    setFilter('');
    setLevelFilter('all');
    setPage(0);
  };
  const noMatch = (
    <EmptyState action={<Btn onClick={clearFilter}>{t('practice.clearFilter')}</Btn>} testId="practice-no-match">
      {t('practice.noMatch', { n: b.items.length })}
    </EmptyState>
  );
  const pages = Math.max(1, Math.ceil(visible.length / pageSize));
  const pageItems = visible.slice(page * pageSize, (page + 1) * pageSize);

  /** FB-05: a test's exercises, from the same selection as a batch (published corpus or generated). */
  const loadForTest = useCallback(
    async (n: number): Promise<Exercise[]> => {
      const list = mixed ? cats : [category];
      if (source === 'corpus') {
        const per = Math.ceil(n / list.length);
        const parts = await Promise.all(list.map((c) => loadFromCorpus(c, level, per, seed)));
        return new Rng(`test|${seed}`).shuffle(parts.flat()).slice(0, n);
      }
      const job = mixed
        ? runInWorker<{ exercises: Exercise[] }>({
            type: 'mixed',
            categories: list,
            difficulty: level,
            quantity: n,
            seed,
          })
        : runInWorker<{ exercises: Exercise[] }>({
            type: 'math',
            categoryId: category,
            difficulty: level,
            quantity: n,
            seed,
            constraints,
          });
      return (await job.promise).result.exercises;
    },
    [mixed, cats, category, source, level, seed, constraints],
  );

  const newBatch = useCallback(async () => {
    setNotice(null);
    // D-77 (O6): options that cannot all hold are named and nothing is generated (no long fruitless search)
    const problem = constraints ? optionProblem(constraints, space) : null;
    if (problem) {
      setNotice(t(`gen.problem.${problem}`));
      return;
    }
    setOffer(null);
    setSelected(new Set());
    setPage(0);
    setSingle(0);
    const list = mixed ? cats : [category];
    list.forEach(pushRecent);
    try {
      if (source === 'corpus') {
        setBusy({ n: 0, cancel: () => {} });
        const per = Math.ceil(quantity / list.length);
        const parts = await Promise.all(list.map((c) => loadFromCorpus(c, level, per, seed)));
        const all = new Rng(`mix|${seed}`).shuffle(parts.flat()).slice(0, quantity);
        b.replace(mixed ? all : parts.flat().slice(0, quantity));
        setNotice(t('practice.loaded', { n: all.length }));
        if (all.length < quantity) setNotice(t('practice.shortfall', { n: all.length, req: quantity }));
      } else {
        const job = mixed
          ? runInWorker<{ exercises: Exercise[]; produced: number; requested: number; exhausted: boolean }>(
              { type: 'mixed', categories: list, difficulty: level, quantity, seed },
              (n) => setBusy((x) => (x ? { ...x, n } : x)),
            )
          : runInWorker<{ exercises: Exercise[]; produced: number; requested: number; exhausted: boolean }>(
              { type: 'math', categoryId: category, difficulty: level, quantity, seed, constraints },
              (n) => setBusy((x) => (x ? { ...x, n } : x)),
            );
        setBusy({ n: 0, cancel: job.cancel });
        const { result } = await job.promise;
        b.replace(result.exercises);
        if (result.exhausted || result.produced < quantity)
          setNotice(t('practice.shortfall', { n: result.produced, req: quantity }));
      }
    } catch (e) {
      if (String(e).includes('cancelled')) setNotice(null);
      else setNotice(isNetworkFailure(e) ? <NotStored /> : t('practice.batchFailed', { why: String(e) }));
    } finally {
      setBusy(null);
    }
  }, [mixed, cats, category, source, quantity, level, seed, constraints, space, b, t]);
  // "New" and the check of an imported file need the generators. They are fetched once the page stands, so that both
  // also work when the connection is lost during the first visit, before the app is stored on the device.
  useEffect(() => void import('../../data/importCheck.ts').catch(() => undefined), []);

  const doCopy = async (onlySelected: boolean) => {
    const list = onlySelected ? b.items.filter((e) => selected.has(e.id)) : visible;
    if (!list.length) return;
    const ok = await copyText(formatExercises(list, copyContent, copyFormat, (k, p) => t(`step.${k}`, p)));
    setNotice(ok ? `${t('common.copied')} (${list.length})` : t('practice.clipboardUnavailable'));
  };

  // the arrows follow the reading direction
  const step = (d: number) =>
    setSingle((i) => Math.max(0, Math.min(visible.length - 1, i + (document.dir === 'rtl' ? -d : d))));
  useShortcuts('practice', {
    showAll: b.showAllAnswers,
    hideAll: b.hideAllAnswers,
    expandAll: b.expandAll,
    collapseAll: b.collapseAll,
    newBatch: () => void newBatch(),
    copySelected: () => void doCopy(true),
    // elsewhere these keys keep their meaning in the browser: back and forward
    ...(mode === 'single' ? { forward: () => step(1), back: () => step(-1) } : {}),
    filter: () => filterRef.current?.focus(),
  });

  // AUD-012: a well-formed file is not trusted; every record is checked against the published corpus or its own
  // seed (offline: the independent verifier) and the whole file is refused if any record fails.
  const onImport = async (f: File | undefined) => {
    if (!f) return;
    setNotice(null);
    setOffer(null);
    let cancelled = false;
    try {
      const list = importBatch(await readFileText(f));
      setBusy({ n: 0, label: 'practice.checking', cancel: () => (cancelled = true) });
      const check = await import('../../data/importCheck.ts').catch(() => null);
      if (!check) return setNotice(t('practice.checkFailed'));
      const { reverifyImported, withCurrentVersions } = check;
      const { accepted, rejected } = await reverifyImported(list, loadById, (n) => {
        if (cancelled) throw new Error('cancelled');
        setBusy((x) => (x ? { ...x, n } : x));
      });
      if (cancelled) throw new Error('cancelled');
      const done = (list: Exercise[]) => {
        const partial = list.filter((e) => e.provenance.importCheck === 'verifier').length;
        const current = list.filter((e) => e.provenance.importCheck === 'current').length;
        return (
          t('practice.importedN', { n: list.length }) +
          (current ? ` ${t('practice.importedCurrent', { n: current })}` : '') +
          (partial ? ` ${t('practice.importedPartial', { n: partial })}` : '')
        );
      };
      if (rejected.length) {
        const [first] = rejected;
        const why = t(`import.reject.${first.reason}`, { n: first.index + 1, id: first.id });
        const refused = t('practice.invalidFile', {
          why: rejected.length > 1 ? `${why}; ${t('import.reject.more', { n: rejected.length - 1 })}` : why,
        });
        // R-011: offer the current version of the refused exercises (never the file's content) when all of them have one
        const batch = withCurrentVersions({ accepted, rejected });
        if (batch)
          setOffer({
            batch,
            text: `${refused} ${t('import.offer', { n: rejected.length, total: list.length })}`,
            done: done(batch),
          });
        else setNotice(refused);
        return;
      }
      b.replace(accepted);
      setPage(0);
      setSingle(0);
      setSelected(new Set());
      setNotice(done(accepted));
    } catch (e) {
      if (String(e).includes('cancelled')) setNotice(null);
      else
        setNotice(
          t('practice.invalidFile', {
            why: e instanceof ImportError ? t(`import.error.${e.code}`, e.params) : (e as Error).message,
          }),
        );
    } finally {
      setBusy(null);
    }
  };
  const isFav = (id: string) => favs.some((f) => f.id === id);
  const fav = (e: Exercise) =>
    toggleFavorite({
      id: e.id,
      category: e.category,
      kind: 'math',
      ...(e.id.startsWith('G-') ? { seed: e.seed, difficulty: e.difficulty } : {}),
    });
  const catName = (id: string) => {
    const c = ALL_CATEGORIES.find((x) => x.id === id)!;
    return t.lang === 'ar' ? c.nameAr : c.nameEn;
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        route={domain === 'cs' ? 'cs' : mixed ? 'mixed' : 'math'}
        title={domain === 'cs' ? t('nav.cs') : mixed ? t('nav.mixed') : t('nav.mathematics')}
        intro={activity !== 'browse' ? t(`assess.activity.${activity}.note`) : undefined}
        actions={
          <div
            role="radiogroup"
            aria-label={t('assess.activity')}
            className="inline-flex rounded-md border border-control bg-surface p-0.5"
            data-testid="activity"
          >
            {(['browse', 'practice', 'test'] as const).map((a) => (
              <button
                key={a}
                type="button"
                role="radio"
                aria-checked={activity === a}
                onClick={() => setActivity(a)}
                className={`focus-ring rounded px-3 py-1 text-sm ${activity === a ? 'bg-accent text-accent-ink' : 'hover:bg-muted'}`}
              >
                {t(`assess.activity.${a}`)}
              </button>
            ))}
          </div>
        }
      />
      {!mixed && !testing && <LessonLink covers={category} />}
      {!mixed && !testing && <LabLink category={category} />}
      {!mixed && !testing && <RelatedLink covers={category} />}
      <Card className={testing ? 'hidden' : ''}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {mixed ? (
            <fieldset className="col-span-2 sm:col-span-3 lg:col-span-6">
              <legend className="mb-1 text-sm text-sub">{t('practice.categories')}</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {domainCats.map((c) => (
                  <label key={c.id} className="inline-flex items-center gap-1.5 text-sm">
                    <input
                      type="checkbox"
                      checked={cats.includes(c.id)}
                      onChange={(e) => setCats((x) => (e.target.checked ? [...x, c.id] : x.filter((y) => y !== c.id)))}
                    />
                    {catName(c.id)}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : (
            <Field label={t('common.category')} className="col-span-2">
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                {domainCats.map((c) => (
                  <option key={c.id} value={c.id}>{`${c.id} · ${catName(c.id)}`}</option>
                ))}
              </Select>
            </Field>
          )}
          <Field label={t('common.difficulty')}>
            <Select
              value={String(level)}
              onChange={(e) => setLevel(e.target.value === 'mixed' ? 'mixed' : (Number(e.target.value) as Difficulty))}
            >
              {[1, 2, 3, 4, 5].map((l) => (
                <option key={l} value={l}>{`L${l} · ${t(`level.${l}`)}`}</option>
              ))}
              <option value="mixed">{t('common.mixed')}</option>
            </Select>
          </Field>
          <Field label={t('common.quantity')}>
            <div className="flex gap-1">
              <Select
                value={String(qtyChoice)}
                onChange={(e) => setQtyChoice(e.target.value === 'custom' ? 'custom' : Number(e.target.value))}
              >
                {QUANTITIES.map((q) => (
                  <option key={q} value={q}>
                    {q.toLocaleString(t.lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en')}
                  </option>
                ))}
                <option value="custom">{t('common.custom')}</option>
              </Select>
              {qtyChoice === 'custom' && (
                <NumInput
                  min={1}
                  max={5000}
                  value={custom}
                  onValue={setCustom}
                  className="w-20 px-2"
                  aria-label={t('common.custom')}
                  data-testid="practice-custom"
                />
              )}
            </div>
          </Field>
          <Field label={t('practice.source')}>
            <Select value={source} onChange={(e) => setSource(e.target.value as 'corpus' | 'generate')}>
              <option value="corpus">{t('practice.source.corpus')}</option>
              <option value="generate">{t('practice.source.generate')}</option>
            </Select>
          </Field>
          <Field label={t('common.seed')}>
            <div className="flex gap-1">
              <input
                value={seed}
                onChange={(e) => setSeed(e.target.value.slice(0, 64))}
                className="focus-ring w-full min-w-0 rounded-md border border-control bg-surface px-2 py-1.5 text-sm code"
                dir="ltr"
              />
              <IconBtn label={t('practice.newSeed')} onClick={() => setSeed(newSeed())}>
                <RefreshCw size={14} />
              </IconBtn>
            </div>
          </Field>
          {!mixed && source === 'generate' && (
            <GenOptionsPanel space={space} value={constraints ?? {}} onChange={setGenOpts} />
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {activity !== 'test' && (
            <Btn variant="primary" onClick={() => void newBatch()} disabled={!!busy || (mixed && cats.length === 0)}>
              {t('practice.newBatch')}
            </Btn>
          )}
          {busy && (
            <>
              <span className="text-sm text-sub" role="status">
                {t(busy.label ?? 'practice.generating', { n: busy.n })}
              </span>
              <Btn variant="ghost" onClick={busy.cancel}>
                <X size={14} /> {t('practice.cancel')}
              </Btn>
            </>
          )}
          <span className="ms-auto" />
          {/* R-018: on a small phone the label goes above the select and the select may shrink to the screen */}
          {activity !== 'test' && (
            <Field label={t('practice.mode')} className="!flex-row min-w-0 max-w-full flex-wrap items-center gap-2">
              <Select
                value={mode}
                onChange={(e) => setMode(e.target.value as Mode)}
                data-testid="mode"
                className="min-w-0 max-w-full"
              >
                <option value="batch">{t('practice.mode.batch')}</option>
                <option value="single">{t('practice.mode.single')}</option>
                <option value="questions">{t('practice.mode.questions')}</option>
                <option value="solutions">{t('practice.mode.solutions')}</option>
              </Select>
            </Field>
          )}
        </div>
        {notice && (
          <p className="mt-2 text-sm text-sub" role="status">
            {notice}
          </p>
        )}
        {offer && (
          <div className="mt-2 flex flex-col gap-2" data-testid="import-offer">
            <p className="text-sm text-sub" role="status">
              {offer.text}
            </p>
            <div className="flex flex-wrap gap-2">
              <Btn
                variant="primary"
                onClick={() => {
                  b.replace(offer.batch);
                  setPage(0);
                  setSingle(0);
                  setSelected(new Set());
                  setNotice(offer.done);
                  setOffer(null);
                }}
              >
                {t('import.offer.load')}
              </Btn>
              <Btn variant="ghost" onClick={() => setOffer(null)}>
                <X size={14} /> {t('practice.cancel')}
              </Btn>
            </div>
          </div>
        )}
      </Card>

      {activity === 'practice' && (
        <PracticeRunner
          items={b.items}
          shows={matches}
          noMatch={noMatch}
          single={mode === 'single'}
          language={t.lang}
          origin={launchedOrigin}
          resume={launch?.activity === 'practice' ? launch.resumeSession : null}
        />
      )}
      {activity === 'test' && (
        <TestRunner
          config={{ categories: mixed ? cats : [category], level, quantity, source, seed }}
          load={loadForTest}
          language={t.lang}
          launch={launch?.activity === 'test' ? launch : null}
          onRunning={setTesting}
          onRetryIncorrect={(list) => {
            b.replace(list);
            setActivity('practice');
          }}
        />
      )}
      {activity === 'browse' && b.items.length > 0 && (
        <div className="no-print flex flex-wrap items-center gap-1.5">
          {mode !== 'questions' && (
            <>
              <Btn onClick={b.showAllAnswers}>
                <Eye size={14} /> {t('practice.showAllAnswers')}
              </Btn>
              <Btn onClick={b.hideAllAnswers}>
                <EyeOff size={14} /> {t('practice.hideAllAnswers')}
              </Btn>
            </>
          )}
          <Btn onClick={b.expandAll}>
            <ChevronDown size={14} /> {t('practice.expandAll')}
          </Btn>
          <Btn onClick={b.collapseAll}>
            <ChevronUp size={14} /> {t('practice.collapseAll')}
          </Btn>
          <Btn onClick={() => b.setItems((x) => new Rng(`shuffle|${seed}|${Date.now()}`).shuffle(x.slice()))}>
            <Shuffle size={14} /> {t('practice.shuffle')}
          </Btn>
          <Btn onClick={() => b.setItems((x) => x.slice().sort((p, q) => p.id.localeCompare(q.id)))}>
            <SortAsc size={14} /> {t('practice.sort')}
          </Btn>
          <Btn onClick={() => download(`algevia-batch-${seed}.json`, exportBatch(b.items))}>
            <FileDown size={14} /> {t('practice.saveJson')}
          </Btn>
          <Btn onClick={() => fileRef.current?.click()}>
            <FileUp size={14} /> {t('practice.loadJson')}
          </Btn>
        </div>
      )}
      {activity === 'browse' && b.items.length === 0 && (
        <div className="flex flex-wrap gap-2">
          <Btn onClick={() => fileRef.current?.click()}>
            <FileUp size={14} /> {t('practice.loadJson')}
          </Btn>
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => void onImport(e.target.files?.[0])}
      />

      {activity !== 'test' && b.items.length > 0 && (
        <div className="no-print flex flex-wrap items-end gap-2">
          {/* R-018: a text input is 20 characters wide by default (311 px in Arabic); it may shrink to the screen */}
          <Field label={t('practice.filter')} className="min-w-0 max-w-full">
            <input
              ref={filterRef}
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setPage(0);
              }}
              className="focus-ring min-w-0 max-w-full rounded-md border border-control bg-surface px-2 py-1.5 text-sm"
            />
          </Field>
          <Field label={t('common.level')}>
            <Select
              value={String(levelFilter)}
              onChange={(e) => {
                setLevelFilter(e.target.value === 'all' ? 'all' : Number(e.target.value));
                setPage(0);
              }}
            >
              <option value="all">{t('common.all')}</option>
              {[1, 2, 3, 4, 5].map((l) => (
                <option key={l} value={l}>{`L${l}`}</option>
              ))}
            </Select>
          </Field>
          <Btn variant="ghost" onClick={clearFilter}>
            {t('practice.clearFilter')}
          </Btn>
          <Field label={t('practice.copyWhat')}>
            <Select value={copyContent} onChange={(e) => setCopyContent(e.target.value as CopyContent)}>
              <option value="q">{t('practice.copy.q')}</option>
              <option value="qa">{t('practice.copy.qa')}</option>
              <option value="qs">{t('practice.copy.qs')}</option>
            </Select>
          </Field>
          <Field label={t('practice.format')}>
            <Select value={copyFormat} onChange={(e) => setCopyFormat(e.target.value as CopyFormat)}>
              <option value="plain">{t('practice.copyFormat.plain')}</option>
              <option value="markdown">Markdown</option>
              <option value="latex">LaTeX</option>
              <option value="json">JSON</option>
            </Select>
          </Field>
          <Btn onClick={() => void doCopy(true)} disabled={!selected.size}>
            <Copy size={14} /> {t('practice.copySelected')} ({selected.size})
          </Btn>
          <Btn onClick={() => void doCopy(false)}>
            <Copy size={14} /> {t('practice.copyAll')}
          </Btn>
        </div>
      )}

      {activity !== 'browse' ? null : b.items.length === 0 ? (
        <EmptyState>{t('practice.empty')}</EmptyState>
      ) : !visible.length ? (
        noMatch
      ) : mode === 'single' ? (
        <SingleView
          ex={visible[Math.min(single, visible.length - 1)]}
          index={Math.min(single, visible.length - 1)}
          total={visible.length}
          onPrev={() => setSingle((i) => Math.max(0, i - 1))}
          onNext={() => setSingle((i) => Math.min(visible.length - 1, i + 1))}
          onNew={async () => {
            // AUD-019: `single` counts in the filtered list; the new exercise goes right after the current one in
            // the batch, and if it does not match the filter the filter is cleared so that it can be shown
            if (making.current) return;
            making.current = true;
            const cur = visible[Math.min(single, visible.length - 1)];
            const slow = setTimeout(() => setNotice(t('common.loading')), 300); // only a first visit waits for them
            const made = await generators().catch(() => null);
            clearTimeout(slow);
            making.current = false;
            setNotice(made ? null : t('practice.newFailed'));
            const now = latest.current;
            const at = now.indexOf(cur) + 1;
            if (!made || !at) return; // or another batch was made meanwhile
            const created = made.generateBatch({
              categoryId: cur.category,
              difficulty: cur.difficulty,
              quantity: 1,
              seed: newSeed(),
              idPrefix: 'G-',
              avoid: new Set(now.map((e) => e.fingerprint)),
            }).exercises[0];
            if (!created) return;
            const next = [...now.slice(0, at), created, ...now.slice(at)];
            const keepFilter = matches(created);
            if (!keepFilter) {
              setFilter('');
              setLevelFilter('all');
            }
            b.setItems(next);
            setSingle((keepFilter ? next.filter(matches) : next).indexOf(created));
          }}
          answerShown={(id) => b.answers.has(id)}
          solutionShown={(id) => b.solutions.has(id)}
          toggleAnswer={b.toggleAnswer}
          toggleSolution={b.toggleSolution}
          fav={fav}
          isFav={isFav}
        />
      ) : (
        <>
          <BatchList
            items={pageItems}
            offset={page * pageSize}
            mode={mode}
            answers={b.answers}
            solutions={b.solutions}
            toggleAnswer={b.toggleAnswer}
            toggleSolution={b.toggleSolution}
            selected={selected}
            toggleSelect={(id) =>
              setSelected((x) => {
                const n = new Set(x);
                if (n.has(id)) n.delete(id);
                else n.add(id);
                return n;
              })
            }
            fav={fav}
            isFav={isFav}
          />
          <Pager page={page} pages={pages} onPage={(p) => setPage(p)}>
            <span className="text-sub">{t('practice.generated', { n: visible.length })}</span>
            <Field label={t('practice.pageSize')} className="!flex-row items-center gap-2">
              <Select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(0);
                }}
              >
                {PAGE_SIZES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </Select>
            </Field>
          </Pager>
        </>
      )}
      <p className="text-xs text-sub">{t('practice.noteSecurity')}</p>
    </div>
  );
}

interface RowProps {
  answers: Set<string>;
  solutions: Set<string>;
  toggleAnswer: (id: string) => void;
  toggleSolution: (id: string) => void;
  fav: (e: Exercise) => void;
  isFav: (id: string) => boolean;
}

/** Offline, and the exercises are not stored here: what still works, and the way to the downloads. */
function NotStored() {
  const t = useT();
  return (
    <>
      {t('practice.offlineNotCached')}{' '}
      <a href="#/offline" className="focus-ring rounded text-accent underline underline-offset-2">
        {t('nav.offline')}
      </a>
    </>
  );
}
function Instruction({ ex }: { ex: Exercise }) {
  const t = useT();
  return <p className="mb-1 text-xs text-sub">{t(ex.question.instructionKey)}</p>;
}

function AnswerCell({ ex, shown, toggle }: { ex: Exercise; shown: boolean; toggle: () => void }) {
  const t = useT();
  return (
    <div className="flex items-start gap-1">
      <IconBtn
        label={`${shown ? t('practice.hideAnswer') : t('practice.showAnswer')} ${ex.id}`}
        aria-pressed={shown}
        onClick={toggle}
      >
        {shown ? <EyeOff size={16} /> : <Eye size={16} />}
      </IconBtn>
      <div className="min-w-0 flex-1 pt-1" data-testid="answer">
        {shown ? <MathTex tex={ex.answer.latex} /> : <span className="answer-hidden">{t('practice.hidden')}</span>}
      </div>
    </div>
  );
}

function BatchList({
  items,
  offset,
  mode,
  selected,
  toggleSelect,
  ...r
}: RowProps & {
  items: Exercise[];
  offset: number;
  mode: Mode;
  selected: Set<string>;
  toggleSelect: (id: string) => void;
}) {
  const t = useT();
  const compact = useSettings().density === 'compact';
  // AUD-030: in compact density, an instruction every exercise of the page shares is shown once above the table
  const shared =
    compact && items.length > 1 && items.every((e) => e.question.instructionKey === items[0].question.instructionKey)
      ? items[0].question.instructionKey
      : null;
  // R-013: the size a row not yet laid out takes (content-visibility), scaled like the interface
  const narrow = typeof matchMedia !== 'undefined' && matchMedia('(max-width: 767px)').matches;
  const estimate = (ex: Exercise, answer: boolean, open: boolean) => ({
    containIntrinsicSize: `auto calc(${estimateRowPx(ex, answer, open, narrow, { compact, instruction: !shared })}px * var(--ui-scale, 1))`,
  });
  if (mode === 'solutions')
    return (
      <div className="flex flex-col gap-3">
        {items.map((ex, i) => {
          const open = r.solutions.has(ex.id);
          return (
            <article
              key={ex.id}
              className="exercise-item rounded-lg border border-line bg-surface p-3"
              style={estimate(ex, true, open)}
              data-testid="exercise"
            >
              <Header ex={ex} n={offset + i + 1} selected={selected} toggleSelect={toggleSelect} {...r} />
              <Instruction ex={ex} />
              <QuestionTex ex={ex} display />
              <div className="mt-1 text-sm">
                <span className="text-sub">{t('practice.col.answer')}: </span>
                <MathTex tex={ex.answer.latex} />
              </div>
              <Btn variant="ghost" className="mt-1" aria-expanded={open} onClick={() => r.toggleSolution(ex.id)}>
                {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}{' '}
                {open ? t('practice.hideSolution') : t('practice.showSolution')}
              </Btn>
              {open && (
                <div className="mt-2">
                  <Steps steps={ex.solutionSteps} />
                  <Verification ex={ex} />
                </div>
              )}
            </article>
          );
        })}
      </div>
    );
  return (
    <>
      {shared && (
        <p id="batch-instruction" className="mb-1 text-sm text-sub" data-testid="batch-instruction">
          {t(shared)}
        </p>
      )}
      <div
        className="overflow-hidden rounded-lg border border-line bg-surface"
        role="table"
        aria-label={t('practice.title')}
        aria-describedby={shared ? 'batch-instruction' : undefined}
      >
        <div role="row" className="batch-row hidden border-b border-line bg-muted text-sm font-medium text-sub md:flex">
          <div role="columnheader" className="cell batch-no">
            {t('practice.col.no')}
          </div>
          <div role="none" className="batch-main">
            <div role="columnheader" className="cell batch-q">
              {t('practice.col.exercise')}
            </div>
            <div role="columnheader" className="cell batch-a">
              {t('practice.col.answer')}
            </div>
            {mode !== 'questions' && (
              <div role="columnheader" className="cell batch-s">
                {t('practice.col.solution')}
              </div>
            )}
          </div>
        </div>
        {items.map((ex, i) => {
          const open = r.solutions.has(ex.id);
          const ansShown = r.answers.has(ex.id);
          return (
            <div
              key={ex.id}
              role="rowgroup"
              className="exercise-item border-b border-line last:border-b-0"
              style={estimate(ex, ansShown, open)}
              data-testid="exercise"
              data-id={ex.id}
            >
              <div role="row" className="batch-row flex">
                <div role="cell" className="cell batch-no flex flex-col items-center gap-1 text-sm text-sub">
                  <span>{offset + i + 1}</span>
                  <input
                    type="checkbox"
                    aria-label={`${t('practice.select')} ${ex.id}`}
                    checked={selected.has(ex.id)}
                    onChange={() => toggleSelect(ex.id)}
                  />
                </div>
                {/* question, answer and solution sit side by side when the formula fits, and wrap below it when it does not (AUD-006) */}
                <div role="none" className="batch-main">
                  <div role="cell" className="cell batch-q">
                    <div className="batch-meta mb-1 flex flex-wrap items-center gap-2 text-xs">
                      <code className="text-sub">{ex.id}</code>
                      <LevelBadge level={ex.difficulty} />
                      <ImportedBadge ex={ex} />
                      <span className="text-sub">{t('hw.label', { v: t(`hw.${ex.handwritingIntensity}`) })}</span>
                      <IconBtn
                        label={r.isFav(ex.id) ? t('practice.unfavorite') : t('practice.favorite')}
                        aria-pressed={r.isFav(ex.id)}
                        onClick={() => r.fav(ex)}
                        className="batch-fav h-6 w-6"
                      >
                        <Star size={14} fill={r.isFav(ex.id) ? 'currentColor' : 'none'} />
                      </IconBtn>
                    </div>
                    {!shared && <Instruction ex={ex} />}
                    <QuestionTex ex={ex} />
                  </div>
                  <div role="cell" className="cell batch-a border-s border-dashed border-line">
                    {mode === 'questions' && !ansShown ? (
                      <Btn
                        variant="ghost"
                        onClick={() => r.toggleAnswer(ex.id)}
                        aria-label={`${t('practice.showAnswer')} ${ex.id}`}
                      >
                        <Eye size={14} /> {t('practice.showAnswer')}
                      </Btn>
                    ) : (
                      <AnswerCell ex={ex} shown={ansShown} toggle={() => r.toggleAnswer(ex.id)} />
                    )}
                  </div>
                  {mode !== 'questions' && (
                    <div role="cell" className="cell batch-s">
                      <Btn
                        variant="ghost"
                        aria-expanded={open}
                        aria-label={`${open ? t('practice.hideSolution') : t('practice.showSolution')} ${ex.id}`}
                        onClick={() => r.toggleSolution(ex.id)}
                      >
                        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />} {t('practice.col.solution')}
                      </Btn>
                    </div>
                  )}
                </div>
              </div>
              {open && mode !== 'questions' && (
                <div className="border-t border-line bg-muted/40 px-4 py-3" data-testid="solution">
                  <Steps steps={ex.solutionSteps} />
                  <Verification ex={ex} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

function Verification({ ex }: { ex: Exercise }) {
  const t = useT();
  return (
    <p className="mt-2 text-xs text-sub">
      {t('practice.verification')}: {ex.verification?.passed ? '✓' : '✗'} {(ex.verification?.checks ?? []).join(', ')}
      {ex.provenance?.source === 'legacy-import' && (
        <> · {t('practice.provenance.legacy', { id: ex.provenance.legacyId ?? '' })}</>
      )}
      {ex.provenance?.importCheck && <> · {t(`import.check.${ex.provenance.importCheck}`)}</>}
    </p>
  );
}

/** AUD-012: marks an exercise that came from an imported file and says how it was re-checked. */
function ImportedBadge({ ex }: { ex: Exercise }) {
  const t = useT();
  const check = ex.provenance?.importCheck;
  if (!check) return null;
  const partial = check === 'verifier';
  const current = check === 'current';
  return (
    <span
      data-testid="imported"
      data-check={check}
      title={t(`import.check.${check}`)}
      className={`rounded border px-1.5 py-0.5 text-xs ${partial ? 'border-dashed border-sub text-sub' : 'border-accent/60 text-accent'}`}
    >
      {t('import.badge')}
      {partial && <> · {t('import.badge.partial')}</>}
      {current && <> · {t('import.badge.current')}</>}
    </span>
  );
}

function Header({
  ex,
  n,
  selected,
  toggleSelect,
  fav,
  isFav,
}: { ex: Exercise; n: number; selected: Set<string>; toggleSelect: (id: string) => void } & Pick<
  RowProps,
  'fav' | 'isFav'
>) {
  const t = useT();
  return (
    <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
      <input
        type="checkbox"
        aria-label={`${t('practice.select')} ${ex.id}`}
        checked={selected.has(ex.id)}
        onChange={() => toggleSelect(ex.id)}
      />
      <span className="font-semibold">{n}.</span>
      <code className="text-sub">{ex.id}</code>
      <LevelBadge level={ex.difficulty} />
      <ImportedBadge ex={ex} />
      <IconBtn
        label={isFav(ex.id) ? t('practice.unfavorite') : t('practice.favorite')}
        onClick={() => fav(ex)}
        className="h-6 w-6"
      >
        <Star size={14} fill={isFav(ex.id) ? 'currentColor' : 'none'} />
      </IconBtn>
    </div>
  );
}

function SingleView(
  p: Omit<RowProps, 'answers' | 'solutions'> & {
    ex: Exercise;
    index: number;
    total: number;
    onPrev: () => void;
    onNext: () => void;
    onNew: () => void;
    answerShown: (id: string) => boolean;
    solutionShown: (id: string) => boolean;
  },
) {
  const t = useT();
  const { ex } = p;
  const rtl = t.lang === 'ar';
  const shown = p.answerShown(ex.id);
  const sol = p.solutionShown(ex.id);
  return (
    <Card>
      <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
        <code className="text-sub">{ex.id}</code>
        <LevelBadge level={ex.difficulty} />
        <ImportedBadge ex={ex} />
        <span className="text-sub" dir="ltr">{`${p.index + 1} / ${p.total}`}</span>
        <IconBtn label={p.isFav(ex.id) ? t('practice.unfavorite') : t('practice.favorite')} onClick={() => p.fav(ex)}>
          <Star size={16} fill={p.isFav(ex.id) ? 'currentColor' : 'none'} />
        </IconBtn>
      </div>
      <Instruction ex={ex} />
      <div className="py-3">
        <QuestionTex ex={ex} display />
      </div>
      <AnswerCell ex={ex} shown={shown} toggle={() => p.toggleAnswer(ex.id)} />
      <SqlSandbox key={ex.id} ex={ex} />
      <Btn variant="ghost" className="mt-2" aria-expanded={sol} onClick={() => p.toggleSolution(ex.id)}>
        {sol ? <ChevronUp size={14} /> : <ChevronDown size={14} />}{' '}
        {sol ? t('practice.hideSolution') : t('practice.showSolution')}
      </Btn>
      {sol && (
        <div className="mt-2">
          <Steps steps={ex.solutionSteps} />
          <Verification ex={ex} />
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Btn onClick={p.onPrev} disabled={p.index === 0}>
          {rtl ? <ChevronRight size={14} /> : <ChevronLeft size={14} />} {t('practice.prevEx')}
        </Btn>
        <Btn onClick={p.onNext} disabled={p.index >= p.total - 1}>
          {t('practice.nextEx')} {rtl ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
        </Btn>
        <Btn variant="primary" onClick={p.onNew}>
          <RefreshCw size={14} /> {t('practice.newEx')}
        </Btn>
      </div>
    </Card>
  );
}
