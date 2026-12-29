import { useState } from 'react';
import { Eye, EyeOff, PencilLine, Printer, X } from 'lucide-react';
import type { Difficulty } from '../../core/types.ts';
import type { SudokuPuzzle, SudokuSize } from '../../engines/puzzles/sudoku.ts';
import { runInWorker } from '../../workers/client.ts';
import { Btn, Card, Field, LevelBadge, Select, useT } from '../kit.tsx';
import { LessonLink } from '../lessonLink.tsx';
import { PageHeader } from '../parts.tsx';
import { SudokuGrid } from '../puzzles.tsx';
import { SudokuPlay } from '../play.tsx';
import { usePuzzleResume, type PuzzleHandover } from '../../learning/launch.ts';
import { puzzleAddress } from '../nav.ts';
import type { PuzzleResume, SudokuState } from '../../learning/puzzleplay.ts';
import { pausedFor, ResumeOffer } from '../resume.tsx';

/** Levels honestly achievable per grid size (see docs/SUDOKU_SPECIFICATION.md). */
export const SUDOKU_LEVELS: Record<SudokuSize, Difficulty[]> = { 4: [1, 2], 6: [1, 2, 3, 4, 5], 9: [1, 2, 3, 4, 5] };

const SUDOKU_KIND = ['sudoku'] as const;

