import { useMemo, useState } from 'react';
import { LOGIC_KINDS } from '../engines/logic/common.ts';
import { ALL_CATEGORIES } from '../engines/math/registry.ts';
import { labHref, LABS } from '../labs/registry.ts';
import { translate } from '../i18n/strings.ts';

import { useT } from './i18n.ts';
import { NAV_GROUPS } from './nav.ts';
import { Dialog } from './overlay.tsx';
import { searchItems, type SearchItem } from './search.ts';
import { VIZ_TOOLS } from './viz/tools.ts';

const isCs = (category: string) => /^CS\d/.test(category);

export default function SearchDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const [seed] = useState(() => Math.random().toString(36).slice(2, 8)); // a new puzzle each time the search opens
  const items = useMemo((): SearchItem[] => {
    const both = (key: string) => [translate('en', key), translate('ar', key)];
    return [
      ...NAV_GROUPS.flatMap((g) =>
        g.items.map((i) => ({
          id: i.r,
          title: t(i.label),
          group: t(g.title ?? 'nav.home'),
          href: `#/${i.r}`,
          also: both(i.label),
        })),
      ),
      ...ALL_CATEGORIES.map((c) => ({
        id: c.id,
        title: t.lang === 'ar' ? c.nameAr : c.nameEn,
        group: t(isCs(c.id) ? 'nav.cs' : 'nav.mathematics'),
        href: `#/${isCs(c.id) ? 'cs' : 'math'}?c=${c.id}`,
        also: [c.id, c.nameAr, c.nameEn],
      })),
      ...VIZ_TOOLS.map((v) => ({
        id: `viz-${v}`,
        title: t(`viz.tool.${v}`),
        group: t('nav.viz'),
        href: `#/viz?t=${v}`,
        also: both(`viz.tool.${v}`),
      })),
      ...LABS.map((x) => ({
        id: x.id,
        title: x.title[t.lang],
        group: t(x.kind === 'lab' ? 'nav.labs' : 'nav.tools'),
        href: labHref(x),
        also: [x.title.en, x.title.ar],
      })),
      ...LOGIC_KINDS.map((k) => ({
        id: `logic-${k}`,
        title: t(`logic.kind.${k}`),
        group: t('nav.logic'),
        href: `#/logic?k=${k}&l=1&s=${seed}`,
        also: [k, ...both(`logic.kind.${k}`)],
      })),
    ];
  }, [t, seed]);
  const found = searchItems(items, q);
  const active = Math.min(at, found.length - 1);
  const go = (i: SearchItem) => {
    onClose();
    location.hash = i.href;
  };
  return (
    <Dialog open onClose={onClose} title={t('search.open')} testId="search">
      <input
        type="search"
        data-autofocus
        role="combobox"
        aria-expanded={found.length > 0}
        aria-controls="search-list"
        aria-activedescendant={found[active] ? `search-${found[active].id}` : undefined}
        aria-label={t('search.hint')}
        placeholder={t('search.hint')}
        value={q}
        onChange={(e) => {
          setQ(e.target.value.slice(0, 80));
          setAt(0);
        }}
        onKeyDown={(e) => {
          const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
          if (step && found.length) {
            e.preventDefault();
            setAt((active + step + found.length) % found.length);
          }
          if (e.key === 'Enter' && found[active]) go(found[active]);
          // a search field uses the first Escape to empty itself; here one Escape closes the dialog
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          }
        }}
        data-testid="search-input"
        className="focus-ring w-full rounded-md border border-control bg-surface px-3 py-2"
      />
      <ul id="search-list" role="listbox" aria-label={t('search.results')} className="mt-2 flex flex-col gap-0.5">
        {found.map((i, n) => (
          <li key={i.id} id={`search-${i.id}`} role="option" aria-selected={n === active}>
            <a
              href={i.href}
              tabIndex={-1}
              onClick={onClose}
              onPointerEnter={() => setAt(n)}
              className={`flex items-baseline justify-between gap-3 rounded-md px-3 py-2 text-sm ${n === active ? 'bg-accent/10 text-accent' : ''}`}
            >
              <span>{i.title}</span>
              <span className="shrink-0 text-xs text-sub">{i.group}</span>
            </a>
          </li>
        ))}
      </ul>
      <p role="status" className="mt-2 text-sm text-sub">
        {q.trim() && !found.length ? t('search.none') : ''}
      </p>
    </Dialog>
  );
}
