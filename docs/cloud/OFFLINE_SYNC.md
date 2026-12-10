# Offline-first synchronisation (IndexedDB ↔ D1)

Status: **design (CL-001, revised after the CL-001 review on 2026-12-09). Not implemented.** Implementation: CL-004
(protocol, favourites, preferences), extended by CL-006/CL-008/CL-010 for their entities. API contracts:
`API_DESIGN.md` §4–5. Schema: `DATABASE_DESIGN.md`.

## 1. Guarantees

1. The app works fully without the Worker: practice, generation, verification, PDFs, import/export, favourites and
   settings behave exactly as today when the cloud is off, unreachable, over quota or signed out.
2. A local write is durable before the UI reports it saved.
3. Nothing local is deleted or overwritten silently: every loss path (conflict, rejection, expired checkpoint, server
   restore, storage pressure) ends in a visible copy, list or warning.
4. Applying the same mutation twice, or in any order, gives the same server state (ties broken by
   `(changed_at, device_id)`).
5. The public service worker never caches private API traffic.

## 2. Local storage layout

IndexedDB database `algevia-personal` (version 1), created only after the owner enables personal history:

| Store | Key | Contents |
|---|---|---|
| `records_<entity>` (one per synced entity) | record key | Latest local value + `rev` (server, if known) + `changed_at` + `device_id` + `deleted_at` |
| `outbox` | mutation id (ULID — sortable, so key order = creation order) | `{entity, record_key, op, changed_at, data, tries, next_try_at, last_error}` |
| `needs_attention` | mutation id | Rejected mutations and conflict copies, with the reason |
| `meta` | key | `device_id` (random ULID, created once), `checkpoint` (last pulled `rev`), `epoch` (server epoch of that checkpoint), `owner_binding` (hash of the owner id the data was synced with), session id, refresh token, the session's non-extractable signing key, `persisted` flag |

Every user action writes its record **and** its outbox entry in one IndexedDB transaction with
`{durability: 'strict'}`, so either both exist or neither. LocalStorage favourites and settings remain the source the
existing UI reads (§9); the cloud module mirrors them.

Trust: IndexedDB is per origin, and every GitHub Pages project of the account shares `hussamaltalhi.github.io`
(`AUTHENTICATION.md` §2). The design does not rely on other pages being unable to read this database; it relies on
stored credentials being useless outside this browser (`AUTHENTICATION.md` §5).

## 3. Mutations

- Id: a new ULID per change (never reused, generated with `crypto.getRandomValues`).
- Shape: `{id, entity, op: upsert|delete, changed_at, data}` (+ `base_rev` for notes) (`API_DESIGN.md` §4).
- Coalescing: several pending upserts of the same record may be merged into **the earliest** outbox entry (its key and
  therefore its position are kept, its data and `changed_at` become the newest). A parent therefore always stays ahead
  of the children created after it. Attempts are immutable and never coalesced.
- Ordering: the outbox is pushed in key (creation) order, at most 100 per request; the server result decides each one
  independently.

## 4. Server application rules

| Entity | Rule | Conflict outcome |
|---|---|---|
| `attempt` | Insert-only by id; an existing id = `duplicate`; correction = tombstone + new attempt | None possible |
| `favorite`, `review_flag`, `collection_item`, `preference` (per key) | Last writer wins on the tuple `(changed_at, device_id)`; a delete is a tombstone with its own `changed_at`, so an older upsert that arrives later loses | `superseded` + server row |
| `practice_session`, `collection`, `goal` (metadata) | Last writer wins on the tuple, whole record | `superseded` + server row |
| `note` (free text) | Optimistic: the mutation carries `base_rev`; if the server `rev` differs and the text differs, the server keeps its row and returns `conflict` | Client stores its text as a "conflict copy" note — both survive |

Applied before the rules (each a per-mutation `rejected`, never a failed push):
- **Missing parent:** a referenced `practice_session` or `collection` that is neither on the server nor earlier in the
  same push.
- **Too old:** `changed_at` before `meta.horizon_time` (the newest pruned tombstone, §6). Such a mutation could
  resurrect a record deleted elsewhere more than 180 days ago; it goes to `needs_attention`, where the owner can
  re-apply it as a new change.
- **Future:** `changed_at` more than 5 minutes ahead of the server clock.

