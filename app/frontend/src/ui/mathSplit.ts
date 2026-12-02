// R-010: a formula made of side-by-side pieces separated by \qquad or \quad at its top level — a 4×4 system and its
// augmented matrix, a matrix equation and its matrices — is rendered as separate KaTeX pieces joined by a space of
// the same width. On a wide line it looks as before; on a narrow one (phones, 200 % zoom) the pieces wrap instead
// of the whole formula scrolling sideways. The space sits between the pieces, so at a line break it disappears: no
// trailing gap (which would add a scrollbar) and no indent on the next line. The exercise data is not changed.

export type TexPieces = { parts: string[]; gaps: number[] }; // gaps[i] (em) separates parts[i] and parts[i + 1]

const GAP: Record<string, number> = { qquad: 2, quad: 1 };

/** The class KaTeX may add (and the only one it is trusted to add) around a system of equations. */
export const SYSTEM_CLASS = 'math-sys';
const SYSTEM_START = /\\left\\\{\s*\\begin\{array\}\{(?:rc)+l\}/g;

/** Wraps every system of equations — `\left\{\begin{array}{rc…rcl} … \end{array}\right.`, one term or operator per
 * column — in `\htmlClass{math-sys}{…}`, so narrow screens can tighten the space around its + and − (R-010). */
export function markSystems(tex: string): string {
  const spans: [number, number][] = [];
  for (const m of tex.matchAll(SYSTEM_START)) {
    const start = m.index;
    let depth = 0;
    let end = -1;
    const env = /\\(begin|end)\{array\}/g;
    env.lastIndex = start;
    for (let e = env.exec(tex); e; e = env.exec(tex)) {
      depth += e[1] === 'begin' ? 1 : -1;
      if (depth === 0) {
        const close = /^\s*\\right\./.exec(tex.slice(env.lastIndex));
        if (close) end = env.lastIndex + close[0].length;
        break;
      }
    }
    if (end > 0 && !spans.some(([s, e]) => start < e && end > s)) spans.push([start, end]);
  }
  let out = tex;
  for (const [s, e] of spans.sort((a, b) => b[0] - a[0]))
    out = `${out.slice(0, s)}\\htmlClass{${SYSTEM_CLASS}}{${out.slice(s, e)}}${out.slice(e)}`;
  return out;
}

/** Splits `tex` at \qquad / \quad that are outside braces, \left…\right and \begin…\end. */
export function splitTex(tex: string): TexPieces {
  const parts: string[] = [];
  const gaps: number[] = [];
  let depth = 0;
  let start = 0;
  let pending = 0; // width of separators seen since the last non-empty part
  const push = (end: number) => {
    const part = tex.slice(start, end).trim();
    if (part) {
      if (parts.length) gaps.push(pending);
      parts.push(part);
      pending = 0;
    }
  };
  for (let i = 0; i < tex.length; i++) {
    const ch = tex[i];
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    else if (ch === '\\') {
      let j = i + 1;
      while (j < tex.length && /[A-Za-z]/.test(tex[j])) j++;
      const name = tex.slice(i + 1, j);
      if (!name) {
        i++; // an escaped character such as \{ \} \\ \, — never a separator, never a brace
        continue;
      }
      if (name === 'left' || name === 'begin') depth++;
      else if (name === 'right' || name === 'end') depth--;
      else if (depth === 0 && name in GAP) {
        push(i);
        pending += GAP[name];
        start = j;
      }
      i = j - 1;
    }
  }
  push(tex.length);
  if (!parts.length) return { parts: [tex], gaps: [] };
  return { parts, gaps };
}
