// Algevia 3.5 Release P (D-78): CS19 SQL lab — writing queries. The task is stated language-neutrally as a
// relational-algebra expression over two small synthetic tables (shown with the question); the learner writes one
// SELECT that returns exactly that relation, and the answer form `rows` compares result sets (src/sandbox/compare.ts:
// columns by position, a multiset of rows unless the expression sorts with τ, NULL = NULL only, numbers numerically).
// Semantics stated in the instruction: π, σ, ⋈, ⟕, × and γ keep duplicate rows (bag semantics, as SQL); δ, ∪, ∩, −
// return distinct rows (DISTINCT, UNION, INTERSECT, EXCEPT); a comparison with NULL is not true; τ sorts (↑ ascending,
// ↓ descending) and is the only operator that makes row order matter.
// Levels (subcategories) and shapes:
//   L1 projectSelect  π(σ(T))
//   L2 orderBy        τ(π(σ(T))) with a tie on the first key broken by the second;  distinct  [τ](δ(π(σ(T))))
//   L3 groupBy        γ(σ(T)) with COUNT/SUM/MIN/MAX/AVG (AVG only when exact);  having  σ(γ(T))
//   L4 innerJoin      π(σ(C ⋈ P));  leftJoin  π(P ⟕ C) or γ(P ⟕ C) with unmatched rows
//   L5 nulls          IS NULL / COUNT(col) against COUNT(*);  setOps  π(…) ∪ ∩ − π(…);  aggSubquery  σ(T × γ(T))
// data: the tables, the expression tree and the reference query (data.ref, one SELECT, shown in the last step).
// The generator evaluates the tree on positional rows; verify() evaluates it again with a second evaluator (records,
// hash joins, sort-based grouping) and compares the stored rows; scripts/verify/cs12/cs19.py runs data.ref in an
// in-memory sqlite3 database and evaluates the tree a third time.
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../../math/common.ts';
import { codeTex, tt } from '../common.ts';
import { rowsAnswer } from '../forms.ts';

export type V = number | string | null;
export interface Table {
  name: string;
  columns: string[];
  rows: V[][];
}
export type Op = '=' | '<>' | '<' | '<=' | '>' | '>=' | 'null' | 'notnull';
/** a comparison: column op value (v), column op column (w), or a NULL test */
export interface Atom {
  c: string;
  op: Op;
  v?: number | string;
  w?: string;
}
export interface Cond {
  b: 'and' | 'or';
  a: Atom[];
}
export type Fn = 'COUNT' | 'SUM' | 'MIN' | 'MAX' | 'AVG';
/** [function, column or '*', result name] */
export type Agg = [Fn, string, string];
export type Node =
  | { o: 't'; t: string }
  | { o: 's'; c: Cond; x: Node }
  | { o: 'p'; a: string[]; x: Node }
  | { o: 'd'; x: Node }
  | { o: 'o'; k: [string, 1 | -1][]; x: Node }
  | { o: 'g'; g: string[]; f: Agg[]; x: Node }
  | { o: 'j'; on: [string, string]; left: boolean; l: Node; r: Node }
  | { o: 'x'; l: Node; r: Node }
  | { o: 'u' | 'i' | 'm'; l: Node; r: Node };
export type Kind =
  | 'projectSelect'
  | 'orderBy'
  | 'distinct'
  | 'groupBy'
  | 'having'
  | 'innerJoin'
  | 'leftJoin'
  | 'nulls'
  | 'setOps'
  | 'aggSubquery';
export interface SqlwData {
  kind: Kind;
  tables: Table[];
  ra: Node;
  ref: string;
}
const LEVEL: Record<Kind, number> = {
  projectSelect: 1,
  orderBy: 2,
  distinct: 2,
  groupBy: 3,
  having: 3,
  innerJoin: 4,
  leftJoin: 4,
  nulls: 5,
  setOps: 5,
  aggSubquery: 5,
};

// ---------------------------------------------------------------- scenarios and tables
interface Col {
  n: string;
  ty: 'int' | 'text';
  /** a key or reference: not used in conditions */
  id?: boolean;
}
interface Dom {
  /** parent and child table; child.fk references parent.key */
  parent: string;
  child: string;
  key: string;
  fk: string;
  /** parent's unique name column and a child column to count */
  pname: string;
  ccount: string;
  cols: Record<string, Col[]>;
  /** union-compatible pairs [parent column, child column] */
  pairs: [string, string][];
  make(rng: Rng, dangling: boolean): Table[];
}
const PEOPLE = ['ali', 'sara', 'omar', 'lina', 'adam', 'nora', 'hana', 'zaid', 'maya', 'yusuf', 'rami', 'dana'];
const CITIES = ['amman', 'cairo', 'doha', 'rome', 'oslo'];
const maybe = (rng: Rng, p: number, v: V): V => (rng.bool(p) ? null : v);
const ids = (n: number, from: number) => Array.from({ length: n }, (_, i) => from + i);

