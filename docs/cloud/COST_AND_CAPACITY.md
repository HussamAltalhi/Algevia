# Cost and capacity (Free plan)

Status: **CL-001 analysis, updated with CL-002 measurements, the CL-003 session check, D-56 sessions and the CL-005
re-verification of every limit (2026-12-09).** Facts are labelled **[doc]** with the
source and check date, **[measured]** values come from local D1 with synthetic data
(`cloud/worker/test/design-schema.test.ts`, results in the git-ignored `reports/local/latest/data/worker-measurements.json`),
everything else is an **[estimate]** to be replaced in CL-006 (real use). Target recurring cost: **USD 0 / SAR 0**.

## 1. Official Free-plan limits (all checked 2026-12-09; re-read for CL-005 the same day — Workers limits page modified
2026-11-30, Workers pricing 2026-12-08, D1 limits 2026-11-30, D1 pricing 2026-10-30, Time Travel 2026-12-08)

| Limit | Value | Source |
|---|---|---|
| Worker requests | 100,000 per day; over the limit Cloudflare returns **Error 1027**, "resetting at midnight UTC" | [doc] https://developers.cloudflare.com/workers/platform/limits/ (page modified 2026-11-25) |
| Worker CPU time | 10 ms per invocation (Error 1102 when exceeded) | [doc] same |
| Worker memory / subrequests / script size | 128 MB per isolate / 50 per invocation / 64 MiB | [doc] same |
| Workers per account | 100 | [doc] same |
| D1 databases per account | 10 | [doc] https://developers.cloudflare.com/d1/platform/limits/ (modified 2026-11-30) |
| D1 database size | 500 MB | [doc] same |
| D1 storage per account | 5 GB | [doc] same and https://developers.cloudflare.com/d1/platform/pricing/ (modified 2026-10-30) |
| D1 rows read | 5 million per day | [doc] pricing |
| D1 rows written | 100,000 per day | [doc] pricing |
| D1 queries per Worker invocation | 50 (a `batch()` counts as one) | [doc] limits |
| D1 query duration / statement / parameters / row | 30 s / 100 KB / 100 / 2 MB | [doc] limits |
| D1 Time Travel | 7 days (Free) | [doc] https://developers.cloudflare.com/d1/reference/time-travel/ (modified 2026-12-08) |
| What happens at a D1 daily limit | "you will not be able to run queries against D1" until "Free daily usage limits reset at 00:00 UTC"; a full storage cap blocks inserts until data is deleted | [doc] pricing |
| Billing on the Free plan | None: limits stop service; "Upgrading to the Workers Paid plan will remove these limits". A spending limit exists only as an opt-in Paid control | [doc] D1 and Workers pricing |
| How rows are counted | Rows read = rows **scanned**, not returned; each written row counts 1, and "Indexes will add an additional written row when writes include the indexed column"; dashboard/CLI queries count too | [doc] D1 pricing |

**Account scope:** D1 storage (5 GB) and the database count (10) are per account [doc]; the daily Worker request
quota is **per account** — "Accounts on the Workers Free plan have a daily request limit" [doc, Workers limits, CL-005
check] — so the staging and production Workers (and any other Worker of the account) share the 100,000 requests. If another project (for example
Siravio) uses the same account, it shares them — see §7.

## 2. Model assumptions

| Item | Value | Basis |
|---|---|---|
| Storage per attempt | **[measured]** 174 bytes with an existing reference, 309 bytes with a new one; with 60 % new references in early years ≈ 0.26 KB, falling towards 0.17 KB as corpus refs saturate (≤ 51,000 corpus refs ≈ 7 MB) | `DATABASE_DESIGN.md` §8 |
| Rows written per attempt | **[measured]** 6 with a new reference, 4 with an existing one → ≈ 5.2 at 60 % new; **[estimate]** + 0.8 for session/favourite/flag writes ≈ 6 | local D1 `rows_written`; no mutation log (`OFFLINE_SYNC.md` §4) |
| Rows read per attempt | ≈ 23: write batch **[measured]** 5; push read batch **[estimate]** ≈ 5 (target row, parent, ref, `meta`; CL-004); pull of the row by both devices **[measured]** ≈ 1 per row + **[estimate]** 1 for the reference join, × 2; one pull cycle's per-table probes **[measured]** 9 (1 per synced table when nothing changed) | local D1 `rows_read`; `API_DESIGN.md` §4–5 |
| Periodic reads | 2 devices × 40 pulls × 9 probes ≈ 720 per day | Sync triggers in `OFFLINE_SYNC.md` §5 |
| Requests per day | ≈ 2 × attempts (worst case: no debouncing, one push + one pull per attempt) + 120 (start-up, periodic pulls, 15-minute access-token refreshes, 2 devices) | `OFFLINE_SYNC.md` §5, `AUTHENTICATION.md` §5 |
| Session check per private request (CL-003) | **[estimate from the statements]** ≈ 2 rows read: the HMAC is checked first without D1, then one read `batch()` of the session row (primary key) and `meta.epoch` (primary key); no write (D-54) | `cloud/worker/src/auth.ts` |
| Refresh (D-56: only the tab holding the session refreshes, at most every 15 min while open, ≤ 48 in a 12-hour session) | **[estimate]** ≈ 5 rows read (session row + 4 `meta` rows for the new access token) and 1 conditional `UPDATE` (≈ 2 rows written: the row plus the `refresh_hash` UNIQUE index; `prev_refresh_hash` has no index) | `cloud/worker/src/signin.ts` |
| Sign-ins (D-56: after every reload, restart or 12 h) | **[estimate]** a few per device per day: each ≈ 3 requests (start, callback, session) and ≈ 4 rows written | `AUTHENTICATION.md` §8 |
| Sign-in (CL-003, rare) | **[estimate]** callback: 1 write batch (cleanup + 1 hand-off row); session: 1 read, 1 conditional update, cleanup + 1 session row, 4 `meta` rows read | `cloud/worker/src/signin.ts` |
| Devices | 2 (phone + computer) | Owner's personal use |

