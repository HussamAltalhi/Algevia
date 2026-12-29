// Algevia 3.5.1 (D-80, FB-17): unfinished puzzles — how they are named, checked, handed to their page, offered when a
// puzzle page opens, and managed in My Workspace (filter by type, sort by last played, resume, restart, discard).
// Every action works on the existing session records (learning/continuity.ts); nothing here copies a session.
//  - Resume: the same session continues (same id, hints, reveal state and active time) with its checked play record.
//  - Restart (after confirmation): the paused session is ended with what it holds — it stays in the history as an
//    unfinished attempt, never as solved — and the very same puzzle opens as a new attempt (the documented
//    new-attempt rule: a result is never replaced). The new attempt at a puzzle of a daily pack belongs to that pack.
//  - Discard (after confirmation): the session is kept in the history as abandoned (never counted) and its play record
//    is removed from this device.
// A puzzle that is open in another tab goes on there: it is neither restarted nor discarded from here (Release Z).
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import { Play, RotateCcw, Trash2 } from 'lucide-react';
import type { PuzzleInfo } from '../cloud/puzzle-rules.ts';
import { discarded, ended, unfinishedSessions } from '../learning/continuity.ts';
import { isCustom } from '../learning/custom.ts';
import { needsChoice, openElsewhere, usePuzzleSync } from '../learning/puzzlesync.ts';
import { setPuzzleResume, setRestarted, type PuzzleHandover } from '../learning/launch.ts';
import type { ChessPuzzle } from '../engines/logic/chess.ts';
import { checkPlay, isPlayKind, type ChessState, type PlayProblem } from '../learning/puzzleplay.ts';
import {
  getPlay,
  getSession,
  listPlayIds,
  listSessions,
  saveSession,
  useSessionsWithPlay,
  type PlayRecord,
} from '../learning/store.ts';
import { isPuzzleKind, type LearningSession, type PuzzleItem } from '../learning/types.ts';
import '../i18n/versions.strings.ts';
import { Btn, Field, Select, useT } from './kit.tsx';
import { fmtTime } from './logic/shared.tsx';
import { logicAddress } from './nav.ts';

const VersionChoice = lazy(() => import('./versions.tsx').then((m) => ({ default: m.VersionChoice })));
const KeptVersions = lazy(() => import('./versions.tsx').then((m) => ({ default: m.KeptVersions })));

type T = ReturnType<typeof useT>;
export type ResumeProblem = PlayProblem | 'finished' | 'open';

const itemOf = (s: LearningSession) => s.items[0] as PuzzleItem;

/** The name of a puzzle type. */
export function puzzleName(t: T, kind: string): string {
  if (kind === 'sudoku') return t('nav.sudoku');
  if (kind === 'crossword') return t('nav.crosswords');
  if (kind === 'wordsearch') return t('nav.wordsearch');
  return isPuzzleKind(kind) ? t(`logic.kind.${kind}`) : t('history.newerKind', { kind });
}

/** Difficulty as the puzzle's own page names it. */
function levelText(t: T, it: PuzzleItem): string {
  const p = it.ref.params;
  if (it.kind === 'wordsearch')
    return typeof p.difficulty === 'string' ? t(`ws.diff.${p.difficulty}`) : String(p.difficulty ?? '');
  const n = Number(it.kind === 'sudoku' ? p.difficulty : p.level);
  if (!Number.isInteger(n) || n < 1 || n > 5) return '';
  return it.kind === 'sudoku' || it.kind === 'crossword' ? `L${n} · ${t(`level.${n}`)}` : t('logic.level', { n });
}

