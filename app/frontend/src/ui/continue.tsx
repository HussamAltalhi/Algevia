// Release N (D-76): "Continue learning" — every unfinished session that can be resumed (tests, paused practice in
// mathematics or Computer Science, paused logic boards), on Home and in My Workspace. Resuming hands the same session
// over (learning/continuity.ts); "End" completes it with what it holds. Nothing here finalises a session by itself.
import { useState } from 'react';
import { Play } from 'lucide-react';
import { ended, resolveBatch, unfinishedSessions, type Unfinished } from '../learning/continuity.ts';
import { setLaunch } from '../learning/launch.ts';
import { deletePlay, saveSession, useSessionsWithPlay } from '../learning/store.ts';
import type { LearningSession } from '../learning/types.ts';
import { Btn, useT } from './kit.tsx';
import { openPuzzle, puzzleLabel, resumeOf } from './resume.tsx';

type T = ReturnType<typeof useT>;

const isCs = (s: LearningSession) => {
  const cats = (s.batch ?? s.items.flatMap((i) => (i.kind === 'math' ? [i.ref] : []))).map((r) => r.category);
  return cats.length > 0 && cats.every((c) => /^CS\d/.test(c));
};

/** Navigation outside the component (a module function, as startPractice does). */
const go = (hash: string) => void (location.hash = hash);

/** The name of an activity: mathematics, a printable puzzle or a logic puzzle kind. */
export function activityName(t: T, activity: string): string {
  if (activity === 'math') return t('perf.activity.math');
  if (activity === 'sudoku') return t('nav.sudoku');
  if (activity === 'crossword') return t('nav.crosswords');
  if (activity === 'wordsearch') return t('nav.wordsearch');
  return t(`logic.kind.${activity}`);
}

/** One line about a recorded session (My Workspace, recent activity). */
export function sessionLine(t: T, s: LearningSession): string {
  const when = new Date(s.startedAt).toLocaleString(t.lang === 'ar' ? 'ar' : 'en', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  const sum = s.summary;
  const what =
    s.activity === 'math'
      ? `${t(isCs(s) ? 'nav.cs' : 'perf.activity.math')} · ${t(s.mode === 'test' ? 'prog.mode.test' : 'prog.mode.practice')}`
      : activityName(t, s.activity);
  const result =
    sum.kind === 'math'
      ? t('ws.recent.math', { a: sum.answered, c: sum.correct })
      : sum.completed
        ? t('ws.recent.solved')
        : t('ws.recent.progress', { a: sum.correct, n: sum.total });
  return `${what} · ${result} · ${when}`;
}

export function unfinishedLabel(t: T, u: Unfinished): string {
  const when = new Date(u.session.updatedAt).toLocaleString(t.lang === 'ar' ? 'ar' : 'en', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  if (u.kind === 'test') return t('cont.test', { a: u.answered, n: u.total, when });
  if (u.kind === 'practice')
    return t(isCs(u.session) ? 'cont.practiceCs' : 'cont.practice', {
      a: u.tried,
      n: u.total,
      when,
      origin: u.session.origin ? ` · ${t(`cont.origin.${u.session.origin.kind}`)}` : '',
    });
  return puzzleLabel(t, u.session);
}

export function ContinueList({ sessions, max }: { sessions: LearningSession[]; max?: number }) {
  const t = useT();
  // 3.5.1: a paused Sudoku, crossword, word search, number search, sliding or memory puzzle needs its play record
  const play = useSessionsWithPlay()?.play;
  const list = unfinishedSessions(sessions, max, play);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  if (!list.length) return null;

  const open = async (u: Unfinished) => {
    setNotice(null);
    const s = u.session;
    if (u.kind === 'test') {
      setLaunch({ activity: 'test', exercises: [], resume: s.id });
      go(isCs(s) ? '#/cs' : '#/math');
      return;
    }
    if (u.kind === 'puzzle') {
      const r = await resumeOf(s);
      if (!r.ok) {
        setNotice(t(`resume.problem.${r.problem}`));
        return;
      }
      openPuzzle(r.h, u.item);
      return;
    }
    setBusy(s.id);
    const r = await resolveBatch(s.batch ?? []);
    setBusy(null);
    if (r.missing) {
      setNotice(t(r.offline ? 'assess.resumeOffline' : 'assess.resumeMissing'));
      return;
    }
    setLaunch({ activity: 'practice', exercises: r.exercises, origin: s.origin, resumeSession: s });
    go(isCs(s) ? '#/cs' : '#/math');
  };

  return (
    <div className="flex flex-col gap-2" data-testid="continue-list">
      <ul className="flex flex-col gap-2">
        {list.map((u) => (
          <li
            key={u.session.id}
            className="flex flex-wrap items-center gap-2 text-sm"
            data-testid="continue-item"
            data-kind={u.kind}
          >
            <span className="min-w-0 flex-1 basis-40">{unfinishedLabel(t, u)}</span>
            <Btn
              variant="primary"
              onClick={() => void open(u)}
              disabled={busy === u.session.id}
              data-testid={u.kind === 'test' ? 'home-resume' : 'continue-resume'}
            >
              <Play size={14} aria-hidden /> {t(u.kind === 'test' ? 'home.resume' : 'cont.resume')}
            </Btn>
            {u.kind !== 'test' && (
              <Btn
                variant="ghost"
                onClick={() => void saveSession(ended(u.session)).then(() => deletePlay(u.session.id))}
                data-testid="continue-end"
              >
                {t('cont.end')}
              </Btn>
            )}
          </li>
        ))}
      </ul>
      {notice && (
        <p className="text-sm text-sub" role="status">
          {notice}
        </p>
      )}
      <p className="text-xs text-sub">{t('cont.note')}</p>
    </div>
  );
}