The 1,000-attempts scenario is a stress bound (about 1.4 minutes per exercise around the clock), not an expected
pattern.

## 3. Scenarios [estimate built on the measured rates above]

| Per day | 100 attempts | 500 attempts | 1,000 attempts |
|---|---|---|---|
| Attempts per year | 36,500 | 182,500 | 365,000 |
| Database growth per year (upper bound) | ~9.5 MB | ~47 MB | ~95 MB |
| Size after 1 / 5 / 10 years | 9.5 MB / 47 MB / 95 MB | 47 MB / 235 MB / 470 MB | 95 MB / 470 MB / 950 MB* |
| Rows written per day | ~600 (0.6 % of 100,000) | ~3,000 (3 %) | ~6,000 (6 %) |
| Rows read per day (normal sync) | ~3,000 (0.06 % of 5 M) | ~12,200 (0.24 %) | ~23,700 (0.5 %) |
| Worker requests per day (2 devices) | ~320 (0.3 % of 100,000) | ~1,100 (1.1 %) | ~2,100 (2.1 %) |
| Index share of storage | ~45 % | ~45 % | ~45 % |
| Time until 500 MB per database | > 50 years | ≈ 10.5 years | ≈ 5.3 years |

\* exceeds the 500 MB per-database limit; needs the archival step in §5 before that point.

The CL-003 session check adds ≈ 2 reads per private request — about +640 / +2,200 / +4,200 rows read a day in the
three columns, and refreshes add at most a few hundred reads and writes — so every column stays below 0.6 % of the
read quota and 7 % of the write quota.

Reading: daily quotas are not a constraint in any scenario. **Storage per database is the only limit a heavy,
long-term user reaches.** One exception to "reads are cheap": a full export or a full resync reads every row; at
1,000 attempts/day after 10 years (~3.7 million attempts) one full export would use ~75 % of a day's 5 million reads —
exports must be split by table/range at that size (CL-005 tooling).

## 4. CPU time and batch size [measured locally in CL-002]

Parsing and validating a 41 KB, 100-mutation push body: 0.38 ms median, 2.2 ms at the 99th percentile (Node V8, a
proxy for the Worker isolate; Free limit 10 ms). A 100-mutation write `batch()` of 300 statements (one D1 query
against the 50-per-invocation limit) succeeded in all 40 runs inside workerd, local median 14 ms and maximum 26 ms —
wall time on local SQLite, not CPU and not remote latency. The push cap then stayed at 100 mutations (50 since D-59,
below).

**Deployed staging, 2026-12-09 [measured, Cloudflare analytics, 104 requests]:** CPU p50 1.7 ms, p99 11.5 ms,
maximum 15.1 ms, 0 errors. The peaks fall in the minutes with sign-ins and first syncs; routine sync minutes stay at
1.6–2.8 ms. Above the 10 ms Free limit at the tail, yet not rejected — an open condition for production
(`CL-005_STAGING_REPORT.md` §9): attribute per route with `wrangler tail` and reduce it before relying on it.

**After D-59 (2026-12-10) [measured, Cloudflare analytics; `CL-005_CPU_OPTIMIZATION_REPORT.md`]:**
- **Cause.** D1 round trips and statements dominate Worker CPU: about 1.5–2.5 ms per round trip. A 100-mutation push
  ran about 500 statements and used 11–17 ms. A per-request configuration decode also defeated the `CryptoKey` caches.
