// Release F (D-68): playing a logic puzzle — Kakuro-style sums, nonograms, arithmetic cages, Futoshiki, magic squares,
// cryptarithms. One game model for all six (values, check, hint, reveal, restart, completion by the independent rule
// checker), one board per kind, and the same input everywhere: pointer or touch on a cell, arrow keys between cells,
// digits to fill, Backspace or Delete to clear, plus an on-screen pad. Results are recorded as puzzle sessions
// (completion rates, never grades), with the active time shown while playing.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Eraser, Eye, Lightbulb, ListChecks, RotateCcw } from 'lucide-react';
import { cellsToFill, type LogicPuzzle } from '../../engines/logic/index.ts';
import { checkCages } from '../../engines/logic/cages.ts';
import { checkCryptarithm, LETTERS } from '../../engines/logic/cryptarithm.ts';
import { checkFutoshiki } from '../../engines/logic/futoshiki.ts';
import { checkKakuro } from '../../engines/logic/kakuro.ts';
import { checkMagic } from '../../engines/logic/magic.ts';
import { checkNonogram } from '../../engines/logic/nonogram.ts';
import { checkLogicGrid } from '../../engines/logic/logicgrid.ts';
import { checkMines } from '../../engines/logic/mines.ts';
import { checkPath } from '../../engines/logic/numberpath.ts';
import { Btn, useT } from '../kit.tsx';
import { usePuzzleSession } from '../play.tsx';
import type { LearningSession } from '../../learning/types.ts';
import type { PuzzleHandover } from '../../learning/launch.ts';
import type { PuzzleResume } from '../../learning/puzzleplay.ts';
import {
  LogicGridBoard,
  MemoryPlay,
  MinesBoard,
  NumberSearchPlay,
  PathBoard,
  PatternBoard,
  PATTERN_BLANK,
  SlidingPlay,
} from './LogicPlayL.tsx';
import { itemLabel } from '../../engines/logic/logicgrid-text.ts';
import { Clock, cellClass, cellSize, logicRef, type CellProps } from './shared.tsx';

export { logicRef } from './shared.tsx';

/** Release L (D-74): number search, sliding tiles and memory pairs have their own players; the rest share one model. */
type GridPuzzle = Exclude<LogicPuzzle, { kind: 'numsearch' | 'sliding' | 'memory' }>;
export function LogicPlay({ p, resume }: { p: LogicPuzzle; resume?: PuzzleHandover | null }) {
  // 3.5.1 (D-80): number search, sliding tiles and memory pairs resume from their checked play record
  const r =
    resume?.session && resume.state !== undefined && (resume.puzzle as { id?: string } | undefined)?.id === p.id
      ? (resume as unknown as PuzzleResume<never, never>)
      : null;
  switch (p.kind) {
    case 'numsearch':
      return <NumberSearchPlay key={p.id} p={p} resume={r} />;
    case 'sliding':
      return <SlidingPlay key={p.id} p={p} resume={r} />;
    case 'memory':
      return <MemoryPlay key={p.id} p={p} resume={r} />;
    default:
      return <GridPlay p={p} resume={resume?.session} />;
  }
}

interface Model {
  initial: number[];
  editable: (i: number) => boolean;
  /** the value a hint or the reveal puts in cell i */
  expected: (i: number) => number;
  right: (i: number, v: number) => boolean;
  entered: (v: number) => boolean;
  /** the value of an empty cell */
  blank: number;
  solved: (vals: readonly number[]) => boolean;
  correct: (vals: readonly number[]) => number;
}

