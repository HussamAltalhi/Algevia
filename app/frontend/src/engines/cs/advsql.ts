// Algevia 3.1 Release K (D-73): CS10 advanced SQL over two small synthetic tables — JOIN with WHERE, GROUP BY with
// HAVING, ORDER BY with LIMIT/OFFSET, LEFT JOIN with empty groups, common table expressions and window functions.
// Nothing is executed in the app's data path: the generator evaluates the query's meaning directly, the verifier
// evaluates it again row by row, and scripts/verify/steps_cs11.py runs the displayed SQL text in an isolated
// in-memory sqlite3 database (never D1). The SQL sandbox page runs learner queries on the same synthetic tables.
import type { Rng } from '../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../math/common.ts';
import { codeTex, list, sameSeq, seqOf, sequence, tt, valOf, value } from './common.ts';

export interface DeptRow {
  id: number;
  name: string;
}
export interface EmpRow {
  id: number;
  dept_id: number;
  salary: number;
}
export interface Sql2Data {
  kind:
    | 'joinCount'
    | 'joinSum'
    | 'havingCount'
    | 'havingSum'
    | 'orderLimit'
    | 'leftCount'
    | 'leftSum'
    | 'cteMax'
    | 'rank'
    | 'running';
  dept: DeptRow[];
  emp: EmpRow[];
  /** joinCount/joinSum: department name and salary bound · having*: bound · orderLimit: limit and offset · rank: bound */
  name?: string;
  bound?: number;
  limit?: number;
  offset?: number;
  sql: string[];
}
const SUB: Record<Difficulty, string> = {
  1: 'joins',
  2: 'groupHaving',
  3: 'orderLimit',
  4: 'leftJoin',
  5: 'cteWindow',
};
const NAMES = ['ops', 'dev', 'hr', 'qa', 'web'];

export function tablesTex(dept: DeptRow[], emp: EmpRow[]): string {
  const t = (head: string[], rows: (string | number)[][]) =>
    `\\begin{array}{|${'c|'.repeat(head.length)}}\\hline ${head.map(tt).join(' & ')}\\\\\\hline ${rows
      .map((r) => r.map((v) => (typeof v === 'string' ? tt(v) : v)).join(' & '))
      .join('\\\\')}\\\\\\hline\\end{array}`;
  return `${tt('dept')}\\; ${t(
    ['id', 'name'],
    dept.map((d) => [d.id, d.name]),
  )} \\quad ${tt('emp')}\\; ${t(
    ['id', 'dept_id', 'salary'],
    emp.map((e) => [e.id, e.dept_id, e.salary]),
  )}`;
}
const byId = <T extends { id: number }>(xs: T[]) => [...xs].sort((a, b) => a.id - b.id);
const setTex = (xs: number[]) => `\\{${xs.join(', ')}\\}`;