const DOMS: Dom[] = [
  {
    parent: 'dept',
    child: 'emp',
    key: 'did',
    fk: 'did',
    pname: 'dname',
    ccount: 'eid',
    cols: {
      dept: [
        { n: 'did', ty: 'int', id: true },
        { n: 'dname', ty: 'text' },
        { n: 'city', ty: 'text' },
      ],
      emp: [
        { n: 'eid', ty: 'int', id: true },
        { n: 'ename', ty: 'text' },
        { n: 'did', ty: 'int', id: true },
        { n: 'salary', ty: 'int' },
        { n: 'city', ty: 'text' },
      ],
    },
    pairs: [
      ['city', 'city'],
      ['did', 'did'],
    ],
    make(rng, dangling) {
      const nd = rng.int(4, 5);
      const dn = rng.shuffle(['ops', 'dev', 'hr', 'qa', 'web', 'art', 'law']).slice(0, nd);
      const dept = ids(nd, 1).map((d, i) => [d, dn[i], rng.pick(CITIES)] as V[]);
      const ne = rng.int(7, 10);
      const names = rng.shuffle([...PEOPLE]).slice(0, ne);
      const used = dangling ? ids(nd - 1, 1) : ids(nd, 1);
      const emp = ids(ne, 101).map(
        (e, i) =>
          [
            e,
            names[i],
            maybe(rng, 0.1, rng.pick(used)),
            maybe(rng, 0.12, 30 + 5 * rng.int(0, 6)),
            rng.pick(CITIES),
          ] as V[],
      );
      return [
        { name: 'dept', columns: ['did', 'dname', 'city'], rows: dept },
        { name: 'emp', columns: ['eid', 'ename', 'did', 'salary', 'city'], rows: emp },
      ];
    },
  },
  {
    parent: 'product',
    child: 'sale',
    key: 'pid',
    fk: 'pid',
    pname: 'pname',
    ccount: 'sid',
    cols: {
      product: [
        { n: 'pid', ty: 'int', id: true },
        { n: 'pname', ty: 'text' },
        { n: 'cat', ty: 'text' },
        { n: 'price', ty: 'int' },
      ],
      sale: [
        { n: 'sid', ty: 'int', id: true },
        { n: 'pid', ty: 'int', id: true },
        { n: 'qty', ty: 'int' },
        { n: 'region', ty: 'text' },
      ],
    },
    pairs: [['pid', 'pid']],
    make(rng, dangling) {
      const np = rng.int(5, 6);
      const pn = rng.shuffle(['pen', 'cup', 'lamp', 'book', 'fan', 'mug', 'bag']).slice(0, np);
      const product = ids(np, 1).map((p, i) => [p, pn[i], rng.pick(['home', 'office', 'toys']), rng.int(2, 12)] as V[]);
      const ns = rng.int(7, 10);
      const used = dangling ? ids(np - 1, 1) : ids(np, 1);
      const sale = ids(ns, 1).map(
        (s) =>
          [
            s,
            maybe(rng, 0.08, rng.pick(used)),
            rng.int(1, 6),
            maybe(rng, 0.12, rng.pick(['north', 'south', 'east', 'west'])),
          ] as V[],
      );
      return [
        { name: 'product', columns: ['pid', 'pname', 'cat', 'price'], rows: product },
        { name: 'sale', columns: ['sid', 'pid', 'qty', 'region'], rows: sale },
      ];
    },
  },
  {
    parent: 'student',
    child: 'enrol',
    key: 'sid',
    fk: 'sid',
    pname: 'sname',
    ccount: 'course',
    cols: {
      student: [
        { n: 'sid', ty: 'int', id: true },
        { n: 'sname', ty: 'text' },
        { n: 'cls', ty: 'text' },
        { n: 'age', ty: 'int' },
      ],
      enrol: [
        { n: 'sid', ty: 'int', id: true },
        { n: 'course', ty: 'text' },
        { n: 'grade', ty: 'int' },
      ],
    },
    pairs: [['sid', 'sid']],
    make(rng, dangling) {
      const ns = rng.int(5, 7);
      const names = rng.shuffle([...PEOPLE]).slice(0, ns);
      const student = ids(ns, 1).map((s, i) => [s, names[i], rng.pick(['a', 'b', 'c']), rng.int(17, 21)] as V[]);
      const used = dangling ? ids(ns - 1, 1) : ids(ns, 1);
      const seen = new Set<string>();
      const enrol: V[][] = [];
      const want = rng.int(7, 10);
      for (let t = 0; t < 60 && enrol.length < want; t++) {
        const s = rng.pick(used);
        const c = rng.pick(['math', 'art', 'chem', 'bio']);
        if (seen.has(`${s}|${c}`)) continue;
        seen.add(`${s}|${c}`);
        enrol.push([s, c, maybe(rng, 0.12, 60 + 5 * rng.int(0, 7))]);
      }
      return [
        { name: 'student', columns: ['sid', 'sname', 'cls', 'age'], rows: student },
        { name: 'enrol', columns: ['sid', 'course', 'grade'], rows: enrol },
      ];
    },
  },
];

