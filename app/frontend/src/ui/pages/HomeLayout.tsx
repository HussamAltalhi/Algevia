// H03: which parts of Home are shown, and in which order. Buttons, not dragging, so that it works with a keyboard and a
// screen reader; every change applies at once and is kept on this device.
import { ArrowDown, ArrowUp } from 'lucide-react';
import { DEFAULT_LAYOUT, moveWidget, setLayout, useLayout, type Widget } from '../../settings/layout.ts';
import { Btn, IconBtn, Toggle, useT } from '../kit.tsx';
import { Dialog } from '../overlay.tsx';

export function HomeLayout({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const layout = useLayout();
  const shown = layout.order.filter((w) => !layout.hidden.includes(w));
  const row = (w: Widget) => {
    const name = t(`home.widget.${w}`);
    const on = !layout.hidden.includes(w);
    return (
      <li key={w} className="flex items-center justify-between gap-3 py-1.5" data-testid={`widget-${w}`}>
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
    <Dialog
      open={open}
      onClose={onClose}
      title={t('home.arrange')}
      testId="home-layout"
      footer={
        <Btn
          onClick={() => setLayout({ order: DEFAULT_LAYOUT.order, hidden: DEFAULT_LAYOUT.hidden })}
          data-testid="home-layout-reset"
        >
          {t('common.reset')}
        </Btn>
      }
    >
      <ul className="divide-y divide-line">
        {[...shown, ...layout.order.filter((w) => layout.hidden.includes(w))].map(row)}
      </ul>
    </Dialog>
  );
}
