// FB-05 (owner feedback, D-62): category-aware assessment of a typed answer against an exercise's verified answer.
//
// Every answer in the published corpus (and every generator) has one of these shapes (measured over all 51,000
// records, docs/ASSESSMENT.md):
//   named unknowns {w?, x, y?, z?}      → one field per unknown           (C01-A/B solve-for-x, C02–C08, C14)
//   determinant {det, singular}         → one field "det" (singular is derived, not asked)          (C01-A/B)
//   matrix X / P / C (+ adj)            → one grid per matrix, every entry                      (C09, C10, C13)
//   vectors left / right                → one 3-entry row per vector                                    (C11)
//   Gauss–Seidel {exact, approximation} → the iterate x⁽ᵏ⁾ fields, decimal with a tolerance                (C12)
//   one integer {value}                  → one field                                             (C15–C18, C20)
//   eigenvalues {values}                 → one row, ascending, repeated values entered twice              (C19)
//   an answer form {form}                → Algevia 3.1 (D-72): exact numbers in Q(i, √d), approximations with a
//                                          stated tolerance, sets, multisets, tuples, expressions — read by the safe
//                                          parser (src/core/expr.ts), compared by src/learning/forms.ts
// Comparison is exact and never evaluates code: every field is parsed into a rational number (integer, decimal or
// a/b; Arabic-Indic digits, Unicode minus and the Arabic decimal separator accepted) and compared with Rat equality,
// so 6, 6.0, 12/2 and ٦ are the same answer while 6.01 is not. The Gauss–Seidel iterate is stored rounded to 4
// decimals, so it is compared within ±0.0001 (one unit in the last stored place), exactly in rational arithmetic.
// A shape this module does not recognise is reported "unassessable" and never scored.
import { Rat } from '../core/rational.ts';
import type { Exercise } from '../core/types.ts';
import { assessField, fieldCount, formTyped, readForm, type Form } from './forms.ts';

export type Expected =
  | { kind: 'exact'; value: Rat }
  | { kind: 'approx'; value: Rat; tolerance: Rat }
  /** D-72: field `index` of an answer form (a tuple has one field per item, every other form one field) */
  | { kind: 'form'; form: Form; index: number };

export interface AnswerPart {
  /** stable id, also the key of the typed answer */
  id: string;
  /** i18n key of the part's caption (null for plain unknowns) */
  labelKey: string | null;
  /** caption parameters, e.g. {k: 3} */
  labelParams?: Record<string, string | number>;
  /** 'text': one wide field read by the expression parser, with a preview (answer forms, D-72) */
  layout: 'fields' | 'vector' | 'matrix' | 'text' | 'choice' | 'multi' | 'match' | 'order' | 'table' | 'sql';
  rows: number;
  cols: number;
  /** per field: its name (unknowns) or null, row-major */
  names: (string | null)[];
  expected: Expected[];
}

export interface AnswerSpec {
  assessable: true;
  parts: AnswerPart[];
}
export type Spec = AnswerSpec | { assessable: false; reason: string };

/** A typed answer: per part id, the field strings row-major. */
export type TypedAnswer = Record<string, string[]>;

const UNKNOWNS = ['w', 'x', 'y', 'z'] as const;
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);
const isIntMatrix = (v: unknown): v is number[][] =>
  Array.isArray(v) &&
  v.length > 0 &&
  v.every((r) => Array.isArray(r) && r.length === (v[0] as unknown[]).length && r.every(isInt));
const isIntVector = (v: unknown): v is number[] => Array.isArray(v) && v.length > 0 && v.every(isInt);
const exact = (n: number): Expected => ({ kind: 'exact', value: Rat.of(n) });

function unknownsPart(o: Record<string, unknown>, id: string): AnswerPart | null {
  const names = UNKNOWNS.filter((k) => k in o);
  if (!names.length || !names.every((k) => isInt(o[k]))) return null;
  return {
    id,
    labelKey: null,
    layout: 'fields',
    rows: 1,
    cols: names.length,
    names: [...names],
    expected: names.map((k) => exact(o[k] as number)),
  };
}

const MATRIX_LABEL: Record<string, string> = {
  X: 'assess.part.X',
  P: 'assess.part.P',
  C: 'assess.part.C',
  adj: 'assess.part.adj',
};
const VECTOR_LABEL: Record<string, string> = { left: 'assess.part.left', right: 'assess.part.right' };
const FORM_LABEL: Record<Form['t'], string> = {
  num: 'assess.part.value',
  approx: 'assess.part.approx',
  set: 'assess.part.set',
  multiset: 'assess.part.multiset',
  tuple: 'assess.part.tuple',
  expr: 'assess.part.expr',
  choice: 'assess.part.choice',
  multi: 'assess.part.multi',
  match: 'assess.part.match',
  order: 'assess.part.order',
  tok: 'assess.part.tok',
  table: 'assess.part.table',
  rows: 'assess.part.rows',
};
/** Release P (D-78): the widget of each form; every form not listed is one text field */
const FORM_LAYOUT: Partial<Record<Form['t'], AnswerPart['layout']>> = {
  tuple: 'vector',
  choice: 'choice',
  multi: 'multi',
  match: 'match',
  order: 'order',
  table: 'table',
  rows: 'sql',
};

