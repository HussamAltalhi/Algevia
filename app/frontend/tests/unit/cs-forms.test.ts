// Algevia 3.5 Release P (D-78): the Computer Science answer formats (multiple selection, matching, ordering, tokens,
// tables, query results) and the SQL lab's result comparison.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  assessField,
  fieldCount,
  formTyped,
  normTok,
  readForm,
  typedText,
  type Form,
} from '../../src/learning/forms.ts';
import { answerSpec, assess, expectedAnswer } from '../../src/learning/assess.ts';
import { compareRows, readTypedRows, sameValue } from '../../src/sandbox/compare.ts';
import type { SqlValue } from '../../src/sandbox/sql.ts';

const opt = (text: string) => ({ tex: `\\text{${text}}`, text });
const multi = { t: 'multi', options: ['a', 'b', 'c', 'd'].map(opt), ks: [0, 2] };
const match = { t: 'match', left: ['x', 'y', 'z'].map(opt), right: ['1', '2'].map(opt), map: [1, 0, 1] };
const order = { t: 'order', items: ['p', 'q', 'r'].map(opt), order: [2, 0, 1] };
const tok = { t: 'tok', v: 'q2', alts: ['state 2'] };
const num = (n: number) => ({ t: 'num', d: 1, c: [String(n), '0', '0', '0'] });
const table = {
  t: 'table',
  cols: ['A', 'B'],
  rows: ['R1', 'R2'],
  cells: [
    [{ g: '0' }, { a: num(3) }],
    [{ a: { t: 'tok', v: '∞' } }, { g: '1' }],
  ],
};
const tables = [
  {
    name: 'emp',
    columns: ['id', 'dept'],
    rows: [
      [1, 'a'],
      [2, null],
      [3, 'a'],
    ],
  },
];
const rows = {
  t: 'rows',
  tables,
  cols: 2,
  rows: [
    [1, 'a'],
    [3, 'a'],
  ],
  ordered: false,
};
const typedRows = (r: SqlValue[][], cols = 2, truncated = false) =>
  JSON.stringify({ sql: 'select 1', columns: Array.from({ length: cols }, (_, i) => `c${i}`), rows: r, truncated });

describe('Release P answer forms: strict reading', () => {
  it('reads well-formed forms', () => {
    for (const f of [multi, match, order, tok, table, rows]) expect(readForm(f), JSON.stringify(f)).not.toBeNull();
  });
  it('refuses malformed ones', () => {
    const bad: unknown[] = [
      { ...multi, ks: [] },
      { ...multi, ks: [2, 0] }, // not ascending
      { ...multi, ks: [0, 0] },
      { ...multi, ks: [4] }, // out of range
      { ...multi, options: [opt('a'), opt('a')] }, // texts repeat
      { ...match, map: [0, 1] }, // one per left item
      { ...match, map: [0, 1, 2] }, // right has two
      { ...order, order: [0, 1, 2] }, // the shown order is never the answer
      { ...order, order: [0, 0, 1] },
      { ...tok, v: '' },
      { ...tok, v: 'x'.repeat(41) },
      { ...tok, v: 'a\u0007' },
      { ...table, cells: [[{ g: '0' }, { g: '1' }]], rows: [] }, // nothing asked
      { ...table, cells: [[{ g: '0' }]] }, // row length ≠ columns
      { ...table, cells: [[{ g: '0' }, { a: { t: 'set', items: [num(1)] } }]], rows: [] }, // a cell is num or tok
      { ...rows, cols: 3 },
      { ...rows, tables: [{ name: 'Emp;', columns: ['id'], rows: [[1]] }] },
      { ...rows, rows: [[1, { x: 1 }]] },
    ];
    for (const f of bad) expect(readForm(f), JSON.stringify(f)).toBeNull();
  });
});

