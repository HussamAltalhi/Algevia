// The solution of a custom puzzle, drawn once for looking at (F08): the board, or the words where there is no board.
import type { CustomKind, CustomPuzzle } from '../../engines/custom.ts';
import type { AnagramPuzzle } from '../../engines/logic/anagram.ts';
import type { CryptarithmPuzzle } from '../../engines/logic/cryptarithm.ts';
import type { CryptogramPuzzle } from '../../engines/logic/cryptogram.ts';
import type { FutoshikiPuzzle } from '../../engines/logic/futoshiki.ts';
import type { NonogramPuzzle } from '../../engines/logic/nonogram.ts';
import type { Crossword } from '../../engines/puzzles/crossword.ts';
import type { SudokuPuzzle } from '../../engines/puzzles/sudoku.ts';
import { wordCells, type WordSearch } from '../../engines/puzzles/wordsearch.ts';
import { useT } from '../kit.tsx';

type Cell = { s: string; on?: boolean; off?: boolean; strong?: boolean };
/** The board of a solution as rows of cells, or null. */
function boardOf(kind: CustomKind, puzzle: CustomPuzzle): { cols: number; cells: Cell[]; rtl?: boolean } | null {
  if (kind === 'sudoku') {
    const p = puzzle as SudokuPuzzle;
    return { cols: p.size, cells: p.solution.map((v, i) => ({ s: String(v), strong: !!p.puzzle[i] })) };
  }
  if (kind === 'futoshiki') {
    const p = puzzle as FutoshikiPuzzle;
    return { cols: p.n, cells: p.solution.map((v, i) => ({ s: String(v), strong: !!p.givens[i] })) };
  }
  if (kind === 'nonogram') {
    const p = puzzle as NonogramPuzzle;
    return { cols: p.n, cells: p.solution.map((v) => ({ s: '', on: v === 1 })) };
  }
  if (kind === 'crossword') {
    const p = puzzle as Crossword;
    return {
      cols: p.cols,
      rtl: p.language === 'ar',
      cells: p.grid.flat().map((c) => ({ s: c ?? '', off: c === null })),
    };
  }
  if (kind === 'wordsearch') {
    const p = puzzle as WordSearch;
    const used = new Set(p.words.flatMap((w) => wordCells(w).map(([r, c]) => r * p.size + c)));
    return {
      cols: p.size,
      rtl: p.language === 'ar',
      cells: p.grid.flat().map((c, i) => ({ s: c, strong: used.has(i) })),
    };
  }
  return null;
}

export function Preview({ kind, puzzle }: { kind: CustomKind; puzzle: CustomPuzzle }) {
  const t = useT();
  const board = boardOf(kind, puzzle);
  if (board) {
    const size = `min(1.9rem, calc((100vw - 5rem) / ${board.cols}))`;
    const rows = Array.from({ length: board.cells.length / board.cols }, (_, r) =>
      board.cells.slice(r * board.cols, (r + 1) * board.cols),
    );
    return (
      <div className="max-w-full overflow-x-auto" data-testid="editor-preview">
        <table dir={board.rtl ? 'rtl' : 'ltr'} aria-label={t('ed.solution')} className="border-collapse">
          <tbody>
            {rows.map((row, r) => (
              <tr key={r}>
                {row.map((c, k) => (
                  <td
                    key={k}
                    style={{ width: size, height: size }}
                    className={`text-center text-sm leading-none ${
                      c.off
                        ? ''
                        : `border border-control ${c.on ? 'bg-ink' : c.strong ? 'bg-muted font-bold' : 'bg-surface'}`
                    }`}
                  >
                    {c.on ? <span className="sr-only">{t('ed.shaded')}</span> : c.s}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (kind === 'cryptarithm') {
    const p = puzzle as CryptarithmPuzzle;
    const n = (term: number[]) => term.map((l) => p.solution[l]).join('');
    return (
      <div dir="ltr" className="text-sm" data-testid="editor-preview">
        <p className="code">{`${p.terms
          .slice(0, -1)
          .map(n)
          .join(p.op === '+' ? ' + ' : ' − ')} = ${n(p.terms.at(-1)!)}`}</p>
        <p className="code">{p.solution.map((d, i) => `${p.letters?.[i] ?? ''}=${d}`).join('  ')}</p>
      </div>
    );
  }
  if (kind === 'cryptogram') {
    const p = puzzle as CryptogramPuzzle;
    return (
      <p className="text-sm" lang={p.language} dir={p.language === 'ar' ? 'rtl' : 'ltr'} data-testid="editor-preview">
        {p.text}
      </p>
    );
  }
  const p = puzzle as AnagramPuzzle;
  return (
    <ul className="text-sm" data-testid="editor-preview" lang={p.language} dir={p.language === 'ar' ? 'rtl' : 'ltr'}>
      {p.words.map((w) => (
        <li key={w.answer}>
          <bdi>{[...w.letters].join(' ')}</bdi> → <bdi className="font-semibold">{w.word}</bdi>
        </li>
      ))}
    </ul>
  );
}
