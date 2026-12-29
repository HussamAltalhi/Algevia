// R-004: a corpus update must never be answered by an old cached file, and a chunk is used only if it is the exact file
// its manifest describes (SHA-256).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { installMemoryCaches, ORIGIN, PUBLIC, servePublicData } from '../helpers/publicData.ts';

const C02_DIR = 'data/mathematics/cramers-rule/';
const C02_L3_1 = `${C02_DIR}level-3/part-001.json`;
const stale = () => {
  // the same file after a corpus update: one answer differs
  const doc = JSON.parse(readFileSync(join(PUBLIC, C02_L3_1), 'utf8'));
  doc.exercises[0].answer.latex = '987654321';
  return JSON.stringify(doc);
};
// a fresh module per test: the loader keeps fetched files in memory
const corpus = async () => {
  vi.resetModules();
  return import('../../src/data/corpus.ts');
};

beforeEach(() => {
  installMemoryCaches();
});

describe('R-004 dataset versioning', () => {
  it('chunk URLs carry their content version; manifests are revalidated instead of taken from a cache', async () => {
    const log = servePublicData();
    const { loadFromCorpus } = await corpus();
    await loadFromCorpus('C02', 3, 5, 'r004');
    const chunks = log.filter((r) => /part-\d{3}\.json/.test(r.url));
    expect(chunks.length).toBeGreaterThan(0);
    for (const r of chunks) expect(r.url).toMatch(/part-\d{3}\.json\?v=[0-9a-f]{16}$/);
    const manifests = log.filter((r) => r.url.endsWith('manifest.json'));
    expect(manifests.length).toBeGreaterThan(0);
    for (const r of manifests) expect(r.cache).toBe('no-cache');
  });

  it('a chunk that does not match its manifest is refused, never shown', async () => {
    servePublicData((url) => (url.includes(C02_L3_1) ? stale() : undefined));
    const { loadById } = await corpus();
    await expect(loadById('C02-L3-000001')).rejects.toThrow(/does not match its manifest/);
  });

  it('a stale response for the versioned URL falls back to the unversioned file when that one matches', async () => {
    servePublicData((url) => (url.includes(`${C02_L3_1}?v=`) ? stale() : undefined));
    const { loadById } = await corpus();
    const ex = await loadById('C02-L3-000001');
    const published = JSON.parse(readFileSync(join(PUBLIC, C02_L3_1), 'utf8')).exercises[0];
    expect(ex).toEqual(published);
  });

  it('download status: none → current → outdated (older dataset in the cache) → current after update; remove clears every version', async () => {
    servePublicData();
    const stores = installMemoryCaches();
    const { cacheCategory, categoryStates, uncacheCategory, DATA_CACHE } = await corpus();
    const status = async () => (await categoryStates(['C02'])).C02.status;
    expect(await status()).toBe('none');
    await cacheCategory('C02');
    expect(await status()).toBe('current');
    const cache = stores.get(DATA_CACHE)!;
    const keys = () => [...cache.entries.keys()];
    const chunkKeys = keys().filter((k) => k.includes('/part-'));
    expect(chunkKeys.length).toBe(20);
    expect(chunkKeys.every((k) => /\?v=[0-9a-f]{16}$/.test(k))).toBe(true);
    expect(keys()).toContain(`${ORIGIN}data/manifest.json`);

    // simulate a download made for an earlier dataset version: one chunk under an old version, one unversioned
    // (downloaded before R-004), and an older manifest
    const move = (from: string, to: string) => {
      cache.entries.set(to, cache.entries.get(from)!);
      cache.entries.delete(from);
    };
    move(chunkKeys[0], chunkKeys[0].replace(/\?v=.*$/, '?v=0000000000000000'));
    move(chunkKeys[1], chunkKeys[1].replace(/\?v=.*$/, ''));
    expect(await status()).toBe('outdated');
    await cacheCategory('C02');
    expect(await status()).toBe('current');
    expect(
      keys()
        .filter((k) => k.startsWith(ORIGIN + C02_DIR))
        .every((k) => k.endsWith('manifest.json') || /\?v=[0-9a-f]{16}$/.test(k)),
    ).toBe(true);
    expect(keys().some((k) => k.includes('?v=0000000000000000'))).toBe(false);

    const man = `${ORIGIN}${C02_DIR}manifest.json`;
    const old = JSON.parse(new TextDecoder().decode(cache.entries.get(man)!.body));
    old.files[0].sha256 = 'f'.repeat(64);
    cache.entries.set(man, { body: new TextEncoder().encode(JSON.stringify(old)).buffer as ArrayBuffer, headers: [] });
    expect(await status()).toBe('outdated');

    await uncacheCategory('C02');
    expect(await status()).toBe('none');
    expect(keys().some((k) => k.startsWith(ORIGIN + C02_DIR))).toBe(false);
    expect(keys()).toContain(`${ORIGIN}data/manifest.json`); // shared by the other downloaded categories
  });

  it('an exercise of every dataset is found by its identifier (Computer Science was not until Release Z)', async () => {
    servePublicData();
    const { loadAllRoots, loadById, loadCategoryManifest } = await corpus();
    const roots = await loadAllRoots();
    expect(roots).toHaveLength(7);
    for (const r of roots) {
      const file = (await loadCategoryManifest(r.categories.at(-1)!.id)).files[0];
      for (const id of [file.firstId, file.lastId]) expect((await loadById(id))?.id).toBe(id);
    }
    expect(await loadById('CS01-L1-999999')).toBeNull();
    expect(await loadById('CSS1-L1-000001')).toBeNull();
  });

  it('G07: what is stored is known without asking for the manifests of the other categories', async () => {
    const log = servePublicData();
    const { cacheCategory, categoryStates } = await corpus();
    await cacheCategory('CS01');
    log.length = 0;
    const s = await categoryStates(['C02', 'CS01', 'CS17', 'nothing']);
    expect(Object.entries(s).map(([k, v]) => `${k} ${v.status}`)).toEqual(['C02 none', 'CS01 current', 'CS17 none', 'nothing none']); // prettier-ignore
    expect(s.CS01.stored).toBe(s.CS01.files);
    // that of CS01 is in memory since its download
    expect(log.filter((q) => /data\/[^/]+\/[^/]+\/manifest\.json/.test(q.url))).toEqual([]);
  });

  it('G07: a download can be stopped; it is then "part", never "outdated", and goes on where it stopped', async () => {
    const log = servePublicData();
    const { cacheCategory, categoryStates } = await corpus();
    const stop = new AbortController();
    await expect(cacheCategory('CS01', (done) => done === 2 && stop.abort(), stop.signal)).rejects.toThrow();
    expect((await categoryStates(['CS01'])).CS01).toMatchObject({ status: 'part', stored: 2 });
    log.length = 0;
    await cacheCategory('CS01');
    const { CS01 } = await categoryStates(['CS01']);
    expect(CS01.status).toBe('current');
    expect(log.filter((q) => q.url.includes('/part-'))).toHaveLength(CS01.files - 2);
  });

  it('G07: a dataset that is published while the app is open: the update is complete, and practice uses it', async () => {
    let version = '';
    const man = 'cs/binary-arithmetic/manifest.json';
    servePublicData((url) => {
      if (!url.endsWith(man) || !version) return undefined;
      return JSON.stringify({ ...JSON.parse(readFileSync(join(PUBLIC, 'data', man), 'utf8')), version });
    });
    const { cacheCategory, categoryStates, loadCategoryManifest } = await corpus();
    const status = async () => (await categoryStates(['CS01'])).CS01.status;
    await cacheCategory('CS01');
    expect(await status()).toBe('current');
    version = 'next';
    await cacheCategory('CS01');
    expect(await status()).toBe('current');
    expect((await loadCategoryManifest('CS01')).version).toBe('next');
  });

  it('G07: the size of the stored exercises counts every edition, and what an interrupted download left', async () => {
    servePublicData();
    const stores = installMemoryCaches();
    const { cacheCategory, storedExerciseBytes, DATA_CACHE } = await corpus();
    expect(await storedExerciseBytes()).toBe(0);
    await cacheCategory('CS01');
    const { entries } = stores.get(DATA_CACHE)!;
    const size = () => [...entries.values()].reduce((n, e) => n + e.body.byteLength, 0);
    expect(await storedExerciseBytes()).toBe(size());
    const [chunk] = [...entries.keys()].filter((k) => k.includes('/part-'));
    entries.set(chunk.replace(/\?v=.*/, '?v=0000000000000000'), entries.get(chunk)!);
    for (const k of entries.keys()) if (k.endsWith('manifest.json')) entries.delete(k);
    expect(await storedExerciseBytes()).toBe(size());
  });

  it('G07: how many lists belong to a domain is known without reading them', async () => {
    servePublicData();
    const { datasetsOf, loadAllRoots } = await corpus();
    const cs = (await loadAllRoots()).filter((r) => r.kind === 'domain').length;
    expect([datasetsOf('math'), datasetsOf('cs')]).toEqual([7 - cs, cs]);
  });

  it('G07: one downloaded category of an extension opens offline, although the baseline was never stored', async () => {
    servePublicData();
    const stores = installMemoryCaches();
    const online = await corpus();
    await online.cacheCategory('CS01');
    const kept = stores.get(online.DATA_CACHE)!;
    // offline, the service worker answers from the stored files only
    globalThis.fetch = (async (u: string) => {
      const hit = await kept.match(u);
      if (!hit) throw new TypeError('Failed to fetch');
      return hit;
    }) as typeof fetch;
    const { categoryStates, loadAllRoots, loadFromCorpus } = await corpus();
    expect((await loadAllRoots()).map((r) => r.kind)).toEqual(['domain']);
    expect(await loadFromCorpus('CS01', 'mixed', 20, 'x')).toHaveLength(20);
    expect((await categoryStates(['CS01'])).CS01.status).toBe('current');
    await expect(loadFromCorpus('C02', 1, 5, 'x')).rejects.toThrow('Failed to fetch');
    await expect(loadFromCorpus('CS17', 1, 5, 'x')).rejects.toThrow('Failed to fetch');
  });

  it('a download is checked file by file: a file that does not match the manifest aborts it', async () => {
    servePublicData((url) => (url.includes(C02_L3_1) ? stale() : undefined));
    const { cacheCategory, categoryStates } = await corpus();
    await expect(cacheCategory('C02')).rejects.toThrow(/does not match its manifest/);
    expect((await categoryStates(['C02'])).C02.status).not.toBe('current');
  });
});
