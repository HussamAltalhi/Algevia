// Helpers shared by the logic-puzzle players (Release F, D-68; Release L, D-74): the identity recorded with a result,
// cell sizing and styling, and the active-time clock.
import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import type { LogicPuzzle } from '../../engines/logic/index.ts';
import type { Say } from '../../engines/logic/hints.ts';
import type { Translate } from '../../engines/logic/logicgrid-text.ts';
import { mentalText } from '../../engines/logic/mental.ts';
import type { PuzzleRef } from '../../learning/types.ts';
import { useT } from '../kit.tsx';

export function logicRef(p: LogicPuzzle): PuzzleRef {
  return {
    id: p.id,
    fingerprint: p.fingerprint,
    generatorVersion: p.generatorVersion,
    seed: p.seed,
    // Release Y: what the puzzle was made from besides level and seed
    ...('language' in p ? { language: p.language } : {}),
    params: {
      kind: p.kind,
      level: p.level,
      ...(p.kind === 'anagram' ? { dict: p.dictionary } : {}),
      ...(p.kind === 'mental' ? { options: mentalText(p) } : {}),
      ...(p.custom ? { custom: p.custom } : {}),
    },
  };
}

/** A sentence made by an engine (key and values) in the reader's language; "@key" stands for a translated value. */
export const sayText = (t: Translate, s: Say) =>
  t(
    s.k,
    Object.fromEntries(
      Object.entries(s.v ?? {}).map(([k, v]) => [k, typeof v === 'string' && v.startsWith('@') ? t(v.slice(1)) : v]),
    ),
  );

export type CellProps = (i: number, label: string) => Record<string, unknown>;
export const cellSize = (cols: number, rem: number) => `min(${rem}rem, calc((100vw - 4.5rem) / ${cols}))`;
export const cellClass = (selected: boolean, wrong: boolean, given: boolean) =>
  `focus-ring relative flex select-none items-center justify-center tabular-nums outline-none ${
    selected ? 'z-10 ring-2 ring-accent ring-inset' : ''
  } ${wrong ? 'bg-danger-soft text-danger' : given ? 'bg-muted font-bold' : 'bg-surface text-accent'}`;

export const fmtTime = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** The keyboard goes along with the chosen cell of a board. In the same step as the change (a layout effect): an effect that
 *  comes only after drawing can come late, and then takes the keyboard back from the cell that was tapped first (D-89). */
export function useFocusOn(board: RefObject<HTMLElement | null>, cell: string) {
  useLayoutEffect(() => {
    const el = board.current?.querySelector<HTMLElement>(cell);
    if (el && board.current?.contains(document.activeElement)) el.focus();
  }, [board, cell]);
}

export function Clock({ ms }: { ms: () => number }) {
  const t = useT();
  const [, tick] = useState(0);
  useEffect(() => {
    const again = () => tick((x) => x + 1);
    again(); // a resumed puzzle has its time by now, one step after it was drawn first
    const id = window.setInterval(again, 1000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <span className="tabular-nums text-sub" data-testid="logic-time">
      {t('logic.time')}: <span dir="ltr">{fmtTime(ms())}</span>
    </span>
  );
}