// ---------------------------------------------------------------- evaluation (generator): positional rows
interface Rel {
  cols: string[];
  rows: V[][];
}
function resolve(cols: string[], ref: string): number {
  const exact = cols.indexOf(ref);
  if (exact >= 0) return exact;
  const hits = cols.flatMap((c, i) => (c.endsWith(`.${ref}`) ? [i] : []));
  if (hits.length !== 1) throw new Error(`column ${ref}`);
  return hits[0];
}
function cmp(a: V, b: V): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0;
  throw new Error('type');
}
/** three-valued: true, false or null (unknown) */
function atomVal(cols: string[], row: V[], at: Atom): boolean | null {
  const x = row[resolve(cols, at.c)];
  if (at.op === 'null') return x === null;
  if (at.op === 'notnull') return x !== null;
  const y = at.w !== undefined ? row[resolve(cols, at.w)] : (at.v as V);
  if (x === null || y === null) return null;
  const c = cmp(x, y);
  return { '=': c === 0, '<>': c !== 0, '<': c < 0, '<=': c <= 0, '>': c > 0, '>=': c >= 0 }[at.op];
}
function condVal(cols: string[], row: V[], c: Cond): boolean | null {
  const vs = c.a.map((a) => atomVal(cols, row, a));
  if (c.b === 'and') return vs.includes(false) ? false : vs.includes(null) ? null : true;
  return vs.includes(true) ? true : vs.includes(null) ? null : false;
}
const keyOf = (r: V[]) => JSON.stringify(r);
function distinctRows(rows: V[][]): V[][] {
  const seen = new Set<string>();
  return rows.filter((r) => !seen.has(keyOf(r)) && !!seen.add(keyOf(r)));
}
function aggregate(fn: Fn, vals: V[], star: boolean): V {
  if (fn === 'COUNT') return star ? vals.length : vals.filter((v) => v !== null).length;
  const xs = vals.filter((v): v is number => typeof v === 'number');
  if (!xs.length) return null;
  if (fn === 'SUM') return xs.reduce((s, v) => s + v, 0);
  if (fn === 'MIN') return Math.min(...xs);
  if (fn === 'MAX') return Math.max(...xs);
  return xs.reduce((s, v) => s + v, 0) / xs.length;
}
export function evalRA(n: Node, db: Table[], trace?: (n: Node, r: Rel) => void): Rel {
  const out = ((): Rel => {
    switch (n.o) {
      case 't': {
        const t = db.find((x) => x.name === n.t)!;
        return { cols: t.columns.map((c) => `${t.name}.${c}`), rows: t.rows.map((r) => [...r]) };
      }
      case 's': {
        const x = evalRA(n.x, db, trace);
        return { cols: x.cols, rows: x.rows.filter((r) => condVal(x.cols, r, n.c) === true) };
      }
      case 'p': {
        const x = evalRA(n.x, db, trace);
        const ix = n.a.map((a) => resolve(x.cols, a));
        return { cols: ix.map((i) => x.cols[i]), rows: x.rows.map((r) => ix.map((i) => r[i])) };
      }
      case 'd': {
        const x = evalRA(n.x, db, trace);
        return { cols: x.cols, rows: distinctRows(x.rows) };
      }
      case 'o': {
        const x = evalRA(n.x, db, trace);
        const ks = n.k.map(([c, d]) => [resolve(x.cols, c), d] as const);
        const rows = [...x.rows].sort((a, b) => {
          for (const [i, d] of ks) {
            const c = cmp(a[i], b[i]);
            if (c) return d * c;
          }
          return 0;
        });
        return { cols: x.cols, rows };
      }
      case 'g': {
        const x = evalRA(n.x, db, trace);
        const gi = n.g.map((g) => resolve(x.cols, g));
        const groups = new Map<string, V[][]>();
        if (!gi.length) groups.set(keyOf([]), []);
        for (const r of x.rows) {
          const k = keyOf(gi.map((i) => r[i]));
          if (!groups.has(k)) groups.set(k, []);
          groups.get(k)!.push(r);
        }
        const rows = [...groups.values()].map((rs) => {
          const head = gi.map((i) => rs[0]?.[i] ?? null);
          const aggs = n.f.map(([fn, c]) =>
            aggregate(
              fn,
              rs.map((r) => (c === '*' ? 1 : r[resolve(x.cols, c)])),
              c === '*',
            ),
          );
          return [...head, ...aggs];
        });
        return { cols: [...gi.map((i) => x.cols[i]), ...n.f.map((f) => f[2])], rows };
      }
      case 'j': {
        const l = evalRA(n.l, db, trace);
        const r = evalRA(n.r, db, trace);
        const cols = [...l.cols, ...r.cols];
        const a = resolve(cols, n.on[0]);
        const b = resolve(cols, n.on[1]);
        const rows: V[][] = [];
        for (const x of l.rows) {
          let hit = false;
          for (const y of r.rows) {
            const row = [...x, ...y];
            if (row[a] !== null && row[a] === row[b]) {
              rows.push(row);
              hit = true;
            }
          }
          if (!hit && n.left) rows.push([...x, ...r.cols.map(() => null)]);
        }
        return { cols, rows };
      }
      case 'x': {
        const l = evalRA(n.l, db, trace);
        const r = evalRA(n.r, db, trace);
        return { cols: [...l.cols, ...r.cols], rows: l.rows.flatMap((x) => r.rows.map((y) => [...x, ...y])) };
      }
      default: {
        const l = evalRA(n.l, db, trace);
        const r = evalRA(n.r, db, trace);
        const inR = new Set(r.rows.map(keyOf));
        const rows =
          n.o === 'u'
            ? distinctRows([...l.rows, ...r.rows])
            : distinctRows(l.rows.filter((x) => (n.o === 'i' ? inR.has(keyOf(x)) : !inR.has(keyOf(x)))));
        return { cols: l.cols, rows };
      }
    }
  })();
  trace?.(n, out);
  return out;
}

// ---------------------------------------------------------------- TeX and SQL
// ⟕ (left outer join) is not in KaTeX's fonts: two short rules joined to the left corners of ⋈
export const LOJ =
  '\\mathbin{\\rule[0.01em]{0.42em}{0.045em}\\mkern-7.56mu\\rule[0.48em]{0.42em}{0.045em}\\mkern-6mu\\bowtie}';
const OPTEX: Record<Op, string> = {
  '=': '=',
  '<>': '\\neq',
  '<': '<',
  '<=': '\\leq',
  '>': '>',
  '>=': '\\geq',
  null: '\\mathrm{IS\\ NULL}',
  notnull: '\\mathrm{IS\\ NOT\\ NULL}',
};
const valTex = (v: number | string) => (typeof v === 'number' ? String(v) : tt(`'${v}'`));
const atomTex = (a: Atom) =>
  a.op === 'null' || a.op === 'notnull'
    ? `${tt(a.c)}\\ ${OPTEX[a.op]}`
    : `${tt(a.c)} ${OPTEX[a.op]} ${a.w !== undefined ? tt(a.w) : valTex(a.v!)}`;
const condTex = (c: Cond) => c.a.map(atomTex).join(c.b === 'and' ? ' \\land ' : ' \\lor ');
const aggTex = ([fn, c, alias]: Agg) => `\\mathrm{${fn}}(${c === '*' ? '\\ast' : tt(c)}) \\to ${tt(alias)}`;
const SETTEX = { u: '\\cup', i: '\\cap', m: '-' };
/** the operator of a node with its parameters (a join or product with its operands) */
export function headTex(n: Node): string {
  switch (n.o) {
    case 't':
      return tt(n.t);
    case 's':
      return `\\sigma_{${condTex(n.c)}}`;
    case 'p':
      return `\\pi_{${n.a.map(tt).join(',\\, ')}}`;
    case 'd':
      return '\\delta';
    case 'o':
      return `\\tau_{${n.k.map(([c, d]) => `${tt(c)}${d > 0 ? '\\uparrow' : '\\downarrow'}`).join(',\\, ')}}`;
    case 'g':
      return `\\gamma_{${[...n.g.map(tt), ...n.f.map(aggTex)].join(',\\, ')}}`;
    case 'j':
    case 'x':
      return raTex(n);
    default:
      return SETTEX[n.o];
  }
}
export function raTex(n: Node): string {
  switch (n.o) {
    case 't':
      return tt(n.t);
    case 'j':
      return `${raTex(n.l)} ${n.left ? LOJ : '\\bowtie'}_{${tt(n.on[0])} = ${tt(n.on[1])}} ${raTex(n.r)}`;
    case 'x':
      return `${raTex(n.l)} \\times ${raTex(n.r)}`;
    case 'u':
    case 'i':
    case 'm':
      return `${raTex(n.l)} ${SETTEX[n.o]} ${raTex(n.r)}`;
    default:
      return `${headTex(n)}\\left(${raTex(n.x)}\\right)`;
  }
}
function tableTex(t: Table): string {
  const cell = (v: V) => (v === null ? '\\mathrm{NULL}' : typeof v === 'number' ? String(v) : tt(v));
  return `${tt(t.name)}\\; \\begin{array}{|${'c|'.repeat(t.columns.length)}}\\hline ${t.columns.map(tt).join(' & ')} \\\\\\hline ${t.rows
    .map((r) => r.map(cell).join(' & '))
    .join(' \\\\ ')} \\\\\\hline\\end{array}`;
}

