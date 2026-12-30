// Algevia 4.0 Release Z (G03, G04): bookmarks, the place where reading stopped, and learning paths that are begun.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readBookmarks, setBookmark } from '../../src/learn/bookmarks.ts';
import { openLessons, openPaths, pathRead } from '../../src/learn/reading.ts';
import { finishLesson, lessonRecords, openedLesson, readingAt, readLessonRecord } from '../../src/learn/records.ts';
import { readRef, REF_TYPES, refHref, refKey } from '../../src/learn/refs.ts';
import type { LearnIndex } from '../../src/learn/types.ts';
import { listItems, listSessions } from '../../src/learning/store.ts';
import { bookmarkItem } from './support/items.ts';

const T0 = Date.UTC(2026, 0, 5, 10);
const x = JSON.parse(
  readFileSync(fileURLToPath(new URL('../../public/data/learn/manifest.json', import.meta.url)), 'utf8'),
) as LearnIndex;
const records = async () => lessonRecords(await listItems('lesson'));

describe('bookmarks', () => {
  it('are set once per thing, newest first, and taken off again', async () => {
    const title = { en: 'A', ar: 'أ' };
    await setBookmark({ type: 'lesson', id: 'les-a', title }, true, T0);
    await setBookmark({ type: 'term', id: 'trm-a', title }, true, T0 + 2);
    await setBookmark({ type: 'lesson', id: 'les-a', title }, true, T0 + 1);
    const now = async () => [...readBookmarks(await listItems('bookmark')).keys()];
    expect(await now()).toEqual(['term:trm-a', 'lesson:les-a']);
    await setBookmark({ type: 'term', id: 'trm-a', title }, false);
    expect(await now()).toEqual(['lesson:les-a']);
  });
  it('ignore damaged items and items under another identifier', () => {
    const good = bookmarkItem('path', 'pth-a', T0);
    const list = [
      good,
      { ...good, id: 'bookmark:path:pth-b' },
      { ...good, data: null },
      { ...good, data: { type: 'x' } },
    ];
    expect([...readBookmarks(list).values()]).toEqual([{ ...(good.data as object), at: T0 }]);
  });
  it('a reference has a known type, a plain identifier and both titles', () => {
    const r = { type: 'concept', id: 'con-a', title: { en: 'A', ar: 'أ' } };
    expect(readRef({ ...r, more: 1 })).toEqual(r);
    for (const bad of [
      null,
      'x',
      { ...r, type: 'page' },
      { ...r, id: 'A b' },
      { ...r, id: 'x/../y' },
      { ...r, title: { en: 'A' } },
    ])
      expect(readRef(bad)).toBeNull();
    for (const type of REF_TYPES.filter((k) => k !== 'lab'))
      expect(refHref({ type, id: 'x-y' })).toMatch(/^#\/[a-z]+\?[a-z]=x-y$/);
    expect(refHref({ type: 'lab', id: 'not-here' })).toBeNull();
  });
  it('a reference to a laboratory may name a view and an example; anything else there is left out (D-90)', () => {
    const lab = { type: 'lab', id: 'digital-logic', title: { en: 'A', ar: 'أ' } };
    for (const part of ['karnaugh', 'karnaugh.3', 'k-map.12'])
      expect(readRef({ ...lab, part })).toEqual({ ...lab, part });
    for (const part of ['', 'x y', 'karnaugh.0', 'karnaugh.123', '../x', 'karnaugh&p=x', 7, null])
      expect(readRef({ ...lab, part })).toEqual(lab);
    expect(readRef({ ...lab, type: 'lesson', part: 'karnaugh' })).toEqual({ ...lab, type: 'lesson' });
    expect(refHref({ type: 'lab', id: 'digital-logic', part: 'karnaugh.3' })).toBe(
      '#/labs?l=digital-logic&p=karnaugh&x=3',
    );
    expect(refKey({ type: 'lab', id: 'digital-logic' })).toBe('lab:digital-logic'); // bookmarks made before keep their key
  });
});

describe('reading', () => {
  const path = x.paths.find((p) => p.lessons.length > 2)!;
  const [first, second] = path.lessons as [string, string];
  it('keeps the place and the path of a lesson; finishing keeps both, and nothing here is a result', async () => {
    await openedLesson(first, T0, path.id);
    await readingAt(first, 's2', T0 + 5);
    let r = (await records()).get(first)!;
    expect([r.place, r.path, r.lastAt]).toEqual([{ part: 's2', at: T0 + 5 }, { id: path.id, at: T0 }, T0 + 5]);
    await openedLesson(first, T0 + 9);
    r = (await records()).get(first)!;
    expect([r.place!.part, r.path!.id]).toEqual(['s2', path.id]); // opened from elsewhere: still a lesson of that path
    expect(openLessons(x, await records()).map((p) => p.entry.id)).toEqual([first]);
    // "Continue" opens it in that path, as long as the path still has it (D-90)
    expect(pathRead(x, await records(), first)).toBe(path.id);
    expect(pathRead(x, await records(), second)).toBeUndefined();
    const without = { ...x, paths: x.paths.map((p) => ({ ...p, lessons: p.lessons.filter((l) => l !== first) })) };
    expect(pathRead(without, await records(), first)).toBeUndefined();
    await finishLesson(first, 1, T0 + 10);
    expect(openLessons(x, await records())).toEqual([]);
    expect(await listSessions()).toEqual([]);
  });
  it('a path is begun with its first opened lesson, goes on with the first one left, and ends with the last', async () => {
    expect(openPaths(x, await records()).map((p) => [p.path.id, p.done, p.next.entry.id])).toEqual([
      [path.id, 1, second],
    ]);
    for (const l of path.lessons) await finishLesson(l, 1, T0 + 20);
    expect(openPaths(x, await records())).toEqual([]);
    expect(openPaths(x, new Map())).toEqual([]);
  });
  it('a damaged place or path is dropped, the record stays', () => {
    const r = { openedAt: T0, lastAt: T0, checks: {}, place: { part: 5, at: T0 }, path: { id: 'x' } };
    expect(readLessonRecord(r)).toEqual({ openedAt: T0, lastAt: T0, checks: {} });
  });
});
