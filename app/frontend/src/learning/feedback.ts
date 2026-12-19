// Algevia 3.0 Release H (D-63, D-70): the owner's personal feedback notebook.
//
// Notes are personal items of kind "feedback" in the device's results database (`algevia-results`, store `items`).
// The kind is deliberately NOT in the server's item kinds (`src/cloud/protocol.ts` ITEM_KINDS), so synchronisation
// never sends a note anywhere — a new category of private data is not uploaded just because sync is on (D-63). Nothing
// here creates an issue or contacts a service: the owner exports the notebook as JSON or Markdown and decides what to
// do with it.

import { deleteItem, listItems, putItem, type PersonalItem } from './store.ts';

export const FEEDBACK_KIND = 'feedback';
// Release M (D-75): the categories of the 3.0 brief (bug, usability, mathematics, puzzle, performance, printing,
// feature request) beside the two earlier ones kept for stored notes ("content", "other"); "idea" is shown as
// "Feature request". Stored values never change meaning.
export const FEEDBACK_TYPES = [
  'bug',
  'usability',
  'mathematics',
  'puzzle',
  'performance',
  'printing',
  'idea',
  'content',
  'other',
] as const;
export type FeedbackType = (typeof FEEDBACK_TYPES)[number];
/** Open, in progress, resolved ("done", as stored since Release H) and deferred. */
export const FEEDBACK_STATUSES = ['open', 'in_progress', 'done', 'deferred'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];
export const FEEDBACK_PRIORITIES = ['high', 'normal', 'low'] as const;
export type FeedbackPriority = (typeof FEEDBACK_PRIORITIES)[number];
/** Longest note text kept (characters). */
export const FEEDBACK_MAX_TEXT = 4000;
/** Longest title kept (characters). */
export const FEEDBACK_MAX_TITLE = 120;
/** Longest area label kept (a page name such as "logic"). */
const MAX_AREA = 40;

export interface FeedbackNote {
  type: FeedbackType;
  /** The page the note is about (a route name), or '' for the whole app. */
  area: string;
  /** Short title ('' when none: notes from before Release M have none). */
  title: string;
  text: string;
  status: FeedbackStatus;
  priority: FeedbackPriority;
  createdAt: number;
  /** When the title, text, type, page or priority was last edited (absent: never edited). */
  editedAt?: number;
}

export type FeedbackItem = PersonalItem<FeedbackNote>;

/** A clean note from anything stored (unknown fields dropped, text trimmed and capped); null when there is no text. */
export function normalizeNote(x: unknown, now = Date.now()): FeedbackNote | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  const text = typeof o.text === 'string' ? o.text.trim().slice(0, FEEDBACK_MAX_TEXT) : '';
  if (!text) return null;
  const type = (FEEDBACK_TYPES as readonly unknown[]).includes(o.type) ? (o.type as FeedbackType) : 'other';
  const status = (FEEDBACK_STATUSES as readonly unknown[]).includes(o.status) ? (o.status as FeedbackStatus) : 'open';
  const priority = (FEEDBACK_PRIORITIES as readonly unknown[]).includes(o.priority)
    ? (o.priority as FeedbackPriority)
    : 'normal';
  const area = typeof o.area === 'string' && /^[a-z-]*$/.test(o.area) ? o.area.slice(0, MAX_AREA) : '';
  const title = typeof o.title === 'string' ? o.title.replace(/\s+/g, ' ').trim().slice(0, FEEDBACK_MAX_TITLE) : '';
  const createdAt = typeof o.createdAt === 'number' && Number.isFinite(o.createdAt) ? o.createdAt : now;
  const note: FeedbackNote = { type, area, title, text, status, priority, createdAt };
  if (typeof o.editedAt === 'number' && Number.isFinite(o.editedAt)) note.editedAt = o.editedAt;
  return note;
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
  note: Pick<FeedbackNote, 'type' | 'area' | 'text'> & Partial<Pick<FeedbackNote, 'title' | 'priority'>>,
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