const aggSql = ([fn, c]: Agg) => `${fn}(${c})`;
const valSql = (v: number | string) => (typeof v === 'number' ? String(v) : `'${v}'`);
const OPSQL: Record<Op, string> = {
  '=': '=',
  '<>': '<>',
  '<': '<',
  '<=': '<=',
  '>': '>',
  '>=': '>=',
  null: 'IS NULL',
  notnull: 'IS NOT NULL',
};
function condSql(c: Cond, alias: Map<string, string>): string {
  const ref = (x: string) => alias.get(x) ?? x;
  return c.a
    .map((a) =>
      a.op === 'null' || a.op === 'notnull'
        ? `${ref(a.c)} ${OPSQL[a.op]}`
        : `${ref(a.c)} ${OPSQL[a.op]} ${a.w !== undefined ? ref(a.w) : valSql(a.v!)}`,
    )
    .join(c.b === 'and' ? ' AND ' : ' OR ');
}
/** The reference query: one SELECT (set operations join single SELECTs). */
export function toSql(n: Node): string[] {
  if (n.o === 'u' || n.o === 'i' || n.o === 'm')
    return [...toSql(n.l), { u: 'UNION', i: 'INTERSECT', m: 'EXCEPT' }[n.o], ...toSql(n.r)];
  let x = n;
  const order = x.o === 'o' ? x.k : null;
  if (x.o === 'o') x = x.x;
  const distinct = x.o === 'd';
  if (x.o === 'd') x = x.x;
  const proj = x.o === 'p' ? x.a : null;
  if (x.o === 'p') x = x.x;
  const having = x.o === 's' && x.x.o === 'g' ? x.c : null;
  if (having && x.o === 's') x = x.x;
  const group = x.o === 'g' ? x : null;
  if (x.o === 'g') x = x.x;
  const where = x.o === 's' ? x.c : null;
  if (x.o === 's') x = x.x;
  const alias = new Map<string, string>();
  for (const f of group?.f ?? []) alias.set(f[2], aggSql(f));
  let from: string;
  if (x.o === 't') from = x.t;
  else if (x.o === 'j' && x.l.o === 't' && x.r.o === 't')
    from = `${x.l.t} ${x.left ? 'LEFT JOIN' : 'JOIN'} ${x.r.t} ON ${x.on[0]} = ${x.on[1]}`;
  else if (x.o === 'x' && x.l.o === 't' && x.r.o === 'g' && x.r.x.o === 't' && !x.r.g.length) {
    // T × γ(T) with one aggregate: a scalar subquery
    from = x.l.t;
    const f = x.r.f[0];
    alias.set(f[2], `(SELECT ${aggSql(f)} FROM ${x.r.x.t})`);
  } else throw new Error('shape');
  const items = proj
    ? proj.map((a) => (group?.f.some((f) => f[2] === a) ? `${alias.get(a)} AS ${a}` : a))
    : group
      ? [...group.g, ...group.f.map((f) => `${aggSql(f)} AS ${f[2]}`)]
      : ['*'];
  const lines = [`SELECT ${distinct ? 'DISTINCT ' : ''}${items.join(', ')}`, `FROM ${from}`];
  if (where) lines.push(`WHERE ${condSql(where, alias)}`);
  if (group?.g.length) lines.push(`GROUP BY ${group.g.join(', ')}`);
  if (having) lines.push(`HAVING ${condSql(having, alias)}`);
  if (order) lines.push(`ORDER BY ${order.map(([c, d]) => (d > 0 ? c : `${c} DESC`)).join(', ')}`);
  return lines;
}

// ---------------------------------------------------------------- generation
const bare = (c: string) => c.slice(c.lastIndexOf('.') + 1);
function cmpRow(a: V[], b: V[]): number {
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    const rx = x === null ? 0 : typeof x === 'number' ? 1 : 2;
    const ry = y === null ? 0 : typeof y === 'number' ? 1 : 2;
    if (rx !== ry) return rx - ry;
    if (rx === 1 && x !== y) return (x as number) - (y as number);
    if (rx === 2 && x !== y) return (x as string) < (y as string) ? -1 : 1;
  }
  return 0;
}
export const canonicalRows = (rows: V[][]) => [...rows].sort(cmpRow);
const hasOrder = (n: Node): boolean => n.o === 'o';

const colsOf = (d: Dom, t: string, usable = true) => d.cols[t].filter((c) => !usable || !c.id);
const valuesOf = (db: Table[], t: string, c: string) => {
  const tb = db.find((x) => x.name === t)!;
  const i = tb.columns.indexOf(c);
  return tb.rows.map((r) => r[i]).filter((v): v is number | string => v !== null);
};
function randAtom(rng: Rng, d: Dom, db: Table[], t: string, q: boolean, not?: string): Atom | null {
  const cols = colsOf(d, t).filter((c) => c.n !== not);
  if (!cols.length) return null;
  const c = rng.pick(cols);
  const vals = valuesOf(db, t, c.n);
  if (!vals.length) return null;
  const ref = q ? `${t}.${c.n}` : c.n;
  const op: Op = c.ty === 'int' ? rng.pick(['<', '<=', '>', '>=', '=', '<>'] as Op[]) : rng.bool(0.75) ? '=' : '<>';
  return { c: ref, op, v: rng.pick(vals) };
}
function randCond(rng: Rng, d: Dom, db: Table[], t: string, q: boolean, atoms: number): Cond | null {
  const a1 = randAtom(rng, d, db, t, q);
  if (!a1) return null;
  if (atoms < 2) return { b: 'and', a: [a1] };
  const a2 = randAtom(rng, d, db, t, q, bare(a1.c));
  if (!a2) return null;
  return { b: rng.bool(0.6) ? 'and' : 'or', a: [a1, a2] };
}
const pickCols = (rng: Rng, cols: string[], k: number) => {
  const chosen = new Set(rng.shuffle([...cols]).slice(0, k));
  return cols.filter((c) => chosen.has(c));
};
const t = (name: string): Node => ({ o: 't', t: name });
const countOf = (n: Node, db: Table[]) => evalRA(n, db).rows.length;
const sizeOf = (db: Table[], name: string) => db.find((x) => x.name === name)!.rows.length;
const hasDup = (rows: V[][]) => new Set(rows.map(keyOf)).size < rows.length;

