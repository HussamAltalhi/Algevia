// AUD-007: mixed difficulty draws from every level of the verified corpus — unit level.
import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import fc from 'fast-check';
import { loadCategoryManifest, loadFromCorpus, mixedAllocation } from '../../src/data/corpus.ts';
import type { Exercise } from '../../src/core/types.ts';

const PUBLIC = resolve(import.meta.dirname, '../../public');

beforeAll(() => {
  // serve the published dataset from disk exactly as the browser would fetch it
  globalThis.fetch = (async (url: string) => {
    const rel = String(url).replace(/^.*?data\//, 'data/');
    const body = readFileSync(join(PUBLIC, rel), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body) } as Response;
  }) as typeof fetch;
});

const levelsOf = (xs: Exercise[]) => xs.reduce<Record<number, number>>((m, e) => ({ ...m, [e.difficulty]: (m[e.difficulty] ?? 0) + 1 }), {});
const hashIds = (xs: Exercise[]) => createHash('sha256').update(xs.map((e) => e.id).join(',')).digest('hex').slice(0, 16);

describe('AUD-007 mixed difficulty from the verified corpus', () => {
  it('a 50-exercise mixed batch contains every level, in proportion to the level quotas (10 seeds, 3 categories)', async () => {
    for (const cat of ['C04', 'C13', 'C07']) {
      const man = await loadCategoryManifest(cat);
      const total = man.levels.reduce((s, l) => s + l.count, 0);
      for (let k = 0; k < 10; k++) {
        const xs = await loadFromCorpus(cat, 'mixed', 50, `seed-${k}`);
        expect(xs).toHaveLength(50);
        expect(new Set(xs.map((e) => e.id)).size).toBe(50);
        const lv = levelsOf(xs);
        expect(Object.keys(lv).length, `${cat} seed-${k} levels ${JSON.stringify(lv)}`).toBeGreaterThanOrEqual(4);
        for (const l of man.levels) expect(Math.abs((lv[l.level] ?? 0) - (50 * l.count) / total), `${cat} L${l.level}`).toBeLessThan(1);
      }
    }
  });

  it('levels are interleaved, not grouped, and the batch is deterministic by seed', async () => {
    const a = await loadFromCorpus('C04', 'mixed', 50, 'same');
    const b = await loadFromCorpus('C04', 'mixed', 50, 'same');
    const c = await loadFromCorpus('C04', 'mixed', 50, 'other');
    expect(a.map((e) => e.id)).toEqual(b.map((e) => e.id));
    expect(a.map((e) => e.id)).not.toEqual(c.map((e) => e.id));
    const firstTen = new Set(a.slice(0, 10).map((e) => e.difficulty));
    expect(firstTen.size).toBeGreaterThanOrEqual(3);
  });

  it('asking for more than a category holds returns all of it, every level complete', async () => {
    const xs = await loadFromCorpus('C05', 'mixed', 2500, 'all'); // C05 publishes 2,000 (400 per level)
    expect(xs).toHaveLength(2000);
    expect(levelsOf(xs)).toEqual({ 1: 400, 2: 400, 3: 400, 4: 400, 5: 400 });
    const half = await loadFromCorpus('C05', 'mixed', 1000, 'half');
    expect(levelsOf(half)).toEqual({ 1: 200, 2: 200, 3: 200, 4: 200, 5: 200 });
  });

  it('allocation: exact total, within capacity, proportional when nothing is capped (property)', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 2000 }), { minLength: 1, maxLength: 5 }), fc.integer({ min: 0, max: 12000 }), (caps, q) => {
        const avail = new Map(caps.map((c, i) => [i + 1, c]));
        const total = caps.reduce((s, c) => s + c, 0);
        const alloc = mixedAllocation(avail, q);
        const sum = [...alloc.values()].reduce((s, n) => s + n, 0);
        expect(sum).toBe(Math.min(q, total));
        for (const [l, n] of alloc) expect(n).toBeLessThanOrEqual(avail.get(l)!);
        if (q <= total && caps.every((c) => (q * c) / total <= c))
          for (const [l, n] of alloc) expect(Math.abs(n - (q * avail.get(l)!) / total)).toBeLessThan(1 + 1e-9);
      }),
      { numRuns: 400 },
    );
  });

  it('a fixed level is unchanged: same exercises as before the fix for the same seed', async () => {
    const xs = await loadFromCorpus('C04', 3, 50, 'snapshot');
    expect(xs.every((e) => e.difficulty === 3)).toBe(true);
    expect(hashIds(xs)).toBe('d7523df324e4102c'); // recorded on the pre-fix code (7806273 lineage)
  });
});
