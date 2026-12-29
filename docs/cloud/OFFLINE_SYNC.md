# Offline-first synchronisation (IndexedDB ↔ D1)

Status: **Deployed to production 2026-12-10 (D-61):** cloud PRs #1, #2, #3, #5 and #6 are merged into `main` (`c905be6`). Pages is live with the cloud card. The production Worker `algevia-personal-api-production.algevia.workers.dev` is `CLOUD_MODE` on, backed by D1 `algevia-personal` and the OAuth App "Algevia personal". Staging stays separate, with `CLOUD_MODE` off. Original status: **implemented locally for favourites and preferences (CL-004, 2026-12-09, branch `cl-004-offline-sync`;
D-55)** — tested against the real Worker on a local D1 only; nothing is deployed or provisioned. Design: CL-001
(revised after the CL-001 review on 2026-12-09); CL-006/CL-008/CL-010 extend it to their entities. §13 records where the
implementation refines this design. API contracts: `API_DESIGN.md` §4–5. Schema: `DATABASE_DESIGN.md`.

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

IndexedDB database `algevia-personal`, created only when the owner turns the cloud on (CL-003: version 1, store
`auth`), upgraded in place, never recreated, to **version 2** (CL-004, personal stores), **version 3** (D-56, which
deletes the `auth` store and keeps every personal store unchanged) and **version 4** (Release Z, D-89, index `todo`; see below)
(`app/frontend/src/cloud/idb.ts`):

| Store | Key | Contents |
|---|---|---|
| ~~`auth`~~ (CL-003; **deleted by version 3**, D-56) | — | Held the session id, refresh token and signing key. The version-3 upgrade deletes the store; since then no credential is stored on the device (`AUTHENTICATION.md` §8) |
| `records` | `<entity>:<key>`; index `todo` (version 4) | One row per favourite, synced setting, result, item and unfinished puzzle: latest known value, server `rev` (0 = not yet confirmed), `changed_at`, `device_id`, `deleted`; since version 4 `known_at` (the `changed_at` of the version that the account confirmed) and `todo` (this version is not written into `algevia-results` yet) |
| `outbox` | `seq` (a ULID taken at creation, so key order = creation order) + index `record` | `{seq, mutation_id (ULID), record_id, entity, key, op, changed_at, data, tries}` |
| `attention` | id | Rejected mutations, conflict and trash copies, favourites that cannot be resolved yet — each with its reason |
| `meta` | key | `device_id` (ULID, created once), `sync` (`off`/`on`/`paused`, display group opted in, the API origin the data is bound to), `checkpoint`, `epoch`, `snapshot` (the ids seen while the account is listed, the categories that the listing covers and the revision it began with), `renew` (a category was switched on: list the account again), `deletions` (deleted here and not queued yet), `last_sync_at`, `last_error`, `mass_delete`, `persisted` |

Every user action writes its record **and** its outbox entry in one IndexedDB transaction with
`{durability: 'strict'}`, so either both exist or neither. LocalStorage favourites and settings remain the source the
existing UI reads (§9); the cloud module mirrors them.

**Two databases (version 4).** Results and items live in `algevia-results`. A row of the account that has to be written there is marked
`todo` in the transaction that records it and moves the checkpoint, and the mark goes only when the row is stored. A page that closes in
between, or storage that is full, therefore delays a row and never loses it. The upgrade marks every result and item that was
known already, because earlier versions could miss one. A tab that still runs an older version of the app loses its connection at the
upgrade: all tabs share the checkpoint, and the older app would move it past rows that it does not know.

**Deletions** (Release Z). There are two databases, and a page can close at any moment. A deletion in the app is therefore written into
`deletions` first, with its time and the choices that are on, then carried out in `algevia-results`, and queued by the next step that holds the
lock of the cycle; every cycle begins with this list. A closed page has either deleted nothing yet, or the account learns of it later. When
the personal database does not answer within a second, the deletion does not wait any longer. What stands there afterwards with a later
time stays: it was made again, or it is a later version of another device.

