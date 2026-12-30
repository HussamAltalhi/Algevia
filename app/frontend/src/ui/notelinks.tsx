// What a note refers to (Release N D-76, 4.0 Release Z G02): the chip on the note, and the choice of something to refer to.
import '../i18n/notes.strings.ts';
import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { refHref } from '../learn/refs.ts';
import { linkKey, type NoteLink } from '../learning/notes.ts';
import { useT } from './kit.tsx';
import { Inline } from './learn/content.tsx';
import { catName, useLearning } from './learning.tsx';
import { logicAddress } from './nav.ts';
import type { SearchItem } from './search.ts';
import { SearchBox } from './SearchBox.tsx';
import { useSearchIndex } from './searchIndex.ts';
import { puzzleName, sessionLine } from './sessionname.ts';

/** Saved logic puzzle configurations and workbook templates live in LocalStorage (their pages own them). */
export function readStored(key: string): unknown[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
type PuzzleConfig = Parameters<typeof logicAddress>[0];
export const savedPuzzles = () =>
  readStored('algevia.logic.saved').filter(
    (c): c is PuzzleConfig =>
      !!c &&
      typeof c === 'object' &&
      typeof (c as PuzzleConfig).kind === 'string' &&
      typeof (c as PuzzleConfig).seed === 'string',
  );
const LANGUAGE = { ar: 'العربية', en: 'English' } as const;
/** What a puzzle is called in a note: type, level, the language of a puzzle with words, and seed. */
const configText = (t: ReturnType<typeof useT>, c: PuzzleConfig) =>
  [puzzleName(t, c.kind), `${t('common.level')} ${c.level}`, c.lang && LANGUAGE[c.lang], `\u2066${c.seed}\u2069`]
    .filter(Boolean)
    .join(' · ');

function linkText(t: ReturnType<typeof useT>, l: NoteLink): string {
  if (l.type === 'category') return `${l.id} · ${catName(t, l.id)}`;
  if (l.type === 'session') return l.label;
  return l.type === 'puzzle' ? configText(t, l) : l.title[t.lang];
}
function linkHref(l: NoteLink): string | null {
  if (l.type === 'category') return `#/${/^CS\d/.test(l.id) ? 'cs' : 'math'}?c=${l.id}`;
  if (l.type === 'session') return `#/history?s=${encodeURIComponent(l.id)}`;
  return l.type === 'puzzle' ? logicAddress(l) : refHref(l);
}
/** A link where there is a page to open; with `onRemove` also a button that takes it off the note. */
export function LinkChip({ link, onRemove }: { link: NoteLink; onRemove?: () => void }) {
  const t = useT();
  const name = linkText(t, link);
  const href = linkHref(link);
  const text = <Inline s={name} />;
  return (
    <span
      className="inline-flex max-w-full items-center gap-1 rounded bg-accent/10 px-1.5 py-0.5 text-xs text-accent"
      data-testid="note-link"
      data-link={linkKey(link)}
    >
      {href && !onRemove ? (
        <a href={href} className="focus-ring rounded underline">
          {text}
        </a>
      ) : (
        <span>{text}</span>
      )}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={t('note.link.remove', { name })}
          className="focus-ring rounded p-0.5"
          data-testid="note-link-remove"
        >
          <X size={12} aria-hidden />
        </button>
      )}
    </span>
  );
}

/** Search for something to refer to; recent results and saved puzzles are offered before anything is typed. */
export function LinkPicker({ onPick, onClose }: { onPick: (l: NoteLink) => void; onClose: () => void }) {
  const t = useT();
  const data = useLearning();
  const { items, missing } = useSearchIndex();
  const [puzzles] = useState(savedPuzzles);
  const recent = useMemo((): SearchItem[] => {
    const entry = (link: NoteLink, group: string, title: string): SearchItem => ({
      id: linkKey(link),
      title,
      group,
      href: '',
      also: [],
      link,
    });
    return [
      ...(data?.sessions ?? [])
        .filter((s) => s.status !== 'abandoned')
        .slice(0, 20)
        .map((s) => {
          const label = sessionLine(t, s).slice(0, 120);
          return entry({ type: 'session', id: s.id, label }, t('ws.link.result'), label);
        }),
      ...puzzles.map(({ kind, level, seed, lang, opts }) => {
        const link: NoteLink = {
          type: 'puzzle',
          kind,
          level: Number(level),
          seed,
          ...(lang ? { lang } : {}),
          ...(opts ? { opts } : {}),
        };
        return entry(link, t('ws.link.puzzle'), configText(t, link));
      }),
    ];
  }, [data?.sessions, puzzles, t]);
  // every result is among the entries of the search already
  const all = useMemo(
    () => [...items.filter((i) => i.link), ...recent.filter((i) => i.link!.type !== 'session')],
    [items, recent],
  );
  return (
    <div className="rounded-md border border-line p-2" data-testid="note-link-picker">
      <SearchBox items={all} idle={recent} missing={missing} onPick={(i) => onPick(i.link!)} onEscape={onClose} />
    </div>
  );
}