describe('Release P answer forms: assessment', () => {
  const f = (x: unknown) => readForm(x) as Form;
  it('multiple selection: exactly the correct options, in any order', () => {
    expect(assessField(f(multi), '0,2')).toBe('correct');
    expect(assessField(f(multi), '2, 0')).toBe('correct');
    expect(assessField(f(multi), '0')).toBe('incorrect');
    expect(assessField(f(multi), '0,2,3')).toBe('incorrect');
    expect(assessField(f(multi), '0,0')).toBe('malformed');
    expect(assessField(f(multi), '9')).toBe('malformed');
  });
  it('matching: one field per left item', () => {
    expect(fieldCount(f(match))).toBe(3);
    expect(assessField(f(match), '1', 0)).toBe('correct');
    expect(assessField(f(match), '1', 1)).toBe('incorrect');
    expect(assessField(f(match), '2', 0)).toBe('malformed');
    const spec = answerSpec({ category: 'CS17', answer: { latex: '', plainText: '', value: { form: match } } });
    expect(assess(spec, { form: ['1', '0', '0'] })).toMatchObject({ outcome: 'incorrect', correctFields: 2 });
  });
  it('ordering: a permutation, all or nothing', () => {
    expect(assessField(f(order), '2,0,1')).toBe('correct');
    expect(assessField(f(order), '0,1,2')).toBe('incorrect');
    expect(assessField(f(order), '2,0')).toBe('malformed');
  });
  it('tokens: case, spaces and the spellings of infinity and dash do not matter', () => {
    expect(assessField(f(tok), ' Q2 ')).toBe('correct');
    expect(assessField(f(tok), 'State  2')).toBe('correct');
    expect(assessField(f(tok), 'q3')).toBe('incorrect');
    expect(normTok('inf')).toBe('∞');
    expect(normTok('Infinity')).toBe(normTok('∞'));
    expect(normTok('—')).toBe('-');
  });
  it('tables: one field per asked cell, row-major, each by its own form', () => {
    expect(fieldCount(f(table))).toBe(2);
    expect(assessField(f(table), '3', 0)).toBe('correct');
    expect(assessField(f(table), '6/2', 0)).toBe('correct');
    expect(assessField(f(table), 'inf', 1)).toBe('correct');
    expect(assessField(f(table), '4', 0)).toBe('incorrect');
  });
  it('query results: the typed value is the result set the sandbox returned', () => {
    expect(
      assessField(
        f(rows),
        typedRows([
          [3, 'a'],
          [1, 'a'],
        ]),
      ),
    ).toBe('correct');
    expect(assessField(f(rows), typedRows([[1, 'a']]))).toBe('incorrect');
    expect(assessField(f(rows), 'select * from emp')).toBe('malformed');
  });
  it('the expected answer, typed back, is correct for every form (round trip)', () => {
    for (const raw of [multi, match, order, tok, table, rows]) {
      const spec = answerSpec({ category: 'CS17', answer: { latex: '', plainText: '', value: { form: raw } } });
      if (!spec.assessable) throw new Error('unassessable');
      expect(assess(spec, expectedAnswer(spec)).outcome, raw.t).toBe('correct');
      expect(formTyped(f(raw)).length).toBe(fieldCount(f(raw)));
    }
  });
  it('typed values read back as text', () => {
    expect(typedText(f(multi), '2,0')).toBe('(A) a; (C) c');
    expect(typedText(f(match), '1', 2)).toBe('z → (B) 2');
    expect(typedText(f(order), '2,0,1')).toBe('r → p → q');
    expect(typedText(f(order), 'x')).toBeNull();
  });
});

