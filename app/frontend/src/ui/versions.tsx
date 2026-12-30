// Algevia 4.0 Release Z (G06, D-89): what the owner sees of a puzzle that was continued on several devices: the choice
// between two versions, and the versions that were not continued (docs/cloud/OFFLINE_SYNC.md §18). Loaded only when there is
// something to show.
import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { PuzzleInfo, VersionFacts } from '../cloud/puzzle-rules.ts';
import { reopenPage } from '../learning/launch.ts';
import { puzzleSync, useOpenHere, usePuzzleSync, type KeptPuzzle } from '../learning/puzzlesync.ts';
import { getSession } from '../learning/store.ts';
import { isOpenPuzzle, type LearningSession, type PuzzleItem } from '../learning/types.ts';
import '../i18n/versions.strings.ts';
import { Btn, useT } from './kit.tsx';
import { fmtTime } from './logic/shared.tsx';
import { notify } from './overlay.tsx';
import { FieldError, TableFrame } from './parts.tsx';
import { ConfirmBtn, openPuzzle, puzzleLabel, resumeOf } from './resume.tsx';

const ROWS: readonly [string, (v: VersionFacts, lang: 'ar' | 'en') => string][] = [
  ['version.progress', (v) => `${v.correct} / ${v.total}`],
  ['version.time', (v) => fmtTime(v.activeMs)],
  ['version.hints', (v) => String(v.hints)],
  [
    'version.played',
    (v, lang) =>
      new Date(v.updatedAt).toLocaleString(lang, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
  ],
];

/** The page that showed a puzzle starts again: with `s`, or without a puzzle when it is over. */
async function showAgain(s: LearningSession | null | undefined): Promise<void> {
  const r = s && isOpenPuzzle(s) ? await resumeOf(s) : null;
  if (s && r?.ok) openPuzzle(r.h, s.items[0] as PuzzleItem);
  reopenPage();
}

/** Two versions of one unfinished puzzle side by side. */
export function VersionChoice({ id, info }: { id: string; info: PuzzleInfo }) {
  const t = useT();
  const here = useOpenHere().includes(id);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { state, mine, theirs } = info;
  const choose = async (which: 'mine' | 'theirs') => {
    setBusy(true);
    setProblem(null);
    try {
      const s = await puzzleSync()?.choose(id, which);
      if (s === 'open') return setProblem('resume.problem.open');
      if (which === 'theirs' && here) await showAgain(s);
    } catch {
      setProblem('version.error');
      if (which === 'mine' || !here) return;
      // the page has let go of the puzzle already: it goes on with what is stored
      notify(t('version.error'), 'danger');
      await showAgain(await getSession(id));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-2 text-sm" data-testid="version-choice" data-state={state}>
      <p className="font-semibold">{t(`version.title.${state}`)}</p>
      <p>{t(`version.text.${state}`)}</p>
      {mine && theirs && (
        <TableFrame label={t(`version.title.${state}`)}>
          <table className="w-full max-w-md text-start text-sm">
            <thead>
              <tr>
                <td />
                <th scope="col" className="px-2 py-1 text-start font-medium">
                  {t('version.mine')}
                </th>
                <th scope="col" className="px-2 py-1 text-start font-medium">
                  {t('version.theirs')}
                </th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([key, text]) => (
                <tr key={key} className="border-t border-line">
                  <th scope="row" className="py-1 pe-2 text-start font-normal text-sub">
                    {t(key)}
                  </th>
                  {[mine, theirs].map((v, i) => (
                    <td key={i} className="px-2 py-1 tabular-nums" data-testid={i ? 'version-theirs' : 'version-mine'}>
                      <bdi>{text(v, t.lang)}</bdi>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
      )}
      <div className="flex flex-wrap gap-2">
        {state === 'ended' ? (
          <Btn variant="primary" disabled={busy} onClick={() => void choose('theirs')} data-testid="version-take">
            {t('version.close')}
          </Btn>
        ) : (
          <>
            <Btn
              variant={state === 'newer' ? 'primary' : 'default'}
              disabled={busy}
              onClick={() => void choose('theirs')}
              data-testid="version-take"
            >
              {t(state === 'newer' ? 'version.take' : 'version.keepTheirs')}
            </Btn>
            <Btn disabled={busy} onClick={() => void choose('mine')} data-testid="version-stay">
              {t(state === 'newer' ? 'version.stay' : 'version.keepMine')}
            </Btn>
          </>
        )}
      </div>
      {problem && <FieldError testId="version-problem">{t(problem)}</FieldError>}
    </div>
  );
}

/** Above the page while a puzzle on it has another version (App). */
export default function VersionBar({ id }: { id: string }) {
  const info = usePuzzleSync()?.info.get(id);
  if (!info) return null;
  return (
    <section
      role="status"
      className="no-print mb-3 rounded-lg border border-warning/50 bg-warning-soft p-3"
      data-testid="version-bar"
    >
      <VersionChoice id={id} info={info} />
    </section>
  );
}

/** My Workspace: the versions that were not continued. */
export function KeptVersions({ kept }: { kept: readonly KeptPuzzle[] }) {
  const t = useT();
  const [problem, setProblem] = useState<{ id: string; text: string } | null>(null);
  const open = async (k: KeptPuzzle) => {
    setProblem(null);
    try {
      const s = await puzzleSync()?.openKept(k.id);
      if (!s) return;
      const r = await resumeOf(s);
      if (r.ok) openPuzzle(r.h, s.items[0] as PuzzleItem);
      else setProblem({ id: k.id, text: `resume.problem.${r.problem}` });
    } catch {
      setProblem({ id: k.id, text: 'version.error' });
    }
  };
  return (
    <section className="flex flex-col gap-2" aria-label={t('version.kept')} data-testid="kept-versions">
      <h3 className="text-sm font-semibold">{t('version.kept')}</h3>
      <p className="text-xs text-sub">{t('version.keptNote')}</p>
      <ul className="flex flex-col gap-2">
        {kept.map((k) => (
          <li key={k.id} className="flex flex-col gap-1 border-b border-line pb-2 text-sm" data-testid="kept-version">
            <span>{puzzleLabel(t, k.session)}</span>
            <span className="text-xs text-sub">{t(`version.why.${k.why}`)}</span>
            <span className="flex flex-wrap items-center gap-2">
              <Btn onClick={() => void open(k)} data-testid="kept-open">
                {t('version.openKept')}
              </Btn>
              <ConfirmBtn
                label={t('version.delete')}
                confirm={t('version.deleteConfirm')}
                onConfirm={() => void puzzleSync()?.deleteKept(k.id)}
                icon={<Trash2 size={14} aria-hidden />}
                testId="kept-delete"
              />
            </span>
            {problem?.id === k.id && <FieldError>{t(problem.text)}</FieldError>}
          </li>
        ))}
      </ul>
    </section>
  );
}
