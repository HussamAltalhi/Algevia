// The frame shared by the puzzles with their own player (Release L games, Release Y puzzles): the board, a status line
// with the active time and the state of the last save, the staged hint, and the buttons hint, solution, restart.
import type { ReactNode } from 'react';
import { Eye, Lightbulb, RotateCcw } from 'lucide-react';
import { Btn, useT } from '../kit.tsx';
import { SaveNote, type SaveState } from '../play.tsx';
import { Clock } from './shared.tsx';

export function GameFrame({
  kind,
  id,
  board,
  status,
  ms,
  saveState,
  locked,
  noHint,
  hintText,
  onHint,
  onReveal,
  onRestart,
  extra,
}: {
  kind: string;
  id: string;
  board: ReactNode;
  status: ReactNode;
  ms: () => number;
  saveState: SaveState;
  locked: boolean;
  /** everything a hint can say here has been said */
  noHint?: boolean;
  /** what the current hint says, stage by stage */
  hintText?: ReactNode;
  /** absent: this puzzle has no hint */
  onHint?: () => void;
  onReveal: () => void;
  onRestart: () => void;
  extra?: ReactNode;
}) {
  const t = useT();
  return (
    <div className="flex flex-col gap-3" data-testid="logic-play" data-kind={kind}>
      <div
        aria-label={`${t(`logic.kind.${kind}`)} ${id}`}
        role="group"
        className="w-full max-w-full overflow-x-auto p-1"
      >
        {board}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm" role="status" data-testid="logic-status">
        {status}
        <Clock ms={ms} />
        <SaveNote state={saveState} />
      </div>
      {hintText && <HintBox>{hintText}</HintBox>}
      <div className="flex flex-wrap gap-2">
        {extra}
        {onHint && (
          <Btn onClick={onHint} disabled={locked || noHint} data-testid="logic-hint">
            <Lightbulb size={14} /> {t('logic.hint')}
          </Btn>
        )}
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

/** The text of a staged hint (where to look, why, the value), announced politely. */
export function HintBox({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      data-testid="logic-hint-text"
      className="flex max-w-prose items-start gap-2 rounded-md border border-line bg-muted px-3 py-2 text-sm"
    >
      <Lightbulb size={16} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
