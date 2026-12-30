// AUD-012: imported exercises are re-checked against a trusted copy (published corpus or regeneration from their
// seed) before they are shown; tampered answers, steps or verification claims are rejected.
import { beforeAll, describe, expect, it } from 'vitest';
import { servePublicData } from '../helpers/publicData.ts';
import { loadById, loadFromCorpus } from '../../src/data/corpus.ts';
import { exportBatch, importBatch, withoutImportMark } from '../../src/data/io.ts';
import { reverifyImported, withCurrentVersions } from '../../src/data/importCheck.ts';
import { generateBatch } from '../../src/engines/math/registry.ts';
import type { Exercise } from '../../src/core/types.ts';

beforeAll(() => {
  servePublicData(); // the published dataset, served from disk as the static site serves it
});
const offline = async () => {
  throw new Error('offline');
};
const clone = <T>(x: T): T => structuredClone(x);

let corpus: Exercise[];
let generated: Exercise[];
beforeAll(async () => {
  corpus = [
    ...(await loadFromCorpus('C02', 3, 3, 'aud012')),
    ...(await loadFromCorpus('C13', 5, 2, 'aud012')),
    ...(await loadFromCorpus('C04', 1, 2, 'aud012')),
  ];
  generated = generateBatch({
    categoryId: 'C07',
    difficulty: 'mixed',
    quantity: 3,
    seed: 'aud012',
    idPrefix: 'G-',
  }).exercises;
});

