# Offline-first synchronisation (IndexedDB ↔ D1)

Status: **design (CL-001). Not implemented.** Implementation: CL-004 (protocol, favourites, preferences), extended by
CL-006/CL-008/CL-010 for their entities. API contracts: `API_DESIGN.md` §4–5. Schema: `DATABASE_DESIGN.md`.

## 1. Guarantees

1. The app works fully without the Worker: practice, generation, verification, PDFs, import/export, favourites and
   settings behave exactly as today when the cloud is off, unreachable, over quota or signed out.
2. A local write is durable before the UI reports it saved.
3. Nothing local is deleted or overwritten silently: every loss path (conflict, rejection, expired checkpoint, storage
   pressure) ends in a visible copy, list or warning.
4. Applying the same mutation twice, or in any order, gives the same server state.
5. The public service worker never caches private API traffic.

## 2. Local storage layout

IndexedDB database `algevia-personal` (version 1), created only after the owner enables personal history:

| Store | Key | Contents |
|---|---|---|
| `records_<entity>` (one per synced entity) | record key | Latest local value + `rev` (server, if known) + `changed_at` + `deleted_at` |
| `outbox` | mutation id (ULID — sortable, so key order = creation order) | `{entity, op, changed_at, data, tries, next_try_at, last_error}` |
| `needs_attention` | mutation id | Rejected mutations and conflict copies, with the reason |
| `meta` | key | `device_id`, `checkpoint` (last pulled `rev`), `owner_binding` (hash of the owner id the data was synced with), session token, `persisted` flag |

Every user action writes its record **and** its outbox entry in one IndexedDB transaction with
`{durability: 'strict'}`, so either both exist or neither. LocalStorage favourites and settings remain the source the
existing UI reads (§8); the cloud module mirrors them.

## 3. Mutations

- Id: a new ULID per change (never reused, generated with `crypto.getRandomValues`).
- Shape: `{id, entity, op: upsert|delete, changed_at, data}` (`API_DESIGN.md` §4).
- Coalescing: before a push, several pending upserts of the same record may be replaced by the newest (not for
  attempts, which are immutable facts).
- Ordering: the outbox is pushed in key (creation) order, at most 100 per request; the server result decides each one
  independently.

## 4. Server application rules

| Entity | Rule | Conflict outcome |
|---|---|---|
| `attempt` | Insert-only by id; an existing id = duplicate; correction = tombstone + new attempt | None possible |
| `favorite`, `review_flag`, `collection_item`, `preference` (per key) | Last writer wins on `(changed_at, device_id)`; a delete is a tombstone with its own `changed_at`, so an older upsert that arrives later loses | `superseded` |
| `practice_session`, `collection`, `goal` (metadata) | Last writer wins, whole record | `superseded` |
| `note` (free text) | Optimistic: the mutation carries `base_rev`; if the server `rev` differs and the text differs, the server keeps its row and returns `conflict` | Client stores its text as a "conflict copy" note — both survive |

Each applied write increments `meta.rev` in the same D1 batch and stamps the row with it (`DATABASE_DESIGN.md` §5).
`changed_at` is the device clock; the server clamps values more than 5 minutes ahead of its own time and records the
clamp. Clock skew between the owner's devices therefore only affects which of two near-simultaneous edits of the same
favourite or preference wins.

## 5. Push, pull, checkpoints

```mermaid
sequenceDiagram
  participant UI as App UI
  participant L as IndexedDB
  participant S as Sync loop (Web Lock "algevia-sync")
  participant W as Worker
  UI->>L: tx: write record + outbox entry
  S->>L: read ≤ 100 outbox entries (key order)
  S->>W: POST /v1/sync/push
  W-->>S: results (applied / duplicate / superseded / conflict / rejected)
  S->>L: tx: remove done entries, store rev, move rejected/conflict to needs_attention
  S->>W: GET /v1/sync/changes?since=checkpoint
  W-->>S: changes (+ more)
  S->>L: tx: apply changes whose rev > local rev, skip records with pending outbox entries, advance checkpoint
```

- **Triggers:** app start, regained connectivity (`online` event), 30 s after the last local change, every 5 minutes
  while visible, manual "Sync now". Never in the background when the app is closed (no Background Sync dependency).
