// Algevia 3.1 Release K (D-73): Computer Science dataset 1.1.0 — CS10–CS16 (advanced SQL, complexity, normalisation,
// memory, cryptographic mathematics, networking, software engineering), the multiple-choice answer form, the local SQL
// sandbox checks and the separate mathematics / Computer Science performance figures.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Difficulty, Exercise } from '../../src/core/types.ts';
import {
  ALL_CATEGORIES,
  CS11_CATEGORIES,
  CS11_DATASET,
  CS11_TOTAL_TARGET,
  CS_CATEGORIES,
  CS_DOMAIN_CATEGORIES,
  MATH_CATEGORIES,
  extraDatasetOf,
  generateBatch,
  isCsCategory,
} from '../../src/engines/math/registry.ts';
import { answerSpec, assess, expectedAnswer, type AnswerSpec } from '../../src/learning/assess.ts';
import { assessField, choiceText, readForm, type Form } from '../../src/learning/forms.ts';
import { classOf, measuredClass, run, type LoopData } from '../../src/engines/cs/complexity.ts';
import { hammingEncode } from '../../src/engines/cs/network.ts';
import { powMod, recompute } from '../../src/engines/cs/crypto.ts';
import { precheck, sandboxStarter, sandboxTables, skeleton } from '../../src/sandbox/sql.ts';
import { addAttempt, newMathItem, setFinal } from '../../src/learning/record.ts';
import { mathSummary, summarize } from '../../src/learning/scoring.ts';
import { ALL_FILTERS, computeMetrics } from '../../src/learning/metrics.ts';
import type { LearningSession } from '../../src/learning/types.ts';
import { STRINGS } from '../../src/i18n/strings.ts';

const DATA = join(import.meta.dirname, '../../public/data');
const json = (p: string) => JSON.parse(readFileSync(join(DATA, p), 'utf8'));
const LEVELS = [1, 2, 3, 4, 5] as Difficulty[];
const one = (categoryId: string, difficulty: Difficulty, seed: string) =>
  generateBatch({ categoryId, difficulty, quantity: 1, seed }).exercises[0];

describe('registry: CS 1.1.0 is a second Computer Science dataset, never mathematics', () => {
  it('seven categories CS10–CS16, 1,000 each (7,000), in their own dataset', () => {
    expect(CS11_CATEGORIES.map((c) => c.id)).toEqual(['CS10', 'CS11', 'CS12', 'CS13', 'CS14', 'CS15', 'CS16']);
    expect(CS11_CATEGORIES.every((c) => c.target === 1000)).toBe(true);
    expect(CS11_TOTAL_TARGET).toBe(7000);
    expect(CS11_DATASET).toMatchObject({ version: '1.1.0', root: 'cs-11/manifest.json' });
    for (const c of CS11_CATEGORIES) {
      expect(isCsCategory(c.id)).toBe(true);
      expect(extraDatasetOf(c.id)?.version).toBe('1.1.0');
    }
  });
  it('the Computer Science domain lists 1.0.0 and 1.1.0 first (then 1.2.0, Release P); mathematics is unchanged', () => {
    expect(CS_CATEGORIES).toHaveLength(9);
    expect(CS_DOMAIN_CATEGORIES.map((c) => c.id).slice(0, 16)).toEqual(
      [...CS_CATEGORIES, ...CS11_CATEGORIES].map((c) => c.id),
    );
    expect(MATH_CATEGORIES).toHaveLength(37); // + C24–C36 of dataset 3.2.0 (Release O, D-77)
    expect(MATH_CATEGORIES.some((c) => isCsCategory(c.id))).toBe(false);
    expect(ALL_CATEGORIES).toHaveLength(66); // 37 mathematics (Release O) + 29 computer science (Release P)
  });
  it('every category has names and step labels in both languages', () => {
    for (const c of CS11_CATEGORIES) {
      expect(c.nameEn && c.nameAr).toBeTruthy();
      for (const L of LEVELS) {
        const ex = one(c.id, L, `labels-${c.id}-${L}`);
        expect(
          STRINGS.en[ex.question.instructionKey as keyof typeof STRINGS.en],
          ex.question.instructionKey,
        ).toBeTruthy();
        expect(
          STRINGS.ar[ex.question.instructionKey as keyof typeof STRINGS.ar],
          ex.question.instructionKey,
        ).toBeTruthy();
        for (const s of ex.solutionSteps) {
          const key = `step.${s.k}` as keyof typeof STRINGS.en;
          expect(STRINGS.en[key], key).toBeTruthy();
          expect(STRINGS.ar[key as keyof typeof STRINGS.ar], key).toBeTruthy();
        }
      }
    }
  });
});

