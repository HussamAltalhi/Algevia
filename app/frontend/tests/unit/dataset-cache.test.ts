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
    const { cacheCategory, categoryCacheStatus, uncacheCategory, DATA_CACHE } = await corpus();
    expect(await categoryCacheStatus('C02')).toBe('none');
    await cacheCategory('C02');
    expect(await categoryCacheStatus('C02')).toBe('current');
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
    expect(await categoryCacheStatus('C02')).toBe('outdated');
    await cacheCategory('C02');
    expect(await categoryCacheStatus('C02')).toBe('current');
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
    expect(await categoryCacheStatus('C02')).toBe('outdated');

    await uncacheCategory('C02');
    expect(await categoryCacheStatus('C02')).toBe('none');
    expect(keys().some((k) => k.startsWith(ORIGIN + C02_DIR))).toBe(false);
    expect(keys()).toContain(`${ORIGIN}data/manifest.json`); // shared by the other downloaded categories
  });

  it('a download is checked file by file: a file that does not match the manifest aborts it', async () => {
    servePublicData((url) => (url.includes(C02_L3_1) ? stale() : undefined));
    const { cacheCategory, categoryCacheStatus } = await corpus();
    await expect(cacheCategory('C02')).rejects.toThrow(/does not match its manifest/);
    expect(await categoryCacheStatus('C02')).not.toBe('current');
  });
});
