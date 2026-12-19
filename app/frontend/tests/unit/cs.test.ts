// Algevia 3.0 Release D (D-63, D-66): the Computer Science domain — nine categories, 9,000 verified exercises in their
// own dataset (cs/, 1.0.0), never counted as mathematics. Generators, independent verifiers, tamper rejection,
// cross-checks between two different methods, the published data and the ordered answer form.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Difficulty, Exercise } from '../../src/core/types.ts';
import {
  ALL_CATEGORIES,
  CATEGORIES,
  CS_CATEGORIES,
  CS_DATASET,
  CS_TOTAL_TARGET,
  MATH_CATEGORIES,
  extraDatasetOf,
  generateBatch,
  isCsCategory,
  isExtCategory,
} from '../../src/engines/math/registry.ts';
import { schedule, tickSchedule, type SchedData } from '../../src/engines/cs/algorithms.ts';
import { evalL, rowsOf, type LExpr } from '../../src/engines/cs/systems.ts';
import { runStates, runProgram } from '../../src/engines/cs/theory.ts';
import { ttEscape } from '../../src/engines/cs/common.ts';
import { answerSpec, assess, type AnswerSpec } from '../../src/learning/assess.ts';
import { mathRef } from '../../src/learning/record.ts';
import { STRINGS } from '../../src/i18n/strings.ts';

const DATA = join(import.meta.dirname, '../../public/data');
const json = (p: string) => JSON.parse(readFileSync(join(DATA, p), 'utf8'));
const LEVELS = [1, 2, 3, 4, 5] as Difficulty[];
const one = (categoryId: string, difficulty: Difficulty, seed: string) =>
  generateBatch({ categoryId, difficulty, quantity: 1, seed }).exercises[0];

describe('registry: Computer Science is a domain of its own', () => {
  it('nine categories CS01–CS09, 1,000 each (9,000); mathematics stays 24 categories (3.1.0 adds C21–C23)', () => {
    expect(CS_CATEGORIES.map((c) => c.id)).toEqual([
      'CS01',
      'CS02',
      'CS03',
      'CS04',
      'CS05',
      'CS06',
      'CS07',
      'CS08',
      'CS09',
    ]);
    expect(CS_CATEGORIES.every((c) => c.target === 1000 && c.dataset === 'cs' && isCsCategory(c.id))).toBe(true);
    expect(CS_TOTAL_TARGET).toBe(9000);
    expect(MATH_CATEGORIES).toHaveLength(37); // + C24–C36 of dataset 3.2.0 (Release O, D-77)
    expect(MATH_CATEGORIES.some((c) => isCsCategory(c.id))).toBe(false);
    expect(CS_CATEGORIES.some((c) => isExtCategory(c.id))).toBe(false);
    expect(ALL_CATEGORIES).toHaveLength(66); // + 7 CS 1.1.0 (Release K) + 13 mathematics 3.2.0 (Release O) + 13 CS 1.2.0 (Release P)
    expect(new Set(ALL_CATEGORIES.map((c) => c.slug)).size).toBe(66);
    expect(CS_CATEGORIES.every((c) => c.group.startsWith('cs-'))).toBe(true);
    expect(extraDatasetOf('CS05')).toBe(CS_DATASET);
    expect(extraDatasetOf('C04')).toBeUndefined();
    expect(CS_DATASET).toMatchObject({ id: 'algevia-cs', version: '1.0.0', root: 'cs/manifest.json', dir: 'cs' });
  });
  it('the 15 baseline categories are untouched', () => {
    expect(CATEGORIES).toHaveLength(15);
    expect(CATEGORIES.some((c) => isCsCategory(c.id))).toBe(false);
  });
});