describe('generators: deterministic, verified and assessable', () => {
  it('the same seed gives the same exercise; every level verifies and its expected answer is correct', () => {
    for (const c of CS11_CATEGORIES)
      for (const L of LEVELS) {
        const a = one(c.id, L, `det-${c.id}-${L}`);
        const b = one(c.id, L, `det-${c.id}-${L}`);
        expect(a.fingerprint).toBe(b.fingerprint);
        expect(a.verification.passed, `${c.id} L${L}`).toBe(true);
        const spec = answerSpec(a) as AnswerSpec;
        expect(spec.assessable).toBe(true);
        expect(assess(spec, expectedAnswer(spec)).outcome, `${c.id} L${L}`).toBe('correct');
      }
  });
  it('a tampered answer fails the independent verifier', () => {
    for (const c of CS11_CATEGORIES)
      for (const L of LEVELS) {
        const ex = one(c.id, L, `tamper-${c.id}-${L}`);
        const bad = structuredClone(ex) as Exercise;
        const bv = bad.answer.value as {
          value?: number;
          sequence?: number[];
          form?: { k: number; options: unknown[] };
        };
        if (bv.form) bv.form.k = (bv.form.k + 1) % bv.form.options.length;
        else if (bv.sequence) bv.sequence[0] += 1;
        else bv.value! += 1;
        expect(c.engine.verify(bad).passed, `${c.id} L${L}`).toBe(false);
      }
  });
});

describe('the choice answer form (multiple choice, D-73)', () => {
  const form: Form = {
    t: 'choice',
    options: [
      { tex: 'O(1)', text: 'O(1)' },
      { tex: 'O(n)', text: 'O(n)' },
      { tex: 'O(n^{2})', text: 'O(n^2)' },
    ],
    k: 1,
  };
  it('reads only well-formed choices', () => {
    expect(readForm(form)).toEqual(form);
    expect(readForm({ ...form, k: 3 })).toBeNull();
    expect(readForm({ ...form, k: -1 })).toBeNull();
    expect(readForm({ ...form, options: form.options.slice(0, 1), k: 0 })).toBeNull();
    expect(readForm({ ...form, options: [{ tex: 'x' }, { tex: 'y', text: 'y' }] })).toBeNull();
  });
  it('the typed value is the option index; anything else is malformed', () => {
    expect(assessField(form, '1')).toBe('correct');
    expect(assessField(form, '0')).toBe('incorrect');
    expect(assessField(form, '2')).toBe('incorrect');
    expect(assessField(form, '3')).toBe('malformed');
    expect(assessField(form, 'B')).toBe('malformed');
    expect(assessField(form, '1; alert(1)')).toBe('malformed');
    expect(choiceText(form, 1)).toBe('(B) O(n)');
  });
});

describe('independent routes behind the answers', () => {
  it('Big-O: the analysed class agrees with measured growth for every plain loop and sequence', () => {
    const kinds: Omit<LoopData, 'code' | 'n'>[] = [
      { kind: 'constant', c: 50 },
      { kind: 'doubling', k: 2 },
      { kind: 'halving', k: 3 },
      { kind: 'linearStep', a: 1, s: 3 },
      { kind: 'twoLoops' },
      { kind: 'nestedConst', c: 20 },
      { kind: 'linearLog' },
      { kind: 'triangular', v: 2 },
      { kind: 'triple' },
    ];
    for (const d of kinds) expect(measuredClass(d), d.kind).toBe(classOf(d));
    expect(classOf({ kind: 'seq', parts: [kinds[1], kinds[7]] })).toBe(4);
    expect(run({ kind: 'seq', parts: [kinds[4], kinds[0]] }, 10)).toBe(70);
  });
  it('Hamming: every codeword has a zero syndrome, and a single flipped bit is located', () => {
    for (const d of [
      [1, 0, 1, 1],
      [0, 1, 1, 0, 1, 0, 0, 1],
    ]) {
      const c = hammingEncode(d);
      expect(c).toHaveLength(d.length === 4 ? 7 : 12);
      const syndrome = (w: number[]) => w.reduce((s, b, i) => (b ? s ^ (i + 1) : s), 0);
      expect(syndrome(c)).toBe(0);
      for (let e = 1; e <= c.length; e++) {
        const r = [...c];
        r[e - 1] ^= 1;
        expect(syndrome(r)).toBe(e);
      }
    }
  });
  it('modular exponentiation agrees with BigInt arithmetic', () => {
    for (const [a, b, m] of [
      [7, 13, 55],
      [123, 45, 97],
      [2, 100, 101],
    ])
      expect(powMod(a, b, m)).toBe(Number(BigInt(a) ** BigInt(b) % BigInt(m)));
    expect(typeof recompute).toBe('function');
  });
});