- **Changes.**
  - The configuration is decoded once per isolate.
  - The owner check runs inside the sync routes' first batch.
  - The push is set-based: 2 D1 queries, about 10 statements.
  - Session creation and refresh use fewer round trips.
  - The push cap is 50.
- **Like-for-like benchmark** (same workload; the final code in two runs):

  | Code | p50 | p95 | p99 | Max |
  |---|---|---|---|---|
  | Before | 2.1 ms | 5.3 ms | 8.4 ms | 10.6 ms |
  | After, run 1 | 1.3 ms | 3.8 ms | 6.5 ms | 6.9 ms |
  | After, run 2 | 1.7 ms | 4.5 ms | 6.0 ms | 6.2 ms |

  0 errors and 0 `exceededCpu` in every run.
- **Cold isolates:** at most 8.3 ms (30 samples).
- **Real staging sign-in callback:** 3.2–5.4 ms, against 6.9–15.1 ms before.
- **Rows.** A push writes 1 meta row, n references and n favourites. One D1 query bound by a JSON array replaces n
  statements; it reads the same rows, through the unique indexes (checked by `EXPLAIN QUERY PLAN` in the tests).

## 5. Staying inside the Free plan

| Threshold (any day / any time) | Action |
|---|---|
| Rows written > 20,000/day, rows read > 1,000,000/day or requests > 20,000/day (20 %) | Investigate: a sync loop, a bug or abuse; consider `CLOUD_MODE=read-only` |
| Database > 300 MB (60 %) | Plan archival: export, then move attempts older than N years into a second "archive" database (10 databases, 5 GB per account allowed) or compact them into per-exercise summaries after an owner decision |
| Database > 400 MB (80 %) | Archive before adding features; no new indexes |
| Account storage > 3 GB | Owner review |

**Monitoring (CL-005).** No automated polling (CLI and API queries count against the same quotas). The owner checks:

| When | What | Where | Alert threshold |
|---|---|---|---|
| Weekly, with the backup | Rows read/written per day, storage | Dashboard → Storage & Databases → D1 → `algevia-personal` → Metrics; or `npx wrangler d1 info algevia-personal --config wrangler.deploy.jsonc --env production` | the 20 % / 60 % rows above |
| Weekly | Requests, errors, CPU time per invocation | Dashboard → Workers & Pages → `algevia-personal-api-production` → Metrics | > 20,000 requests/day; any Error 1027 (daily limit) or 1102 (CPU) |
| After each release | `node scripts/verify-worker.mjs <url> --mode on --schema <n>` | owner's machine | any FAIL |
| Always | The app's sync card (queue length, last sync, "Cloud unavailable") | the app | queue not draining for a day |

Usage e-mail notifications: the Workers pricing page mentions spending limits and e-mail alerts only for paid usage;
whether a Free account can set usage notifications was **not found** in the docs (CL-005 check) — the weekly manual
check above is the control.

**Quota exhaustion is handled, not paid for (CL-005, tested):**
- D1 daily limit: the Worker turns D1's error into `503 unavailable` with `Retry-After` = seconds to the next
  00:00 UTC reset (at least 60) — `unexpected()` in `cloud/worker/src/index.ts`, `test/validate.test.ts`. Other D1
  errors: `503`, `Retry-After: 60`. Never `500` with details.
- Workers daily limit: Cloudflare answers Error 1027 itself before the Worker runs; the app treats it like any failed
  request (backoff, queue kept).
- The client keeps the outbox, shows "Cloud unavailable — your work is saved on this device", caps one wait at 1 h and
  never discards data. Practice never needs the cloud.

**No paid upgrade is ever automatic:** the account stays on the Free plan, no payment method is added for this
project, and Wrangler/CI never run plan-changing commands. "Upgrading to the Workers Paid plan will remove these
limits" [doc] describes a manual owner action only. The deployment preflight (`scripts/preflight.mjs`) refuses
`limits`, `usage_model`, `placement`, routes and every other product binding (KV, R2, Queues, Durable Objects, AI,
…), so a deployment configuration cannot add a billable feature. If a limit is hit the cloud features pause; the app
keeps working offline.

**Fewer reads, writes and requests (already in the design):** no D1 query before an access token's HMAC is valid; no
write before the owner is proven; one read batch + one write batch per push; pulls probe one row per table when
nothing changed; sync runs on change (30 s debounce), on start-up, on reconnect and every 5 minutes only while
visible; `Cache-Control: no-store` so nothing private is cached anywhere.

## 6. What is not counted

GitHub Pages traffic and Actions minutes (unchanged by this track); GitHub OAuth (free); the owner's own backups.

## 7. Open points

