// Release A (D-63): Smart Practice — a deterministic, explained selection of due reviews and new questions from the
// owner's own evidence (src/learning/adaptive.ts), and the mastery estimate it uses (src/learning/mastery.ts).
import { useEffect, useMemo, useState } from 'react';
import { Play, Shuffle } from 'lucide-react';
import { ALL_CATEGORIES } from '../../engines/catalog.ts';
import { SMART_ID } from '../../learning/workspace.ts';
import {
  DEFAULT_SMART,
  MAX_SMART,
  MIN_ADAPTIVE_EVIDENCE,
  materialize,
  normalizeConfig,
  planSmart,
  recentIds,
  inSmartDomain,
  SMART_MINUTES,
  type SmartConfig,
} from '../../learning/adaptive.ts';
import { dateKey } from '../../learning/daily.ts';
import { masteryOf } from '../../learning/mastery.ts';
import { getItem, putItem } from '../../learning/store.ts';
import { stillHere } from '../arrive.ts';
import { Btn, Card, Field, LevelBadge, NumInput, Select, useT } from '../kit.tsx';
import { Loading, PageHeader, PageSkeleton, TableFrame } from '../parts.tsx';
import { catName, MasteryLabel, ReasonChip, startPractice, useLearning } from '../learning.tsx';

const ALL = ALL_CATEGORIES.map((c) => c.id);
const LEVELS = [1, 2, 3, 4, 5];
const store = (data: SmartConfig) => void putItem({ id: SMART_ID, kind: 'pref', updatedAt: Date.now(), data });

