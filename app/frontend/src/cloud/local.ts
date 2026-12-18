// O-09 / CL-004: personal records on this device (docs/cloud/OFFLINE_SYNC.md §2–7). Every function here is ONE
// IndexedDB transaction, so a crash or a full disk leaves either the whole change or none of it:
//   - queueChanges: record + outbox entry together (a local edit is durable before anything reports it saved);
//   - settlePush: the server's verdict for a sent batch;
//   - applyPage: one page of the change feed + the checkpoint (the checkpoint never passes an uncommitted page);
//   - requeueAll: after a server restore (epoch change).
// LocalStorage (favourites, settings) stays the source the app reads. When the server's data changes it, the
// change is written to LocalStorage first and the IndexedDB transaction commits after: if the page dies in between,
// the next comparison sees a LocalStorage value newer than the record and re-queues it — the same value, never a loss.
import { req, transact, StorageError } from './idb.ts';
import {
  favFromRef,
  favoriteServerKey,
  recordId,
  TRASH_DAYS,
  type Change,
  type Entity,
  type ExerciseRef,
  type MutationData,
  type ItemDoc,
  type Op,
  type PushResult,
  type SessionDoc,
} from './protocol.ts';
import { ulid } from './ulid.ts';
import type { FavRef } from '../settings/store.ts';

export interface LocalRecord {
  id: string; // "favorite:<exercise id>" | "preference:<key>" | "practice_session:<session id>" | "personal_item:<item id>"
  entity: Entity;
  key: string; // exercise id | settings key
  data: MutationData; // favourite: {exercise}; preference: {key, value} (kept on tombstones)
  rev: number; // last server rev known for this record; 0 = never confirmed
  changed_at: number;
  device_id: string;
  deleted: boolean;
}

export interface OutboxEntry {
  seq: string; // ULID at creation: push order
  mutation_id: string; // replaced when a newer edit of the same record is merged in (coalescing)
  record_id: string;
  entity: Entity;
  key: string;
  op: Op;
  changed_at: number;
  data: MutationData;
  tries: number;
}

export type AttentionKind = 'rejected' | 'conflict' | 'trash' | 'unresolved';
export interface AttentionItem {
  id: string;
  kind: AttentionKind;
  entity: Entity;
  key: string;
  op: Op;
  data: MutationData | null;
  changed_at: number;
  reason: string;
  at: number;
}

/** What a server change means for LocalStorage. */
export interface Effects {
  favAdd: FavRef[];
  favRemove: string[];
  prefs: Record<string, unknown>;
  /** D-62: learning sessions to write into / remove from the results store (algevia-results) */
  sessions: SessionDoc[];
  sessionRemove: string[];
  /** Release B (D-63): personal items to write into / remove from the items store (algevia-results) */
  items: ItemDoc[];
  itemRemove: string[];
}
export const noEffects = (): Effects => ({
  favAdd: [],
  favRemove: [],
  prefs: {},
  sessions: [],
  sessionRemove: [],
  items: [],
  itemRemove: [],
});
const hasEffects = (e: Effects) =>
  e.favAdd.length +
    e.favRemove.length +
    Object.keys(e.prefs).length +
    e.sessions.length +
    e.sessionRemove.length +
    e.items.length +
    e.itemRemove.length >
  0;

/** A server personal item, or null when it is not one (wrong id, not JSON). */
export function parseItem(json: string, key: string): ItemDoc | null {
  try {
    const s = JSON.parse(json) as unknown;
    if (typeof s !== 'object' || s === null || Array.isArray(s)) return null;
    const d = s as ItemDoc;
    return d.id === key && typeof d.updatedAt === 'number' && typeof d.kind === 'string' ? d : null;
  } catch {
    return null;
  }
}

/** A server session document, or null when it is not one (wrong id, not JSON). */
export function parseSession(json: string, key: string): SessionDoc | null {
  try {
    const s = JSON.parse(json) as unknown;
    if (typeof s !== 'object' || s === null || Array.isArray(s)) return null;
    const d = s as SessionDoc;
    return d.id === key && typeof d.updatedAt === 'number' && typeof d.status === 'string' ? d : null;
  } catch {
    return null;
  }
}