function modelOf(p: GridPuzzle): Model {
  const generic = (initial: number[], editable: (i: number) => boolean, solved: Model['solved'], blank = 0): Model => ({
    initial,
    editable,
    expected: (i) => p.solution[i],
    right: (i, v) => v === p.solution[i],
    entered: (v) => v !== blank,
    blank,
    solved,
    correct: (vals) => vals.filter((v, i) => editable(i) && v === p.solution[i]).length,
  });
  switch (p.kind) {
    case 'kakuro':
      return generic(
        p.givens.slice(),
        (i) => !p.block[i] && !p.givens[i],
        (v) => checkKakuro(p, v),
      );
    case 'futoshiki':
      return generic(
        p.givens.slice(),
        (i) => !p.givens[i],
        (v) => checkFutoshiki(p, v),
      );
    case 'magic':
      return generic(
        p.givens.slice(),
        (i) => !p.givens[i],
        (v) => checkMagic(p, v),
      );
    case 'cages':
      return generic(
        new Array<number>(p.n * p.n).fill(0),
        () => true,
        (v) => checkCages(p, v),
      );
    case 'cryptarithm':
      return generic(
        p.givens.slice(),
        (i) => p.givens[i] < 0,
        (v) => v.every((d) => d >= 0) && checkCryptarithm(p, v),
        -1,
      );
    case 'numberpath':
    case 'consecutive':
      return generic(
        p.givens.slice(),
        (i) => !p.givens[i],
        (v) => checkPath(p, v),
      );
    case 'logicgrid':
      return generic(
        new Array<number>(p.solution.length).fill(0),
        () => true,
        (v) => checkLogicGrid(p, v),
      );
    case 'pattern':
      // the rows are checked one by one (checkPatternRow proves each answer unique within the declared families)
      return generic(
        new Array<number>(p.rows.length).fill(PATTERN_BLANK),
        () => true,
        (v) => v.every((x, i) => x === p.solution[i]),
        PATTERN_BLANK,
      );
    case 'mines':
      // clue cells are fixed; 0 = not decided, 1 = mine, 2 = marked safe
      return {
        initial: new Array<number>(p.n * p.n).fill(0),
        editable: (i) => p.clues[i] < 0,
        expected: (i) => (p.solution[i] === 1 ? 1 : 2),
        right: (i, v) => v !== 0 && (v === 1) === (p.solution[i] === 1),
        entered: (v) => v !== 0,
        blank: 0,
        solved: (v) => checkMines(p, v),
        correct: (v) => v.filter((x, i) => p.clues[i] < 0 && x !== 0 && (x === 1) === (p.solution[i] === 1)).length,
      };
    case 'nonogram':
      // 0 = not decided, 1 = shaded, 2 = marked empty
      return {
        initial: new Array<number>(p.n * p.n).fill(0),
        editable: () => true,
        expected: (i) => (p.solution[i] === 1 ? 1 : 2),
        right: (i, v) => (v === 1) === (p.solution[i] === 1),
        entered: (v) => v !== 0,
        blank: 0,
        solved: (v) => checkNonogram(p, v),
        correct: (v) => v.filter((x, i) => x === 1 && p.solution[i] === 1).length,
      };
  }
}

