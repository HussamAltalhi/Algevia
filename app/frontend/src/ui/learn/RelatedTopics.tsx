// Related topics (Algevia 4.0 Release Z, G10): one view for lessons, exercise categories, laboratories and tools.
import '../../i18n/learn.strings.ts';
import { useState, type ReactNode } from 'react';
import { loadIndex, useLoaded, type Place } from '../../learn/content.ts';
import { lessonsFor, relatedTo } from '../../learn/related.ts';
import type { LearnIndex } from '../../learn/types.ts';
import { useT } from '../kit.tsx';
import { catName } from '../learning.tsx';
import { Say } from './content.tsx';
import { lessonHref, textLink } from './shared.tsx';

const FIRST = 6;
function Group<T>({ id, list, row }: { id: string; list: T[]; row: (x: T) => ReactNode }) {
  const t = useT();
  const [all, setAll] = useState(false);
  if (!list.length) return null;
  return (
    <section aria-label={t(`learn.rel.${id}`)} data-testid={`related-${id}`}>
      <h3 className="mb-1 text-sm font-semibold">{t(`learn.rel.${id}`)}</h3>
      <ul className="flex flex-col gap-1.5 text-sm">
        {(all ? list : list.slice(0, FIRST)).map((x, i) => (
          <li key={i}>{row(x)}</li>
        ))}
      </ul>
      {list.length > FIRST && !all && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="focus-ring mt-1.5 rounded text-sm text-accent underline underline-offset-2"
        >
          {t('learn.rel.all', { n: list.length })}
        </button>
      )}
    </section>
  );
}
export const lessonRow = (p: Place) => (
  <a href={lessonHref(p.entry.id)} className={textLink} data-lesson={p.entry.id}>
    <Say b={p.entry.title} />
  </a>
);
/** Null when nothing is related. */
export function relatedGroups(x: LearnIndex, lessons: readonly string[], see?: readonly string[], exercises = false) {
  const r = relatedTo(x, lessons, see);
  if (!r.before.length && !r.after.length && !r.see.length) return null;
  return (
    <div className="flex flex-wrap gap-x-10 gap-y-4" data-testid="related">
      <Group id="before" list={r.before} row={lessonRow} />
      <Group id="after" list={r.after} row={lessonRow} />
      <Group id="see" list={r.see} row={lessonRow} />
      {exercises && <Group id="exercises" list={r.exercises} row={(c) => <Category id={c} />} />}
    </div>
  );
}
function Category({ id }: { id: string }) {
  const t = useT();
  return (
    <a href={`#/${id.startsWith('CS') ? 'cs' : 'math'}?c=${id}`} className={textLink} data-category={id}>
      {catName(t, id)}
    </a>
  );
}

/** For an exercise category, loaded when the reader opens it. */
export default function RelatedToCategory({ covers }: { covers: string }) {
  const index = useLoaded('index', loadIndex);
  return index.state === 'ready' ? relatedGroups(index.value, lessonsFor(index.value, covers), [], true) : null;
}
