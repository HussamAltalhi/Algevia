// Titles, names, the reading language and the loading states of the Learn pages. No formula is drawn here, so that a page
// that only names lessons (Home, the paths, the study plan) does not load the formula renderer (Release AA, D-90).
import '../../i18n/learn.strings.ts';
import type { ReactNode } from 'react';
import type { Loaded } from '../../learn/content.ts';
import type { Bi } from '../../learn/types.ts';
import type { Lang } from '../../i18n/strings.ts';
import { READING, setLayout, useLayout, type Reading } from '../../settings/layout.ts';
import { Btn, Field, Select, useT } from '../kit.tsx';
import { Alert, Loading } from '../parts.tsx';

/** The languages the content is read in: one, or both with the language of the interface first. */
export function useReading(): Lang[] {
  const t = useT();
  const { reading } = useLayout();
  if (reading === 'both') return t.lang === 'ar' ? ['ar', 'en'] : ['en', 'ar'];
  return [reading === 'app' ? t.lang : reading];
}
export function ReadingSelect() {
  const t = useT();
  const { reading } = useLayout();
  return (
    <Field label={t('learn.reading')} className="!flex-row items-center gap-2">
      <Select
        value={reading}
        onChange={(e) => setLayout({ reading: e.target.value as Reading })}
        data-testid="reading-mode"
      >
        {READING.map((r) => (
          <option key={r} value={r}>
            {t(`learn.reading.${r}`)}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** Sizes such as 2×3, dates such as 2028-04-10, and C#: among Arabic words a browser would turn them round. */
const FROM_LEFT = /(\d+(?:[.,]\d+)*(?:×\d+(?:[.,]\d+)*)+|\d{4}-\d\d-\d\d|C#)/;
export const words = (s: string) =>
  s.split(FROM_LEFT).map((x, i) =>
    i % 2 ? (
      <bdi key={i} dir="ltr">
        {x}
      </bdi>
    ) : (
      x
    ),
  );
export const attrs = (l: Lang) => ({ lang: l, dir: l === 'ar' ? 'rtl' : 'ltr' }) as const;

/** The title of a domain, subject, topic, lesson or path, or the name of a concept, inside a line, a heading or a button; the
 *  second language follows below, smaller. These never hold a formula or code (tests/unit/catalog.test.ts). Every other text
 *  may hold one, also the title of a section or an example: `Say` (content.tsx) shows it. */
export function Name({ b, text = words }: { b: Bi; text?: (s: string) => ReactNode }) {
  const [first, second] = useReading();
  return (
    <span className="inline-flex min-w-0 flex-col align-top">
      <bdi {...attrs(first)}>{text(b[first])}</bdi>
      {second && (
        <bdi {...attrs(second)} className="text-[0.92em] font-normal text-sub">
          {text(b[second])}
        </bdi>
      )}
    </span>
  );
}
/** Plain words in the language of the interface, for labels and lists outside the reading mode. */
export const useWords = () => {
  const t = useT();
  return (b: Bi) => b[t.lang];
};

/** Says how many lessons of a list could not be read (learn/content.ts, loadLessons). */
export function SomeMissing({ list }: { list: readonly unknown[] }) {
  const t = useT();
  const n = list.filter((l) => !l).length;
  return n > 0 ? (
    <Alert tone="warning" testId="lessons-missing">
      {t('learn.someMissing', { n })}
    </Alert>
  ) : null;
}
/** Shows what was loaded; while loading, or when it failed, says so and offers another try. */
export function Show<T>({
  of,
  children,
  lines = 6,
}: {
  of: Loaded<T> & { retry: () => void };
  children: (value: T) => ReactNode;
  lines?: number;
}) {
  const t = useT();
  if (of.state === 'loading') return <Loading lines={lines} />;
  if (of.state === 'ready') return children(of.value);
  return (
    <Alert tone={of.offline ? 'warning' : 'danger'} testId="learn-failed">
      <p>{t(of.offline ? 'learn.offline' : 'learn.failed')}</p>
      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Btn onClick={of.retry}>{t('error.page.retry')}</Btn>
        {of.offline && (
          <a href="#/offline" className="focus-ring rounded text-accent underline underline-offset-2">
            {t('nav.offline')}
          </a>
        )}
      </p>
    </Alert>
  );
}
