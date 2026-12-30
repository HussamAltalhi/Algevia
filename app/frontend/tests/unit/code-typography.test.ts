// Release M (D-75): code and SQL typography. Datasets write code in \texttt; KaTeX turns ' and ` into curly quotes even
// there, so the renderer restores the straight characters inside texttt only. The published data stays as it is.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderTex, straightenCode } from '../../src/ui/math.tsx';

const DATA = resolve(import.meta.dirname, '../../public/data');
const texttt = (html: string) =>
  [...html.matchAll(/<span class="[^"]*\btexttt\b[^"]*"[^>]*>([^<]*)/g)].map((m) => m[1]);

function records(root: string): { id: string; latex: string }[] {
  const out: { id: string; latex: string }[] = [];
  for (const cat of readdirSync(resolve(DATA, root), { withFileTypes: true }))
    if (cat.isDirectory())
      for (let L = 1; L <= 5; L++)
        for (const f of readdirSync(resolve(DATA, root, cat.name, `level-${L}`)))
          for (const e of JSON.parse(readFileSync(resolve(DATA, root, cat.name, `level-${L}`, f), 'utf8')).exercises)
            out.push({ id: e.id, latex: e.question.latex });
  return out;
}

describe('code and SQL typography (D-75)', () => {
  it('straight quotes inside \\texttt, typographic quotes elsewhere', () => {
    const html = renderTex("\\texttt{WHERE\\ d.name\\ =\\ 'ops'\\ AND\\ x\\ =\\ `y`}");
    expect(texttt(html).join('')).toContain("'ops'");
    expect(texttt(html).join('')).toContain('`y`');
    expect(html).not.toMatch(/[\u2018\u2019]/);
    expect(renderTex("\\text{it's}")).toContain('\u2019'); // ordinary text is not code
    expect(straightenCode('<span class="mord">\u2019</span>')).toBe('<span class="mord">\u2019</span>');
  });

  it('every published question with a quoted SQL string shows straight quotes (CS03, CS10)', () => {
    const quoted = [...records('cs'), ...records('cs-11')].filter((r) => /\\texttt\{[^{}]*'[^{}]*\}/.test(r.latex));
    expect(quoted.length).toBe(513); // counted when the defect was found: CS03 313, CS10 200
    for (const r of quoted) {
      const code = texttt(renderTex(r.latex)).join(' ');
      expect(code, r.id).toContain("'");
      expect(code, r.id).not.toMatch(/[\u2018\u2019]/);
    }
  });
});