const AGG_NAME: Record<Fn, string> = { COUNT: 'n', SUM: 'total', MIN: 'low', MAX: 'high', AVG: 'mean' };
function randAgg(rng: Rng, d: Dom, t: string, q: boolean, fns: Fn[], used: Fn[] = []): Agg | null {
  const fn = rng.pick(fns.filter((f) => !used.includes(f)));
  if (!fn) return null;
  const ints = colsOf(d, t).filter((c) => c.ty === 'int');
  if (fn === 'COUNT') {
    if (rng.bool(0.5) || !ints.length) return ['COUNT', '*', 'n'];
    const c = rng.pick(ints).n;
    return ['COUNT', q ? `${t}.${c}` : c, 'k'];
  }
  if (!ints.length) return null;
  const c = rng.pick(ints).n;
  return [fn, q ? `${t}.${c}` : c, AGG_NAME[fn]];
}
/** AVG only when every value it produces is exact in decimal (a multiple of 1/4) */
function avgExact(n: Node, db: Table[]): boolean {
  let ok = true;
  const check = (m: Node) => {
    if (m.o === 'g' && m.f.some((f) => f[0] === 'AVG')) {
      const r = evalRA(m, db);
      m.f.forEach((f, j) => {
        if (f[0] !== 'AVG') return;
        for (const row of r.rows) {
          const v = row[m.g.length + j];
          if (typeof v === 'number' && Math.abs(v * 4 - Math.round(v * 4)) > 1e-9) ok = false;
        }
      });
    }
    for (const k of ['x', 'l', 'r'] as const) {
      const c = (m as Record<string, unknown>)[k];
      if (c && typeof c === 'object') check(c as Node);
    }
  };
  check(n);
  return ok;
}

