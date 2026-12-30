// R-010: side-by-side pieces of a formula (a system and its augmented matrix, a matrix equation and its matrices)
// are split at top-level \qquad / \quad only, so they can wrap on narrow screens; nothing else is split. Systems of
// equations are marked with the one trusted class so narrow screens can tighten their columns.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import katex from 'katex';
import { describe, expect, it, vi } from 'vitest';
import { addReadable } from '../../src/ui/mathRead.ts';
import { SYSTEM_CLASS, markSystems, splitTex } from '../../src/ui/mathSplit.ts';

const DATA = resolve(import.meta.dirname, '../../public/data/mathematics');
// the same rule as KATEX_OPTS.trust in src/ui/math.tsx
const TRUST = (c: { command: string; class?: string }) => c.command === '\\htmlClass' && c.class === SYSTEM_CLASS;

describe('splitTex', () => {
  it('a system and its augmented matrix', () => {
    const sys = String.raw`\left\{\begin{array}{rcl} x & + & y \\ x & - & y \end{array}\right.`;
    const mat = String.raw`\left[\begin{array}{rr|r} 1 & 1 & 2 \\ 1 & -1 & 0 \end{array}\right]`;
    expect(splitTex(`${sys} \\qquad ${mat}`)).toEqual({ parts: [sys, mat], gaps: [2] });
  });
  it('a matrix equation: \\qquad then \\quad, punctuation stays with its piece', () => {
    const t = String.raw`2X = C,\qquad A = \begin{bmatrix} 1 \end{bmatrix},\quad B = \begin{bmatrix} 3 \end{bmatrix}`;
    expect(splitTex(t)).toEqual({
      parts: [
        '2X = C,',
        String.raw`A = \begin{bmatrix} 1 \end{bmatrix},`,
        String.raw`B = \begin{bmatrix} 3 \end{bmatrix}`,
      ],
      gaps: [2, 1],
    });
  });
  it('never splits inside braces, \\left…\\right or environments', () => {
    for (const t of [
      String.raw`\text{a \quad b}`,
      String.raw`\left( a \quad b \right)`,
      String.raw`\begin{cases} a \quad b \\ c \end{cases}`,
      String.raw`{a \qquad b}`,
    ])
      expect(splitTex(t)).toEqual({ parts: [t], gaps: [] });
  });
  it('escaped braces and backslashes do not change the depth; \\quadx-like names are not separators', () => {
    expect(splitTex(String.raw`\{ a \} \quad b`).parts).toEqual([String.raw`\{ a \}`, 'b']);
    expect(splitTex(String.raw`a \\ b \qquad c`).parts).toEqual([String.raw`a \\ b`, 'c']);
    expect(splitTex(String.raw`a \quadruple b`).parts).toEqual([String.raw`a \quadruple b`]);
  });
  it('leading, trailing and repeated separators leave no empty piece', () => {
    expect(splitTex(String.raw`\quad a \quad\quad b \qquad`)).toEqual({ parts: ['a', 'b'], gaps: [2] });
    expect(splitTex(String.raw`\qquad`)).toEqual({ parts: [String.raw`\qquad`], gaps: [] });
  });

  it('every published formula: pieces keep all the text and every system is marked; a sample renders in KaTeX', () => {
    let split = 0;
    let systems = 0;
    let rendered = 0;
    const errors: string[] = [];
    // exactly as MathTex renders: pieces, systems marked, HTML output, only the system class trusted
    const render = (p: string) =>
      katex.renderToString(p, { throwOnError: true, strict: 'ignore', trust: TRUST, output: 'html' });
    for (const cat of readdirSync(DATA)) {
      const cd = join(DATA, cat);
      if (!statSync(cd).isDirectory()) continue;
      for (const lv of readdirSync(cd)) {
        const ld = join(cd, lv);
        if (!statSync(ld).isDirectory()) continue;
        for (const f of readdirSync(ld).filter((x) => x.endsWith('.json'))) {
          const { exercises: recs } = JSON.parse(readFileSync(join(ld, f), 'utf8')) as {
            exercises: {
              id: string;
              question: { latex: string };
              answer: { latex: string };
              solutionSteps: { tex?: string }[];
            }[];
          };
          recs.forEach((r, n) => {
            for (const tex of [r.question.latex, r.answer.latex, ...r.solutionSteps.map((s) => s.tex ?? '')]) {
              const { parts } = splitTex(tex);
              if (parts.length > 1) {
                split++;
                expect(parts.join('').replace(/\\q?quad|\s/g, '')).toBe(tex.replace(/\\q?quad|\s/g, ''));
              }
              const want = (tex.match(/\\left\\\{\s*\\begin\{array\}\{(?:rc)+l\}/g) ?? []).length;
              systems += want;
              const marked = parts.map(markSystems);
              const got = marked.join('').split(`\\htmlClass{${SYSTEM_CLASS}}`).length - 1;
              if (got !== want) errors.push(`${r.id}: ${got} of ${want} systems marked`);
              // rendering all ~400,000 formulas takes a minute: the first exercise of every file is rendered
              if (n === 0)
                for (const p of marked)
                  try {
                    rendered++;
                    if ((render(p).match(/\bmath-sys\b/g) ?? []).length !== p.split('\\htmlClass{').length - 1)
                      errors.push(`${r.id}: class missing in the HTML`);
                  } catch (e) {
                    errors.push(`${r.id}: ${(e as Error).message}`);
                  }
            }
          });
        }
      }
    }
    expect(errors).toEqual([]);
    expect(split).toBeGreaterThanOrEqual(9000); // gauss-jordan, gaussian-elimination, matrix-equations questions
    expect(systems).toBe(38666); // questions and steps of 5 categories (survey 2026-12-02)
    expect(rendered).toBeGreaterThan(1000);
  });
});

describe('the form for screen readers (Release AA, D-90)', () => {
  it('stands with its own part, also when the part before it has an error', async () => {
    const got: string[] = [];
    const parts = ['katex', 'katex-error', 'katex'].map((cls, i) => ({
      matches: (s: string) => s === `.${cls}`,
      querySelector: () => null,
      insertAdjacentHTML: (_: string, html: string) => got.push(`${i} ${/<mi>(\w)<\/mi>/.exec(html)?.[1]}`),
    }));
    const el = { querySelectorAll: (s: string) => parts.filter((p) => s.split(', ').some(p.matches)) };
    addReadable(el as unknown as HTMLElement, 'a \\qquad \\unknown{b} \\qquad c', false);
    await vi.waitFor(() => expect(got).toHaveLength(2));
    expect(got).toEqual(['0 a', '2 c']);
  });
});

describe('markSystems', () => {
  const sys = String.raw`\left\{\begin{array}{rcrcl} x & + & y & = & 2 \\ x & - & y & = & 0 \end{array}\right.`;
  it('wraps a system in the trusted class, and nothing else', () => {
    expect(markSystems(sys)).toBe(String.raw`\htmlClass{math-sys}{${sys}}`);
    expect(markSystems(`${sys} \\Rightarrow x = 1`)).toBe(String.raw`\htmlClass{math-sys}{${sys}} \Rightarrow x = 1`);
    for (const other of [
      String.raw`\left[\begin{array}{rr|r} 1 & 1 & 2 \end{array}\right]`, // augmented matrix
      String.raw`\begin{cases} x = 1 \\ y = 2 \end{cases}`,
      String.raw`\left\{\begin{array}{ll} a & b \end{array}\right.`, // not one term or operator per column
    ])
      expect(markSystems(other)).toBe(other);
  });
  it('a nested array inside the system is kept whole; two systems are both marked', () => {
    const nested = String.raw`\left\{\begin{array}{rcl} \begin{array}{c} x \end{array} & = & 1 \end{array}\right.`;
    expect(markSystems(nested)).toBe(String.raw`\htmlClass{math-sys}{${nested}}`);
    expect(markSystems(`${sys},\\ ${sys}`).match(/htmlClass/g)).toHaveLength(2);
  });
  it('KaTeX renders the class only for systems; any other \\htmlClass, \\href or \\htmlStyle stays untrusted', () => {
    expect(katex.renderToString(markSystems(sys), { trust: TRUST })).toContain('math-sys');
    for (const t of [
      String.raw`\htmlClass{evil}{x}`,
      String.raw`\href{https://x.test}{x}`,
      String.raw`\htmlStyle{color:red}{x}`,
    ]) {
      const html = katex.renderToString(t, { trust: TRUST, throwOnError: false });
      expect(html).not.toMatch(/class="[^"]*evil|href=|style="color:red/);
    }
  });
});