/** Release M (D-75): edits a saved note. The id and creation time stay; a change of title, text, type, page or
 * priority records `editedAt`. Returns the saved note, or null (nothing saved) when the text would be empty. */
export async function updateFeedback(
  item: FeedbackItem,
  patch: Partial<Pick<FeedbackNote, 'type' | 'area' | 'title' | 'text' | 'status' | 'priority'>>,
  now = Date.now(),
): Promise<FeedbackItem | null> {
  const next = normalizeNote({ ...item.data, ...patch }, item.data.createdAt);
  if (!next) return null;
  const content = (['type', 'area', 'title', 'text', 'priority'] as const).some((k) => next[k] !== item.data[k]);
  if (content) next.editedAt = now;
  const saved: FeedbackItem = { ...item, updatedAt: now, data: next };
  await putItem<FeedbackNote>(saved);
  return saved;
}

export interface FeedbackQuery {
  status: FeedbackStatus | 'all';
  type: FeedbackType | 'all';
  /** a route name, '' for the whole app, or 'all' */
  area: string;
  /** words that must all occur in the title or text (case and Arabic letter forms ignored) */
  search: string;
}

/** Folds case, Arabic diacritics and letter variants, so a search finds "إعادة" from "اعاده". */
const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
    .replace(/\u0629/g, '\u0647')
    .replace(/\u0649/g, '\u064A')
    .replace(/[\u0300-\u036f]/g, '');

export function filterNotes(list: FeedbackItem[], q: FeedbackQuery): FeedbackItem[] {
  const words = fold(q.search).split(/\s+/).filter(Boolean);
  return list.filter(({ data: d }) => {
    if (q.status !== 'all' && d.status !== q.status) return false;
    if (q.type !== 'all' && d.type !== q.type) return false;
    if (q.area !== 'all' && d.area !== q.area) return false;
    const hay = fold(`${d.title} ${d.text}`);
    return words.every((w) => hay.includes(w));
  });
}

export const removeFeedback = (id: string) => deleteItem(id);

// ---------- export (download only; never transmitted)

export interface FeedbackExport {
  format: 'algevia-feedback';
  /** 2 since Release M: notes carry title, priority and (when edited) editedAt */
  version: 2;
  exportedAt: string;
  notes: (FeedbackNote & { id: string })[];
}

export function feedbackJson(items: FeedbackItem[], now = Date.now()): FeedbackExport {
  return {
    format: 'algevia-feedback',
    version: 2,
    exportedAt: new Date(now).toISOString(),
    notes: sortNotes(items).map((i) => ({ id: i.id, ...i.data })),
  };
}

export interface MarkdownLabels {
  title: string;
  exported: string;
  edited: string;
  status: (s: FeedbackStatus) => string;
  priority: (p: FeedbackPriority) => string;
  type: (t: FeedbackType) => string;
  area: (a: string) => string;
  none: string;
}

/** Markdown in the reading language: grouped by status (open, in progress, resolved, deferred), each newest first. */
export function feedbackMarkdown(items: FeedbackItem[], L: MarkdownLabels, now = Date.now()): string {
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
  const sorted = sortNotes(items);
  const out = [`# ${L.title}`, '', `${L.exported}: ${day(now)} UTC`, ''];
  for (const status of FEEDBACK_STATUSES) {
    const group = sorted.filter((i) => i.data.status === status);
    out.push(`## ${L.status(status)} (${group.length})`, '');
    if (!group.length) out.push(`_${L.none}_`, '');
    for (const { data } of group) {
      // a title is plain text too: one line, and no Markdown of its own (it follows a fixed prefix)
      const head = [data.title, L.type(data.type), L.priority(data.priority), L.area(data.area)].filter(Boolean);
      const edited = data.editedAt ? ` · ${L.edited} ${day(data.editedAt)} UTC` : '';
      out.push(`### ${head.join(' · ')} · ${day(data.createdAt)} UTC${edited}`, '');
      // a note is plain text: quote every line so its own Markdown cannot change the document's structure
      out.push(...data.text.split(/\r?\n/).map((l) => `> ${l}`), '');
    }
  }
  return out.join('\n');
}
