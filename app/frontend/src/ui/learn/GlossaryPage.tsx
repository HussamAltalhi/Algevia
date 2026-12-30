// Algevia 4.0 Release T (A05): the Arabic–English glossary. Both terms are always shown, whatever the reading language,
// and the search reads both. #/glossary?t=<term> opens one term.
import { useState } from 'react';
import { findPlace, loadIndex, loadReferences, useLoaded } from '../../learn/content.ts';
import { Card, useT } from '../kit.tsx';
import { EmptyState, PageHeader } from '../parts.tsx';
import { normalizeText } from '../search.ts';
import { useHashValue } from '../useHashParam.ts';
import { BookmarkButton } from './BookmarkButton.tsx';
import { ReadingSelect, Say, Show, Txt, useWords } from './content.tsx';
import { lessonHref, MissingNote, SearchField, textLink } from './shared.tsx';
import { inSubject, SubjectSelect } from './SubjectSelect.tsx';

export default function GlossaryPage() {
  const t = useT();
  const other = t.lang === 'ar' ? 'en' : 'ar';
  const w = useWords();
  const wanted = useHashValue('t');
  const [q, setQ] = useState('');
  const [subject, setSubject] = useState('');
  const got = useLoaded('refs', () => Promise.all([loadIndex(), loadReferences()]).then(([x, r]) => ({ x, ...r })));
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="glossary" title={t('nav.glossary')} actions={<ReadingSelect />} />
      <Show of={got}>
        {({ x, all, missing }) => {
          const terms = all.flatMap((r) => r.terms.map((y) => ({ ...y, domain: r.id })));
          const key = normalizeText(q);
          const shown = terms
            .filter((r) =>
              wanted && !q
                ? r.id === wanted
                : inSubject(x, subject, r) &&
                  normalizeText([r.term.en, r.term.ar, r.abbr ?? ''].join(' ')).includes(key),
            )
            .sort((a, b) => w(a.term).localeCompare(w(b.term), t.lang));
          return (
            <>
              <div className="flex flex-wrap items-end gap-3">
                <SearchField value={q} onChange={setQ} label={t('glossary.search')} testId="term-search" />
                <SubjectSelect
                  x={x}
                  value={subject}
                  onChange={(v) => {
                    setSubject(v);
                    if (wanted) location.hash = '#/glossary';
                  }}
                  entries={terms}
                  testId="term-subject"
                />
                <span className="pb-1.5 text-sm text-sub" role="status">
                  {t('glossary.count', { n: shown.length })}
                </span>
                {wanted && !q && (
                  <a href="#/glossary" className={`${textLink} pb-1.5 text-sm`}>
                    {t('glossary.all')}
                  </a>
                )}
              </div>
              <MissingNote x={x} missing={missing} />
              {shown.length ? (
                <Card>
                  <dl className="flex flex-col divide-y divide-line">
                    {shown.map((r) => (
                      <div key={r.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0" data-term={r.id}>
                        <dt className="flex items-start gap-2 font-semibold">
                          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
                            <bdi lang={t.lang}>{r.term[t.lang]}</bdi>
                            <bdi lang={other}>{r.term[other]}</bdi>
                            {r.abbr && <span className="text-sm font-normal text-sub">{r.abbr}</span>}
                          </span>
                          <BookmarkButton of={{ type: 'term', id: r.id, title: r.term }} />
                        </dt>
                        <dd className="flex flex-col gap-1">
                          <Txt b={r.definition} as="div" />
                          {r.context && <Txt b={r.context} as="div" className="text-sm text-sub" />}
                          {(r.lessons.length > 0 || r.related) && (
                            <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
                              {r.lessons.flatMap((l) => {
                                const p = findPlace(x, l);
                                return p ? (
                                  <a key={l} href={lessonHref(l)} className={textLink}>
                                    {w(p.entry.title)}
                                  </a>
                                ) : (
                                  []
                                );
                              })}
                              {r.related?.flatMap((id) => {
                                const o = terms.find((y) => y.id === id);
                                return o ? (
                                  <a key={id} href={`#/glossary?t=${id}`} onClick={() => setQ('')} className={textLink}>
                                    <Say b={o.term} />
                                  </a>
                                ) : (
                                  []
                                );
                              })}
                            </p>
                          )}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </Card>
              ) : (
                <EmptyState>{t('learn.nothing')}</EmptyState>
              )}
            </>
          );
        }}
      </Show>
    </div>
  );
}
