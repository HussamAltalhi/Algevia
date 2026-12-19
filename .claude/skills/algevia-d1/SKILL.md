---
name: algevia-d1
description: >-
  Designs and checks Algevia's private Cloudflare D1 database (owner decision O-09): normalised minimal schema for
  personal learning records, forward-only migrations in cloud/worker/migrations, prepared SQL, indexes, row-read and
  row-write budgets on the Free plan, exercise references by id + fingerprint + generator/dataset version, tombstones,
  export and restore integrity. Use for any new table, column, index, migration, SQL query, data retention or archival
  rule, and whenever someone asks to store something in D1 or to put corpus data into a database.
---

# Algevia D1 (schema, migrations, SQL integrity)

## Purpose

Keep the private database small, correct and restorable. Design of record: `docs/cloud/DATABASE_DESIGN.md`; budgets:
`docs/cloud/COST_AND_CAPACITY.md`; sync columns and rules: `docs/cloud/OFFLINE_SYNC.md`; restore:
`docs/cloud/BACKUP_AND_RESTORE.md`.

Applied locally and in production (CL-002–CL-005, D-61; 0005 by D-62; 0006 by Release B; 0007 by Release F): `0001_foundation.sql` (`meta`), `0002_auth.sql` (`sessions`,
`login_handoffs`), `0003_personal_core.sql` (`exercise_refs`, `favorites`, `preferences`), `0004_memory_sessions.sql` (D-56: drops and
recreates `sessions` without `key_jwk`, with `prev_refresh_hash`; the only reviewed `DROP TABLE`, allowed by name in
`test/migrations.test.ts`; no personal data lived there), `0005_learning_results.sql` (D-62: `learning_sessions`, one JSON session document per row
(≤ 60 KiB), final once completed), `0006_personal_items.sql` (D-63 Release B, D-64: `personal_items`, one JSON item
document per row (≤ 32 KiB), kinds `review`/`pref`/`collection`/`note`/`test-template` by `CHECK`; schema 6), `0007_puzzle_sessions.sql` (D-68
Release F: `puzzle_sessions`, the logic-puzzle sessions, same columns and finality guard as `learning_sessions`;
`activity` any lowercase name except the four of `learning_sessions`, `mode` `play`; the Worker routes by activity
(`sessionTable` in `entities.ts`); schema 7). The next migration is `0008`; a new item kind needs one. Backups:
`cloud/worker/scripts/backup.mjs` (manifest with SHA-256, verify, restore into an isolated local D1 with `PRAGMA quick_check` —
D1 refuses `integrity_check`); drill `test/backup.test.ts`. Sync SQL lives in
`cloud/worker/src/sync.ts`: one read batch, one write batch per push (rev allocation + guarded upsert per mutation),
then one read batch; the change feed is one batch of per-table `rev` queries (`_LIVE` variants for snapshots).

## Activation

Any file under `cloud/worker/migrations`, any SQL string in `cloud/worker`, any change to the entity list, indexes,
retention (tombstones 180 days, recorded in `meta.horizon_rev`/`meta.horizon_time`), restore (`meta.epoch`) or archival; questions about database size, quotas, or "can we
keep X in D1".

## Required inputs

The CL task; the current schema (applied migrations); the query that needs a new index or column; measured or
estimated row counts.

## Mandatory constraints

1. **No corpus in D1.** Exercises are referenced through `exercise_refs` with `(exercise_id, fingerprint,
   generator_version)` unique, plus `dataset_version` (corpus) or `seed` (generated). Never store questions, answers or
   steps. Never change corpus ids, fingerprints or answers to suit the database.
2. **No `users` table, no multi-tenant columns.** Single owner (see `algevia-cloud`).
3. **Derived data stays derived** (mistake bank, schedules, exam results, dashboards) unless a measured need and an
   owner decision say otherwise.
4. **Synced tables** carry `rev`, `changed_at`, `device_id`, `mutation_id`, `deleted_at` and an index on `rev`; `rev`
   comes from `meta.rev` in the same `batch()`. No mutation log and no device registry: idempotency comes from
   insert-by-id, last-writer-wins guards and the stored `mutation_id` (`docs/cloud/OFFLINE_SYNC.md` §4). The change
   feed reads one statement per table in a read `batch()` — D1 allows at most 5 `SELECT` terms in a compound
   statement, so no `UNION ALL` across synced tables.
5. **Every index pays for itself**: name the query it serves; Cloudflare counts an extra written row per index whose
   column a write touches, and rows *scanned* as reads.
6. **Bounded columns**: length/range `CHECK`s on every text and number; JSON columns `json_valid` + size cap, validated
   and re-serialised by the Worker.
7. **Migrations are forward-only**; never edit an applied file; destructive steps only after an export and owner
   approval.
8. **Prepared statements only**; identifiers never from input; `exec()` only in migrations/maintenance.

## Workflow

1. State the need (query or record) and check whether an existing table or a derived computation covers it.
2. Write the migration `NNNN_<name>.sql` and update `docs/cloud/DATABASE_DESIGN.md` (entity table, SQL, ER diagram,
   phase table) in the same change.
3. Add tests: migration applies to an empty local database and to the previous schema filled with synthetic fixtures;
   constraint violations rejected; foreign keys checked (`PRAGMA foreign_key_check`); `EXPLAIN QUERY PLAN` of each new
   query uses the intended index.
4. Recompute the row-write/read and storage estimates for the change in `docs/cloud/COST_AND_CAPACITY.md`, labelled
   estimate or measured.

## Verification

Local D1 only: in `cloud/worker`, `npm test` applies every migration through Wrangler (`--local --persist-to` a
temporary folder) twice and compares the schema, checks constraints, batch transactions and injection resistance, and
applies the design schema of `docs/cloud/DATABASE_DESIGN.md` §5 with row-count measurements; `npm run db:reset`
rebuilds the local development database. Export → drop → re-create → import →
identical row counts and max `rev` (restore drill). `PRAGMA integrity_check` returns `ok`. No `--remote` command
without owner approval.

## Definition of Done

Migration + docs + tests in one change; query plans checked; budgets updated; restore drill still passes; no real
personal data in fixtures or in the repository.

## Prohibited

Importing the published corpus or the legacy SQLite databases into D1; ORMs or query builders; dynamic SQL from user
input; editing applied migrations; dropping or rewriting data without a fresh export and owner approval; committing
`.sql` exports or Wrangler state; running remote commands (they also count against quotas) without approval.

## Depends on

`algevia-cloud` (Worker boundaries, auth), `algevia-sync` (what clients send), `math-integrity` (meaning of ids,
fingerprints, versions), `regression-gate`.