/** The answer form for an exercise, or the reason it cannot be assessed automatically. */
export function answerSpec(ex: Pick<Exercise, 'answer' | 'category'>): Spec {
  const v = ex.answer?.value;
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { assessable: false, reason: 'shape' };
  const o = v as Record<string, unknown>;
  const parts: AnswerPart[] = [];
  const known = new Set<string>();
  if ('form' in o) {
    // Algevia 3.1 (D-72): a record with a form has nothing else in its answer value
    const form = readForm(o.form);
    if (!form || Object.keys(o).length !== 1) return { assessable: false, reason: 'shape' };
    const n = fieldCount(form);
    return {
      assessable: true,
      parts: [
        {
          id: 'form',
          labelKey: FORM_LABEL[form.t],
          layout: FORM_LAYOUT[form.t] ?? 'text',
          rows: 1,
          cols: n,
          names: Array.from({ length: n }, () => null),
          expected: Array.from({ length: n }, (_, index) => ({ kind: 'form' as const, form, index })),
        },
      ],
    };
  }
  if ('det' in o) {
    if (!isInt(o.det)) return { assessable: false, reason: 'shape' };
    parts.push({
      id: 'det',
      labelKey: 'assess.part.det',
      layout: 'fields',
      rows: 1,
      cols: 1,
      names: ['det'],
      expected: [exact(o.det)],
    });
    known.add('det').add('singular');
  }
  if ('exact' in o && 'approximation' in o) {
    // Gauss–Seidel: the requested iterate x⁽ᵏ⁾, stored as 4-decimal strings
    const ex2 = o.exact as Record<string, unknown>;
    const approx = o.approximation;
    const names = UNKNOWNS.filter((k) => ex2 && typeof ex2 === 'object' && k in ex2);
    if (!Array.isArray(approx) || approx.length !== names.length) return { assessable: false, reason: 'shape' };
    const expected: Expected[] = [];
    for (const s of approx) {
      const r = typeof s === 'string' ? parseNumber(s) : null;
      if (!r) return { assessable: false, reason: 'shape' };
      expected.push({ kind: 'approx', value: r, tolerance: Rat.of(1, 10000) });
    }
    parts.push({
      id: 'approximation',
      labelKey: 'assess.part.iterate',
      labelParams: { k: isInt(o.iterationsPerformed) ? o.iterationsPerformed : 0 },
      layout: 'fields',
      rows: 1,
      cols: names.length,
      names: [...names],
      expected,
    });
    ['exact', 'approximation', 'iterationsPerformed', 'converged'].forEach((k) => known.add(k));
  } else {
    const u = unknownsPart(o, 'unknowns');
    if (u) {
      parts.push(u);
      UNKNOWNS.forEach((k) => known.add(k));
    }
  }
  // extension dataset 3.0.0 (Release C, D-65): one integer {value}, or integers in ascending order {values}
  if ('value' in o) {
    if (!isInt(o.value)) return { assessable: false, reason: 'shape' };
    parts.push({
      id: 'value',
      labelKey: 'assess.part.value',
      layout: 'fields',
      rows: 1,
      cols: 1,
      names: [null],
      expected: [exact(o.value)],
    });
    known.add('value');
  }
  if ('values' in o) {
    const vec = o.values;
    if (!isIntVector(vec)) return { assessable: false, reason: 'shape' };
    parts.push({
      id: 'values',
      labelKey: 'assess.part.values',
      layout: 'vector',
      rows: 1,
      cols: vec.length,
      names: vec.map(() => null),
      expected: vec.map(exact),
    });
    known.add('values');
  }
  if ('sequence' in o) {
    // Release D (D-66): integers in the order asked — an array, a traversal, a truth-table column, IPv4 octets
    const vec = o.sequence;
    if (!isIntVector(vec)) return { assessable: false, reason: 'shape' };
    parts.push({
      id: 'sequence',
      labelKey: 'assess.part.sequence',
      layout: 'vector',
      rows: 1,
      cols: vec.length,
      names: vec.map(() => null),
      expected: vec.map(exact),
    });
    known.add('sequence');
  }
  for (const k of ['X', 'P', 'C', 'adj']) {
    if (!(k in o)) continue;
    const m = o[k];
    if (!isIntMatrix(m)) return { assessable: false, reason: 'shape' };
    parts.push({
      id: k,
      labelKey: MATRIX_LABEL[k],
      layout: 'matrix',
      rows: m.length,
      cols: m[0].length,
      names: m.flat().map(() => null),
      expected: m.flat().map(exact),
    });
    known.add(k);
  }
  for (const k of ['left', 'right']) {
    if (!(k in o)) continue;
    const vec = o[k];
    if (!isIntVector(vec)) return { assessable: false, reason: 'shape' };
    parts.push({
      id: k,
      labelKey: VECTOR_LABEL[k],
      layout: 'vector',
      rows: 1,
      cols: vec.length,
      names: vec.map(() => null),
      expected: vec.map(exact),
    });
    known.add(k);
  }
  if (!parts.length || Object.keys(o).some((k) => !known.has(k))) return { assessable: false, reason: 'shape' };
  return { assessable: true, parts };
}

