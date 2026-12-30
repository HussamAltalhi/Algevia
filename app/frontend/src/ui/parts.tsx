// Design System 2.0 (H01, H04, H07, H08, H12; docs/DESIGN_SYSTEM.md): shared parts without KaTeX, so that the
// application shell can use them without a larger first load. Formula parts and buttons live in kit.tsx.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import { useHeading } from './arrive.ts';
import { useT } from './i18n.ts';
import { groupOf, isHere, navHref, type Route } from './nav.ts';
import { useDomainOnScreen } from './place.ts';

/** A link that looks like a button (kit.tsx Btn). */
export const linkButton = (primary = false) =>
  `link-btn focus-ring inline-flex w-fit items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm font-medium ${primary ? 'border-transparent bg-accent text-accent-ink hover:opacity-90' : 'border-control bg-surface hover:bg-muted'}`;

// ---------------------------------------------------------------- messages
export type Tone = 'info' | 'success' | 'warning' | 'danger';
export const TONE: Record<Tone, { icon: typeof Info; cls: string; ink: string }> = {
  info: { icon: Info, cls: 'border-info/40 bg-info-soft', ink: 'text-info' },
  success: { icon: CircleCheck, cls: 'border-success/40 bg-success-soft', ink: 'text-success' },
  warning: { icon: TriangleAlert, cls: 'border-warning/40 bg-warning-soft', ink: 'text-warning' },
  danger: { icon: CircleAlert, cls: 'border-danger/40 bg-danger-soft', ink: 'text-danger' },
};
/** A message about something on this page. Problems are announced at once, everything else politely. */
export function Alert({
  tone = 'info',
  children,
  className = '',
  testId,
  still = false,
}: {
  /** part of the text from the start, so nothing is announced */
  still?: boolean;
  tone?: Tone;
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  const { icon: Icon, cls, ink } = TONE[tone];
  return (
    <div
      role={still ? 'note' : tone === 'danger' ? 'alert' : 'status'}
      data-testid={testId}
      className={`flex items-start gap-2 rounded-md border px-3 py-2 text-sm text-ink ${cls} ${className}`}
    >
      <Icon size={16} aria-hidden className={`mt-0.5 shrink-0 ${ink}`} />
      <div className="min-w-0 break-words">{children}</div>
    </div>
  );
}

/** What is wrong with the value beside it. A span, so it may stand inside a label. */
export function FieldError({ children, testId }: { children: ReactNode; testId?: string }) {
  const Icon = TONE.danger.icon;
  return (
    <span role="alert" data-testid={testId} className="flex items-start gap-1.5 text-sm text-danger">
      <Icon size={14} aria-hidden className="mt-1 shrink-0" />
      <span className="min-w-0 break-words">{children}</span>
    </span>
  );
}

/** Nothing to show yet, and what to do about it. */
export function EmptyState({
  children,
  action,
  testId,
}: {
  children: ReactNode;
  /** a link to the page that helps, or a button */
  action?: { href: string; label: string } | ReactElement;
  testId?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-line px-4 py-8 text-center">
      <p className="max-w-prose text-sub" data-testid={testId}>
        {children}
      </p>
      {action &&
        ('href' in action ? (
          <a href={action.href} className={linkButton()}>
            {action.label}
          </a>
        ) : (
          action
        ))}
    </div>
  );
}

// ---------------------------------------------------------------- loading
/** Grey lines in the place of text or cards that are still loading; the words are for screen readers. */
export function Loading({ lines = 3, className = '' }: { lines?: number; className?: string }) {
  const t = useT();
  return (
    <div role="status" className={`flex flex-col gap-2 ${className}`} data-testid="loading">
      <span className="sr-only">{t('common.loading')}</span>
      {Array.from({ length: lines }, (_, i) => (
        <span
          key={i}
          aria-hidden
          className="skeleton h-4 rounded"
          style={{ width: `${[92, 100, 74, 86, 64][i % 5]}%` }}
        />
      ))}
    </div>
  );
}
/** The frame of a page while its code loads: a title and two cards, so that the page does not jump. */
export function PageSkeleton() {
  const t = useT();
  return (
    <div role="status" className="flex flex-col gap-4" data-testid="page-skeleton">
      <span className="sr-only">{t('common.loading')}</span>
      <span aria-hidden className="skeleton h-4 w-40 rounded" />
      <span aria-hidden className="skeleton h-7 w-56 max-w-full rounded" />
      <span aria-hidden className="skeleton h-32 w-full rounded-lg" />
      <span aria-hidden className="skeleton h-48 w-full rounded-lg" />
    </div>
  );
}

export function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const part = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(value, max)}
      className="h-2 w-full overflow-hidden rounded-full bg-muted"
    >
      <div className="h-full rounded-full bg-success" style={{ width: `${part * 100}%` }} />
    </div>
  );
}

