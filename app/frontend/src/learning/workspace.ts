// Algevia 3.0 Release B (D-63): My Workspace — collections of exercises, notes and test templates, stored as
// personal items in algevia-results (kinds "collection", "note", "test-template"); synced only when the owner opts
// in (docs/cloud/OFFLINE_SYNC.md §11). Items hold exercise references, never exercise text, answers or solutions.
import { ulid } from '../cloud/ulid.ts';
import { exerciseKey } from './review.ts';
import { deleteItem, getItem, listItems, putItem, type PersonalItem } from './store.ts';
import type { MathRef, TestConfig } from './types.ts';

export const COLLECTION_KIND = 'collection';
export const NOTE_KIND = 'note';
export const TEMPLATE_KIND = 'test-template';
/** Limits that keep every item under the server's 32 KiB (MAX_ITEM_BYTES). */
export const MAX_COLLECTION = 150;
export const MAX_NAME = 80;
export const MAX_NOTE = 8000;

export interface Collection {
  name: string;
  refs: MathRef[];
  createdAt: number;
}
export interface Note {
  title: string;
  text: string;
  /** the exercise the note is about (optional) */
  ref?: MathRef;
  createdAt: number;
}
export interface TestTemplate {
  name: string;
  config: Omit<TestConfig, 'seed'>;
  createdAt: number;
}

const clip = (s: string, n: number) => s.trim().slice(0, n);
const put = <T>(id: string, kind: string, data: T, now = Date.now()) => putItem<T>({ id, kind, updatedAt: now, data });

// ---------- collections

export async function createCollection(name: string, refs: MathRef[] = [], now = Date.now()): Promise<string> {
  const id = `collection:${ulid(now)}`;
  await put<Collection>(
    id,
    COLLECTION_KIND,
    { name: clip(name, MAX_NAME) || '—', refs: dedupe(refs).slice(0, MAX_COLLECTION), createdAt: now },
    now,
  );
  return id;
}

function dedupe(refs: MathRef[]): MathRef[] {
  const seen = new Set<string>();
  return refs.filter((r) => {
    const k = exerciseKey(r);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

async function updateCollection(id: string, change: (c: Collection) => Collection): Promise<boolean> {
  const it = await getItem<Collection>(id);
  if (!it) return false;
  await put(id, COLLECTION_KIND, change(it.data));
  return true;
}

/** Adds an exercise; false when the collection is full (MAX_COLLECTION) or missing. Adding twice is a no-op. */
export async function addToCollection(id: string, ref: MathRef): Promise<boolean> {
  const it = await getItem<Collection>(id);
  if (!it) return false;
  const key = exerciseKey(ref);
  if (it.data.refs.some((r) => exerciseKey(r) === key)) return true;
  if (it.data.refs.length >= MAX_COLLECTION) return false;
  await put(id, COLLECTION_KIND, { ...it.data, refs: [...it.data.refs, ref] });
  return true;
}

export const removeFromCollection = (id: string, ref: MathRef) =>
  updateCollection(id, (c) => ({ ...c, refs: c.refs.filter((r) => exerciseKey(r) !== exerciseKey(ref)) }));

export const renameCollection = (id: string, name: string) =>
  updateCollection(id, (c) => ({ ...c, name: clip(name, MAX_NAME) || c.name }));

// ---------- notes

export async function saveNote(
  note: { title: string; text: string; ref?: MathRef },
  id?: string,
  now = Date.now(),
): Promise<string> {
  const key = id ?? `note:${ulid(now)}`;
  const prev = id ? (await getItem<Note>(id))?.data : undefined;
  await put<Note>(
    key,
    NOTE_KIND,
    {
      title: clip(note.title, MAX_NAME),
      text: note.text.slice(0, MAX_NOTE),
      ...(note.ref ? { ref: note.ref } : prev?.ref ? { ref: prev.ref } : {}),
      createdAt: prev?.createdAt ?? now,
    },
    now,
  );
  return key;
}

/** The note about one exercise, if any (the newest when there are several). */
export async function noteFor(ref: MathRef): Promise<PersonalItem<Note> | undefined> {
  const key = exerciseKey(ref);
  const all = (await listItems(NOTE_KIND)) as PersonalItem<Note>[];
  return all.filter((n) => n.data.ref && exerciseKey(n.data.ref) === key).sort((a, b) => b.updatedAt - a.updatedAt)[0];
}

// ---------- test templates

export async function saveTemplate(name: string, config: TestConfig, now = Date.now()): Promise<string> {
  const id = `template:${ulid(now)}`;
  const { seed: _seed, ...rest } = config;
  void _seed; // a template keeps the choices, not the questions: every start draws a new seed
  await put<TestTemplate>(id, TEMPLATE_KIND, { name: clip(name, MAX_NAME) || '—', config: rest, createdAt: now }, now);
  return id;
}

/** A template's configuration with a fresh seed (a new set of questions each time). */
export const templateConfig = (t: TestTemplate, seed = String(Date.now())): TestConfig => ({ ...t.config, seed });

export const deleteWorkspaceItem = (id: string) => deleteItem(id);

// ---------- export

export interface WorkspaceExport {
  format: 'algevia-workspace';
  version: 1;
  exportedAt: string;
  items: PersonalItem[];
}

/** Every personal item (marks, goals, settings, collections, notes, templates) as one JSON document. */
export async function exportWorkspace(now = Date.now()): Promise<WorkspaceExport> {
  const items = (await listItems()).sort((a, b) => (a.id < b.id ? -1 : 1));
  return { format: 'algevia-workspace', version: 1, exportedAt: new Date(now).toISOString(), items };
}