function build(rng: Rng, L: number): { kind: Kind; db: Table[]; ra: Node } | null {
  const d = rng.pick(DOMS);
  const db = d.make(rng, L === 4 || L === 5 ? rng.bool(0.7) : rng.bool(0.3));
  const one = rng.pick([d.parent, d.child]);
  const n1 = sizeOf(db, one);
  const allCols = (tb: string) => d.cols[tb].map((c) => c.n);
  if (L === 1) {
    const cond = randCond(rng, d, db, one, false, rng.bool(0.5) ? 1 : 2);
    if (!cond) return null;
    const proj = pickCols(rng, allCols(one), rng.int(2, 3));
    const ra: Node = { o: 'p', a: proj, x: { o: 's', c: cond, x: t(one) } };
    const k = countOf(ra, db);
    if (k < 1 || k >= n1) return null;
    return { kind: 'projectSelect', db, ra };
  }
  if (L === 2) {
    const withWhere = rng.bool(0.5);
    const cond = withWhere ? randCond(rng, d, db, one, false, 1) : null;
    if (withWhere && !cond) return null;
    const base: Node = cond ? { o: 's', c: cond, x: t(one) } : t(one);
    if (cond) {
      const k = countOf(base, db);
      if (k < 3 || k >= n1) return null;
    }
    if (rng.bool(0.5)) {
      // ORDER BY two keys: the first has a tie, the second breaks it
      const proj = pickCols(rng, allCols(one), rng.int(2, 3));
      const p: Node = { o: 'p', a: proj, x: base };
      const r = evalRA(p, db);
      // the first key has a tie (else the second would not matter), the pair has none; no NULL keys
      const pairs = proj.flatMap((k1, i1) =>
        proj.flatMap((k2, i2) => {
          if (i1 === i2 || r.rows.some((row) => row[i1] === null || row[i2] === null)) return [];
          const firsts = new Set(r.rows.map((row) => keyOf([row[i1]])));
          const both = new Set(r.rows.map((row) => keyOf([row[i1], row[i2]])));
          return firsts.size < r.rows.length && both.size === r.rows.length ? [[k1, k2]] : [];
        }),
      );
      if (!pairs.length) return null;
      const [k1, k2] = rng.pick(pairs);
      const ra: Node = {
        o: 'o',
        k: [
          [k1, rng.bool(0.5) ? 1 : -1],
          [k2, rng.bool(0.5) ? 1 : -1],
        ],
        x: p,
      };
      return { kind: 'orderBy', db, ra };
    }
    const proj = pickCols(
      rng,
      allCols(one).filter((c) => !d.cols[one].find((x) => x.n === c)!.id || c === d.fk),
      rng.int(1, 2),
    );
    const p: Node = { o: 'p', a: proj, x: base };
    const r = evalRA(p, db);
    if (!hasDup(r.rows) || distinctRows(r.rows).length < 2) return null;
    let ra: Node = { o: 'd', x: p };
    if (rng.bool(0.5)) {
      if (r.rows.some((row) => row.includes(null))) return null;
      ra = { o: 'o', k: proj.map((c) => [c, rng.bool(0.5) ? 1 : -1] as [string, 1 | -1]), x: ra };
    }
    return { kind: 'distinct', db, ra };
  }
  if (L === 3) {
    const groupCols = colsOf(d, one).filter((c) => c.ty === 'text' && c.n !== d.pname);
    const fk = one === d.child ? [d.fk] : [];
    const g = rng.pick([...groupCols.map((c) => c.n), ...fk]);
    const having = rng.bool(0.45);
    const fns: Fn[] = ['COUNT', 'SUM', 'MIN', 'MAX', 'AVG'];
    const f1 = randAgg(rng, d, one, false, fns);
    if (!f1) return null;
    const f2 = !having && rng.bool(0.4) ? randAgg(rng, d, one, false, fns, [f1[0]]) : null;
    const aggs = f2 ? [f1, f2] : [f1];
    if (having) {
      const gnode: Node = { o: 'g', g: [g], f: aggs, x: t(one) };
      const r = evalRA(gnode, db);
      const vals = r.rows.map((row) => row[1]).filter((v): v is number => typeof v === 'number');
      if (r.rows.length < 3 || !vals.length) return null;
      const op = rng.pick(['>', '>=', '<', '<='] as Op[]);
      const ra: Node = { o: 's', c: { b: 'and', a: [{ c: f1[2], op, v: rng.pick(vals) }] }, x: gnode };
      const k = countOf(ra, db);
      if (k < 1 || k >= r.rows.length || !avgExact(ra, db)) return null;
      return { kind: 'having', db, ra };
    }
    const grouped = rng.bool(0.8);
    const cond = rng.bool(0.4) ? randCond(rng, d, db, one, false, 1) : null;
    const base: Node = cond ? { o: 's', c: cond, x: t(one) } : t(one);
    if (cond && countOf(base, db) < 3) return null;
    const ra: Node = { o: 'g', g: grouped ? [g] : [], f: aggs, x: base };
    const r = evalRA(ra, db);
    if ((grouped && r.rows.length < 2) || !avgExact(ra, db)) return null;
    if (r.rows.some((row) => row.slice(grouped ? 1 : 0).every((v) => v === null))) return null;
    return { kind: 'groupBy', db, ra };
  }
  const P = d.parent;
  const C = d.child;
  const onCP: [string, string] = [`${C}.${d.fk}`, `${P}.${d.key}`];
  const onPC: [string, string] = [`${P}.${d.key}`, `${C}.${d.fk}`];
  if (L === 4) {
    if (rng.bool(0.5)) {
      const join: Node = { o: 'j', on: onCP, left: false, l: t(C), r: t(P) };
      const cond = rng.bool(0.6) ? randCond(rng, d, db, rng.pick([C, P]), true, 1) : null;
      const base: Node = cond ? { o: 's', c: cond, x: join } : join;
      const pc = pickCols(
        rng,
        colsOf(d, P).map((c) => `${P}.${c.n}`),
        1,
      );
      const cc = pickCols(
        rng,
        colsOf(d, C).map((c) => `${C}.${c.n}`),
        rng.int(1, 2),
      );
      const ra: Node = { o: 'p', a: rng.bool(0.5) ? [...cc, ...pc] : [...pc, ...cc], x: base };
      const k = countOf(ra, db);
      if (k < 2 || (cond && k >= countOf(join, db))) return null;
      return { kind: 'innerJoin', db, ra };
    }
    const join: Node = { o: 'j', on: onPC, left: true, l: t(P), r: t(C) };
    const r = evalRA(join, db);
    if (!r.rows.some((row) => row.slice(d.cols[P].length).every((v) => v === null))) return null;
    if (rng.bool(0.5)) {
      const ra: Node = { o: 'g', g: [`${P}.${d.pname}`], f: [['COUNT', `${C}.${d.ccount}`, 'k']], x: join };
      return { kind: 'leftJoin', db, ra };
    }
    const cc = pickCols(
      rng,
      colsOf(d, C).map((c) => `${C}.${c.n}`),
      1,
    );
    const ra: Node = { o: 'p', a: [`${P}.${d.pname}`, ...cc], x: join };
    if (countOf(ra, db) > 14) return null;
    return { kind: 'leftJoin', db, ra };
  }
  // L5
  const v = rng.int(0, 2);
  if (v === 0) {
    // NULL handling: IS [NOT] NULL, or COUNT(*) against COUNT(col)
    const nullable = d.cols[one].filter((c) => valuesOf(db, one, c.n).length < n1);
    if (!nullable.length) return null;
    const c = rng.pick(nullable).n;
    if (rng.bool(0.5) && d.cols[one].find((x) => x.n === c)!.ty === 'int' && !d.cols[one].find((x) => x.n === c)!.id) {
      const groupCols = colsOf(d, one).filter((x) => x.ty === 'text' && x.n !== d.pname && x.n !== c);
      if (!groupCols.length) return null;
      const g = rng.pick(groupCols).n;
      const ra: Node = {
        o: 'g',
        g: [g],
        f: [
          ['COUNT', '*', 'n'],
          ['COUNT', c, 'k'],
        ],
        x: t(one),
      };
      const r = evalRA(ra, db);
      if (r.rows.length < 2 || !r.rows.some((row) => row[1] !== row[2])) return null;
      return { kind: 'nulls', db, ra };
    }
    const isNull = rng.bool(0.5);
    const atoms: Atom[] = [{ c, op: isNull ? 'null' : 'notnull' }];
    if (!isNull && rng.bool(0.6)) {
      const extra = randAtom(rng, d, db, one, false, c);
      if (!extra) return null;
      atoms.push(extra);
    }
    const proj = pickCols(
      rng,
      allCols(one).filter((x) => x !== c || !isNull),
      rng.int(1, 2),
    );
    const ra: Node = { o: 'p', a: proj, x: { o: 's', c: { b: 'and', a: atoms }, x: t(one) } };
    const k = countOf(ra, db);
    if (k < 1 || k >= n1) return null;
    return { kind: 'nulls', db, ra };
  }
  if (v === 1) {
    const [pc, cc] = rng.pick(d.pairs);
    const side = (tb: string, c: string): Node | null => {
      if (rng.bool(0.5)) return { o: 'p', a: [c], x: t(tb) };
      const cond = randCond(rng, d, db, tb, false, 1);
      return cond ? { o: 'p', a: [c], x: { o: 's', c: cond, x: t(tb) } } : null;
    };
    const parentFirst = rng.bool(0.5);
    const l = parentFirst ? side(P, pc) : side(C, cc);
    const r = parentFirst ? side(C, cc) : side(P, pc);
    if (!l || !r) return null;
    const o = rng.pick(['u', 'i', 'm'] as const);
    const ra: Node = { o, l, r };
    const res = evalRA(ra, db);
    const lr = distinctRows(evalRA(l, db).rows);
    const rr = distinctRows(evalRA(r, db).rows);
    if (res.rows.length < 1 || res.rows.length > 12) return null;
    // the operation must matter: not just one side's rows again
    if (res.rows.length === lr.length && (o !== 'u' || rr.length === res.rows.length)) return null;
    if (o === 'u' && lr.length + rr.length === res.rows.length) return null;
    return { kind: 'setOps', db, ra };
  }
  const ints = colsOf(d, one).filter((c) => c.ty === 'int');
  if (!ints.length) return null;
  const x = rng.pick(ints).n;
  const fn = rng.pick(['AVG', 'MAX', 'MIN'] as Fn[]);
  const op: Op =
    fn === 'AVG'
      ? rng.pick(['>', '<'] as Op[])
      : fn === 'MAX'
        ? rng.pick(['=', '<'] as Op[])
        : rng.pick(['=', '>'] as Op[]);
  const sub: Node = { o: 'g', g: [], f: [[fn, x, 'm']], x: t(one) };
  const proj = pickCols(
    rng,
    allCols(one).filter((c) => c !== x),
    rng.int(1, 2),
  );
  const ra: Node = {
    o: 'p',
    a: [...proj, x],
    x: { o: 's', c: { b: 'and', a: [{ c: x, op, w: 'm' }] }, x: { o: 'x', l: t(one), r: sub } },
  };
  const k = countOf(ra, db);
  if (k < 1 || k >= n1 - 1) return null;
  return { kind: 'aggSubquery', db, ra };
}

