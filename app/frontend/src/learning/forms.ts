// Algevia 3.1 Release J (D-72): answer forms of new mathematics datasets — exact numbers in Q(i, √d), stated-tolerance
// approximations, sets, multisets, tuples and symbolic expressions (docs/ANSWER_FORMS.md). A stored form is read
// strictly (anything unexpected → null, and the exercise is "unassessable", never scored); a typed answer is read by
// the safe parser in src/core/expr.ts.
import { Rat } from '../core/rational.ts';
import { QN } from '../core/qfield.ts';
import {
  ParseError,
  closeC,
  compareRational,
  evalExact,
  evalNumeric,
  parse,
  samplePoints,
  type Node,
} from '../core/expr.ts';
import { compareRows, readTypedRows } from '../sandbox/compare.ts';
import type { SandboxTable, SqlValue } from '../sandbox/sql.ts';

export type Form =
  | { t: 'num'; d: number; c: [string, string, string, string] }
  | { t: 'approx'; v: string; tol: string }
  | { t: 'set' | 'multiset' | 'tuple'; items: Form[] }
  | { t: 'expr'; v: string; vars: string[]; domain?: [number, number] }
  /** Release K (D-73): one option of several, chosen by index; options carry TeX for display and plain text */
  | { t: 'choice'; options: ChoiceOption[]; k: number }
  // Algevia 3.5 Release P (D-78): Computer Science formats (docs/ANSWER_FORMS.md §Release P)
  /** every correct option of several (multiple selection); ks ascending, at least one */
  | { t: 'multi'; options: ChoiceOption[]; ks: number[] }
  /** each left item to one right item (map[i] is the right index for left item i; a right item may repeat) */
  | { t: 'match'; left: ChoiceOption[]; right: ChoiceOption[]; map: number[] }
  /** the items (shown in this order) arranged correctly: order lists item indices first to last */
  | { t: 'order'; items: ChoiceOption[]; order: number[] }
  /** a short exact token (a state, a router, a key, ∞), compared after normalisation; alts are equal spellings */
  | { t: 'tok'; v: string; alts?: string[] }
  /** a table with given cells (TeX) and asked cells (a num or tok form each), header TeX per column and row */
  | { t: 'table'; cols: string[]; rows: string[]; cells: TableCell[][] }
  /** the result set a query must return, on the synthetic tables given (the SQL lab, src/sandbox/compare.ts) */
  | { t: 'rows'; tables: SandboxTable[]; cols: number; rows: SqlValue[][]; ordered: boolean };
export interface ChoiceOption {
  tex: string;
  text: string;
}
export type TableCell = { g: string } | { a: Extract<Form, { t: 'num' } | { t: 'tok' }> };
export const CHOICE_LETTERS = 'ABCDEF';
/** multiple selection, matching and ordering show up to eight lettered options */
export const LIST_LETTERS = 'ABCDEFGH';

export type FieldResult = 'correct' | 'incorrect' | 'malformed';

const isOption = (x: unknown): x is ChoiceOption => {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return false;
  const o = x as Record<string, unknown>;
  return (
    typeof o.tex === 'string' &&
    typeof o.text === 'string' &&
    o.tex.length > 0 &&
    o.text.length > 0 &&
    o.tex.length <= 400 &&
    o.text.length <= 200 &&
    Object.keys(o).length === 2
  );
};
/** 2–max options, each {tex, text}, plain texts distinct */
function readOptions(raw: unknown, max: number): ChoiceOption[] | null {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > max || !raw.every(isOption)) return null;
  if (new Set(raw.map((x) => x.text)).size !== raw.length) return null;
  return raw.map((x) => ({ tex: x.tex, text: x.text }));
}
const isIndex = (x: unknown, n: number): x is number =>
  Number.isSafeInteger(x) && (x as number) >= 0 && (x as number) < n;
/** 1–40 characters, none a control character */
const TOK = { test: (v: string) => v.length >= 1 && v.length <= 40 && [...v].every((ch) => ch.charCodeAt(0) >= 32) };
const SQLV = (v: unknown) => v === null || (typeof v === 'string' && v.length <= 200) || Number.isFinite(v);
const IDENT = /^[a-z_][a-z0-9_]{0,30}$/;

/** A token as compared: NFKC, trimmed, inner spaces removed, lower case, one spelling of infinity and of a dash. */
export function normTok(s: string): string {
  const t = s.normalize('NFKC').trim().replace(/\s+/g, '').toLowerCase();
  if (t === '∞' || t === 'inf' || t === 'infinity' || t === '+∞') return '∞';
  if (t === '-' || t === '–' || t === '—') return '-';
  return t;
}

