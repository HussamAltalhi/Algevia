// H03, G09: which parts of Home are shown, and in which order. Buttons, not dragging, so that it works with a keyboard
// and a screen reader; every change applies at once and is kept on this device.
import { useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import {
  moveWidget,
  presetOf,
  PRESETS,
  setLayout,
  useLayout,
  visible,
  type Arrangement,
  type Preset,
  type Widget,
} from '../../settings/layout.ts';
import { WIDGET } from '../home/widgets.ts';
import { Btn, IconBtn, Toggle, useT } from '../kit.tsx';
import { Dialog } from '../overlay.tsx';

export function HomeLayout({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const layout = useLayout();
  const shown = visible(layout);
  const now = presetOf(layout);
  // an own arrangement that a ready-made one replaced can be brought back while the dialog is open: the first one, also
  // when the ready-made one was changed after that and replaced by another
  const [mine, setMine] = useState<Arrangement | null>(null);
  const close = () => {
    setMine(null);
    onClose();
  };
  const choose = (p: Preset) => {
    if (!now) setMine(mine ?? { order: layout.order, hidden: layout.hidden });
    setLayout(PRESETS[p]);
  };
  const row = (w: Widget) => {
    const name = t(WIDGET[w].title);
    const on = shown.includes(w);
    return (
      <li key={w} className="flex min-h-[2.75rem] items-center justify-between gap-3 py-1" data-testid={`widget-${w}`}>
        <Toggle
          checked={on}
          onChange={(v) => setLayout({ hidden: v ? layout.hidden.filter((x) => x !== w) : [...layout.hidden, w] })}
          label={name}
        />
        {on && (
          <span className="flex gap-1">
            <IconBtn
              label={t('home.moveUp', { name })}
              onClick={() => setLayout((l) => moveWidget(l, w, -1))}
              disabled={shown[0] === w}
            >
              <ArrowUp size={16} aria-hidden />
            </IconBtn>
            <IconBtn
              label={t('home.moveDown', { name })}
              onClick={() => setLayout((l) => moveWidget(l, w, 1))}
              disabled={shown[shown.length - 1] === w}
            >
              <ArrowDown size={16} aria-hidden />
            </IconBtn>
          </span>
        )}
      </li>
    );
  };
  return (
    <Dialog open={open} onClose={close} title={t('home.arrange')} testId="home-layout">
      <div role="group" aria-label={t('home.presets')} className="mb-2 flex flex-wrap gap-2 border-b border-line pb-3">
        {(Object.keys(PRESETS) as Preset[]).map((p) => (
          <Btn
            key={p}
            variant={now === p ? 'primary' : 'default'}
            aria-pressed={now === p}
            onClick={() => choose(p)}
            data-testid={`home-preset-${p}`}
          >
            {t(`home.preset.${p}`)}
          </Btn>
        ))}
        {mine && visible(mine).join() !== shown.join() && (
          <Btn
            variant="ghost"
            onClick={() => {
              setLayout(mine);
              setMine(null);
            }}
            data-testid="home-mine"
          >
            {t('home.mine')}
          </Btn>
        )}
      </div>
      <ul className="divide-y divide-line">{layout.order.map(row)}</ul>
    </Dialog>
  );
}
