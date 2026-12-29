// Release Y (F09, F10, D-88): the texts of the Sudoku strategies, and the solving path: every step of a puzzle with its
// strategy, the cells of the pattern, and the candidates that go. The path is shown when the puzzle is solved or its
// solution has been opened, because it tells the solution.
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, FastForward } from 'lucide-react';
import { BOX, type SudokuPuzzle } from '../../engines/puzzles/sudoku.ts';
import {
  applyStep,
  boardOf,
  solvePath,
  STRATEGIES,
  type SudokuStep,
  type Unit,
} from '../../engines/puzzles/sudoku-steps.ts';
import type { Translate } from '../../engines/logic/logicgrid-text.ts';
import { Btn, useT } from '../kit.tsx';
import '../../i18n/puzzles.strings.ts';

const ltr = (s: string) => `\u2066${s}\u2069`;
const bits = (m: number) => Array.from({ length: 9 }, (_, d) => d + 1).filter((d) => m & (1 << (d - 1)));
export const cellName = (i: number, N: number) => ltr(`R${Math.floor(i / N) + 1}C${(i % N) + 1}`);
const names = (cells: readonly number[], N: number) => ltr(cells.map((i) => cellName(i, N)).join(', '));
export const unitName = (t: Translate, u: Unit) => t(`sdk.u.${u.t}`, { n: u.n });
const unitNames = (t: Translate, us: Unit[]) => us.map((u) => unitName(t, u)).join(t('sdk.sep'));

/** Where a step is found, without saying what it is. */
export function stepWhere(t: Translate, N: number, s: SudokuStep): string {
  if (s.strategy === 'colouring') return t('sdk.at.digit', { d: s.digits[0] });
  if (s.units.length && s.strategy !== 'x_wing' && s.strategy !== 'swordfish')
    return t('sdk.at', { x: unitName(t, s.units[0]) });
  if (s.units.length) return t('sdk.at', { x: unitNames(t, s.units.slice(0, s.units.length / 2)) });
  if (s.strategy === 'naked_single') {
    const [br, bc] = BOX[N as 9];
    const box = Math.floor(Math.floor(s.cells[0] / N) / br) * (N / bc) + Math.floor((s.cells[0] % N) / bc);
    return t('sdk.at', { x: unitName(t, { t: 'box', n: box + 1 }) });
  }
  return t('sdk.at', { x: cellName(s.cells[0], N) });
}
/** The argument of a step in one or two sentences; `hint` leaves the value of a placed digit out. */
export function stepWhy(t: Translate, N: number, s: SudokuStep, hint = false): string {
  const v: Record<string, string | number> = {
    d: ltr(s.digits.join(', ')),
    cells: names(s.cells, N),
    u: s.units[0] ? unitName(t, s.units[0]) : '',
    u2: s.units[1] ? unitName(t, s.units[1]) : '',
  };
  let key = `sdk.w.${s.strategy}`;
  switch (s.strategy) {
    case 'hidden_single':
      if (hint) key += '.hint';
      break;
    case 'x_wing':
    case 'swordfish':
      v.base = unitNames(t, s.units.slice(0, s.units.length / 2));
      v.over = unitNames(t, s.units.slice(s.units.length / 2));
      break;
    case 'xy_wing':
    case 'xyz_wing':
      v.pivot = cellName(s.cells[0], N);
      v.wings = names(s.cells.slice(1), N);
      v.z = s.digits.at(-1)!;
      break;
    case 'colouring':
      v.a = names(s.cells.slice(0, s.split), N);
      v.b = names(s.cells.slice(s.split), N);
      if (s.remove.some((r) => s.cells.includes(r.cell))) key += '.same';
      break;
    case 'contradiction':
      v.chain = ltr(
        s
          .chain!.slice(1)
          .map((x) => `${cellName(x.cell, N)} = ${x.digit}`)
          .join(', '),
      );
      if (s.chain!.length < 2) key += '.short';
      v.clash =
        'cell' in s.clash!
          ? t('sdk.clash.cell', { c: cellName(s.clash.cell, N) })
          : t('sdk.clash.unit', { d: s.clash!.digit, u: unitName(t, s.clash!.unit) });
  }
  return t(key, v);
}
export const removedText = (t: Translate, N: number, s: SudokuStep) =>
  t('sdk.removed', { s: ltr(s.remove.map((r) => `${cellName(r.cell, N)}: ${bits(r.mask).join(' ')}`).join(', ')) });