function draft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const k = rng.int(3, 4);
  const dept: DeptRow[] = rng
    .shuffle([...NAMES])
    .slice(0, k)
    .map((name, i) => ({ id: i + 1, name }));
  const n = rng.int(6, 9);
  const used = L === 4 ? k - 1 : k; // LEFT JOIN: the last department has no employees
  const emp: EmpRow[] = Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    dept_id: rng.int(1, used),
    salary: rng.int(6, 18) * 5,
  }));
  const ofDept = (id: number) => emp.filter((e) => e.dept_id === id);
  let d: Sql2Data;
  let steps: Step[];
  let answer: ReturnType<typeof value> | ReturnType<typeof sequence>;
  if (L === 1) {
    const kind = rng.pick(['joinCount', 'joinSum'] as const);
    const dp = rng.pick(dept);
    const bound = rng.pick(emp).salary - 5 * rng.int(0, 1);
    const kept = emp.filter((e) => e.dept_id === dp.id && e.salary > bound);
    if (kept.length < (kind === 'joinSum' ? 2 : 1) || kept.length === ofDept(dp.id).length) return null;
    const agg = kind === 'joinCount' ? 'COUNT(*)' : 'SUM(e.salary)';
    d = {
      kind,
      dept,
      emp,
      name: dp.name,
      bound,
      sql: [
        `SELECT ${agg}`,
        'FROM emp e JOIN dept d ON e.dept_id = d.id',
        `WHERE d.name = '${dp.name}' AND e.salary > ${bound}`,
      ],
    };
    const v = kind === 'joinCount' ? kept.length : kept.reduce((s, e) => s + e.salary, 0);
    steps = [
      {
        k: 'sql.joinRows',
        p: { ids: list(kept.map((e) => e.id)) },
        tex: `\\mathtt{e.id} \\in ${setTex(kept.map((e) => e.id))}`,
      },
      kind === 'joinCount'
        ? { k: 'sql.count', tex: `\\mathrm{COUNT} = ${v}` }
        : { k: 'sql.sum', tex: `${kept.map((e) => e.salary).join(' + ')} = ${v}` },
    ];
    answer = value(v);
  } else if (L === 2) {
    const kind = rng.pick(['havingCount', 'havingSum'] as const);
    const groups = dept.map((g) => g.id).filter((id) => ofDept(id).length > 0);
    const stat = (id: number) =>
      kind === 'havingCount' ? ofDept(id).length : ofDept(id).reduce((s, e) => s + e.salary, 0);
    const bound = stat(rng.pick(groups)) - (kind === 'havingCount' ? 0 : 5);
    const kept = groups.filter((id) => stat(id) >= bound);
    if (kept.length === 0 || kept.length === groups.length) return null;
    d = {
      kind,
      dept,
      emp,
      bound,
      sql: [
        'SELECT dept_id FROM emp',
        'GROUP BY dept_id',
        `HAVING ${kind === 'havingCount' ? 'COUNT(*)' : 'SUM(salary)'} >= ${bound}`,
        'ORDER BY dept_id',
      ],
    };
    steps = [
      {
        k: kind === 'havingCount' ? 'sql.groupCounts' : 'sql.groupSums',
        tex: groups.map((id) => `${id}: ${stat(id)}`).join(',\\; '),
      },
      { k: 'result', tex: kept.join(',\\; ') },
    ];
    answer = sequence(kept);
  } else if (L === 3) {
    const limit = rng.int(2, 4);
    const offset = rng.bool(0.5) ? rng.int(1, 2) : 0;
    const order = [...emp].sort((a, b) => b.salary - a.salary || a.id - b.id).map((e) => e.id);
    const kept = order.slice(offset, offset + limit);
    if (kept.length < limit) return null;
    d = {
      kind: 'orderLimit',
      dept,
      emp,
      limit,
      offset,
      sql: ['SELECT id FROM emp', 'ORDER BY salary DESC, id', `LIMIT ${limit}${offset ? ` OFFSET ${offset}` : ''}`],
    };
    steps = [
      { k: 'sql.order', tex: order.join(',\\; ') },
      { k: 'result', tex: kept.join(',\\; ') },
    ];
    answer = sequence(kept);
  } else if (L === 4) {
    const kind = rng.pick(['leftCount', 'leftSum'] as const);
    const vals = byId(dept).map((g) =>
      kind === 'leftCount' ? ofDept(g.id).length : ofDept(g.id).reduce((s, e) => s + e.salary, 0),
    );
    if (vals.filter((v) => v > 0).length < 2) return null;
    d = {
      kind,
      dept,
      emp,
      sql: [
        `SELECT ${kind === 'leftCount' ? 'COUNT(e.id)' : 'COALESCE(SUM(e.salary), 0)'}`,
        'FROM dept d LEFT JOIN emp e ON e.dept_id = d.id',
        'GROUP BY d.id',
        'ORDER BY d.id',
      ],
    };
    steps = [
      {
        k: 'sql.leftJoin',
        tex: byId(dept)
          .map((g) => `${g.id}: ${setTex(ofDept(g.id).map((e) => e.id))}`)
          .join(',\\; '),
      },
      { k: 'result', tex: vals.join(',\\; ') },
    ];
    answer = sequence(vals);
  } else {
    const kind = rng.pick(['cteMax', 'rank', 'running'] as const);
    if (kind === 'cteMax') {
      const groups = dept.map((g) => g.id).filter((id) => ofDept(id).length > 0);
      const top = new Map(groups.map((id) => [id, Math.max(...ofDept(id).map((e) => e.salary))]));
      const kept = emp.filter((e) => e.salary === top.get(e.dept_id)).map((e) => e.id);
      d = {
        kind,
        dept,
        emp,
        sql: [
          'WITH t AS (SELECT dept_id, MAX(salary) AS m',
          '           FROM emp GROUP BY dept_id)',
          'SELECT e.id FROM emp e',
          'JOIN t ON e.dept_id = t.dept_id AND e.salary = t.m',
          'ORDER BY e.id',
        ],
      };
      steps = [
        { k: 'sql.cte', tex: groups.map((id) => `${id} \\mapsto ${top.get(id)}`).join(',\\; ') },
        { k: 'result', tex: kept.join(',\\; ') },
      ];
      answer = sequence(kept);
    } else if (kind === 'rank') {
      const bound = 2;
      const rank = (e: EmpRow) => 1 + ofDept(e.dept_id).filter((o) => o.salary > e.salary).length;
      const kept = emp.filter((e) => rank(e) <= bound).map((e) => e.id);
      if (kept.length === emp.length) return null;
      d = {
        kind,
        dept,
        emp,
        bound,
        sql: [
          'SELECT id FROM (',
          '  SELECT id, RANK() OVER (PARTITION BY dept_id',
          '                          ORDER BY salary DESC) AS r',
          '  FROM emp) AS x',
          `WHERE r <= ${bound} ORDER BY id`,
        ],
      };
      steps = [
        { k: 'sql.rank', tex: emp.map((e) => `${e.id}: ${rank(e)}`).join(',\\; ') },
        { k: 'result', tex: kept.join(',\\; ') },
      ];
      answer = sequence(kept);
    } else {
      const sums: number[] = [];
      emp.forEach((e, i) => sums.push((i ? sums[i - 1] : 0) + e.salary));
      d = { kind, dept, emp, sql: ['SELECT SUM(salary) OVER (ORDER BY id)', 'FROM emp', 'ORDER BY id'] };
      steps = [
        {
          k: 'sql.running',
          tex: emp.map((e, i) => (i === 0 ? `${e.salary}` : `${sums[i - 1]} + ${e.salary} = ${sums[i]}`)).join(',\\; '),
        },
        { k: 'result', tex: sums.join(',\\; ') },
      ];
      answer = sequence(sums);
    }
  }
  const single = d.kind === 'joinCount' || d.kind === 'joinSum';
  return {
    subcategory: SUB[L],
    difficulty: L,
    question: {
      latex: `\\begin{array}{c}${tablesTex(dept, emp)}\\\\[6pt]${codeTex(d.sql)}\\end{array}`,
      plainText: `dept: ${dept.map((g) => `(${g.id}, ${g.name})`).join('; ')} | emp: ${emp
        .map((e) => `(${e.id}, ${e.dept_id}, ${e.salary})`)
        .join('; ')} | ${d.sql.map((l) => l.trim()).join(' ')}`,
      instructionKey: single ? 'q.sql2.value' : 'q.sql2.column',
    },
    data: d,
    answer,
    solutionSteps: steps,
    canonical: `${d.kind}|${JSON.stringify(dept)}|${JSON.stringify(emp)}|${d.sql.join(' ')}`,
    handwritingCells: (dept.length + emp.length) * 3,
  };
}