function draft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const b = build(rng, L);
  if (!b) return null;
  const { kind, db, ra } = b;
  const steps: Step[] = [];
  const res = evalRA(ra, db, (n, r) =>
    steps.push({
      k: stepKind(n),
      tex: headTex(n),
      p: { n: r.rows.length },
    }),
  );
  if (res.rows.length < 1 || res.rows.length > 30 || res.cols.length > 8) return null;
  const ordered = hasOrder(ra);
  const rows = ordered ? res.rows : canonicalRows(res.rows);
  const ref = toSql(ra).join('\n');
  steps.push({ k: 'result', tex: codeTex(ref.split('\n')) });
  const data: SqlwData = { kind, tables: db, ra, ref };
  const columns = res.cols.map(bare);
  return {
    subcategory: kind,
    difficulty: L as Difficulty,
    question: {
      latex: questionTex(data),
      plainText: `${db.map((x) => `${x.name}(${x.columns.join(', ')})`).join('; ')}`,
      instructionKey: `q.sqlw.${kind}`,
    },
    data,
    answer: rowsAnswer(db, columns, rows, ordered),
    solutionSteps: steps,
    canonical: `${kind}|${JSON.stringify(db)}|${JSON.stringify(ra)}`,
    handwritingCells: steps.length * 4,
  };
}
export const questionTex = (d: SqlwData) =>
  `\\begin{array}{c}${d.tables.map(tableTex).join(' \\quad ')} \\\\[8pt] ${raTex(d.ra)}\\end{array}`;
export function stepKind(n: Node): string {
  switch (n.o) {
    case 't':
      return 'sqlw.from';
    case 's':
      return n.x.o === 'g' ? 'sqlw.having' : 'sqlw.where';
    case 'p':
      return 'sqlw.select';
    case 'd':
      return 'sqlw.distinct';
    case 'o':
      return 'sqlw.order';
    case 'g':
      return 'sqlw.group';
    case 'j':
      return n.left ? 'sqlw.leftJoin' : 'sqlw.join';
    case 'x':
      return 'sqlw.cross';
    default:
      return 'sqlw.setop';
  }
}