export interface SyncConfig {
  /** off: never adopted (local only); on: mirror + sync; paused: signed out or stopped — nothing is queued */
  state: 'off' | 'on' | 'paused';
  display: boolean;
  adoptedAt: number | null;
  /** API origin this data was synced with; a different one is refused (no merging across accounts) */
  binding: string | null;
  /**
   * "Keep the account's settings": this device's settings are held back until the first complete pull has applied
   * the account's values; then only the keys the account does not have are sent (with the current time).
   */
  prefsAfterPull?: boolean;
  /** D-62: learning results (practice, test and puzzle sessions) are synced too — the owner's separate choice */
  results?: boolean;
  /** Release B (D-63): personal items (review marks, goals, settings, collections, notes, test templates) are synced
   *  too — a separate choice, never implied by another one */
  items?: boolean;
}
export const DEFAULT_SYNC: SyncConfig = { state: 'off', display: false, adoptedAt: null, binding: null };

export interface LocalChange {
  entity: Entity;
  key: string;
  op: Op;
  data: MutationData;
  changed_at: number;
}

// ---------- meta

export type MetaKey =
  | 'device_id'
  | 'epoch'
  | 'checkpoint'
  | 'snapshot'
  | 'sync'
  | 'last_sync_at'
  | 'last_error'
  | 'mass_delete'
  | 'persisted';

export async function getMeta<T>(key: MetaKey): Promise<T | undefined> {
  return transact(['meta'], 'readonly', async (t) => (await req(t.objectStore('meta').get(key))) as T | undefined);
}
export async function setMeta(key: MetaKey, value: unknown): Promise<void> {
  await transact(['meta'], 'readwrite', async (t) => {
    await req(t.objectStore('meta').put(value, key));
  });
}

/** This browser's random device id (created once; used only as a tie-break and label). */
export async function deviceId(): Promise<string> {
  return transact(['meta'], 'readwrite', async (t) => {
    const s = t.objectStore('meta');
    const id = (await req(s.get('device_id'))) as string | undefined;
    if (id) return id;
    const created = ulid();
    await req(s.put(created, 'device_id'));
    return created;
  });
}

export async function getSyncConfig(): Promise<SyncConfig> {
  return { ...DEFAULT_SYNC, ...((await getMeta<SyncConfig>('sync')) ?? {}) };
}

// ---------- reads

export async function allRecords(): Promise<LocalRecord[]> {
  return transact(
    ['records'],
    'readonly',
    async (t) => (await req(t.objectStore('records').getAll())) as LocalRecord[],
  );
}

export async function readOutbox(limit: number): Promise<OutboxEntry[]> {
  return transact(
    ['outbox'],
    'readonly',
    async (t) => (await req(t.objectStore('outbox').getAll(null, limit))) as OutboxEntry[],
  );
}

export async function counts(): Promise<{ outbox: number; attention: number; records: number }> {
  return transact(['outbox', 'attention', 'records'], 'readonly', async (t) => ({
    outbox: await req(t.objectStore('outbox').count()),
    attention: await req(t.objectStore('attention').count()),
    records: await req(t.objectStore('records').count()),
  }));
}

export async function attentionItems(): Promise<AttentionItem[]> {
  return transact(
    ['attention'],
    'readonly',
    async (t) => (await req(t.objectStore('attention').getAll())) as AttentionItem[],
  );
}

// ---------- local edits

async function queueIn(t: IDBTransaction, c: LocalChange, device: string): Promise<void> {
  const records = t.objectStore('records');
  const outbox = t.objectStore('outbox');
  const id = recordId(c.entity, c.key);
  const old = (await req(records.get(id))) as LocalRecord | undefined;
  await req(
    records.put({
      id,
      entity: c.entity,
      key: c.key,
      data: c.data,
      rev: old?.rev ?? 0,
      changed_at: c.changed_at,
      device_id: device,
      deleted: c.op === 'delete',
    } satisfies LocalRecord),
  );
  const pending = (await req(outbox.index('record').getAll(id))) as OutboxEntry[];
  const earliest = pending.sort((a, b) => (a.seq < b.seq ? -1 : 1))[0];
  if (earliest) {
    // coalesce into the earliest entry: its position is kept, its content and mutation id become the newest
    // (a new id, so a result for the older content that was already in flight cannot remove the newer one)
    await req(
      outbox.put({ ...earliest, mutation_id: ulid(), op: c.op, data: c.data, changed_at: c.changed_at, tries: 0 }),
    );
    for (const extra of pending.slice(1)) await req(outbox.delete(extra.seq));
  } else {
    const seq = ulid();
    await req(
      outbox.add({
        seq,
        mutation_id: ulid(),
        record_id: id,
        entity: c.entity,
        key: c.key,
        op: c.op,
        changed_at: c.changed_at,
        data: c.data,
        tries: 0,
      } satisfies OutboxEntry),
    );
  }
}