describe('the published dataset cs-11/ (1.1.0)', () => {
  const root = json('cs-11/manifest.json');
  it('is a Computer Science domain root with 7,000 exercises in 7 categories, verified', () => {
    expect(root).toMatchObject({ datasetVersion: '1.1.0', kind: 'domain', domain: 'cs' });
    expect(root.categories.map((c: { id: string }) => c.id)).toEqual(CS11_CATEGORIES.map((c) => c.id));
    expect(root.categories.reduce((s: number, c: { count: number }) => s + c.count, 0)).toBe(7000);
    for (const c of root.categories) {
      const man = json(`cs-11/${c.manifest.replace(/^cs-11\//, '')}`);
      expect(man.validation.sympy).toMatch(/^passed \(/);
    }
  });
});

describe('SQL sandbox checks (no query reaches anything but a throw-away in-memory database)', () => {
  it('accepts one SELECT or WITH … SELECT only', () => {
    expect(precheck('SELECT 1')).toBeNull();
    expect(precheck('  with t as (select 1) select * from t; ')).toBeNull();
    expect(precheck('')).toBe('empty');
    expect(precheck('x'.repeat(2001))).toBe('tooLong');
    expect(precheck('DELETE FROM emp')).toBe('notSelect');
    expect(precheck('PRAGMA query_only = OFF')).toBe('notSelect');
    expect(precheck('ATTACH DATABASE ":memory:" AS x')).toBe('notSelect');
    expect(precheck('SELECT 1; DROP TABLE emp')).toBe('oneStatement');
    expect(precheck("SELECT ';' AS s")).toBeNull();
    expect(precheck('SELECT 1 -- ; trailing comment')).toBeNull();
    expect(precheck('/* DELETE */ SELECT 1')).toBeNull();
    expect(skeleton("SELECT 'a;b' -- c;")).toBe("SELECT ''  ");
  });
  it('builds the tables from the exercise data (CS03 one table, CS10 two); none for other categories', () => {
    const cs10 = one('CS10', 2, 'sandbox-cs10');
    const t10 = sandboxTables('CS10', cs10.data)!;
    expect(t10.map((t) => t.name)).toEqual(['dept', 'emp']);
    expect(t10[1].columns).toEqual(['id', 'dept_id', 'salary']);
    expect(sandboxStarter(cs10.data)).toMatch(/^SELECT|^WITH/);
    const cs03 = one('CS03', 2, 'sandbox-cs03');
    expect(sandboxTables('CS03', cs03.data)!.map((t) => t.name)).toEqual(['emp']);
    expect(sandboxTables('CS11', one('CS11', 1, 'x').data)).toBeNull();
    expect(sandboxTables('CS10', { dept: [{ 'bad col': 1 }], emp: [{ id: 1 }] })).toBeNull();
  });
});

describe('performance: mathematics and Computer Science are counted apart', () => {
  let n = 0;
  const session = (items: LearningSession['items'], mode: LearningSession['mode'] = 'practice'): LearningSession => {
    const base: LearningSession = {
      schema: 1,
      id: `K${++n}`,
      activity: 'math',
      mode,
      status: 'completed',
      startedAt: Date.UTC(2026, 11, 1, 10),
      updatedAt: Date.UTC(2026, 11, 1, 10),
      endedAt: Date.UTC(2026, 11, 1, 11),
      activeMs: 60_000,
      language: 'en',
      app: { datasetVersion: '2.1.0', build: 'test' },
      summary: mathSummary([], mode),
      items,
    };
    return { ...base, summary: summarize(base) };
  };
  const math = one('C21', 1, 'perf-math');
  const cs = one('CS14', 1, 'perf-cs');
  const right = (ex: Exercise) => expectedAnswer(answerSpec(ex) as AnswerSpec);
  const practiced = (ex: Exercise) => addAttempt(newMathItem(ex, null), ex, right(ex)).item;
  const tested = (ex: Exercise) => setFinal(newMathItem(ex, null), ex, right(ex));
  const all = [
    session([practiced(math), practiced(cs)]),
    session([tested(cs)], 'test'),
    session([tested(math), tested(cs)], 'test'),
  ];
  it('a domain filter keeps only its own questions; without one, both are counted', () => {
    expect(computeMetrics(all, ALL_FILTERS)).toMatchObject({ questions: 5, correct: 5, testsCompleted: 2 });
    expect(computeMetrics(all, { ...ALL_FILTERS, domain: 'math' })).toMatchObject({ questions: 2, correct: 2 });
    expect(computeMetrics(all, { ...ALL_FILTERS, domain: 'cs' })).toMatchObject({ questions: 3, correct: 3 });
  });
  it('a completed test counts for a domain only when all its questions are in it', () => {
    expect(computeMetrics(all, { ...ALL_FILTERS, domain: 'cs' }).testsCompleted).toBe(1);
    expect(computeMetrics(all, { ...ALL_FILTERS, domain: 'math' }).testsCompleted).toBe(0);
  });
});
