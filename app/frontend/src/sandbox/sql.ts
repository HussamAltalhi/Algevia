// Algevia 3.1 Release K (D-73): the local SQL sandbox. A query runs against the exercise's own synthetic tables in a
// fresh in-memory SQLite database inside a dedicated Web Worker (sql.js, WebAssembly). It never reaches the network,
// the device's results database or the private cloud database: there is no connection to any of them to reach.
// The worker is terminated after a time limit, the database is read-only after the tables are filled, and only one
// SELECT (or WITH … SELECT) statement is accepted.

export type SqlValue = number | string | null;
export interface SandboxTable {
  name: string;
  columns: string[];
  rows: SqlValue[][];
}
export interface SandboxResult {
  columns: string[];
  rows: SqlValue[][];
  /** more rows than the limit were produced; only the first MAX_ROWS are returned */
  truncated: boolean;
  ms: number;
}
export type SandboxError =
  'empty' | 'tooLong' | 'notSelect' | 'oneStatement' | 'readOnly' | 'timeout' | 'engine' | 'sql';

export const MAX_SQL = 2000;
export const MAX_ROWS = 100;
export const TIME_LIMIT_MS = 3000;
/** Loading the engine (the worker script and sql.js's WebAssembly, about 0.7 MB) has its own, longer limit: the query
 * limit counts from the moment the engine is ready, so a slow first download is never mistaken for a slow query. */
export const LOAD_LIMIT_MS = 30_000;

/** The synthetic tables an exercise's data describes: CS03 (one table emp) and CS10 (dept and emp); null otherwise. */
export function sandboxTables(category: string, data: unknown): SandboxTable[] | null {
  const d = data as Record<string, unknown> | null;
  if (!d || typeof d !== 'object') return null;
  const table = (name: string, rows: unknown): SandboxTable | null => {
    if (!Array.isArray(rows) || !rows.length || typeof rows[0] !== 'object' || rows[0] === null) return null;
    const columns = Object.keys(rows[0] as object);
    if (!columns.length || !columns.every((c) => /^[a-z_][a-z0-9_]*$/.test(c))) return null;
    const out = (rows as Record<string, unknown>[]).map((r) =>
      columns.map((c) => (typeof r[c] === 'number' || typeof r[c] === 'string' ? (r[c] as SqlValue) : null)),
    );
    return { name, columns, rows: out };
  };
  if (category === 'CS03') {
    const t = table('emp', d.rows);
    return t ? [t] : null;
  }
  if (category === 'CS10') {
    const dept = table('dept', d.dept);
    const emp = table('emp', d.emp);
    return dept && emp ? [dept, emp] : null;
  }
  return null;
}

/** The exercise's own query, as shown in the question (a starting point the learner can change). */
export const sandboxStarter = (data: unknown): string => {
  const sql = (data as { sql?: unknown } | null)?.sql;
  return Array.isArray(sql) ? sql.filter((l) => typeof l === 'string').join('\n') : '';
};

/** Strips comments, string literals and quoted names so that the statement checks look at SQL keywords only. One pass from
 * left to right, as SQLite reads the text (Release W): with one pass per kind, `/* -- *\/ DROP …` counted as a comment. */
export function skeleton(sql: string): string {
  return sql.replace(
    /--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|'(?:[^']|'')*'?|"(?:[^"]|"")*"?|`(?:[^`]|``)*`?|\[[^\]]*\]?/g,
    (m) => (m[0] === "'" ? "''" : m[0] === '-' || m[0] === '/' ? ' ' : '""'),
  );
}

/** Release W (B08): asks how SQLite would answer the query instead of answering it. The prefix is added by the app after
 * `precheck` has accepted the typed text, so the rules for what may be typed stay the same; the query itself is not run. */
export const planSql = (sql: string) => `EXPLAIN QUERY PLAN ${sql}`;

/** Checks done before anything runs (the worker repeats the statement count with the SQLite parser). */
export function precheck(sql: string): SandboxError | null {
  const s = sql.trim();
  if (!s) return 'empty';
  if (s.length > MAX_SQL) return 'tooLong';
  const k = skeleton(s).trim().replace(/;\s*$/, '');
  if (!/^(select|with)\b/i.test(k)) return 'notSelect';
  if (k.includes(';')) return 'oneStatement';
  return null;
}
