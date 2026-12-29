import type { SudokuPuzzle } from '../engines/puzzles/sudoku.ts';
import { BOX } from '../engines/puzzles/sudoku.ts';
import type { Crossword } from '../engines/puzzles/crossword.ts';
import { useT } from './kit.tsx';

export function SudokuGrid({ p, showSolution, cell = 2.1 }: { p: SudokuPuzzle; showSolution: boolean; cell?: number }) {
  const N = p.size;
  const [br, bc] = BOX[N];
  return (
    <div
      dir="ltr"
      role="grid"
      aria-label={`Sudoku ${p.id}`}
      className="inline-grid border-2 border-ink"
      style={{ gridTemplateColumns: `repeat(${N}, ${cell}rem)` }}
      data-testid="sudoku-grid"
    >
      {p.puzzle.map((v, i) => {
        const r = Math.floor(i / N);
        const c = i % N;
        const thickR = (c + 1) % bc === 0 && c < N - 1;
        const thickB = (r + 1) % br === 0 && r < N - 1;
        const val = v || (showSolution ? p.solution[i] : 0);
        return (
          <div
            key={i}
            role="gridcell"
            className={`flex items-center justify-center border-line ${thickR ? 'border-e-2 border-e-ink' : 'border-e'} ${thickB ? 'border-b-2 border-b-ink' : 'border-b'} ${v ? 'font-bold' : 'text-accent'}`}
            style={{ height: `${cell}rem`, fontSize: `${cell * 0.5}rem` }}
          >
            {val || ''}
          </div>
        );
      })}
    </div>
  );
}

/** The side of a crossword cell: smaller on a narrow screen, never below 24 px; a wider board scrolls in its own frame. */
export const crosswordCell = (cols: number, rem = 2.2) =>
  `min(${rem}rem, max(1.5rem, calc((100vw - 4.5rem) / ${cols})))`;

export function CrosswordView({
  cw,
  showSolution,
  cell = 2.2,
  gridHidden = false,
}: {
  cw: Crossword;
  showSolution: boolean;
  cell?: number;
  /** the clues only (the grid is being played above) */
  gridHidden?: boolean;
}) {
  const t = useT();
  const dir = cw.language === 'ar' ? 'rtl' : 'ltr';
  const side = crosswordCell(cw.cols, cell);
  return (
    <div className="flex min-w-0 flex-col gap-4 lg:flex-row" lang={cw.language} dir={dir}>
      {!gridHidden && (
        <div className="max-w-full self-start overflow-x-auto">
          <div
            role="grid"
            aria-label={cw.id}
            dir={dir}
            className="inline-grid border border-ink"
            style={{ gridTemplateColumns: `repeat(${cw.cols}, ${side})` }}
            data-testid="crossword-grid"
          >
            {cw.grid.flatMap((row, r) =>
              row.map((ch, c) => (
                <div
                  key={`${r}-${c}`}
                  role="gridcell"
                  className={`relative border border-line ${ch === null ? 'bg-ink' : 'bg-surface'}`}
                  style={{ height: side }}
                >
                  {cw.numbers[r][c] !== null && (
                    <span className="absolute start-0.5 top-0 text-[0.6rem] leading-none text-sub" dir="ltr">
                      {cw.numbers[r][c]}
                    </span>
                  )}
                  {ch !== null && showSolution && (
                    <span className="flex h-full items-center justify-center text-lg font-semibold">{ch}</span>
                  )}
                </div>
              )),
            )}
          </div>
        </div>
      )}
      <div className="grid flex-1 gap-4 sm:grid-cols-2">
        {(['across', 'down'] as const).map((k) => (
          <div key={k}>
            <h3 className="mb-1 font-semibold">{t(k === 'across' ? 'cw.across' : 'cw.down')}</h3>
            <ol className="flex flex-col gap-1 text-sm">
              {cw[k].map((c) => (
                <li key={c.number} className="flex gap-1.5">
                  <span className="min-w-6 font-semibold" dir="ltr">
                    {c.number}.
                  </span>
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    {c.clue}{' '}
                    <span className="text-sub" dir="ltr">
                      ({c.length}
                      {c.words > 1 ? ` · ${c.words}` : ''})
                    </span>
                    {showSolution && <span className="ms-1 font-medium text-accent">— {c.answer}</span>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </div>
  );
}
