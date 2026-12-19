// FB-03/FB-06 (owner feedback, D-62): interactive puzzle play — Word Search, Sudoku and Crossword — with results
// recorded as learning sessions (activity = the puzzle type, mode "play"). A session starts on the first move and is
// completed when the puzzle is solved, revealed, or replaced by a new puzzle. Puzzle results are completion rates,
// never exam grades.
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Eye, Lightbulb, ListChecks, RotateCcw } from 'lucide-react';
import type { Crossword } from '../engines/puzzles/crossword.ts';
import { normalizeArabic, normalizeEnglish } from '../engines/puzzles/arabic.ts';
import { BOX, type SudokuPuzzle } from '../engines/puzzles/sudoku.ts';
import { lineCells, matchSelection, wordCells, type WordSearch } from '../engines/puzzles/wordsearch.ts';
import { DICT_VERSION } from '../data/dictionaries.ts';
import { newSession } from '../learning/record.ts';
import { saveSession } from '../learning/store.ts';
import { useActiveClock } from '../learning/timer.ts';
import { leaveStatus } from '../learning/continuity.ts';
import type { LearningSession, PuzzleItem, PuzzleRef } from '../learning/types.ts';
import { Btn, useT } from './kit.tsx';

type Kind = PuzzleItem['kind'];

/** Records one puzzle's play as a learning session (created on the first move, completed at the end). */
export function usePuzzleRecorder(kind: Kind, ref: PuzzleRef, total: number, language: 'ar' | 'en') {
  return usePuzzleSession(kind, ref, total, language).update;
}

/** The recorder and its active-time clock (Release F shows the clock while a logic puzzle is played). */
export function usePuzzleSession(
  kind: Kind,
  ref: PuzzleRef,
  total: number,
  language: 'ar' | 'en',
  /** Release N (D-76): a paused session of this very puzzle, continued as the same session */
  resume?: LearningSession | null,
) {
  const clock = useActiveClock();
  const session = useRef<LearningSession | null>(null);
  const last = useRef<Omit<PuzzleItem, 'kind' | 'ref' | 'total' | 'activeMs'> | null>(null);
  const finish = useCallback(() => {
    const s = session.current;
    session.current = null;
    if (s && s.status === 'active') {
      // an unsolved logic board stays paused (active) so it can be continued (learning/continuity.ts)
      const status = leaveStatus(s);
      void saveSession({
        ...s,
        status,
        updatedAt: Date.now(),
        activeMs: clock.ms(),
        ...(status === 'completed' ? { endedAt: Date.now() } : {}),
      });
    }
  }, [clock]);
  // a new puzzle (or leaving the page) completes or pauses the previous puzzle's session
  const resumeId =
    resume &&
    resume.status === 'active' &&
    resume.items[0]?.kind === kind &&
    (resume.items[0] as PuzzleItem).ref.id === ref.id
      ? resume.id
      : null;
  useEffect(() => {
    if (resumeId && resume) {
      session.current = resume;
      clock.reset(resume.activeMs);
    } else clock.reset();
    last.current = null;
    return finish;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the resumed session is read once, when its puzzle opens
  }, [ref.id, clock, finish, resumeId]);
  const update = useCallback(
    (p: Omit<PuzzleItem, 'kind' | 'ref' | 'total' | 'activeMs'>, done = false) => {
      last.current = p;
      const item: PuzzleItem = { kind, ref, total, activeMs: clock.ms(), ...p };
      const base = session.current ?? newSession(kind, 'play', language, [item]);
      const s: LearningSession = {
        ...base,
        items: [item],
        updatedAt: Date.now(),
        activeMs: clock.ms(),
        ...(done ? { status: 'completed', endedAt: Date.now() } : {}),
      };
      session.current = done ? null : s;
      void saveSession(s).then((saved) => {
        if (!done && session.current?.id === saved.id) session.current = saved;
      });
    },
    [kind, ref, total, language, clock],
  );
  return { update, clock };
}

const FOUND_COLORS = [
  'bg-amber-300/70',
  'bg-sky-300/70',
  'bg-lime-300/70',
  'bg-pink-300/70',
  'bg-violet-300/70',
  'bg-teal-300/70',
  'bg-orange-300/70',
  'bg-emerald-300/70',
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
    },
  };
}

