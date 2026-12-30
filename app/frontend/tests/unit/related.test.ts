// Algevia 4.0 Release Z (G10): related topics follow from the curriculum, so every link is valid by construction.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ALL_CATEGORIES } from '../../src/engines/math/registry.ts';
import { LABS } from '../../src/labs/registry.ts';
import { allPlaces } from '../../src/learn/places.ts';
import { lessonsFor, relatedTo } from '../../src/learn/related.ts';
import type { DomainReference, LearnIndex, PubLesson } from '../../src/learn/types.ts';

const read = <T>(p: string) =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../../public/data/learn/${p}`, import.meta.url)), 'utf8')) as T;
const x = read<LearnIndex>('manifest.json');
const all = allPlaces(x);
const ids = (l: { entry: { id: string } }[]) => l.map((p) => p.entry.id);

describe('related topics', () => {
  it('a lesson builds on exactly the lessons that teach what its concepts require', () => {
    const concepts = new Map(x.domains.flatMap((d) => read<DomainReference>(`${d.id}/reference.json`).concepts).map((c) => [c.id, c])); // prettier-ignore
    for (const p of all) {
      const l = read<PubLesson>(`${p.domain.id}/${p.entry.id}.json`);
      const needs = l.teaches.flatMap((c) => concepts.get(c)!.requires).flatMap((c) => concepts.get(c)?.lesson ?? []);
      expect(new Set(ids(relatedTo(x, [l.id]).before)), l.id).toEqual(new Set(needs.filter((id) => id !== l.id)));
    }
  });
  it('"leads to" is "builds on" read backwards; nothing is named twice or names itself', () => {
    const before = new Map(all.map((p) => [p.entry.id, new Set(ids(relatedTo(x, [p.entry.id]).before))]));
    for (const { entry, domain } of all) {
      const see = read<PubLesson>(`${domain.id}/${entry.id}.json`).related;
      const r = relatedTo(x, [entry.id], see);
      expect(ids(r.after).sort()).toEqual(ids(all).filter((id) => before.get(id)!.has(entry.id)).sort()); // prettier-ignore
      const list = [...ids(r.before), ...ids(r.after), ...ids(r.see)];
      expect(new Set(list).size, entry.id).toBe(list.length);
      expect(list).not.toContain(entry.id);
      for (const s of see ?? []) expect(list, `${entry.id} → ${s}`).toContain(s);
    }
  });
  it('near lessons come first', () => {
    const r = relatedTo(x, ['les-sql-select']);
    const subject = all.find((p) => p.entry.id === 'les-sql-select')!.subject;
    const same = r.after.map((p) => p.subject === subject);
    expect(same.indexOf(false)).toBeGreaterThan(0);
    expect(same.lastIndexOf(true)).toBeLessThan(same.indexOf(false));
  });
  it('every exercise category has a lesson and at least one related topic; its exercises exist and are others', () => {
    const known = new Set(ALL_CATEGORIES.map((c) => c.id));
    for (const c of known) {
      const own = lessonsFor(x, c);
      expect(own.length, c).toBeGreaterThan(0);
      const r = relatedTo(x, own);
      expect(r.before.length + r.after.length, c).toBeGreaterThan(0);
      expect(r.exercises).not.toContain(c);
      for (const e of r.exercises) expect(known, `${c} → ${e}`).toContain(e);
    }
  });
  it('every laboratory and tool names existing lessons', () => {
    for (const l of LABS) for (const id of l.lessons) expect(ids(all), l.id).toContain(id);
    expect(relatedTo(x, ['les-not-there'])).toEqual({ before: [], after: [], see: [], exercises: [] });
  });
});
