# CL-004 implementation report — offline-first synchronisation (favourites and settings)

Date: 2026-12-09 · Branch `cl-004-offline-sync` (stacked on CL-003 `e434d47`) · Decision D-55 · Results:
`docs/PROGRESS.md` (CL-004 entry). Authorised by the owner on 2026-12-09. **Local implementation only: no Worker
deployed, no remote D1, no OAuth App, no real credential, no real personal data.**

## 1. Verdict

CL-004 is implemented and tested locally. The Worker tests run on local D1. The browser tests run against the **real
Worker on an in-memory local D1**, with a fake GitHub and synthetic data. It is ready for owner review. It is **not**
production-ready: CL-005 must first deploy and verify it, and the owner must decide the open items in §8.

## 2. Reconciliation of the stacked branches (before this work)

- `main` (`48b2c46`, the R-019 release: PR #4, deploy run 48337428340, live smoke 15/15) was merged with plain merges
  into `cl-001-architecture-readiness` (`ea98291`), then CL-001 into `cl-002-local-worker` (`9c3d017`), then CL-002
  into `cl-003-owner-signin` (`e434d47`). There was no force-push and no history rewrite.
- Conflicts were limited to the documentation (`NEXT_STEPS.md`, `CLAUDE.md`, `PROGRESS.md`, `ROADMAP.md`). They were
  resolved so every branch keeps R-019 as released and its own CL items.
- The R-019 fix (`SettingsPage.tsx`) and its E2E test "offline-datasets list fits phones" are present on every branch.
  On the CL-004 branch the test passed in the gate run.

## 3. CL-003 closure

- The CI checks of the three reconciled heads were read through the public API. Every job passed except one: the
  **pull-request** run of CL-003 (`48344907477`). Its Worker job failed in `auth.test.ts`, where an "altered" token
  was accepted, while the push run of the same commit passed.
- **Cause and fix (a genuine blocker).**
  - The test changed the *last* base64url character of the 32-byte HMAC. That character carries two padding bits, so
    for signatures ending in A–D the altered token decoded to the same bytes; about 1 run in 16 failed.
  - `hmacVerify` now accepts only the canonical encoding. The test alters a data character and asserts that a
    non-canonical variant is refused; both cases are deterministic.
  - A second timing assertion (workerd's clock vs. the test's clock, off by 3 ms under load) gets a 1 s tolerance.
- The fix is commit `9ebabc9`. It was checked alone on the CL-003 tree (Worker check 69/69), then fast-forwarded and
  pushed to `cl-003-owner-signin` without force, so PR #3 runs CI again.
- Default deny was re-verified:
  - `sync.test.ts` gets `401` for missing, forged, expired, old-epoch and revoked tokens.
  - `sync.spec.ts` calls the sync API from the page without a token and with a forged one: both get `401`.
- No blocker was found.

One test was hardened. A CL-003 E2E test ("offline: the device stays signed in locally…") failed after CL-004 changed
the start-up timing. The cause: if the sign-in redirect lands while the service worker is still installing, that page
stays uncontrolled until its next load. The test now makes sure the service worker controls the page before it goes
offline. The behaviour it checks is unchanged.

## 4. IndexedDB schema (device)

The database is `algevia-personal`. Version 1 (CL-003) had only the `auth` store. Version 2 (CL-004) adds stores on
the first open and never removes or rewrites one; an E2E test upgrades a real v1 database and keeps its entry.

| Store | Key | Holds |
|---|---|---|
| `auth` | fixed | Session id, refresh token, non-extractable signing key (CL-003; unchanged, never exported) |
| `records` | `<entity>:<key>` | Favourites and synced settings: value, server `rev`, `changed_at`, `device_id`, `deleted` |
| `outbox` | ULID `seq` (creation order), index `record` | Mutations: ULID `mutation_id`, entity, key, op, `changed_at`, data, tries |
| `attention` | id | Rejected changes, trash copies (30 days), favourites that cannot be resolved yet |
| `meta` | key | `device_id`, sync state and owner binding, `checkpoint`, `epoch`, snapshot progress, last sync, last error, pending mass removal, `persisted` |

How writes behave:

- **Atomic:** every write is one transaction with `durability: 'strict'`, so a record and its outbox entry always land
  together.
- **Interrupted:** a body that throws aborts its transaction, so nothing is half-written. A crash between the
  LocalStorage write and the IndexedDB commit is repaired by the next diff.
- **Storage errors:** quota, unavailable, version and aborted are each shown in the sync card. The edit stays in
  LocalStorage and is queued once recording works again; the quota-exhaustion E2E test checks this.
- **Ids:** ULIDs are monotonic, and `changed_at` never repeats on one device.

## 5. Protocol and endpoints

- **`POST /v1/sync/push`:** `{device_id, epoch, mutations ≤ 100}`, with entities `favorite` and `preference`.
  - The server makes one read batch, decides every mutation in memory, writes everything in **one** batch (a single
    transaction), then makes one read batch to report `applied` or `superseded`.
  - Results: `applied`, `duplicate` (a replay), `superseded` (returns the server row), or `rejected` with a reason
    (`future`, `too_old` or `invalid_value`).
  - `epoch: 0` is first contact; a different epoch gets `epoch_changed` and nothing is written.
- **`GET /v1/sync/changes?since&limit&snapshot`:** one batch of per-table `rev` queries, merged by `rev`, returning
  `next` and `more`.
  - `since=0` starts a snapshot (live rows only) and `snapshot=1` continues it.
  - `since` below the horizon gets `410 checkpoint_expired`.
- **Client cycle:** mirror LocalStorage, then push until the outbox is empty, then pull until `more` is false.
  - Runs under one Web Lock (`algevia-sync`); other tabs learn of changes through `BroadcastChannel`.
  - Triggers: start-up, `online`, 30 s after the last edit, every 5 minutes while the page is visible, and "Sync now".
    There is no background sync.
- **Failures:**
  - Backoff is 2 s × 2ⁿ ±20 %, capped at 15 minutes; `Retry-After` is honoured.
  - A `401` refreshes once, then stops with "Sign in to sync".
  - A `400`/`413`/`415` stops without a retry loop.
  - Each request has a 10 s timeout.
  - A response that is not valid JSON of the expected shape is treated as a server error.
- **Load:** one push request for up to 100 changes; reads are bounded by the page size (200) times 2 tables. There is
  no polling while the page is hidden.
- **Schema:** `SCHEMA_VERSION` = 3 (migration `0003_personal_core.sql`, identical to `DATABASE_DESIGN.md` §5).

## 6. Conflict and deletion rules

- **Last writer wins** on `(changed_at, device_id)` for each favourite and each setting key.
  - A delete is a tombstone with its own time, so an older upsert that arrives later loses.
  - The server's upsert is guarded with `WHERE (excluded.changed_at, excluded.device_id) > (…)`, so a race cannot
    overwrite a newer row.
- **Replay** of a mutation id is a `duplicate`. Applying in any arrival order gives the same server state; Worker tests
  cover both orders and an equal `changed_at`.
- **Superseded** results bring the server row back to the device, unless a newer local edit is waiting in the queue.
- **Rejected** mutations go to "Needs your attention" with "Send again" (re-queued with the current time) and "Dismiss".
- **Snapshots:** records the server no longer has, and that have no pending change, go to a 30-day local trash with
  "Restore". They are not deleted.
- **Server restore (new epoch):** every local record is re-queued with its original time, then the device takes a
  snapshot (tested in E2E).

## 7. Migration results

- **Consent first:** nothing is queued or sent before the signed-in owner opens the preview and ticks the consent box.
  The E2E test asserts there is no sync request before consent.
- **The preview shows:**
  - how many favourites will be added;
  - which favourites cannot be synchronised yet, with their ids;
  - which settings will sync and which stay on the device;
  - "Export a copy first" (`algevia-settings.json`).
- **LocalStorage** is byte-identical before and after migrating (tested).
- **Favourites** are merged as a union, as references only. A corpus favourite resolves through `loadById` plus the
  dataset version. A generated favourite resolves by regeneration from its seed and level and keeps its id. No
  question, answer or worked solution is sent; the test checks every push body.
- **Settings:**
  - The 7 learning settings always sync. The 7 display and font settings sync only where the owner opts in.
  - The Arabic and English font settings are separate keys and never overwrite each other.
  - "Keep the account's settings" (the default) applies the account's values first. This device then sends only the
    keys the account lacks.
- **Repeat and retry:** pause, then resume, queues nothing new and writes no row (the server `rev` is unchanged in the
  test). Each favourite is a single row by its natural key.
- **Never migrated:** downloaded public datasets never enter D1, and the corpus is unchanged (§10).
- **Mass removal:** an import that would remove more than 20 favourites asks first ("Keep them" was tested).

What happens to local data:

| Event | What happens |
|---|---|
| Sign-out | Pauses sync and keeps everything; resuming needs a new preview and consent |
| Session expiry | Keeps queueing |
| Turning the cloud off | Keeps the database if it holds personal data (credentials removed) and says so |
| "Delete this device's sync data" | Removes the database; this is the only path that does, and it needs confirmation |

The full table is in `OFFLINE_SYNC.md` §13.

## 8. Security and privacy

Implemented controls:

- **Owner identity:** taken only from the verified session. The push has no identity field; `device_id` is used only
  as a tie-break.
- **Validation:** strict, with allow-listed entities and setting keys. Value rules mirror `sanitizeSettings`, and each
  value is at most 4 KB.
- **Bounded requests:** 256 KB per body, 100 mutations, 200 changes per page.
- **SQL:** prepared statements only; SQL-shaped strings are stored verbatim (tested).
- **No credentials in personal data:** the personal stores and the export contain none (tested). API calls use
  `credentials: 'omit'` and `redirect: 'error'`.
- **Service worker:** it does not cache the private API. The E2E test checks that no API URL is ever in Cache Storage.
- **Logs:** the Worker logs only route, status, duration and error code (unchanged).
- **Off by default:** the default build contains no cloud code. The public audit and the default E2E guard "cloud
  features are off by default" both passed.
- **Isolation:** sync is bound to the build's API origin. Data bound to another origin is blocked, never merged.

**Credentials in IndexedDB — closed by D-56 (2026-12-09).** The owner answered "Move them out". The security
closure (§14) removed every credential from browser storage.

**Rate limiting:** decided against in CL-005 (D-57). An in-Worker limiter cannot protect the request quota, and an
unauthenticated request never reaches D1.

## 9. Tests that actually ran

| Check | Result |
|---|---|
| Worker check (`npm run check`): typecheck, format, tests on local D1, hygiene, licences | 88/88 tests in 7 files (19 new in `sync.test.ts`); all steps pass |
| Frontend typecheck, ESLint, Prettier | pass |
| Unit / property / integrity (Vitest) | 319/319 (9 new protocol tests) |
| Default E2E (Edge, default build: cloud off, includes R-019 and the off-by-default IndexedDB guard) | 52/52 |
| Cloud E2E (configured build): 12 sign-in (mock Worker) + 16 sync (real Worker, local D1) | 28/28 |
| Public artifact audit: default build (no cloud code, CSP unchanged) and configured build | pass, 0 problems |
| Data schemas, corpus inventory, SymPy 51,000, worked steps 406,094, pytest 20 | pass, 0 failures |
| Licences (frontend 49 runtime + 248 dev; Worker) | 0 flagged |
| Skills and workflow lint | pass after a path fix |

Final full gate (`affected-checks.mjs --full --run`) on the finished tree: **PASS, all 21 checks**, clean tree. The tests found these defects, all fixed:
the "keep the account's settings" tie, a premature "synced", "Sync now" disabled while offline, and the CL-003
timing issues in §3.

## 10. Corpus and checksums

The published data under `app/frontend/public/data` is identical to `main`: tree `9558ff9` on both, and
`git diff --name-only main` lists no file. Corpus inventory (run): 15 categories, 51,000/51,000 exercises, 220 chunks,
0 checksum mismatches, 0 duplicate ids or fingerprints, 0 non-integer answers. No engine, core module or build script
changed.

## 11. Branches, commits and PRs

| Branch | Head | PR |
|---|---|---|
| `docs/cloud-personal-learning-roadmap` (local `cl-001-architecture-readiness`) | `ea98291` | [#1](https://github.com/HussamAltalhi/Algevia/pull/1) → `main` (draft) |
| `cl-002-local-worker` | `9c3d017` | [#2](https://github.com/HussamAltalhi/Algevia/pull/2) → CL-001 (draft) |
| `cl-003-owner-signin` | `9ebabc9` (the CL-003 fix, a fast-forward from `e434d47`) | [#3](https://github.com/HussamAltalhi/Algevia/pull/3) → CL-002 (draft) |
| `cl-004-offline-sync` | `a6ce3d1` (code), `107e9eb` (docs), then report updates | [#5](https://github.com/HussamAltalhi/Algevia/pull/5) → CL-003 (draft) |

CI (GitHub Actions, read through the public API): `9ebabc9` is green in both the push and pull-request runs (Web,
Worker, Mathematics). The CL-004 result is shown on PR #5. Nothing was merged into `main`.

## 12. Risks

- **Clock skew** between devices decides which of two near-simultaneous edits wins; the server rejects times more than
  5 minutes in the future.
- **Edits before the first pull:** with "keep the account's settings", a settings edit made on this device before the
  first complete pull gives way to the account's value for keys the account already has. This is the owner's explicit
  choice in the preview.
- **Unresolved favourites:** an exercise whose dataset is not downloaded can be resolved only online. It stays local
  and is listed until then.
- **Eviction:** Safari may evict storage of sites not used for a while; the card warns when storage is not persisted.
- **Not tested here:**
  - a real iOS device;
  - a deployed Worker on `workers.dev`;
  - an outbox of 2,000 favourites. The tests covered a 100-mutation push and a 250-change paged pull.
- **Multi-tab:** two tabs editing settings at the same moment rely on the last LocalStorage write. Storage events and
  the broadcast channel reload the other tab.

## 13. Production untouched

No Worker was deployed, no remote D1 was created, no OAuth App was registered, and no real credential was configured.
No personal data was uploaded. The live site (`main`, Pages) is unchanged: nothing was merged into `main` and no deploy
workflow ran. The corpus was not regenerated.

## 14. Addendum — security closure (D-56, 2026-12-09)

After this report, the owner answered the open decision with "Move them out", and the brief "CL-004 Security Closure
and CL-005" set the credential-storage policy. Changes on `cl-004-offline-sync`:

| Area | Change |
|---|---|
| Browser session | Held only in the memory of the tab that signed in (`src/cloud/session.ts`); other tabs borrow 15-minute access tokens over `BroadcastChannel('algevia-cloud-session')`; reload, restart or 12 h → sign in again |
| Device storage | IndexedDB version 3 deletes the `auth` store; `purgeLegacyCredentials()` on load; personal stores and the outbox untouched |
| Proof of possession | The custom ECDSA refresh signature and its non-extractable key are removed (custom protocol; persisted key copied with the profile) |
| Worker | Migration `0004_memory_sessions.sql` (no `key_jwk`, `prev_refresh_hash`); refresh body `{session_id, refresh_token}`; previous-token reuse revokes, other wrong tokens change nothing; 4 h idle / 12 h absolute; `SCHEMA_VERSION` 4 |
| Sync | A sign-in during a running cycle schedules one more cycle; expiry while offline keeps the queue until the next sign-in |
| UI | One new note in both languages: sign-in is kept only while the tab is open (at most 12 hours) |

Assessment, alternatives (HttpOnly-cookie BFF, DPoP) and remaining risk: `AUTHENTICATION.md` §8. Results of the
tests that ran: `docs/cloud/CL-005_IMPLEMENTATION_REPORT.md` §9 (one gate run covers both).