export default function SmartPage() {
  const t = useT();
  const data = useLearning();
  const [cfg, setCfg] = useState<SmartConfig | null>(null);
  const [seed, setSeed] = useState(() => dateKey(Date.now()));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  /** the empty choice, which stands for every category, is shown with no box ticked instead of all */
  const [none, setNone] = useState(false);
  const [allRows, setAllRows] = useState(false);
  useEffect(() => {
    void getItem<Partial<SmartConfig>>(SMART_ID).then((i) => setCfg(normalizeConfig(i?.data ?? DEFAULT_SMART, ALL)));
  }, []);
  const change = (p: Partial<SmartConfig>) => {
    const next = normalizeConfig({ ...cfg, ...p }, ALL);
    setCfg(next);
    store(next);
  };
  const plan = useMemo(
    () => (data && cfg ? planSmart(cfg, data.bank, data.mastery, ALL, seed, now) : null),
    [data, cfg, seed, now],
  );

  const start = async () => {
    if (!plan || !data) return;
    setBusy(true);
    setNotice(null);
    const here = stillHere();
    try {
      const m = await materialize(plan, seed, recentIds(data.events, now));
      if (!here()) return;
      if (!m.exercises.length) throw new Error(t('smart.noneLoaded'));
      startPractice(m.exercises, {
        kind: 'smart',
        reasons: m.reasons,
        ...(cfg!.minutes ? { minutes: cfg!.minutes } : {}),
      });
    } catch (e) {
      setNotice(String((e as Error).message ?? e));
      setBusy(false);
    }
  };

  if (!data || !cfg || !plan) return <PageSkeleton />;
  const offered = ALL.filter((id) => inSmartDomain(cfg.domain, id));
  const chosen = none ? [] : (cfg.categories.length ? cfg.categories : ALL).filter((id) => offered.includes(id));
  const choose = (ids: readonly string[]) => {
    setNone(!ids.length);
    change({ categories: ids.length === offered.length ? [] : ALL.filter((id) => ids.includes(id)) });
  };
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="smart" title={t('nav.smart')} intro={t('smart.intro')} />
      <Card title={t('smart.settings')}>
        <div className="flex flex-wrap items-end gap-3">
          <Field label={t('perf.domain')}>
            <Select
              value={cfg.domain}
              onChange={(e) => {
                setNone(false);
                change({ domain: e.target.value as SmartConfig['domain'] }); // drops the categories of the other subject
              }}
              data-testid="smart-domain"
            >
              <option value="all">{t('smart.domain.all')}</option>
              <option value="math">{t('perf.activity.math')}</option>
              <option value="cs">{t('nav.cs')}</option>
            </Select>
          </Field>
          <Field label={t('smart.minutes')}>
            <Select
              value={cfg.minutes}
              onChange={(e) => change({ minutes: Number(e.target.value) })}
              data-testid="smart-minutes"
            >
              {SMART_MINUTES.map((m) => (
                <option key={m} value={m}>
                  {m ? t('test.minutes', { n: m }) : t('smart.minutes.none')}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('smart.count')}>
            <NumInput
              min={1}
              max={MAX_SMART}
              value={cfg.count}
              onValue={(count) => change({ count })}
              data-testid="smart-count"
            />
          </Field>
          <Field label={t('smart.minLevel')}>
            <Select
              value={cfg.minLevel}
              onChange={(e) => change({ minLevel: Number(e.target.value) })}
              data-testid="smart-min"
            >
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('smart.maxLevel')}>
            <Select
              value={cfg.maxLevel}
              onChange={(e) => change({ maxLevel: Number(e.target.value) })}
              data-testid="smart-max"
            >
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('smart.reviewShare')}>
            <Select
              value={cfg.reviewShare}
              onChange={(e) => change({ reviewShare: Number(e.target.value) })}
              data-testid="smart-share"
            >
              {[0, 25, 30, 50, 75, 100].map((p) => (
                <option key={p} value={p}>{`${p}%`}</option>
              ))}
            </Select>
          </Field>
          <label className="inline-flex items-center gap-1.5 text-sm">
            <input
              type="checkbox"
              checked={cfg.adaptive}
              onChange={(e) => change({ adaptive: e.target.checked })}
              data-testid="smart-adaptive"
            />
            {t('smart.adaptive')}
          </label>
        </div>
        <fieldset className="mt-3">
          <legend className="text-sm text-sub">{t('smart.categories')}</legend>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {ALL_CATEGORIES.filter((c) => inSmartDomain(cfg.domain, c.id)).map((c) => (
              <label key={c.id} className="inline-flex items-center gap-1.5 text-sm">
                <input
                  type="checkbox"
                  checked={chosen.includes(c.id)}
                  onChange={(e) => choose(e.target.checked ? [...chosen, c.id] : chosen.filter((x) => x !== c.id))}
                  data-testid="smart-category"
                  data-category={c.id}
                />
                {t.lang === 'ar' ? c.nameAr : c.nameEn}
              </label>
            ))}
          </div>
          <div className="mt-1 flex gap-2 text-sm">
            <Btn variant="ghost" onClick={() => choose(offered)} data-testid="smart-all">
              {t('tests.all')}
            </Btn>
            <Btn variant="ghost" onClick={() => choose([])} data-testid="smart-none">
              {t('tests.none')}
            </Btn>
          </div>
        </fieldset>
      </Card>
      <Card
        title={t('smart.plan', { n: plan.slots.length })}
        actions={
          <div className="flex flex-wrap gap-2">
            <Btn
              onClick={() => setSeed(`${dateKey(now)}-${Math.random().toString(36).slice(2, 8)}`)}
              data-testid="smart-shuffle"
            >
              <Shuffle size={14} /> {t('smart.other')}
            </Btn>
            <Btn
              variant="primary"
              onClick={() => void start()}
              disabled={busy || !plan.slots.length}
              data-testid="smart-start"
            >
              <Play size={14} /> {t('smart.start')}
            </Btn>
          </div>
        }
      >
        {plan.balancedFallback && (
          <p className="mb-2 text-sm text-sub" data-testid="smart-fallback">
            {t('smart.fallback', { n: plan.evidence, min: MIN_ADAPTIVE_EVIDENCE })}
          </p>
        )}
        <p className="mb-2 text-sm text-sub">
          {t('smart.planLine', {
            r: plan.slots.filter((s) => s.kind === 'review').length,
            d: plan.dueAvailable,
            n: plan.slots.filter((s) => s.kind === 'new').length,
          })}
        </p>
        {busy && <Loading lines={1} />}
        {notice && (
          <p className="text-sm text-sub" role="status">
            {notice}
          </p>
        )}
        <ol className="flex flex-col gap-1 text-sm" data-testid="smart-plan">
          {plan.slots.map((s, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2" data-testid="smart-slot" data-kind={s.kind}>
              <span className="w-6 text-sub">{i + 1}.</span>
              <span className="text-xs text-sub">
                {t(s.kind === 'review' ? 'smart.slot.review' : 'smart.slot.new')}
              </span>
              <span>{catName(t, s.kind === 'review' ? s.entry.ref.category : s.category)}</span>
              <LevelBadge level={s.kind === 'review' ? s.entry.ref.difficulty : s.level} />
              {s.kind === 'review' && <code className="text-xs text-sub">{s.entry.ref.id}</code>}
              <ReasonChip reason={s.reason} />
            </li>
          ))}
        </ol>
      </Card>
      <Card title={t('mastery.title')}>
        <p className="mb-2 text-sm text-sub">{t('mastery.intro')}</p>
        <label className="mb-2 inline-flex items-center gap-1.5 text-sm">
          <input
            type="checkbox"
            checked={allRows}
            onChange={(e) => setAllRows(e.target.checked)}
            data-testid="mastery-all"
          />
          {t('dash.showAll', { n: ALL.length })}
        </label>
        <TableFrame label={t('mastery.title')}>
          <table className="w-full min-w-[36rem] text-sm" data-testid="mastery-table">
            <thead>
              <tr className="text-start text-xs text-sub">
                <th className="p-1 text-start">{t('common.category')}</th>
                <th className="p-1 text-start">{t('mastery.overall')}</th>
                {LEVELS.map((l) => (
                  <th key={l} className="p-1 text-start">{`${t('common.level')} ${l}`}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ALL_CATEGORIES.filter((c) => allRows || masteryOf(data.mastery, c.id).n > 0).map((c) => (
                <tr
                  key={c.id}
                  className="border-t border-line align-top"
                  data-testid="mastery-row"
                  data-category={c.id}
                >
                  <td className="p-1">{t.lang === 'ar' ? c.nameAr : c.nameEn}</td>
                  <td className="p-1">
                    <MasteryLabel m={masteryOf(data.mastery, c.id)} testId="mastery-overall" />
                  </td>
                  {LEVELS.map((l) => (
                    <td key={l} className="p-1">
                      <MasteryLabel m={masteryOf(data.mastery, c.id, l)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer font-medium">{t('mastery.how')}</summary>
          <ul className="mt-1 list-disc ps-5 text-sub">
            {(['1', '2', '3', '4'] as const).map((k) => (
              <li key={k}>{t(`mastery.rule.${k}`)}</li>
            ))}
          </ul>
        </details>
      </Card>
    </div>
  );
}
