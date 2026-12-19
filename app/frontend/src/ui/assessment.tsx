// FB-05: the answer form generated from an exercise's answer shape (src/learning/assess.ts). Mathematics stays
// left-to-right inside Arabic pages (dir="ltr" on the form), like every formula in Algevia.
import { useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, CircleHelp, XCircle } from 'lucide-react';
import type { AnswerPart, AnswerSpec, FieldResult, Outcome, TypedAnswer } from '../learning/assess.ts';
import { parse } from '../core/expr.ts';
import { CHOICE_LETTERS, LIST_LETTERS, exprTex, splitList, typedText, type Form } from '../learning/forms.ts';
import { compareRows, readTypedRows } from '../sandbox/compare.ts';
import { runSandbox } from '../sandbox/client.ts';
import { MAX_ROWS, TIME_LIMIT_MS, type SqlValue } from '../sandbox/sql.ts';
import { MathTex, useT } from './kit.tsx';

const formOf = (p: AnswerPart): Form | null => (p.expected[0]?.kind === 'form' ? p.expected[0].form : null);
/** the forms whose typed text the expression parser reads (a preview is shown for these) */
const PARSED = new Set<Form['t']>(['num', 'approx', 'set', 'multiset', 'expr']);

/** A small read-only result grid (SQL results and the tables they come from). */
export function RowsGrid({ columns, rows, caption }: { columns: string[]; rows: SqlValue[][]; caption?: string }) {
  return (
    <figure className="overflow-x-auto">
      {caption && (
        <figcaption className="text-xs text-sub" dir="auto">
          {caption}
        </figcaption>
      )}
      <table className="code mt-1 border-collapse text-xs" dir="ltr">
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th key={i} className="border border-line px-2 py-0.5 text-start font-semibold">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j} className={`border border-line px-2 py-0.5 ${v === null ? 'italic text-sub' : ''}`}>
                  {v === null ? 'NULL' : String(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** D-72: what a typed answer-form field was read as, in LaTeX (null while it does not parse). Never evaluates code:
 * the TeX is generated from the parsed tree. */
function previewTex(p: AnswerPart, raw: string): string | null {
  const e = p.expected[0];
  if (!raw.trim() || e?.kind !== 'form' || !PARSED.has(e.form.t)) return null;
  try {
    const f = e.form;
    if (f.t === 'set' || f.t === 'multiset') {
      const items = splitList(raw);
      if (items.some((x) => !x)) return null;
      return `\\left\\{${items.map((x) => exprTex(parse(x))).join(',\\ ')}\\right\\}`;
    }
    return exprTex(parse(raw, f.t === 'expr' ? f.vars : []));
  } catch {
    return null;
  }
}

const RESULT_CLASS: Record<FieldResult, string> = {
  correct: 'border-green-600 bg-green-50 dark:bg-green-950/40',
  incorrect: 'border-red-600 bg-red-50 dark:bg-red-950/40',
  malformed: 'border-amber-600',
  empty: 'border-control',
};

export function AnswerForm({
  spec,
  value,
  onChange,
  disabled = false,
  results,
  idPrefix,
  onSubmit,
}: {
  spec: AnswerSpec;
  value: TypedAnswer;
  onChange: (v: TypedAnswer) => void;
  disabled?: boolean;
  results?: Record<string, FieldResult[]>;
  idPrefix: string;
  /** Enter in any field */
  onSubmit?: () => void;
}) {
  const t = useT();
  const set = (part: string, i: number, v: string, max: number) => {
    const next: TypedAnswer = { ...value, [part]: [...(value[part] ?? [])] };
    next[part][i] = v.slice(0, max);
    onChange(next);
  };
  const input = (part: string, i: number, label: string, wide = false) => {
    const r = results?.[part]?.[i];
    const isForm = spec.parts.find((p) => p.id === part)?.expected[0]?.kind === 'form';
    return (
      <input
        key={i}
        value={value[part]?.[i] ?? ''}
        onChange={(e) => set(part, i, e.target.value, isForm ? 200 : 40)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && onSubmit) {
            e.preventDefault();
            onSubmit();
          }
        }}
        disabled={disabled}
        inputMode="text"
        autoComplete="off"
        spellCheck={false}
        dir="ltr"
        aria-label={label}
        aria-invalid={r === 'incorrect' || r === 'malformed' ? true : undefined}
        data-testid={`ans-${idPrefix}-${part}-${i}`}
        className={`focus-ring code h-9 rounded-md border bg-surface px-1.5 text-sm disabled:opacity-70 ${wide ? 'w-full max-w-md text-start' : isForm ? 'w-28 text-center' : 'w-16 text-center'} ${RESULT_CLASS[r ?? 'empty']}`}
      />
    );
  };
  // D-72: one wide field for an answer form, with what it was read as and the accepted notation
  const TextField = ({ part: p }: { part: AnswerPart }) => {
    const raw = value[p.id]?.[0] ?? '';
    const tex = previewTex(p, raw);
    const e = p.expected[0];
    const f = e?.kind === 'form' ? e.form : null;
    return (
      <div className="flex w-full flex-col gap-1">
        {input(p.id, 0, t(p.labelKey ?? 'assess.part.value'), true)}
        {!disabled && raw.trim() && f && PARSED.has(f.t) && (
          <span className="text-xs text-sub" data-testid={`ans-${idPrefix}-preview`}>
            {tex ? (
              <>
                {t('assess.preview')}: <MathTex tex={tex} className="text-base text-ink" />
              </>
            ) : (
              t('assess.unreadable')
            )}
          </span>
        )}
        {!disabled && f && (
          <span className="text-xs text-sub" dir="auto">
            {t(`assess.hint.${f.t === 'tuple' ? 'num' : f.t}`, { vars: f.t === 'expr' ? f.vars.join(', ') : '' })}
          </span>
        )}
      </div>
    );
  };
  // Release K (D-73): one option of several; the typed value is the option's index
  const ChoiceField = ({ part: p }: { part: AnswerPart }) => {
    const e = p.expected[0];
    if (e?.kind !== 'form' || e.form.t !== 'choice') return null;
    const cur = value[p.id]?.[0] ?? '';
    const r = results?.[p.id]?.[0];
    return (
      <>
        <p className="text-xs text-sub" dir="auto" id={`${idPrefix}-${p.id}-note`}>
          {t('assess.choiceNote')}
        </p>
        <div
          role="radiogroup"
          aria-label={t('assess.part.choice')}
          aria-describedby={`${idPrefix}-${p.id}-note`}
          className={`flex flex-col gap-1 rounded-md border p-2 ${RESULT_CLASS[r ?? 'empty']}`}
          data-testid={`ans-${idPrefix}-choice`}
        >
          {e.form.options.map((o, i) => (
            <label key={i} className="inline-flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="radio"
                name={`${idPrefix}-${p.id}`}
                value={String(i)}
                checked={cur === String(i)}
                disabled={disabled}
                onChange={() => set(p.id, 0, String(i), 1)}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' && onSubmit) {
                    ev.preventDefault();
                    onSubmit();
                  }
                }}
                data-testid={`ans-${idPrefix}-choice-${i}`}
              />
              <span className="code">({CHOICE_LETTERS[i]})</span>
              <MathTex tex={o.tex} />
            </label>
          ))}
        </div>
      </>
    );
  };
  const box = (r: FieldResult | undefined) => `rounded-md border p-2 ${RESULT_CLASS[r ?? 'empty']}`;
  // Release P (D-78): every correct option (checkboxes); the typed value lists the chosen indices ascending
  const MultiField = ({ part: p }: { part: AnswerPart }) => {
    const f = formOf(p);
    if (f?.t !== 'multi') return null;
    const cur = (value[p.id]?.[0] ?? '')
      .split(',')
      .filter((x) => /^\d$/.test(x))
      .map(Number);
    const toggle = (i: number) => {
      const next = cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i];
      set(p.id, 0, [...next].sort((a, b) => a - b).join(','), 40);
    };
    return (
      <>
        <p className="text-xs text-sub" dir="auto">
          {t('assess.multiNote')}
        </p>
        <div
          role="group"
          aria-label={t('assess.part.multi')}
          className={`flex flex-col gap-1 ${box(results?.[p.id]?.[0])}`}
          data-testid={`ans-${idPrefix}-multi`}
        >
          {f.options.map((o, i) => (
            <label key={i} className="inline-flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={cur.includes(i)}
                disabled={disabled}
                onChange={() => toggle(i)}
                data-testid={`ans-${idPrefix}-multi-${i}`}
              />
              <span className="code">({LIST_LETTERS[i]})</span>
              <MathTex tex={o.tex} />
            </label>
          ))}
        </div>
      </>
    );
  };
  // each left item gets one right item (a select per left item; one field each)
  const MatchField = ({ part: p }: { part: AnswerPart }) => {
    const f = formOf(p);
    if (f?.t !== 'match') return null;
    return (
      <div className="flex w-full flex-col gap-2" data-testid={`ans-${idPrefix}-match`}>
        <p className="text-xs text-sub" dir="auto">
          {t('assess.matchNote')}
        </p>
        <ol className="flex flex-col gap-1 text-sm" aria-label={t('assess.matchRight')}>
          {f.right.map((o, k) => (
            <li key={k} className="inline-flex items-center gap-2">
              <span className="code">({LIST_LETTERS[k]})</span>
              <MathTex tex={o.tex} />
            </li>
          ))}
        </ol>
        <div className="flex flex-col gap-1">
          {f.left.map((o, i) => {
            const r = results?.[p.id]?.[i];
            return (
              <label key={i} className={`flex flex-wrap items-center gap-2 text-sm ${box(r)}`}>
                <MathTex tex={o.tex} />
                <span aria-hidden="true">→</span>
                <select
                  value={value[p.id]?.[i] ?? ''}
                  disabled={disabled}
                  onChange={(e) => set(p.id, i, e.target.value, 1)}
                  aria-label={t('assess.matchFor', { item: o.text })}
                  className="focus-ring h-8 rounded-md border border-control bg-surface px-1 text-sm"
                  data-testid={`ans-${idPrefix}-match-${i}`}
                >
                  <option value="">—</option>
                  {f.right.map((ro, k) => (
                    <option key={k} value={String(k)}>
                      ({LIST_LETTERS[k]}) {ro.text}
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
        </div>
      </div>
    );
  };
  // the items in the learner's order (up/down); untouched, the field stays empty
  const OrderField = ({ part: p }: { part: AnswerPart }) => {
    const f = formOf(p);
    if (f?.t !== 'order') return null;
    const raw = value[p.id]?.[0] ?? '';
    const shown = raw ? raw.split(',').map(Number) : f.items.map((_, i) => i);
    const move = (j: number, d: number) => {
      const next = [...shown];
      [next[j], next[j + d]] = [next[j + d], next[j]];
      set(p.id, 0, next.join(','), 40);
    };
    return (
      <div className="flex w-full flex-col gap-1">
        <p className="text-xs text-sub" dir="auto">
          {t('assess.orderNote')}
        </p>
        <ol className={`flex flex-col gap-1 ${box(results?.[p.id]?.[0])}`} data-testid={`ans-${idPrefix}-order`}>
          {shown.map((i, j) => (
            <li
              key={i}
              className="flex items-center gap-2 text-sm"
              data-testid={`ans-${idPrefix}-order-item`}
              data-item={i}
            >
              <span className="code w-5 text-sub">{j + 1}.</span>
              <MathTex tex={f.items[i].tex} />
              <span className="ms-auto inline-flex gap-1">
                <button
                  type="button"
                  className="focus-ring rounded border border-control p-0.5 disabled:opacity-40"
                  disabled={disabled || j === 0}
                  onClick={() => move(j, -1)}
                  aria-label={t('assess.orderUp', { item: f.items[i].text })}
                  data-testid={`ans-${idPrefix}-order-up-${j}`}
                >
                  <ArrowUp size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="focus-ring rounded border border-control p-0.5 disabled:opacity-40"
                  disabled={disabled || j === shown.length - 1}
                  onClick={() => move(j, 1)}
                  aria-label={t('assess.orderDown', { item: f.items[i].text })}
                  data-testid={`ans-${idPrefix}-order-down-${j}`}
                >
                  <ArrowDown size={14} aria-hidden="true" />
                </button>
              </span>
            </li>
          ))}
        </ol>
        {!disabled && !raw && (
          <button
            type="button"
            className="focus-ring self-start text-xs underline"
            onClick={() => set(p.id, 0, shown.join(','), 40)}
            data-testid={`ans-${idPrefix}-order-keep`}
          >
            {t('assess.orderKeep')}
          </button>
        )}
      </div>
    );
  };
  // given cells shown, asked cells typed (one field each, row-major)
  const TableField = ({ part: p }: { part: AnswerPart }) => {
    const f = formOf(p);
    if (f?.t !== 'table') return null;
    let j = 0;
    return (
      <div className="overflow-x-auto" data-testid={`ans-${idPrefix}-table`}>
        <table className="border-collapse text-sm">
          <thead>
            <tr>
              {f.rows.length > 0 && <th className="border border-line px-2 py-1" />}
              {f.cols.map((c, k) => (
                <th key={k} className="border border-line px-2 py-1 font-semibold">
                  <MathTex tex={c} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {f.cells.map((row, r) => (
              <tr key={r}>
                {f.rows.length > 0 && (
                  <th className="border border-line px-2 py-1 font-semibold">
                    <MathTex tex={f.rows[r]} />
                  </th>
                )}
                {row.map((c, k) => {
                  if ('g' in c)
                    return (
                      <td key={k} className="border border-line px-2 py-1 text-center">
                        <MathTex tex={c.g} />
                      </td>
                    );
                  const idx = j++;
                  return (
                    <td key={k} className="border border-line px-1 py-1 text-center">
                      {input(p.id, idx, t('assess.cell', { m: t('assess.part.table'), r: r + 1, c: k + 1 }))}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };
  return (
    <div className="flex flex-col gap-2" dir="ltr" data-testid="answer-form">
      {spec.parts.map((p) => {
        const caption = p.labelKey ? t(p.labelKey, p.labelParams) : null;
        return (
          <div key={p.id} className="flex flex-wrap items-center gap-2">
            {caption && (
              <span className="text-sm text-sub" dir="auto">
                {caption}
              </span>
            )}
            {p.layout === 'text' && <TextField part={p} />}
            {p.layout === 'choice' && <ChoiceField part={p} />}
            {p.layout === 'multi' && <MultiField part={p} />}
            {p.layout === 'match' && <MatchField part={p} />}
            {p.layout === 'order' && <OrderField part={p} />}
            {p.layout === 'table' && <TableField part={p} />}
            {p.layout === 'sql' && (
              <SqlField
                part={p}
                raw={value[p.id]?.[0] ?? ''}
                onChange={(v) => set(p.id, 0, v, 60_000)}
                disabled={disabled}
                result={results?.[p.id]?.[0]}
                idPrefix={idPrefix}
              />
            )}
            {p.layout === 'fields' && (
              <div className="flex flex-wrap items-center gap-3">
                {p.names.map((n, i) => (
                  <label key={i} className="inline-flex items-center gap-1 text-sm">
                    {p.names.length > 1 || p.id !== 'det' ? <span className="code">{n} =</span> : null}
                    {input(p.id, i, n ?? `${caption ?? ''} ${i + 1}`)}
                  </label>
                ))}
              </div>
            )}
            {p.layout === 'vector' && (
              <div className="inline-flex items-center gap-1">
                <span aria-hidden="true">⟨</span>
                {p.expected.map((_, i) => (
                  <span key={i} className="inline-flex items-center gap-1">
                    {input(p.id, i, `${caption ?? p.id} ${i + 1}`)}
                    {i < p.cols - 1 && <span aria-hidden="true">,</span>}
                  </span>
                ))}
                <span aria-hidden="true">⟩</span>
              </div>
            )}
            {p.layout === 'matrix' && (
              <div className="inline-flex items-stretch gap-1">
                <span className="w-1.5 rounded-s border-y-2 border-s-2 border-ink" aria-hidden="true" />
                <div className="grid gap-1 py-1" style={{ gridTemplateColumns: `repeat(${p.cols}, auto)` }}>
                  {p.expected.map((_, i) =>
                    input(
                      p.id,
                      i,
                      t('assess.cell', {
                        m: caption ?? p.id,
                        r: Math.floor(i / p.cols) + 1,
                        c: (i % p.cols) + 1,
                      }),
                    ),
                  )}
                </div>
                <span className="w-1.5 rounded-e border-y-2 border-e-2 border-ink" aria-hidden="true" />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function OutcomeBadge({ outcome }: { outcome: Outcome | 'correct' | 'incorrect' | 'unanswered' }) {
  const t = useT();
  const Icon = outcome === 'correct' ? CheckCircle2 : outcome === 'incorrect' ? XCircle : CircleHelp;
  const cls =
    outcome === 'correct'
      ? 'text-green-700 dark:text-green-400'
      : outcome === 'incorrect'
        ? 'text-red-700 dark:text-red-400'
        : 'text-sub';
  return (
    <span
      className={`inline-flex items-center gap-1 text-sm font-medium ${cls}`}
      data-testid="outcome"
      data-outcome={outcome}
    >
      <Icon size={16} aria-hidden="true" /> {t(`assess.outcome.${outcome}`)}
    </span>
  );
}

/** A stored typed value as a reader sees it ("(B) O(n)", "a → b → c", …); the raw value when it is not readable. */
function fieldLabel(p: AnswerPart, raw: string, index = 0): string {
  const f = formOf(p);
  if (!f || raw === '·') return raw;
  return typedText(f, raw, index) ?? raw;
}

// Release P (D-78): the SQL lab field. The learner's query runs in the sandbox worker on the exercise's synthetic
// tables; the result (with the query) becomes the typed value, which the assessment compares with the expected rows.
function SqlField({
  part,
  raw,
  onChange,
  disabled,
  result,
  idPrefix,
}: {
  part: AnswerPart;
  raw: string;
  onChange: (v: string) => void;
  disabled: boolean;
  result: FieldResult | undefined;
  idPrefix: string;
}) {
  const t = useT();
  const f = formOf(part);
  const typed = raw ? readTypedRows(raw) : null;
  const [sql, setSql] = useState(typed?.sql ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (f?.t !== 'rows') return null;
  const run = async () => {
    setBusy(true);
    setError(null);
    const o = await runSandbox(f.tables, sql);
    setBusy(false);
    if (!o.ok) {
      setError(t(`sandbox.err.${o.code}`, { s: TIME_LIMIT_MS / 1000 }) + (o.message ? ` ${o.message}` : ''));
      onChange('');
      return;
    }
    onChange(JSON.stringify({ sql, columns: o.result.columns, rows: o.result.rows, truncated: o.result.truncated }));
  };
  const cmp = typed && result ? compareRows(f, typed) : null;
  return (
    <div className="flex w-full flex-col gap-2" data-testid={`ans-${idPrefix}-sql`}>
      <p className="text-xs text-sub" dir="auto">
        {t('lab.intro', { rows: MAX_ROWS, s: TIME_LIMIT_MS / 1000 })}
      </p>
      <div className="flex flex-wrap gap-4">
        {f.tables.map((tb) => (
          <RowsGrid key={tb.name} columns={tb.columns} rows={tb.rows} caption={tb.name} />
        ))}
      </div>
      <textarea
        className="code focus-ring w-full rounded-md border border-control bg-surface p-2 text-sm"
        dir="ltr"
        rows={Math.min(10, Math.max(3, sql.split('\n').length + 1))}
        spellCheck={false}
        value={sql}
        disabled={disabled}
        onChange={(e) => setSql(e.target.value)}
        aria-label={t('sandbox.query')}
        data-testid={`ans-${idPrefix}-sql-query`}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="focus-ring rounded-md border border-control px-3 py-1 text-sm disabled:opacity-50"
          disabled={disabled || busy || !sql.trim()}
          onClick={run}
          data-testid={`ans-${idPrefix}-sql-run`}
        >
          {busy ? t('sandbox.running') : t('lab.run')}
        </button>
        {typed && (
          <span className="text-xs text-sub" dir="auto">
            {t('lab.ran', { rows: typed.rows.length, cols: typed.columns.length })}
          </span>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400" data-testid={`ans-${idPrefix}-sql-error`}>
          {error}
        </p>
      )}
      {typed && <RowsGrid columns={typed.columns} rows={typed.rows} caption={t('lab.yours')} />}
      {cmp && !cmp.ok && (
        <div className="text-sm" data-testid={`ans-${idPrefix}-sql-diff`} data-reason={cmp.reason}>
          <p className="text-red-700 dark:text-red-400" dir="auto">
            {t(`lab.diff.${cmp.reason}`, { cols: f.cols, row: cmp.firstDiff + 1 })}
          </p>
          {cmp.missing.length > 0 && (
            <RowsGrid columns={typed!.columns} rows={cmp.missing} caption={t('lab.missing')} />
          )}
          {cmp.extra.length > 0 && <RowsGrid columns={typed!.columns} rows={cmp.extra} caption={t('lab.extra')} />}
        </div>
      )}
      {cmp?.ok && (
        <p className="text-sm text-green-700 dark:text-green-400" dir="auto">
          {t('lab.same')}
        </p>
      )}
    </div>
  );
}

/** Read-only display of a typed answer (history and test review). */
export function AnswerText({ spec, value }: { spec: AnswerSpec; value: TypedAnswer | undefined }) {
  const t = useT();
  if (!value) return <span className="text-sub">—</span>;
  return (
    <span className="code text-sm" dir="ltr">
      {spec.parts
        .map((p) => {
          const vals = (value[p.id] ?? []).map((x) => x.trim() || '·');
          const body =
            p.layout === 'matrix'
              ? `[${Array.from({ length: p.rows }, (_, r) => vals.slice(r * p.cols, (r + 1) * p.cols).join(' ')).join('; ')}]`
              : p.layout === 'vector'
                ? `⟨${vals.join(', ')}⟩`
                : p.layout === 'text' || p.layout === 'sql'
                  ? fieldLabel(p, vals[0])
                  : p.layout === 'choice' || p.layout === 'multi' || p.layout === 'order'
                    ? fieldLabel(p, vals[0])
                    : p.layout === 'match'
                      ? vals.map((v, i) => fieldLabel(p, v, i)).join('; ')
                      : p.layout === 'table'
                        ? vals.join(' | ')
                        : p.names
                            .map((n, i) => (p.names.length > 1 || p.id !== 'det' ? `${n} = ${vals[i]}` : vals[i]))
                            .join(', ');
          const cap = p.labelKey ? `${t(p.labelKey, p.labelParams)} ` : '';
          return `${cap}${body}`;
        })
        .join(' ; ')}
    </span>
  );
}
