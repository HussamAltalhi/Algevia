// Design System 2.0 (H10): dialogs, drawers, the confirm question and short notices. The browser's own <dialog> keeps
// the focus inside, makes the rest of the page inert, closes with Escape and gives the focus back.
import { useEffect, useId, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useT } from './i18n.ts';
import { TONE, type Tone } from './parts.tsx';

export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  side = 'center',
  testId,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  /** 'start': a drawer at the side where reading begins */
  side?: 'center' | 'start';
  testId?: string;
}) {
  const t = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) {
      d.showModal();
      // showModal focuses the first control; React's autoFocus runs before it and is lost
      d.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    } else if (!open && d.open) d.close();
  }, [open]);
  // a page that goes away with its dialog open must not leave the document inert
  useEffect(() => {
    const d = ref.current!;
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      data-testid={testId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      className={`dialog no-print bg-surface p-0 text-ink shadow-pop ${side === 'start' ? 'dialog-start' : 'dialog-center rounded-lg border border-line'}`}
    >
      {open && (
        <div className="flex max-h-[inherit] flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
            <h2 id={id} className="text-base font-semibold">
              {title}
            </h2>
            <button
              type="button"
              aria-label={t('common.close')}
              onClick={onClose}
              className="focus-ring inline-flex h-8 w-8 items-center justify-center rounded-md text-sub hover:bg-muted hover:text-ink"
            >
              <X size={16} aria-hidden />
            </button>
          </div>
          <div className="min-h-0 overflow-y-auto px-4 py-3">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-4 py-2.5">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

// ---------------------------------------------------------------- one store for questions and notices
interface Question {
  title: string;
  body: string;
  action: string;
  answer: (yes: boolean) => void;
}
interface Notice {
  id: number;
  text: string;
  tone: Tone;
}
let question: Question | null = null;
let notices: Notice[] = [];
let nextId = 1;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};

/** Asks before something that cannot be undone. Closing the question means no. */
export function askConfirm(q: Omit<Question, 'answer'>): Promise<boolean> {
  question?.answer(false);
  return new Promise((resolve) => {
    question = {
      ...q,
      answer: (yes) => {
        question = null;
        emit();
        resolve(yes);
      },
    };
    emit();
  });
}
export const dismissNotice = (id: number) => {
  notices = notices.filter((n) => n.id !== id);
  emit();
};
/** A short notice about something that happened. A problem stays until it is closed; the rest leave after 6 seconds. */
export function notify(text: string, tone: Tone = 'success'): void {
  const id = nextId++;
  notices = [...notices.filter((n) => n.text !== text), { id, text, tone }].slice(-3);
  emit();
  if (tone !== 'danger') setTimeout(() => dismissNotice(id), 6000);
}
export const currentNotices = () => notices;

/** Mounted once in the application frame. */
export function Overlays() {
  const t = useT();
  const q = useSyncExternalStore(subscribe, () => question);
  const list = useSyncExternalStore(subscribe, currentNotices);
  const cls = 'focus-ring rounded-md border px-3 py-1.5 text-sm font-medium';
  return (
    <>
      <Dialog
        open={!!q}
        onClose={() => q?.answer(false)}
        title={q?.title ?? ''}
        testId="confirm"
        footer={
          <>
            <button
              type="button"
              className={`${cls} border-control bg-surface hover:bg-muted`}
              onClick={() => q?.answer(false)}
            >
              {t('practice.cancel')}
            </button>
            <button
              type="button"
              className={`${cls} border-transparent bg-danger text-surface hover:opacity-90`}
              onClick={() => q?.answer(true)}
              data-testid="confirm-yes"
            >
              {q?.action}
            </button>
          </>
        }
      >
        <p className="text-sm">{q?.body}</p>
      </Dialog>
      <div
        role="status"
        aria-live="polite"
        className="no-print pointer-events-none fixed inset-x-0 bottom-3 z-40 flex flex-col items-center gap-2 px-3"
      >
        {list.map((n) => {
          const { icon: Icon, cls: tone, ink } = TONE[n.tone];
          return (
            <div
              key={n.id}
              data-testid="toast"
              className={`pointer-events-auto flex max-w-md items-center gap-2 rounded-lg border px-3 py-2 text-sm shadow-pop ${tone}`}
            >
              <Icon size={16} aria-hidden className={`shrink-0 ${ink}`} />
              <span className="min-w-0 break-words">{n.text}</span>
              <button
                type="button"
                aria-label={t('common.close')}
                onClick={() => dismissNotice(n.id)}
                className="focus-ring rounded p-1 text-sub hover:text-ink"
              >
                <X size={14} aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
