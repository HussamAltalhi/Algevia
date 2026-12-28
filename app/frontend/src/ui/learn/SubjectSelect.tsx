// Algevia 4.0 Release U: one filter for terms, formulas and cards: everything, a whole domain or one subject.
import { findPlace } from '../../learn/content.ts';
import type { LearnIndex } from '../../learn/types.ts';
import { Field, Select, useT } from '../kit.tsx';
import { useWords } from './content.tsx';

/** What a filter needs to know of an entry: its domain and the lessons that use it. */
export interface Placed {
  domain: string;
  lessons: readonly string[];
}
/** `value` is '' (everything), a domain or a subject. An entry belongs to every subject whose lessons use it. */
export const inSubject = (x: LearnIndex, value: string, e: Placed): boolean =>
  !value || value === e.domain || e.lessons.some((l) => findPlace(x, l)?.subject.id === value);

export function SubjectSelect({
  x,
  value,
  onChange,
  entries,
  testId,
}: {
  x: LearnIndex;
  value: string;
  onChange: (v: string) => void;
  /** Only domains and subjects with an entry are offered. */
  entries: readonly Placed[];
  testId: string;
}) {
  const t = useT();
  const w = useWords();
  const has = (v: string) => entries.some((e) => inSubject(x, v, e));
  return (
    <Field label={t('learn.subject')}>
      <Select value={value} onChange={(e) => onChange(e.target.value)} data-testid={testId}>
        <option value="">{t('learn.subject.all')}</option>
        {x.domains
          .filter((d) => has(d.id))
          .map((d) => (
            <optgroup key={d.id} label={w(d.title)}>
              <option value={d.id}>{t('learn.subject.domain', { name: w(d.title) })}</option>
              {d.subjects
                .filter((s) => has(s.id))
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {w(s.title)}
                  </option>
                ))}
            </optgroup>
          ))}
      </Select>
    </Field>
  );
}