const DIGIT = /^[0-9٠-٩]$/;
const digitOf = (k: string) => (/[٠-٩]/.test(k) ? '٠١٢٣٤٥٦٧٨٩'.indexOf(k) : Number(k));
function GridPlay({ p, resume }: { p: GridPuzzle; resume?: LearningSession | null }) {
  const t = useT();
  const model = useMemo(() => modelOf(p), [p]);
  const ref = useMemo(() => logicRef(p), [p]);
  const total = cellsToFill(p);
  // Release N (D-76): the paused board of this very puzzle, if one was handed over
  const [saved] = useState(() => {
    const it = resume?.status === 'active' ? resume.items[0] : undefined;
    if (!it || it.kind !== p.kind || it.ref.id !== p.id || typeof it.progress !== 'string') return null;
    const v = it.progress.split(',').map(Number);
    return v.length === model.initial.length && v.every(Number.isFinite) ? { v, hints: it.hints } : null;
  });
  const { update: record, clock } = usePuzzleSession(p.kind, ref, total, t.lang, saved ? resume : null);
  const [vals, setVals] = useState<number[]>(() => saved?.v ?? model.initial.slice());
  const [sel, setSel] = useState(() =>
    Math.max(
      0,
      model.initial.findIndex((_, i) => model.editable(i)),
    ),
  );
  const [checked, setChecked] = useState(false);
  const [hints, setHints] = useState(saved?.hints ?? 0);
  const [revealed, setRevealed] = useState(false);
  const [tool, setTool] = useState<1 | 2>(1);
  const [shown, setShown] = useState(p);
  const typed = useRef({ cell: -1, at: 0, text: '' });
  if (shown !== p) {
    setShown(p);
    setVals(model.initial.slice());
    setSel(
      Math.max(
        0,
        model.initial.findIndex((_, i) => model.editable(i)),
      ),
    );
    setChecked(false);
    setHints(0);
    setRevealed(false);
  }
  const solved = model.solved(vals);
  const locked = revealed || solved;
  const commit = (next: number[], h = hints) => {
    setVals(next);
    setChecked(false);
    const done = model.solved(next);
    record({ correct: model.correct(next), completed: done, hints: h, revealed, progress: next.join(',') }, done);
  };
  const setCell = (i: number, v: number) => {
    if (locked || !model.editable(i) || vals[i] === v) return;
    const next = vals.slice();
    next[i] = v;
    commit(next);
  };
  const hint = () => {
    if (locked) return;
    const target =
      model.editable(sel) && !model.right(sel, vals[sel])
        ? sel
        : vals.findIndex((v, i) => model.editable(i) && !model.right(i, v));
    if (target < 0) return;
    const next = vals.slice();
    next[target] = model.expected(target);
    setHints(hints + 1);
    setSel(target);
    commit(next, hints + 1);
  };
  const check = () => {
    setChecked(true);
    setHints(hints + 1);
    record({ correct: model.correct(vals), completed: solved, hints: hints + 1, revealed, progress: vals.join(',') });
  };
  const reveal = () => {
    const next = vals.map((v, i) => (model.editable(i) ? model.expected(i) : v));
    setRevealed(true);
    setVals(next);
    record({ correct: model.correct(vals), completed: false, hints, revealed: true, progress: vals.join(',') }, true);
  };
  const restart = () => {
    setVals(model.initial.slice());
    setChecked(false);
    setRevealed(false);
  };
  const wrong = (i: number) => checked && model.editable(i) && model.entered(vals[i]) && !model.right(i, vals[i]);
  const wrongCount = checked ? vals.filter((_, i) => wrong(i)).length : 0;

  // ---- input
  const geometry = geometryOf(p);
  const move = (dr: number, dc: number) => {
    const { rows, cols, skip } = geometry;
    let r = Math.floor(sel / cols);
    let c = sel % cols;
    for (;;) {
      r += dr;
      c += dc;
      if (r < 0 || r >= rows || c < 0 || c >= cols) return;
      if (!skip(r * cols + c)) return setSel(r * cols + c);
    }
  };
  const max =
    p.kind === 'kakuro' ? 9 : p.kind === 'cages' || p.kind === 'futoshiki' ? p.n : p.kind === 'logicgrid' ? p.m : 0;
  const typeDigit = (d: number) => {
    if (p.kind === 'cryptarithm') return setCell(sel, d);
    if (p.kind === 'numberpath' || p.kind === 'consecutive') {
      // numbers up to n²: digits typed quickly in the same cell build one number
      const N = p.n * p.n;
      const now = Date.now();
      const tp = typed.current;
      const text = (tp.cell === sel && now - tp.at < 1200 ? tp.text : '') + String(d);
      const v = Number(text);
      if (v >= 1 && v <= N) {
        typed.current = { cell: sel, at: now, text };
        setCell(sel, v);
      } else if (d >= 1) {
        typed.current = { cell: sel, at: now, text: String(d) };
        setCell(sel, d);
      }
      return;
    }
    if (p.kind === 'magic') {
      const now = Date.now();
      const tp = typed.current;
      const text = (tp.cell === sel && now - tp.at < 1200 ? tp.text : '') + String(d);
      typed.current = { cell: sel, at: now, text };
      const v = Number(text);
      if (p.values.includes(v)) setCell(sel, v);
      else if (p.values.includes(d)) {
        typed.current = { cell: sel, at: now, text: String(d) };
        setCell(sel, d);
      }
      return;
    }
    if (d === 0) return setCell(sel, model.blank);
    if (d <= max) setCell(sel, d);
  };
  const binary = p.kind === 'nonogram' || p.kind === 'mines';
  const onKey = (e: KeyboardEvent) => {
    if (p.kind === 'pattern') return; // the answers are typed into their own fields
    const rtl = false; // boards are always laid out left to right (dir="ltr")
    const k = e.key;
    if (k === 'ArrowUp') move(-1, 0);
    else if (k === 'ArrowDown') move(1, 0);
    else if (k === 'ArrowLeft') move(0, rtl ? 1 : -1);
    else if (k === 'ArrowRight') move(0, rtl ? -1 : 1);
    else if (k === 'Backspace' || k === 'Delete') setCell(sel, model.blank);
    else if (binary && (k === ' ' || k === 'Enter')) setCell(sel, vals[sel] === 1 ? 0 : 1);
    else if (binary && (k === 'x' || k === 'X' || k === '.')) setCell(sel, vals[sel] === 2 ? 0 : 2);
    else if (DIGIT.test(k) && !binary) typeDigit(digitOf(k));
    else return;
    e.preventDefault();
  };
  // nonogram painting: the first cell decides the value; dragging paints the straight line (along the first cell's
  // row or column) from it to the cell under the pointer, so fast drags never skip cells
  const paint = useRef<{ value: number; start: number; base: number[] } | null>(null);
  const onCellDown = (i: number, e: PointerEvent) => {
    setSel(i);
    if (p.kind === 'mines' && !locked) return setCell(i, vals[i] === tool ? 0 : tool);
    if (p.kind !== 'nonogram' || locked) return;
    const value = vals[i] === tool ? 0 : tool;
    (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
    const next = vals.slice();
    next[i] = value;
    paint.current = { value, start: i, base: vals.slice() };
    setVals(next);
  };
  const onBoardMove = (e: PointerEvent) => {
    const pt = paint.current;
    if (pt === null || p.kind !== 'nonogram') return;
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-cell]');
    const j = el ? Number(el.getAttribute('data-cell')) : -1;
    if (j < 0) return;
    const n = p.n;
    const [r0, c0, r1, c1] = [Math.floor(pt.start / n), pt.start % n, Math.floor(j / n), j % n];
    const line: number[] = [];
    if (r1 === r0) for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++) line.push(r0 * n + c);
    else if (c1 === c0) for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) line.push(r * n + c0);
    else return;
    const next = pt.base.slice();
    for (const k of line) next[k] = pt.value;
    setVals(next);
  };
  const endPaint = () => {
    if (paint.current === null) return;
    paint.current = null;
    commit(vals);
  };

  const cellProps = (i: number, label: string) => ({
    'data-cell': i,
    role: 'gridcell',
    tabIndex: i === sel ? 0 : -1,
    'aria-label': label,
    'aria-selected': i === sel,
    'aria-invalid': wrong(i) || undefined,
    onPointerDown: (e: PointerEvent) => onCellDown(i, e),
    onFocus: () => setSel(i),
  });
  // keep keyboard focus on the selected cell
  const boardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = boardRef.current?.querySelector<HTMLElement>(`[data-cell="${sel}"]`);
    if (el && boardRef.current?.contains(document.activeElement)) el.focus();
  }, [sel]);

  const board = (() => {
    const common = { p, vals, sel, wrong, cellProps } as const;
    switch (p.kind) {
      case 'kakuro':
        return <KakuroBoard {...common} p={p} />;
      case 'nonogram':
        return <NonogramBoard {...common} p={p} />;
      case 'cages':
        return <CagesBoard {...common} p={p} />;
      case 'futoshiki':
        return <FutoshikiBoard {...common} p={p} />;
      case 'magic':
        return <MagicBoard {...common} p={p} />;
      case 'cryptarithm':
        return <CryptarithmBoard {...common} p={p} lang={t.lang} />;
      case 'numberpath':
      case 'consecutive':
        return <PathBoard {...common} p={p} />;
      case 'mines':
        return <MinesBoard {...common} p={p} />;
      case 'logicgrid':
        return <LogicGridBoard {...common} p={p} />;
      case 'pattern':
        return (
          <PatternBoard
            p={p}
            vals={vals}
            wrong={wrong}
            locked={locked}
            onSelect={setSel}
            setCell={(i, v) => {
              if (locked || vals[i] === v) return;
              const next = vals.slice();
              next[i] = v;
              commit(next);
            }}
          />
        );
    }
  })();

  const pad: ReactNode =
    p.kind === 'pattern' ? null : p.kind === 'logicgrid' ? (
      <div className="flex flex-wrap gap-1" role="group" aria-label={t('logic.pad')} data-testid="logic-pad">
        {p.cats[Math.floor(sel / p.m)].items.map((_, k) => (
          <button
            key={k}
            type="button"
            disabled={locked}
            onClick={() => setCell(sel, k + 1)}
            className="focus-ring h-10 rounded-md border border-control bg-surface px-3 text-sm"
          >
            {itemLabel(t, p, [Math.floor(sel / p.m), k])}
          </button>
        ))}
        <button
          type="button"
          disabled={locked}
          onClick={() => setCell(sel, 0)}
          aria-label={t('logic.erase')}
          className="focus-ring h-10 min-w-10 rounded-md border border-control bg-surface px-2"
        >
          <Eraser size={16} className="mx-auto" />
        </button>
      </div>
    ) : binary ? (
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('logic.tool')}>
        <Btn variant={tool === 1 ? 'primary' : 'default'} aria-pressed={tool === 1} onClick={() => setTool(1)}>
          <span aria-hidden="true" className="inline-block h-3 w-3 bg-current" />{' '}
          {p.kind === 'mines' ? t('logic.mines.mine') : t('logic.fill')}
        </Btn>
        <Btn variant={tool === 2 ? 'primary' : 'default'} aria-pressed={tool === 2} onClick={() => setTool(2)}>
          {p.kind === 'mines' ? '·' : '×'} {p.kind === 'mines' ? t('logic.mines.safe') : t('logic.markEmpty')}
        </Btn>
      </div>
    ) : (
      <div className="flex flex-wrap gap-1" dir="ltr" role="group" aria-label={t('logic.pad')} data-testid="logic-pad">
        {(p.kind === 'magic'
          ? p.values
          : p.kind === 'cryptarithm' || p.kind === 'numberpath' || p.kind === 'consecutive'
            ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
            : Array.from({ length: max }, (_, k) => k + 1)
        ).map((d) => {
          const used = (p.kind === 'magic' || p.kind === 'cryptarithm') && vals.some((v, i) => v === d && i !== sel);
          return (
            <button
              key={d}
              type="button"
              disabled={locked || !model.editable(sel)}
              onClick={() => (p.kind === 'numberpath' || p.kind === 'consecutive' ? typeDigit(d) : setCell(sel, d))}
              className={`focus-ring h-10 min-w-10 rounded-md border border-control px-2 text-base tabular-nums ${used ? 'text-sub opacity-60' : 'bg-surface'}`}
            >
              {d}
            </button>
          );
        })}
        <button
          type="button"
          disabled={locked || !model.editable(sel)}
          onClick={() => setCell(sel, model.blank)}
          aria-label={t('logic.erase')}
          className="focus-ring h-10 min-w-10 rounded-md border border-control bg-surface px-2"
        >
          <Eraser size={16} className="mx-auto" />
        </button>
      </div>
    );

  return (
    <div className="flex flex-col gap-3" data-testid="logic-play" data-kind={p.kind}>
      <div
        ref={boardRef}
        dir={p.kind === 'logicgrid' ? undefined : 'ltr'}
        role={p.kind === 'pattern' ? 'group' : 'grid'}
        aria-label={`${t(`logic.kind.${p.kind}`)} ${p.id}`}
        onKeyDown={onKey}
        onPointerMove={onBoardMove}
        onPointerUp={endPaint}
        onPointerLeave={endPaint}
        onPointerCancel={endPaint}
        className="w-fit max-w-full overflow-x-auto pb-1"
        style={p.kind === 'nonogram' ? { touchAction: 'none' } : undefined}
        data-testid="logic-board"
      >
        {board}
      </div>
      {pad}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm" role="status" data-testid="logic-status">
        <span>
          {revealed
            ? t('logic.revealedNote')
            : solved
              ? t('logic.solved')
              : t('logic.progress', { n: model.correct(vals), total })}
        </span>
        {checked && !solved && <span>{t('logic.wrongCount', { n: wrongCount })}</span>}
        <Clock ms={() => clock.ms()} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Btn onClick={check} disabled={locked} data-testid="logic-check">
          <ListChecks size={14} /> {t('assess.check')}
        </Btn>
        <Btn onClick={hint} disabled={locked} data-testid="logic-hint">
          <Lightbulb size={14} /> {t('logic.hint')}
        </Btn>
        <Btn onClick={reveal} disabled={locked} data-testid="logic-reveal">
          <Eye size={14} /> {t('logic.reveal')}
        </Btn>
        <Btn onClick={restart} data-testid="logic-restart">
          <RotateCcw size={14} /> {t('logic.restart')}
        </Btn>
      </div>
    </div>
  );
}

