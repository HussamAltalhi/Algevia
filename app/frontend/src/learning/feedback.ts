// Algevia 3.0 Release H (D-63, D-70): the owner's personal feedback notebook.
//
// Notes are personal items of kind "feedback" in the device's results database (`algevia-results`, store `items`).
// The kind is deliberately NOT in the server's item kinds (`src/cloud/protocol.ts` ITEM_KINDS), so synchronisation
// never sends a note anywhere — a new category of private data is not uploaded just because sync is on (D-63). Nothing
// here creates an issue or contacts a service: the owner exports the notebook as JSON or Markdown and decides what to
// do with it.

import { deleteItem, listItems, putItem, type PersonalItem } from './store.ts';

export const FEEDBACK_KIND = 'feedback';
export const FEEDBACK_TYPES = ['bug', 'idea', 'content', 'other'] as const;
export type FeedbackType = (typeof FEEDBACK_TYPES)[number];
export const FEEDBACK_STATUSES = ['open', 'done'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];
/** Longest note text kept (characters). */
export const FEEDBACK_MAX_TEXT = 4000;
/** Longest area label kept (a page name such as "logic"). */
const MAX_AREA = 40;

export interface FeedbackNote {
  type: FeedbackType;
  /** The page the note is about (a route name), or '' for the whole app. */
  area: string;
  text: string;
  status: FeedbackStatus;
  createdAt: number;
}

export type FeedbackItem = PersonalItem<FeedbackNote>;

/** A clean note from anything stored (unknown fields dropped, text trimmed and capped); null when there is no text. */
export function normalizeNote(x: unknown, now = Date.now()): FeedbackNote | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  const text = typeof o.text === 'string' ? o.text.trim().slice(0, FEEDBACK_MAX_TEXT) : '';
  if (!text) return null;
  const type = (FEEDBACK_TYPES as readonly unknown[]).includes(o.type) ? (o.type as FeedbackType) : 'other';
  const status = o.status === 'done' ? 'done' : 'open';
  const area = typeof o.area === 'string' && /^[a-z-]*$/.test(o.area) ? o.area.slice(0, MAX_AREA) : '';
  const createdAt = typeof o.createdAt === 'number' && Number.isFinite(o.createdAt) ? o.createdAt : now;
  return { type, area, text, status, createdAt };
}

let seq = 0;
/** A new id: fixed-width time first so ids sort by creation, then a counter and a random part against collisions. */
export function newFeedbackId(now = Date.now()): string {
  seq = (seq + 1) % 1296;
  const rnd = Math.floor(Math.random() * 36 ** 4)
    .toString(36)
    .padStart(4, '0');
  return `${FEEDBACK_KIND}:${now.toString(36).padStart(9, '0')}-${seq.toString(36).padStart(2, '0')}${rnd}`;
}

/** Every valid note, newest first. */
export async function listFeedback(): Promise<FeedbackItem[]> {
  return sortNotes(
    (await listItems(FEEDBACK_KIND)).flatMap((i) => {
      const data = normalizeNote(i.data, i.updatedAt);
      return data ? [{ ...i, data }] : [];
    }),
  );
}

export const sortNotes = (l: FeedbackItem[]): FeedbackItem[] =>
  [...l].sort((a, b) => b.data.createdAt - a.data.createdAt || (a.id < b.id ? 1 : -1));

/** Saves a new note; returns it, or null when the text is empty. */
export async function addFeedback(
  note: Pick<FeedbackNote, 'type' | 'area' | 'text'>,
  now = Date.now(),
): Promise<FeedbackItem | null> {
  const data = normalizeNote({ ...note, status: 'open', createdAt: now }, now);
  if (!data) return null;
  const item: FeedbackItem = { id: newFeedbackId(now), kind: FEEDBACK_KIND, updatedAt: now, data };
  await putItem(item);
  return item;
}

export async function setFeedbackStatus(item: FeedbackItem, status: FeedbackStatus, now = Date.now()): Promise<void> {
  await putItem<FeedbackNote>({ ...item, updatedAt: now, data: { ...item.data, status } });
}

export const removeFeedback = (id: string) => deleteItem(id);

// ---------- export (download only; never transmitted)

export interface FeedbackExport {
  format: 'algevia-feedback';
  version: 1;
  exportedAt: string;
  notes: (FeedbackNote & { id: string })[];
}

export function feedbackJson(items: FeedbackItem[], now = Date.now()): FeedbackExport {
  return {
    format: 'algevia-feedback',
    version: 1,
    exportedAt: new Date(now).toISOString(),
    notes: sortNotes(items).map((i) => ({ id: i.id, ...i.data })),
  };
}

export interface MarkdownLabels {
  title: string;
  exported: string;
  open: string;
  done: string;
  type: (t: FeedbackType) => string;
  area: (a: string) => string;
  none: string;
}

/** Markdown in the reading language: open notes first, then done, each newest first. */
export function feedbackMarkdown(items: FeedbackItem[], L: MarkdownLabels, now = Date.now()): string {
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
  const sorted = sortNotes(items);
  const out = [`# ${L.title}`, '', `${L.exported}: ${day(now)} UTC`, ''];
  for (const status of FEEDBACK_STATUSES) {
    const group = sorted.filter((i) => i.data.status === status);
    out.push(`## ${status === 'open' ? L.open : L.done} (${group.length})`, '');
    if (!group.length) out.push(`_${L.none}_`, '');
    for (const { data } of group) {
      out.push(`### ${L.type(data.type)} · ${L.area(data.area)} · ${day(data.createdAt)} UTC`, '');
      // a note is plain text: quote every line so its own Markdown cannot change the document's structure
      out.push(...data.text.split(/\r?\n/).map((l) => `> ${l}`), '');
    }
  }
  return out.join('\n');
}