describe('SQL lab: comparing results (D-78)', () => {
  const exp = (r: SqlValue[][], ordered = false, cols = 2) => ({ cols, rows: r, ordered });
  const act = (r: SqlValue[][], cols = 2, truncated = false) => ({
    columns: Array.from({ length: cols }, (_, i) => `c${i}`),
    rows: r,
    truncated,
  });
  it('NULL equals only NULL; the text NULL is text', () => {
    expect(compareRows(exp([[null, 1]]), act([[null, 1]])).ok).toBe(true);
    expect(compareRows(exp([[null, 1]]), act([['NULL', 1]])).ok).toBe(false);
    expect(compareRows(exp([[null, 1]]), act([[0, 1]])).ok).toBe(false);
  });
  it('duplicates count (a multiset), both ways', () => {
    const r = compareRows(
      exp([
        [1, 'a'],
        [1, 'a'],
      ]),
      act([[1, 'a']]),
    );
    expect(r).toMatchObject({ ok: false, reason: 'rows', missing: [[1, 'a']], extra: [] });
    const r2 = compareRows(
      exp([[1, 'a']]),
      act([
        [1, 'a'],
        [1, 'a'],
      ]),
    );
    expect(r2).toMatchObject({ ok: false, reason: 'rows', missing: [], extra: [[1, 'a']] });
  });
  it('row order matters only for an ordered result', () => {
    expect(
      compareRows(
        exp([
          [1, 'a'],
          [2, 'b'],
        ]),
        act([
          [2, 'b'],
          [1, 'a'],
        ]),
      ).ok,
    ).toBe(true);
    expect(
      compareRows(
        exp(
          [
            [1, 'a'],
            [2, 'b'],
          ],
          true,
        ),
        act([
          [2, 'b'],
          [1, 'a'],
        ]),
      ),
    ).toMatchObject({
      ok: false,
      reason: 'order',
      firstDiff: 0,
    });
  });
  it('columns by position: names free, count must match', () => {
    expect(compareRows(exp([[1, 'a']]), { columns: ['x', 'y'], rows: [[1, 'a']], truncated: false }).ok).toBe(true);
    expect(compareRows(exp([[1, 'a']]), act([[1]], 1)).reason).toBe('columns');
    expect(compareRows(exp([[1, 'a']]), act([['a', 1]])).ok).toBe(false); // swapped columns
  });
  it('numbers numerically (3 = 3.0, 0.1 + 0.2 = 0.3), never equal to text; text exactly', () => {
    expect(sameValue(3, 3.0)).toBe(true);
    expect(sameValue(0.1 + 0.2, 0.3)).toBe(true);
    expect(sameValue(3, '3')).toBe(false);
    expect(sameValue('a', 'A')).toBe(false);
    expect(sameValue('a ', 'a')).toBe(false);
    expect(compareRows(exp([[0.3, 'x']]), act([[0.1 + 0.2, 'x']])).ok).toBe(true);
  });
  it('a result cut at the row limit is never accepted', () => {
    expect(compareRows(exp([[1, 'a']]), act([[1, 'a']], 2, true)).reason).toBe('truncated');
  });
  it('property: any permutation of the expected rows matches an unordered result, and is a multiset match', () => {
    const val = fc.oneof(fc.constant(null), fc.integer({ min: -5, max: 5 }), fc.constantFrom('a', 'b', 'NULL'));
    fc.assert(
      fc.property(fc.array(fc.tuple(val, val), { maxLength: 12 }), fc.nat(), (r, seed) => {
        const shuffled = [...r].sort(
          (x, y) => ((JSON.stringify(x) + seed).length % 3) - ((JSON.stringify(y) + seed).length % 3),
        );
        expect(compareRows(exp(r as SqlValue[][]), act(shuffled as SqlValue[][])).ok).toBe(true);
        if (r.length)
          expect(compareRows(exp(r as SqlValue[][]), act(shuffled.slice(1) as SqlValue[][])).ok).toBe(false);
      }),
    );
  });
  it('reads a typed result strictly', () => {
    expect(readTypedRows(typedRows([[1, null]]))).not.toBeNull();
    expect(readTypedRows('{"sql":1}')).toBeNull();
    expect(readTypedRows('not json')).toBeNull();
    expect(readTypedRows(JSON.stringify({ sql: '', columns: ['a'], rows: [[{}]], truncated: false }))).toBeNull();
  });
});
