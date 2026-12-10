# CL-005 — Worker CPU optimisation and Free-tier readiness (D-59)

Date: 2026-12-09/10 (cleanup 2026-12-10, §10) · Branch: `cl-005-operations` (draft PR stack) · Environment: **staging only** (Cloudflare Free
plan); production, `main` and CL-006 untouched. Every number below was measured on Cloudflare unless marked
*local*. Synthetic data only.

**Result: PASS WITH CONDITIONS.** The CPU targets are met on the final bounded validation (two runs, 229 requests,
max 6.9 ms, 0 errors, 0 `exceededCpu`). The conditions are in §8.

## 1. Baseline and method

- **Starting point.** D-58 staging traffic (104 requests): p50 1.7 ms, p99 11.5 ms, max 15.1 ms, against the 10 ms
  Free limit; no error was observed.
- **Attribution.** Cloudflare's GraphQL analytics (`workersInvocationsAdaptive`) report `cpuTimeUs`,
  `startupCpuTimeUs`, `wallTime` and `subrequests` per second. The benchmark client therefore sends **one request
  per 2-second slot** (150 ms after a whole second), so each one-request second is one request of a known route.
  - "Cold" means the isolate's startup CPU is above 0 in that second.
  - Some invocations are reported with `scriptName = "__unknown__"`, so the samples are filtered by script version.
- **CPU, wall and D1 time.**
  - CPU is only `cpuTimeUs`. D1 and GitHub latency appear in `wallTime`: 0.3–2 s for a GitHub callback, against
    3–7 ms of CPU.
  - Awaiting I/O costs no CPU. Each D1 call does, for its request and response handling.
- **Benchmark Worker.** The real `src/` code was deployed as a temporary staging Worker, `algevia-cpu-bench-staging`.
  - It ran with synthetic keys and was bound to the staging D1.
  - That made session creation, refresh, sync and logout measurable without the owner's GitHub click; the GitHub
    callback was measured on the real staging Worker (§5).
  - The same workload of 102 slots and 117 requests ran against each version: health, preflight, sign-in start,
    forged token, hand-off → session, refresh chain, pushes of 1/10/50 (or 100), conflicts, duplicates, snapshot and
    incremental feed, session list, three bursts of 6 concurrent requests, and logout.
  - Cold starts were measured separately. The Worker is redeployed before each request, which starts a new isolate:
    12 deploys per version.
- **Primitive probe.** A temporary `algevia-cpu-probe-staging` Worker measured single primitives, 10 requests each.
  The median CPU per request:

  | Primitive | Median CPU per request |
  |---|---|
  | Empty response | 0.2–0.8 ms |
  | HMAC sign + verify | 0.4 ms |
  | AES-GCM | 0.5 ms |
  | 4 × SHA-256 | 0.7 ms |
  | JSON of a 100-mutation body | 0.7 ms |
  | One D1 `first()` | 2.3 ms |
  | 2-statement batch | 1.3 ms |
  | 4 sequential D1 calls | 2.7 ms |
  | 12-statement batch | 1.2 ms |
  | A `fetch` to GitHub | 0.9 ms |

## 2. Root causes (from the measurements)

1. **D1 round trips and statement count dominate CPU.** The crypto and JSON work costs little (§1).
   - Before the change, one private request cost the following D1 round trips:

     | Request | D1 round trips before |
     |---|---|
     | `requireOwner` | 1 |
     | Push | 3 (read, write, re-read) |
     | Session creation | 4 (`first`, `run`, `batch`, `readEpoch`) |
     | Refresh | 3 |
     | Changes | 1 |

   - A 100-mutation push ran about 500 statements, of which 300 were writes, with one prepared statement per
     mutation and table. It used 11.2–16.9 ms (5 of 5 above 10 ms).
2. **The per-request configuration defeated the key caches.** `readConfig(env)` ran on every request and decoded
   `STATE_KEY` and `ACCESS_KEY` into new arrays. The `WeakMap` caches of imported `CryptoKey`s were keyed by those
   arrays, so they never hit: every request re-imported its keys. This is a confirmed defect, and it is fixed.
