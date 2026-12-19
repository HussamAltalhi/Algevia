// Algevia 3.5 Release P (D-78): comparing a query's result with the expected result (the SQL lab). Pure and
// synchronous: the learner's query runs in the sandbox worker (src/workers/sql.worker.ts), and only its result set
// reaches this module. The rules (docs/ANSWER_FORMS.md §SQL results):
// - columns are compared by position; their names are not compared (aliases are free); the count must match;
// - rows form a multiset — duplicates count — unless the expected result is ordered (the reference query sorts),
//   then the rows must also come in the same order;
// - NULL equals only NULL; the text 'NULL' is text;
// - numbers equal numbers when they agree to 1e-9 relative (3 = 3.0); a number never equals text ('3' ≠ 3);
// - text is compared exactly (case and spaces count);
// - a result cut at the row limit is never accepted.
import type { SqlValue } from './sql.ts';

export interface ExpectedRows {
  cols: number;
  rows: SqlValue[][];
  ordered: boolean;
}
export interface ActualRows {
  columns: string[];
  rows: SqlValue[][];
  truncated: boolean;
}
export type CompareReason = 'columns' | 'rows' | 'order' | 'truncated';
export interface CompareResult {
  ok: boolean;
  reason: CompareReason | null;
  /** expected rows the actual result lacks (multiset difference), at most 10 */
  missing: SqlValue[][];
  /** rows the actual result has beyond the expected ones, at most 10 */
  extra: SqlValue[][];
  /** ordered results only: the first row position that differs, else -1 */
  firstDiff: number;
}

export function sameValue(a: SqlValue, b: SqlValue): boolean {
  if (a === null || b === null) return a === b;
  if (typeof a === 'number' && typeof b === 'number') {
    if (a === b) return true;
    return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  }
  return typeof a === typeof b && a === b;
}

/** A key equal for values sameValue calls equal (numbers rounded to 12 significant digits). */
const valueKey = (v: SqlValue) =>
  v === null ? 'N' : typeof v === 'number' ? `n${Number(v.toPrecision(12))}` : `s${JSON.stringify(v)}`;
const rowKey = (r: SqlValue[]) => r.map(valueKey).join('\u0001');
const sameRow = (a: SqlValue[], b: SqlValue[]) => a.length === b.length && a.every((v, i) => sameValue(v, b[i]));

export function compareRows(expected: ExpectedRows, actual: ActualRows): CompareResult {
  const out = (reason: CompareReason | null, missing: SqlValue[][] = [], extra: SqlValue[][] = [], firstDiff = -1) => ({
    ok: reason === null,
    reason,
    missing: missing.slice(0, 10),
    extra: extra.slice(0, 10),
    firstDiff,
  });
  if (actual.truncated) return out('truncated');
  if (actual.columns.length !== expected.cols || actual.rows.some((r) => r.length !== expected.cols))
    return out('columns');
  // multiset difference both ways
  const count = new Map<string, number>();
  for (const r of actual.rows) count.set(rowKey(r), (count.get(rowKey(r)) ?? 0) + 1);
  const missing: SqlValue[][] = [];
  for (const r of expected.rows) {
    const k = rowKey(r);
    const n = count.get(k) ?? 0;
    if (n > 0) count.set(k, n - 1);
    else missing.push(r);
  }
  const left = new Map(count);
  const extra: SqlValue[][] = [];
  for (const r of actual.rows) {
    const k = rowKey(r);
    const n = left.get(k) ?? 0;
    if (n > 0) {
      extra.push(r);
      left.set(k, n - 1);
    }
  }
  if (missing.length || extra.length) return out('rows', missing, extra);
  if (expected.ordered) {
    const i = expected.rows.findIndex((r, j) => !sameRow(r, actual.rows[j]));
    if (i >= 0) return out('order', [], [], i);
  }
  return out(null);
}

/** The typed value of a query-result field: what the sandbox returned for the learner's query, as JSON. */
export interface TypedRows {
  sql: string;
  columns: string[];
  rows: SqlValue[][];
  truncated: boolean;
}

const isValue = (v: unknown): v is SqlValue => v === null || typeof v === 'string' || Number.isFinite(v);

/** Reads a typed query-result field strictly; null when it is not one. */
export function readTypedRows(raw: string): TypedRows | null {
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
    const { sql, columns, rows, truncated } = o;
    if (typeof sql !== 'string' || typeof truncated !== 'boolean') return null;
    if (!Array.isArray(columns) || !columns.every((c) => typeof c === 'string')) return null;
    if (!Array.isArray(rows) || rows.length > 1000) return null;
    if (!rows.every((r) => Array.isArray(r) && r.every(isValue))) return null;
    return { sql, columns: columns as string[], rows: rows as SqlValue[][], truncated };
  } catch {
    return null;
  }
}
