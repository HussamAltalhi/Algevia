// The way from an exercise category or a puzzle to its explanation (4.0, A01): the published lessons of its topic, or
// the subject when only its other topics have lessons yet. Shows nothing while there is nothing to read.
import { Suspense, useState } from 'react';
import { BookOpenText, FlaskConical } from 'lucide-react';
import { labHref, LABS } from '../labs/registry.ts';
import { viewTitle } from '../labs/views.ts';
import { loadIndex, useLoaded } from '../learn/content.ts';
import { useT } from './kit.tsx';
import { Loading } from './parts.tsx';
import { later } from './later.ts';

const RelatedToCategory = later(() => import('./learn/RelatedTopics.tsx'));

const linkCls = 'focus-ring rounded text-accent underline underline-offset-2 hover:no-underline';

/** The laboratories and tools for an exercise category (4.0 Release W). */
export function LabLink({ category }: { category: string }) {
  const t = useT();
  const labs = LABS.filter((x) => x.categories.includes(category));
  if (!labs.length) return null;
  return (
    <p className="no-print flex flex-wrap items-center gap-x-2 gap-y-1 text-sm" data-testid="lab-link">
      <FlaskConical size={16} className="text-accent" aria-hidden />
      <span className="text-sub">{t('learnlink.lab')}</span>
      {labs.map((x) => (
        <a key={x.id} href={labHref(x, x.at[category])} className={linkCls}>
          {viewTitle(x, x.at[category])[t.lang]}
        </a>
      ))}
    </p>
  );
}

/** G10: what the lessons of an exercise category build on and lead to, on request. */
export function RelatedLink({ covers }: { covers: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <details
      className="no-print text-sm"
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      data-testid="related-link"
    >
      <summary className="focus-ring w-fit cursor-pointer rounded text-sub hover:text-ink">
        {t('learnlink.related')}
      </summary>
      {open && (
        <div className="mt-2">
          <Suspense fallback={<Loading lines={2} />}>
            <RelatedToCategory key={covers} covers={covers} />
          </Suspense>
        </div>
      )}
    </details>
  );
}

export function LessonLink({ covers }: { covers: string }) {
  const t = useT();
  const index = useLoaded('index', loadIndex);
  if (index.state !== 'ready') return null;
  for (const d of index.value.domains)
    for (const s of d.subjects) {
      const topic = s.topics.find((x) => x.covers?.includes(covers));
      if (!topic) continue;
      const links = topic.lessons.length
        ? topic.lessons.map((l) => ({ href: `#/learn?l=${l.id}`, title: l.title }))
        : s.topics.some((x) => x.lessons.length)
          ? [{ href: `#/learn?s=${s.id}`, title: s.title }]
          : [];
      if (!links.length) return null;
      return (
        <p className="no-print flex flex-wrap items-center gap-x-2 gap-y-1 text-sm" data-testid="lesson-link">
          <BookOpenText size={16} className="text-accent" aria-hidden />
          <span className="text-sub">{t(topic.lessons.length ? 'learnlink.lesson' : 'learnlink.subject')}</span>
          {links.map((l) => (
            <a key={l.href} href={l.href} className={linkCls}>
              {l.title[t.lang]}
            </a>
          ))}
        </p>
      );
    }
  return null;
}