3. **Cold isolates cost 3–6 ms more on routes with D1 or crypto.** For example, the 10-mutation push cost about 8 ms
   cold against 2 ms warm.
   - Running the pure validation and serialisation code at isolate start changed nothing: cold push10 was 7.5 ms with
     it and 7.7–8.3 ms without.
   - So the extra cost is in the runtime (first D1 and WebCrypto use), not in our JavaScript. That experiment was
     discarded.
   - Investigated and found minor:
     - garbage collection: 0–2 ms, and none on the slowest push;
     - JSON and validation: 0.4–0.7 ms;
     - middleware: under 0.5 ms;
     - GitHub `fetch`: 0.9 ms of CPU.

## 3. Changes

| # | Change | Files |
|---|---|---|
| 1 | Configuration decoded **once per isolate** (WeakMap keyed by `env`), so the existing per-key `CryptoKey` caches hit. Only key material and settings are cached; **no authorisation decision** | `src/index.ts` |
| 2 | Owner check split: HMAC and expiry without D1 first (unchanged), then the session and epoch statements lead the sync route's **own first batch** and are checked before any other result of it is used. A revoked or old-epoch token still gets 401 before any validation error (the router runs the check on its own if the body or query is refused). Other private routes keep a separate batch | `src/auth.ts`, `src/index.ts`, `src/sync.ts` |
| 3 | **Set-based push.** One SELECT per table for all targets (`json_each` over one bound JSON array). One `meta.rev += n`, with the i-th planned mutation stamped `rev − n + i` (the same numbers as n increments). One `INSERT … SELECT` for references and one for favourites (guarded last-writer-wins upsert, in mutation order). The re-read moved into the write transaction. A push is now 2 D1 queries with about 10 statements (before: 4 queries, about 500 statements) | `src/sync.ts`, `src/db.ts` |
| 4 | Session creation: consuming the hand-off is one `UPDATE … RETURNING`, and the epoch is read inside the session-insert batch (4 → 2 round trips). Refresh: one batch that rotates only if the presented token is current and the session is live (revoked, absolute and idle limits in SQL), then reads the session and epoch. A replayed previous token still revokes (3 → 1, plus 1 on replay) | `src/signin.ts` |
| 5 | **Push cap 100 → 50** (`MAX_MUTATIONS`, app `PUSH_LIMIT`). After change 3, 100-mutation pushes still reached 8.6–12.3 ms (3 of 13 samples); 50-mutation pushes stayed at or below 6.7 ms (4.3 ms in the final runs). This is the fallback named in the CL-001 readiness review (item 6) | `src/config.ts`, `app/frontend/src/cloud/protocol.ts` |

Tests added:
- a revoked or old-epoch token with a bad body or query gets 401;
- interleaved favourites and preferences get consecutive revs, including the in-memory superseded and same-record
  cases, and the feed agrees;
- no set-based statement scans a table (`EXPLAIN QUERY PLAN`);
- the 50 cap is enforced.

The existing tests that still cover these paths: replay, race, theft, rotation, expiry, logout, 100-mutation-era
pushes and conflicts.

The Worker has 104 tests, all passing on local D1.

## 4. Before and after on equivalent workloads (benchmark Worker, CPU ms per request)

Like for like: the original code with the same 50-mutation workload (one run, 116 requests), against the final
code (two runs, 229 requests). CPU ms per request; "cold" counts the samples that ran in a new isolate (startup CPU
above 0). With fewer than 100 samples per endpoint, the nearest-rank p99 equals the maximum, so the p99 column is
the worst observed request. Every request in both columns ended `success`.

