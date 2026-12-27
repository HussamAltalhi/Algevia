// The application menu (Algevia 4.0 Release S, H02): the same list on the desktop and in the drawer of a phone.
import { ChevronDown, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { setLayout, useLayout } from '../settings/layout.ts';
import { useT } from './i18n.ts';
import { NAV_GROUPS, plainLink, type NavItem, type Route } from './nav.ts';

export function SideNav({ route, rail, railToggle = false }: { route: Route; rail: boolean; railToggle?: boolean }) {
  const t = useT();
  const { closed } = useLayout();
  const link = ({ r, icon: Icon, label }: NavItem) => (
    <a
      href={`#/${r}`}
      aria-current={route === r ? 'page' : undefined}
      title={rail ? t(label) : undefined}
      className={`focus-ring flex items-center gap-2.5 rounded-md py-1.5 text-sm ${rail ? 'justify-center px-0' : 'px-2.5'} ${route === r ? 'bg-accent/10 font-semibold text-accent' : 'hover:bg-muted'}`}
    >
      <Icon size={rail ? 18 : 16} aria-hidden className="shrink-0" />
      <span className={rail ? 'sr-only' : ''}>{t(label)}</span>
    </a>
  );
  const Rail = rail === (t.lang === 'en') ? PanelLeftOpen : PanelLeftClose;
  return (
    <div className="flex min-h-full flex-col gap-1">
      {NAV_GROUPS.map((g) => {
        const only = plainLink(g);
        if (only) return <div key={only.r}>{link(only)}</div>;
        const title = g.title!;
        const id = `navg-${title.replace('.', '-')}`;
        // the group of the page on screen is always open: the current place is never hidden
        const here = g.items.some((i) => i.r === route);
        const open = rail || here || !closed.includes(title);
        return (
          <div key={title} className={rail ? 'border-t border-line pt-1' : 'mt-1'}>
            <h2 id={id} className={rail ? 'sr-only' : ''}>
              {rail ? (
                t(title)
              ) : (
                <button
                  type="button"
                  aria-expanded={open}
                  aria-disabled={here || undefined}
                  onClick={() =>
                    !here && setLayout({ closed: open ? [...closed, title] : closed.filter((x) => x !== title) })
                  }
                  className="focus-ring flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1 text-start text-xs font-semibold text-sub hover:text-ink"
                >
                  {t(title)}
                  {!here && <ChevronDown size={14} aria-hidden className={open ? '' : 'rotate-90 rtl:-rotate-90'} />}
                </button>
              )}
            </h2>
            {open && (
              <ul className="flex flex-col gap-0.5" aria-labelledby={id}>
                {g.items.map((i) => (
                  <li key={i.r}>{link(i)}</li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
      {railToggle && (
        <button
          type="button"
          aria-pressed={rail}
          title={t(rail ? 'nav.expand' : 'nav.collapse')}
          onClick={() => setLayout({ rail: !rail })}
          data-testid="nav-rail"
          className={`focus-ring mt-auto flex items-center gap-2.5 rounded-md py-1.5 text-sm text-sub hover:bg-muted hover:text-ink ${rail ? 'justify-center' : 'px-2.5'}`}
        >
          <Rail size={16} aria-hidden />
          <span className={rail ? 'sr-only' : ''}>{t(rail ? 'nav.expand' : 'nav.collapse')}</span>
        </button>
      )}
    </div>
  );
}
