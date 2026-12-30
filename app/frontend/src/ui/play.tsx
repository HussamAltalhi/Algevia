// FB-03/FB-06 (owner feedback, D-62): interactive puzzle play — Word Search, Sudoku and Crossword — with results
// recorded as learning sessions (activity = the puzzle type, mode "play"). A session starts on the first move and is
// completed when the puzzle is solved or revealed. Puzzle results are completion rates, never exam grades.
// 3.5.1 (D-80): an unsolved puzzle that is left (another puzzle, another page, a refresh, closing the browser) stays
// paused and can be resumed exactly — Sudoku with its pencil marks, crosswords with every letter, word search with
// its found words (learning/puzzleplay.ts).
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { Eye, Lightbulb, ListChecks, PencilLine, RotateCcw } from 'lucide-react';
import type { Crossword } from '../engines/puzzles/crossword.ts';
import { normalizeArabic, normalizeEnglish } from '../engines/puzzles/arabic.ts';
import { BOX, type SudokuPuzzle } from '../engines/puzzles/sudoku.ts';
import { lineCells, matchSelection, normalizeWord, wordCells, type WordSearch } from '../engines/puzzles/wordsearch.ts';
import { DICT_VERSION } from '../data/dictionaries.ts';
import { newSession } from '../learning/record.ts';
import { holdPuzzle, puzzleSync, useOpenHere, usePuzzleSync } from '../learning/puzzlesync.ts';
import { isUnsaved, saveSession, useUnsaved } from '../learning/store.ts';
import {
  isPlayKind,
  noteDigits,
  PLAY_SCHEMA,
  toggleNote,
  type CrosswordState,
  type PasswordAttempt,
  type PuzzleResume,
  type SudokuState,
  type WordSearchState,
} from '../learning/puzzleplay.ts';
import { useActiveClock } from '../learning/timer.ts';
import { hasResult, leaveStatus } from '../learning/continuity.ts';
import { takeRestarted } from '../learning/launch.ts';
import type { LearningSession, PuzzleItem, PuzzleRef, SessionOrigin } from '../learning/types.ts';
import '../i18n/puzzles.strings.ts';
import '../i18n/versions.strings.ts';
import { Btn, ConfirmBtn, useT } from './kit.tsx';
import { crosswordCell } from './puzzles.tsx';
import { HintBox } from './logic/frame.tsx';
import { Clock } from './logic/shared.tsx';
import { removedText, stepWhere, stepWhy, SudokuPath } from './logic/SudokuSteps.tsx';
import { stepsToDigit, type SudokuStep } from '../engines/puzzles/sudoku-steps.ts';

type Kind = PuzzleItem['kind'];

/** How the last save of a puzzle went (3.5.1): shown beside the puzzle as a small status line. */
export type SaveState = 'idle' | 'saving' | 'saved' | 'memory';

/** Puzzles whose solution was on the screen since the app was opened, beside the puzzle or at the end of an attempt: solved
 *  after that, on whichever page, they count as known (docs/ASSESSMENT.md §33). */
const known = new Set<string>();
export const solutionShown = (ids: readonly string[]) => ids.forEach((id) => known.add(id));

/** Release Y: where the puzzles played below this point come from (the daily pack); recorded with a new session. */
export const PlayOrigin = createContext<SessionOrigin | undefined>(undefined);

const withTime = (s: LearningSession, activeMs: number): LearningSession => ({
  ...s,
  updatedAt: Date.now(),
  activeMs,
  items: s.items.map((i) => ({ ...i, activeMs })),
});

/** The recorder and its active-time clock (Release F shows the clock while a logic puzzle is played).
 *  3.5.1 (D-80): with `snapshot` (the generated puzzle), every recorded move also writes the play record — the exact
 *  puzzle and the state passed to `update` — so the puzzle can be resumed after leaving the page, a refresh or a
 *  restart of the browser. It is removed when the session is completed.
 *  Release Z (G06, D-89): while the puzzle is open here, it is held (learning/puzzlesync.ts), so that a version from another
 *  device never replaces the board under the player's hands. */