const DIGITS: Record<string, string> = {};
'٠١٢٣٤٥٦٧٨٩'.split('').forEach((d, i) => (DIGITS[d] = String(i)));
'۰۱۲۳۴۵۶۷۸۹'.split('').forEach((d, i) => (DIGITS[d] = String(i)));

/** Normalise a typed number: Arabic-Indic/Persian digits, Unicode minus signs, the Arabic decimal separator. */
export function normalizeNumber(s: string): string {
  return [...s.trim()]
    .map((ch) => DIGITS[ch] ?? (ch === '−' || ch === '–' || ch === '‒' ? '-' : ch === '٫' ? '.' : ch))
    .join('')
    .replace(/[\s‎‏؜]+/g, '');
}

/** Parse an integer, a finite decimal or a fraction a/b into an exact rational; null when malformed. */
export function parseNumber(raw: string): Rat | null {
  const s = normalizeNumber(raw);
  if (s.length === 0 || s.length > 40) return null;
  let m = /^([+-]?)(\d+)$/.exec(s);
  if (m) return Rat.of(BigInt(m[1] === '-' ? `-${m[2]}` : m[2]));
  m = /^([+-]?)(\d*)\.(\d+)$/.exec(s) ?? /^([+-]?)(\d+)\.(\d*)$/.exec(s);
  if (m) {
    const frac = m[3] ?? '';
    const n = BigInt(`${m[2] || '0'}${frac}`);
    const d = 10n ** BigInt(frac.length);
    return Rat.of(m[1] === '-' ? -n : n, d);
  }
  m = /^([+-]?\d+)\/([+-]?\d+)$/.exec(s);
  if (m) {
    const d = BigInt(m[2]);
    if (d === 0n) return null;
    return Rat.of(BigInt(m[1]), d);
  }
  return null;
}

export type FieldResult = 'correct' | 'incorrect' | 'empty' | 'malformed';
export type Outcome = 'correct' | 'incorrect' | 'unanswered' | 'incomplete' | 'malformed' | 'unassessable';

export interface Assessment {
  outcome: Outcome;
  /** per part id, per field */
  fields: Record<string, FieldResult[]>;
  correctFields: number;
  totalFields: number;
}

function matches(e: Exclude<Expected, { kind: 'form' }>, got: Rat): boolean {
  if (e.kind === 'exact') return got.eq(e.value);
  return got.sub(e.value).abs().cmp(e.tolerance) <= 0;
}

/**
 * Assess a typed answer. "unanswered": every field empty; "incomplete": some fields empty; "malformed": a field is
 * not a number; otherwise "correct" only when every field matches (all-or-nothing per question).
 */
export function assess(spec: Spec, answer: TypedAnswer): Assessment {
  if (!spec.assessable) return { outcome: 'unassessable', fields: {}, correctFields: 0, totalFields: 0 };
  const fields: Record<string, FieldResult[]> = {};
  let empty = 0;
  let malformed = 0;
  let correct = 0;
  let total = 0;
  for (const p of spec.parts) {
    const typed = answer[p.id] ?? [];
    fields[p.id] = p.expected.map((e, i) => {
      total++;
      const raw = (typed[i] ?? '').trim();
      if (!raw) {
        empty++;
        return 'empty';
      }
      if (e.kind === 'form') {
        const r = assessField(e.form, raw, e.index);
        if (r === 'malformed') malformed++;
        else if (r === 'correct') correct++;
        return r;
      }
      const got = parseNumber(raw);
      if (!got) {
        malformed++;
        return 'malformed';
      }
      if (matches(e, got)) {
        correct++;
        return 'correct';
      }
      return 'incorrect';
    });
  }
  const outcome: Outcome =
    empty === total
      ? 'unanswered'
      : malformed > 0
        ? 'malformed'
        : empty > 0
          ? 'incomplete'
          : correct === total
            ? 'correct'
            : 'incorrect';
  return { outcome, fields, correctFields: correct, totalFields: total };
}

/** The expected answer as display strings (for review after submission), in the typed-answer layout. */
export function expectedAnswer(spec: AnswerSpec): TypedAnswer {
  const out: TypedAnswer = {};
  for (const p of spec.parts)
    out[p.id] = p.expected.map((e) =>
      e.kind === 'form'
        ? formTyped(e.form)[e.index] // a choice types the option's index (shown as "(B) …"), an order "2,0,1", …
        : e.kind === 'exact'
          ? e.value.toString()
          : (Number(e.value.n) / Number(e.value.d)).toFixed(4),
    );
  return out;
}

/** An empty typed answer with the right number of fields. */
export function emptyAnswer(spec: AnswerSpec): TypedAnswer {
  const out: TypedAnswer = {};
  for (const p of spec.parts) out[p.id] = p.expected.map(() => '');
  return out;
}

export const isBlank = (a: TypedAnswer | undefined) => !a || Object.values(a).every((xs) => xs.every((x) => !x.trim()));