A row stores the `mutation_id` that last wrote it; a mutation whose id equals that value is a `duplicate`. No separate
mutation log is kept: inserts by id and last-writer-wins upserts are idempotent by construction, and a replay of an
older, already-superseded mutation is again `superseded` — the same final state.

Each applied write increments `meta.rev` in the same D1 batch and stamps the row with it (`DATABASE_DESIGN.md` §5).
Clock skew between the owner's devices only affects which of two near-simultaneous edits of the same record wins.

## 5. Push, pull, checkpoints

```mermaid
sequenceDiagram
  participant UI as App UI
  participant L as IndexedDB
  participant S as Sync loop (Web Lock "algevia-sync")
  participant W as Worker
  UI->>L: tx: write record + outbox entry
  loop until the outbox is empty (or a push fails)
    S->>L: read ≤ 100 outbox entries (key order)
    S->>W: POST /v1/sync/push (epoch)
    W-->>S: results (applied / duplicate / superseded / conflict / rejected), current rows
    S->>L: tx: remove done entries, store rev, apply current rows, move rejected/conflict to needs_attention
  end
  S->>W: GET /v1/sync/changes?since=checkpoint
  W-->>S: changes, epoch, next, more
  S->>L: tx: apply changes (rev > local rev, record without a newer outbox entry), advance checkpoint
```

- **Push before pull, until empty.** Pull runs only when the outbox was emptied in this cycle, so the checkpoint never
  passes a record whose pending change has not been decided by the server. A change the owner makes *during* the pull
  is protected by the rule below and pushed in the next cycle; its result (`applied` or `superseded` + current row)
  settles the record without relying on a later pull.
- **Pull safety:** a pulled change is not applied over a record that has an outbox entry created after the pull
  started; that entry is pushed next.
- **Checkpoint** advances only after the pulled page is committed locally.
- **Triggers:** app start, regained connectivity (`online` event), 30 s after the last local change, every 5 minutes
  while visible, manual "Sync now". Never in the background when the app is closed (no Background Sync dependency).
- **Single runner:** the Web Locks API (`navigator.locks.request('algevia-sync', …)`) keeps two tabs from syncing at
  once; token refresh runs under the same lock, so two tabs never present the same refresh token (a reused token
  revokes the session). Other tabs learn about changes via `BroadcastChannel('algevia-personal')`.

## 6. Failure handling

| Situation | Behaviour |
|---|---|
| Offline / DNS / TLS / timeout (10 s) | Retry with exponential backoff: 2 s × 2ⁿ, ±20 % jitter, cap 15 min; reset on success or `online` |
| `429` / `503` | Honour `Retry-After`, then backoff; status line says "Cloud unavailable — your work is saved on this device" |
| `401` | Refresh once under the lock; if refresh fails (session expired after 30 idle / 90 days, revoked, or token reused), stop syncing, keep the outbox, show "Sign in to sync"; never delete local data |
| `400` for a whole push | A bug or tampering: stop, keep the outbox, record the error for the owner; no retry loop |
| Lost response, retry | Server answers `duplicate` (or the same `superseded`) — same final state |
| Out-of-order arrival | Rules in §4 depend on `(changed_at, device_id)` and ids, not arrival order |
| `410 checkpoint_expired` (checkpoint older than the pruning point, i.e. device offline > ~180 days) | Push the outbox first (old mutations come back `rejected` → `needs_attention`); then take a snapshot from `since=0` (no tombstones, never `410`); local records unknown to the snapshot and without outbox entries move to a local "trash" for 30 days, not deleted |
| Different owner id than `owner_binding` | Refuse to sync; offer export; never merge two accounts' data |

Tombstones are pruned after 180 days by the CL-005 maintenance job, which records the newest pruned `rev` and
`changed_at` in `meta.horizon_rev` / `meta.horizon_time`.

## 7. Server restored (epoch change)

A D1 restore (Time Travel or SQL import, `BACKUP_AND_RESTORE.md` §3) rolls the database back, including `meta.rev`.
Devices whose checkpoint is ahead of the restored `rev` would otherwise see no changes, and new writes would reuse revs
they have already passed. Therefore:

1. The restore procedure sets `meta.epoch = epoch + 1` and raises `meta.rev` above the highest `rev` any device can
   have seen (the pre-restore maximum, from the last export or monitoring record, + 1,000,000).
