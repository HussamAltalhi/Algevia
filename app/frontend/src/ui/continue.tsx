// Release N (D-76): "Continue learning" — every unfinished session that can be resumed (tests, paused practice in
// mathematics or Computer Science, paused puzzles), on Home and, without the puzzles, in My Workspace (these are listed
// there by resume.tsx). Resuming hands the same session over (learning/continuity.ts); "End" completes it with what it
// holds. Nothing here finalises a session by itself.
import { useState } from 'react';
import { Play } from 'lucide-react';
import { ended, resolveBatch, unfinishedSessions, type Unfinished } from '../learning/continuity.ts';
import { setLaunch } from '../learning/launch.ts';
import { openElsewhere } from '../learning/puzzlesync.ts';
import { saveSession, useSessionsWithPlay } from '../learning/store.ts';
import type { LearningSession } from '../learning/types.ts';
import { stillHere } from './arrive.ts';
import { Btn, ConfirmBtn, useT } from './kit.tsx';
import { openPuzzle, puzzleLabel, resumeOf } from './resume.tsx';
import { isCs, sessionLine, stamp, testLine, type T } from './sessionname.ts';

/** Navigation outside the component (a module function, as startPractice does). */
const go = (hash: string) => void (location.hash = hash);

export function unfinishedLabel(t: T, u: Unfinished): string {
  if (u.kind === 'test') return testLine(t, u.session, u.answered, Date.now());
  const when = stamp(t, u.session.updatedAt);
  if (u.kind === 'practice')
    return t(isCs(u.session) ? 'cont.practiceCs' : 'cont.practice', {
      a: u.tried,
      n: u.total,
      when,
      origin: u.session.origin ? ` · ${t(`cont.origin.${u.session.origin.kind}`)}` : '',
    });
  return puzzleLabel(t, u.session);
}

/** The last sessions, each in one line that opens its result. */
export function RecentActivity({
  sessions,
  max,
  testId,
}: {
  sessions: LearningSession[];
  max: number;
  testId: string;
}) {
  const t = useT();
  const list = sessions.filter((s) => s.status !== 'abandoned').slice(0, max);
  if (!list.length) return <p className="text-sm text-sub">{t('ws.recent.none')}</p>;
  return (
    <ul className="flex flex-col gap-1 text-sm" data-testid={testId}>
      {list.map((s) => (
        <li key={s.id} data-session={s.id}>
          <a href={`#/history?s=${s.id}`} className="focus-ring rounded hover:underline">
            {sessionLine(t, s)}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function ContinueList({
  sessions,
  max,
  kinds,
}: {
  sessions: LearningSession[];
  max?: number;
  /** only these; all when absent */
  kinds?: readonly Unfinished['kind'][];
}) {
  const t = useT();
  // 3.5.1: a paused Sudoku, crossword, word search, number search, sliding or memory puzzle needs its play record
  const play = useSessionsWithPlay()?.play;
  const list = unfinishedSessions(sessions, max, play, kinds);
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
    const here = stillHere();
    const r = await resolveBatch(s.batch ?? []);
    setBusy(null);
    if (!here()) return;
    if (r.missing) {
      setNotice(t(r.offline ? 'assess.resumeOffline' : 'assess.resumeMissing'));
      return;
    }
    setLaunch({ activity: 'practice', exercises: r.exercises, origin: s.origin, resumeSession: s });
    go(isCs(s) ? '#/cs' : '#/math');
  };
  const end = async (u: Unfinished) => {
    const elsewhere = u.kind === 'puzzle' && (await openElsewhere(u.session.id));
    setNotice(elsewhere ? t('resume.problem.open') : null);
    if (!elsewhere) await saveSession(ended(u.session));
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
              <ConfirmBtn
                label={t('cont.end')}
                confirm={t('cont.endConfirm')}
                onConfirm={() => void end(u)}
                testId="continue-end"
              />
            )}
          </li>
        ))}
      </ul>
      {notice && (
        <p className="text-sm text-sub" role="status">
          {notice}
        </p>
      )}
      {list.some((u) => u.kind === 'practice') && <p className="text-xs text-sub">{t('cont.note')}</p>}
    </div>
  );
}
