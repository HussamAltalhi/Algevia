// Algevia 4.0 Release W (D-86): the laboratories and the tools. One page serves both addresses: the list, or one entry in
// a common frame — goal, instructions, examples, reset, exactness and the way to lessons and exercises. The code of an
// entry is loaded when it is opened (src/ui/labs/items/<id>.tsx).
import '../../i18n/labs.strings.ts';
import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { ALL_CATEGORIES } from '../../engines/catalog.ts';
import { labHref, labOf, LABS, type LabEntry, type LabKind } from '../../labs/registry.ts';
import { findPlace, loadIndex, useLoaded } from '../../learn/content.ts';
import { refHref } from '../../learn/refs.ts';
import { relatedTo } from '../../learn/related.ts';
import { Btn, Card, useT } from '../kit.tsx';
import { Alert, PageHeader, Tabs } from '../parts.tsx';
import { BookmarkButton } from '../learn/BookmarkButton.tsx';
import { ContentNotes } from '../learn/ContentNotes.tsx';
import { lessonHref, textLink, tile } from '../learn/shared.tsx';
import { Show } from '../learn/names.tsx';
import { Text, useBi, type Panel } from '../labs/kit.tsx';
import { twice } from '../later.ts';
import { useHashValue } from '../useHashParam.ts';

const CODE = import.meta.glob<{ default: Panel[] }>('../labs/items/*.tsx');
const codeOf = (id: string) => CODE[`../labs/items/${id}.tsx`] as (() => Promise<{ default: Panel[] }>) | undefined;
/** Everything whose code exists. */
const READY = LABS.filter((x) => codeOf(x.id));

const route = (k: LabKind) => (k === 'lab' ? ('labs' as const) : ('tools' as const));
const navKey = (k: LabKind) => (k === 'lab' ? 'nav.labs' : 'nav.tools');

