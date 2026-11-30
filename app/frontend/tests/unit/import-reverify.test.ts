// AUD-012: imported exercises are re-checked against a trusted copy (published corpus or regeneration from their
// seed) before they are shown; tampered answers, steps or verification claims are rejected.
import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadById, loadFromCorpus } from '../../src/data/corpus.ts';
import { exportBatch, importBatch } from '../../src/data/io.ts';
import { reverifyImported } from '../../src/data/importCheck.ts';
import { generateBatch } from '../../src/engines/math/registry.ts';
import type { Exercise } from '../../src/core/types.ts';

const PUBLIC = resolve(import.meta.dirname, '../../public');
beforeAll(() => {
  globalThis.fetch = (async (url: string) => {
    const body = readFileSync(join(PUBLIC, String(url).replace(/^.*?data\//, 'data/')), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body) } as Response;
  }) as typeof fetch;
});
const offline = async () => {
  throw new Error('offline');
};
const clone = <T>(x: T): T => structuredClone(x);

let corpus: Exercise[];
let generated: Exercise[];
beforeAll(async () => {
  corpus = [...(await loadFromCorpus('C02', 3, 3, 'aud012')), ...(await loadFromCorpus('C13', 5, 2, 'aud012')), ...(await loadFromCorpus('C04', 1, 2, 'aud012'))];
  generated = generateBatch({ categoryId: 'C07', difficulty: 'mixed', quantity: 3, seed: 'aud012', idPrefix: 'G-' }).exercises;
});

describe('AUD-012 re-verification of imported exercises', () => {
  it('accepts untouched published exercises as identical to the corpus', async () => {
    const r = await reverifyImported(clone(corpus));
    expect(r.rejected).toEqual([]);
    expect(r.accepted.map((e) => e.provenance.importCheck)).toEqual(corpus.map(() => 'corpus'));
  });

  it('accepts untouched generated exercises as identical to their regeneration', async () => {
    const r = await reverifyImported(clone(generated));
    expect(r.rejected).toEqual([]);
    expect(r.accepted.every((e) => e.provenance.importCheck === 'regenerated')).toBe(true);
  });

  const tamper: [string, (e: Exercise) => void][] = [
    ['the displayed answer text (the audit case: 987654321)', (e) => { e.answer.latex = '987654321'; e.answer.plainText = '987654321'; }],
    ['the answer value', (e) => { (e.answer.value as Record<string, unknown>)[Object.keys(e.answer.value as object)[0]] = 987654321; }],
    ['a solution step', (e) => { e.solutionSteps[e.solutionSteps.length - 1] = { ...e.solutionSteps.at(-1)!, tex: 'x = 987654321' }; }],
    ['the question', (e) => { e.question.latex = e.question.latex.replace(/\d/, (d) => (d === '9' ? '8' : '9')); }],
    ['a forged verification claim', (e) => { e.verification = { passed: true, checks: ['trust_me'], verifier: 'forged' }; }],
  ];
  for (const [what, edit] of tamper) {
    it(`rejects a published exercise whose ${what} was edited`, async () => {
      const list = clone(corpus);
      edit(list[1]);
      const r = await reverifyImported(list);
      expect(r.rejected).toEqual([{ index: 1, id: list[1].id, reason: 'modified' }]);
    });
    it(`rejects a generated exercise whose ${what} was edited`, async () => {
      const list = clone(generated);
      edit(list[2]);
      const r = await reverifyImported(list);
      expect(r.rejected).toEqual([{ index: 2, id: list[2].id, reason: 'regeneration' }]);
    });
  }

  it('rejects a corpus-style id that is not published', async () => {
    const list = clone(corpus);
    list[0] = { ...list[0], id: 'C02-L3-999999' };
    const r = await reverifyImported(list);
    expect(r.rejected[0]).toMatchObject({ index: 0, reason: 'unknown' });
  });

  it('compares content, not JSON key order', async () => {
    const reordered = clone(corpus).map((e) => Object.fromEntries(Object.entries(e).reverse()) as unknown as Exercise);
    expect((await reverifyImported(reordered)).rejected).toEqual([]);
  });

  it('offline (published copy unavailable): re-runs the independent verifier, replaces the verification claim and flags the record', async () => {
    const list = clone(corpus);
    list[0].verification = { passed: true, checks: ['trust_me'], verifier: 'forged' };
    const r = await reverifyImported(list, offline);
    expect(r.rejected).toEqual([]);
    expect(r.accepted.every((e) => e.provenance.importCheck === 'verifier')).toBe(true);
    expect(r.accepted[0].verification.verifier).not.toBe('forged');
    expect(r.accepted[0].verification.passed).toBe(true);
    const bad = clone(corpus);
    (bad[0].answer.value as Record<string, unknown>)[Object.keys(bad[0].answer.value as object)[0]] = 987654321;
    expect((await reverifyImported(bad, offline)).rejected).toEqual([{ index: 0, id: bad[0].id, reason: 'verifier' }]);
  });

  it('offline, the published data is tried once per category, not once per record', async () => {
    let calls = 0;
    const counting = async () => {
      calls++;
      throw new Error('offline');
    };
    const r = await reverifyImported(clone(corpus), counting);
    expect(r.rejected).toEqual([]);
    expect(calls).toBe(new Set(corpus.map((e) => e.category)).size);
  });

  it('export drops the import marker, so an imported batch can be exported and imported again', async () => {
    const { accepted } = await reverifyImported(clone(corpus));
    const text = exportBatch(accepted);
    expect(text).not.toContain('importCheck');
    const again = await reverifyImported(importBatch(text));
    expect(again.rejected).toEqual([]);
    expect(await loadById(corpus[0].id)).toEqual(corpus[0]); // the published data itself is untouched
  });
});
