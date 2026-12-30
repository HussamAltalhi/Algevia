// Release AA (D-90): the start page waits for neither the exercise generators nor the formula renderer. What only names a
// category reads the catalogue, titles are drawn without formulas, and the generators are loaded when an exercise is made
// or checked.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as catalog from '../../src/engines/catalog.ts';
import { generators } from '../../src/engines/load.ts';

const SRC = resolve('src');
const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.tsx?$/.test(f))
  .map((f) => join(SRC, f));
const name = (f: string) => relative(SRC, f).replaceAll('\\', '/');
const text = new Map(files.map((f) => [f, readFileSync(f, 'utf8')]));
const found = (f: string, pattern: RegExp) =>
  [...text.get(f)!.matchAll(pattern)].map((m) => m[1]).map((p) => (p.startsWith('.') ? resolve(dirname(f), p) : p));
/** Files a file needs before it runs, and files it loads later. */
const now = (f: string) => found(f, /^(?:(?:import|export)\s+(?!type\b)[^;]*?\sfrom|import)\s+'([^']+)'/gm);
const later = (f: string) => found(f, /\bimport\('([^']+)'\)/g);
const importers = (of: (f: string) => string[], target: string) =>
  files.filter((f) => of(f).includes(resolve(SRC, target))).map(name);
/** Everything a file needs before it runs. */
function needs(start: string): Set<string> {
  const seen = new Set<string>();
  const open = [resolve(SRC, start)];
  for (let f = open.pop(); f; f = open.pop()) {
    if (seen.has(f)) continue;
    seen.add(f);
    if (text.has(f)) open.push(...now(f));
  }
  return seen;
}

describe('the catalogue of the exercise categories', () => {
  it('agrees with the registry, which has a generator for each category', async () => {
    const registry: Record<string, unknown> = { ...(await generators()) };
    for (const [key, value] of Object.entries(catalog)) {
      if (typeof value === 'function') continue;
      if (!Array.isArray(value)) expect(registry[key], key).toEqual(value);
      else
        expect(
          (registry[key] as { engine: { id: string } }[]).map(({ engine, ...c }) => [engine.id, c]),
          key,
        ).toEqual((value as catalog.CatalogEntry[]).map((c) => [c.id, c]));
    }
    expect(catalog.ALL_CATEGORIES).toHaveLength(66);
  });

  it('is what pages read: the generators are loaded when they are needed', () => {
    expect(importers(now, 'engines/math/registry.ts')).toEqual(['data/importCheck.ts', 'workers/gen.worker.ts']);
    expect(importers(later, 'engines/math/registry.ts')).toEqual(['engines/load.ts']);
    expect(importers(now, 'data/importCheck.ts')).toEqual([]);
  });
});

describe('parts of the app that are loaded when they are shown', () => {
  // a file that does not arrive at the first try is asked for once more (D-90): with React's lazy alone the page would fail
  it('come through later()', () => {
    const alone = files.filter((f) => /\blazy\(|import\s*\{[^}]*\blazy\b[^}]*\}\s*from 'react'/.test(text.get(f)!));
    expect(alone.map(name)).toEqual(['ui/later.ts']);
    expect(files.filter((f) => /\blater\(/.test(text.get(f)!)).length).toBeGreaterThan(5);
  });
});

describe('the start page', () => {
  const home = ['App.tsx', 'ui/pages/Dashboard.tsx', ...files.map(name).filter((f) => f.startsWith('ui/home/'))];
  it.each(home)('%s needs neither the formula renderer nor the generators', (f) => {
    const all = [...needs(f)].map((x) => (text.has(x) ? name(x) : x));
    expect(all.length).toBeGreaterThan(1);
    expect(all.filter((x) => /^katex|^ui\/math\.tsx$|^engines\/math\/|^engines\/cs\//.test(x))).toEqual([]);
  });

  it('shows titles and names of concepts that never hold a formula or code', () => {
    const read = (f: string): Record<string, unknown> => JSON.parse(readFileSync(`public/data/learn/${f}`, 'utf8'));
    const texts: unknown[] = Object.values(read('names.json')).flatMap((d) =>
      (d as { concepts: string[][] }).concepts.flatMap((c) => c.slice(1)),
    );
    const titles = (value: unknown): void => {
      if (!value || typeof value !== 'object') return;
      if ('en' in value) texts.push(...Object.values(value));
      else Object.values(value).forEach(titles);
    };
    titles(read('manifest.json'));
    expect(texts.length).toBeGreaterThan(1300);
    expect(texts.filter((x) => typeof x !== 'string' || /[$`]/.test(x))).toEqual([]);
  });
});