/** One line about an unfinished puzzle: type, difficulty, language, progress, active time and last played. */
export function puzzleLabel(t: T, s: LearningSession): string {
  const it = itemOf(s);
  const when = new Date(s.updatedAt).toLocaleString(t.lang === 'ar' ? 'ar' : 'en', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  const kind =
    puzzleName(t, it.kind) +
    (it.kind === 'wordsearch' && it.ref.params.mode === 'password' ? ` (${t('ws.mode.password')})` : '');
  const level = levelText(t, it);
  // isolated: a number after a word of the other script would change sides
  const lang = it.ref.language ? ` · \u2068${it.ref.language === 'ar' ? 'العربية' : 'English'}\u2069` : '';
  return t('cont.puzzle', {
    kind,
    level: level ? ` · ${level}` : '',
    lang,
    a: it.correct,
    n: it.total,
    time: fmtTime(s.activeMs),
    when,
  });
}

/** Where a puzzle type is played. */
export function routeOf(it: PuzzleItem): string {
  if (it.ref.params.custom != null) return `#/editor?c=${encodeURIComponent(String(it.ref.params.custom))}`;
  if (it.kind === 'sudoku') return '#/sudoku';
  if (it.kind === 'crossword') return '#/crosswords';
  if (it.kind === 'wordsearch') return '#/wordsearch';
  const { level, options } = it.ref.params;
  return logicAddress({
    kind: it.kind,
    level: Number(level),
    seed: it.ref.seed,
    lang: it.ref.language,
    opts: options ? String(options) : undefined,
  });
}

/** The moves of a paused chess game are legal and have not ended it. The rules are loaded only for this. */
async function legalGame(rec: PlayRecord): Promise<boolean> {
  const { legalMoves, positionAfter } = await import('../engines/logic/chess-board.ts');
  const p = positionAfter((rec.puzzle as ChessPuzzle).fen, (rec.state as ChessState).moves);
  return !!p && legalMoves(p).length > 0;
}

/** The hand-over that continues a paused puzzle, after checking that it is still unfinished and that its play record
 *  can restore it exactly (never "repaired"). */
export async function resumeOf(
  s: LearningSession,
): Promise<{ ok: true; h: PuzzleHandover } | { ok: false; problem: ResumeProblem }> {
  const fresh = (await getSession(s.id)) ?? s;
  if (fresh.status !== 'active') return { ok: false, problem: 'finished' };
  const it = itemOf(fresh);
  if (!isPlayKind(it.kind)) return { ok: true, h: { kind: it.kind, session: fresh } };
  const rec = await getPlay(fresh.id);
  const c = checkPlay(fresh, rec);
  if (!c.ok || !rec) return { ok: false, problem: c.ok ? 'state' : c.problem };
  if (it.kind === 'chess' && !(await legalGame(rec))) return { ok: false, problem: 'state' };
  return { ok: true, h: { kind: it.kind, session: fresh, puzzle: rec.puzzle, state: rec.state } };
}

/** The newest paused session of this very puzzle on this device, ready to continue (null = none, or none that can be
 *  restored). Used when the owner opens the same puzzle again, so its progress is continued rather than started over. */
export async function pausedFor(kind: string, puzzleId: string): Promise<PuzzleHandover | null> {
  const [all, play] = await Promise.all([listSessions(), listPlayIds()]);
  for (const s of all.sort((a, b) => b.updatedAt - a.updatedAt)) {
    const it = s.items[0];
    if (s.status !== 'active' || !it || it.kind !== kind || it.ref.id !== puzzleId || !play.has(s.id)) continue;
    const r = await resumeOf(s);
    if (r.ok) return r.h;
  }
  return null;
}

/** Navigation outside the component (a module function, as startPractice does). */
const go = (hash: string) => {
  if (location.hash === hash) dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
};

/** Hands a puzzle to its page and opens that page. */
export function openPuzzle(h: PuzzleHandover, it: PuzzleItem) {
  setPuzzleResume(h);
  go(routeOf(it));
}

/** Discard: kept in the history as abandoned (never counted), play record removed from this device. */
export async function discardPuzzle(s: LearningSession): Promise<ResumeProblem | null> {
  if (await openElsewhere(s.id)) return 'open';
  await saveSession(discarded(s));
  return null;
}

/** Restart: the paused session is ended with what it holds; the same puzzle opens as a new attempt. */
export async function restartPuzzle(s: LearningSession): Promise<ResumeProblem | null> {
  if (await openElsewhere(s.id)) return 'open';
  const it = itemOf(s);
  let puzzle: unknown;
  if (isPlayKind(it.kind)) {
    const rec = await getPlay(s.id);
    const c = checkPlay(s, rec);
    if (!c.ok || !rec) return c.ok ? 'state' : c.problem;
    puzzle = rec.puzzle;
  }
  await saveSession(ended(s));
  setRestarted({
    id: it.ref.id,
    ...(s.origin?.kind === 'pack' ? { origin: s.origin } : {}),
    ...(it.again || it.kind === 'mental' ? { again: true } : {}),
  });
  openPuzzle({ kind: it.kind, ...(puzzle ? { puzzle } : {}) }, it);
  return null;
}

/** A button that asks once more before acting. */
export function ConfirmBtn({
  label,
  confirm,
  onConfirm,
  icon,
  testId,
}: {
  label: string;
  confirm: string;
  onConfirm: () => void;
  icon?: ReactNode;
  testId: string;
}) {
  const t = useT();
  const [sure, setSure] = useState(false);
  return sure ? (
    <span className="inline-flex flex-wrap items-center gap-1" role="group" aria-label={confirm}>
      <span className="text-xs text-sub">{confirm}</span>
      <Btn
        onClick={() => {
          setSure(false);
          onConfirm();
        }}
        data-testid={`${testId}-confirm`}
      >
        {label}
      </Btn>
      <Btn variant="ghost" onClick={() => setSure(false)}>
        {t('practice.cancel')}
      </Btn>
    </span>
  ) : (
    <Btn variant="ghost" onClick={() => setSure(true)} data-testid={testId}>
      {icon} {label}
    </Btn>
  );
}

function Problem({ problem, onDiscard }: { problem: ResumeProblem; onDiscard?: () => void }) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm" role="status" data-testid="resume-problem">
      <span>{t(`resume.problem.${problem}`)}</span>
      {onDiscard && problem !== 'finished' && problem !== 'open' && (
        <ConfirmBtn
          label={t('resume.discard')}
          confirm={t('resume.discardConfirm')}
          onConfirm={onDiscard}
          icon={<Trash2 size={14} aria-hidden />}
          testId="resume-problem-discard"
        />
      )}
    </div>
  );
}

