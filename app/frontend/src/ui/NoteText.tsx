// A formatted note (Algevia 4.0 Release Z, G02): the plain data of learning/notetext.ts as elements. Every paragraph takes its
// direction from its own text, so Arabic and English can stand in one note.
import { useMemo } from 'react';
import { MAX_HTML } from '../labs/latex.ts';
import { noteBlocks, type NoteBlock, type Span } from '../learning/notetext.ts';
import { MathTex, renderTex } from './math.tsx';

const link = 'focus-ring rounded text-accent underline underline-offset-2 hover:no-underline';
/** A formula that would draw too much is shown as it was typed. */
const Formula = ({ s, display }: { s: string; display?: boolean }) =>
  renderTex(s, display).length > MAX_HTML ? <Code s={s} /> : <MathTex tex={s} display={display} />;
const Code = ({ s }: { s: string }) => (
  <code dir="ltr" className="break-words rounded bg-muted px-1">
    {s}
  </code>
);
function Spans({ of }: { of: Span[] }) {
  return of.map((x, i) => {
    switch (x.k) {
      case 'text':
        return <span key={i}>{x.s}</span>;
      case 'math':
        return <Formula key={i} s={x.s} />;
      case 'code':
        return <Code key={i} s={x.s} />;
      case 'bold':
        return (
          <strong key={i}>
            <Spans of={x.in} />
          </strong>
        );
      case 'italic':
        return (
          <em key={i}>
            <Spans of={x.in} />
          </em>
        );
      case 'link':
        return (
          <a
            key={i}
            href={x.href}
            title={x.href}
            className={`${link} break-words`}
            {...(x.href.startsWith('#') ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
          >
            <Spans of={x.in} />
          </a>
        );
    }
  });
}
/** A list takes its direction from its first letter, so that its marks stand where its lines begin; each line keeps the
 *  order of its own language. */
const wordsOf = (s: Span[]): string => s.map((x) => (x.k === 'text' ? x.s : 'in' in x ? wordsOf(x.in) : '')).join('');
export function directionOf(items: Span[][]): 'rtl' | 'ltr' | undefined {
  const letter = /\p{L}/u.exec(items.map(wordsOf).join(' '))?.[0];
  if (!letter) return undefined;
  return /[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(letter) ? 'rtl' : 'ltr';
}
const HEADING = ['h4', 'h5', 'h6'] as const;
const SIZE = ['text-base font-semibold', 'text-sm font-semibold', 'text-sm font-medium'] as const;
function BlockView({ b }: { b: NoteBlock }) {
  switch (b.k) {
    case 'heading': {
      const H = HEADING[b.level - 1]!;
      return (
        <H dir="auto" className={SIZE[b.level - 1]}>
          <Spans of={b.in} />
        </H>
      );
    }
    case 'list': {
      const items = b.items.map((x, i) => (
        <li key={i} className="whitespace-pre-line">
          <bdi>
            <Spans of={x} />
          </bdi>
        </li>
      ));
      const dir = directionOf(b.items);
      return b.start === null ? (
        <ul dir={dir} className="list-disc ps-6">
          {items}
        </ul>
      ) : (
        <ol dir={dir} start={b.start} className="list-decimal ps-6">
          {items}
        </ol>
      );
    }
    case 'quote':
      return (
        <blockquote dir="auto" className="whitespace-pre-line border-s-4 border-line ps-3 text-sub">
          <Spans of={b.in} />
        </blockquote>
      );
    case 'code':
      return (
        <div dir="ltr" className="text-start text-xs">
          {b.lang && <span className="text-sub">{b.lang}</span>}
          <pre tabIndex={0} className="focus-ring overflow-x-auto rounded-md bg-muted p-2">
            <code>{b.s}</code>
          </pre>
        </div>
      );
    case 'math':
      return <Formula s={b.s} display />;
    case 'p':
      return (
        <p dir="auto" className="whitespace-pre-line">
          <Spans of={b.in} />
        </p>
      );
  }
}
export function NoteText({ text, md }: { text: string; md?: boolean }) {
  const blocks = useMemo(() => (md ? noteBlocks(text) : null), [text, md]);
  return blocks ? (
    <div className="flex flex-col gap-2 text-sm [overflow-wrap:anywhere]" data-testid="note-shown">
      {blocks.map((b, i) => (
        <BlockView key={i} b={b} />
      ))}
    </div>
  ) : (
    <p className="whitespace-pre-wrap break-words text-sm" dir="auto">
      {text}
    </p>
  );
}
