# Cost and capacity (Free plan)

Status: **CL-001 analysis.** Facts are labelled **[doc]** with the source and check date; everything else is an
**[estimate]** from the schema in `DATABASE_DESIGN.md` and must be replaced by measurements in CL-002 (synthetic
fixtures) and CL-006 (real use). Target recurring cost: **USD 0 / SAR 0**.

## 1. Official Free-plan limits (all checked 2026-12-09)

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
quota is treated as shared by all Workers of the account [to confirm in CL-005]. If another project (for example
Siravio) uses the same account, it shares them — see §7.

## 2. Model assumptions [estimate]

| Item | Value | Basis |
|---|---|---|
| Storage per attempt | 0.42 KB in early years (0.30 KB attempt + indexes, plus 0.6 × 0.20 KB for a new `exercise_refs` row), falling towards 0.30 KB as refs saturate (≤ 51,000 corpus refs ≈ 10 MB) | `DATABASE_DESIGN.md` §8 |
| Rows written per attempt | ≈ 13: attempt 1 + 4 indexes (PK, rev, ref/time, session) = 5; `meta.rev` 1; `mutations` 3 (row, PK, time index); new ref 2 × 0.6 ≈ 1.2; later pruning of the mutation 3 | Cloudflare counting rule above |
| Rows read per attempt | ≈ 8: session lookup share, idempotency probe, ref lookup, `meta.rev`, pull by own device, pull by a second device | API design |
| Requests per device per day | ≈ 1.3 × attempts/day + 40 (one push per attempt when solving on paper at ~1.5 min per exercise, pulls every 5 min while active, start-up) | Sync triggers in `OFFLINE_SYNC.md` §5 |
| Devices | 2 (phone + computer) | Owner's personal use |

## 3. Scenarios [estimate]

| Per day | 100 attempts | 500 attempts | 1,000 attempts |
|---|---|---|---|
| Attempts per year | 36,500 | 182,500 | 365,000 |
| Database growth per year | ~15 MB | ~77 MB | ~153 MB |
| Size after 1 / 5 / 10 years | 15 MB / 77 MB / 153 MB | 77 MB / 383 MB / 767 MB* | 153 MB / 767 MB* / 1.5 GB* |
| Rows written per day | ~1,300 (1.3 % of 100,000) | ~6,600 (6.6 %) | ~13,200 (13 %) |
| Rows read per day (normal sync) | ~1,500 (0.03 % of 5 M) | ~7,000 (0.14 %) | ~13,000 (0.3 %) |
| Worker requests per day (2 devices) | ~350 (0.35 % of 100,000) | ~1,400 (1.4 %) | ~2,700 (2.7 %) |
| Sync overhead (mutation log, 30-day window) | ~0.6 MB | ~2.4 MB | ~4.8 MB |
| Index share of storage | ~45 % | ~45 % | ~45 % |
| Time until 500 MB per database | > 30 years | ≈ 6.5 years | ≈ 3.3 years |

\* exceeds the 500 MB per-database limit; needs the archival step in §5 before that point.

Reading: daily quotas are not a constraint in any scenario. **Storage per database is the only limit a heavy,
long-term user reaches.** One exception to "reads are cheap": a full export or a full resync reads every row; at
1,000 attempts/day after 10 years (~3.7 million attempts) one full export would use ~75 % of a day's 5 million reads —
exports must be split by table/range at that size (CL-005 tooling).

## 4. CPU time [estimate, to measure]

A 100-mutation push parses ~50 KB of JSON, validates it and hashes one token. Expected well below 10 ms of CPU;
waiting for D1 is I/O. CL-002 measures the 99th percentile locally; if it approaches 5 ms the batch cap drops to 50.

## 5. Staying inside the Free plan

| Threshold (any day / any time) | Action |
|---|---|
| Rows written > 20,000/day, rows read > 1,000,000/day or requests > 20,000/day (20 %) | Investigate: a sync loop, a bug or abuse; consider `CLOUD_MODE=read-only` |
| Database > 300 MB (60 %) | Plan archival: export, then move attempts older than N years into a second "archive" database (10 databases, 5 GB per account allowed) or compact them into per-exercise summaries after an owner decision |
| Database > 400 MB (80 %) | Archive before adding features; no new indexes |
| Account storage > 3 GB | Owner review |

Monitoring: Cloudflare dashboard (Workers & D1 analytics) and `npx wrangler d1 info algevia-personal` monthly — CLI
queries count against quotas, so no automated polling. The app shows the outbox length and last sync time.

**No paid upgrade is ever automatic:** the account stays on the Free plan, no payment method is added for this
project, and Wrangler/CI never run plan-changing commands. If a limit is hit the cloud features pause; the app keeps
working offline.

## 6. What is not counted

GitHub Pages traffic and Actions minutes (unchanged by this track); GitHub OAuth (free); the owner's own backups.

## 7. Open points

- **Shared account:** confirm whether the Cloudflare account hosts other projects (Siravio is out of scope and must not
  be changed). Recommended: a separate Free account for Algevia, so quotas and blast radius stay separate.
- All [estimate] rows above become measured values in CL-002 (fixture sizes) and CL-006 (first month of real use).