Trust: IndexedDB is per origin, and every GitHub Pages project of the account shares `hussamaltalhi.github.io`
(`AUTHENTICATION.md` §2). The design does not rely on other pages being unable to read this database; since D-56 it
holds no credential at all, so reading it reveals personal records but grants no API access (`AUTHENTICATION.md` §8).

## 3. Mutations

- Id: a new ULID per change (never reused, generated with `crypto.getRandomValues`).
- Shape: `{id, entity, op: upsert|delete, changed_at, data}` (+ `base_rev` for `puzzle_snapshot` and `learning_item`) (`API_DESIGN.md` §4).
- Coalescing: several pending upserts of the same record may be merged into **the earliest** outbox entry (its key and
  therefore its position are kept, its data and `changed_at` become the newest). A parent therefore always stays ahead
  of the children created after it. Attempts are immutable and never coalesced.
- Ordering: the outbox is pushed in key (creation) order, at most 50 per request (100 before D-59); the server result decides each one
  independently.
- Time (Release Z): a result or an item is sent with the time of its last **edit**, however late it is sent, so an old copy never comes
  before a later edit or deletion that the account already has. A change is always later than the version it continues
  (`known_at` + 1 ms), so a device whose clock is behind is not ignored for ever.

## 4. Server application rules

| Entity | Rule | Conflict outcome |
|---|---|---|
| `attempt` | Insert-only by id; an existing id = `duplicate`; correction = tombstone + new attempt | None possible |
| `favorite`, `review_flag`, `collection_item`, `preference` (per key) | Last writer wins on the tuple `(changed_at, device_id)`; a delete is a tombstone with its own `changed_at`, so an older upsert that arrives later loses | `superseded` + server row |
| `practice_session` | The better end wins, whatever the clocks say: not completed < completed < a puzzle whose solution was shown < solved (`endRank` in `learning/types.ts` and `cloud/worker/src/entities.ts`). Of two ends of the same rank the account's stands; between two unfinished states, and for or against a deletion, the tuple decides | `superseded` + server row |
| `personal_item` | Last writer wins on the tuple, whole record (§16) | `superseded` + server row |
| `puzzle_snapshot` | Base revision, no clock; an end is final (§18) | `conflict` + server row, the owner chooses |
| `learning_item` | Base revision: a change that continues the server's row is applied, another one is not; the device joins the two and sends the result (§19). For or against a deletion the tuple decides | `superseded` + server row |
| `note` (free text) — *design, not built: notes are personal items, the later edit wins (§16)* | Optimistic: the mutation carries `base_rev`; if the server `rev` differs and the text differs, the server keeps its row and returns `conflict` | Client stores its text as a "conflict copy" note — both survive |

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
    S->>L: read ≤ 50 outbox entries (key order) of the chosen categories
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
- **What leaves is decided at the last moment** (Release Z): a batch is taken when the access token is there, in the transaction that reads the
  owner's choices, and every page of a pull reads them again. A category that is switched off, a pause and a sign-out therefore also
  stop a cycle that is running, and such a cycle does not report "synchronised". What waits of such a category stays in the outbox and is
  neither sent nor counted.
- **Triggers:** app start, regained connectivity (`online` event), 30 s after the last local change, every 5 minutes
  while visible, manual "Sync now". Never in the background when the app is closed (no Background Sync dependency). Since
  Release Z also when an unfinished puzzle is left, hidden or paused, at least 20 s apart, and at most every 2 minutes while it is
  played (§18).
- **Single runner:** the Web Locks API (`navigator.locks.request('algevia-sync', …)`) keeps two tabs from syncing at
  once; only the tab that signed in holds the refresh token and refreshes (D-56), other tabs borrow access tokens over
  `BroadcastChannel('algevia-cloud-session')`, so two tabs never present the same refresh token (a reused token revokes
  the session). A sign-in that arrives while a cycle is running starts another cycle when it ends. Other tabs learn about changes via `BroadcastChannel('algevia-personal')`.

## 6. Failure handling

