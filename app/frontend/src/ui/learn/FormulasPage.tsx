// Algevia 4.0 Release T (A04): the formula library. #/formulas?f=<formula> opens one entry.
import { useMemo, useState } from 'react';
import { loadReferences, useLoaded, loadIndex, findPlace } from '../../learn/content.ts';
import type { DomainReference, LearnIndex, PubFormula } from '../../learn/types.ts';
import { Btn, Card, useT } from '../kit.tsx';
import { MathTex } from '../math.tsx';
import { PageHeader } from '../parts.tsx';
import { BookmarkButton } from './BookmarkButton.tsx';
import { ContentNotes } from './ContentNotes.tsx';
import { Say, Txt } from './content.tsx';
import { ReadingSelect, Show, useWords } from './names.tsx';
import { Finder } from './Finder.tsx';
import { ExampleView } from './LessonView.tsx';
import { lessonHref, textLink } from './shared.tsx';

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
        <span className="flex items-center gap-1">
          <Btn variant="ghost" onClick={onToggle} aria-expanded={open} data-testid="formula-toggle">
            {t(open ? 'formulas.less' : 'formulas.more')}
          </Btn>
          <BookmarkButton of={{ type: 'formula', id: f.id, title: f.name }} />
          {open && <ContentNotes of={{ type: 'formula', id: f.id, title: f.name }} />}
        </span>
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

function Formulas({ x, all, missing }: { x: LearnIndex; all: DomainReference[]; missing: string[] }) {
  const t = useT();
  // the entry that was opened here, as long as the address names the same one ('': none)
  const [open, setOpen] = useState<{ at: string | null; id: string } | null>(null);
  const entries = useMemo(() => all.flatMap((r) => r.formulas.map((f) => ({ ...f, domain: r.id }))), [all]);
  return (
    <Finder
      kind="formulas"
      param="f"
      x={x}
      missing={missing}
      entries={entries}
      found={(f) => ({
        title: f.name[t.lang],
        also: [f.name[t.lang === 'ar' ? 'en' : 'ar']],
        text: f.variables.map((v) => `${v.means.en} ${v.means.ar}`).join(' '),
      })}
    >
      {(shown, wanted) => (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          {shown.map((f) => {
            const isOpen = f.id === (open?.at === wanted ? open.id : wanted);
            const toggle = () => setOpen({ at: wanted, id: isOpen ? '' : f.id });
            return <Formula key={f.id} f={f} x={x} open={isOpen} onToggle={toggle} />;
          })}
        </div>
      )}
    </Finder>
  );
}

export default function FormulasPage() {
  const t = useT();
  const got = useLoaded('refs', () => Promise.all([loadIndex(), loadReferences()]).then(([x, r]) => ({ x, ...r })));
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="formulas" title={t('nav.formulas')} actions={<ReadingSelect />} />
      <Show of={got}>{(v) => <Formulas {...v} />}</Show>
    </div>
  );
}
