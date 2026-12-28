// Algevia 3.5 Release N (D-76): the Tests page — one place to build a test (subject, categories, kind, difficulty as
// one level, mixed or a custom distribution, size, source, time limit), keep it as a template, start a template and
// compare repeated tests side by side. The test itself still runs in the Mathematics page's test runner, with the
// same scoring (scoring.ts); nothing here grades anything.
import { useCallback, useMemo, useState } from 'react';
import { useHashChoice, useHashValue } from '../useHashParam.ts';
import { Play, Save } from 'lucide-react';
import type { Difficulty, Exercise } from '../../core/types.ts';
import { ALL_CATEGORIES } from '../../engines/math/registry.ts';
import { setLaunch } from '../../learning/launch.ts';
import { testGroups } from '../../learning/progress.ts';
import { readExam } from '../../learning/exam.ts';
import { useItems, useSessions, type PersonalItem } from '../../learning/store.ts';
import {
  loadTest,
  questionCount,
  resolveDistribution,
  SPEED_DEFAULTS,
  TEST_KINDS,
  TIME_LIMITS,
  type DistributionResult,
} from '../../learning/tests.ts';
import type { TestConfig, TestKind } from '../../learning/types.ts';
import {
  deleteWorkspaceItem,
  saveTemplate,
  TEMPLATE_KIND,
  templateConfig,
  type TestTemplate,
} from '../../learning/workspace.ts';
import { Btn, Card, DeleteButton, Field, Select, useT } from '../kit.tsx';
import { Loading, PageHeader, TableFrame, Tabs } from '../parts.tsx';
import { catName } from '../learning.tsx';
import { ExamSetup, newExam } from './ExamSetup.tsx';
import { fmtDuration } from './MathAssess.tsx';

type Domain = 'math' | 'cs';
type LevelMode = 'fixed' | 'mixed' | 'counts' | 'percent';
const CATEGORY_IDS = ALL_CATEGORIES.map((c) => c.id);
const isCs = (id: string) => /^CS\d/.test(id);
const LEVELS = [1, 2, 3, 4, 5] as const;
const firstOf = (d: Domain) => ALL_CATEGORIES.find((c) => isCs(c.id) === (d === 'cs'))!.id;
/** A new test draws new questions (a template keeps the choices, not the seed). */
const newSeed = () => String(Date.now());

/** Opens the test runner with these exercises (the Computer Science page for a Computer Science test). */
function openTest(exercises: Exercise[], config: TestConfig, counts?: number[]) {
  setLaunch({ activity: 'test', exercises, config, counts });
  location.hash = config.categories.every(isCs) ? '#/cs' : '#/math';
}

