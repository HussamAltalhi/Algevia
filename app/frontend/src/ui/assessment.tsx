// FB-05: the answer form generated from an exercise's answer shape (src/learning/assess.ts). Mathematics stays
// left-to-right inside Arabic pages (dir="ltr" on the form), like every formula in Algevia.
import { CheckCircle2, CircleHelp, XCircle } from 'lucide-react';
import type { AnswerSpec, FieldResult, Outcome, TypedAnswer } from '../learning/assess.ts';
import { useT } from './kit.tsx';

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
  const set = (part: string, i: number, v: string) => {
    const next: TypedAnswer = { ...value, [part]: [...(value[part] ?? [])] };
    next[part][i] = v.slice(0, 40);
    onChange(next);
  };
  const input = (part: string, i: number, label: string) => {
    const r = results?.[part]?.[i];
    return (
      <input
        key={i}
        value={value[part]?.[i] ?? ''}
        onChange={(e) => set(part, i, e.target.value)}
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
        className={`focus-ring code h-9 w-16 rounded-md border bg-surface px-1.5 text-center text-sm disabled:opacity-70 ${RESULT_CLASS[r ?? 'empty']}`}
      />
    );
  };
  return (
    <div className="flex flex-col gap-2" dir="ltr" data-testid="answer-form">
      {spec.parts.map((p) => {
        const caption = p.labelKey ? t(p.labelKey, p.labelParams) : null;
        return (
          <div key={p.id} className="flex flex-wrap items-center gap-2">
            {caption && <span className="text-sm text-sub">{caption}</span>}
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