function geometryOf(p: GridPuzzle): { rows: number; cols: number; skip: (i: number) => boolean } {
  switch (p.kind) {
    case 'logicgrid':
      return { rows: p.cats.length, cols: p.m, skip: () => false };
    case 'pattern':
      return { rows: p.rows.length, cols: 1, skip: () => false };
    case 'kakuro':
      return { rows: p.size, cols: p.size, skip: (i) => p.block[i] };
    case 'cryptarithm':
      return { rows: 1, cols: p.solution.length, skip: () => false };
    default:
      return { rows: p.n, cols: p.n, skip: () => false };
  }
}

interface BoardProps<P> {
  p: P;
  vals: number[];
  sel: number;
  wrong: (i: number) => boolean;
  cellProps: CellProps;
}

function KakuroBoard({ p, vals, sel, wrong, cellProps }: BoardProps<Extract<LogicPuzzle, { kind: 'kakuro' }>>) {
  const t = useT();
  const S = p.size;
  const size = cellSize(S, 2.6);
  return (
    <div className="inline-grid border border-ink" style={{ gridTemplateColumns: `repeat(${S}, ${size})` }}>
      {p.block.map((b, i) => {
        const r = Math.floor(i / S);
        const c = i % S;
        if (b)
          return (
            <div
              key={i}
              className="relative border border-zinc-500 bg-zinc-600 text-[0.62em] text-white"
              style={{ height: size }}
              aria-hidden={!p.across[i] && !p.down[i]}
              aria-label={
                p.across[i] || p.down[i]
                  ? t('logic.kakuroClue', { across: p.across[i] || '—', down: p.down[i] || '—' })
                  : undefined
              }
            >
              {(p.across[i] > 0 || p.down[i] > 0) && (
                <svg
                  className="absolute inset-0 h-full w-full"
                  viewBox="0 0 10 10"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <line x1="0" y1="0" x2="10" y2="10" stroke="currentColor" strokeWidth="0.3" opacity="0.6" />
                </svg>
              )}
              {p.across[i] > 0 && <span className="absolute end-0.5 top-0 font-semibold">{p.across[i]}</span>}
              {p.down[i] > 0 && <span className="absolute bottom-0 start-0.5 font-semibold">{p.down[i]}</span>}
            </div>
          );
        return (
          <div
            key={i}
            {...cellProps(i, t('sudoku.cell', { r, c }))}
            className={`${cellClass(i === sel, wrong(i), !!p.givens[i])} border border-line`}
            style={{ height: size, fontSize: `calc(${size} * 0.5)` }}
          >
            {vals[i] || ''}
          </div>
        );
      })}
    </div>
  );
}

