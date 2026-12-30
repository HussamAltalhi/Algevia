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

Unfinished puzzles (4.0 Release Z, G06, D-89): entity `puzzle_snapshot` (key = session id), consent `SyncConfig.puzzles`. `puzzle-rules.ts` =
pure decisions (what to send, what an arriving row means, time by device), `puzzles.ts` = the same against the two databases,
`learning/puzzlesync.ts` = what a page may see and do, `lock.ts` = the Web Locks (one puzzle, one cycle), `ui/versions.tsx` = state and
choice. The decisions have 27 deliberately broken copies and random histories behind them; keep `puzzle-rules.ts` free of I/O so that this
stays possible. Lesson progress and bookmarks: entity `learning_item`, consent `SyncConfig.learning`, joined by
`learning/itemmerge.ts`. Both entities are asked for with `with=` on the change feed. Rules: §18 and §19.

One cycle since Release Z (`sync.ts` `cycle`): what the tab could not store (`saveAgain`) → rows that wait for `algevia-results` (`storeReceived`)
→ comparison (`mirror`) → puzzles (`workPuzzles`) → push and pull → again while something newer turned up. `local.ts`: `takeBatch` (batch,
epoch, consent and base revisions in one transaction), `applyPage` and `pullState` (listing rules, §7), `receivedRows`/`storedRows` (mark
`todo`), `writeAgain` and `beginCategories` (the account's version is written here once more), `configure` (the owner's choices change in the
transaction that reads them). `store.ts` `receive` writes rows of the account and reports whether something here was newer. Database version 4.
A deletion: `store.ts` `announce` → `sync.ts` `deleting` (`meta.deletions`) → deleted in `algevia-results` → `deleted` → `queueDeletions`, which is
also the first step of every cycle. Never delete a session or an item past `deleteSession`/`deleteItem`.

Test bench: `tests/unit/support/sync-lab.ts` starts the app's modules once per tab with in-memory IndexedDB, Web Locks, clocks and a network that
can lose requests or answers, against `cloud/worker/src/sync.ts` on `node:sqlite`. It needs no `node_modules` of the Worker. Shared steps
(`write`, `start`, `move`, `finish`, `sync` …) stand in `tests/unit/support/devices.ts`. `device.full` and `device.broken` make the storage refuse,
`account.backup()` returns a function that restores the account, `page.closeAfter(n)` closes the page after n steps.