- **Single runner:** the Web Locks API (`navigator.locks.request('algevia-sync', …)`) keeps two tabs from syncing at
  once; other tabs learn about changes via `BroadcastChannel('algevia-personal')`.
- **Pull safety:** a pulled change never overwrites a record that still has an outbox entry — the outbox wins locally
  and is resolved by the server rule on the next push.
- **Checkpoint** advances only after the pulled page is committed locally.

## 6. Failure handling

| Situation | Behaviour |
|---|---|
| Offline / DNS / TLS / timeout (10 s) | Retry with exponential backoff: 2 s × 2ⁿ, ±20 % jitter, cap 15 min; reset on success or `online` |
| `429` / `503` | Honour `Retry-After`, then backoff; status line says "Cloud unavailable — your work is saved on this device" |
| `401` (session expired or revoked) | Stop syncing, keep the outbox, show "Sign in to sync"; never delete local data |
| `403` device revoked | Same, plus explanation; local data stays and can be exported |
| `400` for a whole push | A bug or tampering: stop, keep the outbox, record the error for the owner; no retry loop |
| Duplicate request (lost response, retry) | Server returns `duplicate` with the first result |
| Out-of-order arrival | Rules in §4 depend on `changed_at`/ids, not arrival order |
| `410 checkpoint_expired` (device offline > 180 days) | Full resync: pull from `since=0`; records known to the server but absent are moved to a local "trash" for 30 days, not deleted; outbox is pushed first |
| Different owner id than `owner_binding` | Refuse to sync; offer export; never merge two accounts' data |

## 7. Browser storage risks

- **Eviction:** when personal history is enabled the app calls `navigator.storage.persist()` and shows the result.
  Not persisted + non-empty outbox → a visible warning and an "Export now" button. Safari may evict script-written
  storage of sites not used for a while; synced data survives on D1, unsynced data only in exports.
- **Quota:** `QuotaExceededError` on a write → the write is reported as failed (no silent loss, unlike today's
  `safeSet`), history recording pauses, practice continues, and the owner is told to sync/export.
- **Shared origin:** every GitHub Pages project of the account shares `hussamaltalhi.github.io`; the database name is
  namespaced and the cloud module never touches other databases.

## 8. Existing settings and favourites (explicit migration)

1. Nothing happens until the owner opens Settings → Personal history and chooses "Start syncing".
2. Preview screen: number of favourites, which settings would sync, what stays device-only; button "Export a copy
   first" (existing `algevia-batch` export for favourites + a settings JSON).
3. Favourites are resolved to full references (`DATABASE_DESIGN.md` §3): corpus favourites from the published
   record, generated ones by regeneration from seed + level. Any that cannot be resolved are listed and stay local.
4. One mutation per favourite and per synced setting is queued; LocalStorage is **not** cleared.
5. Remote changes are written back through the existing `setFavorites` / `setSettings` so the current UI keeps working
   unchanged; the 2,000-favourite cap stays.

Synced setting keys (allow-list): `language`, `defaultQuantity`, `defaultLevel`, `answersVisible`,
`solutionsVisible`, `shortcuts`, `pdf.*`. Device-only: `theme`, `density`, `uiScale`, `arabic`, `english`, `code`,
`math` (screen and font choices differ between phone and desktop). The owner can change the list in a later
decision.

## 9. Personal data export

"Export my data" writes `algevia-personal-<date>.json` (`format: "algevia-personal"`, `schemaVersion`, every local
record, the outbox, `needs_attention`, device id, checkpoint). Import re-queues records as mutations through the same
validation path, so an export from one device can seed another or rebuild the server after a restore.

## 10. Service worker

`public/sw.js` returns early for any request whose origin is not the site's own (`if (url.origin !== location.origin)
return;`) and for non-GET requests, so the Worker's responses are never cached; the Worker also sends
`Cache-Control: no-store`. CL-004 adds a regression test that fails if a request to the API origin is ever served
from Cache Storage.

## 11. Required tests (CL-004)

Two devices editing the same favourite offline; delete vs. late upsert; replayed push; reordered pushes; lost response
then retry; 401 mid-sync; quota error on write; `persist()` denied; `410` full resync; migration preview + no
LocalStorage change; cloud disabled → no `indexedDB.databases()` entry (the existing guard); API unreachable → all
existing E2E pass.