const RAT = /^-?\d{1,40}(\/\d{1,40})?$/;
const DEC = /^-?\d{1,20}(\.\d{1,20})?$/;
const VAR = /^[a-z]$/;

/** The stored form, validated; null when it is not a well-formed form (the exercise is then unassessable). */
export function readForm(raw: unknown, depth = 0): Form | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || depth > 3) return null;
  const o = raw as Record<string, unknown>;
  try {
    if (o.t === 'num') {
      if (!Number.isSafeInteger(o.d) || (o.d as number) < 1) return null;
      if (!Array.isArray(o.c) || o.c.length !== 4 || !o.c.every((x) => typeof x === 'string' && RAT.test(x)))
        return null;
      QN.fromJSON({ d: o.d as number, c: o.c as string[] }); // throws when d is not squarefree or a denominator is 0
      return { t: 'num', d: o.d as number, c: o.c as [string, string, string, string] };
    }
    if (o.t === 'approx') {
      if (typeof o.v !== 'string' || !DEC.test(o.v) || typeof o.tol !== 'string' || !DEC.test(o.tol)) return null;
      if (Number(o.tol) <= 0) return null;
      return { t: 'approx', v: o.v, tol: o.tol };
    }
    if (o.t === 'set' || o.t === 'multiset' || o.t === 'tuple') {
      if (!Array.isArray(o.items) || o.items.length < 1 || o.items.length > 12) return null;
      const items = o.items.map((x) => readForm(x, depth + 1));
      if (items.some((x) => x === null || x.t === 'expr')) return null;
      return { t: o.t, items: items as Form[] };
    }
    if (o.t === 'choice') {
      const opts = o.options;
      if (!Array.isArray(opts) || opts.length < 2 || opts.length > CHOICE_LETTERS.length) return null;
      const ok = opts.every(
        (x) =>
          x &&
          typeof x === 'object' &&
          typeof x.tex === 'string' &&
          typeof x.text === 'string' &&
          x.tex.length > 0 &&
          x.text.length > 0 &&
          x.tex.length <= 400 &&
          x.text.length <= 200 &&
          Object.keys(x).length === 2,
      );
      if (!ok || new Set(opts.map((x) => x.text)).size !== opts.length) return null;
      if (!Number.isSafeInteger(o.k) || (o.k as number) < 0 || (o.k as number) >= opts.length) return null;
      return { t: 'choice', options: opts.map((x) => ({ tex: x.tex, text: x.text })), k: o.k as number };
    }
    if (o.t === 'multi') {
      const options = readOptions(o.options, LIST_LETTERS.length);
      const ks = o.ks;
      if (!options || !Array.isArray(ks) || ks.length < 1 || !ks.every((k) => isIndex(k, options.length))) return null;
      if (ks.some((k, i) => i > 0 && k <= ks[i - 1])) return null; // ascending, distinct
      return { t: 'multi', options, ks: [...ks] };
    }
    if (o.t === 'match') {
      const left = readOptions(o.left, LIST_LETTERS.length);
      const right = readOptions(o.right, LIST_LETTERS.length);
      const map = o.map;
      if (!left || !right || !Array.isArray(map) || map.length !== left.length) return null;
      if (!map.every((k) => isIndex(k, right.length))) return null;
      return { t: 'match', left, right, map: [...map] };
    }
    if (o.t === 'order') {
      const items = readOptions(o.items, LIST_LETTERS.length);
      const order = o.order;
      if (!items || !Array.isArray(order) || order.length !== items.length) return null;
      if (!order.every((k) => isIndex(k, items.length)) || new Set(order).size !== items.length) return null;
      if (order.every((k, i) => k === i)) return null; // the shown order is never already the answer
      return { t: 'order', items, order: [...order] };
    }
    if (o.t === 'tok') {
      if (typeof o.v !== 'string' || !TOK.test(o.v)) return null;
      const alts = o.alts;
      if (
        alts !== undefined &&
        (!Array.isArray(alts) || alts.length > 6 || !alts.every((a) => typeof a === 'string' && TOK.test(a)))
      )
        return null;
      return { t: 'tok', v: o.v, ...(alts ? { alts: [...(alts as string[])] } : {}) };
    }
    if (o.t === 'table') {
      const { cols, rows, cells } = o;
      if (!Array.isArray(cols) || cols.length < 1 || cols.length > 8) return null;
      if (!cols.every((c) => typeof c === 'string' && c.length <= 200)) return null;
      if (!Array.isArray(cells) || cells.length < 1 || cells.length > 16) return null;
      if (!Array.isArray(rows) || (rows.length !== 0 && rows.length !== cells.length)) return null;
      if (!rows.every((c) => typeof c === 'string' && c.length > 0 && c.length <= 200)) return null;
      const out: TableCell[][] = [];
      let asked = 0;
      for (const row of cells) {
        if (!Array.isArray(row) || row.length !== cols.length) return null;
        const r: TableCell[] = [];
        for (const c of row) {
          if (!c || typeof c !== 'object' || Array.isArray(c) || Object.keys(c).length !== 1) return null;
          const cell = c as Record<string, unknown>;
          if ('g' in cell) {
            if (typeof cell.g !== 'string' || cell.g.length > 200) return null;
            r.push({ g: cell.g });
          } else {
            const a = readForm(cell.a, depth + 1);
            if (!a || (a.t !== 'num' && a.t !== 'tok')) return null;
            r.push({ a });
            asked++;
          }
        }
        out.push(r);
      }
      if (asked < 1 || asked > 40) return null;
      return { t: 'table', cols: [...(cols as string[])], rows: [...(rows as string[])], cells: out };
    }
    if (o.t === 'rows') {
      const { tables, cols, rows, ordered } = o;
      if (typeof ordered !== 'boolean' || !Number.isSafeInteger(cols) || (cols as number) < 1 || (cols as number) > 8)
        return null;
      if (!Array.isArray(rows) || rows.length > 100) return null;
      if (!rows.every((r) => Array.isArray(r) && r.length === cols && r.every(SQLV))) return null;
      if (!Array.isArray(tables) || tables.length < 1 || tables.length > 4) return null;
      const ts: SandboxTable[] = [];
      for (const tb of tables) {
        if (!tb || typeof tb !== 'object') return null;
        const { name, columns, rows: trs } = tb as Record<string, unknown>;
        if (typeof name !== 'string' || !IDENT.test(name)) return null;
        if (!Array.isArray(columns) || columns.length < 1 || columns.length > 8) return null;
        if (!columns.every((c) => typeof c === 'string' && IDENT.test(c))) return null;
        if (!Array.isArray(trs) || trs.length < 1 || trs.length > 30) return null;
        if (!trs.every((r) => Array.isArray(r) && r.length === columns.length && r.every(SQLV))) return null;
        ts.push({ name, columns: [...(columns as string[])], rows: (trs as SqlValue[][]).map((r) => [...r]) });
      }
      return {
        t: 'rows',
        tables: ts,
        cols: cols as number,
        rows: (rows as SqlValue[][]).map((r) => [...r]),
        ordered,
      };
    }
    if (o.t === 'expr') {
      if (
        typeof o.v !== 'string' ||
        !Array.isArray(o.vars) ||
        !o.vars.every((x) => typeof x === 'string' && VAR.test(x))
      )
        return null;
      const domain =
        Array.isArray(o.domain) && o.domain.length === 2 && o.domain.every(Number.isFinite)
          ? (o.domain as [number, number])
          : undefined;
      parse(o.v, o.vars as string[]); // the stored expression itself must parse
      return { t: 'expr', v: o.v, vars: o.vars as string[], ...(domain ? { domain } : {}) };
    }
  } catch {
    return null;
  }
  return null;
}