2. Every push and change-feed response carries `epoch`; access tokens embed it, so the first request after a restore
   gets `401` and the client refreshes or signs in again.
3. A client that sees a new epoch: keeps its outbox; re-queues every local record whose local `rev` is above the
   restored maximum, or that has no server `rev`, as upserts with their original `changed_at`; takes a snapshot from
   `since=0`; then records the new epoch.
4. Data written after the restore point survives on any device that had pulled it; records that only existed on the
   server between the restore point and the incident are lost unless a later export contains them (the owner is told
   which period is affected).

## 8. Browser storage risks

- **Eviction:** when personal history is enabled the app calls `navigator.storage.persist()` and shows the result.
  Not persisted + non-empty outbox → a visible warning and an "Export now" button. Safari may evict script-written
  storage of sites not used for a while; synced data survives on D1, unsynced data only in exports.
- **Quota:** `QuotaExceededError` on a write → the write is reported as failed (no silent loss, unlike today's
  `safeSet`), history recording pauses, practice continues, and the owner is told to sync/export.
- **Shared origin:** the database name is namespaced and the cloud module never touches other databases (§2 for
  what this does and does not protect).

## 9. Existing settings and favourites (explicit migration)

1. Nothing happens until the owner opens Settings → Personal history and chooses "Start syncing".
2. Preview screen: number of favourites, which settings would sync, what stays device-only; button "Export a copy
   first" (the existing settings export `algevia-settings.json`, which contains settings and favourites —
   `SettingsPage.tsx`).
3. Favourites are resolved to full references (`DATABASE_DESIGN.md` §3): corpus favourites from the published
   record, generated ones by regeneration from seed + level. Any that cannot be resolved are listed and stay local.
4. One mutation per favourite and per synced setting is queued (up to 2,000 favourites → up to 20 pushes; push-until-
   empty in §5 completes them before any pull); LocalStorage is **not** cleared.
5. Remote changes are written back through the existing `setFavorites` / `setSettings` so the current UI keeps working
   unchanged; the 2,000-favourite cap stays.
6. The mirror compares LocalStorage with the last mirrored copy and queues only per-item differences. The existing
   settings import replaces all favourites at once; the mirror shows the number of removals and asks before queuing
   more than 20 deletions in one change, so an import never becomes an unnoticed mass delete.

Synced setting keys (allow-list, owner decision pending): `language`, `defaultQuantity`, `defaultLevel`,
`answersVisible`, `solutionsVisible`, `shortcuts`, `pdf.*`. Device-only: `theme`, `density`, `uiScale`, `arabic`,
`english`, `code`, `math` (screen and font choices differ between phone and desktop).

## 10. Personal data export

"Export my data" writes `algevia-personal-<date>.json` (`format: "algevia-personal"`, `schemaVersion`, every local
record, the outbox, `needs_attention`, device id, checkpoint, epoch). A signed-in export reads the server with a
`since=0` snapshot (never `410`). Import re-queues records as mutations through the same validation path, so an export
from one device can seed another or rebuild the server after a restore.

## 11. Service worker

`public/sw.js` returns early for any request whose origin is not the site's own (`if (url.origin !== location.origin)
return;`) and for non-GET requests, so the Worker's responses are never cached; the Worker also sends
`Cache-Control: no-store`. CL-004 adds a regression test that fails if a request to the API origin is ever served
from Cache Storage.

## 12. Required tests

- **CL-002 (new guard, not yet present):** an E2E assertion in `app/frontend/tests/e2e/app.spec.ts` that a default
  session creates no IndexedDB database (`indexedDB.databases()` returns none) and sends no request to another
  origin. Today no tracked test checks IndexedDB; the only earlier probe was a one-off audit script.
- **CL-004:** two devices editing the same favourite offline; equal `changed_at` from two devices; delete vs. late
  upsert; replayed push; reordered pushes; lost response then retry; parent coalesced after a child (stays first);
  missing parent → `rejected`; mutation older than the horizon → `rejected`; outbox of 2,000 then pull (no lost
  change); edit during pull; 401 mid-sync and refresh in two tabs; quota error on write; `persist()` denied; `410`
  then snapshot; epoch change (restore) with re-queue; migration preview + no LocalStorage change; settings import
  with mass removal; API unreachable → all existing E2E pass.