describe('AUD-012 re-verification of imported exercises', () => {
  it('accepts untouched published exercises as identical to the corpus', async () => {
    const r = await reverifyImported(clone(corpus));
    expect(r.rejected).toEqual([]);
    expect(r.accepted.map((e) => e.provenance.importCheck)).toEqual(corpus.map(() => 'corpus'));
  });

  it('knows Computer Science exercises like the others (Release Z: they were refused as unknown)', async () => {
    const published = [
      ...(await loadFromCorpus('CS01', 2, 2, 'z')),
      ...(await loadFromCorpus('CS12', 1, 1, 'z')),
      ...(await loadFromCorpus('CS29', 3, 1, 'z')),
    ];
    const made = generateBatch({ categoryId: 'CS04', difficulty: 2, quantity: 2, seed: 'z', idPrefix: 'G-' }).exercises;
    const r = await reverifyImported(clone([...published, ...made]));
    expect(r.rejected).toEqual([]);
    expect(r.accepted.map((e) => e.provenance.importCheck)).toEqual([...published.map(() => 'corpus'), ...made.map(() => 'regenerated')]); // prettier-ignore
    const edited = clone(published);
    edited[0].answer.latex = '987654321';
    expect((await reverifyImported(edited)).rejected).toMatchObject([{ index: 0, reason: 'modified' }]);
  });

  it('accepts untouched generated exercises as identical to their regeneration', async () => {
    const r = await reverifyImported(clone(generated));
    expect(r.rejected).toEqual([]);
    expect(r.accepted.every((e) => e.provenance.importCheck === 'regenerated')).toBe(true);
  });

  const tamper: [string, (e: Exercise) => void][] = [
    [
      'the displayed answer text (the audit case: 987654321)',
      (e) => {
        e.answer.latex = '987654321';
        e.answer.plainText = '987654321';
      },
    ],
    [
      'the answer value',
      (e) => {
        (e.answer.value as Record<string, unknown>)[Object.keys(e.answer.value as object)[0]] = 987654321;
      },
    ],
    [
      'a solution step',
      (e) => {
        e.solutionSteps[e.solutionSteps.length - 1] = { ...e.solutionSteps.at(-1)!, tex: 'x = 987654321' };
      },
    ],
    [
      'the question',
      (e) => {
        e.question.latex = e.question.latex.replace(/\d/, (d) => (d === '9' ? '8' : '9'));
      },
    ],
    [
      'a forged verification claim',
      (e) => {
        e.verification = { passed: true, checks: ['trust_me'], verifier: 'forged' };
      },
    ],
  ];
  for (const [what, edit] of tamper) {
    it(`rejects a published exercise whose ${what} was edited`, async () => {
      const list = clone(corpus);
      edit(list[1]);
      const r = await reverifyImported(list);
      expect(r.rejected).toEqual([
        { index: 1, id: list[1].id, reason: 'modified', current: expect.objectContaining({ id: list[1].id }) },
      ]);
      expect(withoutImportMark(r.rejected[0].current!)).toEqual(corpus[1]); // R-011: offered from the published copy
    });
    it(`rejects a generated exercise whose ${what} was edited`, async () => {
      const list = clone(generated);
      edit(list[2]);
      const r = await reverifyImported(list);
      expect(r.rejected).toEqual([
        { index: 2, id: list[2].id, reason: 'regeneration', current: expect.objectContaining({ id: list[2].id }) },
      ]);
      expect(withoutImportMark(r.rejected[0].current!)).toEqual(withoutImportMark(generated[2])); // R-011: regenerated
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

// R-011: a file exported before a corpus rebuild or a generator update no longer matches the trusted copy and is
// refused (AUD-012). The current version of each refused exercise is offered instead — always the trusted copy
// (published record, or regeneration from the seed), never the file's own content.
describe('R-011 current version of exercises refused on import', () => {
  let c01: Exercise[];
  beforeAll(async () => {
    c01 = await loadFromCorpus('C01-A', 2, 3, 'r011');
  });
  /** As exported before R-008: the older generator version, and the worked solution without its first step. */
  const beforeRebuild = (e: Exercise): Exercise => ({
    ...clone(e),
    generatorVersion: '2.0.0',
    solutionSteps: clone(e.solutionSteps).slice(1),
  });

  it('offers the published record for a published exercise exported from an older dataset version', async () => {
    const list = clone(c01);
    list[1] = beforeRebuild(list[1]);
    const r = await reverifyImported(list);
    expect(r.rejected).toHaveLength(1);
    expect(r.rejected[0]).toMatchObject({ index: 1, id: c01[1].id, reason: 'modified' });
    const current = r.rejected[0].current!;
    expect(current.provenance.importCheck).toBe('current');
    expect(withoutImportMark(current)).toEqual(await loadById(c01[1].id)); // the trusted copy, not the file's
  });

  it('offers the regenerated exercise for a generated exercise made by an older generator version', async () => {
    const list = clone(generated);
    // an older generator gave a different exercise for the same seed, so its fingerprint (and id) differed too
    list[0] = { ...list[0], id: list[0].id.replace(/[0-9A-F]{10}$/, '0123456789'), generatorVersion: '0.9.0' };
    const r = await reverifyImported(list);
    expect(r.rejected).toEqual([expect.objectContaining({ index: 0, reason: 'regeneration' })]);
    const current = r.rejected[0].current!;
    expect(current.provenance.importCheck).toBe('current');
    expect(withoutImportMark(current)).toEqual(withoutImportMark(generated[0])); // id re-derived from the fingerprint
  });

  it('builds the batch in file order with the current versions in place of the refused records', async () => {
    const list = [...clone(c01), ...clone(generated)];
    list[0] = beforeRebuild(list[0]);
    list[2].answer.latex = '987654321'; // an edited record is replaced by the trusted copy as well
    const r = await reverifyImported(list);
    expect(r.rejected.map((x) => x.index)).toEqual([0, 2]);
    const batch = withCurrentVersions(r)!;
    expect(batch.map((e) => e.id)).toEqual([...c01, ...generated].map((e) => e.id));
    expect(batch.map((e) => e.provenance.importCheck)).toEqual([
      'current',
      'corpus',
      'current',
      'regenerated',
      'regenerated',
      'regenerated',
    ]);
    expect(batch[2].answer.latex).toBe(c01[2].answer.latex);
  });

  it('keeps one copy when the file holds an exercise both as exported before and after the update', async () => {
    const list = [beforeRebuild(c01[0]), clone(c01[0]), clone(c01[1])];
    const batch = withCurrentVersions(await reverifyImported(list))!;
    expect(batch.map((e) => e.id)).toEqual([c01[0].id, c01[1].id]);
  });

  it('offers nothing when a refused record has no trusted counterpart', async () => {
    const unknown = clone(c01);
    unknown[0] = beforeRebuild(unknown[0]);
    unknown[1] = { ...unknown[1], id: 'C01-A-L2-999999' };
    const r1 = await reverifyImported(unknown);
    expect(r1.rejected.find((x) => x.reason === 'unknown')?.current).toBeUndefined();
    expect(withCurrentVersions(r1)).toBeNull();

    const relabelled = clone(c01); // the id names another level than the record: not an older version, a forged one
    relabelled[0] = { ...relabelled[0], difficulty: 3 };
    const r2 = await reverifyImported(relabelled);
    expect(r2.rejected[0]).toMatchObject({ index: 0, reason: 'modified' });
    expect(r2.rejected[0].current).toBeUndefined();
    expect(withCurrentVersions(r2)).toBeNull();

    const offlineBad = clone(c01); // offline, a record the verifier refuses has no published copy to offer
    (offlineBad[0].answer.value as Record<string, unknown>)[Object.keys(offlineBad[0].answer.value as object)[0]] =
      987654321;
    const r3 = await reverifyImported(offlineBad, offline);
    expect(r3.rejected[0]).toMatchObject({ reason: 'verifier' });
    expect(withCurrentVersions(r3)).toBeNull();
  });

  it('a file with nothing refused is returned unchanged', async () => {
    const r = await reverifyImported(clone(c01));
    expect(withCurrentVersions(r)).toEqual(r.accepted);
  });
});
