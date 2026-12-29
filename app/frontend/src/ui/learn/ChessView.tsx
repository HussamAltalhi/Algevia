// Algevia 4.0 Release Y (F01, F02): a chess position in a lesson (board with `chess: true`, src/learn/board.ts), as a real
// table with the names of the ranks and files. Loaded only by a lesson that shows one. White stands below, as in every
// diagram; the board is never mirrored in Arabic.
import '../../i18n/puzzles.strings.ts';
import { key, type Board } from '../../learn/board.ts';
import { useT } from '../kit.tsx';
import { Piece } from '../logic/Piece.tsx';

export default function ChessView({ b, label }: { b: Board; label?: string }) {
  const t = useT();
  const head = 'px-1 text-center text-xs font-normal text-sub';
  return (
    <div className="flex">
      <table
        dir="ltr"
        className="border-separate border-spacing-0"
        aria-label={label ?? t('chess.board')}
        data-testid="board"
      >
        <tbody>
          {b.cells.map((row, r) => (
            <tr key={r}>
              <th scope="row" className={head}>
                {8 - r}
              </th>
              {row.map((x, c) => {
                const type = 'PNBRQK'.indexOf(x.toUpperCase()) + 1;
                const white = x === x.toUpperCase();
                const marked = b.mark.has(key(r, c));
                return (
                  <td
                    key={c}
                    data-mark={marked || undefined}
                    className={`relative h-[2.1rem] w-[2.1rem] min-w-[2.1rem] p-0 sm:h-11 sm:w-11 ${
                      (r + c) % 2 ? 'bg-[rgb(var(--chess-dark))]' : 'bg-[rgb(var(--chess-light))]'
                    } ${r === 0 ? 'border-t border-t-ink' : ''} ${r === 7 ? 'border-b border-b-ink' : ''} ${
                      c === 0 ? 'border-s border-s-ink' : ''
                    } ${c === 7 ? 'border-e border-e-ink' : ''}`}
                  >
                    {marked && (
                      <span className="absolute inset-0 bg-[rgb(var(--chess-moved)/0.5)]" aria-hidden="true" />
                    )}
                    <span className="sr-only">
                      {x
                        ? `${t(white ? 'chess.white' : 'chess.black')} ${t(`chess.p${type}`)}`
                        : t('learn.board.empty')}
                    </span>
                    {x && <Piece v={white ? type : -type} className="absolute inset-[4%] h-[92%] w-[92%]" />}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td />
            {[...'abcdefgh'].map((f) => (
              <th key={f} scope="col" className={`${head} pt-0.5`}>
                {f}
              </th>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