/** The unfinished puzzles of some types, newest activity first (only those that can be resumed on this device). */
function useUnfinished(kinds?: readonly string[]) {
  const data = useSessionsWithPlay();
  return useMemo(
    () =>
      data
        ? unfinishedSessions(data.sessions, Number.MAX_SAFE_INTEGER, data.play)
            // a puzzle of the owner's own is continued in the puzzle editor, not on the page of its type
            .filter(
              (u) =>
                u.kind === 'puzzle' && (!kinds || (kinds.includes(itemOf(u.session).kind) && !isCustom(u.session))),
            )
            .map((u) => u.session)
        : null,
    [data, kinds],
  );
}

/**
 * Shown when a puzzle page opens with unfinished puzzles of its types (FB-17): resume one, start a new puzzle, or
 * manage them in My Workspace. Lightweight: it lists the puzzles that were unfinished when the page opened, and goes
 * away once the owner resumes one, starts a new one or closes it.
 */
export function ResumeOffer({
  kinds,
  onResume,
  hidden,
}: {
  kinds: readonly string[];
  onResume: (h: PuzzleHandover) => void;
  /** the page is busy with a puzzle: the offer stays out of the way */
  hidden?: boolean;
}) {
  const t = useT();
  const all = useUnfinished(kinds);
  const [ids, setIds] = useState<string[] | null>(null);
  const [closed, setClosed] = useState(false);
  const [chosen, setChosen] = useState('');
  const [problem, setProblem] = useState<{ id: string; p: ResumeProblem } | null>(null);
  // the list is taken once, when the page opens: puzzles started on this visit are not offered back. One that arrives from
  // another device meanwhile is offered too (Release Z)
  if (all && ids === null) setIds(all.map((s) => s.id));
  const list = (all ?? []).filter((s) => ids?.includes(s.id) || (s.cloud?.line ?? 0) > 0);
  if (closed || hidden || !list.length) return null;
  const pick = list.find((s) => s.id === chosen) ?? list[0];
  const resume = async () => {
    setProblem(null);
    const r = await resumeOf(pick);
    if (!r.ok) return setProblem({ id: pick.id, p: r.problem });
    setClosed(true);
    onResume(r.h);
  };
  const discard = async () => {
    const p = await discardPuzzle(pick);
    setProblem(p && { id: pick.id, p });
  };
  return (
    <section
      className="flex flex-col gap-2 rounded-lg border border-accent/40 bg-accent/5 p-3 text-sm"
      aria-label={t('resume.title')}
      data-testid="resume-offer"
    >
      <p className="font-semibold">{list.length === 1 ? t('resume.one') : t('resume.many', { n: list.length })}</p>
      {list.length === 1 ? (
        <p data-testid="resume-label">{puzzleLabel(t, pick)}</p>
      ) : (
        <Field label={t('resume.choose')}>
          <Select value={pick.id} onChange={(e) => setChosen(e.target.value)} data-testid="resume-choose">
            {list.map((s) => (
              <option key={s.id} value={s.id}>
                {puzzleLabel(t, s)}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Btn variant="primary" onClick={() => void resume()} data-testid="resume-go">
          <Play size={14} aria-hidden /> {t('resume.resume')}
        </Btn>
        <Btn onClick={() => setClosed(true)} data-testid="resume-new">
          {t('resume.new')}
        </Btn>
        <a href="#/workspace" className="focus-ring text-accent underline" data-testid="resume-manage">
          {t('resume.manage')}
        </a>
      </div>
      {problem && problem.id === pick.id && <Problem problem={problem.p} onDiscard={() => void discard()} />}
      <p className="text-xs text-sub">{t('resume.localNote')}</p>
    </section>
  );
}

/** My Workspace: the unfinished puzzles and, when the owner continues them on several devices, the versions that were not
 *  continued (Release Z). */
export function UnfinishedPuzzles() {
  const t = useT();
  const sync = usePuzzleSync();
  return (
    <div className="flex flex-col gap-4">
      <PuzzleList />
      {!!sync?.unreadable && <p className="text-sm">{t('version.unreadable', { n: sync.unreadable })}</p>}
      {!!sync?.kept.length && (
        <Suspense fallback={null}>
          <KeptVersions kept={sync.kept} />
        </Suspense>
      )}
    </div>
  );
}

/** What the account knows of an unfinished puzzle, and the choice between two versions. */
function Account({ id, info }: { id: string; info: PuzzleInfo | undefined }) {
  const t = useT();
  if (!info) return null;
  if (needsChoice(info))
    return (
      <Suspense fallback={null}>
        <VersionChoice id={id} info={info} />
      </Suspense>
    );
  return (
    <span className="text-xs text-sub" data-testid="unfinished-account" data-account={info.state}>
      {t(`version.state.${info.state}`)}
      {info.reason && ` (${t(`sync.why.${info.reason}`)})`}
    </span>
  );
}

/** Every unfinished puzzle, filtered by type and sorted by last played (FB-17). */
function PuzzleList() {
  const t = useT();
  const sync = usePuzzleSync();
  const all = useUnfinished();
  const [kind, setKind] = useState('');
  const [order, setOrder] = useState<'new' | 'old'>('new');
  const [problem, setProblem] = useState<{ id: string; p: ResumeProblem } | null>(null);
  if (!all) return null;
  if (!all.length) return <p className="text-sm text-sub">{t('resume.none')}</p>;
  const kinds = [...new Set(all.map((s) => itemOf(s).kind))];
  const list = all
    .filter((s) => !kind || itemOf(s).kind === kind)
    .sort((a, b) => (order === 'new' ? b.updatedAt - a.updatedAt : a.updatedAt - b.updatedAt));
  const resume = async (s: LearningSession) => {
    setProblem(null);
    const r = await resumeOf(s);
    if (!r.ok) return setProblem({ id: s.id, p: r.problem });
    openPuzzle(r.h, itemOf(s));
  };
  const act = async (s: LearningSession, f: typeof discardPuzzle) => {
    setProblem(null);
    const p = await f(s);
    if (p) setProblem({ id: s.id, p });
  };
  return (
    <div className="flex flex-col gap-3" data-testid="unfinished-puzzles">
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t('resume.filter')}>
          <Select value={kind} onChange={(e) => setKind(e.target.value)} data-testid="unfinished-filter">
            <option value="">{t('resume.allTypes')}</option>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {puzzleName(t, k)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('resume.sort')}>
          <Select
            value={order}
            onChange={(e) => setOrder(e.target.value as 'new' | 'old')}
            data-testid="unfinished-sort"
          >
            <option value="new">{t('resume.sortNew')}</option>
            <option value="old">{t('resume.sortOld')}</option>
          </Select>
        </Field>
      </div>
      <ul className="flex flex-col gap-2">
        {list.map((s) => (
          <li
            key={s.id}
            className="flex flex-col gap-1 border-b border-line pb-2 text-sm"
            data-testid="unfinished-item"
            data-kind={itemOf(s).kind}
          >
            <span>{puzzleLabel(t, s)}</span>
            <Account info={sync?.info.get(s.id)} id={s.id} />
            <span className="flex flex-wrap items-center gap-2">
              <Btn variant="primary" onClick={() => void resume(s)} data-testid="unfinished-resume">
                <Play size={14} aria-hidden /> {t('resume.resume')}
              </Btn>
              <ConfirmBtn
                label={t('resume.restart')}
                confirm={t('resume.restartConfirm')}
                onConfirm={() => void act(s, restartPuzzle)}
                icon={<RotateCcw size={14} aria-hidden />}
                testId="unfinished-restart"
              />
              <ConfirmBtn
                label={t('resume.discard')}
                confirm={t(sync?.info.has(s.id) ? 'version.discardConfirm' : 'resume.discardConfirm')}
                onConfirm={() => void act(s, discardPuzzle)}
                icon={<Trash2 size={14} aria-hidden />}
                testId="unfinished-discard"
              />
            </span>
            {problem?.id === s.id && <Problem problem={problem.p} onDiscard={() => void act(s, discardPuzzle)} />}
          </li>
        ))}
      </ul>
      <p className="text-xs text-sub">{t('resume.localNote')}</p>
    </div>
  );
}
