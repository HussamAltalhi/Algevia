---
name: algevia-sync
description: >-
  Guards Algevia's offline-first personal data and its optional synchronisation with the private Worker (O-09):
  the opt-in IndexedDB database algevia-personal, durable outbox, idempotent mutations, conflicts and
  tombstones, retries, quota errors, several tabs and devices, consent per data category, export, migration of
  LocalStorage data, and cross-device puzzle resume. Use for any change to the store, outbox and synchronisation
  in app/frontend/src/cloud, to how favourites, settings or personal items are stored, to any new synchronised
  category, and when someone asks why something did not sync, appeared twice or conflicts.
---

# Algevia sync (IndexedDB, outbox, migration)

## Purpose

Personal records must survive being offline, signed out, duplicated, reordered and evicted — without ever silently
losing or overwriting the owner's data, and without changing how the app behaves when cloud features are off. Design
of record: `docs/cloud/OFFLINE_SYNC.md`; API contracts: `docs/cloud/API_DESIGN.md`; schema:
`docs/cloud/DATABASE_DESIGN.md`. What is implemented and where: [references/implementation.md](references/implementation.md).

## When to use

Changes under `app/frontend/src/cloud/`; changes to `app/frontend/src/settings/store.ts` (favourites, settings,
LocalStorage keys) or `app/frontend/public/sw.js` that could affect personal data or API traffic; new synced entities
(CL-006, CL-008, CL-010); bug reports about lost favourites, duplicates, conflicts or sync never finishing.

Works with: `algevia-cloud` (auth, API, CORS), `algevia-d1` (server rules and columns), `offline-architecture` (service worker,
offline guarantees), `algevia-ux` (both languages, RTL, accessible states), `regression-gate`.

## Inputs

The entity and its server rule (`docs/cloud/OFFLINE_SYNC.md` §4); the CL task; whether the change touches existing
LocalStorage data.

- `docs/cloud/OFFLINE_SYNC.md`, `docs/cloud/API_DESIGN.md`, `docs/cloud/DATABASE_DESIGN.md`, `docs/cloud/COST_AND_CAPACITY.md`.
- [references/implementation.md](references/implementation.md) for the current modules, entities and stores.

## Constraints