export default function TestsPage() {
  const t = useT();
  const sessions = useSessions();
  const templates = ((useItems(TEMPLATE_KIND) ?? []) as PersonalItem<TestTemplate>[]).sort(
    (a, b) => b.updatedAt - a.updatedAt,
  );
  const [domain, setDomain] = useState<Domain>('math');
  const [cats, setCats] = useState<string[]>(() => [firstOf('math')]);
  // a link can choose the category (#/tests?c=C07), as lessons do
  useHashChoice(
    'c',
    useCallback((id) => {
      if (!ALL_CATEGORIES.some((c) => c.id === id)) return;
      setDomain(isCs(id) ? 'cs' : 'math');
      setCats([id]);
    }, []),
  );
  const view = useHashValue('v') === 'exam' ? 'exam' : 'test';
  const [kind, setKind] = useState<TestKind>('standard');
  const [levelMode, setLevelMode] = useState<LevelMode>('fixed');
  const [level, setLevel] = useState<Difficulty>(2);
  const [values, setValues] = useState<number[]>([2, 3, 3, 2, 0]);
  const [quantity, setQuantity] = useState(10);
  const [source, setSource] = useState<'corpus' | 'generate'>('corpus');
  const [limit, setLimit] = useState(0);
  const [name, setName] = useState('');
  const [draft, setDraft] = useState(newExam);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [group, setGroup] = useState<string>('');

  const shown = ALL_CATEGORIES.filter((c) => isCs(c.id) === (domain === 'cs'));
  const dist: DistributionResult | null =
    kind !== 'diagnostic' && (levelMode === 'counts' || levelMode === 'percent')
      ? resolveDistribution({ mode: levelMode, values, quantity })
      : null;
  const distError = dist && 'error' in dist ? dist.error : null;

  const config = (): TestConfig => {
    const qty = kind === 'speed' && levelMode !== 'counts' ? quantity || SPEED_DEFAULTS.quantity : quantity;
    const base: TestConfig = {
      categories: cats,
      level: levelMode === 'fixed' ? level : 'mixed',
      quantity: dist && 'counts' in dist ? dist.quantity : qty,
      source,
      seed: newSeed(),
      ...(kind !== 'standard' ? { kind } : {}),
      ...(limit > 0 ? { timeLimitMin: limit } : kind === 'speed' ? { timeLimitMin: SPEED_DEFAULTS.timeLimitMin } : {}),
      ...(dist && 'counts' in dist ? { distribution: dist.counts } : {}),
    };
    return base;
  };
  const invalid = !cats.length || !!distError;

  const start = async (c: TestConfig) => {
    setBusy(true);
    setMsg(null);
    try {
      const got = await loadTest(c);
      const n = got.exercises.length;
      if (!n) throw new Error(t('practice.empty'));
      if (n < questionCount(c)) setMsg(t('tests.fewer', { n, q: questionCount(c) }));
      openTest(got.exercises, got.config, got.counts);
    } catch (e) {
      setMsg(String((e as Error).message ?? e));
      setBusy(false);
    }
  };

  const groups = useMemo(() => (sessions ? testGroups(sessions) : []), [sessions]);
  const repeated = groups.filter((g) => g.runs.length > 1);
  const chosen = repeated.find((g) => g.key === group) ?? repeated[0];
  const groupLabel = (c: TestConfig) => {
    const exam = c.exam && readExam(c.exam, CATEGORY_IDS); // stored values are untrusted
    return [
      exam ? exam.title || t('exam.tab.exam') : t(`test.kind.${c.kind ?? 'standard'}`),
      exam ? t('exam.nSections', { n: exam.sections.length }) : '',
      c.categories.length > 2 ? t('tests.nCategories', { n: c.categories.length }) : c.categories.join(', '),
      c.distribution
        ? c.distribution
            .map((n, i) => (n ? `L${i + 1}×${n}` : ''))
            .filter(Boolean)
            .join(' ')
        : c.level === 'mixed'
          ? t('tests.level.mixed')
          : `L${c.level}`,
      t('prog.questions', { n: c.quantity }),
      c.timeLimitMin ? t('test.minutes', { n: c.timeLimitMin }) : '',
    ]
      .filter(Boolean)
      .join(' · ');
  };
  const date = (ms: number) =>
    new Date(ms).toLocaleDateString(t.lang === 'ar' ? 'ar' : 'en', { day: 'numeric', month: 'short', year: 'numeric' });

  const message = (
    <>
      {busy && <Loading lines={1} className="mt-2" />}
      {msg && (
        <p className="mt-2 text-sm text-sub" role="status" data-testid="tests-message">
          {msg}
        </p>
      )}
    </>
  );

  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="tests" title={t('nav.tests')} intro={t('tests.intro')} />

      <Tabs
        label={t('nav.tests')}
        testId="tests-view"
        value={view}
        onChange={(v) => void (location.hash = v === 'exam' ? '#/tests?v=exam' : '#/tests')}
        items={[
          { id: 'test', label: t('exam.tab.test') },
          { id: 'exam', label: t('exam.tab.exam') },
        ]}
      />

      {view === 'exam' && (
        <ExamSetup
          draft={draft}
          onChange={setDraft}
          busy={busy}
          onStart={(c) => void start(c)}
          onSave={(title, c) => void saveTemplate(title, c).then(() => setMsg(t('test.templateSaved')))}
        />
      )}
      {view === 'exam' && message}
      {view === 'test' && (
        <Card title={t('tests.build')}>
          <div className="flex flex-wrap items-end gap-3">
            <Field label={t('perf.domain')}>
              <Select
                value={domain}
                onChange={(e) => {
                  const d = e.target.value as Domain;
                  setDomain(d);
                  setCats([firstOf(d)]);
                }}
                data-testid="tests-domain"
              >
                <option value="math">{t('perf.activity.math')}</option>
                <option value="cs">{t('nav.cs')}</option>
              </Select>
            </Field>
            <Field label={t('tests.kind')}>
              <Select value={kind} onChange={(e) => setKind(e.target.value as TestKind)} data-testid="tests-kind">
                {TEST_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(`test.kind.${k}`)}
                  </option>
                ))}
              </Select>
            </Field>
            {kind !== 'diagnostic' && (
              <Field label={t('tests.difficulty')}>
                <Select
                  value={levelMode}
                  onChange={(e) => setLevelMode(e.target.value as LevelMode)}
                  data-testid="tests-level-mode"
                >
                  <option value="fixed">{t('tests.level.fixed')}</option>
                  <option value="mixed">{t('tests.level.mixed')}</option>
                  <option value="counts">{t('tests.level.counts')}</option>
                  <option value="percent">{t('tests.level.percent')}</option>
                </Select>
              </Field>
            )}
            {kind !== 'diagnostic' && levelMode === 'fixed' && (
              <Field label={t('common.level')}>
                <Select value={level} onChange={(e) => setLevel(Number(e.target.value) as Difficulty)}>
                  {LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            {kind !== 'diagnostic' && levelMode !== 'counts' && (
              <Field label={t('tests.quantity')}>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Math.min(100, Math.round(Number(e.target.value) || 1))))}
                  className="focus-ring w-24 rounded-md border border-control bg-surface px-2 py-1.5 text-sm"
                  data-testid="tests-quantity"
                />
              </Field>
            )}
            <Field label={t('tests.source')}>
              <Select value={source} onChange={(e) => setSource(e.target.value as 'corpus' | 'generate')}>
                <option value="corpus">{t('tests.source.corpus')}</option>
                <option value="generate">{t('tests.source.generate')}</option>
              </Select>
            </Field>
            <Field label={t('test.timeLimit')}>
              <Select value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
                {TIME_LIMITS.map((m) => (
                  <option key={m} value={m}>
                    {m ? t('test.minutes', { n: m }) : t('test.untimed')}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          {kind !== 'diagnostic' && (levelMode === 'counts' || levelMode === 'percent') && (
            <fieldset className="mt-3" data-testid="tests-distribution">
              <legend className="text-sm text-sub">
                {t(levelMode === 'counts' ? 'tests.dist.counts' : 'tests.dist.percent')}
              </legend>
              <div className="mt-1 flex flex-wrap items-end gap-3">
                {LEVELS.map((l, i) => (
                  <Field key={l} label={`${t('common.level')} ${l}`}>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={values[i]}
                      onChange={(e) => {
                        const v = values.slice();
                        v[i] = Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0)));
                        setValues(v);
                      }}
                      className="focus-ring w-20 rounded-md border border-control bg-surface px-2 py-1.5 text-sm"
                      data-testid={`tests-dist-${l}`}
                    />
                  </Field>
                ))}
              </div>
              <p className="mt-1 text-sm" role="status" data-testid="tests-dist-result">
                {distError
                  ? t(`tests.dist.error.${distError}`)
                  : dist && 'counts' in dist
                    ? t('tests.dist.result', {
                        n: dist.quantity,
                        parts: dist.counts
                          .map((n, i) => (n ? `L${i + 1}: ${n}` : ''))
                          .filter(Boolean)
                          .join(' · '),
                      })
                    : ''}
              </p>
            </fieldset>
          )}

          <fieldset className="mt-3">
            <legend className="text-sm text-sub">{t('tests.categories')}</legend>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1" data-testid="tests-categories">
              {shown.map((c) => (
                <label key={c.id} className="inline-flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    checked={cats.includes(c.id)}
                    onChange={(e) =>
                      setCats((x) =>
                        e.target.checked
                          ? shown.map((s) => s.id).filter((id) => id === c.id || x.includes(id))
                          : x.filter((id) => id !== c.id),
                      )
                    }
                    data-testid="tests-category"
                    data-category={c.id}
                  />
                  {`${c.id} · ${catName(t, c.id)}`}
                </label>
              ))}
            </div>
            <div className="mt-1 flex gap-2 text-sm">
              <Btn variant="ghost" onClick={() => setCats(shown.map((c) => c.id))}>
                {t('tests.all')}
              </Btn>
              <Btn variant="ghost" onClick={() => setCats([])}>
                {t('tests.none')}
              </Btn>
            </div>
          </fieldset>

          <p className="mt-3 text-sm text-sub">{t(`tests.kindNote.${kind}`)}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Btn
              variant="primary"
              onClick={() => void start(config())}
              disabled={busy || invalid}
              data-testid="tests-start"
            >
              <Play size={14} aria-hidden /> {t('tests.start')}
            </Btn>
            <input
              className="focus-ring h-8 w-56 rounded-md border border-control bg-surface px-2 text-sm"
              value={name}
              maxLength={80}
              placeholder={t('test.templateName')}
              aria-label={t('test.templateName')}
              onChange={(e) => setName(e.target.value)}
              data-testid="tests-template-name"
            />
            <Btn
              onClick={() =>
                void saveTemplate(name || t(`test.kind.${kind}`), config()).then(() => {
                  setName('');
                  setMsg(t('test.templateSaved'));
                })
              }
              disabled={invalid}
              data-testid="tests-save-template"
            >
              <Save size={14} aria-hidden /> {t('test.templateSave')}
            </Btn>
          </div>
          {message}
        </Card>
      )}

      <Card title={t('test.templates')}>
        {templates.length === 0 ? (
          <p className="text-sm text-sub">{t('test.templatesNone')}</p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="tests-templates">
            {templates.map((tp) => (
              <li key={tp.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold">{tp.data.name}</span>
                <span className="text-xs text-sub">{groupLabel({ ...tp.data.config, seed: '' })}</span>
                <span className="ms-auto flex gap-1">
                  <Btn
                    onClick={() => void start(templateConfig(tp.data))}
                    disabled={busy}
                    data-testid="tests-template-start"
                  >
                    <Play size={14} aria-hidden /> {t('ws.start')}
                  </Btn>
                  <DeleteButton onDelete={() => void deleteWorkspaceItem(tp.id)} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={t('tests.compare')}>
        {!chosen ? (
          <p className="text-sm text-sub">{t('tests.compareNone')}</p>
        ) : (
          <>
            <Field label={t('tests.compareWhich')}>
              <Select value={chosen.key} onChange={(e) => setGroup(e.target.value)} data-testid="tests-compare-group">
                {repeated.map((g) => (
                  <option key={g.key} value={g.key}>
                    {`${groupLabel(g.config)} (${g.runs.length})`}
                  </option>
                ))}
              </Select>
            </Field>
            <TableFrame label={t('tests.compare')}>
              <table className="w-full min-w-[36rem] text-sm" data-testid="tests-compare">
                <caption className="sr-only">{t('tests.compare')}</caption>
                <thead className="text-xs text-sub">
                  <tr>
                    <th className="py-1 text-start font-normal">{t('tests.run')}</th>
                    <th className="py-1 text-start font-normal">{t('prog.col.date')}</th>
                    <th className="py-1 text-end font-normal">{t('prog.col.score')}</th>
                    <th className="py-1 text-end font-normal">{t('prog.col.change')}</th>
                    <th className="py-1 text-end font-normal">{t('tests.accuracy')}</th>
                    <th className="py-1 text-end font-normal">{t('prog.col.time')}</th>
                    <th className="py-1 text-end font-normal">{t('prog.col.meanLevel')}</th>
                  </tr>
                </thead>
                <tbody>
                  {chosen.runs.map((r, i) => (
                    <tr key={r.id} className="border-t border-line" data-testid="tests-compare-run">
                      <td className="py-1">{i + 1}</td>
                      <td className="py-1">{date(r.at)}</td>
                      <td className="py-1 text-end tabular-nums" dir="ltr">{`${r.pct}%`}</td>
                      <td className="py-1 text-end tabular-nums" dir="ltr">
                        {r.delta === null ? '—' : `${r.delta > 0 ? '+' : ''}${r.delta}`}
                      </td>
                      <td className="py-1 text-end tabular-nums" dir="ltr">
                        {r.accuracy === null ? '—' : `${r.accuracy}% (${r.correct}/${r.answered})`}
                      </td>
                      <td className="py-1 text-end tabular-nums">
                        {fmtDuration(r.activeMs)}
                        {r.timeUp ? ` · ${t('tests.timeUp')}` : ''}
                      </td>
                      <td className="py-1 text-end tabular-nums" dir="ltr">
                        {r.meanLevel === null ? '—' : `L${r.meanLevel}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableFrame>
          </>
        )}
        <p className="mt-2 text-xs text-sub">{t('tests.compareNote')}</p>
      </Card>
    </div>
  );
}
