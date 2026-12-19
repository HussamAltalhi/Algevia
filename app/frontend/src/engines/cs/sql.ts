// Algevia 3.0 Release D (D-63, D-66): CS03 SQL queries over one small table. Nothing is executed in the app: the
// generator evaluates its own query structure, the verifier evaluates it again by another route, and
// scripts/verify/steps_cs.py runs the displayed SQL text in an isolated in-memory sqlite3 database (never D1).
import type { Rng } from '../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../math/common.ts';
import { codeTex, list, tt, valOf, value } from './common.ts';

export type Col = 'age' | 'salary' | 'dept';
export interface Cond {
  col: Col;
  op: '>' | '<' | '>=' | '<=' | '=' | '<>';
  val: number | string;
}
export interface Row {
  id: number;
  dept: string;
  age: number;
  salary: number;
}
export interface SqlData {
  kind: 'count' | 'sum' | 'max' | 'min' | 'groupMax' | 'aboveAverage';
  rows: Row[];
  col?: 'age' | 'salary';
  where?: Cond[];
  join?: 'AND' | 'OR';
  sql: string[];
}
const SQL_SUB: Record<SqlData['kind'], string> = {
  count: 'countWhere',
  sum: 'sumWhere',
  max: 'maxWhere',
  min: 'minWhere',
  groupMax: 'groupByMax',
  aboveAverage: 'subqueryAverage',
};
const condText = (c: Cond) => `${c.col} ${c.op} ${typeof c.val === 'string' ? `'${c.val}'` : c.val}`;
export function holds(r: Row, c: Cond): boolean {
  const x = r[c.col];
  switch (c.op) {
    case '>':
      return x > c.val;
    case '<':
      return x < c.val;
    case '>=':
      return x >= c.val;
    case '<=':
      return x <= c.val;
    case '=':
      return x === c.val;
    case '<>':
      return x !== c.val;
  }
}
const matches = (r: Row, d: Pick<SqlData, 'where' | 'join'>) =>
  d.join === 'OR' ? (d.where ?? []).some((c) => holds(r, c)) : (d.where ?? []).every((c) => holds(r, c));