describe('generation and independent verification (every category × level)', () => {
  for (const c of CS_CATEGORIES)
    for (const L of LEVELS)
      it(`${c.id} L${L}: verified, exact integer answer, steps present; tampering rejected`, () => {
        const r = generateBatch({ categoryId: c.id, difficulty: L, quantity: 6, seed: `cs-unit-${c.id}-${L}` });
        expect(r.produced).toBe(6);
        for (const e of r.exercises) {
          expect(e.verification.passed).toBe(true);
          expect(c.engine.verify(e).passed).toBe(true);
          expect(e.solutionSteps.length).toBeGreaterThan(0);
          const v = e.answer.value as { value?: number; sequence?: number[] };
          const leaves = v.sequence ?? [v.value];
          expect(leaves.every((x) => Number.isInteger(x))).toBe(true);
          // a wrong answer is rejected
          const wrong: Exercise = structuredClone(e);
          if (v.sequence) (wrong.answer.value as { sequence: number[] }).sequence[0] += 1;
          else (wrong.answer.value as { value: number }).value += 1;
          expect(c.engine.verify(wrong).passed).toBe(false);
        }
      });
  it('generation is deterministic for a seed', () => {
    for (const c of CS_CATEGORIES) {
      const a = one(c.id, 3, 'same-seed');
      const b = one(c.id, 3, 'same-seed');
      expect(a.fingerprint).toBe(b.fingerprint);
      expect(a.question.latex).toBe(b.question.latex);
    }
  });
});

describe('cross-checks between two different methods', () => {
  it('CPU scheduling: the event-driven generator and the unit-time simulation give the same waiting times', () => {
    const proc = fc.record({ a: fc.integer({ min: 0, max: 8 }), b: fc.integer({ min: 1, max: 7 }) });
    fc.assert(
      fc.property(
        fc.constantFrom<SchedData['kind']>('fcfs', 'sjf', 'srtf', 'rr'),
        fc.array(proc, { minLength: 2, maxLength: 5 }),
        fc.integer({ min: 1, max: 3 }),
        (kind, procs, q) => {
          const d: SchedData = { kind, procs, ...(kind === 'rr' ? { q } : {}) };
          const segs = schedule(d);
          const done = procs.map((_, i) => Math.max(...segs.filter((s) => s.p === i + 1).map((s) => s.e)));
          const waits = procs.map((p, i) => done[i] - p.a - p.b);
          expect(waits).toEqual(tickSchedule(d));
        },
      ),
      { numRuns: 400 },
    );
  });
  it('logic: XOR equals (A + B)·NOT(A·B) on every row; rows are in binary order, A first', () => {
    const A: LExpr = { op: 'var', v: 'A' };
    const B: LExpr = { op: 'var', v: 'B' };
    const xor: LExpr = { op: 'xor', l: A, r: B };
    const viaAndOr: LExpr = { op: 'and', l: { op: 'or', l: A, r: B }, r: { op: 'nand', l: A, r: B } };
    expect(rowsOf(2)).toEqual([
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ]);
    for (const [a, b] of rowsOf(2)) {
      const env = { A: a, B: b };
      expect(evalL(xor, env)).toBe(a ^ b);
      expect(evalL(viaAndOr, env)).toBe(a ^ b);
    }
  });
  it('finite automata: a run visits |w| + 1 states', () => {
    const delta = [
      [1, 0],
      [2, 0],
      [2, 2],
    ];
    expect(runStates(delta, 'aab')).toEqual([0, 1, 2, 2]);
    expect(runStates(delta, 'bab')).toEqual([0, 0, 1, 0]);
  });
  it('code tracing: the interpreter is bounded and computes a known sum', () => {
    const r = runProgram([
      { t: 'set', v: 's', e: 0 },
      { t: 'for', v: 'i', from: 1, to: 10, body: [{ t: 'set', v: 's', e: { op: '+', l: 's', r: 'i' } }] },
    ]);
    expect(r.env.s).toBe(55);
  });
  it('code text is escaped for TeX (no raw control characters reach KaTeX)', () => {
    expect(ttEscape('a_b {x} 5%')).toBe('a\\_b\\ \\{x\\}\\ 5\\%');
  });
});