1. **IndexedDB only inside the cloud module**, only database `algevia-personal`, created only after the owner opts in.
   With cloud features off, `indexedDB.databases()` stays empty (E2E guard in `app.spec.ts`, "cloud features are off
   by default", CL-002; configured build: `app/frontend/tests/cloud/cloud-auth.spec.ts`, CL-003). Turning cloud off in Settings
   signs out and deletes the database only when it holds no personal data (`forgetDevice`); otherwise it keeps it
   and says so (no credential is ever stored, D-56). The database is deleted with its personal data **only** by the explicit,
   confirmed "Delete this device's sync data" (`deleteDeviceData`).
2. **Record + outbox in one transaction** (`durability: 'strict'`); the UI says "saved" only after it commits.
3. **Idempotent and order-independent**: new ULID per mutation; last-writer-wins on `(changed_at, device_id)` with tombstones for
   favourites, settings and personal items (a note edited on two devices keeps the later edit). A result keeps its better end
   (`endRank`, equal in the app and the Worker). Unfinished puzzles and learning items name the revision they continue (`base_rev`):
   a puzzle asks the owner, a learning item is joined and sent again. A change carries the time of the edit, not of the sending, and is
   always later than the version it continues.
4. **Never lose data silently**: push until the outbox is empty before pulling; `superseded` and `conflict` results
   carry the server row, which is applied locally; rejected mutations and conflicts go to `needs_attention`;
   `401`/`410` keep the outbox; a `410` or an epoch change (server restore, `docs/cloud/OFFLINE_SYNC.md` §7) leads to a
   `since=0` snapshot: unknown favourites and settings move to a 30-day local trash, unknown results and items are sent once more with their
   old time, and the answer decides; quota errors are surfaced (unlike `safeSet`).
4a. **Two databases, one checkpoint.** A row for `algevia-results` is marked `todo` in the transaction that moves the checkpoint and
   unmarked only when it is stored there. One category, one puzzle or a full storage never stops the others.
4b. **The owner's choices are read in the transaction that takes a batch or applies a page**, never remembered from the start of a cycle.
5. **Existing data is migrated explicitly**: preview, export-first, consent box, LocalStorage never cleared, unresolved
   favourites listed; synced settings only from the allow-list (learning keys always, display/font keys only where the
   owner opts in; `docs/cloud/OFFLINE_SYNC.md` §13); "keep the account's settings" sends this device's settings only
   after the first complete pull, and only keys the account lacks; a change that removes more than 20 favourites is
   confirmed before it becomes deletions. Nothing anonymous is queued before consent; sign-out pauses (nothing
   queued) and resuming asks again.
5a. **`synced` means confirmed by the server** (set only by a completed cycle); **no credential in any browser
   storage** — not in the personal stores, an export, LocalStorage, sessionStorage (except the one-time PKCE verifier)
   or the Cache API (D-56; E2E dumps every store after sign-in, refresh, sign-out and expiry).
6. **The service worker never caches API traffic** (it returns early for other origins and non-GET requests; keep it so).
7. **One sync runner** per browser (Web Locks) and tab notification via BroadcastChannel. A refresh token is
   single-use and presenting the previous one ends the session on the server, so only the tab holding the session
   refreshes and other tabs borrow access tokens (D-56; E2E "two tabs share one session … exactly one refresh"). A
   sign-in during a running cycle schedules another cycle (`runSync` `rerun`).
8. **No storage library** (idb, Dexie, localForage …): the plain IndexedDB API is enough at this size, and the
   `offline-architecture` lockfile check forbids them in `app/frontend`. Changing this needs an owner decision that
   updates both skills.
9. **Every category has its own consent.** Favourites and settings, learning results, workspace items and unfinished
   puzzles (G06) are separate opt-ins; turning one on never uploads another, and a new kind starts switched off.

### Cross-device puzzle resume (G06, Release Z, D-89 — `docs/cloud/OFFLINE_SYNC.md` §18)

- Play records stay local-first and complete without the cloud. After the separate opt-in, a **snapshot** is queued on
  leaving, hiding or pausing a puzzle and at most once per bounded interval while playing; never per move.
- A snapshot carries the session id, puzzle identity, generator and dictionary version, `PLAY_SCHEMA`, state, active
  time by device, hints, and the revision it is based on. The server checks type, size and base revision; it never merges boards.
- No clock decides between two states. The rules are pure functions (`src/cloud/puzzle-rules.ts`); a change to them needs a case in
  `app/frontend/tests/unit/puzzle-sync.test.ts` and a run of random histories, not only the example that led to it.
- **Divergence is shown, not resolved silently.** Two snapshots from the same base that both advanced are kept, and the
  owner chooses; the other one stays recoverable. A completed or abandoned session always wins over an active snapshot
  and deletes it; a snapshot never reopens a finished puzzle or writes a second result.
- The received state passes `checkPlay` like a local one; a newer schema or unknown kind is kept and explained.
- The status shown is one of: saved locally, pending, synchronised (confirmed by the server only), conflict, failed.
- Before changing an interval, measure rows and requests per day for heavy use against the Free plan
  (`docs/cloud/COST_AND_CAPACITY.md` §8); if it does not fit, change the design, not the plan.

### Prohibited

Clearing or rewriting LocalStorage favourites/settings during migration; storing tokens outside the cloud module;
background sync that runs while the app is closed; caching API responses; syncing device-only settings without an
owner decision; merging data across different owner ids; deleting local records because the server lacks them.

## Workflow

1. Write the entity's rule and payload into `docs/cloud/OFFLINE_SYNC.md` / `docs/cloud/API_DESIGN.md` first.
2. Implement store, outbox, push/pull handling for it; wire the existing UI through the current store functions so
   nothing changes for anonymous use.
3. Tests (unit with a fake IndexedDB + fake Worker; E2E with the API unreachable): two devices offline, delete vs.
   late upsert, replay, reorder, lost response, `401` mid-sync, quota error, `persist()` denied, `410` resync,
   epoch change, outbox of 2,000 then pull, migration preview with LocalStorage unchanged, cloud off → no IndexedDB
   (full list: `docs/cloud/OFFLINE_SYNC.md` §12; what CL-004 covers: §14). Browser tests run against the real Worker on
   an in-memory local D1 (`app/frontend/tests/cloud/real-worker.ts`) — never against a deployed Worker or the real GitHub.
4. Update docs and run `regression-gate`.

## Validation

- `cd app/frontend && npx vitest run tests/unit/cloud-sync-protocol.test.ts tests/unit/puzzle-sync.test.ts tests/unit/item-merge.test.ts tests/unit/sync-devices.test.ts tests/unit/sync-rules.test.ts tests/unit/results-store.test.ts`
- A new rule gets a case in `app/frontend/tests/unit/sync-rules.test.ts`, a defect one in `app/frontend/tests/unit/sync-devices.test.ts` (several
  whole devices, the Worker's own code, faults on demand).
- `npx playwright test --config tests/cloud/cloud.config.ts --fully-parallel --workers=4` (real Worker on local D1)
- `cd cloud/worker && npm test`
- `node .claude/skills/regression-gate/scripts/project-facts.mjs --check` (item and puzzle kinds equal on both sides)

All tests above actually run; existing E2E (including `offline.spec.ts`) pass with cloud off and with the API
unreachable; the personal-data export contains every local record and no credential, and the settings export
(`algevia-settings.json`) imported on a syncing device is picked up by the mirror (a personal-export import is not
implemented yet).

## Output

Rules, payloads and tests agree; no path deletes or overwrites local data without a visible copy; docs updated;
owner told which failure cases were tested and which were not (for example a real iOS device, a deployed Worker, an
outbox of 2,000 favourites — CL-004 tested a 100-mutation push and a 250-change pull).

## Failure conditions

- Any path where a local record disappears or is overwritten without a visible copy.
- Data of one category uploaded because another category is on, or anything queued before consent.
- "Synchronised" shown before the server confirmed it, or an error hidden behind it.
- A mutation that is not idempotent when replayed, or an order that changes the result.
- A release of the app that sends a kind the deployed Worker refuses: the Worker goes first, with owner approval.
- A test that needs a deployed Worker or real personal data.

## Examples

- **Right:** "Sync reading progress" → new kind with its own consent, rule and payload documented first, Worker accepts
  it before the app sends it, two devices offline and replay tested on local D1.
- **Right:** "My puzzle moved on differently on two devices" → keep both snapshots, show both times and progress, let the
  owner choose, keep the other for recovery.
- **Wrong:** newest snapshot wins, because "it is only a puzzle".
- **Wrong:** saving the board to the Worker on every move, or adding play records to the results sync hook.
