// The parts every laboratory and tool is made of (Algevia 4.0 Release W): texts in the interface language, checked input
// fields, a player for steps, tables, bars and the mark that says whether a result is exact.
import '../../i18n/labs.strings.ts';
import { useEffect, useId, useState, type ComponentType, type ReactNode } from 'react';
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Copy, Pause, Play } from 'lucide-react';
import type { Rat } from '../../core/rational.ts';
import type { Bi } from '../../learn/types.ts';
import { int, ratOf, type Problem, type Reader } from '../../labs/read.ts';
import { Btn, copyText, Field, IconBtn, Select, useT } from '../kit.tsx';
import { MathTex } from '../math.tsx';
import { FieldError, TableFrame } from '../parts.tsx';
import { Inline } from '../learn/content.tsx';

// ---------------------------------------------------------------- what an item file exports
export interface Preset<S> {
  title: Bi;
  start: S;
}
export interface Panel<S = never> {
  /** part of the address: #/labs?l=<lab>&p=<panel> */
  id: string;
  title: Bi;
  /** short instructions, one sentence each */
  how: Bi[];
  /** what is exact, rounded, simulated or simplified here */
  exact: Bi;
  /** the first is shown when the panel opens; "Reset" returns to the chosen one */
  presets: Preset<S>[];
  /** starts from `start`; the frame mounts it anew for another example and for "Reset" */
  View: ComponentType<{ start: S }>;
}
/** Panels with different starting values in one list. */
export const panel = <S,>(p: Panel<S>): Panel => p as unknown as Panel;
export const bi = (en: string, ar: string): Bi => ({ en, ar });

// ---------------------------------------------------------------- text
/** The text of the interface language; {name} is replaced. For labels and attributes. */
export function useBi() {
  const { lang } = useT();
  return (b: Bi, p?: Record<string, string | number>) =>
    p ? b[lang].replace(/\{(\w+)\}/g, (m, k: string) => (k in p ? String(p[k]) : m)) : b[lang];
}
/** A sentence with $formulas$ and `code`. */
export function Text({ b, p, className = '' }: { b: Bi; p?: Record<string, string | number>; className?: string }) {
  const w = useBi();
  return (
    <span className={className}>
      <Inline s={w(b, p)} />
    </span>
  );
}
export const Note = ({ children, testId }: { children: ReactNode; testId?: string }) => (
  <p className="max-w-prose text-sm text-sub" data-testid={testId}>
    {children}
  </p>
);

