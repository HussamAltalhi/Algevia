// The head of a reference: what is typed, the subject, and what is found. The glossary and the formula library share it, and
// both search like the rest of the app (ui/search.ts): either language, with or without the article, best match first.
import '../../i18n/search.strings.ts';
import { useMemo, useState, type ReactNode } from 'react';
import type { LearnIndex } from '../../learn/types.ts';
import { useT } from '../kit.tsx';
import { EmptyState } from '../parts.tsx';
import { pick, type SearchItem } from '../search.ts';
import { useHashValue } from '../useHashParam.ts';
import { MissingNote, SearchField, textLink } from './shared.tsx';
import { inSubject, SubjectSelect, type Placed } from './SubjectSelect.tsx';

type Entry = Placed & { id: string };
const TEXTS = {
  glossary: { search: 'glossary.search', count: 'glossary.count', all: 'glossary.all', testId: 'term' },
  formulas: { search: 'formulas.search', count: 'formulas.count', all: 'formulas.all', testId: 'formula' },
};
/** What an entry is found by. */
export type Found = Pick<SearchItem, 'title' | 'also' | 'text'>;

export function Finder<T extends Entry>({
  kind,
  param,
  x,
  missing,
  entries,
  found,
  children,
}: {
  kind: 'glossary' | 'formulas';
  /** the value of the address that names one entry */
  param: string;
  x: LearnIndex;
  missing: string[];
  /** in the order in which they are shown; a new array only when they change */
  entries: readonly T[];
  found: (e: T) => Found;
  /** `again` belongs to the press on a link to an entry: the address may name it already, and then only the typed text
   *  stands in its way */
  children: (shown: readonly T[], wanted: string | null, again: (id: string) => void) => ReactNode;
}) {
  const t = useT();
  const wanted = useHashValue(param);
  const [q, setQ] = useState('');
  const [subject, setSubject] = useState('');
  // a link to one entry shows that entry, whatever had been typed
  const [asked, setAsked] = useState(wanted);
  if (asked !== wanted) {
    setAsked(wanted);
    if (wanted) setQ('');
  }
  const items = useMemo(
    () => entries.map((e): SearchItem => ({ group: '', href: '', ...found(e), id: e.id })),
    [entries, t.lang], // eslint-disable-line react-hooks/exhaustive-deps -- `found` says the same as long as these are the same
  );
  const one = wanted && !q;
  const { list, near } = useMemo(() => pick(entries, items, q), [entries, items, q]);
  const shown = one ? entries.filter((e) => e.id === wanted) : list.filter((e) => inSubject(x, subject, e));
  const { testId, ...text } = TEXTS[kind];
  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <SearchField value={q} onChange={setQ} label={t(text.search)} testId={`${testId}-search`} />
        <SubjectSelect
          x={x}
          value={subject}
          onChange={(v) => {
            setSubject(v);
            if (wanted) location.hash = `#/${kind}`;
          }}
          entries={entries}
          testId={`${testId}-subject`}
        />
        <span className="pb-1.5 text-sm text-sub" role="status">
          {t(text.count, { n: shown.length })}
        </span>
        {one && (
          <a href={`#/${kind}`} className={`${textLink} pb-1.5 text-sm`}>
            {t(text.all)}
          </a>
        )}
      </div>
      <MissingNote x={x} missing={missing} />
      {!one && near && shown.length > 0 && <p className="text-sm text-sub">{t('search.near')}</p>}
      {shown.length
        ? children(shown, wanted, (id) => id === wanted && setQ(''))
        : entries.length > 0 && <EmptyState>{t('learn.nothing')}</EmptyState>}
    </>
  );
}