| Situation | Behaviour |
|---|---|
| Offline / DNS / TLS / timeout (10 s) | Retry with exponential backoff: 2 s × 2ⁿ, ±20 % jitter, cap 15 min; reset on success or `online` |
| `429` / `503` | Honour `Retry-After`, then backoff; status line says "Cloud unavailable — your work is saved on this device" |
| `401` | Refresh once (only the tab holding the session refreshes, D-56); if refresh fails (4 idle hours / 12 hours, revoked, token reused, or no tab holds a session — after a reload or restart), stop syncing, keep the outbox, show "Sign in to sync"; never delete local data |
| `400` for a whole push | A bug or tampering: stop, keep the outbox, record the error for the owner; no retry loop |
| Lost response, retry | Server answers `duplicate` (or the same `superseded`) — same final state |
| Out-of-order arrival | Rules in §4 depend on `(changed_at, device_id)` and ids, not arrival order |
| `410 checkpoint_expired` (checkpoint older than the pruning point, i.e. device offline > ~180 days) | Push the outbox first (old mutations come back `rejected` → `needs_attention`); then take a snapshot from `since=0` (no tombstones, never `410`); local records unknown to the snapshot and without outbox entries are settled as in §7: favourites and settings move to a local "trash" for 30 days, results and items are sent once more |
| Browser storage full or not available (Release Z) | What the app could not store stays in the tab and is offered again (`docs/ASSESSMENT.md` §5); rows of the account keep their mark `todo`; what waits in the outbox is sent all the same. The status is the storage error, never "synchronised", and the last successful time does not change |
| One puzzle cannot be processed (Release Z) | The others go on; this one shows "could not be sent" with the reason |
| Different owner id than `owner_binding` | Refuse to sync; offer export; never merge two accounts' data |

Tombstones are to be pruned after 180 days by a maintenance job, which records the newest pruned `rev` and
`changed_at` in `meta.horizon_rev` / `meta.horizon_time`. **No such job exists** (state 2026-12-29): every tombstone is kept, so `410` and
`too_old` cannot occur yet. Whoever builds it has to keep the rows of ended puzzles (a device that was away would otherwise send the
puzzle again as unfinished) and has to decide about first uploads: results and items carry the time of their last edit (§3), so old
records of a device that synchronises for the first time would be refused as `too_old`.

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

**Listing the account** (`since=0`; first synchronisation, a category switched on, `410`, a restore; rules since Release Z,
`applyPage` and `pullState` in `src/cloud/local.ts`):

- A listing covers only the categories that were chosen when it began and for every page; the others are not judged by it.
- It returns live rows only, so a row that is deleted while the pages are read may be on the first page and in no later one. The device
  notes the account's `rev` of the first page and asks once more, incrementally, from there.
- After a **restore** a device remembers for every unfinished puzzle the revision that it had reached (`past`). A state of the account up to that
  revision is an earlier one of the same puzzle, so the puzzle here goes on without a question. A later one is compared as always (§18).
- A category that is switched on is listed only after the changes since the checkpoint have arrived, so that a deletion arrives as a deletion.
- A record of a covered category that did not come and has no queued change: a **result or an item** is sent once more as the account had
  it, with its old time. The answer says whether the account deleted it (then it goes here, too) or merely lost it (then the account has it
  back). A **favourite or a setting** moves to the trash list for 30 days. A **puzzle** drops a parked row that is out of date and sends its
  state again.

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

## 12. Required tests (design list; CL-004 coverage in §14)

- **CL-002 (new guard, not yet present):** an E2E assertion in `app/frontend/tests/e2e/app.spec.ts` that a default
  session creates no IndexedDB database (`indexedDB.databases()` returns none) and sends no request to another
  origin. Today no tracked test checks IndexedDB; the only earlier probe was a one-off audit script.
- **CL-004:** two devices editing the same favourite offline; equal `changed_at` from two devices; delete vs. late
  upsert; replayed push; reordered pushes; lost response then retry; parent coalesced after a child (stays first);
  missing parent → `rejected`; mutation older than the horizon → `rejected`; outbox of 2,000 then pull (no lost
  change); edit during pull; 401 mid-sync and refresh in two tabs; quota error on write; `persist()` denied; `410`
  then snapshot; epoch change (restore) with re-queue; migration preview + no LocalStorage change; settings import
  with mass removal; API unreachable → all existing E2E pass.

## 13. As implemented (CL-004)

Refinements of the design above, decided while implementing (D-55):

