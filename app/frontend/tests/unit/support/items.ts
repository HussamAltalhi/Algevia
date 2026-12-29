import type { PersonalItem } from '../../../src/learning/store.ts';
import type { RefType } from '../../../src/learn/refs.ts';

export const bookmarkItem = (type: RefType, id: string, updatedAt: number): PersonalItem => ({
  id: `bookmark:${type}:${id}`,
  kind: 'bookmark',
  updatedAt,
  data: { type, id, title: { en: `The ${id}`, ar: `الـ ${id}` } },
});
