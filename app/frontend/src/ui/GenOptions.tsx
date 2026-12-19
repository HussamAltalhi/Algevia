// AUD-014 (Release C, D-65): the generation options panel of Practice (source "Generate new", one category). It
// offers only what the chosen category and level can produce, and the options only choose among verified exercises
// (src/engines/math/options.ts) — verification is never relaxed. Release M (D-75): what can be produced comes from
// the table measured on many draws (option-table.ts), so rare subcategories are offered and marked; a category whose
// engine changed since the table was built falls back to a sample of 60. Algevia 3.5 Release O (D-77, O6): the
// options are shown in two groups — the question (input constraints) and the answer (filters on its real numbers) —
// and options that cannot all hold are named before anything is generated.
import { useMemo } from 'react';
import type { Difficulty } from '../core/types.ts';
import { byId, generateBatch } from '../engines/math/registry.ts';
import {
  hasConstraints,
  optionProblem,
  optionSpace,
  tableSpace,
  type GenConstraints,
  type OptionSpace,
} from '../engines/math/options.ts';
import { OPTION_TABLE } from '../engines/math/option-table.ts';
import { Btn, Field, Select, useT } from './kit.tsx';

/** What the options can choose from for a category and level: the measured table, or a deterministic sample of 60
 * when the category's engine is newer than its table entry. */
export function spaceOf(categoryId: string, level: Difficulty | 'mixed'): OptionSpace {
  const entry = OPTION_TABLE[categoryId];
  if (entry && entry.version === byId(categoryId).engine.version) return tableSpace(entry, level);
  return optionSpace(generateBatch({ categoryId, difficulty: level, quantity: 60, seed: 'options-probe' }).exercises);
}

export function useOptionSpace(categoryId: string, level: Difficulty | 'mixed'): OptionSpace {
  return useMemo(() => spaceOf(categoryId, level), [categoryId, level]);
}

/** The options that still apply after the category or level changed (a subcategory, size or number of unknowns
 * the new choice cannot produce is dropped rather than silently producing nothing). */
export function applicable(c: GenConstraints, space: OptionSpace): GenConstraints {
  const out: GenConstraints = { ...c };
  if (out.subcategory && !space.subcategories.includes(out.subcategory)) delete out.subcategory;
  if (out.dimension !== undefined && !space.dimensions.includes(out.dimension)) delete out.dimension;
  if (out.unknowns !== undefined && !space.unknowns.includes(out.unknowns)) delete out.unknowns;
  if (!space.negatives) delete out.allowNegative;
  if (!space.zeros) delete out.allowZero;
  return out;
}

const num = (s: string): number | undefined => {
  const t = s.trim();
  if (!/^-?\d{1,9}$/.test(t)) return undefined;
  return Number(t);
};

export function GenOptionsPanel({
  space,
  value,
  onChange,
}: {
  space: OptionSpace;
  value: GenConstraints;
  onChange: (c: GenConstraints) => void;
}) {
  const t = useT();
  const set = (p: Partial<GenConstraints>) => {
    const next = { ...value, ...p };
    for (const k of Object.keys(next) as (keyof GenConstraints)[]) if (next[k] === undefined) delete next[k];
    onChange(next);
  };
  const active = Object.keys(value).length;
  const problem = optionProblem(value, space);
  const inputs = space.subcategories.length > 1 || space.dimensions.length > 1 || space.unknowns.length > 1;
  return (
    <details className="col-span-2 sm:col-span-3 lg:col-span-6" data-testid="gen-options" open={active > 0}>
      <summary className="cursor-pointer text-sm text-sub">
        {t('gen.title')}
        {active > 0 && <span className="ms-1.5" data-testid="gen-active">{`(${t('gen.active', { n: active })})`}</span>}
      </summary>
      {inputs && (
        <p className="mt-2 text-xs font-semibold text-sub" data-testid="gen-inputs">
          {t('gen.inputs')}
        </p>
      )}
      <div className="mt-1 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Field label={t('gen.subcategory')} className="col-span-2">
          <Select
            value={value.subcategory ?? ''}
            onChange={(e) => set({ subcategory: e.target.value || undefined })}
            data-testid="gen-subcategory"
          >
            <option value="">{t('gen.any')}</option>
            {space.subcategories.map((s) => (
              <option key={s} value={s} dir="ltr">
                {space.rare.includes(s) ? `${s} · ${t('gen.rare')}` : s}
              </option>
            ))}
          </Select>
        </Field>
        {space.dimensions.length > 1 && (
          <Field label={t('gen.dimension')}>
            <Select
              value={value.dimension ?? ''}
              onChange={(e) => set({ dimension: e.target.value ? Number(e.target.value) : undefined })}
              data-testid="gen-dimension"
            >
              <option value="">{t('gen.any')}</option>
              {space.dimensions.map((d) => (
                <option key={d} value={d}>{`${d}×${d}`}</option>
              ))}
            </Select>
          </Field>
        )}
        {space.unknowns.length > 1 && (
          <Field label={t('gen.unknowns')}>
            <Select
              value={value.unknowns ?? ''}
              onChange={(e) => set({ unknowns: e.target.value ? Number(e.target.value) : undefined })}
              data-testid="gen-unknowns"
            >
              <option value="">{t('gen.any')}</option>
              {space.unknowns.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </div>
      {space.answer ? (
        <>
          <p className="mt-3 text-xs font-semibold text-sub" data-testid="gen-filters">
            {t('gen.filters')}
          </p>
          <div className="mt-1 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Field label={t('gen.answerMin')}>
              <input
                inputMode="numeric"
                dir="ltr"
                value={value.answerMin ?? ''}
                placeholder={space.answer ? String(space.answer[0]) : ''}
                onChange={(e) => set({ answerMin: num(e.target.value) })}
                className="focus-ring rounded-md border border-control bg-surface px-2 py-1.5 text-sm"
                data-testid="gen-min"
              />
            </Field>
            <Field label={t('gen.answerMax')}>
              <input
                inputMode="numeric"
                dir="ltr"
                value={value.answerMax ?? ''}
                placeholder={space.answer ? String(space.answer[1]) : ''}
                onChange={(e) => set({ answerMax: num(e.target.value) })}
                className="focus-ring rounded-md border border-control bg-surface px-2 py-1.5 text-sm"
                data-testid="gen-max"
              />
            </Field>
            <div className="col-span-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              {space.negatives && (
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={value.allowNegative !== false}
                    onChange={(e) => set({ allowNegative: e.target.checked ? undefined : false })}
                    data-testid="gen-negative"
                  />
                  {t('gen.allowNegative')}
                </label>
              )}
              {space.zeros && (
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={value.allowZero !== false}
                    onChange={(e) => set({ allowZero: e.target.checked ? undefined : false })}
                    data-testid="gen-zero"
                  />
                  {t('gen.allowZero')}
                </label>
              )}
            </div>
          </div>
        </>
      ) : (
        <p className="mt-3 text-xs text-sub" data-testid="gen-no-filters">
          {t('gen.noFilters')}
        </p>
      )}
      {problem && (
        <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400" data-testid="gen-problem">
          {t(`gen.problem.${problem}`)}
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <p className="text-xs text-sub">
          {space.answer && `${t('gen.seen', { lo: space.answer[0], hi: space.answer[1] })} · `}
          {t('gen.note')}
        </p>
        {hasConstraints(value) && (
          <Btn variant="ghost" onClick={() => onChange({})} data-testid="gen-reset">
            {t('gen.reset')}
          </Btn>
        )}
      </div>
    </details>
  );
}
