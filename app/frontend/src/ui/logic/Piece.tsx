// Algevia 4.0 Release Y (F02): one chess piece as a drawing, for the board that is played and for the boards in lessons.
import { PIECE_BOX, PIECE_PATHS } from '../../engines/logic/chess-pieces.ts';

/** `v`: 1 pawn … 6 king; positive is white, negative black */
export function Piece({ v, className = '' }: { v: number; className?: string }) {
  return (
    <svg viewBox={`0 0 ${PIECE_BOX} ${PIECE_BOX}`} className={className} aria-hidden="true">
      <path
        d={PIECE_PATHS[Math.abs(v)]}
        fill={`rgb(var(--chess-${v > 0 ? 'paper' : 'ink'}))`}
        stroke={`rgb(var(--chess-${v > 0 ? 'ink' : 'paper'}))`}
        strokeWidth={v > 0 ? 1.6 : 1.2}
        strokeLinejoin="round"
        style={{ paintOrder: 'stroke' }}
      />
    </svg>
  );
}
