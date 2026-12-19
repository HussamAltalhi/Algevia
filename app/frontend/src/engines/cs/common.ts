// Algevia 3.0 Release D (D-63, D-66): helpers shared by the Computer Science engines. Every answer is one exact
// integer ({value}) or an ordered list of integers ({sequence}); code, tables and SQL are typeset in TeX (\texttt)
// so every page that shows a question shows these too. scripts/verify/steps_cs.py re-derives every step.
import type { Exercise } from '../../core/types.ts';

export const value = (v: number) => ({ latex: String(v), plainText: String(v), value: { value: v } });
export const sequence = (xs: number[], sep = ',\\; ', plainSep = ', ') => ({
  latex: xs.join(sep),
  plainText: xs.join(plainSep),
  value: { sequence: xs },
});
export const dotted = (xs: number[]) => sequence(xs, '.', '.');

/** Escape text for \texttt{…}; a space becomes a control space so runs of spaces keep their width. */
export function ttEscape(s: string): string {
  return s.replace(/[\\{}_%#&$^~ ]/g, (c) => (c === ' ' ? '\\ ' : c === '\\' ? '\\textbackslash{}' : `\\${c}`));
}
export const tt = (s: string) => `\\texttt{${ttEscape(s)}}`;
/** Lines of code, left-aligned, one \texttt per line. */
export const codeTex = (lines: string[]) => `\\begin{array}{l}${lines.map(tt).join('\\\\')}\\end{array}`;

export const bin = (v: number, width = 8) => v.toString(2).padStart(width, '0');
export const mtt = (s: string | number) => `\\mathtt{${s}}`;

export const seqOf = (ex: Exercise): number[] => (ex.answer.value as { sequence: number[] }).sequence;
export const valOf = (ex: Exercise): number => (ex.answer.value as { value: number }).value;
export const sameSeq = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);
export const list = (xs: readonly (number | string)[]) => xs.join(',');
