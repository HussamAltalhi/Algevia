// The search field with its list (Algevia 4.0 Release Z, G01, G02): used by the search dialog and by the choice of what a note
// refers to. Arrow keys move, Enter takes, and the query stays in this component.
import { useId, useState } from 'react';
import { dirOf, useT } from './i18n.ts';
import { search, type SearchItem } from './search.ts';

const FIRST = 12;

export function SearchBox({
  items,
  idle = [],
  missing,
  onPick,
  onEscape,
  follow = false,
}: {
  items: readonly SearchItem[];
  /** shown while nothing is typed */
  idle?: readonly SearchItem[];
  /** what is not on this device now (searchIndex.ts) */
  missing?: string | null;
  onPick: (i: SearchItem) => void;
  onEscape: () => void;
  /** a result is a link to its page */
  follow?: boolean;
}) {
  const t = useT();
  const id = useId();
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const [all, setAll] = useState(false);
  const typed = q.trim() !== '';
  const { hits, near } = typed ? search(items, q) : { hits: idle, near: false };
  const found = all ? hits : hits.slice(0, FIRST);
  const active = Math.min(at, found.length - 1);
  const row = (i: SearchItem) => (
    <>
      <span className="flex min-w-0 flex-col">
        <bdi dir={dirOf(t.lang, i.title)}>{i.title}</bdi>
        {i.note && (
          <bdi className="truncate text-xs text-sub" dir={dirOf(t.lang, i.note)}>
            {i.note}
          </bdi>
        )}
      </span>
      <span className="shrink-0 text-xs text-sub">{i.group}</span>
    </>
  );
  return (
    <div>
      <input
        type="search"
        data-autofocus
        role="combobox"
        aria-expanded={found.length > 0}
        aria-controls={id}
        aria-activedescendant={found[active] ? `${id}-${active}` : undefined}
        aria-label={t('search.hint')}
        placeholder={t('search.hint')}
        autoComplete="off"
        value={q}
        onChange={(e) => {
          setQ(e.target.value.slice(0, 80));
          setAt(0);
          setAll(false);
        }}
        onKeyDown={(e) => {
          const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
          if (step && found.length) {
            e.preventDefault();
            const next = (active + step + found.length) % found.length;
            setAt(next);
            document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' });
          }
          if (e.key === 'Enter' && found[active]) {
            e.preventDefault();
            onPick(found[active]);
            if (follow) location.hash = found[active].href;
          }
          // a search field uses the first Escape to empty itself; here one Escape closes
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            onEscape();
          }
        }}
        data-testid="search-input"
        className="focus-ring w-full rounded-md border border-control bg-surface px-3 py-2"
      />
      {near && <p className="mt-2 px-3 text-sm text-sub">{t('search.near')}</p>}
      <ul id={id} role="listbox" aria-label={t('search.results')} className="mt-2 flex flex-col gap-0.5">
        {found.map((i, n) => {
          const cls = `flex w-full items-baseline justify-between gap-3 rounded-md px-3 py-1.5 text-start text-sm ${n === active ? 'bg-accent/10 text-accent' : ''}`;
          return (
            <li key={i.id} id={`${id}-${n}`} role="option" aria-selected={n === active} data-hit={i.id}>
              {follow ? (
                <a
                  href={i.href}
                  tabIndex={-1}
                  onClick={() => onPick(i)}
                  onPointerEnter={() => setAt(n)}
                  className={cls}
                >
                  {row(i)}
                </a>
              ) : (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => onPick(i)}
                  onPointerEnter={() => setAt(n)}
                  className={cls}
                >
                  {row(i)}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {hits.length > found.length && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="focus-ring mt-1 rounded-md px-3 py-1.5 text-sm text-accent underline underline-offset-2"
          data-testid="search-all"
        >
          {t('search.more', { n: hits.length })}
        </button>
      )}
      <p role="status" className={hits.length ? 'sr-only' : 'mt-2 text-sm text-sub'}>
        {typed ? (hits.length ? t('search.count', { n: hits.length }) : t('search.none')) : ''}
      </p>
      {missing && typed && (
        <p className="mt-2 text-xs text-sub" data-testid="search-missing">
          {t(`search.missing.${missing}`)}
        </p>
      )}
    </div>
  );
}
