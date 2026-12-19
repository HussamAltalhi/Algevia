// Algevia 3.5 Release P (D-78): Computer Science dataset 1.2.0 — CS17 onwards, with the answer formats of Release P
// (multiple selection, matching, ordering, tokens, tables, query results) and graph / state-machine diagrams.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Difficulty, Exercise } from '../../src/core/types.ts';
import {
  ALL_CATEGORIES,
  CS11_CATEGORIES,
  CS12_CATEGORIES,
  CS12_DATASET,
  CS12_TOTAL_TARGET,
  CS_CATEGORIES,
  CS_DOMAIN_CATEGORIES,
  MATH_CATEGORIES,
  extraDatasetOf,
  generateBatch,
  isCsCategory,
} from '../../src/engines/math/registry.ts';
import { answerSpec, assess, expectedAnswer, type AnswerSpec } from '../../src/learning/assess.ts';
import { readForm, type Form } from '../../src/learning/forms.ts';
import { readDiagram } from '../../src/core/diagram.ts';
import { STRINGS } from '../../src/i18n/strings.ts';
import initSqlJs from 'sql.js';
import { createTableSql, runQuery } from '../../src/sandbox/run.ts';
import { precheck, type SandboxTable } from '../../src/sandbox/sql.ts';
import { compareRows } from '../../src/sandbox/compare.ts';

const DATA = join(import.meta.dirname, '../../public/data');
const json = (p: string) => JSON.parse(readFileSync(join(DATA, p), 'utf8'));
const LEVELS = [1, 2, 3, 4, 5] as Difficulty[];
const one = (categoryId: string, difficulty: Difficulty, seed: string) =>
  generateBatch({ categoryId, difficulty, quantity: 1, seed }).exercises[0];
const IDS = CS12_CATEGORIES.map((c) => c.id);

describe('registry: CS 1.2.0 is a third Computer Science dataset, never mathematics', () => {
  it('categories CS17 onwards, in id order, in their own dataset', () => {
    expect(IDS[0]).toBe('CS17');
    expect(IDS).toEqual(IDS.map((_, i) => `CS${17 + i}`));
    expect(CS12_TOTAL_TARGET).toBe(CS12_CATEGORIES.reduce((s, c) => s + c.target, 0));
    expect(CS12_CATEGORIES.every((c) => c.target % 5 === 0 && c.target >= 500)).toBe(true);
    expect(CS12_DATASET).toMatchObject({ id: 'algevia-cs-12', version: '1.2.0', root: 'cs-12/manifest.json' });
    for (const c of CS12_CATEGORIES) {
      expect(isCsCategory(c.id)).toBe(true);
      expect(extraDatasetOf(c.id)?.version).toBe('1.2.0');
    }
  });
  it('the Computer Science domain lists 1.0.0, 1.1.0 and 1.2.0; mathematics is unchanged (37)', () => {
    expect(CS_DOMAIN_CATEGORIES.map((c) => c.id)).toEqual(
      [...CS_CATEGORIES, ...CS11_CATEGORIES, ...CS12_CATEGORIES].map((c) => c.id),
    );
    expect(MATH_CATEGORIES).toHaveLength(37);
    expect(MATH_CATEGORIES.some((c) => isCsCategory(c.id))).toBe(false);
    expect(ALL_CATEGORIES).toHaveLength(37 + 16 + CS12_CATEGORIES.length);
  });
  it('every category, instruction and step label has text in both languages', () => {
    for (const c of CS12_CATEGORIES) {
      expect(c.nameEn && c.nameAr).toBeTruthy();
      for (const L of LEVELS) {
        const ex = one(c.id, L, `labels-${c.id}-${L}`);
        const q = ex.question.instructionKey as keyof typeof STRINGS.en;
        expect(STRINGS.en[q], q).toBeTruthy();
        expect(STRINGS.ar[q as keyof typeof STRINGS.ar], q).toBeTruthy();
        for (const s of ex.solutionSteps) {
          if (s.k === 'result') continue;
          const key = `step.${s.k}` as keyof typeof STRINGS.en;
          expect(STRINGS.en[key], key).toBeTruthy();
          expect(STRINGS.ar[key as keyof typeof STRINGS.ar], key).toBeTruthy();
        }
      }
    }
  });
});

/** Changes a stored answer so that it is wrong but still well formed where possible. */
function tamper(ex: Exercise): Exercise {
  const bad = structuredClone(ex) as Exercise;
  const v = bad.answer.value as { value?: number; sequence?: number[]; form?: Form };
  const f = v.form;
  if (!f) {
    if (v.sequence) v.sequence[0] += 1;
    else v.value! += 1;
  } else if (f.t === 'choice') f.k = (f.k + 1) % f.options.length;
  else if (f.t === 'multi') f.ks = f.ks.length > 1 ? f.ks.slice(1) : [(f.ks[0] + 1) % f.options.length];
  else if (f.t === 'match') f.map[0] = (f.map[0] + 1) % f.right.length;
  else if (f.t === 'order') [f.order[0], f.order[1]] = [f.order[1], f.order[0]];
  else if (f.t === 'tok') f.v = `${f.v}z`;
  else if (f.t === 'table') {
    const cell = f.cells.flat().find((c) => 'a' in c) as { a: Form };
    if (cell.a.t === 'tok') cell.a.v = `${cell.a.v}z`;
    else if (cell.a.t === 'num') cell.a.c[0] = String(Number(cell.a.c[0]) + 1);
  } else if (f.t === 'rows') f.rows.push(f.rows.length ? [...f.rows[0]] : Array(f.cols).fill(null));
  else if (f.t === 'num') f.c[0] = String(Number(f.c[0]) + 1);
  return bad;
}