export function WordSearchPlay({ ws, onNew }: { ws: WordSearch; onNew?: () => void }) {
  const t = useT();
  const ref = useMemo(() => wordSearchRef(ws), [ws]);
  const record = usePuzzleRecorder('wordsearch', ref, ws.words.length, ws.language);
  const [found, setFound] = useState<Set<string>>(new Set());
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
  const foundRef = useRef<Set<string>>(new Set());
  const [hints, setHints] = useState(0);
  const [hinted, setHinted] = useState<Set<string>>(new Set());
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

  const complete = found.size === ws.words.length;
  const select = (a: [number, number], b: [number, number]) => {
    const w = matchSelection(ws, a, b);
    if (w && !foundRef.current.has(w.norm)) {
      const next = new Set(foundRef.current).add(w.norm);
      foundRef.current = next;
      setFound(next);
      const done = next.size === ws.words.length;
      setMsg(done ? t('ws.complete') : t('ws.foundWord', { w: w.word }));
      record(
        {
          correct: next.size,
          completed: done,
          hints,
          revealed,
          progress: [...next].join(','),
        },
        done,
      );
    } else if (!(a[0] === b[0] && a[1] === b[1])) setMsg(w ? t('ws.already') : t('ws.notWord'));
  };
  const cellAt = (x: number, y: number): [number, number] | null => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-r]');
    if (!el || !gridRef.current?.contains(el)) return null;
    return [Number(el.dataset.r), Number(el.dataset.c)];
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    const anchor = anchorRef.current;
    if (revealed || complete) return;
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
      if (revealed || complete) return;
      if (!anchor) {
        mark([r, c], [r, c]);
      } else {
        select(anchor, [r, c]);
        mark(null, null);
      }
    }
    if (e.key === 'Escape') {
      mark(null, null);
    }
  };
  const hint = () => {
    const w = ws.words.find((x) => !found.has(x.norm) && !hinted.has(x.norm));
    if (!w) return;
    setHinted((h) => new Set(h).add(w.norm));
    const h = hints + 1;
    setHints(h);
    record({ correct: found.size, completed: false, hints: h, revealed, progress: [...found].join(',') });
  };
  const reveal = () => {
    setRevealed(true);
    mark(null, null);
    record({ correct: found.size, completed: false, hints, revealed: true, progress: [...found].join(',') }, true);
  };
  const restart = () => {
    foundRef.current = new Set();
    mark(null, null);
    setFound(new Set());
    setHinted(new Set());
    setHints(0);
    setRevealed(false);
    setMsg(null);
  };
  const hintStart = new Set(
    ws.words.filter((w) => hinted.has(w.norm) && !found.has(w.norm)).map((w) => `${w.r},${w.c}`),
  );
  const cellSize = `min(2.4rem, calc((100vw - 3rem) / ${N}))`;

  return (
    <div className="flex flex-col gap-4 lg:flex-row" lang={ws.language} dir={rtl ? 'rtl' : 'ltr'}>
      <div>
        <div
          ref={gridRef}
          role="grid"
          aria-label={`${t('nav.wordsearch')} ${ws.id}`}
          dir={rtl ? 'rtl' : 'ltr'}
          className="inline-grid select-none border border-ink bg-surface"
          style={{ gridTemplateColumns: `repeat(${N}, ${cellSize})`, touchAction: 'none' }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => {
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
                return (
                  <button
                    key={k}
                    type="button"
                    role="gridcell"
                    data-r={r}
                    data-c={c}
                    tabIndex={r === 0 && c === 0 ? 0 : -1}
                    aria-selected={sel || wi !== undefined}
                    onKeyDown={(e) => onKey(e, r, c)}
                    className={`focus-ring flex items-center justify-center border border-line/60 font-semibold ${sel ? 'bg-accent text-accent-ink' : wi !== undefined ? FOUND_COLORS[wi % FOUND_COLORS.length] : ''} ${hintStart.has(k) ? 'ring-2 ring-inset ring-accent' : ''}`}
                    style={{ height: cellSize, fontSize: `calc(${cellSize} * 0.5)` }}
                  >
                    {ch}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <p className="mt-2 text-sm" role="status" data-testid="ws-progress">
          {t('ws.progress', { n: found.size, total: ws.words.length })}
          {msg ? ` — ${msg}` : ''}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Btn onClick={hint} disabled={revealed || complete}>
            <Lightbulb size={14} /> {t('ws.hint')}
          </Btn>
          <Btn onClick={reveal} disabled={revealed || complete} data-testid="ws-reveal">
            <Eye size={14} /> {t('sudoku.showSolution')}
          </Btn>
          <Btn onClick={restart}>
            <RotateCcw size={14} /> {t('ws.restart')}
          </Btn>
          {onNew && (
            <Btn variant="primary" onClick={onNew}>
              {t('ws.newPuzzle')}
            </Btn>
          )}
        </div>
      </div>
      <div className="min-w-48">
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
        <p className="mt-2 text-xs text-sub">{t('ws.howTo')}</p>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ sudoku

export function SudokuPlay({ p, cell = 2.4 }: { p: SudokuPuzzle; cell?: number }) {
  const t = useT();
  const N = p.size;
  const [br, bc] = BOX[N];
  const ref = useMemo<PuzzleRef>(
    () => ({
      id: p.id,
      fingerprint: p.fingerprint,
      generatorVersion: p.generatorVersion,
      seed: p.seed,
      params: { size: p.size, difficulty: p.difficulty },
      snapshot: { puzzle: p.puzzle.join(''), solution: p.solution.join('') },
    }),
    [p],
  );
  const empty = p.puzzle.filter((v) => !v).length;
  const record = usePuzzleRecorder('sudoku', ref, empty, t.lang);
  const [vals, setVals] = useState<number[]>(() => p.puzzle.slice());
  const [checked, setChecked] = useState(false);
  const [checks, setChecks] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [shownP, setShownP] = useState(p);
  if (shownP !== p) {
    setShownP(p);
    setVals(p.puzzle.slice());
    setChecked(false);
    setChecks(0);
    setRevealed(false);
  }
  const correctCount = (v: number[]) => v.filter((x, i) => !p.puzzle[i] && x === p.solution[i]).length;
  const complete = vals.every((x, i) => x === p.solution[i]);
  const set = (i: number, raw: string) => {
    const d = Number(
      raw
        .replace(/[^0-9٠-٩]/g, '')
        .replace(/[٠-٩]/g, (x) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(x)))
        .slice(-1),
    );
    const v = d >= 1 && d <= N ? d : 0;
    const next = vals.slice();
    next[i] = v;
    setVals(next);
    setChecked(false);
    const done = next.every((x, k) => x === p.solution[k]);
    record({ correct: correctCount(next), completed: done, hints: checks, revealed, progress: next.join('') }, done);
  };
  const check = () => {
    setChecked(true);
    const c = checks + 1;
    setChecks(c);
    record({ correct: correctCount(vals), completed: complete, hints: c, revealed, progress: vals.join('') });
  };
  const reveal = () => {
    setRevealed(true);
    setVals(p.solution.slice());
    record(
      { correct: correctCount(vals), completed: false, hints: checks, revealed: true, progress: vals.join('') },
      true,
    );
  };
  return (
    <div className="flex flex-col gap-2">
      <div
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
          return (
            <input
              key={i}
              value={v || ''}
              readOnly={given || revealed}
              onChange={(e) => set(i, e.target.value)}
              inputMode="numeric"
              aria-label={t('sudoku.cell', { r: r + 1, c: c + 1 })}
              aria-invalid={wrong || undefined}
              className={`focus-ring border-line text-center ${thickR ? 'border-e-2 border-e-ink' : 'border-e'} ${thickB ? 'border-b-2 border-b-ink' : 'border-b'} ${given ? 'bg-muted font-bold' : 'bg-surface text-accent'} ${wrong ? 'bg-red-100 text-red-700 dark:bg-red-950/50' : ''}`}
              style={{ height: `${cell}rem`, width: `${cell}rem`, fontSize: `${cell * 0.5}rem` }}
            />
          );
        })}
      </div>
      <p className="text-sm" role="status" data-testid="sudoku-progress">
        {complete && !revealed ? t('sudoku.solved') : t('sudoku.progress', { n: correctCount(vals), total: empty })}
      </p>
      <div className="flex flex-wrap gap-2">
        <Btn onClick={check} disabled={revealed || complete}>
          <ListChecks size={14} /> {t('assess.check')}
        </Btn>
        <Btn onClick={reveal} disabled={revealed || complete}>
          <Eye size={14} /> {t('sudoku.showSolution')}
        </Btn>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ crossword

export function CrosswordPlay({ cw }: { cw: Crossword }) {
  const t = useT();
  const rtl = cw.language === 'ar';
  const ref = useMemo<PuzzleRef>(
    () => ({
      id: cw.id,
      fingerprint: cw.fingerprint,
      generatorVersion: cw.generatorVersion,
      seed: cw.seed,
      language: cw.language,
      params: { level: cw.difficulty, theme: cw.theme, dict: cw.dict ?? DICT_VERSION },
    }),
    [cw],
  );
  const record = usePuzzleRecorder('crossword', ref, cw.words.length, cw.language);
  const blank = () => cw.grid.map((row) => row.map((ch) => (ch === null ? null : '')));
  const [vals, setVals] = useState<(string | null)[][]>(blank);
  const [checked, setChecked] = useState(false);
  const [checks, setChecks] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [shownCw, setShownCw] = useState(cw);
  if (shownCw !== cw) {
    setShownCw(cw);
    setVals(blank());
    setChecked(false);
    setChecks(0);
    setRevealed(false);
  }
  const wordsCorrect = (v: (string | null)[][]) =>
    cw.words.filter((w) =>
      [...w.norm].every((ch, k) => v[w.r + (w.dir === 'D' ? k : 0)]?.[w.c + (w.dir === 'A' ? k : 0)] === ch),
    ).length;
  const complete = cw.grid.every((row, r) => row.every((ch, c) => ch === null || vals[r][c] === ch));
  const norm = (s: string) => {
    const last = [...s].pop() ?? '';
    return rtl ? normalizeArabic(last) : normalizeEnglish(last);
  };
  const set = (r: number, c: number, raw: string) => {
    const next = vals.map((row) => row.slice());
    next[r][c] = norm(raw);
    setVals(next);
    setChecked(false);
    const done = cw.grid.every((row, rr) => row.every((ch, cc) => ch === null || next[rr][cc] === ch));
    record(
      {
        correct: wordsCorrect(next),
        completed: done,
        hints: checks,
        revealed,
        progress: next.map((x) => x.map((y) => y ?? '#').join('')).join('/'),
      },
      done,
    );
  };
  const check = () => {
    setChecked(true);
    const c = checks + 1;
    setChecks(c);
    record({ correct: wordsCorrect(vals), completed: complete, hints: c, revealed });
  };
  const reveal = () => {
    setRevealed(true);
    record({ correct: wordsCorrect(vals), completed: false, hints: checks, revealed: true }, true);
    setVals(cw.grid.map((row) => row.slice()));
  };
  const cell = 2.2;
  return (
    <div className="flex flex-col gap-2" lang={cw.language} dir={rtl ? 'rtl' : 'ltr'}>
      <div
        role="grid"
        aria-label={cw.id}
        dir={rtl ? 'rtl' : 'ltr'}
        className="inline-grid w-fit border border-ink"
        style={{ gridTemplateColumns: `repeat(${cw.cols}, ${cell}rem)` }}
        data-testid="crossword-play"
      >
        {cw.grid.flatMap((row, r) =>
          row.map((ch, c) => {
            if (ch === null) return <div key={`${r}-${c}`} className="bg-ink" style={{ height: `${cell}rem` }} />;
            const v = vals[r][c] ?? '';
            const wrong = checked && v !== '' && v !== ch;
            return (
              <div key={`${r}-${c}`} className="relative" style={{ height: `${cell}rem` }}>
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
                  readOnly={revealed}
                  onChange={(e) => set(r, c, e.target.value)}
                  aria-label={t('cw.cell', { r: r + 1, c: c + 1 })}
                  aria-invalid={wrong || undefined}
                  className={`focus-ring h-full w-full border border-line bg-surface text-center text-lg font-semibold ${wrong ? 'bg-red-100 text-red-700 dark:bg-red-950/50' : ''}`}
                />
              </div>
            );
          }),
        )}
      </div>
      <p className="text-sm" role="status" data-testid="cw-progress">
        {complete && !revealed ? t('cw.solved') : t('cw.progress', { n: wordsCorrect(vals), total: cw.words.length })}
      </p>
      <div className="flex flex-wrap gap-2">
        <Btn onClick={check} disabled={revealed || complete}>
          <ListChecks size={14} /> {t('assess.check')}
        </Btn>
        <Btn onClick={reveal} disabled={revealed || complete}>
          <Eye size={14} /> {t('sudoku.showSolution')}
        </Btn>
      </div>
    </div>
  );
}
