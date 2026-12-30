import {
  memo,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import katex from 'katex';
import { Trash2 } from 'lucide-react';
import 'katex/dist/katex.min.css';
import { macroIn } from '../core/tex.ts';
import type { Step } from '../core/types.ts';
import { SYSTEM_CLASS, markSystems, splitTex } from './mathSplit.ts';
import { observeFit } from './mathFit.ts';

export { useT } from './i18n.ts';
import { useT } from './i18n.ts';

const KATEX_OPTS = {
  throwOnError: false,
  // never allow \href, \includegraphics, \htmlId, \htmlData, \htmlStyle … (untrusted data safe); the one exception is
  // \htmlClass with the single class that marks a system of equations (R-010), which only selects a CSS rule
  trust: (c: { command: string; class?: string }) => c.command === '\\htmlClass' && c.class === SYSTEM_CLASS,
  strict: 'ignore' as const,
  maxSize: 50,
  maxExpand: 500,
  output: 'html' as const,
};
/**
 * Release M (D-75): KaTeX typesets ' and ` in text as curly quotes ’ and ‘ — also inside \texttt, where every dataset
 * writes code and SQL (CS03 and CS10 strings such as 'ops'), so a query read off the screen had quotes no database
 * accepts. Inside KaTeX's texttt spans the straight characters are restored; the stored data is not changed, and text
 * outside \texttt keeps its typographic quotes.
 */
export const straightenCode = (html: string): string =>
  html.replace(
    /(<span class="[^"]*\btexttt\b[^"]*"[^>]*>)([^<]*)/g,
    (_, open: string, text: string) => open + text.replace(/\u2019/g, "'").replace(/\u2018/g, '`'),
  );

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const texCache = new Map<string, string>();
export function renderTex(tex: string, display = false): string {
  const key = (display ? 'D' : 'I') + tex;
  let html = texCache.get(key);
  if (html === undefined) {
    html = macroIn(tex)
      ? `<span class="katex-error" title="Macro definitions are not rendered">${escapeHtml(tex)}</span>`
      : straightenCode(katex.renderToString(tex, { ...KATEX_OPTS, displayMode: display }));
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
  const { parts: pieces, gaps } = splitTex(tex);
  const parts = pieces.map(markSystems); // systems of equations get a class for their narrow-screen spacing (R-010)
  // R-010: side-by-side pieces (a system and its augmented matrix, a matrix equation and its matrices) wrap on a
  // narrow line instead of scrolling; the joining space has the width of the \qquad / \quad it replaces.
  const html =
    parts.length === 1
      ? renderTex(parts[0], display)
      : parts
          .map(
            (p, i) => (i ? `<span class="math-gap" style="--gap:${gaps[i - 1]}"> </span>` : '') + renderTex(p, display),
          )
          .join('');
  // R-017: a slightly too wide formula is drawn smaller on a narrow screen (≥ 81 %); refitted when the content changes
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => observeFit(ref.current), [html]);
  return (
    <span
      ref={ref}
      dir="ltr"
      className={`math ${display ? 'math-block' : ''} ${parts.length > 1 ? 'math-split' : ''} ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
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
    <label className={`flex max-w-full min-w-0 flex-col gap-1 text-sm ${className}`}>
      <span className="text-sub">{label}</span>
      {children}
    </label>
  );
}

export function Select({ className = '', ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...p}
      className={`focus-ring max-w-full rounded-md border border-control bg-surface px-2 py-1.5 text-sm ${className}`}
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

/** A ref that moves the focus to its element when that appears. */
export const focusIt = (el: HTMLElement | null) => el?.focus();
export function Card({
  title,
  children,
  actions,
  className = '',
  id,
  arrive = false,
}: {
  title?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
  /** the card takes the place of what had the focus (a finished step, a submitted test): its heading gets the focus */
  arrive?: boolean;
  /** an anchor to scroll to (Release N: the My Workspace hub) */
  id?: string;
}) {
  return (
    <section id={id} className={`scroll-mt-16 rounded-lg border border-line bg-surface p-4 shadow-card ${className}`}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && (
            <h2 className="text-base font-semibold outline-none" {...(arrive ? { tabIndex: -1, ref: focusIt } : {})}>
              {title}
            </h2>
          )}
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
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(1)} GB`;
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

/** A delete button that asks once more before deleting. */
export function DeleteButton({ onDelete, testId }: { onDelete: () => void; testId?: string }) {
  const t = useT();
  const [sure, setSure] = useState(false);
  return sure ? (
    <span className="inline-flex gap-1">
      <Btn onClick={onDelete} data-testid={testId ? `${testId}-confirm` : undefined}>
        {t('ws.confirmDelete')}
      </Btn>
      <Btn variant="ghost" onClick={() => setSure(false)}>
        {t('practice.cancel')}
      </Btn>
    </span>
  ) : (
    <Btn variant="ghost" onClick={() => setSure(true)} data-testid={testId}>
      <Trash2 size={14} aria-hidden /> {t('ws.delete')}
    </Btn>
  );
}
