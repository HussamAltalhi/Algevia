// Algevia 4.0 Release T (A02, A11): shows the structured content of lessons, terms and formulas. Text is never read as
// HTML: a text becomes plain words, formulas (KaTeX) and code. In bilingual reading both languages stand side by side,
// block by block, and one above the other on a phone; formulas, code and diagrams are shown once, left to right.
import '../../i18n/learn.strings.ts';
import { lazy, Suspense, type ReactNode } from 'react';
import { segments } from '../../learn/inline.ts';
import type { Bi, Block, Code } from '../../learn/types.ts';
import { readDiagram } from '../../core/diagram.ts';
import { READING, setLayout, useLayout, type Reading } from '../../settings/layout.ts';
import type { Lang } from '../../i18n/strings.ts';
import { readBoard } from '../../learn/board.ts';
import { DiagramView } from '../Diagram.tsx';
import { BoardView } from './BoardView.tsx';
import { Btn, Field, MathTex, Select, useT } from '../kit.tsx';
import { Alert, CodeBlock, Loading, TableFrame } from '../parts.tsx';
import type { Loaded } from '../../learn/content.ts';

const LessonTool = lazy(() => import('./LessonTool.tsx'));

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

const MARKS = /^[.,;:!?)»”،؛؟]+/;
export function Inline({ s }: { s: string }) {
  const all = segments(s) ?? [{ k: 'text' as const, s }];
  return all.map((x, i) => {
    if (x.k === 'text') return <span key={i}>{i ? x.s.replace(MARKS, '') : x.s}</span>;
    const body =
      x.k === 'math' ? (
        <MathTex tex={x.s} />
      ) : (
        <code dir="ltr" className="rounded bg-muted px-1">
          {x.s}
        </code>
      );
    // the full stop after a formula stays on its line
    const mark = all[i + 1]?.k === 'text' ? all[i + 1].s.match(MARKS)?.[0] : undefined;
    // a long one may still break, or scroll, by itself
    return mark && x.s.length < 28 ? (
      <span key={i} className="whitespace-nowrap">
        {body}
        {mark}
      </span>
    ) : (
      <span key={i}>
        {body}
        {mark}
      </span>
    );
  });
}
const attrs = (l: Lang) => ({ lang: l, dir: l === 'ar' ? 'rtl' : 'ltr' }) as const;

/** A text on its own line: two columns in bilingual reading. */
export function Txt({ b, as: Tag = 'p', className = '' }: { b: Bi; as?: 'p' | 'div'; className?: string }) {
  const langs = useReading();
  if (langs.length === 1)
    return (
      <Tag className={className} {...attrs(langs[0])}>
        <Inline s={b[langs[0]]} />
      </Tag>
    );
  return (
    <div className={`grid gap-x-6 gap-y-1 md:grid-cols-2 ${className}`} data-testid="bi">
      {langs.map((l) => (
        <Tag key={l} {...attrs(l)} className="min-w-0">
          <Inline s={b[l]} />
        </Tag>
      ))}
    </div>
  );
}
/** A text inside a line, a heading, a button or a table cell: the second language follows below, smaller. */
export function Say({ b }: { b: Bi }) {
  const [first, second] = useReading();
  return (
    <span className="inline-flex min-w-0 flex-col align-top">
      <bdi {...attrs(first)}>
        <Inline s={b[first]} />
      </bdi>
      {second && (
        <bdi {...attrs(second)} className="text-[0.92em] font-normal text-sub">
          <Inline s={b[second]} />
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

export function CodeView({ code }: { code: Code }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-1.5">
      {code.setup && (
        <details className="text-sm">
          <summary className="focus-ring w-fit cursor-pointer rounded text-sub hover:text-ink">
            {t('learn.code.setup')}
          </summary>
          <CodeBlock code={code.setup} label={t('learn.code.setup')} />
        </details>
      )}
      <CodeBlock code={code.src} label={t(`learn.code.${code.lang}`)} />
      {code.out !== undefined && (
        <div>
          <p className="text-xs text-sub">{t('learn.code.out')}</p>
          <CodeBlock code={code.out} label={t('learn.code.out')} />
        </div>
      )}
    </div>
  );
}

export function Blocks({ list }: { list: Block[] }) {
  const t = useT();
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {list.map((b, i) => {
        if (b.p) return <Txt key={i} b={b.p} className={b.p.en.length > 60 ? 'max-w-[75ch] md:max-w-none' : ''} />;
        if (b.list) {
          const L = b.ordered ? 'ol' : 'ul';
          return (
            <L key={i} className={`flex flex-col gap-1.5 ps-5 ${b.ordered ? 'list-decimal' : 'list-disc'}`}>
              {b.list.map((x, j) => (
                <li key={j}>
                  <Txt b={x} as="div" />
                </li>
              ))}
            </L>
          );
        }
        if (b.math) return <MathTex key={i} tex={b.math} display />;
        if (b.code) return <CodeView key={i} code={b.code} />;
        if (b.table) {
          const { caption, head, rows } = b.table;
          return (
            <figure key={i} className="flex min-w-0 flex-col gap-1">
              {caption && (
                <figcaption className="text-sm text-sub">
                  <Say b={caption} />
                </figcaption>
              )}
              <TableFrame label={caption ? caption[t.lang] : t('learn.table')}>
                <table className="text-sm">
                  <thead>
                    <tr>
                      {head.map((h, j) => (
                        <th key={j} scope="col" className="border border-line bg-muted px-2.5 py-1.5 text-start">
                          <Say b={h} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, j) => (
                      <tr key={j}>
                        {r.map((c, k) => (
                          <td key={k} className="border border-line px-2.5 py-1.5 align-top">
                            {typeof c === 'object' ? (
                              <Say b={c} />
                            ) : (
                              <bdi dir="ltr">
                                <Inline s={String(c)} />
                              </bdi>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableFrame>
            </figure>
          );
        }
        if (b.note)
          return (
            <Alert key={i} tone={b.tone === 'warning' ? 'warning' : 'info'} still>
              <Txt b={b.note} as="div" />
            </Alert>
          );
        if (b.diagram) {
          const d = readDiagram({ diagram: b.diagram });
          return d ? (
            <figure key={i} className="flex flex-col gap-1">
              <DiagramView d={d} />
              <figcaption className="text-sm text-sub">
                <Txt b={b.alt!} as="div" />
              </figcaption>
            </figure>
          ) : null;
        }
        if (b.board) {
          const d = readBoard(b.board);
          return d ? (
            <figure key={i} className="flex min-w-0 flex-col gap-1">
              <BoardView b={d} label={b.caption?.[t.lang]} />
              {b.caption && (
                <figcaption className="text-sm text-sub">
                  <Txt b={b.caption} as="div" />
                </figcaption>
              )}
            </figure>
          ) : null;
        }
        if (b.tool)
          return (
            <figure key={i} className="rounded-lg border border-line p-3" data-testid="lesson-tool">
              {b.caption && (
                <figcaption className="mb-2 text-sm">
                  <Txt b={b.caption} as="div" />
                </figcaption>
              )}
              <Suspense fallback={<Loading lines={4} />}>
                <LessonTool tool={b.tool} preset={b.preset ?? ''} />
              </Suspense>
            </figure>
          );
        return null;
      })}
    </div>
  );
}

/** Shows what was loaded; while loading, or when it failed, says so and offers another try. */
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