/** Writes each record and its outbox entry in one transaction (all of them, or none). */
export async function queueChanges(
  changes: LocalChange[],
  device: string,
  extra?: (t: IDBTransaction) => Promise<void>,
) {
  if (changes.length === 0 && !extra) return;
  await transact(['records', 'outbox', 'attention', 'meta'], 'readwrite', async (t) => {
    for (const c of changes) await queueIn(t, c, device);
    if (extra) await extra(t);
  });
}

// ---------- applying server rows

function localKeyOf(c: Change): string {
  if (c.entity === 'favorite' && c.data && 'exercise' in c.data) return c.data.exercise.exercise_id;
  return c.key;
}

/** Writes a server row into a record and adds what it means for LocalStorage to `fx`. */
async function applyServerRow(t: IDBTransaction, c: Change, fx: Effects): Promise<void> {
  const records = t.objectStore('records');
  const key = localKeyOf(c);
  const id = recordId(c.entity, key);
  const old = (await req(records.get(id))) as LocalRecord | undefined;
  let data: MutationData;
  if (c.entity === 'personal_item') {
    const doc = c.deleted ? null : parseItem((c.data as { item_json: string }).item_json, key);
    if (!c.deleted && !doc) return;
    data = doc ? { item: doc } : (old?.data ?? { item: { id: key, kind: 'pref', updatedAt: 0 } });
    fx.items = fx.items.filter((s) => s.id !== key);
    fx.itemRemove = fx.itemRemove.filter((id) => id !== key);
    if (doc) fx.items.push(doc);
    else fx.itemRemove.push(key);
  } else if (c.entity === 'practice_session') {
    const doc = c.deleted ? null : parseSession((c.data as { session_json: string }).session_json, key);
    if (!c.deleted && !doc) return; // not a session document: ignored (the shape check makes this unreachable)
    data = doc ? { session: doc } : (old?.data ?? { session: { id: key, updatedAt: 0, status: 'completed' } });
    fx.sessions = fx.sessions.filter((s) => s.id !== key);
    fx.sessionRemove = fx.sessionRemove.filter((id) => id !== key);
    if (doc) fx.sessions.push(doc);
    else fx.sessionRemove.push(key);
  } else if (c.entity === 'favorite') {
    const exercise = (c.data as { exercise: ExerciseRef }).exercise;
    data = { exercise };
    // the latest row for an id decides (a push can settle two mutations of one favourite)
    fx.favAdd = fx.favAdd.filter((f) => f.id !== key);
    fx.favRemove = fx.favRemove.filter((id) => id !== key);
    if (c.deleted) fx.favRemove.push(key);
    else fx.favAdd.push(favFromRef(exercise));
  } else {
    const value = c.deleted
      ? (old?.data as { value?: unknown } | undefined)?.value
      : (c.data as { value: unknown }).value;
    data = { key: c.key, value };
    if (!c.deleted) fx.prefs[c.key] = value;
  }
  await req(
    records.put({
      id,
      entity: c.entity,
      key,
      data,
      rev: c.rev,
      changed_at: c.changed_at,
      device_id: c.device_id,
      deleted: c.deleted,
    } satisfies LocalRecord),
  );
}

/**
 * Settles a pushed batch with the server's results. An entry is removed only when the result is for the mutation
 * id it still carries (a newer edit merged in meanwhile keeps it queued). Superseded rows are applied unless a newer
 * local edit is pending; rejected mutations move to "needs attention" — nothing is dropped silently.
 */
export async function settlePush(
  sent: OutboxEntry[],
  results: PushResult[],
  applyEffects: (fx: Effects) => void,
): Promise<{ settled: number }> {
  const bySent = new Map(sent.map((e) => [e.mutation_id, e]));
  return transact(['records', 'outbox', 'attention'], 'readwrite', async (t) => {
    const outbox = t.objectStore('outbox');
    const records = t.objectStore('records');
    const attention = t.objectStore('attention');
    const fx = noEffects();
    let settled = 0;
    for (const r of results) {
      const entry = bySent.get(r.id);
      if (!entry) continue;
      const now = (await req(outbox.get(entry.seq))) as OutboxEntry | undefined;
      const same = now !== undefined && now.mutation_id === r.id;
      if (same) {
        await req(outbox.delete(entry.seq));
        settled++;
      }
      const rec = (await req(records.get(entry.record_id))) as LocalRecord | undefined;
      if (r.status === 'applied' || r.status === 'duplicate') {
        if (rec && r.rev > rec.rev) await req(records.put({ ...rec, rev: r.rev }));
      } else if (r.status === 'superseded') {
        if (same) await applyServerRow(t, r.current, fx);
        else if (rec && r.rev > rec.rev) await req(records.put({ ...rec, rev: r.rev }));
      } else if (r.status === 'rejected') {
        await req(
          attention.put({
            id: r.id,
            kind: 'rejected',
            entity: entry.entity,
            key: entry.key,
            op: entry.op,
            data: entry.data,
            changed_at: entry.changed_at,
            reason: r.reason,
            at: Date.now(),
          } satisfies AttentionItem),
        );
      }
    }
    if (hasEffects(fx)) applyEffects(fx);
    return { settled };
  });
}

