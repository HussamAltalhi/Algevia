// LaTeX and plain-text formatting helpers (KaTeX-compatible subset only).
import { Rat, toRat } from './rational.ts';
import type { Mat } from './matrix.ts';

type Num = Rat | number | string;

export const texNum = (x: Num): string => toRat(x).tex();
export const plainNum = (x: Num): string => toRat(x).toString();

/** Wrap negative numbers in parentheses for products/substitution. */
export const texParen = (x: Num): string => {
  const r = toRat(x);
  return r.sign() < 0 || !r.isInt() ? `\\left(${r.tex()}\\right)` : r.tex();
};
export const plainParen = (x: Num): string => {
  const r = toRat(x);
  return r.sign() < 0 || !r.isInt() ? `(${r})` : r.toString();
};

export function texMatrix(m: Mat | Num[][], env: 'bmatrix' | 'vmatrix' | 'pmatrix' = 'bmatrix'): string {
  const rows = m.map((r) => r.map((x) => texNum(x as Num)).join(' & ')).join(' \\\\ ');
  const hasFrac = m.some((r) => r.some((x) => !toRat(x as Num).isInt()));
  const body = `\\begin{${env}} ${rows} \\end{${env}}`;
  return hasFrac ? `{\\def\\arraystretch{1.5}${body}}` : body;
}
export function plainMatrix(m: Mat | Num[][]): string {
  return '[' + m.map((r) => r.map((x) => plainNum(x as Num)).join(' ')).join('; ') + ']';
}

/** Augmented matrix [A | b] (b may have several columns). */
export function texAugmented(m: Mat | Num[][], split: number): string {
  const cols = m[0].length;
  const spec = 'r'.repeat(split) + '|' + 'r'.repeat(cols - split);
  const rows = m.map((r) => r.map((x) => texNum(x as Num)).join(' & ')).join(' \\\\ ');
  const hasFrac = m.some((r) => r.some((x) => !toRat(x as Num).isInt()));
  const body = `\\left[\\begin{array}{${spec}} ${rows} \\end{array}\\right]`;
  return hasFrac ? `{\\def\\arraystretch{1.5}${body}}` : body;
}

/** Linear combination a1 x1 + a2 x2 + ... (+ const) with clean signs. */
export function texLinear(coefs: Num[], vars: string[], constant?: Num): string {
  const parts: string[] = [];
  coefs.forEach((c, i) => {
    const r = toRat(c);
    if (r.isZero()) return;
    const sign = r.sign() < 0 ? '-' : '+';
    const a = r.abs();
    const coef = a.eq(1) ? '' : a.tex();
    parts.push(`${sign} ${coef}${vars[i]}`);
  });
  if (constant !== undefined) {
    const r = toRat(constant);
    if (!r.isZero() || parts.length === 0) parts.push(`${r.sign() < 0 ? '-' : '+'} ${r.abs().tex()}`);
  }
  if (parts.length === 0) return '0';
  let s = parts.join(' ');
  s = s.startsWith('+ ') ? s.slice(2) : '-' + s.slice(2);
  return s;
}
export function plainLinear(coefs: Num[], vars: string[], constant?: Num): string {
  return texLinear(coefs, vars, constant)
    .replace(/\\frac\{(\d+)\}\{(\d+)\}/g, '$1/$2')
    .replace(/\\,/g, '');
}

/** System of equations as an aligned array. */
export function texSystem(A: Num[][], b: Num[], vars: string[]): string {
  const n = vars.length;
  const spec = Array.from({ length: n }, () => 'r').join('c') + 'cl';
  const rows = A.map((row, i) => {
    const cells: string[] = [];
    let first = true;
    row.forEach((c, j) => {
      const r = toRat(c);
      if (j > 0) cells.push(r.isZero() ? '' : first ? '' : r.sign() < 0 ? '-' : '+');
      if (r.isZero()) {
        cells.push('');
        return;
      }
      const a = first ? r : r.abs();
      const coef = a.eq(1) ? '' : a.eq(-1) ? '-' : a.tex();
      cells.push(`${coef}${vars[j]}`);
      first = false;
    });
    if (first) cells[0] = '0';
    return `${cells.join(' & ')} & = & ${texNum(b[i])}`;
  });
  return `\\left\\{\\begin{array}{${spec}} ${rows.join(' \\\\ ')} \\end{array}\\right.`;
}
export function plainSystem(A: Num[][], b: Num[], vars: string[]): string {
  return A.map((row, i) => `${plainLinear(row, vars)} = ${plainNum(b[i])}`).join('; ');
}

export const texVec = (v: Num[]): string => `\\langle ${v.map(texNum).join(', ')} \\rangle`;
export const plainVec = (v: Num[]): string => `<${v.map(plainNum).join(', ')}>`;

export const texAssign = (vars: string[], vals: Num[]): string =>
  vars.map((v, i) => `${v} = ${texNum(vals[i])}`).join(',\\; ');
export const plainAssign = (vars: string[], vals: Num[]): string =>
  vars.map((v, i) => `${v} = ${plainNum(vals[i])}`).join(', ');

const STRETCH =
  /\\(?:def\s*\\arraystretch|renewcommand\s*(?:\{\s*\\arraystretch\s*\}|\\arraystretch))\s*\{\s*\d(?:\.\d{1,2})?\s*\}/g;
const DEFINES =
  /\\(?:[gex]?def|let|futurelet|global|long|(?:re)?newcommand|providecommand|(?:re)?newenvironment|DeclareMathOperator)(?![a-zA-Z])/;
/** The command by which a formula defines its own macros, or null. The spacing of table rows, which Algevia's own formulas
 *  set, does not count. Macros can expand to hundreds of thousands of signs within KaTeX's limit of 500 expansions (12 s
 *  for 988 signs), so formulas from a file or the keyboard must not define any. */
export const macroIn = (tex: string): string | null => DEFINES.exec(tex.replace(STRETCH, ' '))?.[0] ?? null;