| Endpoint | Before n | Before p50 / p95 / p99 / max | After n (cold) | After p50 / p95 / p99 / max | After warm p50 |
|---|---|---|---|---|---|
| health | 8 | 0.5 / 1.4 / 1.4 / 1.4 | 14 (2) | 0.4 / 2.0 / 2.0 / 2.0 | 0.4 |
| CORS preflight | 8 | 0.4 / 0.6 / 0.6 / 0.6 | 16 (0) | 0.3 / 0.6 / 0.6 / 0.6 | 0.3 |
| sign-in start | 8 | 0.8 / 1.9 / 1.9 / 1.9 | 16 (0) | 0.8 / 2.0 / 2.0 / 2.0 | 0.8 |
| forged token → 401 | 5 | 1.1 / 1.3 / 1.3 / 1.3 | 8 (0) | 0.5 / 1.2 / 1.2 / 1.2 | 0.5 |
| hand-off → session | 8 | 2.5 / 5.3 / 5.3 / 5.3 | 16 (0) | 1.8 / 3.6 / 3.6 / 3.6 | 1.8 |
| refresh | 10 | 1.7 / 2.2 / 2.2 / 2.2 | 19 (1) | 1.1 / 3.6 / 3.6 / 3.6 | 1.0 |
| changes, snapshot | 5 | 3.2 / 4.8 / 4.8 / 4.8 | 10 (0) | 2.3 / 5.5 / 5.5 / 5.5 | 2.3 |
| push 1 | 10 | 2.1 / 4.7 / 4.7 / 4.7 | 16 (1) | 1.8 / 6.0 / 6.0 / 6.0 | 1.8 |
| push 10 | 5 | 3.1 / 4.8 / 4.8 / 4.8 | 10 (0) | 1.8 / 2.7 / 2.7 / 2.7 | 1.8 |
| push 50 | 5 | 4.6 / 10.6 / 10.6 / 10.6 | 10 (0) | 2.5 / 4.3 / 4.3 / 4.3 | 2.5 |
| conflicts (50 superseded) | 3 | 3.5 / 3.8 / 3.8 / 3.8 | 6 (0) | 2.5 / 4.9 / 4.9 / 4.9 | 2.5 |
| duplicates (50) | 3 | 2.7 / 5.1 / 5.1 / 5.1 | 5 (0) | 2.3 / 4.7 / 4.7 / 4.7 | 2.3 |
| changes, incremental | 8 | 2.2 / 3.4 / 3.4 / 3.4 | 16 (0) | 1.3 / 3.8 / 3.8 / 3.8 | 1.3 |
| sessions list | 5 | 1.5 / 2.0 / 2.0 / 2.0 | 8 (0) | 1.4 / 3.3 / 3.3 / 3.3 | 1.4 |
| logout | 7 | 1.6 / 2.5 / 2.5 / 2.5 | 9 (0) | 1.3 / 2.5 / 2.5 / 2.5 | 1.3 |
| 6 concurrent requests (3 bursts, max) | — | 8.4 | — | 6.9 | — |

The cold samples in the "after" column: health 1.5 and 2.0, refresh 3.6, push 1 6.0.

Whole windows (Cloudflare quantiles, all requests, 0 errors, 0 `exceededCpu`):

| Window | p50 | p95 | p99 | Max |
|---|---|---|---|---|
| Original code, 100-mutation workload | 4.2 | 10.2 | 14.4 | 16.9 |
| Original code, 50-mutation workload | 2.1 | 5.3 | 8.4 | 10.6 |
| Changes 1–2 only, 100 workload | 2.7 | 8.9 | 15.4 | 15.6 |
| Changes 1–4, 100 workload | 1.7 | 6.2 | 8.6 | 12.3 |
| **Final, run 1** | **1.3** | **3.8** | **6.5** | **6.9** |
| **Final, run 2** | **1.7** | **4.5** | **6.0** | **6.2** |

The same 100-mutation push: 14.2 ms median and 16.9 ms max before, 5.6 ms median and 12.3 ms max after changes 1–4.

Run-to-run variance on Cloudflare is large. The two original-code runs, 1.5 h apart, differ by up to 2× on identical
routes, which is why the final code was run twice and is compared with an original-code run made in the same hour.

