// Formulas on the screen: KaTeX with its limits, narrow screens, a readable form for screen readers, and the steps of a
// solution. KaTeX weighs about 77 KB compressed: only what draws formulas imports this file (Release AA, D-90).
import { memo, useEffect, useLayoutEffect, useRef } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { macroIn } from '../core/tex.ts';
import type { Step } from '../core/types.ts';
import { useT } from './i18n.ts';
import { SYSTEM_CLASS, markSystems, splitTex } from './mathSplit.ts';
import { observeFit } from './mathFit.ts';
import { addReadable } from './mathRead.ts';

export const KATEX_OPTS = {
  throwOnError: false,
  // never allow \href, \includegraphics, \htmlId, \htmlData, \htmlStyle … (untrusted data safe); the one exception is
  // \htmlClass with the single class that marks a system of equations (R-010), which only selects a CSS rule
  trust: (c: { command: string; class?: string }) => c.command === '\\htmlClass' && c.class === SYSTEM_CLASS,
  strict: 'ignore' as const,
  maxSize: 50,
  maxExpand: 500,
  output: 'html' as const,
};
/**
 * Release M (D-75): KaTeX typesets ' and ` in text as curly quotes ’ and ‘ — also inside \texttt, where every dataset
 * writes code and SQL (CS03 and CS10 strings such as 'ops'), so a query read off the screen had quotes no database
 * accepts. Inside KaTeX's texttt spans the straight characters are restored; the stored data is not changed, and text
 * outside \texttt keeps its typographic quotes.
 */
export const straightenCode = (html: string): string =>
  html.replace(
    /(<span class="[^"]*\btexttt\b[^"]*"[^>]*>)([^<]*)/g,
    (_, open: string, text: string) => open + text.replace(/\u2019/g, "'").replace(/\u2018/g, '`'),
  );

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const texCache = new Map<string, string>();
export function renderTex(tex: string, display = false): string {
  const key = (display ? 'D' : 'I') + tex;
  let html = texCache.get(key);
  if (html === undefined) {
    html = macroIn(tex)
      ? `<span class="katex-error" title="Macro definitions are not rendered">${escapeHtml(tex)}</span>`
      : straightenCode(katex.renderToString(tex, { ...KATEX_OPTS, displayMode: display }));
    if (texCache.size > 4000) texCache.clear();
    texCache.set(key, html);
  }
  return html;
}

/** Mathematics is always rendered LTR and direction-isolated, with KaTeX fonts (never the UI font). */
export const MathTex = memo(function MathTex({
  tex,
  display = false,
  className = '',
}: {
  tex: string;
  display?: boolean;
  className?: string;
}) {
  const { parts: pieces, gaps } = splitTex(tex);
  const parts = pieces.map(markSystems); // systems of equations get a class for their narrow-screen spacing (R-010)
  // R-010: side-by-side pieces (a system and its augmented matrix, a matrix equation and its matrices) wrap on a
  // narrow line instead of scrolling; the joining space has the width of the \qquad / \quad it replaces.
  const html =
    parts.length === 1
      ? renderTex(parts[0], display)
      : parts
          .map(
            (p, i) => (i ? `<span class="math-gap" style="--gap:${gaps[i - 1]}"> </span>` : '') + renderTex(p, display),
          )
          .join('');
  // R-017: a slightly too wide formula is drawn smaller on a narrow screen (≥ 81 %); refitted when the content changes
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => observeFit(ref.current), [html]);
  useEffect(() => addReadable(ref.current!, tex, display), [html, tex, display]);
  return (
    <span
      ref={ref}
      dir="ltr"
      className={`math ${display ? 'math-block' : ''} ${parts.length > 1 ? 'math-split' : ''} ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
});

export function Steps({ steps }: { steps: Step[] }) {
  const t = useT();
  return (
    <ol className="flex flex-col gap-1.5">
      {steps.map((s, i) => (
        <li key={i} className="flex flex-col gap-0.5 border-s-2 border-line ps-3">
          <span className="text-xs font-medium text-sub">{t(`step.${s.k}`, s.p)}</span>
          {s.tex && <MathTex tex={s.tex} />}
        </li>
      ))}
    </ol>
  );
}
