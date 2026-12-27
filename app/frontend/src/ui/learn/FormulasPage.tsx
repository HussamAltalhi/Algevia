// Algevia 4.0 Release T (A04): the formula library. #/formulas?f=<formula> opens one entry.
import { useState } from 'react';
import { loadReferences, useLoaded, loadIndex, findPlace } from '../../learn/content.ts';
import type { LearnIndex, PubFormula } from '../../learn/types.ts';
import { Btn, Card, Field, MathTex, Select, useT } from '../kit.tsx';
import { EmptyState, PageHeader } from '../parts.tsx';
import { normalizeText } from '../search.ts';
import { useHashValue } from '../useHashParam.ts';
import { ReadingSelect, Say, Show, Txt, useWords } from './content.tsx';
import { ExampleView } from './LessonView.tsx';
import { lessonHref, MissingNote, SearchField, textLink } from './shared.tsx';

function Formula({ f, x, open, onToggle }: { f: PubFormula; x: LearnIndex; open: boolean; onToggle: () => void }) {
  const t = useT();
  const w = useWords();
  const list = (key: string, items: PubFormula['conditions'] | undefined) =>
    items?.length ? (
      <div>
        <h3 className="text-sm font-semibold">{t(key)}</h3>
        <ul className="flex list-disc flex-col gap-1 ps-5">
          {items.map((b, i) => (
            <li key={i}>
              <Txt b={b} as="div" />
            </li>
          ))}
        </ul>
      </div>
    ) : null;
  return (
    <Card
      title={<Say b={f.name} />}
      actions={
        <Btn variant="ghost" onClick={onToggle} aria-expanded={open} data-testid="formula-toggle">
          {t(open ? 'formulas.less' : 'formulas.more')}
        </Btn>
      }
    >
      <div className="flex flex-col gap-3" data-testid="formula" data-formula={f.id}>
        <MathTex tex={f.tex} display />
        {open && (
          <>
            <div>
              <h3 className="text-sm font-semibold">{t('formulas.variables')}</h3>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
                {f.variables.map((v) => (
                  <div key={v.tex} className="contents">
                    <dt>
                      <MathTex tex={v.tex} />
                    </dt>
                    <dd>
                      <Say b={v.means} />
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
            {list('formulas.assumptions', f.assumptions)}
            {list('formulas.conditions', f.conditions)}
            <div className="border-t border-line pt-3">
              <ExampleView e={f.example} />
            </div>
            {f.lessons.length > 0 && (
              <p className="flex flex-wrap gap-x-3 text-sm">
                <span className="text-sub">{t('learn.in')}</span>
                {f.lessons.flatMap((l) => {
                  const p = findPlace(x, l);
                  return p ? (
                    <a key={l} href={lessonHref(l)} className={textLink}>
                      {w(p.entry.title)}
                    </a>
                  ) : (
                    []
                  );
                })}
              </p>
            )}
          </>
        )}
      </div>
    </Card>
  );
}

export default function FormulasPage() {
  const t = useT();
  const w = useWords();
  const wanted = useHashValue('f');
  const [q, setQ] = useState('');
  const [domain, setDomain] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const got = useLoaded('refs', () => Promise.all([loadIndex(), loadReferences()]).then(([x, r]) => ({ x, ...r })));
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="formulas" title={t('nav.formulas')} actions={<ReadingSelect />} />
      <Show of={got}>
        {({ x, all, missing }) => {
          const key = normalizeText(q);
          const domains = all.filter((r) => r.formulas.length);
          const shown = domains
            .filter((r) => !domain || r.id === domain)
            .flatMap((r) => r.formulas)
            .filter((f) =>
              wanted && !q
                ? f.id === wanted
                : normalizeText(
                    [f.name.en, f.name.ar, ...f.variables.flatMap((v) => [v.means.en, v.means.ar])].join(' '),
                  ).includes(key),
            );
          return (
            <>
              <div className="flex flex-wrap items-end gap-3">
                <SearchField value={q} onChange={setQ} label={t('formulas.search')} testId="formula-search" />
                {domains.length > 1 && (
                  <Field label={t('learn.domain')}>
                    <Select value={domain} onChange={(e) => setDomain(e.target.value)}>
                      <option value="">{t('learn.allDomains')}</option>
                      {domains.map((r) => (
                        <option key={r.id} value={r.id}>
                          {w(x.domains.find((d) => d.id === r.id)!.title)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
                {wanted && !q && (
                  <a href="#/formulas" className={`${textLink} pb-1.5 text-sm`}>
                    {t('formulas.all')}
                  </a>
                )}
              </div>
              <MissingNote x={x} missing={missing} />
              {shown.length ? (
                <div className="grid items-start gap-4 lg:grid-cols-2">
                  {shown.map((f) => {
                    const isOpen = open === f.id || (f.id === wanted && open === null);
                    return (
                      <Formula key={f.id} f={f} x={x} open={isOpen} onToggle={() => setOpen(isOpen ? '' : f.id)} />
                    );
                  })}
                </div>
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