/** Counts a failed attempt on each sent entry (shown to the owner; the entries stay queued). */
export async function markTried(sent: OutboxEntry[]): Promise<void> {
  await transact(['outbox'], 'readwrite', async (t) => {
    const outbox = t.objectStore('outbox');
    for (const e of sent) {
      const now = (await req(outbox.get(e.seq))) as OutboxEntry | undefined;
      if (now) await req(outbox.put({ ...now, tries: now.tries + 1 }));
    }
  });
}

export interface SnapshotState {
  seen: string[];
}

/**
 * Applies one change-feed page and advances the checkpoint in the same transaction. A change is skipped when the
 * record has a queued local edit (that edit is pushed next and its result settles the record) or when the record
 * already has this rev. At the end of a snapshot, records the server no longer has — and that have no queued edit —
 * move to the trash list for 30 days instead of being deleted.
 */
export async function applyPage(
  changes: Change[],
  page: { next: number; more: boolean; epoch: number },
  applyEffects: (fx: Effects) => void,
): Promise<{ applied: number; trashed: number }> {
  return transact(['records', 'outbox', 'attention', 'meta'], 'readwrite', async (t) => {
    const records = t.objectStore('records');
    const outbox = t.objectStore('outbox');
    const meta = t.objectStore('meta');
    const fx = noEffects();
    const snapshot = (await req(meta.get('snapshot'))) as SnapshotState | null | undefined;
    const seen = snapshot ? new Set(snapshot.seen) : null;
    // D-62: learning sessions are applied only on a device where the owner chose to sync results (turning it on
    // later takes a snapshot, so nothing skipped here is missed)
    const cfg = (await req(meta.get('sync'))) as SyncConfig | undefined;
    const results = cfg?.results === true;
    // Release B: personal items likewise only where the owner chose to sync them
    const items = cfg?.items === true;
    let applied = 0;
    for (const c of changes) {
      if (c.entity === 'practice_session' && !results) continue;
      if (c.entity === 'personal_item' && !items) continue;
      const id = recordId(c.entity, localKeyOf(c));
      seen?.add(id);
      if ((await req(outbox.index('record').count(id))) > 0) continue;
      const rec = (await req(records.get(id))) as LocalRecord | undefined;
      if (rec && rec.rev >= c.rev) continue;
      await applyServerRow(t, c, fx);
      applied++;
    }
    let trashed = 0;
    if (seen && !page.more) {
      const all = (await req(records.getAll())) as LocalRecord[];
      for (const rec of all) {
        if (rec.deleted || rec.rev === 0 || seen.has(rec.id)) continue;
        if (rec.entity === 'practice_session' && !results) continue;
        if (rec.entity === 'personal_item' && !items) continue;
        if ((await req(outbox.index('record').count(rec.id))) > 0) continue;
        await req(
          t.objectStore('attention').put({
            id: `trash:${rec.id}`,
            kind: 'trash',
            entity: rec.entity,
            key: rec.key,
            op: 'upsert',
            data: rec.data,
            changed_at: rec.changed_at,
            reason: 'not_on_server',
            at: Date.now(),
          } satisfies AttentionItem),
        );
        await req(records.delete(rec.id));
        if (rec.entity === 'favorite') fx.favRemove.push(rec.key);
        trashed++;
      }
      await req(meta.put(null, 'snapshot'));
    } else if (seen) {
      await req(meta.put({ seen: [...seen] } satisfies SnapshotState, 'snapshot'));
    }
    await req(meta.put(page.next, 'checkpoint'));
    await req(meta.put(page.epoch, 'epoch'));
    if (hasEffects(fx)) applyEffects(fx);
    return { applied, trashed };
  });
}

/** Starts a snapshot (first sync, `410 checkpoint_expired`, server restore): checkpoint 0, nothing seen yet. */
export async function startSnapshot(): Promise<void> {
  await transact(['meta'], 'readwrite', async (t) => {
    await req(t.objectStore('meta').put(0, 'checkpoint'));
    await req(t.objectStore('meta').put({ seen: [] } satisfies SnapshotState, 'snapshot'));
  });
}