// ---------------------------------------------------------------- moving around
export function Pager({
  page,
  pages,
  onPage,
  children,
  className = '',
}: {
  page: number;
  pages: number;
  onPage: (page: number) => void;
  children?: ReactNode;
  className?: string;
}) {
  const t = useT();
  const [Back, On] = t.lang === 'ar' ? [ChevronRight, ChevronLeft] : [ChevronLeft, ChevronRight];
  const cls =
    'focus-ring inline-flex items-center gap-1 rounded-md border border-control bg-surface px-2.5 py-1.5 font-medium hover:bg-muted disabled:opacity-50';
  return (
    <div className={`no-print flex flex-wrap items-center gap-2 text-sm ${className}`}>
      <button type="button" className={cls} onClick={() => onPage(Math.max(0, page - 1))} disabled={page === 0}>
        <Back size={14} aria-hidden /> {t('common.prev')}
      </button>
      <span className="tabular-nums">{`${t('common.page')} ${page + 1} ${t('common.of')} ${pages}`}</span>
      <button
        type="button"
        className={cls}
        onClick={() => onPage(Math.min(pages - 1, page + 1))}
        disabled={page >= pages - 1}
      >
        {t('common.next')} <On size={14} aria-hidden />
      </button>
      {children}
    </div>
  );
}

