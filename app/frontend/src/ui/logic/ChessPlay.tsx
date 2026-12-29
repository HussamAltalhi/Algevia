// Algevia 4.0 Release Y (F02, D-88): playing a chess puzzle. The player moves by pointer, with the keyboard, or by typing
// the move (Qh5, e8=Q, d1h5). Only legal moves are possible; whether a legal move solves the task is decided by search in
// a worker (workers/chess.worker.ts). A wrong try is taken back together with the reply that refutes it. The opponent
// answers with the longest defence. The solution is explained from the board (engines/logic/chess-explain.ts).
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  inCheck,
  kingSquare,
  legalMoves,
  moveOf,
  parseFen,
  play,
  san,
  numberedLine,
  positionAfter,
  sanLine,
  squareName,
  toFen,
  typedMoves,
  uci,
  type Move,
} from '../../engines/logic/chess-board.ts';
import type { ChessExplanation } from '../../engines/logic/chess-explain.ts';
import type { ChessVerdict } from '../../engines/logic/chess-judge.ts';
import { ownMoves, type ChessPuzzle } from '../../engines/logic/chess.ts';
import { tacticOf } from '../../engines/logic/chess-solve.ts';
import type { ChessState, PuzzleResume } from '../../learning/puzzleplay.ts';
import type { ChessRequest } from '../../workers/chess.worker.ts';
import { Btn, useT } from '../kit.tsx';
import { usePuzzleSession } from '../play.tsx';
import { GameFrame } from './frame.tsx';
import { Piece } from './Piece.tsx';
import { logicRef } from './shared.tsx';

type T = ReturnType<typeof useT>;
type WithoutN<R> = R extends { n: number } ? Omit<R, 'n'> : never;

interface Waiting {
  yes: (r: unknown) => void;
  no: (e: Error) => void;
}
/** One worker for the open puzzle; its answers are matched by number. `stop` ends the search that is running. When the
 *  worker cannot be loaded or breaks off, what waits for it fails, and the next request starts a new one. */
function useChessWorker() {
  const ref = useRef<{ w: Worker; n: number; wait: Map<number, Waiting> } | null>(null);
  const stop = useCallback(() => {
    ref.current?.w.terminate();
    ref.current = null;
  }, []);
  useEffect(() => stop, [stop]);
  const ask = useCallback(
    <R,>(req: WithoutN<ChessRequest>): Promise<R> => {
      if (!ref.current) {
        const w = new Worker(new URL('../../workers/chess.worker.ts', import.meta.url), { type: 'module' });
        const wait = new Map<number, Waiting>();
        w.onmessage = (ev: MessageEvent<{ n: number; result: unknown }>) => {
          wait.get(ev.data.n)?.yes(ev.data.result);
          wait.delete(ev.data.n);
        };
        w.onerror = () => {
          if (ref.current?.w === w) stop();
          for (const x of wait.values()) x.no(new Error('the chess worker does not answer'));
          wait.clear();
        };
        ref.current = { w, n: 0, wait };
      }
      const s = ref.current;
      const n = ++s.n;
      return new Promise<R>((yes, no) => {
        s.wait.set(n, { yes: (r) => yes(r as R), no });
        s.w.postMessage({ ...req, n });
      });
    },
    [stop],
  );
  return { ask, stop };
}

const pieceName = (t: T, v: number) => t(`chess.p${Math.abs(v)}`);

