import type { ReactNode } from 'react';
import type { Widget } from '../../settings/layout.ts';
import { Card, useT } from '../kit.tsx';
import { Loading } from '../parts.tsx';
import { WIDGET } from './widgets.ts';

export const LINK = 'focus-ring rounded text-sm text-accent underline underline-offset-2 hover:no-underline';

/** The frame of a part. The parts of one row have one height, and their actions stand at its lower edge. */
export function Part({
  w,
  children,
  actions,
  notice,
}: {
  w: Widget;
  children: ReactNode;
  actions?: ReactNode;
  notice?: string | null;
}) {
  const t = useT();
  const { title, icon: Icon } = WIDGET[w];
  return (
    <Card
      title={
        <span className="flex items-center gap-1.5">
          {Icon && <Icon size={16} aria-hidden className="shrink-0 text-accent" />} {t(title)}
        </span>
      }
      className="flex h-full flex-col"
    >
      <div className="flex flex-1 flex-col gap-1">{children}</div>
      {actions && <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">{actions}</div>}
      {notice && (
        <p className="mt-2 text-sm text-sub" role="status">
          {notice}
        </p>
      )}
    </Card>
  );
}
export const Waiting = ({ w }: { w: Widget }) => (
  <Part w={w}>
    <Loading lines={4} />
  </Part>
);
