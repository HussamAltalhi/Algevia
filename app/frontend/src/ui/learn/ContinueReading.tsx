// Algevia 4.0 Release Z (G04, G09): lessons and learning paths that are begun, on the Learning Center and on Home.
import '../../i18n/learn.strings.ts';
import { openLessons, openPaths, pathRead } from '../../learn/reading.ts';
import type { LessonRecords } from '../../learn/records.ts';
import type { LearnIndex } from '../../learn/types.ts';
import { useT } from '../kit.tsx';
import { ProgressBar } from '../parts.tsx';
import { Name, useWords } from './names.tsx';
import { LessonRow, lessonHref, textLink } from './shared.tsx';

interface Extent {
  lessons: number;
  paths: number;
  /** one column, for a place that is not as wide as the page */
  narrow?: boolean;
}
/** Null when nothing is begun: the caller says so or leaves the place empty. */
export function continueReading(x: LearnIndex, r: LessonRecords | null, show: Extent = { lessons: 3, paths: 2 }) {
  const lessons = r ? openLessons(x, r).slice(0, show.lessons) : [];
  const paths = r ? openPaths(x, r).slice(0, show.paths) : [];
  return lessons.length || paths.length ? (
    <ContinueReading x={x} lessons={lessons} paths={paths} r={r!} narrow={show.narrow} />
  ) : null;
}
function ContinueReading({
  x,
  lessons,
  paths,
  r,
  narrow = false,
}: {
  x: LearnIndex;
  lessons: ReturnType<typeof openLessons>;
  paths: ReturnType<typeof openPaths>;
  r: LessonRecords;
  narrow?: boolean;
}) {
  const t = useT();
  const w = useWords();
  return (
    <div className="flex flex-col gap-3" data-testid="learn-continue">
      {lessons.length > 0 && (
        <div className={`grid gap-2 ${narrow ? '' : 'sm:grid-cols-2 xl:grid-cols-3'}`}>
          {lessons.map((p) => (
            <LessonRow
              key={p.entry.id}
              entry={p.entry}
              r={r.get(p.entry.id)}
              path={pathRead(x, r, p.entry.id)}
              resume
            />
          ))}
        </div>
      )}
      {paths.length > 0 && (
        <ul className={`grid gap-2 ${narrow ? '' : 'sm:grid-cols-2'}`}>
          {paths.map(({ path, done, next }) => {
            const label = t('learn.finishedOf', { f: done, n: path.lessons.length });
            const at = r.get(next.entry.id)?.place?.part;
            return (
              <li
                key={path.id}
                className="flex flex-col gap-1.5 rounded-lg border border-line bg-surface p-3"
                data-path={path.id}
              >
                <a href={`#/paths?p=${path.id}`} className="focus-ring rounded font-medium hover:underline">
                  <Name b={path.title} />
                </a>
                <span className="text-xs text-sub">{label}</span>
                <ProgressBar value={done} max={path.lessons.length} label={label} />
                <a href={lessonHref(next.entry.id, { path: path.id, at })} className={`${textLink} text-sm`}>
                  {t('learn.next', { name: w(next.entry.title) })}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
