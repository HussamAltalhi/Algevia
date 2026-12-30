// Algevia 3.0 Release B (D-63): My Workspace — collections of exercises and test templates (notes: notes.ts), stored as
// personal items in algevia-results (kinds "collection", "note", "test-template"); synced only when the owner opts
// in (docs/cloud/OFFLINE_SYNC.md §11). Items hold exercise references, never exercise text, answers or solutions.
import { ulid } from '../cloud/ulid.ts';
import { MAX_NAME } from './notes.ts';
import { exerciseKey } from './review.ts';
import { changeItem, deleteItem, listItems, putItem, type PersonalItem } from './store.ts';
import type { MathRef, TestConfig } from './types.ts';

export const COLLECTION_KIND = 'collection';
export const TEMPLATE_KIND = 'test-template';
/** The Smart Practice settings (kind "pref"). */
export const SMART_ID = 'smart';
/** Limits that keep every item under the server's 32 KiB (MAX_ITEM_BYTES). */
export const MAX_COLLECTION = 150;

export interface Collection {
  name: string;
  refs: MathRef[];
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

const updateCollection = async (id: string, change: (c: Collection) => Collection): Promise<boolean> =>
  !!(await changeItem(id, COLLECTION_KIND, (c) => (c ? change(c as Collection) : undefined)));

/** Adds an exercise; false when the collection is full (MAX_COLLECTION) or missing. Adding twice is a no-op. */
export async function addToCollection(id: string, ref: MathRef): Promise<boolean> {
  const key = exerciseKey(ref);
  let there = false;
  const added = await changeItem<Collection>(id, COLLECTION_KIND, (data) => {
    const c = data as Collection | undefined;
    there = !!c?.refs.some((r) => exerciseKey(r) === key);
    return !c || there || c.refs.length >= MAX_COLLECTION ? undefined : { ...c, refs: [...c.refs, ref] };
  });
  return there || !!added;
}

export const removeFromCollection = (id: string, ref: MathRef) =>
  updateCollection(id, (c) => ({ ...c, refs: c.refs.filter((r) => exerciseKey(r) !== exerciseKey(ref)) }));

export const renameCollection = (id: string, name: string) =>
  updateCollection(id, (c) => ({ ...c, name: clip(name, MAX_NAME) || c.name }));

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