export function usePuzzleSession<S = unknown>(
  kind: Kind,
  ref: PuzzleRef,
  total: number,
  language: 'ar' | 'en',
  /** Release N (D-76): a paused session of this very puzzle, continued as the same session */
  resume?: LearningSession | null,
  snapshot?: unknown,
) {
  const origin = useContext(PlayOrigin);
  const clock = useActiveClock();
  const session = useRef<LearningSession | null>(null);
  /** the attempt that ended last on this page: a session that begins after it takes over its place in a daily pack when it
   *  had no result */
  const over = useRef<{ id: string; result: boolean; origin: SessionOrigin | undefined } | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const keeps = !!snapshot && isPlayKind(kind);
  const release = useRef<(() => void) | null>(null);
  /** another version of this puzzle takes its place: this page saves nothing any more */
  const dropped = useRef(false);
  const hold = useCallback(
    (id: string) => {
      release.current = holdPuzzle(id, async () => {
        const s = session.current;
        dropped.current = true;
        session.current = null;
        if (s) await saveSession(withTime(s, clock.ms()));
      });
    },
    [clock],
  );
  /** the puzzle is not open here any more, once `saving` is stored */
  const letGo = useCallback((saving: Promise<unknown> | null) => {
    const free = release.current;
    release.current = null;
    void Promise.resolve(saving)
      .catch(() => undefined)
      .then(() => {
        free?.();
        if (saving) puzzleSync()?.left();
      });
  }, []);
  /** Time spent on other devices that was added to the stored puzzle while it is open here belongs to it. */
  const take = useCallback(
    (saved: LearningSession) => {
      const s = session.current;
      if (s?.id !== saved.id || !saved.cloud) return;
      clock.add(saved.cloud.added - (s.cloud?.added ?? 0));
      session.current = { ...s, cloud: saved.cloud };
    },
    [clock],
  );
  const finish = useCallback(() => {
    const s = session.current;
    session.current = null;
    if (!s) return letGo(null);
    // an unsolved puzzle stays paused (active) so it can be continued (learning/continuity.ts)
    const status = leaveStatus(s);
    const n = withTime(s, clock.ms());
    letGo(saveSession({ ...n, status, ...(status === 'completed' ? { endedAt: n.updatedAt } : {}) }));
  }, [clock, letGo]);
  // the active time is saved whenever the page is hidden or unloaded, not only on the next move (3.5.1)
  useEffect(() => {
    const flush = () => {
      const s = session.current;
      if (!s) return;
      const n = withTime(s, clock.ms());
      session.current = n;
      void saveSession(n).then(take);
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [clock, take]);
  // a new puzzle (or leaving the page) completes or pauses the previous puzzle's session
  const resumeId =
    resume &&
    resume.status === 'active' &&
    resume.items[0]?.kind === kind &&
    (resume.items[0] as PuzzleItem).ref.id === ref.id
      ? resume.id
      : null;
  // before the board can be tapped (a layout effect): a tap that came earlier would begin a second attempt (D-89)
  useLayoutEffect(() => {
    dropped.current = false;
    if (resumeId && resume) {
      session.current = resume;
      clock.reset(resume.activeMs);
      hold(resumeId);
    } else clock.reset();
    return finish;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the resumed session is read once, when its puzzle opens
  }, [ref.id, clock, finish, hold, resumeId]);
  const update = useCallback(
    (p: Omit<PuzzleItem, 'kind' | 'ref' | 'total' | 'activeMs'>, done = false, state?: S) => {
      if (dropped.current) return;
      const ms = clock.ms();
      const now = session.current;
      const before = !now && over.current?.id === ref.id ? over.current : null;
      const taken = now || before ? null : takeRestarted(ref.id);
      const again = known.has(ref.id) || (now ? (now.items[0] as PuzzleItem).again : taken?.again);
      const item: PuzzleItem = { kind, ref, total, activeMs: ms, ...p, ...(again ? { again: true } : {}) };
      const from = now || before?.result ? undefined : (origin ?? before?.origin ?? taken?.origin);
      const base = now ?? {
        ...newSession(kind, 'play', language, [item]),
        ...(from ? { origin: from } : {}),
      };
      if (done) {
        over.current = { id: ref.id, result: hasResult(item), origin: base.origin };
        solutionShown([ref.id]);
      }
      const s: LearningSession = {
        ...base,
        items: [item],
        updatedAt: Date.now(),
        activeMs: ms,
        ...(done ? { status: 'completed', endedAt: Date.now() } : {}),
      };
      session.current = done ? null : s;
      if (!now && !done) hold(s.id);
      setSaveState('saving');
      const saving = saveSession(
        s,
        keeps && !done && state !== undefined
          ? {
              play: {
                id: s.id,
                schema: PLAY_SCHEMA,
                kind,
                puzzleId: ref.id,
                updatedAt: s.updatedAt,
                puzzle: snapshot,
                state,
              },
            }
          : {},
      );
      saving.then(
        (saved) => {
          take(saved);
          setSaveState(isUnsaved(saved.id) ? 'memory' : 'saved');
        },
        () => setSaveState('memory'),
      );
      if (done) letGo(saving);
    },
    [kind, ref, total, language, clock, keeps, snapshot, origin, hold, letGo, take],
  );
  /** an attempt is recorded and goes on: there is something to lose, and something to save after "Restart" */
  const running = useCallback(() => session.current !== null, []);
  return { update, clock, saveState, running };
}

/** "Saving… / Saved on this device / Unable to save" beside a puzzle (3.5.1) and, when the owner continues puzzles on other
 *  devices, what the account knows of it (Release Z). */
export function SaveNote({ state: last }: { state: SaveState }) {
  const t = useT();
  const unsaved = useUnsaved();
  // what could not be stored at first can have been stored since (the notice above the page)
  const state = last === 'memory' && unsaved === 0 ? 'saved' : last;
  const sync = usePuzzleSync();
  const id = useOpenHere().at(-1);
  if (state === 'idle') return null;
  const account = state === 'saved' && sync?.on && id ? sync.info.get(id)?.state : undefined;
  return (
    <span
      className={`text-xs ${state === 'memory' ? 'font-semibold text-danger' : 'text-sub'}`}
      data-testid="save-state"
      data-state={state}
      data-account={account}
    >
      {t(`save.${state}`)}
      {account && ` · ${t(`version.state.${account}`)}`}
    </span>
  );
}

/** "Show solution" ends the attempt, so it asks first. */
export function RevealBtn({ onReveal, disabled, testId }: { onReveal: () => void; disabled: boolean; testId: string }) {
  const t = useT();
  return (
    <ConfirmBtn
      variant="default"
      label={t('sudoku.showSolution')}
      confirm={t('play.revealConfirm')}
      onConfirm={onReveal}
      disabled={disabled}
      icon={<Eye size={14} aria-hidden />}
      testId={testId}
    />
  );
}

/** "Restart" empties the board; it asks when there is something on it. */
export function RestartBtn({
  onRestart,
  running,
  ends = false,
  testId = 'logic-restart',
}: {
  onRestart: () => void;
  running: () => boolean;
  /** the attempt ends with it (mental arithmetic) */
  ends?: boolean;
  testId?: string;
}) {
  const t = useT();
  return (
    <ConfirmBtn
      variant="default"
      label={t('logic.restart')}
      confirm={t(ends ? 'play.roundConfirm' : 'play.restartConfirm')}
      onConfirm={onRestart}
      ask={running}
      icon={<RotateCcw size={14} aria-hidden />}
      testId={testId}
    />
  );
}

/** How far an unsolved puzzle is filled in. Whether the entries are right is what "Check" tells (Release AA, D-90). */
export function FilledText({ k, n, total }: { k: string; n: number; total: number }) {
  const t = useT();
  return (
    <>
      {t(k, { n, total })}
      {n >= total && `. ${t('play.full')}`}
    </>
  );
}

/** Hidden Password: the password attempts kept with a play (the oldest are dropped beyond this). */
const MAX_PW_ATTEMPTS = 50;

const FOUND_COLORS = [
  'bg-mark-1/70',
  'bg-mark-2/70',
  'bg-mark-8/70',
  'bg-mark-9/70',
  'bg-mark-5/70',
  'bg-mark-6/70',
  'bg-mark-7/70',
  'bg-mark-3/70',
];

// ------------------------------------------------------------------------------------------------ word search

export function wordSearchRef(ws: WordSearch): PuzzleRef {
  return {
    id: ws.id,
    fingerprint: ws.fingerprint,
    generatorVersion: ws.generatorVersion,
    seed: ws.seed,
    language: ws.language,
    params: {
      size: ws.size,
      difficulty: ws.difficulty,
      theme: ws.theme,
      words: ws.requestedWords,
      dict: ws.dict ?? DICT_VERSION,
      // Hidden Password (3.5.1): the mode and the requested password length (null = automatic) regenerate it
      ...(ws.mode === 'password' ? { mode: 'password', pwlen: ws.requestedLength ?? null } : {}),
      ...(ws.custom ? { custom: ws.custom } : {}),
    },
  };
}

export function WordSearchPlay({
  ws,
  onNew,
  resume,
  showClue = true,
}: {
  ws: WordSearch;
  onNew?: () => void;
  /** 3.5.1: a paused session of this puzzle and its checked state */
  resume?: PuzzleResume<WordSearch, WordSearchState> | null;
  /** Hidden Password: show the password's clue (an option of the page; the puzzle is the same either way) */
  showClue?: boolean;
}) {
  const t = useT();
  const ref = useMemo(() => wordSearchRef(ws), [ws]);
  const pw = ws.mode === 'password' && ws.password ? ws.password : null;
  // Hidden Password (FB-10): the password counts as one more item to find (docs/ASSESSMENT.md §7)
  const total = ws.words.length + (pw ? 1 : 0);
  const [saved] = useState(() => (resume && resume.puzzle.id === ws.id ? resume : null));
  const {
    update: record,
    clock,
    saveState,
    running,
  } = usePuzzleSession<WordSearchState>('wordsearch', ref, total, ws.language, saved?.session, ws);
  const [found, setFound] = useState<Set<string>>(() => new Set(saved?.state.found ?? []));
  const [anchor, setAnchor] = useState<[number, number] | null>(null);
  const [hover, setHover] = useState<[number, number] | null>(null);
  const anchorRef = useRef<[number, number] | null>(null);
  const hoverRef = useRef<[number, number] | null>(null);
  const mark = (a: [number, number] | null, h: [number, number] | null) => {
    anchorRef.current = a;
    hoverRef.current = h;
    setAnchor(a);
    setHover(h);
  };
  const foundRef = useRef<Set<string>>(new Set(saved?.state.found ?? []));
  const [hints, setHints] = useState(() => saved?.state.hints ?? 0);
  const [hinted, setHinted] = useState<Set<string>>(() => new Set(saved?.state.hinted ?? []));
  const [attempts, setAttempts] = useState<PasswordAttempt[]>(() => saved?.state.attempts ?? []);
  const [shownPw, setShownPw] = useState(() => saved?.state.passwordShown ?? false);
  const [guess, setGuess] = useState('');
  const [pwMsg, setPwMsg] = useState<'right' | 'wrong' | 'short' | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const dragging = useRef(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const N = ws.size;
  const rtl = ws.language === 'ar';

  // (callers key this component by the puzzle id, so a new puzzle starts with fresh state)

  const cellWord = useMemo(() => {
    const m = new Map<string, number>();
    ws.words.forEach((w, i) => {
      if (found.has(w.norm) || revealed) for (const [r, c] of wordCells(w)) m.set(`${r},${c}`, i);
    });
    return m;
  }, [ws, found, revealed]);
  const preview = useMemo(() => {
    if (!anchor) return new Set<string>();
    const cells = hover ? lineCells(anchor, hover) : [anchor];
    return new Set(cells.map(([r, c]) => `${r},${c}`));
  }, [anchor, hover]);

  const pwSolved = !!pw && (shownPw || attempts.some((a) => a.correct));
  const allFound = found.size === ws.words.length;
  const complete = allFound && (!pw || pwSolved);
  const correctOf = (f: Set<string>, solved: boolean) => f.size + (pw && solved ? 1 : 0);
  /** Saves the play; completed when every word is found and (Hidden Password) the password was entered. */
  const save = (
    f: Set<string>,
    o: { hints?: number; hinted?: Set<string>; attempts?: PasswordAttempt[]; shown?: boolean } = {},
  ) => {
    const h = o.hints ?? hints;
    const at = o.attempts ?? attempts;
    const shown = o.shown ?? shownPw;
    const solved = !!pw && (shown || at.some((a) => a.correct));
    const done = f.size === ws.words.length && (!pw || solved);
    record({ correct: correctOf(f, solved), completed: done, hints: h, revealed, progress: [...f].join(',') }, done, {
      found: [...f],
      hinted: [...(o.hinted ?? hinted)],
      hints: h,
      ...(pw ? { attempts: at, passwordShown: shown } : {}),
    });
    return done;
  };
  const select = (a: [number, number], b: [number, number]) => {
    const w = matchSelection(ws, a, b);
    if (w && !foundRef.current.has(w.norm)) {
      const next = new Set(foundRef.current).add(w.norm);
      foundRef.current = next;
      setFound(next);
      const done = save(next);
      setMsg(
        done
          ? t('ws.complete')
          : pw && next.size === ws.words.length
            ? t('ws.pw.allFound')
            : t('ws.foundWord', { w: w.word }),
      );
    } else if (!(a[0] === b[0] && a[1] === b[1])) setMsg(w ? t('ws.already') : t('ws.notWord'));
  };
  const cellAt = (x: number, y: number): [number, number] | null => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-r]');
    if (!el || !gridRef.current?.contains(el)) return null;
    return [Number(el.dataset.r), Number(el.dataset.c)];
  };
  const locked = revealed || allFound;
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    const anchor = anchorRef.current;
    if (locked || (dragging.current && !e.isPrimary)) return; // a second finger zooms the page
    const c = cellAt(e.clientX, e.clientY);
    if (!c) return;
    e.preventDefault();
    try {
      gridRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // no active pointer (synthetic events): selection still works without capture
    }
    dragging.current = true;
    if (anchor && !(anchor[0] === c[0] && anchor[1] === c[1])) {
      // second tap of a tap-tap selection
      select(anchor, c);
      mark(null, null);
      dragging.current = false;
      return;
    }
    mark(c, c);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const anchor = anchorRef.current;
    if (!dragging.current || !anchor) return;
    const c = cellAt(e.clientX, e.clientY);
    if (c && lineCells(anchor, c).length) mark(anchor, c);
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const anchor = anchorRef.current;
    if (!dragging.current || !anchor) return;
    dragging.current = false;
    const c = cellAt(e.clientX, e.clientY) ?? hoverRef.current;
    if (c && !(c[0] === anchor[0] && c[1] === anchor[1])) {
      select(anchor, c);
      mark(null, null);
    }
    // a tap on one cell keeps it as the start of a tap-tap selection
  };
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, r: number, c: number) => {
    const anchor = anchorRef.current;
    const fwd = rtl ? -1 : 1;
    const moves: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -fwd],
      ArrowRight: [0, fwd],
    };
    const m = moves[e.key];
    if (m) {
      e.preventDefault();
      const rr = Math.max(0, Math.min(N - 1, r + m[0]));
      const cc = Math.max(0, Math.min(N - 1, c + m[1]));
      gridRef.current?.querySelector<HTMLButtonElement>(`[data-r="${rr}"][data-c="${cc}"]`)?.focus();
      if (anchor) mark(anchor, [rr, cc]);
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (locked) return;
      if (!anchor) {
        mark([r, c], [r, c]);
      } else {
        select(anchor, [r, c]);
        mark(null, null);
      }
    }
    if (e.key === 'Escape' && anchor) {
      e.preventDefault();
      mark(null, null);
    }
  };
  const hint = () => {
    const w = ws.words.find((x) => !found.has(x.norm) && !hinted.has(x.norm));
    if (!w) return;
    const nh = new Set(hinted).add(w.norm);
    setHinted(nh);
    const h = hints + 1;
    setHints(h);
    save(found, { hints: h, hinted: nh });
  };
  const reveal = () => {
    setRevealed(true);
    mark(null, null);
    record(
      {
        correct: correctOf(found, pwSolved),
        completed: false,
        hints,
        revealed: true,
        progress: [...found].join(','),
      },
      true,
    );
  };
  // restart clears the board; within an unfinished session the hints already used stay counted (the session keeps its
  // assistance); after a reveal or a completion the next move starts a new session, so everything starts afresh
  const restart = () => {
    foundRef.current = new Set();
    mark(null, null);
    setFound(new Set());
    setHinted(new Set());
    setMsg(null);
    setPwMsg(null);
    setGuess('');
    if (revealed || complete) {
      setHints(0);
      setAttempts([]);
      setShownPw(false);
      setRevealed(false);
      clock.reset();
    } else if (running()) save(new Set(), { hinted: new Set() });
  };
  const submitPw = () => {
    if (!pw || pwSolved || revealed) return;
    const answer = normalizeWord(guess.trim(), ws.language);
    if ([...answer].length !== [...pw.norm].length) {
      setPwMsg('short');
      return;
    }
    const ok = answer === pw.norm;
    const at = [...attempts, { at: Date.now(), answer, correct: ok }].slice(-MAX_PW_ATTEMPTS);
    setAttempts(at);
    setPwMsg(ok ? 'right' : 'wrong');
    const done = save(found, { attempts: at });
    if (done) setMsg(t('ws.complete'));
  };
  const showPw = () => {
    if (!pw || pwSolved || revealed) return;
    setShownPw(true);
    const h = hints + 1;
    setHints(h);
    setGuess(pw.word);
    const done = save(found, { shown: true, hints: h });
    if (done) setMsg(t('ws.complete'));
  };
  const hintStart = new Set(
    ws.words.filter((w) => hinted.has(w.norm) && !found.has(w.norm)).map((w) => `${w.r},${w.c}`),
  );
  // once solved (or shown), the password cells are marked and numbered in reading order
  const pwOrder = new Map<string, number>(
    pw && (complete || revealed) ? pw.cells.map(([r, c], k) => [`${r},${c}`, k + 1] as const) : [],
  );
  const cellSize = `min(2.4rem, calc((100vw - 3rem) / ${N}))`;
  const pwLen = pw ? [...pw.norm].length : 0;

  return (
    <div className="flex flex-col gap-4 lg:flex-row" lang={ws.language} dir={rtl ? 'rtl' : 'ltr'}>
      <div>
        {pw && (
          <p className="mb-2 text-sm" data-testid="ws-pw-mode">
            <span className="rounded bg-accent/10 px-1.5 py-0.5 font-semibold text-accent">
              {t('ws.mode.password')}
            </span>{' '}
            {t('ws.pw.length', { n: pwLen })}
          </p>
        )}
        <div
          ref={gridRef}
          role="grid"
          aria-label={`${t('nav.wordsearch')} ${ws.id}`}
          dir={rtl ? 'rtl' : 'ltr'}
          className="inline-grid select-none border border-ink bg-surface"
          style={{ gridTemplateColumns: `repeat(${N}, ${cellSize})`, touchAction: 'pinch-zoom' }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => {
            if (dragging.current) mark(null, null);
            dragging.current = false;
          }}
          data-testid="ws-grid"
        >
          {ws.grid.map((row, r) => (
            <div role="row" key={r} className="contents">
              {row.map((ch, c) => {
                const k = `${r},${c}`;
                const wi = cellWord.get(k);
                const sel = preview.has(k);
                const po = pwOrder.get(k);
                return (
                  <button
                    key={k}
                    type="button"
                    role="gridcell"
                    data-r={r}
                    data-c={c}
                    data-pw={po}
                    tabIndex={r === 0 && c === 0 ? 0 : -1}
                    aria-selected={sel || wi !== undefined}
                    onKeyDown={(e) => onKey(e, r, c)}
                    data-keys
                    className={`focus-ring relative flex items-center justify-center border border-line/60 font-semibold ${sel ? 'bg-accent text-accent-ink' : wi !== undefined ? FOUND_COLORS[wi % FOUND_COLORS.length] : ''} ${hintStart.has(k) ? 'ring-2 ring-inset ring-accent' : ''} ${po ? 'bg-accent/15 ring-2 ring-inset ring-accent' : ''}`}
                    style={{ height: cellSize, fontSize: `calc(${cellSize} * 0.5)` }}
                  >
                    {ch}
                    {po && (
                      <span className="absolute end-0.5 top-0 text-[0.55rem] leading-none text-accent" dir="ltr">
                        {po}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm" role="status" data-testid="ws-progress">
          <span>
            {t('ws.progress', { n: found.size, total: ws.words.length })}
            {msg ? ` — ${msg}` : ''}
          </span>
          <Clock ms={() => clock.ms()} />
          <SaveNote state={saveState} />
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Btn onClick={hint} disabled={locked}>
            <Lightbulb size={14} /> {t('ws.hint')}
          </Btn>
          <RevealBtn onReveal={reveal} disabled={revealed || complete} testId="ws-reveal" />
          <RestartBtn onRestart={restart} running={running} testId="ws-restart" />
          {onNew && (
            <Btn variant="primary" onClick={onNew}>
              {t('ws.newPuzzle')}
            </Btn>
          )}
        </div>
      </div>
      <div className="flex min-w-48 flex-col gap-3">
        <div>
          <h3 className="mb-1 font-semibold">{t('ws.words')}</h3>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm" data-testid="ws-words">
            {ws.words.map((w) => {
              const f = found.has(w.norm);
              return (
                <li key={w.norm} className={f ? 'text-sub line-through' : revealed ? 'text-accent' : ''} data-found={f}>
                  {w.word}
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-sub">{t(pw ? 'ws.pw.howTo' : 'ws.howTo')}</p>
        </div>
        {pw && (
          <div className="flex flex-col gap-2 rounded-md border border-line p-3" data-testid="ws-pw">
            <h3 className="font-semibold">{t('ws.pw.title')}</h3>
            {showClue && pw.clue && (
              <p className="text-sm" data-testid="ws-pw-clue">
                {t('ws.pw.clue')}: {pw.clue}
              </p>
            )}
            <div className="flex gap-1" aria-hidden="true" dir={rtl ? 'rtl' : 'ltr'}>
              {Array.from({ length: pwLen }, (_, k) => (
                <span
                  key={k}
                  className="flex h-8 w-8 items-center justify-center rounded border border-control bg-surface font-semibold"
                >
                  {pwSolved || revealed ? [...pw.norm][k] : ([...normalizeWord(guess, ws.language)][k] ?? '')}
                </span>
              ))}
            </div>
            {pwSolved || revealed ? (
              <p className="text-sm" data-testid="ws-pw-result">
                {revealed && !pwSolved
                  ? t('ws.pw.was', { w: pw.word })
                  : shownPw
                    ? t('ws.pw.shownNote', { w: pw.word })
                    : t('ws.pw.right', { w: pw.word })}
              </p>
            ) : (
              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  submitPw();
                }}
              >
                <label className="flex flex-col text-xs text-sub">
                  {t('ws.pw.input', { n: pwLen })}
                  <input
                    value={guess}
                    onChange={(e) => {
                      setGuess(e.target.value);
                      setPwMsg(null);
                    }}
                    maxLength={pwLen * 3}
                    autoComplete="off"
                    spellCheck={false}
                    lang={ws.language}
                    dir={rtl ? 'rtl' : 'ltr'}
                    className="focus-ring mt-1 h-9 w-40 rounded-md border border-control bg-surface px-2 text-base text-ink"
                    data-testid="ws-pw-input"
                  />
                </label>
                <Btn type="submit" variant="primary" data-testid="ws-pw-check">
                  {t('ws.pw.check')}
                </Btn>
                <Btn variant="ghost" onClick={showPw} data-testid="ws-pw-show">
                  {t('ws.pw.show')}
                </Btn>
              </form>
            )}
            {pwMsg && !pwSolved && (
              <p className="text-sm" role="status" data-testid="ws-pw-feedback">
                {t(pwMsg === 'wrong' ? 'ws.pw.wrong' : 'ws.pw.short', { n: pwLen })}
              </p>
            )}
            {attempts.length > 0 && (
              <p className="text-xs text-sub" data-testid="ws-pw-attempts">
                {t('ws.pw.attempts', { n: attempts.length })}
              </p>
            )}
            {complete && (
              <p className="text-sm" data-testid="ws-pw-explain">
                {t(rtl ? 'ws.pw.explainAr' : 'ws.pw.explainEn')}{' '}
                <span dir={rtl ? 'rtl' : 'ltr'} className="font-semibold">
                  {[...pw.norm].join(' · ')} → {pw.word}
                </span>
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ sudoku

export function SudokuPlay({
  p,
  cell = 2.4,
  resume,
}: {
  p: SudokuPuzzle;
  cell?: number;
  /** 3.5.1: a paused session of this puzzle and its checked state (learning/puzzleplay.ts) */
  resume?: PuzzleResume<SudokuPuzzle, SudokuState> | null;
}) {
  const t = useT();
  const N = p.size;
  const [br, bc] = BOX[N];
  const ref = useMemo<PuzzleRef>(
    () => ({
      id: p.id,
      fingerprint: p.fingerprint,
      generatorVersion: p.generatorVersion,
      seed: p.seed,
      params: { size: p.size, difficulty: p.difficulty, ...(p.custom ? { custom: p.custom } : {}) },
      snapshot: { puzzle: p.puzzle.join(''), solution: p.solution.join('') },
    }),
    [p],
  );
  const empty = p.puzzle.filter((v) => !v).length;
  const [saved] = useState(() => (resume && resume.puzzle.id === p.id ? resume : null));
  const { update, clock, saveState, running } = usePuzzleSession<SudokuState>(
    'sudoku',
    ref,
    empty,
    t.lang,
    saved?.session,
    p,
  );
  const [vals, setVals] = useState<number[]>(() => saved?.state.vals.slice() ?? p.puzzle.slice());
  const [notes, setNotes] = useState<number[]>(() => saved?.state.notes.slice() ?? new Array<number>(N * N).fill(0));
  const [checked, setChecked] = useState(() => saved?.state.checked ?? false);
  const [checks, setChecks] = useState(() => saved?.state.checks ?? 0);
  const [sel, setSel] = useState(() => saved?.state.sel ?? -1);
  const [pencil, setPencil] = useState(false);
  const [revealed, setRevealed] = useState(false);
  // Release Y (F10): the current hint: 1 where, 2 why, 3 the digit is written; no steps = a wrong digit is shown
  const [tip, setTip] = useState<{ steps: SudokuStep[]; cell: number; stage: 1 | 2 | 3 } | null>(null);
  const [path, setPath] = useState(false);
  const [shownP, setShownP] = useState(p);
  if (shownP !== p) {
    setShownP(p);
    setTip(null);
    setPath(false);
    setVals(p.puzzle.slice());
    setNotes(new Array<number>(N * N).fill(0));
    setChecked(false);
    setChecks(0);
    setSel(-1);
    setRevealed(false);
  }
  const filled = (v: number[]) => v.filter((x, i) => !p.puzzle[i] && x > 0).length;
  const complete = vals.every((x, i) => x === p.solution[i]);
  const record = (
    v: number[],
    o: { hints?: number; notes?: number[]; checked?: boolean; sel?: number; done?: boolean; shown?: boolean } = {},
  ) =>
    update(
      {
        correct: v.filter((x, i) => !p.puzzle[i] && x === p.solution[i]).length,
        filled: filled(v),
        completed: !!o.done,
        hints: o.hints ?? checks,
        revealed: o.shown ?? revealed,
        progress: v.join(''),
      },
      !!(o.done || o.shown),
      state(v, o.notes ?? notes, o.hints ?? checks, o.checked ?? checked, o.sel ?? sel),
    );
  const state = (v: number[], n: number[], c: number, ch: boolean, s = sel): SudokuState => ({
    vals: v,
    notes: n,
    checks: c,
    checked: ch,
    sel: s,
  });
  /** The digit that was typed; 0 empties the cell, null is a key that means nothing here (a letter, 7 on a 6×6 board). */
  const digitOf = (raw: string, old: number): number | null => {
    // the new digit can stand before or after the old one
    const d = (raw.length > 1 ? raw.replace(String(old), '') : raw)
      .replace(/[^0-9٠-٩]/g, '')
      .replace(/[٠-٩]/g, (x) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(x)))
      .slice(-1);
    return (raw && !d) || Number(d) > N ? null : Number(d);
  };
  const set = (i: number, raw: string) => {
    if (complete || revealed) return;
    const d = digitOf(raw, vals[i]);
    if (d === null) return;
    if (pencil) {
      // pencil mode: a digit toggles the cell's candidate; the cell's own digit is not changed
      if (!d || vals[i]) return;
      const nextNotes = notes.slice();
      nextNotes[i] = toggleNote(nextNotes[i], d);
      setNotes(nextNotes);
      record(vals, { notes: nextNotes, sel: i });
      return;
    }
    put(i, d, checks);
  };
  const put = (i: number, d: number, used: number) => {
    const next = vals.slice();
    next[i] = d;
    setVals(next);
    setChecked(false);
    setTip(null);
    const done = next.every((x, k) => x === p.solution[k]);
    record(next, { hints: used, checked: false, sel: i, done });
  };
  // hints and checks share one counter: both are help, and both are recorded as such
  const hint = () => {
    const used = checks + 1;
    const now = tip && tip.stage < 3 ? tip : null;
    const wrong = vals.findIndex((v, i) => !p.puzzle[i] && v !== 0 && v !== p.solution[i]);
    let next = now;
    if (!next) {
      const steps = wrong >= 0 ? [] : (stepsToDigit(vals, N) ?? []);
      const cell = wrong >= 0 ? wrong : (steps.at(-1)?.place?.cell ?? vals.findIndex((v) => !v));
      next = { steps, cell, stage: 1 };
    } else if (now!.stage === 1 && now!.steps.length) next = { ...now!, stage: 2 };
    else {
      put(next.cell, p.solution[next.cell], used);
      setChecks(used);
      setTip({ ...next, stage: 3 });
      return;
    }
    setChecks(used);
    setTip(next);
    record(vals, { hints: used });
  };
  const hinted = (i: number) => {
    if (!tip || revealed) return undefined;
    if (i === tip.cell && (tip.stage > 1 || !tip.steps.length)) return 'cell';
    return tip.stage === 2 && tip.steps.some((s) => s.cells.includes(i)) ? 'area' : undefined;
  };
  const check = () => {
    setChecked(true);
    const c = checks + 1;
    setChecks(c);
    record(vals, { hints: c, checked: true });
  };
  const reveal = () => {
    setRevealed(true);
    setTip(null);
    setVals(p.solution.slice());
    record(vals, { shown: true });
  };
  const restart = () => {
    const none = new Array<number>(N * N).fill(0);
    setVals(p.puzzle.slice());
    setNotes(none);
    setChecked(false);
    setTip(null);
    setPath(false);
    if (!revealed && !complete) {
      // the attempt goes on: its help and time stay counted
      if (running()) record(p.puzzle, { notes: none, checked: false });
      return;
    }
    setChecks(0);
    setRevealed(false);
    clock.reset();
  };
  const board = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowUp: -N, ArrowDown: N, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    const i = Number((e.target as HTMLElement).dataset.cell);
    const j = i + step;
    if (j < 0 || j >= N * N || (Math.abs(step) === 1 && Math.floor(i / N) !== Math.floor(j / N))) return;
    board.current?.querySelector<HTMLElement>(`[data-cell="${j}"]`)?.focus();
  };
  const noteCols = N === 4 ? 2 : 3;
  return (
    <div className="flex flex-col gap-2">
      <div
        ref={board}
        onKeyDown={onKey}
        data-keys
        dir="ltr"
        role="grid"
        aria-label={`Sudoku ${p.id}`}
        className="inline-grid w-fit border-2 border-ink"
        style={{ gridTemplateColumns: `repeat(${N}, ${cell}rem)` }}
        data-testid="sudoku-play"
      >
        {vals.map((v, i) => {
          const r = Math.floor(i / N);
          const c = i % N;
          const thickR = (c + 1) % bc === 0 && c < N - 1;
          const thickB = (r + 1) % br === 0 && r < N - 1;
          const given = !!p.puzzle[i];
          const wrong = checked && !given && v !== 0 && v !== p.solution[i];
          const marks = !v && !revealed ? noteDigits(notes[i], N) : [];
          return (
            <div
              key={i}
              className={`relative border-line ${thickR ? 'border-e-2 border-e-ink' : 'border-e'} ${thickB ? 'border-b-2 border-b-ink' : 'border-b'} ${given ? 'bg-muted' : wrong ? 'bg-danger-soft' : 'bg-surface'}`}
              style={{ height: `${cell}rem`, width: `${cell}rem` }}
              data-notes={marks.join(',') || undefined}
              data-hint={hinted(i)}
            >
              {marks.length > 0 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 grid p-px text-sub"
                  style={{ gridTemplateColumns: `repeat(${noteCols}, 1fr)`, fontSize: `${cell * 0.24}rem` }}
                >
                  {Array.from({ length: N }, (_, k) => (
                    <span key={k} className="flex items-center justify-center leading-none">
                      {marks.includes(k + 1) ? k + 1 : ''}
                    </span>
                  ))}
                </div>
              )}
              <input
                value={v || ''}
                readOnly={given || revealed || complete}
                onChange={(e) => set(i, e.target.value)}
                onFocus={(e) => {
                  setSel(i);
                  e.currentTarget.select();
                }}
                inputMode="numeric"
                aria-label={
                  t('sudoku.cell', { r: r + 1, c: c + 1 }) +
                  (marks.length ? ` · ${t('sudoku.notesOf', { d: marks.join(' ') })}` : '')
                }
                aria-invalid={wrong || undefined}
                data-cell={i}
                className={`focus-ring absolute inset-0 h-full w-full bg-transparent text-center ${given ? 'font-bold' : wrong ? 'text-danger' : 'text-accent'}`}
                style={{ fontSize: `${cell * 0.5}rem` }}
              />
            </div>
          );
        })}
      </div>
      <p className="flex flex-wrap items-center gap-x-3 text-sm" role="status" data-testid="sudoku-progress">
        <span>
          {revealed ? (
            t('logic.revealedNote')
          ) : complete ? (
            t('sudoku.solved')
          ) : (
            <FilledText k="sudoku.progress" n={filled(vals)} total={empty} />
          )}
        </span>
        <Clock ms={() => clock.ms()} />
        <SaveNote state={saveState} />
      </p>
      {tip && !revealed && !complete && (
        <HintBox>
          {tip.stage === 3 ? (
            t('hint.filled', { n: checks })
          ) : !tip.steps.length ? (
            t(vals[tip.cell] ? 'hint.wrong' : 'hint.noStep')
          ) : tip.stage === 1 ? (
            <>
              <p>{stepWhere(t, N, tip.steps[0])}</p>
              {tip.steps.length > 1 && <p>{t('sdk.more', { n: tip.steps.length - 1 })}</p>}
              <p className="mt-1 text-xs text-sub">{t('hint.nextWhy')}</p>
            </>
          ) : (
            <>
              <ol className="flex flex-col gap-1">
                {tip.steps.map((s, k) => (
                  <li key={k}>
                    <strong>{t(`sdk.s.${s.strategy}`)}:</strong> {stepWhy(t, N, s, true)}
                    {!!s.remove.length && <span className="block text-xs text-sub">{removedText(t, N, s)}</span>}
                  </li>
                ))}
              </ol>
              <p className="mt-1 text-xs text-sub">{t('hint.nextValue')}</p>
            </>
          )}
        </HintBox>
      )}
      <div className="flex flex-wrap gap-2">
        <Btn onClick={hint} disabled={revealed || complete} data-testid="sudoku-hint">
          <Lightbulb size={14} /> {t('logic.hint')}
        </Btn>
        <Btn
          onClick={() => setPencil((x) => !x)}
          aria-pressed={pencil}
          disabled={revealed || complete}
          data-testid="sudoku-pencil"
        >
          <PencilLine size={14} /> {pencil ? t('sudoku.pencilOn') : t('sudoku.pencil')}
        </Btn>
        <Btn onClick={check} disabled={revealed || complete} data-testid="sudoku-check">
          <ListChecks size={14} /> {t('assess.check')}
        </Btn>
        <RevealBtn onReveal={reveal} disabled={revealed || complete} testId="sudoku-reveal" />
        <RestartBtn onRestart={restart} running={running} testId="sudoku-restart" />
      </div>
      {pencil && <p className="text-xs text-sub">{t('sudoku.pencilHelp')}</p>}
      {(revealed || complete) && (
        <Btn onClick={() => setPath((x) => !x)} aria-expanded={path} className="w-fit" data-testid="sudoku-path-open">
          <ListChecks size={14} /> {t('sdk.path')}
        </Btn>
      )}
      {(revealed || complete) && path && <SudokuPath p={p} cell={cell} />}
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ crossword

export function CrosswordPlay({
  cw,
  resume,
}: {
  cw: Crossword;
  /** 3.5.1: a paused session of this crossword and its checked state */
  resume?: PuzzleResume<Crossword, CrosswordState> | null;
}) {
  const t = useT();
  const rtl = cw.language === 'ar';
  const ref = useMemo<PuzzleRef>(
    () => ({
      id: cw.id,
      fingerprint: cw.fingerprint,
      generatorVersion: cw.generatorVersion,
      seed: cw.seed,
      language: cw.language,
      params: {
        level: cw.difficulty,
        theme: cw.theme,
        dict: cw.dict ?? DICT_VERSION,
        ...(cw.custom ? { custom: cw.custom } : {}),
      },
    }),
    [cw],
  );
  const [saved] = useState(() => (resume && resume.puzzle.id === cw.id ? resume : null));
  const { update, clock, saveState, running } = usePuzzleSession<CrosswordState>(
    'crossword',
    ref,
    cw.words.length,
    cw.language,
    saved?.session,
    cw,
  );
  const blank = () => cw.grid.map((row) => row.map((ch) => (ch === null ? null : '')));
  const [vals, setVals] = useState<(string | null)[][]>(() => saved?.state.vals.map((r) => r.slice()) ?? blank());
  const [checked, setChecked] = useState(() => saved?.state.checked ?? false);
  const [checks, setChecks] = useState(() => saved?.state.checks ?? 0);
  const [sel, setSel] = useState(() => saved?.state.sel ?? -1);
  const [revealed, setRevealed] = useState(false);
  // Release Y (F10): a crossword hint names an entry, then writes one letter of it (the clue itself is the reason)
  const [tip, setTip] = useState<{ w: number; stage: 1 | 2; wrong: boolean } | null>(null);
  const [shownCw, setShownCw] = useState(cw);
  if (shownCw !== cw) {
    setShownCw(cw);
    setTip(null);
    setVals(blank());
    setChecked(false);
    setChecks(0);
    setSel(-1);
    setRevealed(false);
  }
  const cellsOf = (w: Crossword['words'][number]) =>
    [...w.norm].map((ch, k) => ({ r: w.r + (w.dir === 'D' ? k : 0), c: w.c + (w.dir === 'A' ? k : 0), ch }));
  const words = (v: (string | null)[][], ok: (letter: string | null | undefined, ch: string) => boolean) =>
    cw.words.filter((w) => cellsOf(w).every((x) => ok(v[x.r]?.[x.c], x.ch))).length;
  const filled = (v: (string | null)[][]) => words(v, (letter) => !!letter);
  const complete = cw.grid.every((row, r) => row.every((ch, c) => ch === null || vals[r][c] === ch));
  const progressOf = (v: (string | null)[][]) =>
    v.map((x) => x.map((y) => y || (y === null ? '#' : '.')).join('')).join('/');
  const record = (
    v: (string | null)[][],
    o: { hints?: number; checked?: boolean; sel?: number; done?: boolean; shown?: boolean } = {},
  ) =>
    update(
      {
        correct: words(v, (letter, ch) => letter === ch),
        filled: filled(v),
        completed: !!o.done,
        hints: o.hints ?? checks,
        revealed: o.shown ?? revealed,
        progress: progressOf(v),
      },
      !!(o.done || o.shown),
      { vals: v, checks: o.hints ?? checks, checked: o.checked ?? checked, sel: o.sel ?? sel },
    );
  const norm = (s: string) => {
    const last = [...s].pop() ?? '';
    const letter = rtl ? normalizeArabic(last) : normalizeEnglish(last);
    return /^\p{L}$/u.test(letter) ? letter : ''; // a digit or a sign is none
  };
  /** the words through a cell, and the direction in which a letter goes on */
  const through = useMemo(() => {
    const m = new Map<number, Partial<Record<'A' | 'D', number>>>();
    cw.words.forEach((w, k) => {
      for (let i = 0; i < [...w.norm].length; i++) {
        const at = (w.r + (w.dir === 'D' ? i : 0)) * cw.cols + w.c + (w.dir === 'A' ? i : 0);
        m.set(at, { ...m.get(at), [w.dir]: k });
      }
    });
    return m;
  }, [cw]);
  const [way, setWay] = useState<'A' | 'D'>('A');
  const wordAt = (i: number): number | undefined => through.get(i)?.[way] ?? through.get(i)?.[way === 'A' ? 'D' : 'A'];
  const grid = useRef<HTMLDivElement>(null);
  const focusCell = (r: number, c: number) =>
    grid.current?.querySelector<HTMLElement>(`[data-rc="${r},${c}"]`)?.focus();
  /** the next or the previous cell of the word */
  const along = (r: number, c: number, d: 1 | -1) => {
    const k = wordAt(r * cw.cols + c);
    if (k === undefined) return;
    const cells = cellsOf(cw.words[k]);
    const x = cells[cells.findIndex((y) => y.r === r && y.c === c) + d];
    setWay(cw.words[k].dir); // where another word crosses, the letters stay in this one
    if (x) focusCell(x.r, x.c);
  };
  const set = (r: number, c: number, raw: string) => {
    if (complete || revealed) return;
    // the new letter can stand before or after the old one
    const letter = norm([...raw].length > 1 ? raw.replace(vals[r][c] ?? '', '') : raw);
    if (raw && !letter) return;
    write(r, c, letter, checks);
    if (letter) along(r, c, 1);
  };
  const turn = (i: number) => {
    const x = through.get(i);
    if (x?.A !== undefined && x.D !== undefined) setWay(way === 'A' ? 'D' : 'A');
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const [r, c] = ((e.target as HTMLElement).dataset.rc ?? '').split(',').map(Number);
    if (c === undefined) return;
    const fwd = rtl ? -1 : 1;
    const step = ({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -fwd], ArrowRight: [0, fwd] } as const)[e.key];
    if (step) {
      // over black cells to the next cell on this line
      for (let [y, x] = [r + step[0], c + step[1]]; cw.grid[y]?.[x] !== undefined; y += step[0], x += step[1])
        if (cw.grid[y][x] !== null) {
          focusCell(y, x);
          break;
        }
      setWay(step[0] ? 'D' : 'A');
    } else if (e.key === ' ' || e.key === 'Enter') turn(r * cw.cols + c);
    else if (e.key === 'Backspace' && !vals[r][c]) along(r, c, -1);
    else return;
    e.preventDefault();
  };
  const write = (r: number, c: number, letter: string, used: number) => {
    const next = vals.map((row) => row.slice());
    next[r][c] = letter;
    setVals(next);
    setChecked(false);
    setTip(null);
    const done = cw.grid.every((row, rr) => row.every((ch, cc) => ch === null || next[rr][cc] === ch));
    record(next, { hints: used, checked: false, sel: r * cw.cols + c, done });
  };
  const known = (w: Crossword['words'][number]) => cellsOf(w).filter((x) => vals[x.r][x.c] === x.ch).length;
  const hint = () => {
    const used = checks + 1;
    if (tip?.stage === 1) {
      // a wrong letter is replaced first, otherwise the first open cell is filled
      const open = cellsOf(cw.words[tip.w]).filter((x) => vals[x.r][x.c] !== x.ch);
      const x = open.find((y) => vals[y.r][y.c]) ?? open[0];
      write(x.r, x.c, x.ch, used);
      setChecks(used);
      setTip({ ...tip, stage: 2 });
      return;
    }
    // an entry with a wrong letter, else the open entry with the largest share of letters
    const list = cw.words.map((w, i) => ({
      i,
      wrong: cellsOf(w).some((x) => vals[x.r][x.c] && vals[x.r][x.c] !== x.ch),
      share: known(w) / w.norm.length,
    }));
    const next = list.find((x) => x.wrong) ?? list.filter((x) => x.share < 1).sort((a, b) => b.share - a.share)[0];
    if (!next) return;
    setTip({ w: next.i, stage: 1, wrong: next.wrong });
    setChecks(used);
    record(vals, { hints: used });
  };
  const hintWord = tip && !revealed ? cw.words[tip.w] : null;
  const hintCells = new Set(hintWord ? cellsOf(hintWord).map((x) => x.r * cw.cols + x.c) : []);
  const check = () => {
    setChecked(true);
    const c = checks + 1;
    setChecks(c);
    record(vals, { hints: c, checked: true });
  };
  const reveal = () => {
    setRevealed(true);
    setTip(null);
    record(vals, { shown: true });
    setVals(cw.grid.map((row) => row.slice()));
  };
  const restart = () => {
    setVals(blank());
    setChecked(false);
    setTip(null);
    if (!revealed && !complete) {
      // the attempt goes on: its help and time stay counted
      if (running()) record(blank(), { checked: false });
      return;
    }
    setChecks(0);
    setRevealed(false);
    clock.reset();
  };
  const word = sel >= 0 && !revealed && !complete ? wordAt(sel) : undefined;
  const wordCellsNow = new Set(word === undefined ? [] : cellsOf(cw.words[word]).map((x) => x.r * cw.cols + x.c));
  const cell = crosswordCell(cw.cols);
  const board = (
    <div
      ref={grid}
      onKeyDown={onKey}
      data-keys
      role="grid"
      aria-label={cw.id}
      dir={rtl ? 'rtl' : 'ltr'}
      className="inline-grid w-fit border border-ink"
      style={{ gridTemplateColumns: `repeat(${cw.cols}, ${cell})` }}
      data-testid="crossword-play"
    >
      {cw.grid.flatMap((row, r) =>
        row.map((ch, c) => {
          if (ch === null) return <div key={`${r}-${c}`} className="bg-ink" style={{ height: cell }} />;
          const v = vals[r][c] ?? '';
          const wrong = checked && v !== '' && v !== ch;
          const here = sel === r * cw.cols + c;
          return (
            <div key={`${r}-${c}`} className="relative" style={{ height: cell }}>
              {hintCells.has(r * cw.cols + c) && (
                <span data-hint="area" className="pointer-events-none absolute inset-0 z-10" />
              )}
              {cw.numbers[r][c] !== null && (
                <span
                  className="pointer-events-none absolute start-0.5 top-0 text-[0.55rem] leading-none text-sub"
                  dir="ltr"
                >
                  {cw.numbers[r][c]}
                </span>
              )}
              <input
                value={v}
                readOnly={revealed || complete}
                onChange={(e) => set(r, c, e.target.value)}
                // the letter that stands there already, typed again at a crossing: no change, but on to the next cell
                onInput={(e) => e.currentTarget.value === vals[r][c] && along(r, c, 1)}
                onFocus={(e) => {
                  setSel(r * cw.cols + c);
                  e.currentTarget.select();
                }}
                onPointerDown={(e) => document.activeElement === e.currentTarget && turn(r * cw.cols + c)}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-label={t('cw.cell', { r: r + 1, c: c + 1 })}
                aria-invalid={wrong || undefined}
                data-rc={`${r},${c}`}
                className={`focus-ring h-full w-full border border-line text-center text-lg font-semibold ${wrong ? 'bg-danger-soft text-danger' : here ? 'bg-accent/20' : wordCellsNow.has(r * cw.cols + c) ? 'bg-accent/10' : 'bg-surface'}`}
              />
            </div>
          );
        }),
      )}
    </div>
  );
  return (
    <div className="flex min-w-0 flex-col gap-2" lang={cw.language} dir={rtl ? 'rtl' : 'ltr'}>
      <div className="max-w-full overflow-x-auto">{board}</div>
      <p className="flex flex-wrap items-center gap-x-3 text-sm" role="status" data-testid="cw-progress">
        <span>
          {revealed ? (
            t('logic.revealedNote')
          ) : complete ? (
            t('cw.solved')
          ) : (
            <FilledText k="cw.progress" n={filled(vals)} total={cw.words.length} />
          )}
        </span>
        <Clock ms={() => clock.ms()} />
        <SaveNote state={saveState} />
      </p>
      {tip && hintWord && !complete && (
        <HintBox>
          {tip.stage === 2 ? (
            t('hint.cw.letter', { n: checks })
          ) : (
            <>
              <p>
                {t(tip.wrong ? 'hint.cw.wrong' : 'hint.cw.at', {
                  n: hintWord.number ?? '',
                  dir: t(hintWord.dir === 'A' ? 'cw.across' : 'cw.down'),
                  k: known(hintWord),
                  total: hintWord.norm.length,
                })}
              </p>
              <p className="mt-1 text-xs text-sub">{t('hint.nextValue')}</p>
            </>
          )}
        </HintBox>
      )}
      <div className="flex flex-wrap gap-2">
        <Btn onClick={hint} disabled={revealed || complete} data-testid="crossword-hint">
          <Lightbulb size={14} /> {t('logic.hint')}
        </Btn>
        <Btn onClick={check} disabled={revealed || complete} data-testid="crossword-check">
          <ListChecks size={14} /> {t('assess.check')}
        </Btn>
        <RevealBtn onReveal={reveal} disabled={revealed || complete} testId="crossword-reveal" />
        <RestartBtn onRestart={restart} running={running} testId="crossword-restart" />
      </div>
      <p className="hidden text-xs text-sub [@media(pointer:fine)]:block">{t('cw.keys')}</p>
    </div>
  );
}