function FutoshikiBoard({ p, vals, sel, wrong, cellProps }: BoardProps<Extract<LogicPuzzle, { kind: 'futoshiki' }>>) {
  const t = useT();
  const n = p.n;
  const size = cellSize(n * 1.4, 2.6);
  const gap = `calc(${size} * 0.4)`;
  const lt = new Set(p.rel.map(([a, b]) => `${a}<${b}`));
  const sign = (a: number, b: number, horizontal: boolean) =>
    lt.has(`${a}<${b}`) ? (horizontal ? '<' : '∧') : lt.has(`${b}<${a}`) ? (horizontal ? '>' : '∨') : '';
  const items: ReactNode[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const i = r * n + c;
      items.push(
        <div
          key={`c${i}`}
          {...cellProps(i, t('sudoku.cell', { r: r + 1, c: c + 1 }))}
          className={`${cellClass(i === sel, wrong(i), !!p.givens[i])} border border-ink/70`}
          style={{ height: size, fontSize: `calc(${size} * 0.5)` }}
        >
          {vals[i] || ''}
        </div>,
      );
      if (c < n - 1)
        items.push(
          <div key={`h${i}`} className="flex items-center justify-center font-bold text-sub" aria-hidden="true">
            {sign(i, i + 1, true)}
          </div>,
        );
    }
    if (r < n - 1)
      for (let c = 0; c < n; c++) {
        const i = r * n + c;
        items.push(
          <div
            key={`v${i}`}
            className="flex items-center justify-center font-bold leading-none text-sub"
            aria-hidden="true"
          >
            {sign(i, i + n, false)}
          </div>,
        );
        if (c < n - 1) items.push(<div key={`g${i}`} aria-hidden="true" />);
      }
  }
  return (
    <div
      className="inline-grid"
      style={{
        gridTemplateColumns: Array.from({ length: 2 * n - 1 }, (_, k) => (k % 2 ? gap : size)).join(' '),
        gridTemplateRows: Array.from({ length: 2 * n - 1 }, (_, k) => (k % 2 ? gap : size)).join(' '),
      }}
    >
      {items}
    </div>
  );
}