// ---------------------------------------------------------------- input
export interface FieldState<T> {
  text: string;
  setText: (s: string) => void;
  /** null while the text cannot be read */
  value: T | null;
  problem: Problem | null;
}
/** What is typed and what it means. `read` must be a constant or memoised reader. */
export function useField<T>(start: string, read: Reader<T>): FieldState<T> {
  const [text, setText] = useState(start);
  const r = read(text);
  return { text, setText, value: r.ok ? r.value : null, problem: r.ok ? null : r.problem };
}
export function useProblem() {
  const t = useT();
  const w = useBi();
  return (p: Problem) => ('say' in p ? w(p.say) : t(p.key, p.p));
}
export function TextField<T>({
  label,
  f,
  testId,
  className = '',
  multiline,
  dir = 'ltr',
}: {
  label: string;
  f: FieldState<T>;
  testId: string;
  className?: string;
  multiline?: boolean;
  dir?: 'ltr' | 'auto';
}) {
  const say = useProblem();
  const id = useId();
  const props = {
    dir,
    spellCheck: false,
    autoCapitalize: 'off',
    autoComplete: 'off',
    value: f.text,
    'data-testid': testId,
    'aria-invalid': !!f.problem,
    'aria-describedby': f.problem ? id : undefined,
    className: `focus-ring w-full min-w-0 rounded-md border bg-surface px-2 py-1.5 font-mono text-sm ${f.problem ? 'border-danger' : 'border-control'}`,
  };
  return (
    <div className={`flex min-w-0 max-w-full flex-col gap-1 ${className}`}>
      <Field label={label}>
        {multiline ? (
          <textarea {...props} rows={4} maxLength={5000} onChange={(e) => f.setText(e.target.value)} />
        ) : (
          <input {...props} type="text" maxLength={1000} onChange={(e) => f.setText(e.target.value)} />
        )}
      </Field>
      {f.problem && (
        <span id={id}>
          <FieldError testId={`${testId}-error`}>{say(f.problem)}</FieldError>
        </span>
      )}
    </div>
  );
}
/** A whole number with a slider beside the field. */
export function IntField({
  label,
  value,
  onChange,
  lo,
  hi,
  testId,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  lo: number;
  hi: number;
  testId: string;
}) {
  const [text, setText] = useState(String(value));
  const [last, setLast] = useState(value);
  const t = useT();
  const say = useProblem();
  if (last !== value) {
    setLast(value);
    setText(String(value));
  }
  const r = int(lo, hi)(text);
  return (
    <div className="flex w-48 max-w-full flex-col gap-1">
      <Field label={label}>
        <input
          type="text"
          inputMode="numeric"
          dir="ltr"
          value={text}
          data-testid={testId}
          aria-invalid={!r.ok}
          maxLength={16}
          onChange={(e) => {
            setText(e.target.value);
            const q = int(lo, hi)(e.target.value);
            if (q.ok) {
              setLast(q.value);
              onChange(q.value);
            }
          }}
          className={`focus-ring w-full rounded-md border bg-surface px-2 py-1.5 text-sm tabular-nums ${r.ok ? 'border-control' : 'border-danger'}`}
        />
      </Field>
      <input
        type="range"
        dir="ltr"
        min={lo}
        max={hi}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {!r.ok && (
        <FieldError testId={`${testId}-error`}>
          {say(r.problem)} {t('labs.err.kept', { v: value })}
        </FieldError>
      )}
    </div>
  );
}
export function Choice<T extends string>({
  label,
  value,
  onChange,
  options,
  testId,
  className = '',
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { id: T; title: Bi }[];
  testId: string;
  className?: string;
}) {
  const w = useBi();
  return (
    <Field label={label} className={className}>
      <Select value={value} onChange={(e) => onChange(e.target.value as T)} data-testid={testId}>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {w(o.title)}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** The texts of a matrix while it is edited, and its value once every entry can be read. */
export interface MatrixState {
  text: string[][];
  setText: (m: string[][]) => void;
  value: Rat[][] | null;
}
export function useMatrix(start: string[][]): MatrixState {
  const [text, setText] = useState(start);
  const v = text.map((r) => r.map(ratOf));
  const complete = v.every((r) => r.every((x) => x !== null && Math.abs(x.toNumber()) <= 1e6));
  return { text, setText, value: complete ? (v as Rat[][]) : null };
}
/** Entries as whole numbers, fractions or decimals. Rows and columns can be changed up to `max`. */
export function MatrixField({
  name,
  m,
  max = 4,
  square,
  fixed,
}: {
  name: string;
  m: MatrixState;
  max?: number;
  square?: boolean;
  fixed?: boolean;
}) {
  const t = useT();
  const [rows, cols] = [m.text.length, m.text[0].length];
  const size = (r: number, c: number) =>
    m.setText(Array.from({ length: r }, (_, i) => Array.from({ length: c }, (_, j) => m.text[i]?.[j] ?? '0')));
  const counts = Array.from({ length: max }, (_, i) => i + 1);
  return (
    <fieldset className="flex w-fit max-w-full min-w-0 flex-col gap-2 rounded-md border border-line p-2">
      <legend className="px-1 text-sm font-medium">
        <bdi dir="ltr">{name}</bdi>
      </legend>
      {!fixed && (
        <div className="flex gap-2">
          <Field label={t('labs.rows')}>
            <Select
              value={rows}
              onChange={(e) => size(Number(e.target.value), square ? Number(e.target.value) : cols)}
              data-testid={`${name}-rows`}
            >
              {counts.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </Select>
          </Field>
          {!square && (
            <Field label={t('labs.cols')}>
              <Select value={cols} onChange={(e) => size(rows, Number(e.target.value))} data-testid={`${name}-cols`}>
                {counts.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </Select>
            </Field>
          )}
        </div>
      )}
      <div className="w-fit max-w-full overflow-x-auto p-0.5" dir="ltr">
        <div className="grid w-fit gap-1" style={{ gridTemplateColumns: `repeat(${cols}, 3.5rem)` }}>
          {m.text.map((r, i) =>
            r.map((x, j) => {
              const v = ratOf(x);
              const good = v !== null && Math.abs(v.toNumber()) <= 1e6;
              return (
                <input
                  key={`${i}-${j}`}
                  type="text"
                  value={x}
                  maxLength={16}
                  aria-label={t('labs.cell', { m: name, r: i + 1, c: j + 1 })}
                  aria-invalid={!good}
                  data-testid={`${name}-${i}-${j}`}
                  onChange={(e) =>
                    m.setText(m.text.map((q, a) => q.map((y, b) => (a === i && b === j ? e.target.value : y))))
                  }
                  className={`focus-ring h-9 w-full rounded-md border bg-surface px-1 text-center text-sm tabular-nums ${good ? 'border-control' : 'border-danger'}`}
                />
              );
            }),
          )}
        </div>
      </div>
      {!m.value && <FieldError testId={`${name}-error`}>{t('labs.err.rat')}</FieldError>}
    </fieldset>
  );
}

// ---------------------------------------------------------------- results
export type Exact = 'exact' | 'approx' | 'simulated';
const EXACT: Record<Exact, { text: Bi; cls: string }> = {
  exact: { text: bi('= exact', '= قيمة تامة'), cls: 'text-success' },
  approx: { text: bi('≈ rounded', '≈ قيمة مقرّبة'), cls: 'text-warning' },
  simulated: { text: bi('~ simulated', '~ من المحاكاة'), cls: 'text-warning' },
};
/** A result with the mark that says how far it can be trusted. */
export function Result({
  label,
  kind,
  tex,
  children,
  testId,
}: {
  label: string;
  kind: Exact;
  tex?: string;
  children?: ReactNode;
  testId?: string;
}) {
  const w = useBi();
  return (
    <div className="flex min-w-0 flex-col gap-0.5" data-testid={testId}>
      <span className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <span className="text-sub">{label}</span>
        <span className={`text-xs ${EXACT[kind].cls}`}>{w(EXACT[kind].text)}</span>
      </span>
      <span className="min-w-0 max-w-full">
        {tex !== undefined && <MathTex tex={tex} />}
        {children}
      </span>
    </div>
  );
}
/** Shown in place of a result while an input cannot be read. */
export function FixInput() {
  const t = useT();
  return (
    <p className="text-sm text-sub" role="status" data-testid="fix-input">
      {t('labs.fix')}
    </p>
  );
}

export interface Column {
  title: ReactNode;
  /** numbers are aligned at the end */
  num?: boolean;
}
export function DataTable({
  label,
  head,
  rows,
  mark,
  testId,
  ltr = true,
}: {
  label: string;
  head: (string | Column)[];
  rows: ReactNode[][];
  /** the rows to emphasise, e.g. of the current step */
  mark?: (row: number) => boolean;
  testId?: string;
  /** numbers and code read left to right; false for a table of sentences */
  ltr?: boolean;
}) {
  const cols = head.map((h) => (typeof h === 'string' ? { title: h } : h));
  // left to right also around the frame, so that on an Arabic page a wide table starts at its first column
  return (
    <div dir={ltr ? 'ltr' : undefined} className="relative w-fit max-w-full min-w-0">
      <TableFrame label={label}>
        <table className="text-sm tabular-nums" dir={ltr ? 'ltr' : undefined} data-testid={testId}>
          <caption className="sr-only">{label}</caption>
          <thead className="bg-muted">
            <tr>
              {cols.map((c, i) => (
                <th key={i} scope="col" className="border border-line px-2 py-1 font-medium" dir="auto">
                  {c.title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr
                key={i}
                aria-current={mark?.(i) ? 'true' : undefined}
                className={mark?.(i) ? 'bg-accent/15 font-semibold' : ''}
              >
                {r.map((c, j) => (
                  <td key={j} className={`border border-line px-2 py-1 ${cols[j]?.num ? 'text-end' : ''}`}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </TableFrame>
    </div>
  );
}

export type BarTone = 'plain' | 'active' | 'other' | 'done';
const BAR: Record<BarTone, string> = {
  plain: 'bg-muted border-control',
  active: 'bg-accent text-accent-ink border-accent',
  other: 'bg-surface border-accent border-dashed',
  done: 'bg-success/20 border-success',
};
/** An array as a row of cells, each with its index and an optional mark such as i or pivot. */
export function Cells({
  values,
  tone,
  mark,
  label,
  testId,
}: {
  values: ReactNode[];
  tone?: (i: number) => BarTone;
  mark?: (i: number) => string;
  label: string;
  testId?: string;
}) {
  return (
    <div dir="ltr" className="relative w-fit max-w-full min-w-0">
      <TableFrame label={label}>
        <ol className="flex w-fit gap-1 p-0.5" data-testid={testId}>
          {values.map((v, i) => (
            <li key={i} className="flex min-w-10 flex-col items-center gap-0.5 text-xs text-sub">
              <span>{i}</span>
              <span
                data-tone={tone?.(i) ?? 'plain'}
                className={`flex h-10 w-full items-center justify-center rounded border px-1.5 text-sm font-medium tabular-nums ${BAR[tone?.(i) ?? 'plain']} ${(tone?.(i) ?? 'plain') === 'active' ? '' : 'text-ink'}`}
              >
                {v}
              </span>
              <span className="h-4 font-mono">{mark?.(i) ?? ''}</span>
            </li>
          ))}
        </ol>
      </TableFrame>
    </div>
  );
}

// ---------------------------------------------------------------- steps
const PLAY_MS = 1200;
/** Moves through `count` steps by buttons, slider, arrow keys or automatically. The learner sets the pace: nothing plays
 *  by itself. When the input changes, give the player another `key` so that it starts again. */
export function StepPlayer({
  count,
  children,
  start = 0,
}: {
  count: number;
  children: (i: number) => ReactNode;
  start?: number;
}) {
  const t = useT();
  const [at, setAt] = useState(Math.min(start, count - 1));
  const [playing, setPlaying] = useState(false);
  const i = Math.max(0, Math.min(at, count - 1));
  const running = playing && i < count - 1;
  useEffect(() => {
    if (!running) return;
    const id = setTimeout(() => setAt(i + 1), PLAY_MS);
    return () => clearTimeout(id);
  }, [running, i]);
  const go = (k: number) => {
    setPlaying(false);
    setAt(Math.max(0, Math.min(k, count - 1)));
  };
  const rtl = t.lang === 'ar';
  const [First, Back, On, Last] = rtl
    ? [ChevronLast, ChevronRight, ChevronLeft, ChevronFirst]
    : [ChevronFirst, ChevronLeft, ChevronRight, ChevronLast];
  return (
    <div className="flex min-w-0 flex-col gap-3" data-testid="steps" data-step={i} data-steps={count}>
      <div className="no-print flex flex-wrap items-center gap-1">
        <IconBtn label={t('labs.first')} onClick={() => go(0)} disabled={i === 0}>
          <First size={16} aria-hidden />
        </IconBtn>
        <IconBtn label={t('labs.back')} onClick={() => go(i - 1)} disabled={i === 0} data-testid="step-back">
          <Back size={16} aria-hidden />
        </IconBtn>
        <IconBtn
          label={t(running ? 'labs.pause' : 'labs.play')}
          onClick={() => {
            if (i === count - 1) setAt(0);
            setPlaying(!running);
          }}
          disabled={count < 2}
          data-testid="step-play"
        >
          {running ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
        </IconBtn>
        <IconBtn label={t('labs.next')} onClick={() => go(i + 1)} disabled={i === count - 1} data-testid="step-next">
          <On size={16} aria-hidden />
        </IconBtn>
        <IconBtn
          label={t('labs.last')}
          onClick={() => go(count - 1)}
          disabled={i === count - 1}
          data-testid="step-last"
        >
          <Last size={16} aria-hidden />
        </IconBtn>
        <input
          type="range"
          min={0}
          max={count - 1}
          value={i}
          disabled={count < 2}
          aria-label={t('labs.position')}
          onChange={(e) => go(Number(e.target.value))}
          className="mx-1 w-32 sm:w-56"
          data-testid="step-slider"
        />
        <span className="text-sm tabular-nums text-sub" aria-live={running ? 'off' : 'polite'} data-testid="step-label">
          {t('labs.step', { i: i + 1, n: count })}
        </span>
      </div>
      <div className="flex min-w-0 flex-col gap-3">{children(i)}</div>
    </div>
  );
}

// ---------------------------------------------------------------- copying
export function CopyBtn({ text, label, testId }: { text: string; label?: string; testId?: string }) {
  const t = useT();
  const [said, setSaid] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Btn
        data-testid={testId}
        onClick={() => void copyText(text).then((done) => setSaid(done ? 'labs.copied' : 'labs.copyFailed'))}
      >
        <Copy size={14} aria-hidden /> {label ?? t('labs.copy')}
      </Btn>
      <span role="status" className="text-xs text-sub">
        {said && t(said)}
      </span>
    </span>
  );
}