export default function SudokuPage() {
  const t = useT();
  // 3.5.1 (D-80): a hand-over from Home or My Workspace (taken once, when the page opens)
  const init = usePuzzleResume(SUDOKU_KIND);
  const initP = init?.puzzle as SudokuPuzzle | undefined;
  const [size, setSize] = useState<SudokuSize>(9);
  const [level, setLevel] = useState<Difficulty | 'mixed'>(() => puzzleAddress().level ?? 2);
  const [qty, setQty] = useState(4);
  const [seed, setSeed] = useState(() => Math.random().toString(36).slice(2, 8));
  const [list, setList] = useState<SudokuPuzzle[]>(() => (initP ? [initP] : []));
  const [shown, setShown] = useState<Set<string>>(new Set());
  // FB-06: the puzzle being solved on screen (one at a time; its result is recorded)
  const [playing, setPlaying] = useState<string | null>(() => initP?.id ?? null);
  const [busy, setBusy] = useState<{ n: number; cancel: () => void } | null>(null);
  const [note, setNote] = useState('');
  // 3.5.1 (D-80): a paused Sudoku continues exactly where it was left (its own puzzle, digits and pencil marks)
  const [resume, setResume] = useState<PuzzleResume<SudokuPuzzle, SudokuState> | null>(() =>
    init?.session && initP ? (init as unknown as PuzzleResume<SudokuPuzzle, SudokuState>) : null,
  );
  const openHandover = (h: PuzzleHandover) => {
    const p = h.puzzle as SudokuPuzzle | undefined;
    if (!p) return;
    setList([p]);
    setShown(new Set());
    setPlaying(p.id);
    setResume(h.session ? (h as unknown as PuzzleResume<SudokuPuzzle, SudokuState>) : null);
    setNote('');
  };

  const gen = async () => {
    setNote('');
    const job = runInWorker<{ puzzles: SudokuPuzzle[]; produced: number; requested: number }>(
      { type: 'sudoku', size, difficulty: level, quantity: qty, seed },
      (n) => setBusy((b) => (b ? { ...b, n } : b)),
    );
    setBusy({ n: 0, cancel: job.cancel });
    try {
      const { result, ms } = await job.promise;
      setList(result.puzzles);
      setShown(new Set());
      setPlaying(null);
      setResume(null);
      setNote(
        `${result.produced}/${result.requested} · ${Math.round(ms)} ms` +
          (result.produced < result.requested
            ? ` — ${t('practice.shortfall', { n: result.produced, req: result.requested })}`
            : ''),
      );
    } catch (e) {
      if (!String(e).includes('cancelled')) setNote(String(e));
    } finally {
      setBusy(null);
    }
  };
  const levels = SUDOKU_LEVELS[size];
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="sudoku" title={t('sudoku.title')} />
      <LessonLink covers="sudoku" />
      <ResumeOffer kinds={SUDOKU_KIND} onResume={openHandover} hidden={playing !== null} />
      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <Field label={t('sudoku.size')}>
            <Select
              value={size}
              onChange={(e) => {
                const s = Number(e.target.value) as SudokuSize;
                setSize(s);
                if (level !== 'mixed' && !SUDOKU_LEVELS[s].includes(level)) setLevel(SUDOKU_LEVELS[s][0]);
              }}
            >
              <option value={4}>4×4</option>
              <option value={6}>6×6</option>
              <option value={9}>9×9</option>
            </Select>
          </Field>
          <Field label={t('common.difficulty')}>
            <Select
              value={String(level)}
              onChange={(e) => setLevel(e.target.value === 'mixed' ? 'mixed' : (Number(e.target.value) as Difficulty))}
            >
              {[1, 2, 3, 4, 5].map((l) => (
                <option
                  key={l}
                  value={l}
                  disabled={!levels.includes(l as Difficulty)}
                  title={!levels.includes(l as Difficulty) ? t('sudoku.levelUnavailable') : undefined}
                >
                  {`L${l} · ${t(`level.${l}`)}`}
                </option>
              ))}
              {size !== 4 && <option value="mixed">{t('common.mixed')}</option>}
            </Select>
          </Field>
          <Field label={t('common.quantity')}>
            <input
              type="number"
              min={1}
              max={200}
              value={qty}
              onChange={(e) => setQty(Math.max(1, Math.min(200, Number(e.target.value))))}
              className="focus-ring w-20 rounded-md border border-control bg-surface px-2 py-1.5 text-sm"
            />
          </Field>
          <Field label={t('common.seed')}>
            <input
              value={seed}
              onChange={(e) => setSeed(e.target.value.slice(0, 40))}
              dir="ltr"
              className="focus-ring w-28 rounded-md border border-control bg-surface px-2 py-1.5 text-sm code"
            />
          </Field>
          <Btn variant="primary" onClick={() => void gen()} disabled={!!busy}>
            {t('common.generate')}
          </Btn>
          {busy && (
            <>
              <span className="text-sm text-sub">{t('practice.generating', { n: busy.n })}</span>
              <Btn variant="ghost" onClick={busy.cancel}>
                <X size={14} /> {t('practice.cancel')}
              </Btn>
            </>
          )}
          <a href="#/workbook" className="focus-ring inline-flex items-center gap-1 text-sm text-accent underline">
            <Printer size={14} /> {t('sudoku.print')}
          </a>
          {list.length > 0 && (
            <>
              <Btn onClick={() => setShown(new Set(list.map((p) => p.id)))}>
                <Eye size={14} /> {t('practice.showAllAnswers')}
              </Btn>
              <Btn onClick={() => setShown(new Set())}>
                <EyeOff size={14} /> {t('practice.hideAllAnswers')}
              </Btn>
            </>
          )}
        </div>
        {size === 4 && <p className="mt-2 text-xs text-sub">{t('sudoku.levelUnavailable')}</p>}
        {note && (
          <p className="mt-2 text-sm text-sub" role="status">
            {note}
          </p>
        )}
      </Card>
      <div className="flex flex-wrap gap-4">
        {list.map((p, i) => {
          const s = shown.has(p.id);
          return (
            <Card key={p.id} className="w-fit">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold">{i + 1}.</span>
                <code className="text-sub">{p.id}</code>
                <LevelBadge level={p.difficulty} />
              </div>
              {playing === p.id ? (
                <SudokuPlay
                  key={`${p.id}|${resume?.puzzle.id === p.id ? resume.session.id : ''}`}
                  p={p}
                  cell={p.size === 9 ? 2 : 2.4}
                  resume={resume?.puzzle.id === p.id ? resume : null}
                />
              ) : (
                <SudokuGrid p={p} showSolution={s} cell={p.size === 9 ? 1.9 : 2.4} />
              )}
              <p className="mt-2 text-xs text-sub">
                {t('sudoku.clues', { n: p.clues })} · {t('sudoku.technique')}: {t(`tech.${p.hardestTechnique}`)}
              </p>
              <p className="text-xs text-sub">✓ {t('sudoku.unique')}</p>
              <Btn
                variant="ghost"
                className="mt-1"
                aria-pressed={playing === p.id}
                onClick={() => {
                  if (playing === p.id) return setPlaying(null);
                  // the same puzzle opened again continues its paused play, if there is one
                  void pausedFor('sudoku', p.id).then((h) => {
                    setResume(h?.session ? (h as unknown as PuzzleResume<SudokuPuzzle, SudokuState>) : null);
                    setPlaying(p.id);
                  });
                }}
                data-testid="sudoku-solve"
              >
                <PencilLine size={14} /> {playing === p.id ? t('play.stop') : t('play.solveHere')}
              </Btn>
              <Btn
                variant="ghost"
                className="mt-1"
                aria-pressed={s}
                onClick={() =>
                  setShown((x) => {
                    const n = new Set(x);
                    if (n.has(p.id)) n.delete(p.id);
                    else n.add(p.id);
                    return n;
                  })
                }
              >
                {s ? <EyeOff size={14} /> : <Eye size={14} />} {s ? t('sudoku.hideSolution') : t('sudoku.showSolution')}
              </Btn>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