function randCond(rng: Rng, rows: Row[]): Cond {
  const col = rng.pick(['age', 'salary', 'salary', 'dept'] as const);
  if (col === 'dept') return { col, op: rng.pick(['=', '<>'] as const), val: rng.pick(rows).dept };
  return { col, op: rng.pick(['>', '<', '>=', '<='] as const), val: rng.pick(rows)[col] + rng.int(-2, 2) };
}
export function tableTex(rows: Row[]): string {
  const head = ['id', 'dept', 'age', 'salary'].map(tt).join(' & ');
  const body = rows.map((r) => `${r.id} & ${tt(r.dept)} & ${r.age} & ${r.salary}`).join('\\\\');
  return `\\begin{array}{|c|c|c|c|}\\hline ${head}\\\\\\hline ${body}\\\\\\hline\\end{array}`;
}
const KINDS: Record<Difficulty, SqlData['kind'][]> = {
  1: ['count'],
  2: ['sum'],
  3: ['count'],
  4: ['max', 'min'],
  5: ['groupMax', 'aboveAverage'],
};
function sqlDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const kind = rng.pick(KINDS[L]);
  const n = rng.int(5, 8);
  const depts = ['A', 'B', 'C'];
  const rows: Row[] = Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    dept: rng.pick(depts),
    age: rng.int(20, 60),
    salary: rng.int(30, 90),
  }));
  const ids = (rs: Row[]) => rs.map((r) => r.id);
  const whereStep = (rs: Row[]): Step => ({
    k: 'sql.where',
    p: { ids: list(ids(rs)) },
    tex: `\\mathtt{id} \\in \\{${ids(rs).join(', ')}\\}`,
  });
  let d: SqlData;
  let steps: Step[];
  let answer: number;
  if (kind === 'groupMax') {
    const groups = depts.filter((g) => rows.some((r) => r.dept === g));
    if (groups.length < 2) return null;
    const totals = groups.map((g) => rows.filter((r) => r.dept === g).reduce((s, r) => s + r.salary, 0));
    answer = Math.max(...totals);
    d = {
      kind,
      rows,
      sql: ['SELECT MAX(total)', 'FROM (SELECT dept, SUM(salary) AS total', '      FROM emp GROUP BY dept) AS g'],
    };
    steps = [
      ...groups.map((g, i) => ({
        k: 'sql.group',
        p: { dept: g },
        tex: `${tt(g)}: ${rows
          .filter((r) => r.dept === g)
          .map((r) => r.salary)
          .join(' + ')} = ${totals[i]}`,
      })),
      { k: 'sql.max', tex: `\\max(${totals.join(', ')}) = ${answer}` },
    ];
  } else if (kind === 'aboveAverage') {
    const sum = rows.reduce((s, r) => s + r.salary, 0);
    const above = rows.filter((r) => r.salary * n > sum);
    if (above.length === 0) return null;
    answer = above.length;
    d = { kind, rows, sql: ['SELECT COUNT(*)', 'FROM emp', 'WHERE salary > (SELECT AVG(salary) FROM emp)'] };
    steps = [
      { k: 'sql.avg', tex: `\\mathrm{AVG} = \\frac{${sum}}{${n}}` },
      whereStep(above),
      { k: 'sql.count', tex: `\\mathrm{COUNT} = ${answer}` },
    ];
  } else {
    const where = L >= 3 ? [randCond(rng, rows), randCond(rng, rows)] : [randCond(rng, rows)];
    if (where.length === 2 && condText(where[0]) === condText(where[1])) return null;
    const join = L >= 3 ? (L === 4 ? 'AND' : rng.pick(['AND', 'OR'] as const)) : undefined;
    const hit = rows.filter((r) => matches(r, { where, join }));
    if (hit.length === 0 || hit.length === n || (kind !== 'count' && hit.length < 2)) return null;
    const col: 'age' | 'salary' | undefined = kind === 'count' ? undefined : rng.pick(['age', 'salary'] as const);
    const agg = kind === 'count' ? 'COUNT(*)' : `${kind.toUpperCase()}(${col})`;
    d = {
      kind,
      rows,
      col,
      where,
      join,
      sql: [`SELECT ${agg}`, 'FROM emp', `WHERE ${where.map(condText).join(` ${join ?? 'AND'} `)}`],
    };
    const vals = col ? hit.map((r) => r[col]) : [];
    answer =
      kind === 'count'
        ? hit.length
        : kind === 'sum'
          ? vals.reduce((s, v) => s + v, 0)
          : kind === 'max'
            ? Math.max(...vals)
            : Math.min(...vals);
    steps = [
      whereStep(hit),
      kind === 'count'
        ? { k: 'sql.count', tex: `\\mathrm{COUNT} = ${answer}` }
        : kind === 'sum'
          ? { k: 'sql.sum', tex: `${vals.join(' + ')} = ${answer}` }
          : { k: `sql.${kind}`, tex: `\\${kind}(${vals.join(', ')}) = ${answer}` },
    ];
  }
  return {
    subcategory: SQL_SUB[kind],
    difficulty: L,
    question: {
      latex: `\\begin{array}{c}${tableTex(rows)}\\\\[6pt]${codeTex(d.sql)}\\end{array}`,
      plainText: `emp: ${rows.map((r) => `(${r.id}, ${r.dept}, ${r.age}, ${r.salary})`).join('; ')} | ${d.sql.map((l) => l.trim()).join(' ')}`,
      instructionKey: 'q.sql.result',
    },
    data: d,
    answer: value(answer),
    solutionSteps: steps,
    canonical: `${kind}|${JSON.stringify(rows)}|${d.sql.join(' ')}`,
    handwritingCells: rows.length * 4,
  };
}

/** Independent evaluation by columns: each condition becomes a boolean column, aggregates fold over columns. */
function evaluate(d: SqlData): number {
  const colOf = (c: 'age' | 'salary') => d.rows.map((r) => r[c]);
  if (d.kind === 'groupMax') {
    const totals = new Map<string, number>();
    d.rows.forEach((r) => totals.set(r.dept, (totals.get(r.dept) ?? 0) + r.salary));
    return [...totals.values()].sort((a, b) => b - a)[0];
  }
  if (d.kind === 'aboveAverage') {
    const sal = colOf('salary');
    const avg = sal.reduce((s, v) => s + v, 0) / sal.length;
    return sal.filter((v) => v > avg).length;
  }
  const masks = (d.where ?? []).map((c) => d.rows.map((r) => holds(r, c)));
  const keep = d.rows.map((_, i) => (d.join === 'OR' ? masks.some((m) => m[i]) : masks.every((m) => m[i])));
  const picked = d.col ? colOf(d.col).filter((_, i) => keep[i]) : keep.filter(Boolean).map(() => 1);
  if (d.kind === 'count') return keep.filter(Boolean).length;
  if (d.kind === 'sum') return picked.reduce((s, v) => s + v, 0);
  return [...picked].sort((a, b) => (d.kind === 'max' ? b - a : a - b))[0];
}
export const sqlEngine: CategoryEngine = {
  id: 'CS03',
  version: '1.0.0',
  subcategories: [...new Set(Object.values(SQL_SUB))],
  generate: (rng, opts) => sqlDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as SqlData;
    return runChecks('column-eval@1', [
      ['idsInOrder', () => d.rows.every((r, i) => r.id === i + 1)],
      ['queryShown', () => ex.question.latex.includes(tt(d.sql[0]))],
      ['recomputedByColumns', () => evaluate(d) === valOf(ex)],
    ]);
  },
};