// ---------------------------------------------------------------- verification: a second evaluator (records)
type Rec = Record<string, V>;
interface RRel {
  cols: string[];
  recs: Rec[];
}
function col(cols: string[], ref: string): string {
  if (cols.includes(ref)) return ref;
  const m = cols.filter((c) => c.split('.').pop() === ref);
  if (m.length !== 1) throw new Error(`ambiguous ${ref}`);
  return m[0];
}
const same = (a: V, b: V) => a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-9);
function truth(cols: string[], r: Rec, a: Atom): 0 | 1 | 2 {
  // 0 false, 1 true, 2 unknown
  const x = r[col(cols, a.c)];
  if (a.op === 'null' || a.op === 'notnull') return (x === null) === (a.op === 'null') ? 1 : 0;
  const y = a.w !== undefined ? r[col(cols, a.w)] : (a.v as V);
  if (x === null || y === null) return 2;
  if (typeof x !== typeof y) throw new Error('mixed types');
  const lt = x < y;
  const eq = x === y;
  const ok =
    a.op === '='
      ? eq
      : a.op === '<>'
        ? !eq
        : a.op === '<'
          ? lt
          : a.op === '<='
            ? lt || eq
            : a.op === '>'
              ? !lt && !eq
              : !lt;
  return ok ? 1 : 0;
}
function holds(cols: string[], r: Rec, c: Cond): boolean {
  const ts = c.a.map((a) => truth(cols, r, a));
  return c.b === 'and' ? ts.every((x) => x === 1) : ts.some((x) => x === 1);
}
const sig = (vs: V[]) => vs.map((v) => (v === null ? '∅' : `${typeof v}:${v}`)).join('\u0001');
function run(n: Node, db: Table[]): RRel {
  if (n.o === 't') {
    const tb = db.find((x) => x.name === n.t)!;
    const cols = tb.columns.map((c) => `${n.t}.${c}`);
    return { cols, recs: tb.rows.map((row) => Object.fromEntries(cols.map((c, i) => [c, row[i]]))) };
  }
  if (n.o === 's') {
    const x = run(n.x, db);
    return { cols: x.cols, recs: x.recs.filter((r) => holds(x.cols, r, n.c)) };
  }
  if (n.o === 'p') {
    const x = run(n.x, db);
    const cs = n.a.map((a) => col(x.cols, a));
    return { cols: cs, recs: x.recs.map((r) => Object.fromEntries(cs.map((c) => [c, r[c]]))) };
  }
  if (n.o === 'd') {
    const x = run(n.x, db);
    const m = new Map<string, Rec>();
    for (const r of x.recs) {
      const k = sig(x.cols.map((c) => r[c]));
      if (!m.has(k)) m.set(k, r);
    }
    return { cols: x.cols, recs: [...m.values()] };
  }
  if (n.o === 'o') {
    const x = run(n.x, db);
    const ks = n.k.map(([c, d]) => [col(x.cols, c), d] as const);
    const order = (a: Rec, b: Rec) => {
      for (const [c, d] of ks) {
        const p = a[c];
        const q = b[c];
        if (p === null || q === null) throw new Error('NULL sort key');
        if (p !== q) return (p < q ? -1 : 1) * d;
      }
      return 0;
    };
    const recs = [...x.recs].sort(order);
    if (recs.some((r, i) => i > 0 && order(recs[i - 1], r) === 0)) throw new Error('order not unique');
    return { cols: x.cols, recs };
  }
  if (n.o === 'g') {
    const x = run(n.x, db);
    const gs = n.g.map((g) => col(x.cols, g));
    const sorted = [...x.recs].sort((a, b) => {
      const p = sig(gs.map((g) => a[g]));
      const q = sig(gs.map((g) => b[g]));
      return p < q ? -1 : p > q ? 1 : 0;
    });
    const groups: Rec[][] = [];
    for (const r of sorted) {
      const last = groups[groups.length - 1];
      if (last && sig(gs.map((g) => last[0][g])) === sig(gs.map((g) => r[g]))) last.push(r);
      else groups.push([r]);
    }
    if (!gs.length && !groups.length) groups.push([]);
    const recs = groups.map((rs) => {
      const out: Rec = {};
      for (const g of gs) out[g] = rs[0][g];
      for (const [fn, c, alias] of n.f) {
        const vals = c === '*' ? rs.map(() => 1) : rs.map((r) => r[col(x.cols, c)]).filter((v) => v !== null);
        const nums = vals as number[];
        let v: V;
        if (fn === 'COUNT') v = vals.length;
        else if (!nums.length) v = null;
        else if (fn === 'SUM') v = nums.reduce((s, y) => s + y, 0);
        else if (fn === 'AVG') v = nums.reduce((s, y) => s + y, 0) / nums.length;
        else v = nums.reduce((m, y) => (fn === 'MIN' ? (y < m ? y : m) : y > m ? y : m));
        out[alias] = v;
      }
      return out;
    });
    return { cols: [...gs, ...n.f.map((f) => f[2])], recs };
  }
  if (n.o === 'j' || n.o === 'x') {
    const l = run(n.l, db);
    const r = run(n.r, db);
    const cols = [...l.cols, ...r.cols];
    if (n.o === 'x') return { cols, recs: l.recs.flatMap((a) => r.recs.map((b) => ({ ...a, ...b }))) };
    const lc = col(l.cols, n.on[0]);
    const rc = col(r.cols, n.on[1]);
    const index = new Map<string, Rec[]>();
    for (const b of r.recs) {
      if (b[rc] === null) continue;
      const k = sig([b[rc]]);
      index.set(k, [...(index.get(k) ?? []), b]);
    }
    const empty = Object.fromEntries(r.cols.map((c) => [c, null]));
    const recs = l.recs.flatMap((a) => {
      const hits = a[lc] === null ? [] : (index.get(sig([a[lc]])) ?? []);
      return hits.length ? hits.map((b) => ({ ...a, ...b })) : n.left ? [{ ...a, ...empty }] : [];
    });
    return { cols, recs };
  }
  const l = run(n.l, db);
  const r = run(n.r, db);
  if (l.cols.length !== r.cols.length) throw new Error('not union-compatible');
  const ls = l.recs.map((x) => l.cols.map((c) => x[c]));
  const rs = r.recs.map((x) => r.cols.map((c) => x[c]));
  const rk = new Set(rs.map(sig));
  const pool = n.o === 'u' ? [...ls, ...rs] : ls.filter((x) => (n.o === 'i') === rk.has(sig(x)));
  const m = new Map(pool.map((x) => [sig(x), x]));
  return { cols: l.cols, recs: [...m.values()].map((x) => Object.fromEntries(l.cols.map((c, i) => [c, x[i]]))) };
}
export function recheckRows(d: SqlwData): { rows: V[][]; ordered: boolean; cols: number } {
  const r = run(d.ra, d.tables);
  const rows = r.recs.map((x) => r.cols.map((c) => x[c]));
  const ordered = d.ra.o === 'o';
  const key = (v: V) => (v === null ? [0, 0] : typeof v === 'number' ? [1, v] : [2, v]);
  const sorted = ordered
    ? rows
    : [...rows].sort((a, b) => {
        for (let i = 0; i < a.length; i++) {
          const [p, x] = key(a[i]);
          const [q, y] = key(b[i]);
          if (p !== q) return (p as number) - (q as number);
          if (x !== y) return x < y ? -1 : 1;
        }
        return 0;
      });
  return { rows: sorted, ordered, cols: r.cols.length };
}

export const sqlWritingEngine: CategoryEngine = {
  id: 'CS19',
  version: '1.0.0',
  subcategories: Object.keys(LEVEL),
  generate: draft,
  verify(ex: Exercise) {
    const d = ex.data as SqlwData;
    const f = (ex.answer.value as { form: { t: string; tables: Table[]; cols: number; rows: V[][]; ordered: boolean } })
      .form;
    const again = () => recheckRows(d);
    return runChecks('ra-records@1', [
      ['level', () => LEVEL[d.kind] === ex.difficulty],
      ['tables', () => f.t === 'rows' && JSON.stringify(f.tables) === JSON.stringify(d.tables)],
      ['τ only at the top', () => !JSON.stringify(d.ra.o === 'o' ? (d.ra as { x: Node }).x : d.ra).includes('"o":"o"')],
      [
        'rows',
        () => {
          const r = again();
          return (
            r.ordered === f.ordered &&
            r.cols === f.cols &&
            r.rows.length === f.rows.length &&
            r.rows.every((row, i) => row.length === f.rows[i].length && row.every((v, j) => same(v, f.rows[i][j])))
          );
        },
      ],
    ]);
  },
};