describe('generators: deterministic, verified and assessable', () => {
  it('the same seed gives the same exercise; every level verifies; its expected answer is correct', () => {
    for (const c of CS12_CATEGORIES)
      for (const L of LEVELS) {
        const a = one(c.id, L, `det-${c.id}-${L}`);
        const b = one(c.id, L, `det-${c.id}-${L}`);
        expect(a.fingerprint).toBe(b.fingerprint);
        expect(a.verification.passed, `${c.id} L${L}`).toBe(true);
        const f = (a.answer.value as { form?: unknown }).form;
        if (f !== undefined) expect(readForm(f), `${c.id} L${L} form`).not.toBeNull();
        if ((a.data as { diagram?: unknown }).diagram !== undefined)
          expect(readDiagram(a.data), `${c.id} L${L} diagram`).not.toBeNull();
        const spec = answerSpec(a) as AnswerSpec;
        expect(spec.assessable).toBe(true);
        expect(assess(spec, expectedAnswer(spec)).outcome, `${c.id} L${L}`).toBe('correct');
      }
  });
  it('a tampered answer fails the independent verifier', () => {
    for (const c of CS12_CATEGORIES)
      for (const L of LEVELS) {
        const ex = one(c.id, L, `tamper-${c.id}-${L}`);
        expect(c.engine.verify(tamper(ex)).passed, `${c.id} L${L}`).toBe(false);
      }
  });
});

describe('the published dataset cs-12/ (1.2.0)', () => {
  it('is a Computer Science domain root with answer forms, every category at its target, verified', () => {
    const root = json('cs-12/manifest.json');
    expect(root).toMatchObject({ datasetVersion: '1.2.0', kind: 'domain', domain: 'cs', answerForms: true });
    expect(root.categories.map((c: { id: string }) => c.id)).toEqual(IDS);
    for (const c of root.categories) {
      expect(c.count).toBe(CS12_CATEGORIES.find((x) => x.id === c.id)!.target);
      const man = json(`cs-12/${c.manifest.replace(/^cs-12\//, '')}`);
      expect(man.validation.sympy).toMatch(/^passed \(/);
    }
    expect(root.categories.reduce((s: number, c: { count: number }) => s + c.count, 0)).toBe(CS12_TOTAL_TARGET);
  });
});

// The SQL lab runs in sql.js in the browser; the Python verifier runs the same queries in CPython's sqlite3. This
// runs every published CS19 reference query through the app's own sandbox code (src/sandbox/run.ts) and comparison.
describe('SQL lab: every published reference query, in the app’s own SQLite (sql.js), gives the expected rows', () => {
  it('CS19: 1,000 records', async () => {
    const SQL = await initSqlJs();
    const root = json('cs-12/manifest.json');
    const c = root.categories.find((x: { id: string }) => x.id === 'CS19');
    const dir = c.manifest.replace(/manifest\.json$/, '');
    let n = 0;
    for (const f of json(c.manifest).files) {
      for (const e of json(dir + f.path).exercises as Exercise[]) {
        const d = e.data as { tables: SandboxTable[]; ref: string };
        const form = readForm((e.answer.value as { form: unknown }).form) as Extract<Form, { t: 'rows' }>;
        expect(precheck(d.ref), e.id).toBeNull();
        const out = runQuery(SQL, d.tables, d.ref);
        expect(out.type, `${e.id}: ${out.type === 'error' ? out.message : ''}`).toBe('done');
        if (out.type === 'done') expect(compareRows(form, out.result), e.id).toMatchObject({ ok: true });
        n++;
      }
    }
    expect(n).toBe(1000);
  });

  it('a column whose first value is NULL keeps its numbers as numbers', async () => {
    const SQL = await initSqlJs();
    const t: SandboxTable = {
      name: 't',
      columns: ['a', 'b'],
      rows: [
        [null, 'x'],
        [2, 'y'],
        [10, null],
      ],
    };
    expect(createTableSql(t)).toBe('CREATE TABLE "t" ("a" INTEGER, "b" TEXT)');
    expect(createTableSql({ name: 'u', columns: ['z'], rows: [[null]] })).toBe('CREATE TABLE "u" ("z")');
    const out = runQuery(SQL, [t], 'SELECT a FROM t WHERE a > 3');
    expect(out).toMatchObject({ type: 'done', result: { rows: [[10]] } });
  });
});