function CagesBoard({ p, vals, sel, wrong, cellProps }: BoardProps<Extract<LogicPuzzle, { kind: 'cages' }>>) {
  const t = useT();
  const n = p.n;
  const size = cellSize(n, 3);
  const owner = new Array<number>(n * n);
  p.cages.forEach((c, k) => c.cells.forEach((i) => (owner[i] = k)));
  const label = new Map(
    p.cages.map((c) => [c.cells[0], `${c.target}${c.op === '=' ? '' : c.op === '-' ? '−' : c.op}`]),
  );
  return (
    <div className="inline-grid border-2 border-ink" style={{ gridTemplateColumns: `repeat(${n}, ${size})` }}>
      {vals.map((v, i) => {
        const r = Math.floor(i / n);
        const c = i % n;
        const edge = (j: number, ok: boolean) => (ok && owner[j] === owner[i] ? 'border-line' : 'border-ink');
        const cage = p.cages[owner[i]];
        return (
          <div
            key={i}
            {...cellProps(
              i,
              `${t('sudoku.cell', { r: r + 1, c: c + 1 })} · ${t('logic.cage', { target: cage.target, op: cage.op === '=' ? '' : cage.op })}`,
            )}
            className={`${cellClass(i === sel, wrong(i), false)} border-2 ${edge(i - n, r > 0)} ${edge(i + n, r < n - 1)}`}
            style={{
              height: size,
              fontSize: `calc(${size} * 0.45)`,
              borderLeftColor: c > 0 && owner[i - 1] === owner[i] ? 'rgb(var(--line))' : 'rgb(var(--ink))',
              borderRightColor: c < n - 1 && owner[i + 1] === owner[i] ? 'rgb(var(--line))' : 'rgb(var(--ink))',
              borderTopColor: r > 0 && owner[i - n] === owner[i] ? 'rgb(var(--line))' : 'rgb(var(--ink))',
              borderBottomColor: r < n - 1 && owner[i + n] === owner[i] ? 'rgb(var(--line))' : 'rgb(var(--ink))',
            }}
          >
            {label.has(i) && (
              <span className="absolute start-0.5 top-0 text-[0.4em] font-semibold text-ink" dir="ltr">
                {label.get(i)}
              </span>
            )}
            {v || ''}
          </div>
        );
      })}
    </div>
  );
}