function Links({ x }: { x: LabEntry }) {
  const t = useT();
  const w = useBi();
  const index = useLoaded('index', loadIndex);
  const lessons =
    index.state === 'ready'
      ? x.lessons.flatMap((id) => {
          const p = findPlace(index.value, id);
          return p ? [{ href: lessonHref(id), title: w(p.entry.title) }] : [];
        })
      : [];
  const exercises = x.categories.flatMap((id) => {
    const c = ALL_CATEGORIES.find((q) => q.id === id);
    return c
      ? [{ href: `#/${id.startsWith('CS') ? 'cs' : 'math'}?c=${id}`, title: t.lang === 'ar' ? c.nameAr : c.nameEn }]
      : [];
  });
  const related = READY.filter((q) => x.related.includes(q.id)).map((q) => ({ href: labHref(q), title: w(q.title) }));
  const groups = [
    { key: 'labs.lessons', links: lessons },
    { key: 'labs.exercises', links: exercises },
    { key: 'labs.related', links: related },
    // G10: the lessons that build on those of this laboratory or tool
    {
      key: 'learn.rel.after',
      links:
        index.state === 'ready'
          ? relatedTo(index.value, x.lessons)
              .after.slice(0, 6)
              .map((p) => ({ href: lessonHref(p.entry.id), title: w(p.entry.title) }))
          : [],
    },
  ].filter((g) => g.links.length);
  return (
    <div className="no-print grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="lab-links">
      {groups.map((g) => (
        <section key={g.key} aria-label={t(g.key)}>
          <h2 className="mb-1 text-sm font-semibold">{t(g.key)}</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {g.links.map((l) => (
              <li key={l.href}>
                <a href={l.href} className={textLink}>
                  {l.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** The example the address names (#/labs?l=…&p=…&x=3), else the first. */
function useExample(p: Panel | undefined): number {
  const at = Number(useHashValue('x')) - 1;
  return p?.presets[at] ? at : 0;
}
function PanelView({ x, p }: { x: LabEntry; p: Panel }) {
  const t = useT();
  const w = useBi();
  const at = useExample(p);
  const [round, setRound] = useState(0); // "Reset" mounts the view again
  const choose = (i: number) => {
    // the address keeps the example, for a reload, a link or a note, and stays one step of "Back"
    history.replaceState(history.state, '', refHref({ type: 'lab', id: x.id, part: `${p.id}.${i + 1}` }));
    dispatchEvent(new HashChangeEvent('hashchange'));
    setRound(round + 1);
  };
  const View = p.View;
  return (
    <div className="flex flex-col gap-4">
      <details open className="rounded-md bg-muted/50 px-3 py-2 text-sm">
        <summary className="focus-ring w-fit cursor-pointer rounded font-medium">{t('labs.how')}</summary>
        <ul className="mt-1 flex max-w-prose list-disc flex-col gap-1 ps-5">
          {p.how.map((h, i) => (
            <li key={i}>
              <Text b={h} />
            </li>
          ))}
        </ul>
      </details>
      <div className="no-print flex flex-wrap items-center gap-2">
        {p.presets.length > 1 && (
          <div role="group" aria-label={t('labs.examples')} className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-sub">{t('labs.examples')}</span>
            {p.presets.map((q, i) => (
              <Btn
                key={i}
                aria-pressed={i === at}
                onClick={() => choose(i)}
                data-testid={`preset-${i}`}
                className={i === at ? 'border-accent text-accent' : ''}
              >
                {w(q.title)}
              </Btn>
            ))}
          </div>
        )}
        <Btn variant="ghost" onClick={() => choose(at)} data-testid="lab-reset">
          <RotateCcw size={14} aria-hidden /> {t('labs.reset')}
        </Btn>
      </div>
      <Card>
        <div data-testid="lab-view" className="min-w-0">
          <View key={`${at}-${round}`} start={p.presets[at].start} />
        </div>
      </Card>
      <p className="max-w-prose text-xs text-sub" data-testid="lab-exact">
        <strong className="font-medium">{t('labs.exact')}:</strong> <Text b={p.exact} />
      </p>
    </div>
  );
}

export function Entry({ x }: { x: LabEntry }) {
  const t = useT();
  const w = useBi();
  const code = useLoaded(`lab-${x.id}`, () => twice(codeOf(x.id)!)().then((m) => m.default));
  const wanted = useHashValue('p');
  const panels = code.state === 'ready' ? code.value : [];
  const now = panels.find((q) => q.id === wanted) ?? panels[0];
  const at = useExample(now);
  // a note taken here refers to the view and the example that are open
  const many = panels.length > 1;
  const name = (l: 'en' | 'ar') =>
    [x.title[l], many && now?.title[l], at > 0 && now?.presets[at]?.title[l]].filter(Boolean).join(' · ');
  const here = {
    type: 'lab' as const,
    id: x.id,
    title: { en: name('en'), ar: name('ar') },
    ...(now && (many || at > 0) ? { part: `${now.id}${at > 0 ? `.${at + 1}` : ''}` } : {}),
  };
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        route={x.page ?? route(x.kind)}
        title={w(x.title)}
        intro={w(x.goal)}
        trail={x.page ? undefined : [{ label: t(navKey(x.kind)), href: `#/${route(x.kind)}` }]}
        actions={
          <>
            <BookmarkButton of={{ type: 'lab', id: x.id, title: x.title }} page />
            <ContentNotes of={here} />
          </>
        }
      />
      <Show of={code}>
        {(panels) => {
          const p = panels.find((q) => q.id === wanted) ?? panels[0];
          return (
            <>
              {panels.length > 1 && (
                <Tabs
                  label={t('labs.views')}
                  testId="lab-tabs"
                  value={p.id}
                  onChange={(id) => (location.hash = labHref(x, id))}
                  items={panels.map((q) => ({ id: q.id, label: w(q.title) }))}
                />
              )}
              <PanelView key={p.id} x={x} p={p} />
            </>
          );
        }}
      </Show>
      <Links x={x} />
    </div>
  );
}

export default function LabsPage({ kind }: { kind: LabKind }) {
  const t = useT();
  const w = useBi();
  const id = useHashValue('l');
  const x = labOf(id);
  if (x && codeOf(x.id)) return <Entry key={x.id} x={x} />;
  const mine = READY.filter((q) => q.kind === kind);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        route={route(kind)}
        title={t(navKey(kind))}
        intro={t(kind === 'lab' ? 'labs.intro' : 'tools.intro')}
      />
      {id && <Alert tone="warning">{t('labs.unknown')}</Alert>}
      {(['math', 'cs'] as const).map((area) => {
        const list = mine.filter((q) => q.area === area);
        if (!list.length) return null;
        return (
          <section key={area} aria-labelledby={`area-${area}`} className="flex flex-col gap-3">
            <h2 id={`area-${area}`} className="text-lg font-semibold">
              {t(`labs.area.${area}`)}
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((q) => (
                <li key={q.id}>
                  <a href={labHref(q)} className={`${tile} h-full`} data-lab={q.id}>
                    <span className="font-medium">{w(q.title)}</span>
                    <span className="mt-1 block text-sm text-sub">{w(q.goal)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
