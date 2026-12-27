# Sync: what is implemented and where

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