function MagicBoard({ p, vals, sel, wrong, cellProps }: BoardProps<Extract<LogicPuzzle, { kind: 'magic' }>>) {
  const t = useT();
  const n = p.n;
  const size = cellSize(n + 1, 3);
  const sum = (cells: number[]) => cells.reduce((s, i) => s + (vals[i] || 0), 0);
  const full = (cells: number[]) => cells.every((i) => vals[i]);
  const tag = (cells: number[], key?: number) => {
    const s = sum(cells);
    const done = full(cells);
    return (
      <div
        key={key}
        className={`flex items-center justify-center text-[0.8em] tabular-nums ${done ? (s === p.magic ? 'font-semibold text-emerald-700 dark:text-emerald-400' : 'font-semibold text-red-700 dark:text-red-400') : 'text-sub'}`}
        style={{ height: size }}
      >
        {s || ''}
      </div>
    );
  };
  const row = (r: number) => Array.from({ length: n }, (_, c) => r * n + c);
  const col = (c: number) => Array.from({ length: n }, (_, r) => r * n + c);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm" data-testid="magic-constant">
        {t('logic.magicConstant', { m: p.magic })} · {t('logic.useNumbers')}{' '}
        <span dir="ltr" className="tabular-nums">
          {p.values.join(', ')}
        </span>
      </p>
      <div className="inline-grid w-fit" style={{ gridTemplateColumns: `repeat(${n + 1}, ${size})` }}>
        {Array.from({ length: n }, (_, r) => (
          <div key={r} className="contents">
            {row(r).map((i) => (
              <div
                key={i}
                {...cellProps(i, t('sudoku.cell', { r: r + 1, c: (i % n) + 1 }))}
                className={`${cellClass(i === sel, wrong(i), !!p.givens[i])} border border-ink/70`}
                style={{ height: size, fontSize: `calc(${size} * 0.4)` }}
              >
                {vals[i] || ''}
              </div>
            ))}
            {tag(row(r))}
          </div>
        ))}
        {Array.from({ length: n }, (_, c) => tag(col(c), c))}
        {tag(Array.from({ length: n }, (_, k) => k * n + k))}
      </div>
    </div>
  );
}

