// The parts of Home about what was begun and done: unfinished learning, unfinished puzzles, the last results, and the
// categories used last.
import { Suspense, useMemo } from 'react';
import { unfinishedSessions } from '../../learning/continuity.ts';
import { useSessionsWithPlay } from '../../learning/store.ts';
import { getRecent, useFavorites } from '../../settings/store.ts';
import { ContinueList, RecentActivity } from '../continue.tsx';
import { useT } from '../kit.tsx';
import { catName } from '../learning.tsx';
import { EmptyState, Loading } from '../parts.tsx';
import { LINK, Part, Waiting } from './Part.tsx';
import type { HomeData } from './widgets.ts';
import { later } from '../later.ts';

const Reading = later(() => import('./Learning.tsx').then((m) => ({ default: m.Reading })));

const SHOWN = 3;
const LEARNING = ['test', 'practice'] as const;
const PUZZLE = ['puzzle'] as const;

export function Continue({ h }: { h: HomeData }) {
  const t = useT();
  const { sessions, lessons } = h.k;
  const begun = unfinishedSessions(sessions, 1, undefined, LEARNING).length > 0;
  const nothing = begun ? null : (
    <EmptyState action={{ href: '#/learn', label: t('nav.learn') }} testId="home-nothing-begun">
      {t('ws.continue.none')}
    </EmptyState>
  );
  return (
    <Part w="continue">
      <div className="flex flex-col gap-4">
        <ContinueList sessions={sessions} max={SHOWN} kinds={LEARNING} />
        {lessons.size > 0 ? (
          <Suspense fallback={<Loading lines={2} />}>
            <Reading h={h} nothing={nothing} />
          </Suspense>
        ) : (
          nothing
        )}
      </div>
    </Part>
  );
}

export function Puzzles({ h }: { h: HomeData }) {
  const t = useT();
  const stored = useSessionsWithPlay();
  if (!stored) return <Waiting w="puzzles" />;
  const n = unfinishedSessions(h.k.sessions, Infinity, stored.play, PUZZLE).length;
  return (
    <Part
      w="puzzles"
      actions={
        n > SHOWN && (
          <a href="#/workspace" className={LINK}>
            {t('home.puzzles.all', { n })}
          </a>
        )
      }
    >
      {n ? (
        <ContinueList sessions={h.k.sessions} max={SHOWN} kinds={PUZZLE} />
      ) : (
        <EmptyState action={{ href: '#/pack', label: t('nav.pack') }}>{t('resume.none')}</EmptyState>
      )}
    </Part>
  );
}

/** Finished sessions only: the unfinished ones stand in the two parts above. */
export function Results({ h }: { h: HomeData }) {
  const t = useT();
  const done = useMemo(() => h.k.sessions.filter((s) => s.status === 'completed'), [h]);
  return (
    <Part
      w="results"
      actions={
        <a href="#/history" className={LINK}>
          {t('nav.history')}
        </a>
      }
    >
      <RecentActivity sessions={done} max={5} testId="home-results" />
    </Part>
  );
}

export function Recent() {
  const t = useT();
  const favorites = useFavorites();
  const categories = getRecent();
  return (
    <Part w="recent">
      <dl className="flex flex-col gap-3 text-sm">
        <div>
          <dt className="text-sub">{t('dash.recent')}</dt>
          <dd>
            {categories.length ? (
              <ul className="flex flex-wrap gap-x-4 gap-y-1" data-testid="home-categories">
                {categories.map((c) => (
                  <li key={c}>
                    <a href={`#/${/^CS\d/.test(c) ? 'cs' : 'math'}?c=${c}`} className={LINK}>
                      {catName(t, c)}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              t('common.none')
            )}
          </dd>
        </div>
        <div>
          <dt className="text-sub">{t('dash.favorites')}</dt>
          <dd>
            <a href="#/favorites" className={`${LINK} tabular-nums`}>
              {favorites.length}
            </a>
          </dd>
        </div>
      </dl>
    </Part>
  );
}
