import {
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { flushSync } from 'react-dom';
import { Trash2 } from 'lucide-react';

export { useT } from './i18n.ts';
import { useT } from './i18n.ts';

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

const ARABIC = /[\u0600-\u06ff]/;
export function Field({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex max-w-full min-w-0 flex-col gap-1 text-sm ${className}`}>
      {/* "f(x) =" and "a = 2" are read from the left, also on an Arabic page */}
      <span className="text-sub">{ARABIC.test(label) ? label : <bdi dir="ltr">{label}</bdi>}</span>
      {children}
    </label>
  );
}

/**
 * A number the learner types. The text stays as typed and the value follows as soon as it is allowed; leaving the field
 * corrects it. (A field that corrects every key cannot be cleared: 20 typed over 1 became 120.)
 */
export function NumInput({
  value,
  onValue,
  min,
  max,
  step = 1,
  empty,
  className = 'w-24 px-2 py-1.5',
  ...p
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'onBlur' | 'type'> & {
  value: number;
  onValue: (n: number) => void;
  min: number;
  max: number;
  step?: number;
  /** what an empty field means; without it the last value comes back */
  empty?: number;
}) {
  const [text, setText] = useState<string | null>(null);
  const read = (s: string) => (s.trim() === '' ? (empty ?? NaN) : Number(s));
  return (
    <input
      {...p}
      type="number"
      min={min}
      max={max}
      step={step}
      value={text ?? value}
      onChange={(e) => {
        setText(e.target.value);
        const n = read(e.target.value);
        if (n > max)
          onValue(max); // a button can be pressed while the field still has the focus (phones)
        else if (n >= min && (step < 1 || Number.isInteger(n))) onValue(n);
      }}
      onBlur={() => {
        const n = read(text ?? '');
        if (text !== null && Number.isFinite(n)) onValue(Math.max(min, Math.min(max, step < 1 ? n : Math.round(n))));
        setText(null);
      }}
      className={`focus-ring rounded-md border border-control bg-surface text-sm ${className}`}
    />
  );
}

export function Select({ className = '', ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...p}
      className={`focus-ring max-w-full rounded-md border border-control bg-surface px-2 text-sm ${className}`}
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

/** A button that asks once more, in its place, before something that cannot be undone. The keyboard goes to "Cancel" and
 *  from there back to the button. */
export function ConfirmBtn({
  label,
  yes = label,
  confirm,
  onConfirm,
  icon,
  testId,
  variant = 'ghost',
  disabled = false,
  ask,
}: {
  label: string;
  /** the button that does it, when it is named differently */
  yes?: string;
  /** what will happen */
  confirm?: string;
  onConfirm: () => void;
  icon?: ReactNode;
  testId?: string;
  variant?: 'default' | 'ghost';
  disabled?: boolean;
  /** asked at the click: is there anything to lose? Without it always */
  ask?: () => boolean;
}) {
  const t = useT();
  const box = useRef<HTMLSpanElement>(null);
  const [sure, setSure] = useState(false);
  if (sure && disabled) setSure(false); // there is nothing to ask about any more
  const show = (v: boolean) => {
    flushSync(() => setSure(v));
    box.current?.querySelector<HTMLElement>('[data-safe]')?.focus();
  };
  return (
    <span ref={box} className="contents">
      {sure ? (
        <span
          className="inline-flex flex-wrap items-center gap-1 outline-none"
          role="group"
          aria-label={confirm ?? label}
          tabIndex={-1} // a click on its text keeps the focus here, so Escape still closes it
          data-keys
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return;
            e.stopPropagation();
            show(false);
          }}
        >
          {confirm && <span className="text-xs text-sub">{confirm}</span>}
          <Btn
            onClick={(e) => {
              if (e.detail > 1) return; // the second half of a double click has not read the question
              setSure(false);
              onConfirm();
            }}
            data-testid={testId && `${testId}-confirm`}
          >
            {yes}
          </Btn>
          <Btn variant="ghost" onClick={() => show(false)} data-safe>
            {t('practice.cancel')}
          </Btn>
        </span>
      ) : (
        <Btn
          variant={variant}
          disabled={disabled}
          onClick={() => (!ask || ask() ? show(true) : onConfirm())}
          data-testid={testId}
          data-safe
        >
          {icon} {label}
        </Btn>
      )}
    </span>
  );
}

/** A delete button that asks once more before deleting. */
export function DeleteButton({ onDelete, testId }: { onDelete: () => void; testId?: string }) {
  const t = useT();
  return (
    <ConfirmBtn
      label={t('ws.delete')}
      yes={t('ws.confirmDelete')}
      onConfirm={onDelete}
      icon={<Trash2 size={14} aria-hidden />}
      testId={testId}
    />
  );
}