function NonogramBoard({ p, vals, sel, wrong, cellProps }: BoardProps<Extract<LogicPuzzle, { kind: 'nonogram' }>>) {
  const t = useT();
  const n = p.n;
  const maxRow = Math.max(1, ...p.rowClues.map((c) => c.length));
  const maxCol = Math.max(1, ...p.colClues.map((c) => c.length));
  const size = `${n <= 5 ? 2.2 : n <= 10 ? 1.8 : 1.5}rem`;
  const done = (clue: number[], cells: number[]) =>
    JSON.stringify(clue) ===
    JSON.stringify(
      cells
        .map((i) => (vals[i] === 1 ? '1' : '0'))
        .join('')
        .split('0')
        .filter(Boolean)
        .map((s) => s.length),
    );
  return (
    <table className="select-none border-collapse text-[0.75rem] tabular-nums" data-testid="nonogram">
      <thead>
        {Array.from({ length: maxCol }, (_, k) => (
          <tr key={k}>
            <th colSpan={maxRow} />
            {p.colClues.map((clue, c) => {
              const x = clue[clue.length - maxCol + k];
              const ok = done(
                clue,
                Array.from({ length: n }, (_, r) => r * n + c),
              );
              return (
                <th
                  key={c}
                  className={`h-4 text-center font-normal ${ok ? 'text-sub/60' : ''}`}
                  style={{ width: size }}
                >
                  {x ?? (clue.length === 0 && k === maxCol - 1 ? '0' : '')}
                </th>
              );
            })}
          </tr>
        ))}
      </thead>
      <tbody>
        {Array.from({ length: n }, (_, r) => {
          const clue = p.rowClues[r];
          const ok = done(
            clue,
            Array.from({ length: n }, (_, c) => r * n + c),
          );
          return (
            <tr key={r}>
              {Array.from({ length: maxRow }, (_, k) => (
                <th key={k} className={`px-0.5 text-end font-normal ${ok ? 'text-sub/60' : ''}`}>
                  {clue[clue.length - maxRow + k] ?? (clue.length === 0 && k === maxRow - 1 ? '0' : '')}
                </th>
              ))}
              {Array.from({ length: n }, (_, c) => {
                const i = r * n + c;
                const v = vals[i];
                return (
                  <td
                    key={c}
                    {...cellProps(
                      i,
                      `${t('sudoku.cell', { r: r + 1, c: c + 1 })}: ${v === 1 ? t('logic.fill') : v === 2 ? t('logic.markEmpty') : '—'}`,
                    )}
                    className={`cursor-pointer border border-line p-0 text-center ${(c + 1) % 5 === 0 && c < n - 1 ? 'border-e-2 border-e-ink/70' : ''} ${(r + 1) % 5 === 0 && r < n - 1 ? 'border-b-2 border-b-ink/70' : ''} ${i === sel ? 'outline outline-2 -outline-offset-2 outline-accent' : ''} ${wrong(i) ? 'bg-red-200 dark:bg-red-900/60' : v === 1 ? 'bg-ink' : 'bg-surface'}`}
                    style={{ width: size, height: size }}
                  >
                    {v === 2 ? <span className="text-sub">×</span> : null}
                  </td>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function CryptarithmBoard({
  p,
  vals,
  sel,
  wrong,
  cellProps,
  lang,
}: BoardProps<Extract<LogicPuzzle, { kind: 'cryptarithm' }>> & { lang: 'ar' | 'en' }) {
  const t = useT();
  const letter = (id: number) => LETTERS[lang][p.pool[id]];
  const width = Math.max(...p.terms.map((x) => x.length));
  const ops = p.terms.slice(0, -1);
  const result = p.terms[p.terms.length - 1];
  const box = 'h-9 w-8 rounded-sm text-lg';
  const row = (term: number[], sign: string, key: number | string) => (
    <div key={key} className="flex items-end gap-1">
      <span className="w-5 text-center text-lg text-sub">{sign}</span>
      {Array.from({ length: width - term.length }, (_, k) => (
        <span key={`p${k}`} className="w-8" />
      ))}
      {term.map((id, k) => (
        <button
          key={k}
          type="button"
          tabIndex={-1}
          onClick={() => (document.querySelector(`[data-cell="${id}"]`) as HTMLElement | null)?.focus()}
          className={`flex flex-col items-center ${box} ${id === sel ? 'bg-accent/15 ring-2 ring-accent' : ''}`}
          aria-hidden="true"
        >
          <span className="font-semibold leading-none">{letter(id)}</span>
          <span className="text-xs leading-none text-sub tabular-nums">{vals[id] >= 0 ? vals[id] : '·'}</span>
        </button>
      ))}
    </div>
  );
  return (
    <div className="flex flex-col gap-3">
      <div
        className="inline-flex w-fit flex-col gap-1 rounded-md border border-line bg-surface p-3 font-mono"
        data-testid="cryptarithm-sum"
      >
        {ops.map((term, k) => row(term, k === ops.length - 1 ? (p.op === '+' ? '+' : '−') : '', k))}
        <div className="border-t-2 border-ink" />
        {row(result, '=', 'result')}
      </div>
      <div className="flex flex-wrap gap-1" data-testid="cryptarithm-letters">
        {p.solution.map((_, id) => (
          <div
            key={id}
            {...cellProps(id, t('logic.letter', { l: letter(id) }))}
            className={`${cellClass(id === sel, wrong(id), p.givens[id] >= 0)} h-12 w-11 flex-col rounded-md border border-control`}
          >
            <span className="text-base font-semibold text-ink">{letter(id)}</span>
            <span className="text-sm leading-none">{vals[id] >= 0 ? vals[id] : '?'}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
