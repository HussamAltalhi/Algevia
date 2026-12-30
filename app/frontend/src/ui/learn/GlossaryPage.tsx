// Algevia 4.0 Release T (A05): the Arabic–English glossary. Both terms are always shown, whatever the reading language,
// and the search reads both. #/glossary?t=<term> opens one term.
import { useMemo } from 'react';
import { findPlace, loadIndex, loadReferences, useLoaded } from '../../learn/content.ts';
import type { DomainReference, LearnIndex } from '../../learn/types.ts';
import { Card, useT } from '../kit.tsx';
import { PageHeader } from '../parts.tsx';
import { BookmarkButton } from './BookmarkButton.tsx';
import { Say, Txt } from './content.tsx';
import { ReadingSelect, Show, useWords } from './names.tsx';
import { Finder } from './Finder.tsx';
import { lessonHref, textLink } from './shared.tsx';

function Terms({ x, all, missing }: { x: LearnIndex; all: DomainReference[]; missing: string[] }) {
  const t = useT();
  const w = useWords();
  const other = t.lang === 'ar' ? 'en' : 'ar';
  const terms = useMemo(
    () =>
      all
        .flatMap((r) => r.terms.map((y) => ({ ...y, domain: r.id })))
        .sort((a, b) => a.term[t.lang].localeCompare(b.term[t.lang], t.lang)),
    [all, t.lang],
  );
  const named = useMemo(() => new Map(terms.map((r) => [r.id, r])), [terms]);
  return (
    <Finder
      kind="glossary"
      param="t"
      x={x}
      missing={missing}
      entries={terms}
      found={(r) => ({
        title: r.term[t.lang],
        also: [r.term[other], r.abbr ?? ''],
        text: `${r.definition.en} ${r.definition.ar}`,
      })}
    >
      {(shown, _wanted, again) => (
        <Card>
          <dl className="flex flex-col divide-y divide-line">
            {shown.map((r) => {
              // under the subject they belong to: what a word means depends on its field
              const lessons = r.lessons.flatMap((l) => findPlace(x, l) ?? []);
              const subjects = [...new Map(lessons.map((p) => [p.subject.id, p.subject])).values()];
              const related = (r.related ?? []).flatMap((id) => named.get(id) ?? []);
              return (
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
                    {subjects.map((s) => (
                      <p key={s.id} className="flex flex-wrap gap-x-3 gap-y-1 text-sm" data-subject={s.id}>
                        <span className="text-sub">{`${w(s.title)}:`}</span>
                        {lessons
                          .filter((p) => p.subject.id === s.id)
                          .map((p) => (
                            <a key={p.entry.id} href={lessonHref(p.entry.id)} className={textLink}>
                              {w(p.entry.title)}
                            </a>
                          ))}
                      </p>
                    ))}
                    {!subjects.length && (
                      <p className="text-sm text-sub">{w(x.domains.find((d) => d.id === r.domain)!.title)}</p>
                    )}
                    {related.length > 0 && (
                      <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
                        <span className="text-sub">{t('glossary.see')}</span>
                        {related.map((o) => (
                          <a key={o.id} href={`#/glossary?t=${o.id}`} onClick={() => again(o.id)} className={textLink}>
                            <Say b={o.term} />
                          </a>
                        ))}
                      </p>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        </Card>
      )}
    </Finder>
  );
}

export default function GlossaryPage() {
  const t = useT();
  const got = useLoaded('refs', () => Promise.all([loadIndex(), loadReferences()]).then(([x, r]) => ({ x, ...r })));
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="glossary" title={t('nav.glossary')} actions={<ReadingSelect />} />
      <Show of={got}>{(v) => <Terms {...v} />}</Show>
    </div>
  );
}