**Cold starts** (first request of a new isolate, 2 per route, CPU ms):

| Route | Before | After |
|---|---|---|
| session | 7.9, 8.1 | 5.1, 7.8 |
| push 10 | 8.9, 9.8 | 6.8, 7.0 |
| changes | 6.9, **10.3** | 5.2, 7.4 |
| start | 2.5, 4.4 | 2.7, 2.7 |
| health | 1.9, 2.6 | 1.6, 3.7 |
| refresh | — | 5.3 |

- Across all optimised-code cold samples (n = 30, including the discarded warm-up variant), the maximum is 8.3 ms.
- Isolate startup CPU is measured separately: 5–26 ms. It counts against the start-up limit, not the 10 ms request
  limit.

## 5. Real staging Worker (owner sign-in, real secrets)

The optimised code was deployed to `algevia-personal-api-staging` with `CLOUD_MODE` on.

- **Smoke test:** 23/23.
- **Real GitHub sign-in by the owner.** The first attempt waited hours on GitHub's page; its 10-minute sign-in state
  had expired, so it was correctly refused. The second attempt succeeded.
- **Callback CPU:** 5.4 ms and 3.2 ms, with wall time 1.1–1.3 s and 3 GitHub subrequests. Before: 6.9–15.1 ms.
- **Sync through the app:** a setting change arrived in D1 (rev 5488).
- **Offline:** a simulated outage held the change on the device ("1 change saved on this device"); "Sync now" after
  reconnecting sent it (rev 5595).
- **Sign-out** revoked the session in D1 at once.
- **Protocol check, 26/26** (`realcheck.mjs`; the GitHub step replaced by synthetic hand-off rows, tokens never
  printed):
  - a hand-off code works once;
  - a wrong PKCE verifier burns the code;
  - push: applied, duplicate, superseded with the current row, tombstone;
  - 50 mutations are accepted; 51 get 413;
  - another epoch → `epoch_changed`;
  - forged token → 401;
  - no `Origin` header, or a foreign one → no CORS allow header;
  - refresh rotates;
  - replaying the previous refresh token → 401 and revokes the session (its live access token and current refresh
    token die);
  - a revoked token with a malformed body → 401;
  - a wrong refresh token for another session does not end that session;
  - the sessions list marks the current session;
  - logout → 204, then 401 for both tokens.
- **Backup:** export of 2.16 MB, manifest, SHA-256 verify, and an isolated local restore: RESTORE CHECK PASSED.
  The remote database was not modified.
- **Whole acceptance window:** 175 requests, all `success`; single-request p50 1.7, p95 5.4, max 6.1 ms.
- **Afterwards:** staging is back to `CLOUD_MODE` off and passes the 18/18 cloud-off smoke test.

## 6. Security properties (unchanged; how they were re-checked)

| Property | Status |
|---|---|
| Owner-only GitHub sign-in | Unchanged (the callback was not modified); real sign-in, §5 |
| Immutable owner id | Unchanged (`OWNER_GITHUB_ID`, numeric) |
| Signature verification | The HMAC is verified on every private request before D1 and before the body is read; tested (forged token → 401 on staging) |
| Expiry and revocation | The session and epoch are re-read on **every** private request (nothing cached between requests); logout, replay and revocation on staging, §5 |
| Replay protection | Hand-off codes are one-use; refresh rotation with reuse detection (race, replay and theft tests pass) |
| Strict CORS, default deny | Unchanged; smoke test 23/23; foreign or absent `Origin` gets no allow header |
| Rate limiting | Unchanged (D-57: no in-Worker limiter; unauthenticated requests still never reach D1) |
| Input validation | Unchanged; whole-body validation before any write; cap 50 |
| Prepared SQL | Every value through `bind()`; the set-based statements bind one JSON array that SQLite parses as data |
| In-memory browser credentials | Unchanged (D-56) |
| Secret confidentiality | No secret printed, logged or committed. Benchmark keys were synthetic and local; the benchmark Worker was then disabled (§7) |

