// Algevia 4.0 Release U (F01): a puzzle board in a lesson (src/learn/board.ts), as a real table, so that a screen reader
// reads it row by row. It keeps the reading direction of the puzzle itself, in both interface languages.
import { Suspense } from 'react';
import type { Board, Sign } from '../../learn/board.ts';
import { key } from '../../learn/board.ts';
import { useT } from '../kit.tsx';
import { later } from '../later.ts';

const ChessView = later(() => import('./ChessView.tsx'));

const SIGN: Record<Sign, string> = { '<': 'M8 1 2 5l6 4', '>': 'M2 1l6 4-6 4', '^': 'M1 8 5 2l4 6', v: 'M1 2l4 6 4-6' };
/** a sign on the line between two cells; its point faces the smaller number */
function SignMark({ s, className }: { s: Sign; className: string }) {
  return (
    <span className={`absolute z-10 bg-surface p-0.5 ${className}`}>
      <span className="sr-only">{s === '^' ? '<' : s === 'v' ? '>' : s}</span>
      <svg viewBox="0 0 10 10" className="block h-2.5 w-2.5" aria-hidden>
        <path
          d={SIGN[s]}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

export function BoardView({ b, label }: { b: Board; label?: string }) {
  return b.chess ? (
    <Suspense fallback={<div className="h-[18.2rem] sm:h-[23.2rem]" />}>
      <ChessView b={b} label={label} />
    </Suspense>
  ) : (
    <TableView b={b} label={label} />
  );
}

function TableView({ b, label }: { b: Board; label?: string }) {
  const t = useT();
  const h = b.cells.length;
  const w = b.cells[0].length;
  const long = Math.max(...b.cells.flat().map((x) => (x[0] === ':' ? 1 : x.length)));
  // up to ten columns with their headings or clues fit a phone 360 units wide
  const cell =
    w > 9
      ? 'h-[1.55rem] w-[1.55rem] min-w-[1.55rem]'
      : w > (b.left ? 6 : 8)
        ? 'h-[1.8rem] w-[1.8rem] min-w-[1.8rem]'
        : 'h-9 w-9 min-w-9';
  const size =
    long > 5
      ? 'min-w-16 h-9 px-1.5'
      : long > 3
        ? `h-10 ${w > 6 ? 'min-w-9 text-sm sm:min-w-12 sm:text-base' : 'min-w-12'}`
        : `${cell} sm:h-10 sm:w-10`;
  const head = 'px-1.5 text-center text-xs font-normal text-sub';
  const rowHead = !!b.left || b.axes;
  // equations: the signs are part of the board, not cells to fill
  const sums = b.cells.some((r) => r.includes('='));
  const say = (x: string) =>
    x === ''
      ? t('learn.board.empty')
      : x === '#'
        ? t('learn.board.blocked')
        : x[0] === ':'
          ? t('learn.board.notes', { list: [...x.slice(1)].join(' ') })
          : null;
  return (
    // the outer box places the board on the side of the page's language; the inner one scrolls in the board's own direction,
    // so that a board too wide for the screen shows its first column and row headings first
    <div className="flex">
      <div
        dir={b.dir}
        className="min-w-0 max-w-full overflow-x-auto"
        tabIndex={0}
        role="group"
        aria-label={label ?? t('learn.board')}
      >
        <table dir={b.dir} className="w-auto border-separate border-spacing-0" data-testid="board">
          {(b.top || b.axes) && (
            <thead>
              <tr>
                {rowHead && <td />}
                {b.cells[0].map((_, c) => (
                  <th key={c} scope="col" className={`${head} pb-1 align-bottom`}>
                    {b.top ? (
                      <span className="flex flex-col leading-tight text-ink">
                        {b.top[c].split(/\s+/).map((x, i) => (
                          <span key={i}>{x}</span>
                        ))}
                      </span>
                    ) : (
                      c + 1
                    )}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {b.cells.map((row, r) => (
              <tr key={r}>
                {rowHead && (
                  <th scope="row" className={`${head} whitespace-nowrap text-end ${b.left ? 'text-ink' : ''}`}>
                    {b.left ? <bdi dir="ltr">{b.left[r]}</bdi> : r + 1}
                  </th>
                )}
                {row.map((x, c) => {
                  const k = key(r, c);
                  const clue = x.includes('\\') ? x.split('\\') : null;
                  const note = say(x);
                  const end = b.signEnd.get(k);
                  const below = b.signBelow.get(k);
                  const lines = [
                    r === 0 ? 'border-t-2 border-t-ink' : '',
                    c === 0 ? 'border-s-2 border-s-ink' : '',
                    c + 1 === w || b.thickEnd[r][c] ? 'border-e-2 border-e-ink' : 'border-e border-e-control',
                    r + 1 === h || b.thickBelow[r][c] ? 'border-b-2 border-b-ink' : 'border-b border-b-control',
                  ].join(' ');
                  const look =
                    x === '#'
                      ? 'bg-sub'
                      : clue
                        ? 'bg-muted text-xs'
                        : b.mark.has(k)
                          ? 'bg-info-soft font-semibold text-ink'
                          : sums && /^[+−×÷=]$/.test(x)
                            ? 'bg-muted text-sub'
                            : 'bg-surface text-ink';
                  return (
                    <td
                      key={c}
                      className={`relative p-0 text-center align-middle ${size} ${lines} ${look}`}
                      data-mark={b.mark.has(k) || undefined}
                    >
                      {b.corner.has(k) && (
                        <bdi dir="ltr" className="absolute start-0.5 top-0 text-[10px] leading-tight text-sub">
                          {b.corner.get(k)}
                        </bdi>
                      )}
                      {note && <span className="sr-only">{note}</span>}
                      {clue ? (
                        <span className="flex flex-col leading-tight" dir="ltr">
                          <span className="self-end pe-1">{clue[1] && `${clue[1]} →`}</span>
                          <span className="self-start ps-1">{clue[0] && `${clue[0]} ↓`}</span>
                        </span>
                      ) : x[0] === ':' ? (
                        <span aria-hidden className="block px-0.5 text-[10px] leading-tight text-sub" dir="ltr">
                          {[...x.slice(1)].join(' ')}
                        </span>
                      ) : note ? null : (
                        <bdi>{x}</bdi>
                      )}
                      {end && <SignMark s={end} className="right-0 top-1/2 -translate-y-1/2 translate-x-1/2" />}
                      {below && <SignMark s={below} className="bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2" />}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