/** All steps of a puzzle, one at a time, on a board with candidates. */
export function SudokuPath({ p, cell }: { p: SudokuPuzzle; cell: number }) {
  const t = useT();
  const N = p.size;
  const [br, bc] = BOX[N];
  const { steps, solved } = useMemo(() => solvePath(p.puzzle, N), [p, N]);
  const [at, setAt] = useState(0); // 0 = the start, k = step k
  const boards = useMemo(() => {
    const out = [boardOf(p.puzzle, N)];
    for (const s of steps) out.push(applyStep(out.at(-1)!, s));
    return out;
  }, [p, N, steps]);
  const s = at ? steps[at - 1] : null;
  // the board before the step, so that the removed candidates can still be seen, struck through
  const b = boards[Math.max(0, at - 1)];
  const gone = new Map(s?.remove.map((r) => [r.cell, r.mask]));
  const later = steps.findIndex((x, k) => k >= at && !x.place);
  const used = STRATEGIES.map((x) => [x, steps.filter((y) => y.strategy === x).length] as const).filter((x) => x[1]);
  return (
    <section className="flex flex-col gap-2" aria-label={t('sdk.path')} data-testid="sudoku-path">
      <p className="max-w-prose text-xs text-sub">{t('sdk.path.intro')}</p>
      <div
        dir="ltr"
        role="img"
        aria-label={t('sdk.path.board', { n: at })}
        className="inline-grid w-fit border-2 border-ink"
        style={{ gridTemplateColumns: `repeat(${N}, ${cell}rem)` }}
      >
        {b.vals.map((v, i) => {
          const c = i % N;
          const r = Math.floor(i / N);
          const pattern = s?.cells.includes(i);
          const second = pattern && s?.split !== undefined && s.cells.indexOf(i) >= s.split;
          const placed = s?.place?.cell === i ? s.place.digit : 0;
          return (
            <div
              key={i}
              data-hint={pattern ? (second ? 'area' : 'cell') : undefined}
              className={`relative flex items-center justify-center border-line tabular-nums ${(c + 1) % bc === 0 && c < N - 1 ? 'border-e-2 border-e-ink' : 'border-e'} ${(r + 1) % br === 0 && r < N - 1 ? 'border-b-2 border-b-ink' : 'border-b'} ${p.puzzle[i] ? 'bg-muted font-bold' : 'bg-surface'}`}
              style={{ height: `${cell}rem`, width: `${cell}rem`, fontSize: `${cell * 0.5}rem` }}
            >
              {v || (placed ? <span className="font-bold text-success">{placed}</span> : null)}
              {!v && !placed && (
                <span
                  className="absolute inset-0 grid p-px text-sub"
                  style={{
                    gridTemplateColumns: `repeat(${N === 4 ? 2 : 3}, 1fr)`,
                    fontSize: `${cell * 0.24}rem`,
                  }}
                >
                  {Array.from({ length: N }, (_, k) => (
                    <span
                      key={k}
                      className={`flex items-center justify-center leading-none ${(gone.get(i) ?? 0) & (1 << k) ? 'font-bold text-danger line-through' : ''}`}
                    >
                      {b.cand[i] & (1 << k) ? k + 1 : ''}
                    </span>
                  ))}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div role="status" className="flex max-w-prose flex-col gap-1 text-sm" data-testid="sudoku-path-step">
        <p className="font-semibold">
          {t('sdk.path.step', { n: at, total: steps.length })}
          {s && ` · ${t(`sdk.s.${s.strategy}`)}`}
        </p>
        <p>{s ? stepWhy(t, N, s) : t('sdk.path.start')}</p>
        {s?.place && <p>{t('sdk.placed', { s: ltr(`${cellName(s.place.cell, N)} = ${s.place.digit}`) })}</p>}
        {!!s?.remove.length && <p>{removedText(t, N, s)}</p>}
        {!solved && at === steps.length && (
          <p data-testid="sudoku-path-end">
            {t('sdk.path.unsolved', { n: boards.at(-1)!.vals.filter((v) => !v).length })}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Btn onClick={() => setAt(at - 1)} disabled={at === 0}>
          <ChevronLeft size={14} className="rtl:rotate-180" /> {t('sdk.path.prev')}
        </Btn>
        <Btn onClick={() => setAt(at + 1)} disabled={at === steps.length} data-testid="sudoku-path-next">
          {t('sdk.path.next')} <ChevronRight size={14} className="rtl:rotate-180" />
        </Btn>
        <Btn onClick={() => setAt(later + 1)} disabled={later < 0} data-testid="sudoku-path-skip">
          <FastForward size={14} className="rtl:rotate-180" /> {t('sdk.path.skip')}
        </Btn>
      </div>
      <p className="text-xs text-sub empty:hidden">
        {used.length > 0 && `${t('sdk.path.used')}: `}
        {used.map(([x, n]) => `${t(`sdk.s.${x}`)} (${n})`).join(t('sdk.sep'))}
      </p>
    </section>
  );
}