One deliberate ordering change: on the sync routes, a **validly signed** token's body is now read before its session
row is re-read. Only a holder of a valid, unexpired signature gets that far. Any failure still answers 401 before
any validation error, and nothing is read from or written to personal data before the session check passes.

## 7. Quota, cost and temporary resources

- **Account totals** (all Workers):

  | Day | Requests | Errors | D1 rows read | D1 rows written |
  |---|---|---|---|---|
  | 2026-12-09 | 1,074 | 0 | 103,047 (2.1% of 5 M/day) | 23,639 (24% of 100,000/day — mostly the original-code benchmark's per-statement writes) |
  | 2026-12-10 (to 05:15 UTC) | 159 | 0 | 12,343 | 664 |

- `exceededCpu` and Error 1102: none.
- Cost: **USD 0**; nothing billable was enabled.
- The owner-approved cleanup (§10) used 8 queries: 41,123 rows read and 10,275 rows written. Totals for
  2026-12-10 at 05:47 UTC: 178 requests, 0 errors, 136,194 D1 rows read (2.7% of 5 M) and 10,940 written (10.9% of
  100,000).
- **Temporary Workers:** deleted on 2026-12-10, after owner approval (§10).

## 8. Conditions and risks

1. **Cold isolates are the remaining tail**: 1.6–8.3 ms after the change. A single owner hits cold isolates often.
   The 10 ms limit was not reached in any of 30 cold samples, but the margin is about 2 ms.
2. **Run-to-run variance on Cloudflare is large** (§4). The targets were met in both final runs, but the samples are
   bounded: about 5–19 per route, 229 requests in all. Watch CPU p99 weekly (`COST_AND_CAPACITY.md` §5).
3. **The push cap of 50 doubles requests for bulk migrations**, for example 500 favourites take 10 requests. That
   is negligible against 100,000 requests/day.
4. **Not covered:** `not_owner` with a second GitHub account, and the installed iPhone/iPad web app (both from D-58,
   still open). The browser run was the desktop app's built-in Chromium, not a physical device.
5. **Production readiness:** the CPU condition from D-58 is resolved for the measured workloads. Production
   provisioning, merges, the repository variable and CL-006 still need the owner's separate approval.

## 9. Cost-free alternatives considered

Each was rejected, or kept as a fallback:

| Alternative | Decision |
|---|---|
| Warm-up at isolate start | Measured, no effect, discarded |
| Caching session validity | Rejected: it would weaken revocation |
| A Cron keep-warm | Rejected: it warms another location's isolate |
| Moving GitHub token revocation to `waitUntil` | Rejected: no CPU saved; same invocation |
| Narrowing the re-read columns | Possible about 0.5 ms on pushes; not needed now |
| A lower cap (25) | Available if production p99 drifts |

## 10. Cleanup of the temporary resources (owner-approved 2026-12-10)

| Step | Result |
|---|---|
| Inventory (Cloudflare API, the existing Wrangler OAuth sign-in) | Three Workers on the account: `algevia-cpu-bench-staging` (bindings `APP_ORIGIN` and `CLOUD_MODE=off` only; no D1, no secrets), `algevia-cpu-probe-staging` (no bindings) and the primary `algevia-personal-api-staging` (D1 `algevia-personal-staging`, 4 secrets). One D1 database. |
| Evidence preserved | Benchmark scripts, per-second analytics samples, route logs, statistics, gate logs and the cleanup SQL copied to the git-ignored `reports/local/cl005-cpu-d59/`; the numbers are in this report. No keys and no hand-off codes were copied. |
| Backup before deleting | `wrangler d1 export --remote` (2.16 MB) → `backup.mjs` manifest, SHA-256 verify, isolated local restore: RESTORE CHECK PASSED. The SHA-256 matched the 05:12 export, so nothing had changed since. The export is kept in the git-ignored `backups/`. |
| Identification | Synthetic rows were matched by **two independent markers**: the benchmark device-id prefix `01JF5N7M3H` and the synthetic fingerprint prefixes `00000000be` / `00000000d59`. Both matched the same 5,122 favourites and 5,122 exercise references. Sessions were matched by the benchmark labels (`CPU cold` 5, `D-59 protocol check` 4). Hand-offs were matched by the exact code hashes recorded in the benchmark seed files (16). |
| Rehearsal | The same SQL was run on a local copy of the backup (`node:sqlite`, foreign keys on): 0 synthetic rows left, integrity ok, 0 foreign-key violations. |
| Cleanup (one SQL file, 8 statements, staging D1 only) | Deleted 5,122 favourites (5,020 live, 102 tombstones), 5,122 exercise references, 9 sessions and 16 hand-off rows. |
| Genuine settings restored | The benchmark had overwritten two genuine owner settings, `language` (`"ar"` → `"en"`) and `answersVisible`. Both were restored to their D-58 values (backup `staging-2026-12-09.sql`: the original device, mutation id and time) under new revs 5596 and 5597, so every device receives them. |
| Pruning point | `meta.horizon_rev` was set to 5597, the documented pruning marker (`OFFLINE_SYNC.md` §6). A device with an older checkpoint gets `410`, pushes its outbox, and takes a fresh snapshot, so local copies of the removed records move to that device's 30-day trash and the "remove 3,022 favourites" prompt cannot recur. `horizon_time` was left at 0, so no genuine queued change is rejected as too old. `epoch` is unchanged (1), so no session is invalidated. |
| Kept (genuine) | 4 favourites (2 live, 2 tombstones) and their 4 references, 7 preferences, 3 owner sessions (`Chrome on Windows`), 2 hand-off rows from the owner's real GitHub sign-ins, `meta`, `d1_migrations` (4). |
| Verification on staging D1 | Counts are 4 / 4 / 7 / 3 / 2, with 0 rows matching any synthetic marker. `PRAGMA quick_check` ok, `foreign_key_check` empty, `meta`: rev 5597, epoch 1, horizon_rev 5597. |
| Temporary Workers | `wrangler delete` by exact name, for both. The account now lists only `algevia-personal-api-staging`; both `workers.dev` hosts answer 404. |
| Primary staging Worker | Not redeployed and not modified: same bindings, same 4 secrets, `CLOUD_MODE=off`. Cloud-off smoke test 18/18. The OAuth App and secrets were not touched. |
| Not verified | The device-side reaction (410, then snapshot, then trash) on the in-app browser. Staging stays cloud-off as instructed, and the behaviour is covered by the CL-004 tests (`410` below the horizon, snapshot, trash). |

## 11. Can Algevia run reliably on the Cloudflare Free plan?

**Yes, for the single-owner workload measured, with the conditions in §8.**

- **CPU.** Every measured request after the change stayed under the 10 ms limit: 229 benchmark requests, 30 cold
  samples, and 175 real staging requests. Of those benchmark and staging requests, none was over 8.3 ms, none hit
  `exceededCpu`, and none returned Error 1102. Free-plan Workers stop a request at 10 ms; there is no overage
  charge to fall into.
- **Volume.** One owner produces hundreds of requests a day, against 100,000 a day allowed. D1 rows used per sync are
  a small fraction of the 5 M read and 100,000 write daily limits: the benchmark days, the heaviest this project has
  produced, used at most 2.7% of reads and 24% of writes.
- **Security.** Nothing was traded for CPU (§6): owner-only sign-in, signature, expiry, revocation and replay checks
  on every request, strict CORS, validation and prepared statements are unchanged and were re-tested on staging.
- **What could still break it.**
  - A cold-isolate request is the most likely to approach 10 ms (margin about 1.7 ms).
  - Cloudflare's own run-to-run variance.
  - The Free plan has no SLA.
  - The levers left, all free:
    - a 25-mutation cap;
    - narrower re-reads;
    - weekly p99 monitoring, which would show a drift before users see failures;
    - the client already retries a failed request with backoff and loses nothing (outbox).