- **One `records` store** keyed `<entity>:<key>` instead of one store per entity: adding CL-006/CL-008 entities needs
  no IndexedDB upgrade. Outbox keys are a ULID `seq` taken at creation (creation order) and each entry carries its own
  ULID `mutation_id`.
- **Coalescing gives the merged entry a new mutation id.** Its position (`seq`) is kept, but a mutation id that may
  already be on its way to the server is never reused for different data; a push result settles an entry only if the
  ids match, so an edit made while a push is in flight stays queued.
- **First contact:** a device that has never synced sends `epoch: 0`; the server answers `epoch_changed` with its epoch
  and applies nothing, and the client then pushes with that epoch.
- **Continuing a snapshot:** the change feed takes `snapshot=1` with `since>0`, so the pages after the first page of a
  `since=0` snapshot also return live rows only and never `410` (without it a long snapshot could loop on `410`).
- **Epoch change:** every local record is re-queued with its original `changed_at` (not only those above the restored
  maximum: the client cannot know it, and last-writer-wins makes re-sending an older value harmless), then a snapshot.
- **Owner binding** is the build's API origin (`__ALGEVIA_API_ORIGIN__`): a single-owner Worker means one origin = one
  account. Data bound to another origin is `blocked`: shown, exportable, never merged.
- **Setting keys:** 14 top-level keys on the server allow-list (`cloud/worker/src/entities.ts`), each with the same value
  rules as `sanitizeSettings`. `pdf` is one key (not `pdf.*`). Learning settings always sync; the display group
  (`theme`, `density`, `uiScale`, `arabic`, `english`, `code`, `math`) only on devices where the owner ticks
  "Also sync display and font settings"; the Arabic and English font settings are separate keys and never overwrite each
  other.
- **Adoption choices:** "keep the account's settings" (default) queues favourites at once but holds this device's
  settings back until the first complete pull has applied the account's values; only keys the account does not have
  are then sent. "Replace them with this device's settings" queues every synced setting at once with the current time.
  Favourites are always merged (union); nothing is removed from the account by adopting.
- **Mirror:** LocalStorage stays the source the UI reads. A local edit is written to LocalStorage first, then diffed
  against `records` and queued (record + outbox in one transaction), debounced 400 ms; a cycle follows 30 s after the
  last edit. A crash between the two writes loses nothing: the next diff finds the difference again.
- **Unresolved favourites** (an unknown id, a dataset not downloaded while offline, a seed that no longer regenerates)
  stay on the device and are listed under "Needs your attention"; they are retried on every cycle.
- **Rejected changes** ("too old", "future", "invalid value") are listed with a "Send again" button that re-queues the
  same data as a new change with the current time, and "Dismiss".
- **Status** `synced` is shown only after a cycle completed against the server; "Ready to synchronise" while nothing is
  queued yet.

### Sign-out, session expiry, turning the cloud off (local data)