/** Which tab a key moves to (null: the key does nothing here). The arrows follow the reading direction. */
export function tabAfterKey(key: string, at: number, count: number, rtl: boolean): number | null {
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  const step = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
  return step ? (at + (rtl ? -step : step) + count) % count : null;
}
/** One tab stop; the arrow keys move between the tabs, and moving selects. */
export function Tabs<T extends string>({
  items,
  value,
  onChange,
  disabled,
  testId,
  label,
  labelledBy,
}: {
  items: { id: T; label: string }[];
  /** null: the chosen tab is in another list of the same group */
  value: T | null;
  onChange: (id: T) => void;
  disabled?: boolean;
  testId?: string;
  label?: string;
  labelledBy?: string;
}) {
  const t = useT();
  const list = useRef<HTMLDivElement>(null);
  const at = items.findIndex((i) => i.id === value);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const buttons = [...list.current!.querySelectorAll<HTMLButtonElement>('[role=tab]')];
    const from = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const to = tabAfterKey(e.key, from, buttons.length, t.lang === 'ar');
    if (from < 0 || to === null || disabled) return;
    e.preventDefault();
    buttons[to].focus();
    onChange(items[to].id);
  };
  return (
    <div
      ref={list}
      role="tablist"
      aria-label={label}
      aria-labelledby={labelledBy}
      onKeyDown={onKey}
      data-testid={testId}
      className="flex flex-wrap gap-1 border-b border-line"
    >
      {items.map((it, i) => (
        <button
          key={it.id}
          type="button"
          role="tab"
          aria-selected={value === it.id}
          tabIndex={i === Math.max(0, at) ? 0 : -1}
          disabled={disabled}
          onClick={() => onChange(it.id)}
          className={`focus-ring -mb-px rounded-t-md border-b-2 px-3 py-2 text-sm ${value === it.id ? 'border-accent font-semibold text-accent' : 'border-transparent text-sub hover:text-ink'}`}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

/** A small panel under its button. Escape closes it and returns the focus; so does choosing something outside. */
export function Popover({
  button,
  label,
  children,
  className = '',
  testId,
}: {
  button: ReactNode;
  /** what the button opens, for screen readers (default: the text of the button) */
  label?: string;
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      setOpen(false);
      root.current?.querySelector('button')?.focus();
    };
    const close = () => setOpen(false);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', key);
    addEventListener('hashchange', close);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', key);
      removeEventListener('hashchange', close);
    };
  }, [open]);
  return (
    <span ref={root} className="relative inline-block" data-testid={testId}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={label}
        onClick={() => setOpen((o) => !o)}
        className={`focus-ring inline-flex items-center gap-1 rounded hover:text-ink ${className}`}
      >
        {button} <ChevronDown size={12} aria-hidden />
      </button>
      {open && (
        <div
          id={id}
          className="absolute start-0 top-full z-30 mt-1 w-max max-w-[min(20rem,80vw)] rounded-lg border border-line bg-surface p-1.5 text-sm text-ink shadow-pop"
        >
          {children}
        </div>
      )}
    </span>
  );
}

// ---------------------------------------------------------------- page frame (H04, H08)
/**
 * The top of every page: where it is (Home, its group with the neighbouring pages, the page itself), its title, one
 * optional sentence and its main actions.
 */
export function PageHeader({
  route,
  title,
  intro,
  actions,
  trail,
}: {
  /** the places between the page and what it shows now, e.g. the page itself and a subject */
  trail?: { label: string; href: string }[];
  route: Route;
  title: string;
  intro?: ReactNode;
  actions?: ReactNode;
}) {
  const t = useT();
  const heading = useHeading(route === 'dashboard' ? t('app.title') : `${title} · ${t('app.name')}`);
  const domain = useDomainOnScreen();
  const group = groupOf(route, domain);
  const Sep = t.lang === 'ar' ? ChevronLeft : ChevronRight;
  // a page named like its group ("Performance") is one crumb, not two
  const same = !!group?.title && t(group.title) === title;
  return (
    <header className="flex flex-col gap-1">
      {group?.title && (
        <nav aria-label={t('crumbs')} className="nav-part no-print text-xs text-sub" data-testid="crumbs">
          <ol className="flex flex-wrap items-center gap-1">
            <li>
              <a href="#/dashboard" className="focus-ring rounded hover:text-ink hover:underline">
                {t('nav.home')}
              </a>
            </li>
            {(group.items.length > 1 || !same) && (
              <li className="flex items-center gap-1" aria-current={same ? 'page' : undefined}>
                <Sep size={12} aria-hidden />
                {group.items.length > 1 ? (
                  <Popover button={t(group.title)}>
                    <ul className="flex flex-col">
                      {group.items.map((i) => {
                        const here = isHere(i, route, domain);
                        return (
                          <li key={navHref(i)}>
                            <a
                              href={navHref(i)}
                              aria-current={here ? 'page' : undefined}
                              className={`focus-ring flex items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-muted ${here ? 'font-semibold text-accent' : ''}`}
                            >
                              <i.icon size={14} aria-hidden /> {t(i.label)}
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  </Popover>
                ) : (
                  <span>{t(group.title)}</span>
                )}
              </li>
            )}
            {trail?.map((c) => (
              <li key={c.href} className="flex items-center gap-1">
                <Sep size={12} aria-hidden />
                <a href={c.href} className="focus-ring rounded hover:text-ink hover:underline">
                  {c.label}
                </a>
              </li>
            ))}
            {(!same || group.items.length === 1) && (
              <li className="flex items-center gap-1" aria-current="page">
                <Sep size={12} aria-hidden />
                <span className="text-ink">{title}</span>
              </li>
            )}
          </ol>
        </nav>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 ref={heading} tabIndex={-1} className="text-title font-semibold outline-none">
          {title}
        </h1>
        {actions && <div className="no-print ms-auto flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {intro && <p className="max-w-prose text-sm text-sub">{intro}</p>}
    </header>
  );
}

// ---------------------------------------------------------------- tables, charts, code (H07)
/** A wide table scrolls inside its own frame, which the keyboard can reach; the page never scrolls sideways. */
export function TableFrame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="x-scroll focus-ring relative overflow-x-auto overflow-y-hidden rounded"
    >
      {children}
    </div>
  );
}

export interface ChartTable {
  head: string[];
  rows: (string | number)[][];
}
/** A chart with the same numbers as a table, built only when it is opened. */
export function ChartFrame({
  label,
  table,
  children,
}: {
  label: string;
  table: () => ChartTable;
  children: ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const data = open ? table() : null;
  return (
    <figure className="flex min-w-0 flex-col gap-1.5" aria-label={label}>
      {children}
      <details
        className="no-print text-sm"
        open={open}
        onToggle={(e) => setOpen(e.currentTarget.open)}
        data-testid="chart-table"
      >
        <summary className="focus-ring w-fit cursor-pointer rounded text-xs text-sub hover:text-ink">
          {t('chart.table')}
        </summary>
        {data && (
          <div className="mt-1 max-h-72 overflow-auto rounded border border-line" tabIndex={0} dir="ltr">
            <table className="w-full text-xs tabular-nums">
              <caption className="sr-only">{label}</caption>
              <thead className="sticky top-0 bg-muted text-sub">
                <tr>
                  {data.head.map((h, i) => (
                    <th key={i} scope="col" className="px-2 py-1 text-end font-medium" dir="auto">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r, i) => (
                  <tr key={i} className="border-t border-line">
                    {r.map((c, j) => (
                      <td key={j} className="px-2 py-1 text-end">
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </details>
    </figure>
  );
}

/** Program text: always left to right, scrolls inside its frame, reachable by keyboard. */
export function CodeBlock({ code, label, testId }: { code: string; label: string; testId?: string }) {
  return (
    <pre
      dir="ltr"
      tabIndex={0}
      aria-label={label}
      data-testid={testId}
      className="x-scroll focus-ring overflow-x-auto rounded-md border border-line bg-muted p-3 [--under:var(--muted)]"
    >
      <code>{code}</code>
    </pre>
  );
}
