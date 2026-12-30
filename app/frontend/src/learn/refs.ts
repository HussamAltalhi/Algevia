// Algevia 4.0 Release Z (G02, G03, D-89): a reference to educational content as a bookmark or a note keeps it: what it is, its
// permanent identifier, and its title in both languages, so that a list needs none of the content to show it.
import { labHref, labOf } from '../labs/registry.ts';
import type { Bi } from './types.ts';

export const REF_TYPES = ['lesson', 'path', 'concept', 'term', 'formula', 'lab'] as const;
export type RefType = (typeof REF_TYPES)[number];
export interface ContentRef {
  type: RefType;
  id: string;
  title: Bi;
}
/** The longest published title has 63 signs. */
const MAX_TITLE = 120;
/** Stored and imported values are untrusted: anything that is not a reference is null. */
export function readRef(x: unknown): ContentRef | null {
  const o = x as { type?: unknown; id?: unknown; title?: { en?: unknown; ar?: unknown } } | null;
  if (!o || typeof o !== 'object' || !(REF_TYPES as readonly unknown[]).includes(o.type)) return null;
  if (typeof o.id !== 'string' || !/^[a-z0-9][a-z0-9-]{1,59}$/.test(o.id)) return null;
  const { en, ar } = o.title ?? {};
  if (typeof en !== 'string' || typeof ar !== 'string' || !en || !ar) return null;
  return { type: o.type as RefType, id: o.id, title: { en: en.slice(0, MAX_TITLE), ar: ar.slice(0, MAX_TITLE) } };
}
export const refKey = (r: Pick<ContentRef, 'type' | 'id'>) => `${r.type}:${r.id}`;

const PAGE: Record<Exclude<RefType, 'lab'>, string> = {
  lesson: '#/learn?l=',
  path: '#/paths?p=',
  concept: '#/concepts?c=',
  term: '#/glossary?t=',
  formula: '#/formulas?f=',
};
/** Its page; null for a laboratory this version of the app does not have. */
export function refHref(r: Pick<ContentRef, 'type' | 'id'>): string | null {
  if (r.type !== 'lab') return PAGE[r.type] + r.id;
  const x = labOf(r.id);
  return x ? labHref(x) : null;
}
