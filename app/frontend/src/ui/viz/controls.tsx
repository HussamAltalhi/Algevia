// Inputs and small parts shared by the visualisations and the laboratories.
import { useMemo, useState } from 'react';
import { Btn, Field, useT } from '../kit.tsx';
import { FieldError } from '../parts.tsx';
import { ExprError, parse, type Node } from '../../viz/expr.ts';
import { eqTex, fmt } from '../../viz/numeric.ts';
import { type View } from './Plot.tsx';

export const PARAMS = ['a', 'b', 'c'] as const;
export const X_ONLY = ['x'];

export function NumInput({
  label,
  value,
  onChange,
  step = 'any',
  testid,
  className = '',
  aria,
}: {
  label: string;
  aria?: string;
  value: number;
  onChange: (v: number) => void;
  step?: string;
  testid?: string;
  className?: string;
}) {
  const [text, setText] = useState(String(value));
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setText(String(value));
  }
  return (
    <Field label={label} className={className}>
      <input
        type="number"
        inputMode="decimal"
        step={step}
        dir="ltr"
        value={text}
        data-testid={testid}
        aria-label={aria}
        onChange={(e) => {
          setText(e.target.value);
          if (e.target.value.trim() !== '' && Number.isFinite(Number(e.target.value))) {
            setLast(Number(e.target.value));
            onChange(Number(e.target.value));
          }
        }}
        className="focus-ring w-full min-w-0 rounded-md border border-control bg-surface px-2 py-1.5 text-sm tabular-nums"
      />
    </Field>
  );
}

/** Parse with the error turned into a bilingual message (code and position). */
export function useParsed(src: string, vars: readonly string[]) {
  const t = useT();
  return useMemo(() => {
    if (!src.trim()) return { node: null as Node | null, error: '' };
    try {
      return { node: parse(src, vars), error: '' };
    } catch (e) {
      if (e instanceof ExprError)
        return { node: null, error: t(`viz.err.${e.code}`, { pos: e.pos + 1, name: e.detail }) };
      throw e;
    }
  }, [src, vars, t]);
}

export function ExprInput({
  label,
  value,
  onChange,
  error,
  testid,
  color,
  dash,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error: string;
  testid: string;
  color?: string;
  dash?: string;
}) {
  return (
    <Field label={label}>
      <span className="flex items-center gap-2" dir="ltr">
        {color && (
          <svg width="22" height="8" aria-hidden="true" className="shrink-0">
            <line x1="1" x2="21" y1="4" y2="4" stroke={color} strokeWidth="2.5" strokeDasharray={dash || undefined} />
          </svg>
        )}
        <input
          type="text"
          dir="ltr"
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          maxLength={160}
          value={value}
          data-testid={testid}
          aria-invalid={!!error}
          onChange={(e) => onChange(e.target.value)}
          className={`focus-ring w-full min-w-0 rounded-md border bg-surface px-2 py-1.5 font-mono text-sm ${error ? 'border-danger' : 'border-control'}`}
        />
      </span>
      {error && <FieldError testId={`${testid}-error`}>{error}</FieldError>}
    </Field>
  );
}

export function ViewControls({ view, setView, reset }: { view: View; setView: (v: View) => void; reset: () => void }) {
  const t = useT();
  const set = (k: keyof View) => (v: number) => {
    const next = { ...view, [k]: v };
    if (next.x1 > next.x0 && next.y1 > next.y0 && next.x1 - next.x0 <= 1e6 && next.y1 - next.y0 <= 1e6) setView(next);
  };
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      <NumInput label={t('viz.xmin')} value={view.x0} onChange={set('x0')} />
      <NumInput label={t('viz.xmax')} value={view.x1} onChange={set('x1')} />
      <NumInput label={t('viz.ymin')} value={view.y0} onChange={set('y0')} />
      <NumInput label={t('viz.ymax')} value={view.y1} onChange={set('y1')} />
      <div className="flex items-end">
        <Btn onClick={reset}>{t('viz.resetView')}</Btn>
      </div>
    </div>
  );
}

export const Note = ({ children }: { children: React.ReactNode }) => (
  <p className="text-xs text-sub" data-testid="viz-note">
    {children}
  </p>
);
/** `mark`: puts ≈ in front when the shown digits are not the whole value. */
export const Num = ({ v, mark }: { v: number; mark?: boolean }) => (
  <span dir="ltr" className="tabular-nums">
    {mark && Number.isFinite(v) && eqTex(v) !== '=' && '≈ '}
    {fmt(v)}
  </span>
);

/** The window a plot starts with. */
export const DEFAULT_VIEW: View = { x0: -6, x1: 6, y0: -4, y1: 4 };

// ------------------------------------------------------------------ linear algebra
/** A 2×2 matrix (4 values, row by row) or a 2-vector (2 values) as a small grid of number fields. */
export function Cells({ values, set, name }: { values: readonly number[]; set: (v: number[]) => void; name: string }) {
  const t = useT();
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="text-sm text-sub">{name}</legend>
      <div className="grid w-40 grid-cols-2 gap-1" dir="ltr">
        {values.map((x, i) => (
          <NumInput
            key={i}
            label=""
            aria={t('viz.lin.entry', { name, i: i + 1 })}
            value={x}
            onChange={(val) => set(values.map((y, k) => (k === i ? val : y)))}
            testid={`${name}-${i}`}
          />
        ))}
      </div>
    </fieldset>
  );
}
