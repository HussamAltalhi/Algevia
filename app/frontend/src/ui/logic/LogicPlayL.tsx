// Algevia 3.1 Release L (D-74): playing the group B and C puzzles. Number paths, mine detection, the logic grid and
// pattern recognition are cell puzzles and use the shared game model of LogicPlay (values, check, hint, reveal,
// restart, completion by the independent rule checker); their boards are here. Number search, sliding tiles and memory
// pairs are not cell puzzles and have their own players below, with the same controls and the same result record
// (completion rates, never grades). 3.5.1 (D-80): all three can be left and resumed exactly (learning/puzzleplay.ts).
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Eye, Flag, Lightbulb, RotateCcw } from 'lucide-react';
import type { LogicGridPuzzle } from '../../engines/logic/logicgrid.ts';
import { clueText, itemLabel } from '../../engines/logic/logicgrid-text.ts';
import type { MemoryPuzzle } from '../../engines/logic/memory.ts';
import type { MinesPuzzle } from '../../engines/logic/mines.ts';
import type { PathPuzzle } from '../../engines/logic/numberpath.ts';
import type { NumberSearchPuzzle } from '../../engines/logic/numsearch.ts';
import type { PatternPuzzle } from '../../engines/logic/pattern.ts';
import { bestMove, goalOf, isGoal, movable, slide, type SlidingPuzzle } from '../../engines/logic/sliding.ts';
import { Btn, MathTex, useT } from '../kit.tsx';
import { SaveNote, usePuzzleSession, type SaveState } from '../play.tsx';
import type { MemoryState, NumSearchState, PuzzleResume, SlidingState } from '../../learning/puzzleplay.ts';
import { Clock, cellClass, cellSize, logicRef, type CellProps } from './shared.tsx';

interface BoardProps<P> {
  p: P;
  vals: number[];
  sel: number;
  wrong: (i: number) => boolean;
  cellProps: CellProps;
}

// ---------------------------------------------------------------- number paths (numberpath, consecutive)

