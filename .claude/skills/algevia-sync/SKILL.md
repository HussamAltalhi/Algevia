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

## Activation

Changes under `app/frontend/src/cloud/`; changes to `app/frontend/src/settings/store.ts` (favourites, settings,
LocalStorage keys) or `app/frontend/public/sw.js` that could affect personal data or API traffic; new synced entities
(CL-006, CL-008, CL-010); bug reports about lost favourites, duplicates, conflicts or sync never finishing.

## Required inputs

The entity and its server rule (`docs/cloud/OFFLINE_SYNC.md` §4); the CL task; whether the change touches existing
LocalStorage data.

## Mandatory constraints

1. **IndexedDB only inside the cloud module**, only database `algevia-personal`, created only after the owner opts in.
   With cloud features off, `indexedDB.databases()` stays empty (E2E guard added in CL-002 to `app.spec.ts`; until
   then no tracked test checks it).
2. **Record + outbox in one transaction** (`durability: 'strict'`); the UI says "saved" only after it commits.
3. **Idempotent and order-independent**: new ULID per mutation; attempts immutable; last-writer-wins on
   `(changed_at, device_id)` with tombstones; notes use `base_rev` and conflict copies.
4. **Never lose data silently**: push until the outbox is empty before pulling; `superseded` and `conflict` results
   carry the server row, which is applied locally; rejected mutations and conflicts go to `needs_attention`;
   `401`/`410` keep the outbox; a `410` or an epoch change (server restore, `docs/cloud/OFFLINE_SYNC.md` §7) leads to a
   `since=0` snapshot that moves unknown records to a 30-day local trash; quota errors are surfaced (unlike `safeSet`).
5. **Existing data is migrated explicitly**: preview, export-first, LocalStorage never cleared, unresolved favourites
   listed; synced settings only from the allow-list in `docs/cloud/OFFLINE_SYNC.md` §9; a settings import that removes
   many favourites is confirmed before it becomes deletions.
6. **The service worker never caches API traffic** (it returns early for other origins and non-GET requests; keep it so).
7. **One sync runner** per browser (Web Locks) and tab notification via BroadcastChannel.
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
   (full list: `docs/cloud/OFFLINE_SYNC.md` §12).
4. Update docs and run `regression-gate`.

## Verification

All tests above actually run; existing E2E (including `offline.spec.ts`) pass with cloud off and with the API
unreachable; a personal-data export round-trips (export → fresh profile → import → identical records).

## Definition of Done

Rules, payloads and tests agree; no path deletes or overwrites local data without a visible copy; docs updated;
owner told which failure cases were tested and which were not (for example a real iOS device).

## Prohibited

Clearing or rewriting LocalStorage favourites/settings during migration; storing tokens outside the cloud module;
background sync that runs while the app is closed; caching API responses; syncing device-only settings without an
owner decision; merging data across different owner ids; deleting local records because the server lacks them.

## Depends on

`algevia-cloud` (auth, API, CORS), `algevia-d1` (server rules and columns), `offline-architecture` (service worker,
offline guarantees), `algevia-ux` (both languages, RTL, accessible states), `regression-gate`.