/** The asked cells of a table, row-major: field j of a table form is the j-th of these. */
export const askedCells = (f: Extract<Form, { t: 'table' }>) =>
  f.cells.flatMap((row, r) =>
    row.flatMap((c, k) => ('a' in c ? [{ r, c: k, form: c.a as Extract<Form, { t: 'num' } | { t: 'tok' }> }] : [])),
  );

/** How many typed fields a form takes: a tuple one per item, a match one per left item, a table one per asked cell,
 * everything else one. */
export const fieldCount = (f: Form) =>
  f.t === 'tuple' ? f.items.length : f.t === 'match' ? f.left.length : f.t === 'table' ? askedCells(f).length : 1;

/** "2,0,1" → [2, 0, 1] when every entry is an index below n and none repeats; null otherwise. */
function readIndexList(typed: string, n: number): number[] | null {
  const parts = typed.split(',').map((x) => x.trim());
  if (!parts.length || parts.some((x) => !/^\d$/.test(x) || Number(x) >= n)) return null;
  const xs = parts.map(Number);
  return new Set(xs).size === xs.length ? xs : null;
}

const numOf = (f: Extract<Form, { t: 'num' }>) => QN.fromJSON(f);

/** Compare one typed value with a scalar form (num or approx). */
function matchScalar(node: Node, f: Form): boolean {
  if (f.t === 'num') {
    const want = numOf(f);
    const got = evalExact(node);
    if (got) {
      const same = got.eq(want);
      if (same || got.sub(want) !== null) return same; // both in one field: the exact answer decides
    }
    // outside the field (e.g. √3 − √3 + 2): numeric, tight relative tolerance
    return closeC(evalNumeric(node), want.toComplex(), 1e-12);
  }
  if (f.t === 'approx') {
    const v = Rat.parse(decToFraction(f.v));
    const tol = Rat.parse(decToFraction(f.tol));
    const exact = evalExact(node);
    if (exact && exact.isRational()) return exact.a.sub(v).abs().cmp(tol) <= 0;
    const x = evalNumeric(node);
    return (
      Number.isFinite(x[0]) && Math.abs(x[1]) < 1e-12 && Math.abs(x[0] - v.toNumber()) <= tol.toNumber() * (1 + 1e-12)
    );
  }
  return false;
}