export function ChessPlay({ p, resume }: { p: ChessPuzzle; resume?: PuzzleResume<ChessPuzzle, ChessState> | null }) {
  const t = useT();
  const ref = useMemo(() => logicRef(p), [p]);
  const total = ownMoves(p);
  const {
    update: record,
    clock,
    saveState,
  } = usePuzzleSession<ChessState>('chess', ref, total, t.lang, resume?.session, p);
  const { ask, stop } = useChessWorker();
  const [moves, setMoves] = useState<string[]>(() => resume?.state.moves.slice() ?? []);
  const [tries, setTries] = useState(resume?.state.tries ?? 0);
  /** own moves (0, 1, …) found only after a wrong try or a hint that showed the move; they stay so after a restart
   *  within the same attempt */
  const [missed, setMissed] = useState<number[]>(() => resume?.state.missed.slice() ?? []);
  const [hints, setHints] = useState(resume?.state.hints ?? 0);
  const [stage, setStage] = useState(0);
  const [from, setFrom] = useState<number | null>(null);
  const [promo, setPromo] = useState<Move[] | null>(null);
  const [cursor, setCursor] = useState(() => kingSquare(parseFen(p.fen), parseFen(p.fen).turn));
  /** the move that is being judged; it stands on the board meanwhile */
  const [pending, setPending] = useState<Move | null>(null);
  const [searching, setSearching] = useState(false);
  const busy = searching || !!pending;
  /** counts what was asked for: an answer that comes after a restart belongs to nothing */
  const run = useRef(0);
  const [text, setText] = useState('');
  const [note, setNote] = useState<{
    kind: 'wrong' | 'right' | 'illegal' | 'unclear' | 'failed';
    move: string;
    reply: string;
  } | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [why, setWhy] = useState<ChessExplanation | 'failed' | null>(null);
  const start = useMemo(() => parseFen(p.fen), [p]);
  const pos = useMemo(() => positionAfter(p.fen, moves) ?? start, [p, moves, start]);
  const own = Math.ceil(moves.length / 2); // own moves made (the opponent answers at once)
  const solved = p.goal === 'mate' ? moves.length > 0 && legalMoves(pos).length === 0 : moves.length > 0;
  const locked = solved || revealed;
  const side = start.turn;
  const legal = useMemo(() => (locked ? [] : legalMoves(pos)), [pos, locked]);

  const save = (m: string[], tr: number, ms: number[], h: number, done: boolean, rev = false) => {
    const made = Math.ceil(m.length / 2);
    record(
      {
        correct: made - ms.filter((i) => i < made).length,
        completed: done && !rev,
        hints: h,
        revealed: rev,
        progress: m.join(' '),
      },
      done || rev,
      { moves: m, tries: tr, missed: ms, hints: h },
    );
  };
  useEffect(() => {
    if (!locked || why) return;
    let live = true;
    // the explanation follows the moves that were played, when they led to mate, otherwise the main line
    const line = solved && p.goal === 'mate' ? moves : p.line;
    ask<ChessExplanation>({ type: 'explain', puzzle: { fen: p.fen, goal: p.goal, moves: p.moves, line } }).then(
      (x) => live && setWhy(x),
      () => live && setWhy('failed'),
    );
    return () => {
      live = false;
    };
  }, [locked, why, ask, p, moves, solved]);

  const tryMove = async (m: Move) => {
    if (busy || locked) return;
    const mine = ++run.current;
    setFrom(null);
    setPromo(null);
    setText('');
    setNote(null);
    setPending(m);
    const name = san(pos, m);
    let v: ChessVerdict;
    try {
      v = await ask<ChessVerdict>({
        type: 'move',
        fen: fenOf(p.fen, moves),
        move: uci(m),
        goal: p.goal,
        left: total - own,
      });
    } catch {
      if (mine !== run.current) return;
      setPending(null);
      setNote({ kind: 'failed', move: '', reply: '' });
      return;
    }
    if (mine !== run.current) return;
    setPending(null);
    const after = play(pos, m);
    const answer = v.reply ? moveOf(after, v.reply) : null;
    const reply = answer ? san(after, answer) : '';
    if (!v.right) {
      const ms = missed.includes(own) ? missed : [...missed, own];
      setTries(tries + 1);
      setMissed(ms);
      setNote({ kind: 'wrong', move: name, reply });
      save(moves, tries + 1, ms, hints, false);
      return;
    }
    const done = p.goal === 'win' || v.mate;
    const next = [...moves, uci(m), ...(!done && v.reply ? [v.reply] : [])];
    setMoves(next);
    setStage(0);
    setNote({ kind: 'right', move: name, reply: done ? '' : reply });
    save(next, tries, missed, hints, done);
  };
  const choose = (s: number) => {
    if (busy || locked) return;
    setCursor(s);
    if (from !== null) {
      const list = legal.filter((m) => m.from === from && m.to === s);
      if (list.length > 1) return setPromo(list);
      if (list.length === 1) return void tryMove(list[0]);
    }
    setPromo(null);
    setFrom(pos.board[s] * pos.turn > 0 && s !== from ? s : null);
  };
  const submitText = () => {
    const found = typedMoves(pos, text);
    if (!found) return;
    if (found.length === 1) return void tryMove(found[0]);
    // "Bxa4" is a bishop's move and "bxa4" a pawn's; written in another way, or with something left out, several may be
    // meant. The names are given without the signs for check and mate, which would tell the right one.
    const names = found.map((m) => san(pos, m).replace(/[+#]$/, '')).join(' · ');
    setNote({ kind: found.length ? 'unclear' : 'illegal', move: text.trim(), reply: names });
  };
  // ---- hints: which piece → the idea → the move
  const nextMove = (() => {
    if (locked) return null;
    const planned = moves.every((m, i) => p.line[i] === m) ? p.line[moves.length] : null;
    return planned ? moveOf(pos, planned) : null;
  })();
  const [other, setOther] = useState<{ after: string; move: Move } | null>(null);
  const target = nextMove ?? (other?.after === moves.join(' ') ? other.move : null);
  const hint = async () => {
    if (busy || locked || stage === 3) return;
    let m = target;
    if (!m) {
      // the player left the main line by another mating move: ask the worker which move works from here
      const mine = ++run.current;
      setSearching(true);
      const found = await ask<string | null>({ type: 'find', fen: fenOf(p.fen, moves), left: total - own }).catch(
        () => null,
      );
      if (mine !== run.current) return;
      setSearching(false);
      m = found ? moveOf(pos, found) : null;
      if (!m) return setNote({ kind: 'failed', move: '', reply: '' });
      setOther({ after: moves.join(' '), move: m });
    }
    const s = stage + 1;
    const h = hints + 1;
    const ms = s === 3 && !missed.includes(own) ? [...missed, own] : missed;
    setHints(h);
    setStage(s);
    setMissed(ms);
    setNote(null);
    if (s === 1) setFrom(m.from);
    save(moves, tries, ms, h, false);
  };
  const hintText = () => {
    if (!stage || !target || locked) return null;
    const piece = pieceName(t, pos.board[target.from]);
    if (stage === 1) return t('chess.hint1', { p: piece, s: squareName(target.from) });
    const after = play(pos, target);
    if (stage === 2) {
      const tac = p.goal === 'win' ? tacticOf(pos, target) : null;
      if (tac) return t(`chess.idea.${tac.motif}`);
      if (inCheck(after)) return t(total - own === 1 ? 'chess.idea.mate' : 'chess.idea.check');
      return t('chess.idea.quiet');
    }
    return (
      <>
        {t('chess.hint3')} <bdi dir="ltr">{san(pos, target)}</bdi>
      </>
    );
  };
  const reveal = () => {
    setRevealed(true);
    setFrom(null);
    setPromo(null);
    save(moves, tries, missed, hints, false, true);
  };
  const restart = () => {
    run.current++;
    if (busy) stop();
    setPending(null);
    setSearching(false);
    setMoves([]);
    setStage(0);
    setNote(null);
    setFrom(null);
    setPromo(null);
    setWhy(null);
    // an attempt that goes on keeps its wrong tries and hints; after a finished one a new attempt begins
    if (!locked) return save([], tries, missed, hints, false);
    setMissed([]);
    setTries(0);
    setHints(0);
    setRevealed(false);
    clock.reset();
  };
  const boardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = boardRef.current?.querySelector<HTMLElement>(`[data-square="${squareName(cursor)}"]`);
    if (el && boardRef.current?.contains(document.activeElement)) el.focus();
  }, [cursor]);
  const onKey = (e: KeyboardEvent) => {
    const d = side === 1 ? 1 : -1;
    const go = (dr: number, dc: number) => {
      const [r, c] = [(cursor >> 3) + dr * d, (cursor & 7) + dc * d];
      if (r >= 0 && r < 8 && c >= 0 && c < 8) setCursor(r * 8 + c);
    };
    if (e.key === 'ArrowUp') go(-1, 0);
    else if (e.key === 'ArrowDown') go(1, 0);
    else if (e.key === 'ArrowLeft') go(0, -1);
    else if (e.key === 'ArrowRight') go(0, 1);
    else if (e.key === 'Enter' || e.key === ' ') choose(cursor);
    else if (e.key === 'Escape' && (from !== null || promo)) {
      setFrom(null);
      setPromo(null);
    } else return;
    e.preventDefault();
  };
  const shown = revealed ? (positionAfter(p.fen, p.line) ?? pos) : pending ? play(pos, pending) : pos;
  const lastMove = pending ? uci(pending) : (revealed ? p.line : moves).at(-1);
  const targets = new Set(from === null ? [] : legal.filter((m) => m.from === from).map((m) => m.to));
  const order = Array.from({ length: 64 }, (_, i) => (side === 1 ? i : 63 - i));
  const check = inCheck(shown) ? kingSquare(shown, shown.turn) : -1;
  const board = (
    <div className="flex flex-wrap items-start gap-5">
      <div className="flex flex-col gap-1" dir="ltr">
        <div
          ref={boardRef}
          role="grid"
          aria-label={t('chess.board')}
          onKeyDown={onKey}
          data-keys
          className="grid w-[min(26rem,calc(100vw-4.5rem))] grid-cols-8 border border-ink"
          data-testid="chess-board"
        >
          {order.map((s) => {
            const v = shown.board[s];
            const dark = ((s >> 3) + (s & 7)) % 2 === 1;
            const name = squareName(s);
            const col = order.indexOf(s) % 8;
            const row = order.indexOf(s) >> 3;
            const moved = lastMove && (lastMove.slice(0, 2) === name || lastMove.slice(2, 4) === name);
            return (
              <div
                key={s}
                role="gridcell"
                tabIndex={s === cursor ? 0 : -1}
                data-square={name}
                aria-selected={s === from}
                aria-label={`${name}${v ? `, ${t(v > 0 ? 'chess.white' : 'chess.black')} ${pieceName(t, v)}` : ''}${targets.has(s) ? `, ${t('chess.possible')}` : ''}`}
                onClick={() => choose(s)}
                onFocus={() => setCursor(s)}
                className={`focus-ring relative aspect-square select-none ${dark ? 'bg-[rgb(var(--chess-dark))]' : 'bg-[rgb(var(--chess-light))]'} ${
                  s === from ? 'outline outline-[3px] -outline-offset-[3px] outline-accent' : ''
                } ${s === check ? 'outline outline-[3px] -outline-offset-[3px] outline-danger' : ''} ${locked ? '' : 'cursor-pointer'}`}
              >
                {moved && <span className="absolute inset-0 bg-[rgb(var(--chess-moved)/0.45)]" aria-hidden="true" />}
                {v !== 0 && <Piece v={v} className="absolute inset-[4%] h-[92%] w-[92%]" />}
                {targets.has(s) && (
                  <span
                    aria-hidden="true"
                    className={`absolute inset-0 m-auto rounded-full ${v ? 'h-[88%] w-[88%] border-[3px] border-[rgb(var(--chess-ink)/0.6)]' : 'h-1/4 w-1/4 bg-[rgb(var(--chess-ink)/0.55)]'}`}
                  />
                )}
                {col === 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute start-0.5 top-0 text-[0.6rem] font-semibold text-[rgb(var(--chess-ink))]"
                  >
                    {8 - (s >> 3)}
                  </span>
                )}
                {row === 7 && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 end-0.5 text-[0.6rem] font-semibold text-[rgb(var(--chess-ink))]"
                  >
                    {name[0]}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        {promo && (
          <div
            className="flex items-center gap-1"
            role="group"
            aria-label={t('chess.promote')}
            data-testid="chess-promotion"
          >
            <span className="text-sm">{t('chess.promote')}</span>
            {promo.map((m) => (
              <button
                key={m.promo}
                type="button"
                onClick={() => void tryMove(m)}
                aria-label={pieceName(t, m.promo)}
                className="focus-ring h-11 w-11 rounded-md border border-control bg-[rgb(var(--chess-light))]"
              >
                <Piece v={m.promo * pos.turn} />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex min-w-56 max-w-md flex-1 flex-col gap-3">
        <p className="font-semibold" data-testid="chess-task">
          {t(side === 1 ? 'chess.toWhite' : 'chess.toBlack')}{' '}
          {p.goal === 'win' ? t('chess.taskWin') : t(`chess.task${p.moves}`)}
        </p>
        {moves.length > 0 && !revealed && (
          <p className="text-sm">
            {t('chess.played')} <bdi dir="ltr">{numberedLine(p.fen, sanLine(p.fen, moves))}</bdi>
          </p>
        )}
        {!locked && (
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              submitText();
            }}
          >
            <label className="flex flex-col gap-1 text-xs font-semibold text-sub">
              {t('chess.type')}
              <input
                dir="ltr"
                value={text}
                autoComplete="off"
                spellCheck={false}
                maxLength={8}
                placeholder={'Qh5' /* a move is written the same in both languages */}
                onChange={(e) => setText(e.target.value)}
                className="focus-ring h-9 w-28 rounded-md border border-control bg-surface px-2 text-sm font-normal text-ink"
                data-testid="chess-move"
              />
            </label>
            <Btn type="submit" disabled={busy || !text.trim()} data-testid="chess-go">
              {t('chess.go')}
            </Btn>
          </form>
        )}
        <p role="status" className="text-sm empty:hidden" data-testid="chess-note">
          {pending ? (
            <span className="waits" data-testid="chess-judging">
              {t('chess.judging')}
            </span>
          ) : note?.kind === 'failed' ? (
            t('chess.failed')
          ) : note && !locked ? (
            <>
              <bdi dir="ltr" className="font-semibold">
                {note.move}
              </bdi>{' '}
              {t(
                note.kind === 'right'
                  ? 'chess.right'
                  : note.kind === 'illegal' || note.kind === 'unclear'
                    ? `chess.${note.kind}`
                    : p.goal === 'win'
                      ? 'chess.wrongWin'
                      : 'chess.wrong',
              )}{' '}
              {note.reply && (
                <>
                  {note.kind !== 'unclear' && `${t(note.kind === 'right' ? 'chess.reply' : 'chess.refuted')} `}
                  <bdi dir="ltr">{note.reply}</bdi>
                </>
              )}
            </>
          ) : null}
        </p>
        {locked && why === 'failed' && (
          <p className="text-sm">
            {t('chess.line')} <bdi dir="ltr">{numberedLine(p.fen, sanLine(p.fen, p.line))}</bdi>
          </p>
        )}
        {locked && why && why !== 'failed' && <Explanation p={p} x={why} t={t} />}
      </div>
    </div>
  );
  return (
    <GameFrame
      kind="chess"
      id={p.id}
      board={board}
      ms={() => clock.ms()}
      saveState={saveState}
      locked={locked || busy}
      noHint={stage === 3}
      hintText={hintText()}
      onHint={() => void hint()}
      onReveal={reveal}
      onRestart={restart}
      status={
        <span>
          {revealed
            ? t('logic.revealedNote')
            : solved
              ? t('chess.solved', { n: tries })
              : `${t('chess.progress', { n: own, total })} · ${t('chess.tries', { n: tries })}`}
        </span>
      }
    />
  );
}
const fenOf = (fen: string, moves: readonly string[]) => {
  const q = positionAfter(fen, moves);
  return q ? toFen(q) : fen;
};

/** The explanation in words; every part comes from explainChess. */
function Explanation({ p, x, t }: { p: ChessPuzzle; x: ChessExplanation; t: T }) {
  const at = (s: number) => `${pieceName(t, x.board[s])} ${squareName(s)}`;
  const list = (s: readonly number[]) => s.map(at).join(t.lang === 'ar' ? '، ' : ', ');
  const enemy = (s: number) => t('chess.the', { p: pieceName(t, x.board[s]), s: squareName(s) });
  return (
    <div className="flex flex-col gap-2 rounded-md border border-line p-3 text-sm" data-testid="chess-why">
      <p className="font-semibold">
        {t('chess.line')} <bdi dir="ltr">{numberedLine(p.fen, x.line)}</bdi>
      </p>
      {x.tactic && (
        <>
          <p>
            {t(`chess.why.${x.tactic.motif}`, {
              by: enemy(x.tactic.by),
              a: enemy(x.tactic.targets[0]),
              b: x.tactic.targets[1] !== undefined ? enemy(x.tactic.targets[1]) : '',
            })}
          </p>
          <p>{t('chess.why.gain', { n: p.gain })}</p>
        </>
      )}
      {x.threat && (
        <p>
          {t('chess.why.threat')} <bdi dir="ltr">{x.threat}</bdi>
        </p>
      )}
      {x.answers.length > 0 && (
        <div>
          <p>{t('chess.why.answers', { n: x.replies })}</p>
          <ul className="mt-1 flex flex-col gap-0.5" dir="ltr">
            {x.answers.map((a) => (
              <li key={a.mate} className="text-start">
                {a.after.join(', ')} → <strong>{a.mate}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
      {p.goal === 'mate' && p.moves === 3 && <p>{t('chess.why.three', { n: x.replies })}</p>}
      {x.picture && (
        <div>
          <p>{t('chess.why.check', { k: squareName(x.picture.king), by: list(x.picture.checkers) })}</p>
          <ul className="mt-1 list-disc ps-5">
            {x.picture.escapes.map((e) => (
              <li key={e.square}>
                {e.own
                  ? t('chess.why.own', { s: squareName(e.square), p: pieceName(t, x.board[e.square]) })
                  : t('chess.why.covered', { s: squareName(e.square), by: list(e.by) })}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
