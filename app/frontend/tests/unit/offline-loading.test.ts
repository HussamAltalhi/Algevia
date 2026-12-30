// Release I (D-71): offline loading of dictionaries and how network failures are reported.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isNetworkFailure } from '../../src/data/io.ts';

describe('isNetworkFailure', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('recognises the fetch failures of Chromium, Firefox and Safari, also as text from a Web Worker', () => {
    vi.stubGlobal('navigator', { onLine: true });
    expect(isNetworkFailure(new TypeError('Failed to fetch'))).toBe(true);
    expect(isNetworkFailure(new TypeError('NetworkError when attempting to fetch resource.'))).toBe(true);
    expect(isNetworkFailure(new TypeError('Load failed'))).toBe(true);
    expect(isNetworkFailure('TypeError: Failed to fetch')).toBe(true);
    // a script of the app that did not arrive (Release AA, D-90), as the three browsers say it
    for (const text of [
      'Failed to fetch dynamically imported module: https://example.test/assets/registry-abc.js',
      'error loading dynamically imported module: https://example.test/assets/registry-abc.js',
      'Importing a module script failed.',
    ])
      expect(isNetworkFailure(new TypeError(text)), text).toBe(true);
  });

  it('any error counts when the browser reports that it is offline', () => {
    vi.stubGlobal('navigator', { onLine: false });
    expect(isNetworkFailure(new Error('HTTP 503'))).toBe(true);
  });

  it('other errors are not network failures while online', () => {
    vi.stubGlobal('navigator', { onLine: true });
    expect(isNetworkFailure(new Error('HTTP 404'))).toBe(false);
    expect(isNetworkFailure(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(false);
    expect(isNetworkFailure(new Error('SHA-256 mismatch'))).toBe(false);
  });
});

describe('resolveRef (Release AA, D-90)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });
  it('an exercise whose file did not arrive is not called missing, also where the browser believes to be online', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    vi.stubGlobal('location', { href: 'https://example.test/' });
    const { resolveRef } = await import('../../src/learning/record.ts');
    const ref = {
      source: 'corpus' as const,
      id: 'C04-L1-000001',
      category: 'C04',
      subcategory: 'x',
      difficulty: 1 as const,
      fingerprint: 'f',
      generatorVersion: '1',
    };
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await resolveRef(ref)).toEqual({ ex: null, reason: 'offline' });
    vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
    expect(await resolveRef(ref)).toEqual({ ex: null, reason: 'missing' });
  });
});

describe('loadDictionary', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('retries after a failed load instead of remembering the failure', async () => {
    let calls = 0;
    vi.stubGlobal('fetch', async () => {
      calls++;
      if (calls === 1) throw new TypeError('Failed to fetch');
      return new Response(JSON.stringify({ entries: [{ normalized: 'ab', clue: 'c', answer: 'ab' }] }));
    });
    const { loadDictionary } = await import('../../src/data/dictionaries.ts');
    await expect(loadDictionary('en')).rejects.toThrow('Failed to fetch');
    expect(await loadDictionary('en')).toHaveLength(1); // back online: loaded
    expect(await loadDictionary('en')).toHaveLength(1); // and now remembered
    expect(calls).toBe(2);
  });
});