function decToFraction(s: string): string {
  const neg = s.startsWith('-');
  const [i, f = ''] = s.replace('-', '').split('.');
  const n = BigInt(i + f);
  const d = 10n ** BigInt(f.length);
  return `${neg ? '-' : ''}${n}/${d}`;
}

/** Split "{a, b; c}" / "a، b" at top-level separators. */
export function splitList(raw: string): string[] {
  let s = raw.trim();
  if ((s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'))) s = s.slice(1, -1);
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (depth === 0 && (ch === ',' || ch === ';' || ch === '،' || ch === '؛')) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}

/**
 * Assess the typed text of one field against a form. For a tuple, `index` names the item; set and multiset take the
 * whole list in one field. Never throws.
 */
export function assessField(f: Form, typed: string, index = 0): FieldResult {
  try {
    if (f.t === 'choice') {
      // the typed value is the chosen option's index
      const s = typed.trim();
      if (!/^\d$/.test(s) || Number(s) >= f.options.length) return 'malformed';
      return Number(s) === f.k ? 'correct' : 'incorrect';
    }
    if (f.t === 'tuple') return assessField(f.items[index], typed);
    if (f.t === 'multi') {
      const xs = readIndexList(typed, f.options.length);
      if (!xs) return 'malformed';
      return xs.length === f.ks.length && xs.every((x) => f.ks.includes(x)) ? 'correct' : 'incorrect';
    }
    if (f.t === 'match') {
      const s = typed.trim();
      if (!/^\d$/.test(s) || Number(s) >= f.right.length) return 'malformed';
      return Number(s) === f.map[index] ? 'correct' : 'incorrect';
    }
    if (f.t === 'order') {
      const xs = readIndexList(typed, f.items.length);
      if (!xs || xs.length !== f.items.length) return 'malformed';
      return xs.every((x, i) => x === f.order[i]) ? 'correct' : 'incorrect';
    }
    if (f.t === 'tok') {
      const got = normTok(typed);
      if (!got) return 'malformed';
      return [f.v, ...(f.alts ?? [])].some((w) => normTok(w) === got) ? 'correct' : 'incorrect';
    }
    if (f.t === 'table') {
      const cell = askedCells(f)[index];
      return cell ? assessField(cell.form, typed) : 'malformed';
    }
    if (f.t === 'rows') {
      const got = readTypedRows(typed);
      if (!got) return 'malformed';
      return compareRows(f, got).ok ? 'correct' : 'incorrect';
    }
    if (f.t === 'set' || f.t === 'multiset') {
      const parts = splitList(typed);
      if (parts.some((p) => !p)) return 'malformed';
      const nodes = parts.map((p) => parse(p));
      if (f.t === 'set') {
        // set equality: every typed value is a solution and every solution was typed ({1, 1} = {1}; the stored items
        // are distinct, checked when the data is verified)
        const hit = nodes.map((n) => f.items.findIndex((it) => matchScalar(n, it)));
        return hit.every((j) => j >= 0) && f.items.every((_, k) => hit.includes(k)) ? 'correct' : 'incorrect';
      }
      if (nodes.length !== f.items.length) return 'incorrect';
      // multiset: match every typed value to a distinct expected value
      const used = new Set<number>();
      for (const n of nodes) {
        const j = f.items.findIndex((it, k) => !used.has(k) && matchScalar(n, it));
        if (j < 0) return 'incorrect';
        used.add(j);
      }
      return 'correct';
    }
    if (f.t === 'expr') return matchExpr(parse(typed, f.vars), f) ? 'correct' : 'incorrect';
    return matchScalar(parse(typed), f) ? 'correct' : 'incorrect';
  } catch (e) {
    if (e instanceof ParseError || e instanceof RangeError) return 'malformed';
    return 'malformed';
  }
}

function matchExpr(got: Node, f: Extract<Form, { t: 'expr' }>): boolean {
  const want = parse(f.v, f.vars);
  if (f.vars.length === 1) {
    const r = compareRational(got, want, f.vars[0]);
    if (r) return r === 'exact-equal';
  }
  // numeric rule: 9 fixed points per variable inside the domain, relative tolerance 1e-9; points where the expected
  // expression is undefined are skipped; at least 5 must be compared
  const [lo, hi] = f.domain ?? [0.3, 2.7];
  const pts = samplePoints(lo, hi);
  let compared = 0;
  for (let j = 0; j < pts.length; j++) {
    const env: Record<string, number> = {};
    f.vars.forEach((v, k) => (env[v] = pts[(j + 3 * k) % pts.length]));
    const w = evalNumeric(want, env);
    if (!w.every(Number.isFinite)) continue;
    if (!closeC(evalNumeric(got, env), w, 1e-9)) return false;
    compared++;
  }
  return compared >= 5;
}

/** Display text the parser reads back to an equal answer (shown after checking, used by the round-trip test). */
export function formText(f: Form): string[] {
  if (f.t === 'num') return [numOf(f).toText()];
  if (f.t === 'multi' || f.t === 'match' || f.t === 'order' || f.t === 'table' || f.t === 'rows') return formTyped(f);
  if (f.t === 'tok') return [f.v];
  if (f.t === 'choice') return [choiceText(f, f.k)];
  if (f.t === 'approx') return [f.v];
  if (f.t === 'expr') return [f.v];
  if (f.t === 'tuple') return f.items.map((x) => formText(x)[0]);
  return [`{${f.items.map((x) => formText(x)[0]).join(', ')}}`];
}

/** The expected answer as typed values, one per field (what the answer widgets write for the right answer). */
export function formTyped(f: Form): string[] {
  if (f.t === 'choice') return [String(f.k)];
  if (f.t === 'multi') return [f.ks.join(',')];
  if (f.t === 'match') return f.map.map(String);
  if (f.t === 'order') return [f.order.join(',')];
  if (f.t === 'table') return askedCells(f).map((c) => formTyped(c.form)[0]);
  if (f.t === 'rows')
    return [
      JSON.stringify({
        sql: '',
        columns: Array.from({ length: f.cols }, (_, i) => `c${i + 1}`),
        rows: f.rows,
        truncated: false,
      }),
    ];
  return formText(f);
}

/** A typed value as a reader sees it: options by letter and text, an order with arrows; null when not readable. */
export function typedText(f: Form, raw: string, index = 0): string | null {
  const s = raw.trim();
  if (f.t === 'choice') return /^\d$/.test(s) && Number(s) < f.options.length ? choiceText(f, Number(s)) : null;
  if (f.t === 'multi') {
    const xs = readIndexList(s, f.options.length);
    return xs
      ? [...xs]
          .sort((a, b) => a - b)
          .map((i) => `(${LIST_LETTERS[i]}) ${f.options[i].text}`)
          .join('; ')
      : null;
  }
  if (f.t === 'match') {
    if (!/^\d$/.test(s) || Number(s) >= f.right.length) return null;
    return `${f.left[index].text} → (${LIST_LETTERS[Number(s)]}) ${f.right[Number(s)].text}`;
  }
  if (f.t === 'order') {
    const xs = readIndexList(s, f.items.length);
    return xs ? xs.map((i) => f.items[i].text).join(' → ') : null;
  }
  if (f.t === 'rows') {
    const r = readTypedRows(s);
    return r ? `${r.rows.length} × ${r.columns.length}` : null;
  }
  return s || null;
}

/** LaTeX of the expected answer. */
export function formTex(f: Form): string {
  if (f.t === 'multi') return f.ks.map((k) => `\\mathrm{(${LIST_LETTERS[k]})}\\; ${f.options[k].tex}`).join(',\\quad ');
  if (f.t === 'match')
    return `\\begin{array}{ll}${f.left.map((l, i) => `${l.tex} & \\to\\ \\mathrm{(${LIST_LETTERS[f.map[i]]})}\\; ${f.right[f.map[i]].tex}`).join(' \\\\ ')}\\end{array}`;
  if (f.t === 'order') return f.order.map((i) => f.items[i].tex).join(' \\to ');
  if (f.t === 'tok') return `\\texttt{${f.v.replace(/[\\{}_%#&$^~]/g, (c) => `\\${c}`)}}`;
  if (f.t === 'table') {
    const head = f.rows.length ? ['', ...f.cols] : f.cols;
    const body = f.cells.map((row, r) => {
      const cells = row.map((c) => ('g' in c ? c.g : `\\boxed{${formTex(c.a)}}`));
      return (f.rows.length ? [f.rows[r], ...cells] : cells).join(' & ');
    });
    return `\\begin{array}{${'c'.repeat(head.length)}}${[head.join(' & '), ...body].join(' \\\\ ')}\\end{array}`;
  }
  if (f.t === 'rows') {
    const cell = (v: SqlValue) =>
      v === null ? '\\mathrm{NULL}' : typeof v === 'number' ? String(v) : `\\text{${v.replace(/[\\{}_%#&$^~]/g, '')}}`;
    return `\\begin{array}{${'l'.repeat(f.cols)}}${f.rows.map((r) => r.map(cell).join(' & ')).join(' \\\\ ')}\\end{array}`;
  }
  if (f.t === 'num') return numOf(f).tex();
  if (f.t === 'choice') return `\\mathrm{(${CHOICE_LETTERS[f.k]})}\\; ${f.options[f.k].tex}`;
  if (f.t === 'approx') return `\\approx ${f.v}`;
  if (f.t === 'expr') return exprTex(parse(f.v, f.vars));
  const inner = f.items.map(formTex).join(',\\ ');
  return f.t === 'tuple' ? `\\left(${inner}\\right)` : `\\left\\{${inner}\\right\\}`;
}

/** "(B) O(n)": the letter and plain text of option i. */
export const choiceText = (f: Extract<Form, { t: 'choice' }>, i: number) =>
  `(${CHOICE_LETTERS[i]}) ${f.options[i].text}`;

const PREC: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 3 };
/** LaTeX of a parsed expression (preview of what the learner typed, and of expected expressions). */
/** `dots`: a product whose right factor starts with a digit gets a dot (2·3², never "2 3²"). The published answers keep the
 *  form without it, because their text is part of the frozen datasets. */
export function exprTex(n: Node, parent = 0, dots = false): string {
  switch (n.k) {
    case 'num':
      return n.v.tex();
    case 'var':
      return n.name;
    case 'const':
      return n.name === 'pi' ? '\\pi' : n.name;
    case 'neg':
      return wrap(`-${exprTex(n.a, 2, dots)}`, parent > 1);
    case 'fn': {
      const a = n.args.map((x) => exprTex(x, 0, dots));
      if (n.name === 'sqrt') return `\\sqrt{${a[0]}}`;
      if (n.name === 'abs') return `\\left|${a[0]}\\right|`;
      if (n.name === 'log' && a.length === 2) return `\\log_{${a[1]}}\\left(${a[0]}\\right)`;
      if (n.name === 'exp') return `e^{${a[0]}}`;
      return `\\${n.name}\\left(${a[0]}\\right)`;
    }
    case 'bin': {
      const p = PREC[n.op];
      if (n.op === '/') return `\\frac{${exprTex(n.a, 0, dots)}}{${exprTex(n.b, 0, dots)}}`;
      if (n.op === '^') return `{${exprTex(n.a, 4, dots)}}^{${exprTex(n.b, 0, dots)}}`;
      const op = n.op === '*' ? (n.b.k === 'num' || (dots && digitFirst(n.b)) ? ' \\cdot ' : ' ') : ` ${n.op} `;
      return wrap(`${exprTex(n.a, p, dots)}${op}${exprTex(n.b, n.op === '-' ? p + 1 : p, dots)}`, p < parent);
    }
  }
}
const digitFirst = (n: Node): boolean =>
  n.k === 'num' || (n.k === 'bin' && n.op !== '+' && n.op !== '-' && digitFirst(n.a));
const wrap = (s: string, yes: boolean) => (yes ? `\\left(${s}\\right)` : s);
