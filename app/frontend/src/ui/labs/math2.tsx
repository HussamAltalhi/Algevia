// Parts shared by the statistics, probability, set, calculator and LaTeX entries.
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Rat } from '../../core/rational.ts';
import type { Bi } from '../../learn/types.ts';
import { insertAt } from '../../labs/insert.ts';
import { decimalOf, surdDecimal } from '../../labs/numbers.ts';
import { Rat as R } from '../../core/rational.ts';
import { ratDigits, surdTex, type Surd } from '../../viz/distributions.ts';
import { MathTex } from '../math.tsx';
import { Result, useBi, type FieldState } from './kit.tsx';

/** Up to this many digits a fraction is set as a formula; a longer one is text that wraps. */
const SHORT = 26;
export const Long = ({ s }: { s: string }) => (
  <span dir="ltr" className="block break-all font-mono text-xs tabular-nums">
    {s}
  </span>
);
const decTex = (d: { text: string; rounded: boolean }) => `${d.rounded ? '\\approx' : '='} ${d.text}`;

/** `lhs = value` with its decimal; an exact value stays exact however long it is. */
export function Exactly({ lhs, r }: { lhs: string; r: Rat }) {
  const short = ratDigits(r) <= SHORT;
  const dec = r.isInt() ? '' : decTex(decimalOf(r));
  return short ? (
    <MathTex tex={`${lhs} = ${r.tex()} ${dec}`} />
  ) : (
    <>
      <MathTex tex={`${lhs} ${dec}`} />
      <Long s={`= ${r}`} />
    </>
  );
}
export function RootOf({ lhs, s }: { lhs: string; s: Surd }) {
  const rational = s.rad === 1n;
  const dec = rational && s.coef.isInt() ? '' : decTex(surdDecimal(R.ZERO, s.coef, s.rad));
  const short = ratDigits(s.coef) + s.rad.toString().length <= SHORT;
  return short ? (
    <MathTex tex={`${lhs} = ${surdTex(s)} ${dec}`} />
  ) : (
    <>
      <MathTex tex={`${lhs} ${dec}`} />
      <Long s={`= ${s.coef}·√${s.rad}`} />
    </>
  );
}
export function Item({ title, testId, children }: { title: Bi; testId: string; children: ReactNode }) {
  const w = useBi();
  return (
    <Result label={w(title)} kind="exact" testId={testId}>
      {children}
    </Result>
  );
}

/** Buttons that write into a text field at its cursor. Put `box` around the field. */
export function useInsert(f: FieldState<unknown>) {
  const box = useRef<HTMLDivElement>(null);
  const next = useRef<number | null>(null);
  const field = () => box.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea') ?? null;
  useLayoutEffect(() => {
    if (next.current === null) return;
    const el = field();
    el?.focus();
    el?.setSelectionRange(next.current, next.current);
    next.current = null;
  }, [f.text]);
  const insert = (piece: string) => {
    const el = field();
    const e = insertAt(f.text, el?.selectionStart ?? f.text.length, el?.selectionEnd ?? f.text.length, piece);
    next.current = e.at;
    f.setText(e.text);
  };
  /** the sign before the cursor, or what is selected */
  const erase = () => {
    const el = field();
    const to = el?.selectionEnd ?? f.text.length;
    const from = el?.selectionStart ?? to;
    const a = from === to ? Math.max(0, from - 1) : from;
    next.current = a;
    f.setText(f.text.slice(0, a) + f.text.slice(to));
  };
  return { box, insert, erase };
}
export function Key({
  onClick,
  label,
  children,
  testId,
}: {
  onClick: () => void;
  label?: string;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      data-testid={testId}
      className="focus-ring inline-flex min-h-10 min-w-10 items-center justify-center rounded-md border border-control bg-surface px-2 text-sm hover:bg-muted"
    >
      {children}
    </button>
  );
}