describe('published Computer Science dataset 1.0.0', () => {
  const root = json('cs/manifest.json');
  it('root manifest: its own id and version, kind "domain", 9,000 records; mathematics roots unchanged', () => {
    expect(root).toMatchObject({ datasetId: 'algevia-cs', datasetVersion: '1.0.0', kind: 'domain', domain: 'cs' });
    expect(root.baseline).toBeUndefined();
    expect(root.categories.map((c: { id: string }) => c.id)).toEqual(CS_CATEGORIES.map((c) => c.id));
    expect(root.totals).toMatchObject({ target: 9000, count: 9000 });
    expect(json('manifest.json').totals.count).toBe(51000);
    expect(json('mathematics-ext/manifest.json').totals.count).toBe(10500);
  });
  it('every chunk matches its checksum; ids and fingerprints unique; manifests stamped by the verifier', () => {
    const ids = new Set<string>();
    const fps = new Set<string>();
    let n = 0;
    for (const c of root.categories) {
      const man = json(c.manifest);
      expect(man.validation.sympy).toMatch(/^passed \(/);
      expect(man.version).toBe('1.0.0');
      for (const f of man.files) {
        const buf = readFileSync(join(DATA, c.manifest, '..', f.path));
        expect(createHash('sha256').update(buf).digest('hex')).toBe(f.sha256);
        for (const e of JSON.parse(buf.toString('utf8')).exercises as Exercise[]) {
          expect(e.id).toMatch(new RegExp(`^${c.id}-L[1-5]-\\d{6}$`));
          ids.add(e.id);
          fps.add(`${e.category}|${e.fingerprint}`);
          n++;
        }
      }
    }
    expect(n).toBe(9000);
    expect(ids.size).toBe(9000);
    expect(fps.size).toBe(9000);
  });
});

describe('answer forms, records and strings', () => {
  it('{sequence}: one ordered row; a swapped order is not correct', () => {
    const e = one('CS05', 1, 'form-seq');
    const s = answerSpec(e) as AnswerSpec;
    const seq = (e.answer.value as { sequence: number[] }).sequence;
    expect(s.assessable).toBe(true);
    expect(s.parts.map((p) => [p.id, p.layout, p.cols])).toEqual([['sequence', 'vector', seq.length]]);
    expect(assess(s, { sequence: seq.map(String) }).outcome).toBe('correct');
    if (seq.length > 1 && seq[0] !== seq[1]) {
      const swapped = [seq[1], seq[0], ...seq.slice(2)];
      expect(assess(s, { sequence: swapped.map(String) }).outcome).not.toBe('correct');
    }
  });
  it('IPv4 answers are four octets', () => {
    for (const L of LEVELS.slice(1)) {
      const e = one('CS07', L, `ip-${L}`);
      const seq = (e.answer.value as { sequence: number[] }).sequence;
      expect(seq).toHaveLength(4);
      expect(seq.every((o) => o >= 0 && o <= 255)).toBe(true);
    }
  });
  it('a published CS exercise records dataset 1.0.0', () => {
    const e = one('CS01', 1, 'rec');
    expect(mathRef({ ...e, id: 'CS01-L1-000001' }, '2.1.0').datasetVersion).toBe('1.0.0');
  });
  it('every instruction and step label of the CS data exists in English and Arabic', () => {
    const keys = new Set<string>();
    for (const c of CS_CATEGORIES)
      for (const L of LEVELS)
        for (const e of generateBatch({ categoryId: c.id, difficulty: L, quantity: 4, seed: `keys-${L}` }).exercises) {
          keys.add(e.question.instructionKey);
          for (const s of e.solutionSteps) keys.add(`step.${s.k}`);
        }
    keys.add('nav.cs');
    keys.add('assess.part.sequence');
    for (const k of keys) {
      expect((STRINGS.en as Record<string, string>)[k], `en ${k}`).toBeTruthy();
      expect((STRINGS.ar as Record<string, string>)[k], `ar ${k}`).toBeTruthy();
    }
  });
});
