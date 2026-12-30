// Notes of My Workspace: Algevia 3.0 Release B (D-63), links since Release N (D-76), notebook since 4.0 Release Z (G02, D-89).
// A note is one personal item. A note written before Release Z reads and stays exactly as it was: one link in `link`, no
// tags, plain text; the new fields appear only when the owner uses them.
import { useMemo } from 'react';
import { ulid } from '../cloud/ulid.ts';
import { readRef, REF_TYPES, refKey, type ContentRef } from '../learn/refs.ts';
import { exerciseKey } from './review.ts';
import { changeItem, listItems, useItems, type PersonalItem } from './store.ts';
import { readMathRef, type MathRef } from './types.ts';

export const NOTE_KIND = 'note';
/** Limits that together keep a note under the 32 KiB of a synchronised item, whatever the script (tests/unit/notebook.test.ts). */
export const MAX_NAME = 80;
export const MAX_NOTE = 8000;
export const MAX_LINKS = 8;
export const MAX_TAGS = 10;
export const MAX_TAG = 24;

export type NoteLink =
  | { type: 'category'; id: string }
  | { type: 'session'; id: string; label: string }
  /** Release Y: `lang` = the language of a puzzle with words, `opts` = the options of a round of mental arithmetic;
   *  without them such a link would open another puzzle */
  | { type: 'puzzle'; kind: string; level: number; seed: string; lang?: 'ar' | 'en'; opts?: string }
  /** Release Z: a lesson, path, concept, term, formula, laboratory or tool */
  | ContentRef;
export interface Note {
  title: string;
  text: string;
  /** the exercise the note is about (optional) */
  ref?: MathRef;
  /** what the note refers to when that is one thing a version before Release Z can show too */
  link?: NoteLink;
  /** Release Z: everything it refers to, when `link` cannot say it */
  links?: NoteLink[];
  tags?: string[];
  pinned?: true;
  /** the text is formatted (notetext.ts); absent = plain text */
  md?: true;
  createdAt: number;
}
export type NoteItem = PersonalItem<Note>;

/** A link is read only in one of these shapes. */
export function cleanLink(l: unknown): NoteLink | undefined {
  if (!l || typeof l !== 'object') return undefined;
  const x = l as Record<string, unknown>;
  const str = (v: unknown, n: number) => (typeof v === 'string' && v.length > 0 && v.length <= n ? v : null);
  if (x.type === 'category' && str(x.id, 12)) return { type: 'category', id: x.id as string };
  if (x.type === 'session' && str(x.id, 40) && str(x.label, 120))
    return { type: 'session', id: x.id as string, label: x.label as string };
  if (
    x.type === 'puzzle' &&
    str(x.kind, 24) &&
    typeof x.level === 'number' &&
    Number.isInteger(x.level) &&
    x.level >= 1 &&
    x.level <= 5 &&
    typeof x.seed === 'string' &&
    /^[0-9A-Za-z_-]{1,24}$/.test(x.seed)
  )
    return {
      type: 'puzzle',
      kind: x.kind as string,
      level: x.level,
      seed: x.seed,
      ...(x.lang === 'ar' || x.lang === 'en' ? { lang: x.lang } : {}),
      ...(typeof x.opts === 'string' && /^[a-z]{1,4}-\d{1,3}-\d{1,3}$/.test(x.opts) ? { opts: x.opts } : {}),
    };
  return readRef(l) ?? undefined;
}
/** The same for links to the same thing. */
export const linkKey = (l: NoteLink): string =>
  l.type === 'category' || l.type === 'session'
    ? `${l.type}:${l.id}`
    : l.type === 'puzzle'
      ? ['puzzle', l.kind, l.level, l.seed, l.lang ?? '', l.opts ?? ''].join(':')
      : refKey(l);
/** What a link belongs to: every view and example of a laboratory belongs to the laboratory. */
export const thingKey = (l: NoteLink): string => (l.type === 'lab' ? refKey({ type: 'lab', id: l.id }) : linkKey(l));
export const linksOf = (n: Pick<Note, 'link' | 'links'>): NoteLink[] => n.links ?? (n.link ? [n.link] : []);
const cleanLinks = (list: readonly unknown[]): NoteLink[] =>
  [
    ...new Map(
      list
        .flatMap((l) => cleanLink(l) ?? [])
        .reverse()
        .map((l) => [linkKey(l), l]),
    ).values(),
  ]
    .reverse()
    .slice(0, MAX_LINKS);
const EARLIER = ['category', 'session', 'puzzle'];
const earlier = (l: NoteLink) => EARLIER.includes(l.type);
/** Links of a type that only a newer version knows. No page shows them, and saving the note keeps them. */
function newerLinks(x: unknown): NoteLink[] {
  const { link, links } = (x ?? {}) as { link?: unknown; links?: unknown };
  return (Array.isArray(links) ? links : [link]).filter((l): l is NoteLink => {
    const type = (l as { type?: unknown } | null | undefined)?.type;
    return typeof type === 'string' && ![...EARLIER, ...REF_TYPES].includes(type) && JSON.stringify(l).length <= 600;
  });
}