| Event | Personal stores (`records`, `outbox`, `attention`) | LocalStorage favourites/settings | Sync |
|---|---|---|---|
| Access token expires | Kept | Kept | Refreshed once, silently |
| Session expired/revoked (refresh refused) | Kept; edits keep being queued | Kept | Stops with "Sign in to sync"; resumes after signing in again |
| Reload, browser restart or tab closed (D-56: the session lived in that tab's memory) | Kept; edits keep being queued (also offline) | Kept | "Sign in to sync" with the number of saved changes; after the next sign-in the queue is sent (no new consent: sync was not paused) |
| Sign out | Kept; nothing is queued while paused | Kept | Paused; resuming shows the preview again and needs consent |
| Turn the cloud off | Kept **if they hold any personal data** (the session is signed out; nothing about it was stored); the database is deleted only when empty | Kept | Paused; turning the cloud on again resumes from the same queue after sign-in and consent |
| "Delete this device's sync data" (explicit, confirmed) | Deleted (the whole database) | Kept | Back to "local only" |

Nothing is ever deleted from LocalStorage by the cloud module, and nothing is deleted from D1 by signing out.

## 14. CL-004 test coverage

Worker, real D1 (Miniflare, `cloud/worker/test/sync.test.ts`, 19 tests): revisions, both entities, first contact
(`epoch 0`) and an old epoch, replayed push → `duplicate`, last-writer-wins in both arrival orders and on equal
`changed_at` (device id), delete vs. late upsert, tombstone for an unknown record, two mutations of one record in one
push, partial rejection (future, too old, invalid value), independent Arabic/English font keys, SQL-shaped strings
stored verbatim, malformed bodies (400/413), a 100-mutation push, missing/forged/expired/old-epoch/revoked tokens
(401), read-only mode, feed paging, tombstones, snapshots, `410` below the horizon, strict query validation and two
devices converging.

Browser (Edge, real IndexedDB/Web Locks/BroadcastChannel) against the **real Worker on a local in-memory D1**
(`app/frontend/tests/cloud/sync.spec.ts`, 16 tests; `tests/cloud/real-worker.ts` routes the reserved
`https://api.algevia.test` to Miniflare and answers GitHub with a fake that approves a synthetic owner; any request to
the real GitHub fails the test): explicit migration with preview, export first and consent, LocalStorage unchanged,
references only, no duplicates on repeat; two isolated browsers converging after offline edits (deletion, last writer
wins); offline edit surviving a reload; lost responses replayed as duplicates; partial rejection + "Send again"; an
interrupted 250-change pull resuming from its checkpoint; revoked session → "Sign in to sync" with the queue kept;
quota exhaustion; turning the cloud off and back on with the queue kept; mass-removal confirmation after a settings
import; no private response in Cache Storage; server restore (epoch change); non-destructive v1 → v2 upgrade; Arabic
and English at 360/390/1366 px without sideways scroll.

## 15. Troubleshooting (sync card states)

| The card says | Meaning | What to do |
|---|---|---|
| Local only | Sync was never set up on this device | "Set up sync…" (after signing in) |
| Sync is paused … N queued change(s) are kept here | Signed out, or paused on purpose | Sign in, then "Resume sync…" (preview and consent again) |
| Offline — N change(s) are saved on this device | No connection to the Worker | Nothing: it retries with backoff (≤ 15 min) and at once when the browser is back online; "Sync now" retries immediately |
| The cloud is unavailable right now | `429`/`503` (Free-plan limit, `CLOUD_MODE` off or read-only) | Nothing; retried after `Retry-After` |
| Sign in to sync. N change(s) are saved | The session expired or was revoked | Sign in again; the queue is sent afterwards |
| The browser's storage is full | `QuotaExceededError` while recording a change or writing a row of the account | Free space (or export), then "Sync now"; the change is still on the device, or in the open tab, and is queued again by the next comparison |
| This data was saved by a newer version of Algevia | Another tab already runs a newer version, or the site was rolled back to an older one | Reload the page. Until then the app works, only synchronisation waits |
| This data was synced with a different server | The device database is bound to another API origin | Export it; it is never merged into this account |
| Needs your attention | Rejected changes, favourites that cannot be resolved yet, records removed on the server (kept 30 days) | "Send again", "Restore" or "Dismiss" per item |
| Unfinished puzzles with two versions: N | A puzzle progressed differently on two devices (§18) | Choose in My Workspace or on the puzzle itself; the other version is kept for 30 days |
| Unfinished puzzles … that a newer version of Algevia saved: N | Another device runs a newer app version | Reload the page to update; nothing is lost |
| Synchronisation failed … (rejected request) | A `400`/`413`/`415`: a bug or a tampered request | Nothing is retried in a loop; the queue is kept; report it |

### 13.1 Security closure (D-56, 2026-12-09)

- IndexedDB **version 3** deletes the CL-003 `auth` store; `records`, `outbox`, `attention` and `meta` are untouched,
  so a queue written by a CL-004 build survives the upgrade and is sent after the next sign-in (E2E "security upgrade
  (version 2 → 3)"). `purgeLegacyCredentials()` performs the upgrade on the first visit even when sync is not started.
- Authentication that expires while offline, or is lost by a reload or restart, never discards anything: the outbox
  keeps growing and is sent only after a successful sign-in, as before (E2E "offline edit survives a reload; after
  signing in again it syncs").
- A sign-in that arrives while a sync cycle is running schedules one more cycle when it ends (`runSync` `rerun`), so
  the queue is sent at once instead of at the next timer.
- Quota exhaustion on the server (CL-005): `503` with `Retry-After` until the D1 daily reset; the client keeps the
  queue, shows "Cloud unavailable — your work is saved on this device" and retries (one wait at most 1 h).

## 16. Personal items (Algevia 3.0 Release B, D-63)

- **One generic entity** `personal_item` (migration `0006_personal_items.sql`, table `personal_items`, schema 6): the
  key is the item id (`^[A-Za-z0-9:|._@-]{1,160}$`), the kind one of `review`, `pref`, `collection`, `note`,
  `test-template`, the body the item document `{id, kind, updatedAt, data}` (≤ 32 KiB of JSON). A larger item is
  rejected `too_large` and stays on the device ("Needs your attention"). New kinds need a migration (the `CHECK`); since
  Release Z they go to `learning_items` instead, whose list the Worker keeps (§19).
- **Local-only kinds:** an item of any other kind is never sent (`itemEntity` in `src/cloud/sync.ts`) and is not
  counted in the set-up preview. The feedback notebook (`feedback`, Release H, D-70) is such a kind by design: its
  notes stay on the device even with sync and the workspace opt-in on (D-63: no new category of private data is
  uploaded because another sync feature is on).
- **Opt-in:** "Also sync my workspace" in the set-up preview, or "Sync my workspace" afterwards (`SyncConfig.items`).
  Favourites, settings and learning results never imply it, and pages of items are ignored by a device that has not
  opted in (they are fetched again after it does: the opt-in starts a full snapshot). What the owner deleted here while the choice was
  off was not reported to the account, so it comes back when the choice is switched on again: the account's version is written here once more,
  even over an edit that was still waiting. What had never been sent is forgotten together with its waiting change: nobody else has it, so
  switching the choice on does not send it either. The same holds for results (§13) and learning progress (§19).
- **Writes:** last writer wins by `(changed_at, device_id)`; a deletion is a tombstone (`body '{}'`, `deleted_at`). A note that was
  edited on two devices while both were offline therefore keeps the later edit only. **No resurrection:** as long as a deletion waits to be
  carried out here, an item that is not newer than it is not sent; once it is carried out, whatever is here was made afterwards.
- **Rows of the account** are written with `receive` (`learning/store.ts`): never over something newer or better, and without queueing
  themselves again. When that finds something newer here, the cycle compares and sends once more.
- Tests: Worker `test/sync.test.ts` "personal items" (verbatim body, tombstone, stale edit cannot undo a deletion,
  > 32 KiB rejected, malformed payloads `400`, paging with preferences); app unit test "personal-item sync protocol";
  cloud E2E "workspace items" (opt-in, second device, deletion propagates and is not resurrected).

## 17. Logic-puzzle sessions (Algevia 3.0 Release F, D-68)

- Results of the six logic puzzles are learning sessions like Sudoku results: entity `practice_session`, mode
  `play`, the same finality rule (a completed session is final) and the same deletion semantics (a tombstone with an
  empty body; never resurrected). They sync only when learning results sync is on — no new opt-in and no new category
  of data. **Since Release Z this path carries finished puzzles only** (and deletions); an unfinished one travels as a
  snapshot under its own consent (§18). Rows of unfinished boards that versions before Release Z sent stay in the account and are
  ignored by the app. A **better end** replaces another end of the same puzzle (§4): solved on one device and only given up on another
  one counts as solved on both, in whichever order the two arrive.
- The Worker stores them in `puzzle_sessions` (migration `0007_puzzle_sessions.sql`, schema 7) and the other
  activities in `learning_sessions`; a session's activity never changes, so its id lives in exactly one table. The
  change feed reads both; the client protocol and the device database are unchanged.
- Later kinds use the same path without a migration: eight in Algevia 3.1 (D-74) and five in Algevia 4.0 Release Y (D-88: `chess`,
  `cryptogram`, `anagram`, `arithcross`, `mental`). The Worker refuses a push that names a kind it does not know, so the Worker is
  deployed before the site that offers the kind.
- **Custom puzzles never leave the device** (D-88): sessions with `ref.params.custom` are not queued, and the item kind `custom-puzzle`
  is not synchronised. The options of the daily pack are a setting (`pref`) and follow the settings.
- Known limitation: an app version from before Release F that is still open on another device receives these
  sessions too; its History labels them as word search and its Performance page fails on the unknown kind until
  that device loads the current version (the service worker offers it on the next visit). Personal use (D-61),
  one owner, so this window is short; no data is lost.

## 18. Unfinished puzzles on several devices (Algevia 4.0 Release Z, G06, D-89)

**What travels.** One *snapshot* per unfinished puzzle: the learning session (identity, version, hints, active time) and,
for the eleven kinds that have one, its play record (the exact puzzle and board, `docs/ASSESSMENT.md` §22). Entity
`puzzle_snapshot`, key = session id, table `puzzle_snapshots` (migration `0008_learning_and_puzzles.sql`, schema 8).

```json
{ "snapshot": { "id": "<session id>", "activity": "sudoku", "format": 1, "session": { "…": "…" }, "play": { "…": "…" },
                "times": { "<device id>": 184000, "<other device id>": 61000 } } }
```

`play` is `null` for the eleven boards that resume from the session's `progress`. `times` is the active time by device; its sum is the
`activeMs` of the session. At most 48 KiB (measured: 1.3–20.5 KB).
A delete is `{ "snapshot": { "id", "activity", "ended" } }` with `ended` = `completed`, `abandoned` or `deleted`.

**Consent.** "Also sync unfinished puzzles" is its own choice, off by default (`SyncConfig.puzzles`). Without it nothing is
queued, sent or received: the change feed returns these rows only to a device that asks for them (`with=`,
`API_DESIGN.md` §5). Since Release Z the learning-results choice no longer carries *unfinished* puzzles, only finished ones,
so there is one way and one consent. Puzzles of the owner's own (`custom`) are never sent.

**Local first.** Every move is saved on the device as before; the puzzle never waits for the cloud. A snapshot is queued when
the puzzle is left, hidden or paused (cycles at least 20 s apart) and otherwise at most every 2 minutes while it is played.

**No clock decides.** Each stored puzzle state remembers the account revision it continues, and a mutation carries it as
`base_rev`. The Worker decides (and its SQL guard repeats the decision under races):

| Row on the server | Change | Result |
|---|---|---|
| none | snapshot with `base_rev` 0, or an end that arrives all the same | `applied` |
| none | snapshot with `base_rev` > 0 | `rejected` (`unknown_base`) |
| last written by this mutation | replay after a lost answer | `duplicate` |
| ended (tombstone) | anything | `superseded`: an ended puzzle never becomes active again |
| none | an end | nothing is sent: a puzzle that ended before anything was sent leaves no row |
| live | end with `completed` | `applied`, whatever its base: the attempt has its result. `base_rev` names the revision it really continued |
| live, `rev = base_rev` | snapshot, or another end | `applied` |
| live, any other `rev` | snapshot, or another end | `conflict` with the current row; nothing is written |

`base_rev` is stored with the row, so a device that receives an end can see whether the ender knew its progress.

**On the device** (`src/cloud/puzzle-rules.ts`, pure functions). The record keeps the confirmed state (`rev` and document); a
row that arrives is parked as `incoming` in the same transaction as the checkpoint and settled afterwards against the
local puzzle, by compare-and-swap in `algevia-results`, each puzzle on its own:

- A current row written by this device is its own earlier write whose answer was lost: its `rev` becomes the base.
- *Progress* is the board, the moves, the hints and what was shown; a different time or selected cell is not progress.
- Only the other side progressed → its state is taken over. Only this side progressed → it continues on the new base. Both
  have the same progress → nothing to decide. In all three cases a device adds the time of the other devices that it does not
  contain yet, so no minute is lost and none counts twice.
- Both sides progressed differently → **conflict**: both versions are shown with time, progress and hints; the owner chooses.
  The other version stays on this device for 30 days and can be opened as a separate attempt (new session id, marked as a
  second attempt). When only the other device went on, taking its version loses nothing and keeps no copy; staying with this
  version keeps the newer one as a copy.
- The puzzle was ended elsewhere → it disappears here. If this device had progress the other one did not know, that
  version is kept for 30 days and the page says so.
- Discarded here while another device had moved on: the newer progress comes back instead of being lost.
- Discarding, restarting or deleting in History marks the wanted end (`ending`), whatever the consent is at that moment. The mark counts
  only while the puzzle is not on the device.
- A **result** that arrives (learning-results choice) never replaces an unfinished puzzle silently: other progress is first kept as a
  version, and an open page is told that the puzzle ended. A deleted result does not remove an unfinished puzzle.
- A complete listing of the account that lacks a puzzle drops a parked row that is out of date and sends the local state again.
- "Delete this device's sync data" first writes into each unfinished puzzle what the account knows of it (`detached`), so setting up sync again
  continues instead of asking. It runs under the lock of the cycle, tells the other tabs, and nothing but setting up sync creates
  the database again.
- A puzzle open on a page (Web Lock `algevia-puzzle:<id>`) is never replaced under the player's hands: the page offers
  "Continue from there". Discarding or restarting it from a list in another tab is refused with the reason, because the open page would go
  on saving it. (Resuming it in a second tab is allowed, as since 3.5.1; then the later save wins.)
- An unfinished puzzle that a version up to 3.5.1 had copied through the learning results has no play record. Such a copy cannot be
  continued, so it counts as absent: the state of the account takes its place, and its time belongs to the device that had sent it.
- Opening a version that was kept writes the new attempt first and deletes the kept one afterwards. When the storage refuses, the version stays.
- A start time in the future (another device's clock) never plans a request, and no timer waits longer than an hour.
- A received play record passes `checkPlay`. A newer format or unknown kind is kept and explained, never repaired.

**Status** beside the puzzle and in My Workspace: saved on this device · waiting to be sent · saved in the account
(only after the server confirmed this very state) · two versions, please choose · could not be sent (with the reason).

**Results stay single.** A finished puzzle keeps its session id; the end is final on the server. Its result travels only
with the learning-results choice (§17).

## 19. Learning progress and bookmarks (Release Z, D-89)

- Entity `learning_item`, table `learning_items` (0008): the same document and size limit as §16, for the kinds `lesson`, `card`,
  `diagnostic`, `revision` (local since Releases T and X) and `bookmark` (G03). The `CHECK` accepts any
  plain lower-case kind except the five of `personal_items`; the Worker's list decides, so a later kind needs no migration.
- Own consent "Also sync my lesson progress and bookmarks" (`SyncConfig.learning`), off by default; the rows are sent only to a
  device that asks for them (`with=`).
- **Joining instead of overwriting:** two devices may answer different questions of one lesson or review one card offline.
  `src/learning/itemmerge.ts` joins such records (first answers, tries, reviews, the later reading place, the path read last, the later
  change of the "finished" mark). The function is commutative and idempotent.
- **No clock decides here either.** The mutation names the revision that it continues (`base_rev`). The Worker applies it when that is the
  row's revision; otherwise it answers `superseded` with the row, and the device joins the two and sends the result in the same cycle. (With the
  last writer winning, the answers of the first device were lost when the second one sent its record without having seen them.) The
  Worker never joins. Only for a deletion, or for a change of a deleted record, `(changed_at, device_id)` decides.
- A record that arrived and could not be stored here yet is joined before anything of this device is sent.
- These records are never evidence of exercise mastery (`docs/ASSESSMENT.md` §23), on any device.
- Still local by design: feedback notes and custom puzzles.
- Tests: Worker `test/{sync,validate,design-schema}.test.ts`; app `tests/unit/{puzzle-sync,item-merge,cloud-sync-protocol}.test.ts`; two
  browsers with the real Worker on local D1: `tests/cloud/{puzzles,learning}.spec.ts`. **Several devices in one process:**
  `tests/unit/sync-devices.test.ts` (courses of events and random histories) and `tests/unit/sync-rules.test.ts` (one case per rule) run the
  app's own modules once per tab, each device with its own databases and clock, against the Worker's own push and feed code on SQLite, with
  lost answers, closed pages, full storage and a restored account (`tests/unit/support/sync-lab.ts`, `docs/TESTING_GUIDE.md`).
