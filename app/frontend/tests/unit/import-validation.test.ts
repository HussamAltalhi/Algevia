// AUD-008: a batch file is only accepted when every field the views read is present and well-typed — unit level.
import { macroIn } from '../../src/core/tex.ts';
import { renderTex } from '../../src/ui/math.tsx';
import { beforeAll, describe, expect, it } from 'vitest';
import { servePublicData } from '../helpers/publicData.ts';
import { loadFromCorpus } from '../../src/data/corpus.ts';
import { exportBatch, importBatch } from '../../src/data/io.ts';
import { CATEGORIES, generateBatch } from '../../src/engines/math/registry.ts';
import type { Exercise } from '../../src/core/types.ts';

beforeAll(() => {
  servePublicData(); // the published dataset, served from disk as the static site serves it
});

describe('AUD-008 batch import validation', () => {
  let good: Exercise[];
  beforeAll(async () => {
    good = (await loadFromCorpus('C02', 3, 3, 'import')).concat(await loadFromCorpus('C12', 5, 2, 'import'));
  });
  const file = (exercises: unknown[]) =>
    JSON.stringify({ format: 'algevia-batch', schemaVersion: '2.0', exported: '2026-11-30T00:00:00Z', exercises });

  it('round-trips real exercises (export then import)', () => {
    expect(importBatch(exportBatch(good))).toEqual(good);
  });

  it('round-trips freshly generated exercises of every category (G- ids)', () => {
    for (const c of CATEGORIES) {
      const { exercises } = generateBatch({
        categoryId: c.id,
        difficulty: 'mixed',
        quantity: 3,
        seed: 'roundtrip',
        idPrefix: 'G-',
      });
      expect(exercises.length, c.id).toBeGreaterThan(0);
      expect(importBatch(exportBatch(exercises)), c.id).toEqual(exercises);
    }
  });

  const drop = (path: string) => (e: Record<string, unknown>) => {
    const x = structuredClone(e) as Record<string, unknown>;
    const parts = path.split('.');
    let o = x as Record<string, unknown>;
    for (const p of parts.slice(0, -1)) o = o[p] as Record<string, unknown>;
    delete o[parts.at(-1)!];
    return x;
  };
  const set = (path: string, v: unknown) => (e: Record<string, unknown>) => {
    const x = structuredClone(e) as Record<string, unknown>;
    const parts = path.split('.');
    let o = x as Record<string, unknown>;
    for (const p of parts.slice(0, -1)) o = o[p] as Record<string, unknown>;
    o[parts.at(-1)!] = v;
    return x;
  };
  const CASES: [string, (e: Record<string, unknown>) => Record<string, unknown>][] = [
    ['no verification (the audit file that blanked the app)', drop('verification')],
    ['verification.passed not boolean', set('verification.passed', 'yes')],
    ['verification.checks not a string list', set('verification.checks', [1, 2])],
    ['no provenance', drop('provenance')],
    ['provenance.source unknown', set('provenance.source', 'web')],
    ['unknown handwriting intensity', set('handwritingIntensity', 'huge')],
    ['no instruction key', drop('question.instructionKey')],
    ['no subcategory', drop('subcategory')],
    ['no seed', drop('seed')],
    ['no fingerprint', drop('fingerprint')],
    [
      'step parameter of the wrong type',
      (e) => set('solutionSteps', [{ k: 'result', p: { x: { y: 1 } }, tex: 'x' }])(e),
    ],
    ['id with markup', set('id', '<img src=x onerror=alert(1)>')],
  ];
  for (const [name, mutate] of CASES)
    it(`rejects a record with ${name}`, () => {
      const ex = [good[0], mutate(good[1] as unknown as Record<string, unknown>), good[2]];
      expect(() => importBatch(file(ex))).toThrow(/exercise #2/);
    });
});

describe('formulas from a file (Release W)', () => {
  const bomb = `\\def\\a{${'x'.repeat(400)}}\\def\\b{${'\\a'.repeat(200)}}${'\\b'.repeat(2)}`;
  it('macro definitions are shown as text instead of being expanded, whichever command defines them', () => {
    for (const tex of [
      bomb,
      '\\gdef\\a{<b>}\\a',
      '\\newcommand{\\a}{x}\\a',
      '\\renewcommand*{\\a}{x}',
      '\\let\\a=b',
      '\\global\\def\\a{x}',
      '\\def\\arraystretch{\\def\\a{x}}',
      '{\\def\\arraystretch{1.5}\\def\\a{x}\\a}',
    ]) {
      const html = renderTex(tex);
      expect(html, tex).toContain('katex-error');
      expect(html.length).toBeLessThan(tex.length * 2 + 200);
      expect(html).not.toContain('<b>');
    }
  });
  it('the row spacing of the published formulas is still set', () => {
    const tex = '{\\def\\arraystretch{1.5}\\begin{bmatrix}\\frac{1}{2}\\\\1\\end{bmatrix}}';
    expect(macroIn(tex)).toBeNull();
    expect(renderTex(tex)).not.toContain('katex-error');
  });
});
