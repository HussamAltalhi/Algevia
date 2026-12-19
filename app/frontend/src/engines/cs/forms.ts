// Algevia 3.5 Release P (D-78): answers in the Computer Science formats of dataset 1.2.0 (docs/ANSWER_FORMS.md
// §Release P). Each builder returns {latex, plainText, value: {form}}; the TeX and plain text are fixed here so the
// Python checkers (scripts/verify/cs12/common.py) can re-derive them exactly.
import type { ChoiceOption, Form, TableCell } from '../../learning/forms.ts';
import { LIST_LETTERS } from '../../learning/forms.ts';
import type { SandboxTable, SqlValue } from '../../sandbox/sql.ts';

export type { ChoiceOption, TableCell };
const letter = (i: number) => `\\mathrm{(${LIST_LETTERS[i]})}`;

/** Lettered options (A)–(H), one per line, shown with a question. */
export const listTex = (opts: ChoiceOption[]) =>
  `\\begin{array}{l}${opts.map((o, i) => `${letter(i)}\\; ${o.tex}`).join(' \\\\ ')}\\end{array}`;

/** Every correct option (ks ascending). */
export const multiAnswer = (options: ChoiceOption[], ks: number[]) => ({
  latex: ks.map((k) => `${letter(k)}\\; ${options[k].tex}`).join(',\\quad '),
  plainText: ks.map((k) => `(${LIST_LETTERS[k]}) ${options[k].text}`).join('; '),
  value: { form: { t: 'multi', options, ks } as Form },
});

/** Each left item to a right item. The question shows both lists (left numbered, right lettered). */
export const matchAnswer = (left: ChoiceOption[], right: ChoiceOption[], map: number[]) => ({
  latex: `\\begin{array}{ll}${left.map((l, i) => `${l.tex} & \\to\\ ${letter(map[i])}\\; ${right[map[i]].tex}`).join(' \\\\ ')}\\end{array}`,
  plainText: left.map((l, i) => `${l.text} → (${LIST_LETTERS[map[i]]}) ${right[map[i]].text}`).join('; '),
  value: { form: { t: 'match', left, right, map } as Form },
});

/** The items (shown in this order) in the right order: order lists item indices first to last. */
export const orderAnswer = (items: ChoiceOption[], order: number[]) => ({
  latex: order.map((i) => items[i].tex).join(' \\to '),
  plainText: order.map((i) => items[i].text).join(' → '),
  value: { form: { t: 'order', items, order } as Form },
});

const ttEsc = (s: string) => s.replace(/[\\{}_%#&$^~]/g, (c) => `\\${c}`);
/** A short exact token (a state, a router, a key, ∞). */
export const tokAnswer = (v: string, alts?: string[]) => ({
  latex: `\\texttt{${ttEsc(v)}}`,
  plainText: v,
  value: { form: (alts?.length ? { t: 'tok', v, alts } : { t: 'tok', v }) as Form },
});

/** A table: cols are column headers (TeX), rows row headers (TeX, or [] for none); asked cells hold a num or tok form
 * and their text for the answer line is given in `cellText` (row-major over the asked cells). */
export const tableAnswer = (cols: string[], rows: string[], cells: TableCell[][], cellText: string[]) => {
  const head = rows.length ? ['', ...cols] : cols;
  let j = 0;
  const body = cells.map((row, r) => {
    const tex = row.map((c) => ('g' in c ? c.g : `\\boxed{${ttEsc(cellText[j++])}}`));
    return (rows.length ? [rows[r], ...tex] : tex).join(' & ');
  });
  return {
    latex: `\\begin{array}{${'c'.repeat(head.length)}}${[head.join(' & '), ...body].join(' \\\\ ')}\\end{array}`,
    plainText: cellText.join('; '),
    value: { form: { t: 'table', cols, rows, cells } as Form },
  };
};

const sqlCellTex = (v: SqlValue) =>
  v === null ? '\\mathrm{NULL}' : typeof v === 'number' ? String(v) : `\\text{${ttEsc(v)}}`;
const sqlCellText = (v: SqlValue) => (v === null ? 'NULL' : String(v));
/** The rows a query must return on the given tables (ordered: the task asks for an order). */
export const rowsAnswer = (tables: SandboxTable[], columns: string[], rows: SqlValue[][], ordered: boolean) => ({
  latex: `\\begin{array}{${'l'.repeat(columns.length)}}${[columns.map((c) => `\\texttt{${ttEsc(c)}}`).join(' & '), ...rows.map((r) => r.map(sqlCellTex).join(' & '))].join(' \\\\ ')}\\end{array}`,
  plainText: rows.length ? rows.map((r) => `(${r.map(sqlCellText).join(', ')})`).join('; ') : '(no rows)',
  value: { form: { t: 'rows', tables, cols: columns.length, rows, ordered } as Form },
});