- **Shared account:** confirm whether the Cloudflare account hosts other projects (Siravio is out of scope and must not
  be changed). The request quota is per account (verified above), so a shared account shares it. Recommended: a
  separate Free account for Algevia (`CL-005_RELEASE_GUIDE.md` §2).
- CL-002 measured storage per attempt, rows written/read per attempt mutation, change-feed probes, batch size and
  validation time (above). The remaining [estimate] rows become measured values in CL-006 (first month of real use).

## 8. Unfinished puzzles and learning progress (Algevia 4.0 Release Z, D-89)

**Measured on local D1** (`design-schema.test.ts`, a 20 KB crossword state): the first state of a puzzle writes 4 rows, each
later one and the end 3 (table row, `rev` index, revision counter); 6–10 rows are read.

**Computing time, measured on Cloudflare** (staging, 2026-12-29, synthetic data, a temporary copy of the Worker, Cloudflare analytics; the
Free plan allows 10 ms per request). All 197 requests were answered, also the ones above 10 ms; the analytics hold the time of 190.

| Request | Requests | Median | Highest |
|---|---|---|---|
| *Usual use* | | | |
| Push of one large crossword (16–20 KB) | 20 | 2.7 ms | 7.3 ms |
| Pull with nothing new | 13 | 1.2 ms | 2.3 ms |
| Pull with one large crossword | 10 | 1.3 ms | 1.8 ms |
| Push of a finished puzzle's end | 5 | 1.5 ms | 2.5 ms |
| Push of 50 flashcard records · pull of 200 | 8 · 7 | 3.0 · 1.8 ms | 3.7 · 2.4 ms |
| *Filled to the limits before the measurement: 200 KB per push, 20 puzzles and 20 sessions per page* | | | |
| Push of 147 KB, large crosswords | 10 | 10.0 ms | 13.8 ms |
| Pull page, 20 large crosswords (441 KB) | 10 | 6.6 ms | 12.5 ms |
| Pull page, 20 states near the size limit (989 KB), more than any puzzle type reaches | 10 | 14.1 ms | 21.7 ms |
| *Filled a little more than the limits since then allow: 64 KB per push, 8 puzzles and 8 sessions per page* | | | |
| Push of 60 KB, three of the largest crosswords | 10 | 6.2 ms | 8.7 ms |
| Push of 75 KB, 15 ordinary puzzles | 9 | 6.7 ms | 11.5 ms |
| Push of a session of 59 KB (200 questions) | 10 | 3.6 ms | 4.6 ms |
| Pull page, 8 of the largest crosswords (216 KB) | 10 | 6.3 ms | 7.1 ms |
| Pull page, 8 of the largest crosswords and 8 sessions of 20 KB (405 KB) | 5 | 5.6 ms | 7.1 ms |
| Pull page, 10 sessions of 59 KB (699 KB) | 10 | 7.0 ms | 10.6 ms |
| Pull page, 8 states at the size limit (504 KB), more than any puzzle type reaches | 8 | 11.6 ms | 16.6 ms |

Size is what counts: roughly 0.06 ms per KB of a push; per KB of a page 0.013 ms for puzzles and 0.005 ms for sessions, and 0.003 ms
per KB that the database reads for it. The limits are `PUSH_BYTES` in `app/frontend/src/cloud/protocol.ts` and `CHANGES_SNAPSHOT_LIMIT` and
`CHANGES_SESSION_LIMIT` in `cloud/worker/src/config.ts`; each side works with any value of the other. A new puzzle type whose states are much larger
than 20 KB needs this measurement again. The same work measured in Node on the development machine took 1.3 ms instead of 10: such a proxy says nothing
about the limit.

**Size.** A state takes 1.3–20.5 KB (measured per puzzle type), at most 48 KiB; the tombstone of an ended puzzle keeps no
board. A hundred unfinished puzzles stay below 2.1 MB of the 500 MB.

**Rate, per day.** A state is sent when a puzzle is left or hidden and otherwise at most every 2 minutes while it is played;
unchanged states are never sent. One cycle is a push and a pull.

| Use | States | Rows written | Requests | Rows read |
|---|---|---|---|---|
| Two hours of puzzles, 20 breaks | ~80 | ~240 (0.2 %) | ~160 (0.2 %) | ~2,000 (0.04 %) |
| Twelve hours on two devices, 200 breaks | ~920 | ~2,800 (2.8 %) | ~1,850 (1.9 %) | ~23,000 (0.5 %) |
| Around the clock on two devices (bound) | ~1,440 | ~4,300 (4.3 %) | ~2,900 (2.9 %) | ~36,000 (0.7 %) |

The table is an **[estimate]** from the measured rows and the limits in the code. Every line stays below the 20 % at which §5
asks for an investigation. Lesson and card records are written like other personal items (§2); a pull reads one more row
for each of the two tables, only when the device asked for them.