/** The verifier's route: a nested-loop join of rows into records, then filtering, grouping and sorting by hand. */
export function evaluate(d: Sql2Data): number[] {
  const joined = d.emp.flatMap((e) => d.dept.filter((g) => g.id === e.dept_id).map((g) => ({ ...e, name: g.name })));
  const groups = new Map<number, EmpRow[]>();
  for (const e of d.emp) groups.set(e.dept_id, [...(groups.get(e.dept_id) ?? []), e]);
  const ids = [...groups.keys()].sort((a, b) => a - b);
  const total = (xs: EmpRow[]) => xs.reduce((s, e) => s + e.salary, 0);
  switch (d.kind) {
    case 'joinCount':
    case 'joinSum': {
      const kept = joined.filter((r) => r.name === d.name && r.salary > d.bound!);
      return [d.kind === 'joinCount' ? kept.length : total(kept)];
    }
    case 'havingCount':
      return ids.filter((id) => groups.get(id)!.length >= d.bound!);
    case 'havingSum':
      return ids.filter((id) => total(groups.get(id)!) >= d.bound!);
    case 'orderLimit': {
      const sorted = [...d.emp].sort((a, b) => (a.salary !== b.salary ? b.salary - a.salary : a.id - b.id));
      return sorted.slice(d.offset!, d.offset! + d.limit!).map((e) => e.id);
    }
    case 'leftCount':
    case 'leftSum':
      return [...d.dept]
        .sort((a, b) => a.id - b.id)
        .map((g) => groups.get(g.id) ?? [])
        .map((xs) => (d.kind === 'leftCount' ? xs.length : total(xs)));
    case 'cteMax':
      return d.emp.filter((e) => groups.get(e.dept_id)!.every((o) => o.salary <= e.salary)).map((e) => e.id);
    case 'rank':
      return d.emp
        .filter((e) => groups.get(e.dept_id)!.filter((o) => o.salary > e.salary).length < d.bound!)
        .map((e) => e.id);
    case 'running':
      return d.emp.map((_, i) => total(d.emp.slice(0, i + 1)));
  }
}
export const advSqlEngine: CategoryEngine = {
  id: 'CS10',
  version: '1.0.0',
  subcategories: Object.values(SUB),
  generate: draft,
  verify(ex: Exercise) {
    const d = ex.data as Sql2Data;
    const single = d.kind === 'joinCount' || d.kind === 'joinSum';
    return runChecks('row-loop-eval@1', [
      ['idsInOrder', () => d.emp.every((e, i) => e.id === i + 1) && d.dept.every((g, i) => g.id === i + 1)],
      ['readOnlySingleStatement', () => /^(SELECT|WITH)\b/.test(d.sql[0]) && !d.sql.join(' ').includes(';')],
      ['recomputed', () => (single ? evaluate(d)[0] === valOf(ex) : sameSeq(evaluate(d), seqOf(ex)))],
    ]);
  },
};
