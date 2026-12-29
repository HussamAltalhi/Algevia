// Algevia 4.0 Release Z (G03, D-89): bookmarks of lessons, paths, concepts, terms, formulas, laboratories and tools, one
// personal item each. Favourite exercises are something else and stay where they are (settings/store.ts). A bookmark says
// "I want to find this again" and is evidence of nothing.
import { useSyncExternalStore } from 'react';
import { deleteItem, listItems, putItem, subscribeResults, type PersonalItem } from '../learning/store.ts';
import { readRef, refKey, type ContentRef } from './refs.ts';

export const BOOKMARK_KIND = 'bookmark';
export interface Bookmark extends ContentRef {
  /** when it was set */
  at: number;
}
/** By reference (refs.ts refKey), newest first. */
export type Bookmarks = ReadonlyMap<string, Bookmark>;
const itemId = (r: Pick<ContentRef, 'type' | 'id'>) => `${BOOKMARK_KIND}:${refKey(r)}`;

export function readBookmarks(items: readonly PersonalItem[]): Bookmarks {
  const all = items.flatMap((i): Bookmark[] => {
    const r = readRef(i.data);
    return r && i.id === itemId(r) ? [{ ...r, at: i.updatedAt }] : [];
  });
  return new Map(all.sort((a, b) => b.at - a.at).map((b) => [refKey(b), b]));
}
export const setBookmark = ({ type, id, title }: ContentRef, on: boolean, now = Date.now()): Promise<unknown> =>
  on
    ? putItem<ContentRef>({
        id: itemId({ type, id }),
        kind: BOOKMARK_KIND,
        updatedAt: now,
        data: { type, id, title: { en: title.en, ar: title.ar } },
      })
    : deleteItem(itemId({ type, id }));

// One list for all bookmark buttons of a page: the glossary alone has hundreds of them.
let known: Bookmarks | null = null;
let stop: (() => void) | null = null;
const readers = new Set<() => void>();
const load = () =>
  void listItems(BOOKMARK_KIND).then((l) => {
    known = readBookmarks(l);
    readers.forEach((f) => f());
  });
function subscribe(f: () => void): () => void {
  readers.add(f);
  if (!stop) {
    stop = subscribeResults(load);
    load();
  }
  return () => {
    readers.delete(f);
    if (readers.size) return;
    stop?.();
    stop = null;
  };
}
/** Null while loading. */
export const useBookmarks = (): Bookmarks | null => useSyncExternalStore(subscribe, () => known);
