---
name: algevia-sync
description: >-
  Guards Algevia's offline-first personal data on the device and its synchronisation with the private Worker (owner
  decision O-09): the opt-in IndexedDB database algevia-personal, transactional writes with a durable outbox, mutation
  ids and idempotency, checkpoints, conflict and deletion rules, retries and backoff, storage persistence and quota
  errors, multi-device and multi-tab behaviour, personal-data export, and the explicit migration of existing
  LocalStorage settings and favourites. Use for any change to app/frontend/src/cloud, to how favourites or settings
  are stored, to anything that writes personal history, and when someone asks how offline sync or conflicts work.
---

# Algevia sync (IndexedDB, outbox, migration)

## Purpose

Personal records must survive being offline, signed out, duplicated, reordered and evicted — without ever silently
losing or overwriting the owner's data, and without changing how the app behaves when cloud features are off. Design
of record: `docs/cloud/OFFLINE_SYNC.md`; API contracts: `docs/cloud/API_DESIGN.md`; schema:
`docs/cloud/DATABASE_DESIGN.md`.

Implemented (CL-003, revised by the D-56 security closure, local only): `app/frontend/src/cloud/config.ts` (build
constant `API_ORIGIN`, opt-in flag `algevia:v2:cloud`) and `session.ts` — the session (id, refresh token, access
token, label) lives **only in the memory of the tab that signed in**; other tabs borrow access tokens over
`BroadcastChannel('algevia-cloud-session')` and only the holder refreshes; the PKCE verifier sits in `sessionStorage`
until redeemed; no key exists. IndexedDB version 3 deletes the CL-003 `auth` store; `purgeLegacyCredentials()` runs
when the session module loads. Reload, restart or 12 hours → sign in again; the outbox waits.

Implemented in CL-004 (local only, D-55; refinements of the design in `docs/cloud/OFFLINE_SYNC.md` §13):
`idb.ts` (version 2: `records`, `outbox`, `attention`, `meta`; version 3 (D-56) only deletes `auth`; `StorageError` with
`quota`/`unavailable`/`version`/`aborted`), `local.ts` (queueing with coalescing, settling push results, applying
pages, snapshots, epoch re-queue, attention items, trash, export), `sync.ts` (mirror of LocalStorage, preview/adopt,
push-until-empty then pull, backoff, status), `service.ts` (start-up, triggers, tabs), `resolve.ts` (favourite →
reference), `protocol.ts`, `ulid.ts`; UI `ui/pages/SyncPanel.tsx`. Tests: `cloud/worker/test/sync.test.ts` and
`app/frontend/tests/cloud/sync.spec.ts` (the real Worker on local D1 via `app/frontend/tests/cloud/real-worker.ts`). Future
entities (CL-006/008/010) reuse the `records` store (key `<entity>:<key>`) and need no IndexedDB upgrade.
Learning results (D-62): entity `practice_session` (key = session id) mirrors the separate results database
`algevia-results` (`src/learning/store.ts`) only when `SyncConfig.results` is on (the owner's separate opt-in). Without
it nothing is uploaded and `applyPage` skips session changes; turning it on takes a snapshot. Uploads never send an older
copy over a newer one or a deletion the owner did not make in Results History; pushes stay under 200 KiB; a completed
session is final on the server (superseded otherwise). Rules: `docs/ASSESSMENT.md` §5.

Personal items (Release B, D-64): entity `personal_item` (key = item id) mirrors the `items` store of `algevia-results`
(review marks, preferences, collections, notes, test templates) only when `SyncConfig.items` is on — its own opt-in,
never implied by favourites, settings or results. Items ≤ 32 KiB (`too_large` otherwise, kept local). No resurrection:
a tombstoned item is uploaded again only if `updatedAt > changed_at` of the deletion. Remote effects are written with
`remote: true` so they never re-queue. Rules: `docs/cloud/OFFLINE_SYNC.md` §16.

## Activation

Changes under `app/frontend/src/cloud/`; changes to `app/frontend/src/settings/store.ts` (favourites, settings,
LocalStorage keys) or `app/frontend/public/sw.js` that could affect personal data or API traffic; new synced entities
(CL-006, CL-008, CL-010); bug reports about lost favourites, duplicates, conflicts or sync never finishing.

## Required inputs

The entity and its server rule (`docs/cloud/OFFLINE_SYNC.md` §4); the CL task; whether the change touches existing
LocalStorage data.

## Mandatory constraints

1. **IndexedDB only inside the cloud module**, only database `algevia-personal`, created only after the owner opts in.
   With cloud features off, `indexedDB.databases()` stays empty (E2E guard in `app.spec.ts`, "cloud features are off
   by default", CL-002; configured build: `app/frontend/tests/cloud/cloud-auth.spec.ts`, CL-003). Turning cloud off in Settings
   signs out and deletes the database only when it holds no personal data (`forgetDevice`); otherwise it keeps it
   and says so (no credential is ever stored, D-56). The database is deleted with its personal data **only** by the explicit,
   confirmed "Delete this device's sync data" (`deleteDeviceData`).
2. **Record + outbox in one transaction** (`durability: 'strict'`); the UI says "saved" only after it commits.
3. **Idempotent and order-independent**: new ULID per mutation; attempts immutable; last-writer-wins on
   `(changed_at, device_id)` with tombstones; notes use `base_rev` and conflict copies.
4. **Never lose data silently**: push until the outbox is empty before pulling; `superseded` and `conflict` results
   carry the server row, which is applied locally; rejected mutations and conflicts go to `needs_attention`;
   `401`/`410` keep the outbox; a `410` or an epoch change (server restore, `docs/cloud/OFFLINE_SYNC.md` §7) leads to a
   `since=0` snapshot that moves unknown records to a 30-day local trash; quota errors are surfaced (unlike `safeSet`).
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

## Verification

All tests above actually run; existing E2E (including `offline.spec.ts`) pass with cloud off and with the API
unreachable; the personal-data export contains every local record and no credential, and the settings export
(`algevia-settings.json`) imported on a syncing device is picked up by the mirror (a personal-export import is not
implemented yet).

## Definition of Done

Rules, payloads and tests agree; no path deletes or overwrites local data without a visible copy; docs updated;
owner told which failure cases were tested and which were not (for example a real iOS device, a deployed Worker, an
outbox of 2,000 favourites — CL-004 tested a 100-mutation push and a 250-change pull).

## Prohibited

Clearing or rewriting LocalStorage favourites/settings during migration; storing tokens outside the cloud module;
background sync that runs while the app is closed; caching API responses; syncing device-only settings without an
owner decision; merging data across different owner ids; deleting local records because the server lacks them.

## Depends on

`algevia-cloud` (auth, API, CORS), `algevia-d1` (server rules and columns), `offline-architecture` (service worker,
offline guarantees), `algevia-ux` (both languages, RTL, accessible states), `regression-gate`.