export function cleanTags(list: readonly unknown[]): string[] {
  const seen = new Set<string>();
  return list
    .flatMap((x) => {
      const tag =
        typeof x === 'string'
          ? x
              .replace(/[\s,،;؛#]+/g, ' ')
              .trim()
              .slice(0, MAX_TAG)
              .trim()
          : '';
      if (!tag || seen.has(tag.toLowerCase())) return [];
      seen.add(tag.toLowerCase());
      return [tag];
    })
    .slice(0, MAX_TAGS);
}
export const splitTags = (s: string): string[] => cleanTags(s.split(/[,،;؛\n]/));

export interface NoteInput {
  title: string;
  text: string;
  ref?: MathRef;
  /** absent: as stored */
  links?: readonly NoteLink[];
  tags?: readonly string[];
  pinned?: boolean;
  md?: boolean;
}
function build(n: NoteInput, prev: Note | undefined, createdAt: number, newer: NoteLink[] = []): Note {
  const links = [...cleanLinks(n.links ?? (prev ? linksOf(prev) : [])), ...newer].slice(0, MAX_LINKS);
  const tags = cleanTags(n.tags ?? prev?.tags ?? []);
  const ref = n.ref ?? prev?.ref;
  return {
    title: n.title.trim().slice(0, MAX_NAME),
    text: n.text.slice(0, MAX_NOTE),
    ...(ref ? { ref } : {}),
    ...(links.length === 1 && earlier(links[0]!) ? { link: links[0] } : links.length ? { links } : {}),
    ...(tags.length ? { tags } : {}),
    ...((n.pinned ?? prev?.pinned) ? { pinned: true } : {}),
    ...((n.md ?? prev?.md) ? { md: true } : {}),
    createdAt,
  };
}
/** Stored and imported values are untrusted: a complete note, or null. */
export function readNote(x: unknown): Note | null {
  const n = readStored(x);
  return n && (n.title || n.text.trim()) ? n : null;
}
function readStored(x: unknown): Note | undefined {
  const o = x as Record<string, unknown> | null | undefined;
  if (!o || typeof o !== 'object' || typeof o.title !== 'string' || typeof o.text !== 'string') return undefined;
  return build(
    {
      title: o.title,
      text: o.text,
      ref: readMathRef(o.ref) ?? undefined,
      links: cleanLinks(Array.isArray(o.links) ? o.links : [o.link]),
      tags: Array.isArray(o.tags) ? cleanTags(o.tags) : [],
      pinned: o.pinned === true,
      md: o.md === true,
    },
    undefined,
    typeof o.createdAt === 'number' && o.createdAt > 0 && Number.isFinite(o.createdAt) ? o.createdAt : 0,
  );
}

/** The notes as every page shows them. One that cannot be read is left out here and stays stored as it is. */
export const readNotes = (items: readonly PersonalItem[]): NoteItem[] =>
  items.flatMap((i) => {
    const data = readStored(i.data);
    return data ? [{ ...i, data }] : [];
  });
/** Null while loading. */
export function useNotes(): NoteItem[] | null {
  const items = useItems(NOTE_KIND);
  return useMemo(() => items && readNotes(items), [items]);
}

/** The stored note with these changes. */
const edited = (note: NoteInput, raw: unknown, now: number): Note => {
  const prev = readStored(raw);
  return build(note, prev, prev ? prev.createdAt : now, newerLinks(raw));
};
/** Throws when the note cannot be stored: the page still has the text. */
export async function saveNote(note: NoteInput, id?: string, now = Date.now()): Promise<string> {
  const key = id ?? `${NOTE_KIND}:${ulid(now)}`;
  await changeItem(key, NOTE_KIND, (raw) => edited(note, raw, now), { at: now, strict: true });
  return key;
}
/** What an editor can change: two notes with the same content differ only in their pin and dates. */
export const contentOf = (n: Note): string =>
  JSON.stringify([n.title, n.text, linksOf(n).map(linkKey), n.tags ?? [], !!n.md]);
/** Saves what was edited, from the note as it was when that began (`base`, its contentOf). When the note was changed or
 *  deleted elsewhere meanwhile, nothing is replaced: the text becomes a note of its own (`copy`). */
export async function saveEdited(
  note: NoteInput,
  id: string,
  base: string,
  now = Date.now(),
): Promise<{ id: string; copy: boolean }> {
  const saved = await changeItem(
    id,
    NOTE_KIND,
    (raw) => {
      const stored = readStored(raw);
      const mine = contentOf(build(note, stored, now));
      return stored && [base, mine].includes(contentOf(stored)) ? edited(note, raw, now) : undefined;
    },
    { at: now, strict: true },
  );
  return saved ? { id, copy: false } : { id: await saveNote(note, undefined, now), copy: true };
}
export const pinNote = (id: string, pinned: boolean, now = Date.now()): Promise<unknown> =>
  changeItem(
    id,
    NOTE_KIND,
    (raw) => {
      const n = readStored(raw);
      return n ? edited({ title: n.title, text: n.text, pinned }, raw, now) : undefined;
    },
    { at: now },
  );
/** The note about one exercise, if any (the newest when there are several). */
export async function noteFor(ref: MathRef): Promise<NoteItem | undefined> {
  const key = exerciseKey(ref);
  return readNotes(await listItems(NOTE_KIND))
    .filter((n) => n.data.ref && exerciseKey(n.data.ref) === key)
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];
}
/** Its place in the notebook. */
export const noteHref = (id: string) => `#/workspace?n=${encodeURIComponent(id.slice(NOTE_KIND.length + 1))}`;
export const noteAt = (value: string) => `${NOTE_KIND}:${value}`;