/**
 * Server restored (new epoch, docs/cloud/OFFLINE_SYNC.md §7): every local record without a queued edit is queued
 * again with its original time, so whatever the restore lost is re-sent (last-writer-wins keeps newer server rows);
 * then a snapshot replaces the checkpoint. The outbox itself is kept as it is.
 */
export async function requeueAll(epoch: number, device: string): Promise<number> {
  return transact(['records', 'outbox', 'meta', 'attention'], 'readwrite', async (t) => {
    const all = (await req(t.objectStore('records').getAll())) as LocalRecord[];
    let n = 0;
    for (const rec of all) {
      if ((await req(t.objectStore('outbox').index('record').count(rec.id))) > 0) continue;
      await queueIn(
        t,
        {
          entity: rec.entity,
          key: rec.key,
          op: rec.deleted ? 'delete' : 'upsert',
          data: rec.data,
          changed_at: rec.changed_at,
        },
        rec.device_id || device,
      );
      n++;
    }
    await req(t.objectStore('meta').put(epoch, 'epoch'));
    await req(t.objectStore('meta').put(0, 'checkpoint'));
    await req(t.objectStore('meta').put({ seen: [] } satisfies SnapshotState, 'snapshot'));
    return n;
  });
}

// ---------- needs attention

export async function dismissAttention(id: string): Promise<void> {
  await transact(['attention'], 'readwrite', async (t) => {
    await req(t.objectStore('attention').delete(id));
  });
}

/** Re-applies an attention item as a new local change (now), and removes it from the list — one transaction. */
export async function retryAttention(id: string, device: string, changedAt: number): Promise<AttentionItem | null> {
  let item: AttentionItem | null = null;
  await transact(['records', 'outbox', 'attention', 'meta'], 'readwrite', async (t) => {
    const a = t.objectStore('attention');
    item = ((await req(a.get(id))) as AttentionItem | undefined) ?? null;
    if (!item || !item.data) return;
    await queueIn(
      t,
      { entity: item.entity, key: item.key, op: item.op, data: item.data, changed_at: changedAt },
      device,
    );
    await req(a.delete(id));
  });
  return item;
}

/** Replaces the list of favourites that could not be resolved to a full exercise reference. */
export async function setUnresolved(items: { id: string; reason: string }[]): Promise<void> {
  await transact(['attention'], 'readwrite', async (t) => {
    const a = t.objectStore('attention');
    const all = (await req(a.getAll())) as AttentionItem[];
    for (const x of all) if (x.kind === 'unresolved') await req(a.delete(x.id));
    for (const x of items)
      await req(
        a.put({
          id: `unresolved:${x.id}`,
          kind: 'unresolved',
          entity: 'favorite',
          key: x.id,
          op: 'upsert',
          data: null,
          changed_at: 0,
          reason: x.reason,
          at: Date.now(),
        } satisfies AttentionItem),
      );
  });
}

/** Drops trash items older than 30 days (they were already removed from the records). */
export async function pruneTrash(now = Date.now()): Promise<void> {
  await transact(['attention'], 'readwrite', async (t) => {
    const a = t.objectStore('attention');
    const all = (await req(a.getAll())) as AttentionItem[];
    for (const x of all) if (x.kind === 'trash' && now - x.at > TRASH_DAYS * 86_400_000) await req(a.delete(x.id));
  });
}

// ---------- personal-data export / import (docs/cloud/OFFLINE_SYNC.md §10)

export const EXPORT_FORMAT = 'algevia-personal';
export const EXPORT_SCHEMA = 1;

/** Everything personal on this device except credentials (the "auth" store is never read here). */
export async function exportPersonal(): Promise<string> {
  const doc = await transact(['records', 'outbox', 'attention', 'meta'], 'readonly', async (t) => {
    const meta = t.objectStore('meta');
    const get = async (k: MetaKey) => (await req(meta.get(k))) as unknown;
    return {
      format: EXPORT_FORMAT,
      schemaVersion: EXPORT_SCHEMA,
      exported: new Date().toISOString(),
      device_id: await get('device_id'),
      epoch: await get('epoch'),
      checkpoint: await get('checkpoint'),
      sync: await get('sync'),
      records: await req(t.objectStore('records').getAll()),
      outbox: await req(t.objectStore('outbox').getAll()),
      needs_attention: await req(t.objectStore('attention').getAll()),
    };
  });
  return JSON.stringify(doc, null, 2);
}

export { StorageError, favoriteServerKey };
