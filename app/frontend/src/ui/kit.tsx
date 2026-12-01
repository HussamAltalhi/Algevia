import { memo, type ButtonHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import type { Step } from '../core/types.ts';

export { useT } from './i18n.ts';
import { useT } from './i18n.ts';

const KATEX_OPTS = {
  throwOnError: false,
  trust: false, // never allow \href, \includegraphics, \htmlClass … (untrusted data safe)
  strict: 'ignore' as const,
  maxSize: 50,
  maxExpand: 500,
  output: 'html' as const,
};
const texCache = new Map<string, string>();
export function renderTex(tex: string, display = false): string {
  const key = (display ? 'D' : 'I') + tex;
  let html = texCache.get(key);
  if (html === undefined) {
    html = katex.renderToString(tex, { ...KATEX_OPTS, displayMode: display });
    if (texCache.size > 4000) texCache.clear();
    texCache.set(key, html);
  }
  return html;
}

/** Mathematics is always rendered LTR and direction-isolated, with KaTeX fonts (never the UI font). */
export const MathTex = memo(function MathTex({
  tex,
  display = false,
  className = '',
}: {
  tex: string;
  display?: boolean;
  className?: string;
}) {
  return (
    <span
      dir="ltr"
      className={`math ${display ? 'math-block' : ''} ${className}`}
      dangerouslySetInnerHTML={{ __html: renderTex(tex, display) }}
    />
  );
});

export function Btn({
  variant = 'default',
  className = '',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default' | 'primary' | 'ghost' }) {
  const v =
    variant === 'primary'
      ? 'bg-accent text-accent-ink hover:opacity-90 border-transparent'
      : variant === 'ghost'
        ? 'bg-transparent hover:bg-muted border-transparent'
        : 'bg-surface hover:bg-muted border-control';
  return (
    <button
      type="button"
      {...p}
      className={`focus-ring inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm font-medium disabled:opacity-50 ${v} ${className}`}
    />
  );
}

export function IconBtn({
  label,
  children,
  className = '',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...p}
      className={`focus-ring inline-flex h-8 w-8 items-center justify-center rounded-md text-sub hover:bg-muted hover:text-ink ${className}`}
    >
      {children}
    </button>
  );
}

export function Field({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1 text-sm ${className}`}>
      <span className="text-sub">{label}</span>
      {children}
    </label>
  );
}

export function Select({ className = '', ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...p}
      className={`focus-ring rounded-md border border-control bg-surface px-2 py-1.5 text-sm ${className}`}
    />
  );
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
      <input
        type="checkbox"
        className="h-4 w-4 accent-[rgb(var(--accent))]"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

export function Card({
  title,
  children,
  actions,
  className = '',
}: {
  title?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-lg border border-line bg-surface p-4 ${className}`}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-base font-semibold">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Steps({ steps }: { steps: Step[] }) {
  const t = useT();
  return (
    <ol className="flex flex-col gap-1.5">
      {steps.map((s, i) => (
        <li key={i} className="flex flex-col gap-0.5 border-s-2 border-line ps-3">
          <span className="text-xs font-medium text-sub">{t(`step.${s.k}`, s.p)}</span>
          {s.tex && <MathTex tex={s.tex} />}
        </li>
      ))}
    </ol>
  );
}

export const LevelBadge = ({ level }: { level: number }) => {
  const t = useT();
  return (
    <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-sub">{`L${level} · ${t(`level.${level}`)}`}</span>
  );
};

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export async function copyText(s: string) {
  try {
    await navigator.clipboard.writeText(s);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = s;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}
