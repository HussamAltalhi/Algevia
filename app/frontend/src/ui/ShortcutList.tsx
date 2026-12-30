// The keyboard shortcuts as a list (Algevia 4.0 Release Z, G08): in Settings, and as a dialog with "?".
import '../i18n/shortcuts.strings.ts';
import { useSettings } from '../settings/store.ts';
import { useT } from './i18n.ts';
import { PAGES } from './nav.ts';
import { Dialog } from './overlay.tsx';
import { SHORTCUTS, type Group } from './shortcuts.ts';

const MAC = /mac|iphone|ipad/i.test(navigator.platform);
const NAMES: Record<string, string> = {
  mod: MAC ? '⌘' : 'Ctrl',
  alt: MAC ? '⌥' : 'Alt',
  escape: 'Esc',
};
const LABEL = Object.fromEntries(PAGES.map((i) => [i.r, i.label]));

function Keys({ keys }: { keys: string }) {
  const t = useT();
  // "next" is the way one reads: to the left in Arabic (pages/Practice.tsx)
  const arrows: Record<string, string> =
    t.lang === 'ar' ? { arrowright: '←', arrowleft: '→' } : { arrowright: '→', arrowleft: '←' };
  return (
    <span className="flex shrink-0 items-center gap-1" dir="ltr">
      {keys.split(/([+ ])/).map((k, i) =>
        k === '+' ? null : k === ' ' ? (
          <span key={i} className="text-xs text-sub">
            {t('sc.then')}
          </span>
        ) : (
          <kbd key={i} className="code min-w-6 rounded border border-control px-1 text-center text-xs">
            {NAMES[k] ?? arrows[k] ?? k.toUpperCase()}
          </kbd>
        ),
      )}
    </span>
  );
}
export function ShortcutList() {
  const t = useT();
  const { shortcuts } = useSettings();
  const list = (g: Group): [string, string][] => [
    ...Object.entries(SHORTCUTS[g]).map(([id, keys]): [string, string] => [
      keys,
      g === 'go' ? t(LABEL[id]!) : t(`sc.${g}.${id}`),
    ]),
    ...(g === 'app' ? [['escape', t('sc.app.leave')] as [string, string]] : []),
  ];
  return (
    <div className="flex flex-col gap-3 text-sm" data-testid="shortcut-list">
      {!shortcuts && <p className="text-sub">{t('sc.off')}</p>}
      <div className="columns-1 gap-6 sm:columns-2">
        {(Object.keys(SHORTCUTS) as Group[]).map((g) => (
          <section key={g} className="mb-3 break-inside-avoid">
            <h3 className="mb-1 font-semibold">{t(`sc.${g}`)}</h3>
            <ul className="flex flex-col gap-1">
              {list(g).map(([keys, label]) => (
                <li key={keys} className="flex items-baseline justify-between gap-3">
                  <span>{label}</span>
                  <Keys keys={keys} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="text-xs text-sub">{t('sc.rule')}</p>
    </div>
  );
}
export default function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  return (
    <Dialog open onClose={onClose} title={t('sc.title')} testId="shortcuts">
      <ShortcutList />
    </Dialog>
  );
}
