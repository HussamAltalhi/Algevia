// What screen readers read of a formula (Algevia 4.0 Release AA, D-90). The drawing says nothing to them: its signs are
// hidden pieces of text. They read MathML, which stands beside the drawing, out of sight (.katex-mathml in KaTeX's style
// sheet). It is added when the browser has nothing else to do: made together with the drawing it took a page with every
// solution open a third longer to appear.
import katex from 'katex';
import { KATEX_OPTS } from './math.tsx';
import { splitTex } from './mathSplit.ts';

/** The MathML of a formula. The LaTeX source KaTeX puts into it would be read out as well, and code gets its straight
 *  quotation marks back (straightenCode in math.tsx). */
export function mathml(tex: string, display = false): string {
  const html = katex.renderToString(tex, { ...KATEX_OPTS, displayMode: display, output: 'mathml' });
  return (/<math[^]*<\/math>/.exec(html)?.[0] ?? '')
    .replace(/<annotation [^>]*>[^<]*<\/annotation>/g, '')
    .replace(
      /(<mtext mathvariant="monospace">)([^<]*)/g,
      (_, open: string, text: string) => open + text.replace(/\u2019/g, "'").replace(/\u2018/g, '`'),
    );
}

interface Job {
  tex: string;
  display: boolean;
}
const waiting = new Map<HTMLElement, Job>();
let planned = false;
function plan() {
  if (planned) return;
  planned = true;
  // not every browser says when it is idle
  if (typeof requestIdleCallback === 'function') requestIdleCallback((d) => work(d.timeRemaining()), { timeout: 1000 });
  else setTimeout(work, 100, 10);
}
function work(ms: number) {
  planned = false;
  const until = performance.now() + Math.max(ms - 2, 4);
  for (const [el, job] of waiting) {
    waiting.delete(el);
    add(el, job);
    if (performance.now() > until) break;
  }
  if (waiting.size) plan();
}
function add(el: HTMLElement, { tex, display }: Job) {
  const drawn = el.querySelectorAll('.katex, .katex-error'); // a part with an error is shown, and read, as text
  splitTex(tex).parts.forEach((part, i) => {
    if (!drawn[i]?.matches('.katex') || drawn[i].querySelector('.katex-mathml')) return;
    drawn[i].insertAdjacentHTML('afterbegin', `<span class="katex-mathml">${mathml(part, display)}</span>`);
  });
}

/** Adds the MathML of a formula that was drawn into `el`; returns what to do when it goes away or changes before that. */
export function addReadable(el: HTMLElement, tex: string, display: boolean): () => void {
  waiting.set(el, { tex, display });
  plan();
  return () => void waiting.delete(el);
}
