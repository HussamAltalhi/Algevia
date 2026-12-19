// Helpers shared by the logic-puzzle players (Release F, D-68; Release L, D-74): the identity recorded with a result,
// cell sizing and styling, and the active-time clock.
import { useEffect, useState } from 'react';
import type { LogicPuzzle } from '../../engines/logic/index.ts';
import type { PuzzleRef } from '../../learning/types.ts';
import { useT } from '../kit.tsx';

export function logicRef(p: LogicPuzzle): PuzzleRef {
  return {
    id: p.id,
    fingerprint: p.fingerprint,
    generatorVersion: p.generatorVersion,
    seed: p.seed,
    params: { kind: p.kind, level: p.level },
  };
}

export type CellProps = (i: number, label: string) => Record<string, unknown>;
export const cellSize = (cols: number, rem: number) => `min(${rem}rem, calc((100vw - 4.5rem) / ${cols}))`;
export const cellClass = (selected: boolean, wrong: boolean, given: boolean) =>
  `focus-ring relative flex select-none items-center justify-center tabular-nums outline-none ${
    selected ? 'z-10 ring-2 ring-accent ring-inset' : ''
  } ${wrong ? 'bg-red-100 text-red-700 dark:bg-red-950/50' : given ? 'bg-muted font-bold' : 'bg-surface text-accent'}`;

export const fmtTime = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function Clock({ ms }: { ms: () => number }) {
  const t = useT();
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => tick((x) => x + 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <span className="tabular-nums text-sub" data-testid="logic-time">
      {t('logic.time')}: <span dir="ltr">{fmtTime(ms())}</span>
    </span>
  );
}