export function PathBoard({ p, vals, sel, wrong, cellProps }: BoardProps<PathPuzzle>) {
  const t = useT();
  const n = p.n;
  const size = cellSize(n, 2.8);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm" data-testid="path-range">
        {t('logic.path.range', { max: n * n })}
      </p>
      <div className="inline-grid w-fit border border-ink" style={{ gridTemplateColumns: `repeat(${n}, ${size})` }}>
        {vals.map((v, i) => (
          <div
            key={i}
            {...cellProps(i, t('sudoku.cell', { r: Math.floor(i / n) + 1, c: (i % n) + 1 }))}
            className={`${cellClass(i === sel, wrong(i), !!p.givens[i])} border border-line`}
            style={{ height: size, fontSize: `calc(${size} * 0.4)` }}
          >
            {v || ''}
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- mine detection

export function MinesBoard({ p, vals, sel, wrong, cellProps }: BoardProps<MinesPuzzle>) {
  const t = useT();
  const n = p.n;
  const size = cellSize(n, 2.4);
  const marked = vals.filter((v) => v === 1).length;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm" data-testid="mines-count">
        {t('logic.mines.count', { total: p.total, marked })}
      </p>
      <div className="inline-grid w-fit border border-ink" style={{ gridTemplateColumns: `repeat(${n}, ${size})` }}>
        {vals.map((v, i) => {
          const clue = p.clues[i];
          const label = `${t('sudoku.cell', { r: Math.floor(i / n) + 1, c: (i % n) + 1 })}: ${
            clue >= 0
              ? t('logic.mines.clue', { n: clue })
              : v === 1
                ? t('logic.mines.mine')
                : v === 2
                  ? t('logic.mines.safe')
                  : '—'
          }`;
          return (
            <div
              key={i}
              {...cellProps(i, label)}
              className={`${cellClass(i === sel, wrong(i), clue >= 0)} border border-line ${clue < 0 ? 'cursor-pointer' : ''}`}
              style={{ height: size, fontSize: `calc(${size} * 0.42)` }}
            >
              {clue >= 0 ? (
                clue
              ) : v === 1 ? (
                <Flag size={14} aria-hidden="true" />
              ) : v === 2 ? (
                <span className="text-sub">·</span>
              ) : (
                ''
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- logic grid

export function LogicGridBoard({ p, vals, sel, wrong, cellProps }: BoardProps<LogicGridPuzzle>) {
  const t = useT();
  const { m } = p;
  const [struck, setStruck] = useState<Set<number>>(() => new Set());
  return (
    <div className="flex flex-col gap-3">
      <table className="border-collapse text-sm" data-testid="logicgrid">
        <thead>
          <tr>
            <th className="pe-2 text-start text-xs font-normal text-sub">{t('logic.lg.seatHead')}</th>
            {Array.from({ length: m }, (_, q) => (
              <th
                key={q}
                className="px-1 pb-1 text-center font-semibold tabular-nums"
                aria-label={t('logic.lg.seat', { n: q + 1 })}
              >
                {q + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {p.cats.map((cat, c) => (
            <tr key={cat.id}>
              <th className="pe-2 text-start text-xs font-semibold">{t(`logic.lg.cat.${cat.id}`)}</th>
              {Array.from({ length: m }, (_, q) => {
                const i = c * m + q;
                const v = vals[i];
                return (
                  <td
                    key={q}
                    {...cellProps(
                      i,
                      `${t(`logic.lg.cat.${cat.id}`)} · ${t('logic.lg.seat', { n: q + 1 })}: ${v ? itemLabel(t, p, [c, v - 1]) : '—'}`,
                    )}
                    className={`${cellClass(i === sel, wrong(i), false).replace('flex ', '')} h-11 w-16 min-w-12 border border-line px-0.5 text-center align-middle text-[0.7rem] leading-tight`}
                  >
                    {v ? itemLabel(t, p, [c, v - 1]) : ''}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <ol className="flex list-decimal flex-col gap-1 ps-6 text-sm" data-testid="logicgrid-clues">
        {p.clues.map((cl, k) => (
          <li key={k}>
            <button
              type="button"
              className={`focus-ring text-start ${struck.has(k) ? 'text-sub line-through' : ''}`}
              aria-pressed={struck.has(k)}
              onClick={() => {
                const next = new Set(struck);
                if (next.has(k)) next.delete(k);
                else next.add(k);
                setStruck(next);
              }}
            >
              {clueText(t, p, cl)}
            </button>
          </li>
        ))}
      </ol>
      <p className="text-xs text-sub">{t('logic.lg.strikeNote')}</p>
    </div>
  );
}

// ---------------------------------------------------------------- pattern recognition

/** The value of an empty answer (any integer is a possible answer, so the blank is outside their range). */
export const PATTERN_BLANK = Number.MIN_SAFE_INTEGER;

export function PatternBoard({
  p,
  vals,
  wrong,
  setCell,
  onSelect,
  locked,
}: Omit<BoardProps<PatternPuzzle>, 'sel' | 'cellProps'> & {
  setCell: (i: number, v: number) => void;
  onSelect: (i: number) => void;
  locked: boolean;
}) {
  const t = useT();
  const show = (v: number) => (v === PATTERN_BLANK ? '' : String(v));
  const [texts, setTexts] = useState(() => vals.map(show));
  // a hint, the reveal or a restart changes the values from outside: follow them unless the text already means it
  const [seen, setSeen] = useState(vals);
  if (seen !== vals) {
    setSeen(vals);
    setTexts(texts.map((x, i) => (parse(x) === vals[i] ? x : show(vals[i]))));
  }
  return (
    <ol className="flex flex-col gap-3" data-testid="pattern-rows">
      {p.rows.map((row, i) => (
        <li key={i} className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2 tabular-nums" dir="ltr">
            {row.shown.map((v, k) =>
              v === null ? (
                <input
                  key={k}
                  data-cell={i}
                  inputMode="numeric"
                  aria-label={t('logic.pat.missing', { n: i + 1 })}
                  aria-invalid={wrong(i) || undefined}
                  disabled={locked}
                  value={texts[i]}
                  onFocus={() => onSelect(i)}
                  onChange={(e) => {
                    const s = e.target.value
                      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
                      .replace(/[−–]/g, '-');
                    if (!/^-?[0-9]{0,9}$/.test(s)) return;
                    setTexts(texts.map((x, j) => (j === i ? s : x)));
                    const n = parse(s);
                    setCell(i, n);
                  }}
                  className={`focus-ring h-10 w-20 rounded-md border px-2 text-center text-base ${wrong(i) ? 'border-red-600 bg-red-100 text-red-700 dark:bg-red-950/50' : 'border-control bg-surface text-accent'}`}
                />
              ) : (
                <span key={k} className="min-w-8 rounded-md bg-muted px-2 py-1.5 text-center">
                  {v}
                </span>
              ),
            )}
          </div>
          {locked && (
            <p className="text-xs text-sub" data-testid="pattern-rule">
              {t(`logic.pat.rule.${row.family}`, { d: row.params[0] ?? '', d2: row.params[1] ?? '' })}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}
const parse = (s: string) => (/^-?[0-9]+$/.test(s) ? Number(s) : PATTERN_BLANK);

// ---------------------------------------------------------------- shared frame of the three games

function GameFrame({
  kind,
  id,
  board,
  status,
  ms,
  saveState,
  locked,
  onHint,
  onReveal,
  onRestart,
}: {
  kind: string;
  id: string;
  board: ReactNode;
  status: ReactNode;
  ms: () => number;
  saveState: SaveState;
  locked: boolean;
  onHint: () => void;
  onReveal: () => void;
  onRestart: () => void;
}) {
  const t = useT();
  return (
    <div className="flex flex-col gap-3" data-testid="logic-play" data-kind={kind}>
      <div
        aria-label={`${t(`logic.kind.${kind}`)} ${id}`}
        role="group"
        className="w-full max-w-full overflow-x-auto pb-1"
      >
        {board}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm" role="status" data-testid="logic-status">
        {status}
        <Clock ms={ms} />
        <SaveNote state={saveState} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Btn onClick={onHint} disabled={locked} data-testid="logic-hint">
          <Lightbulb size={14} /> {t('logic.hint')}
        </Btn>
        <Btn onClick={onReveal} disabled={locked} data-testid="logic-reveal">
          <Eye size={14} /> {t('logic.reveal')}
        </Btn>
        <Btn onClick={onRestart} data-testid="logic-restart">
          <RotateCcw size={14} /> {t('logic.restart')}
        </Btn>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- number search

const cellsOf = (r: number, c: number, dr: number, dc: number, len: number) =>
  Array.from({ length: len }, (_, k) => (r + dr * k) * 1000 + (c + dc * k));

export function NumberSearchPlay({
  p,
  resume,
}: {
  p: NumberSearchPuzzle;
  resume?: PuzzleResume<NumberSearchPuzzle, NumSearchState> | null;
}) {
  const t = useT();
  const ref = useMemo(() => logicRef(p), [p]);
  const total = p.targets.length;
  const [saved] = useState(() => resume ?? null);
  const {
    update: record,
    clock,
    saveState,
  } = usePuzzleSession<NumSearchState>('numsearch', ref, total, t.lang, saved?.session, p);
  const [found, setFound] = useState<number[]>(() => saved?.state.found.slice() ?? []);
  const [start, setStart] = useState<number | null>(null);
  const [cursor, setCursor] = useState(0);
  const [hints, setHints] = useState(() => saved?.state.hints ?? 0);
  const [hintAt, setHintAt] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [miss, setMiss] = useState(false);
  const n = p.n;
  const done = found.length === total;
  const locked = done || revealed;
  const targetCells = useMemo(() => p.targets.map((x) => new Set(cellsOf(x.r, x.c, x.dr, x.dc, x.digits.length))), [p]);
  const owner = new Map<number, number>();
  (revealed ? p.targets.map((_, k) => k) : found).forEach((k) => targetCells[k].forEach((c) => owner.set(c, k)));
  const save = (f: number[], h: number, rev: boolean) =>
    record(
      { correct: f.length, completed: f.length === total, hints: h, revealed: rev, progress: f.join(',') },
      f.length === total || rev,
      { found: f, hints: h },
    );

  const choose = (i: number) => {
    if (locked) return;
    setCursor(i);
    if (start === null) {
      setStart(i);
      setMiss(false);
      return;
    }
    const [r0, c0, r1, c1] = [Math.floor(start / n), start % n, Math.floor(i / n), i % n];
    const dr = Math.sign(r1 - r0);
    const dc = Math.sign(c1 - c0);
    const len = Math.max(Math.abs(r1 - r0), Math.abs(c1 - c0)) + 1;
    setStart(null);
    const straight = r0 + dr * (len - 1) === r1 && c0 + dc * (len - 1) === c1 && len > 1;
    if (!straight) return setMiss(true);
    const line = cellsOf(r0, c0, dr, dc, len);
    const k = p.targets.findIndex(
      (x, j) => !found.includes(j) && x.digits.length === len && line.every((c) => targetCells[j].has(c)),
    );
    if (k < 0) return setMiss(true);
    const next = [...found, k];
    setFound(next);
    setHintAt(null);
    save(next, hints, false);
  };
  const onKey = (e: KeyboardEvent) => {
    const r = Math.floor(cursor / n);
    const c = cursor % n;
    const go = (rr: number, cc: number) => {
      if (rr >= 0 && rr < n && cc >= 0 && cc < n) setCursor(rr * n + cc);
    };
    if (e.key === 'ArrowUp') go(r - 1, c);
    else if (e.key === 'ArrowDown') go(r + 1, c);
    else if (e.key === 'ArrowLeft') go(r, c - 1);
    else if (e.key === 'ArrowRight') go(r, c + 1);
    else if (e.key === 'Enter' || e.key === ' ') choose(cursor);
    else if (e.key === 'Escape') setStart(null);
    else return;
    e.preventDefault();
  };
  const boardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = boardRef.current?.querySelector<HTMLElement>(`[data-cell="${cursor}"]`);
    if (el && boardRef.current?.contains(document.activeElement)) el.focus();
  }, [cursor]);
  const hint = () => {
    const k = p.targets.findIndex((_, j) => !found.includes(j));
    if (k < 0) return;
    const x = p.targets[k];
    setHintAt(x.r * n + x.c);
    setHints(hints + 1);
    save(found, hints + 1, false);
  };
  const reveal = () => {
    setRevealed(true);
    save(found, hints, true);
  };
  const restart = () => {
    setFound([]);
    setStart(null);
    setHintAt(null);
    setMiss(false);
    if (!locked) save([], hints, false);
    setRevealed(false);
  };
  const size = cellSize(n, 2.2);
  const COLORS = [
    'bg-amber-300/70',
    'bg-sky-300/70',
    'bg-emerald-300/70',
    'bg-rose-300/70',
    'bg-violet-300/70',
    'bg-lime-300/70',
  ];
  const board = (
    <div className="flex flex-wrap items-start gap-4">
      <div
        ref={boardRef}
        dir="ltr"
        role="grid"
        aria-label={t('logic.kind.numsearch')}
        onKeyDown={onKey}
        className="inline-grid w-fit border border-ink font-mono"
        style={{ gridTemplateColumns: `repeat(${n}, ${size})` }}
        data-testid="numsearch-grid"
      >
        {p.grid.flatMap((row, r) =>
          row.split('').map((d, c) => {
            const i = r * n + c;
            const k = owner.get(r * 1000 + c);
            return (
              <div
                key={i}
                data-cell={i}
                role="gridcell"
                tabIndex={i === cursor ? 0 : -1}
                aria-selected={i === start}
                aria-label={`${t('sudoku.cell', { r: r + 1, c: c + 1 })}: ${d}`}
                onClick={() => choose(i)}
                onFocus={() => setCursor(i)}
                className={`focus-ring flex cursor-pointer select-none items-center justify-center tabular-nums ${
                  k !== undefined ? `${COLORS[k % COLORS.length]} text-ink` : 'bg-surface'
                } ${i === start ? 'ring-2 ring-accent ring-inset' : ''} ${i === hintAt ? 'outline outline-2 -outline-offset-2 outline-amber-600' : ''} ${i === cursor ? 'underline' : ''}`}
                style={{ height: size, fontSize: `calc(${size} * 0.5)` }}
              >
                {d}
              </div>
            );
          }),
        )}
      </div>
      <ul className="flex flex-col gap-1 text-sm" data-testid="numsearch-list">
        {p.targets.map((x, k) => {
          const got = found.includes(k) || revealed;
          return (
            <li key={k} className={got ? 'text-sub line-through' : ''}>
              <MathTex tex={x.tex === x.digits || !got ? x.tex : `${x.tex} = ${x.digits}`} />
            </li>
          );
        })}
      </ul>
    </div>
  );
  return (
    <GameFrame
      kind="numsearch"
      id={p.id}
      board={board}
      ms={() => clock.ms()}
      saveState={saveState}
      locked={locked}
      onHint={hint}
      onReveal={reveal}
      onRestart={restart}
      status={
        <span>
          {revealed
            ? t('logic.revealedNote')
            : done
              ? t('logic.solved')
              : `${t('logic.progress', { n: found.length, total })} · ${t(`logic.ns.dirs.${p.dirs}`)}${start !== null ? ` · ${t('logic.ns.end')}` : miss ? ` · ${t('logic.ns.miss')}` : ''}`}
        </span>
      }
    />
  );
}

// ---------------------------------------------------------------- sliding tiles

export function SlidingPlay({
  p,
  resume,
}: {
  p: SlidingPuzzle;
  resume?: PuzzleResume<SlidingPuzzle, SlidingState> | null;
}) {
  const t = useT();
  const ref = useMemo(() => logicRef(p), [p]);
  const n = p.n;
  const total = n * n - 1;
  const [saved] = useState(() => resume ?? null);
  const {
    update: record,
    clock,
    saveState,
  } = usePuzzleSession<SlidingState>('sliding', ref, total, t.lang, saved?.session, p);
  const [board, setBoard] = useState(() => saved?.state.board.slice() ?? p.start.slice());
  const [moves, setMoves] = useState(() => saved?.state.moves ?? 0);
  const [hints, setHints] = useState(() => saved?.state.hints ?? 0);
  const [hintTile, setHintTile] = useState<number | null>(null);
  const [noHint, setNoHint] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const done = isGoal(board);
  const locked = done || revealed;
  const inPlace = (b: number[]) => b.filter((v, i) => v !== 0 && v === i + 1).length;
  const save = (b: number[], h: number, rev: boolean, m = moves) =>
    record(
      { correct: inPlace(b), completed: isGoal(b) && !rev, hints: h, revealed: rev, progress: b.join(',') },
      isGoal(b) || rev,
      { board: b, moves: m, hints: h },
    );
  const move = (tile: number) => {
    if (locked) return;
    const next = slide(board, n, tile);
    if (!next) return;
    setBoard(next);
    setMoves(moves + 1);
    setHintTile(null);
    setNoHint(false);
    save(next, hints, false, moves + 1);
  };
  const onKey = (e: KeyboardEvent) => {
    const z = board.indexOf(0);
    const r = Math.floor(z / n);
    const c = z % n;
    // an arrow moves the tile that can slide in that direction into the space
    const from =
      e.key === 'ArrowUp' && r < n - 1
        ? z + n
        : e.key === 'ArrowDown' && r > 0
          ? z - n
          : e.key === 'ArrowLeft' && c < n - 1
            ? z + 1
            : e.key === 'ArrowRight' && c > 0
              ? z - 1
              : -1;
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    if (from >= 0) move(board[from]);
  };
  const hint = () => {
    const m = bestMove(board, n);
    setHints(hints + 1);
    setHintTile(m);
    setNoHint(m === null);
    save(board, hints + 1, false);
  };
  const reveal = () => {
    setRevealed(true);
    setBoard(goalOf(n));
    save(goalOf(n), hints, true);
  };
  const restart = () => {
    setBoard(p.start.slice());
    setMoves(0);
    setHintTile(null);
    setNoHint(false);
    if (!locked) save(p.start.slice(), hints, false, 0);
    setRevealed(false);
  };
  const size = cellSize(n, 4);
  const can = new Set(movable(board, n));
  const view = (
    <div
      dir="ltr"
      tabIndex={0}
      onKeyDown={onKey}
      aria-label={t('logic.sl.board')}
      className="focus-ring inline-grid w-fit gap-1 rounded-md border border-ink bg-muted p-1"
      style={{ gridTemplateColumns: `repeat(${n}, ${size})` }}
      data-testid="sliding-board"
    >
      {board.map((v, i) =>
        v === 0 ? (
          <div key="space" style={{ height: size }} aria-hidden="true" />
        ) : (
          <button
            key={v}
            type="button"
            tabIndex={-1}
            disabled={locked || !can.has(v)}
            onClick={() => move(v)}
            aria-label={t('logic.sl.tile', { n: v })}
            data-tile={v}
            className={`flex items-center justify-center rounded-md border text-xl font-semibold tabular-nums ${
              v === i + 1 ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40' : 'border-control bg-surface'
            } ${v === hintTile ? 'ring-4 ring-amber-500' : ''} ${can.has(v) && !locked ? 'cursor-pointer' : ''}`}
            style={{ height: size }}
          >
            {v}
          </button>
        ),
      )}
    </div>
  );
  return (
    <GameFrame
      kind="sliding"
      id={p.id}
      board={view}
      ms={() => clock.ms()}
      saveState={saveState}
      locked={locked}
      onHint={hint}
      onReveal={reveal}
      onRestart={restart}
      status={
        <span data-testid="sliding-moves">
          {revealed
            ? t('logic.revealedNote')
            : done
              ? t('logic.solved')
              : t('logic.progress', { n: inPlace(board), total })}
          {' · '}
          {t('logic.sl.moves', { n: moves })}
          {' · '}
          {p.optimalExact ? t('logic.sl.optimal', { n: p.optimal }) : t('logic.sl.known', { n: p.optimal })}
          {noHint && ` · ${t('logic.sl.noHint')}`}
        </span>
      }
    />
  );
}

// ---------------------------------------------------------------- memory pairs

export function MemoryPlay({
  p,
  resume,
}: {
  p: MemoryPuzzle;
  resume?: PuzzleResume<MemoryPuzzle, MemoryState> | null;
}) {
  const t = useT();
  const ref = useMemo(() => logicRef(p), [p]);
  const total = p.cards.length / 2;
  const [saved] = useState(() => resume ?? null);
  const {
    update: record,
    clock,
    saveState,
  } = usePuzzleSession<MemoryState>('memory', ref, total, t.lang, saved?.session, p);
  // a resumed table shows only the matched pairs: a card that was turned over when the puzzle was left is face down
  // again (an interrupted turn is not restored, and the cards are never shuffled)
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>(() => saved?.state.matched.slice() ?? []);
  const [moves, setMoves] = useState(() => saved?.state.moves ?? 0);
  const [hints, setHints] = useState(() => saved?.state.hints ?? 0);
  const [peek, setPeek] = useState<number[]>([]);
  const [revealed, setRevealed] = useState(false);
  const pairs = matched.length / 2;
  const done = pairs === total;
  const locked = done || revealed;
  const save = (m: number[], h: number, rev: boolean, mv = moves) =>
    record(
      {
        correct: m.length / 2,
        completed: m.length / 2 === total && !rev,
        hints: h,
        revealed: rev,
        progress: m.join(','),
      },
      m.length / 2 === total || rev,
      { matched: m, moves: mv, hints: h },
    );
  // a mismatched pair turns back after a moment (or at the next turn)
  useEffect(() => {
    if (open.length !== 2) return;
    const id = window.setTimeout(() => setOpen([]), 1400);
    return () => window.clearTimeout(id);
  }, [open]);
  useEffect(() => {
    if (!peek.length) return;
    const id = window.setTimeout(() => setPeek([]), 1400);
    return () => window.clearTimeout(id);
  }, [peek]);
  const turn = (i: number) => {
    if (locked || matched.includes(i) || open.includes(i)) return;
    const now = open.length === 2 ? [] : open;
    if (now.length === 0) return setOpen([i]);
    const a = now[0];
    setMoves(moves + 1);
    if (p.partner[a] === i) {
      const m = [...matched, a, i];
      setMatched(m);
      setOpen([]);
      save(m, hints, false, moves + 1);
    } else {
      setOpen([a, i]);
      save(matched, hints, false, moves + 1);
    }
  };
  const hint = () => {
    const first = open.length === 1 ? open[0] : p.cards.findIndex((_, i) => !matched.includes(i));
    if (first < 0) return;
    setPeek([first, p.partner[first]]);
    setHints(hints + 1);
    save(matched, hints + 1, false);
  };
  const reveal = () => {
    setRevealed(true);
    save(matched, hints, true);
  };
  const restart = () => {
    setOpen([]);
    setMatched([]);
    setMoves(0);
    setPeek([]);
    if (!locked) save([], hints, false, 0);
    setRevealed(false);
  };
  const view = (
    <div
      className="grid gap-2"
      // as many columns as fit (at most the puzzle's own), so a phone shows four cards a row without scrolling
      style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(4.25rem, 1fr))', width: `min(100%, ${p.cols * 7}rem)` }}
      data-testid="memory-board"
    >
      {p.cards.map((card, i) => {
        const up = revealed || matched.includes(i) || open.includes(i) || peek.includes(i);
        return (
          <button
            key={i}
            type="button"
            onClick={() => turn(i)}
            aria-label={up ? undefined : t('logic.mem.card', { n: i + 1 })}
            aria-pressed={up}
            data-card={i}
            className={`focus-ring flex h-16 items-center justify-center rounded-md border text-base ${
              matched.includes(i)
                ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40'
                : peek.includes(i)
                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40'
                  : up
                    ? 'border-accent bg-surface'
                    : 'border-control bg-muted'
            }`}
          >
            {up ? (
              <MathTex tex={card.tex} />
            ) : (
              <span aria-hidden="true" className="text-sub">
                ?
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
  return (
    <GameFrame
      kind="memory"
      id={p.id}
      board={view}
      ms={() => clock.ms()}
      saveState={saveState}
      locked={locked}
      onHint={hint}
      onReveal={reveal}
      onRestart={restart}
      status={
        <span data-testid="memory-moves">
          {revealed ? t('logic.revealedNote') : done ? t('logic.solved') : t('logic.mem.pairs', { n: pairs, total })}
          {' · '}
          {t('logic.mem.turns', { n: moves })}
        </span>
      }
    />
  );
}
