---
name: algevia-d1
description: >-
  Designs and checks Algevia's private Cloudflare D1 database (owner decision O-09): minimal schema for
  personal learning records, forward-only migrations in cloud/worker/migrations, prepared SQL, indexes against
  the Free plan's row budgets, exercise references, tombstones, export and restore. Use for any new table,
  column, index, migration, SQL query, item kind, retention or archival rule in the Worker, and whenever
  someone asks to store something in D1 or to put exercises, lessons or other published content into a
  database. The learner's SQL sandbox is not this database.
---

# Algevia D1 (schema, migrations, SQL integrity)

## Purpose

Keep the private database small, correct and restorable. Design of record: `docs/cloud/DATABASE_DESIGN.md`; budgets:
`docs/cloud/COST_AND_CAPACITY.md`; sync columns and rules: `docs/cloud/OFFLINE_SYNC.md`; restore:
`docs/cloud/BACKUP_AND_RESTORE.md`. Applied migrations: [references/migrations.md](references/migrations.md).

## When to use

Any file under `cloud/worker/migrations`, any SQL string in `cloud/worker`, any change to the entity list, indexes,
retention (tombstones 180 days, recorded in `meta.horizon_rev`/`meta.horizon_time`), restore (`meta.epoch`) or archival; questions about database size, quotas, or "can we
keep X in D1".

Works with: `algevia-cloud` (Worker boundaries, auth), `algevia-sync` (what clients send), `math-integrity` (meaning of ids,
fingerprints, versions), `regression-gate`.

## Inputs

The CL task; the current schema (applied migrations); the query that needs a new index or column; measured or
estimated row counts.

- `docs/cloud/DATABASE_DESIGN.md`, `docs/cloud/COST_AND_CAPACITY.md`, [references/migrations.md](references/migrations.md).

## Constraints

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
9. **Educational content never enters D1 either** (lessons, glossary, formulas, search index): it is published as files.
   D1 may hold only personal records about it, by stable content id.
10. **Unfinished puzzles (G06):** bounded rows (one live snapshot per session plus conflict copies), size cap per
    snapshot, removed when the session ends. Reuse `personal_items` or `puzzle_sessions` if their rules fit; an
    additive migration only if they do not, with the reason written down.

### Prohibited

Importing the published corpus or the legacy SQLite databases into D1; ORMs or query builders; dynamic SQL from user
input; editing applied migrations; dropping or rewriting data without a fresh export and owner approval; committing
`.sql` exports or Wrangler state; running remote commands (they also count against quotas) without approval.

## Workflow

1. State the need (query or record) and check whether an existing table or a derived computation covers it.
2. Write the migration `NNNN_<name>.sql` and update `docs/cloud/DATABASE_DESIGN.md` (entity table, SQL, ER diagram,
   phase table) in the same change.
3. Add tests: migration applies to an empty local database and to the previous schema filled with synthetic fixtures;
   constraint violations rejected; foreign keys checked (`PRAGMA foreign_key_check`); `EXPLAIN QUERY PLAN` of each new
   query uses the intended index.
4. Recompute the row-write/read and storage estimates for the change in `docs/cloud/COST_AND_CAPACITY.md`, labelled
   estimate or measured.

## Validation

`cd cloud/worker && npm run check` (type check, format, tests on local D1, hygiene, licences).

Local D1 only: in `cloud/worker`, `npm test` applies every migration through Wrangler (`--local --persist-to` a
temporary folder) twice and compares the schema, checks constraints, batch transactions and injection resistance, and
applies the design schema of `docs/cloud/DATABASE_DESIGN.md` §5 with row-count measurements; `npm run db:reset`
rebuilds the local development database. Export → drop → re-create → import →
identical row counts and max `rev` (restore drill). `PRAGMA integrity_check` returns `ok`. No `--remote` command
without owner approval.

## Output

Migration + docs + tests in one change; query plans checked; budgets updated; restore drill still passes; no real
personal data in fixtures or in the repository.

## Failure conditions

- A migration edited after it was applied, or one that drops or rewrites data without an export and owner approval.
- A query that scans a table on every sync, or an index no query uses.
- SQL built from input, a `--remote` command, or a real record in a fixture, without approval.
- An estimate of daily rows above the Free plan, or presented as a measurement.
- A schema change without its row in `docs/cloud/DATABASE_DESIGN.md`.

## Examples

- **Right:** "Sync lesson bookmarks" → check whether `personal_items` with a new kind is enough, migration `0008` only for
  the `CHECK` list, estimate rows, test upgrade from the previous schema with synthetic rows.
- **Right:** "Which index does this query use?" → `EXPLAIN QUERY PLAN` on local D1, with the result.
- **Wrong:** loading the glossary into D1 to search it with `LIKE`.
- **Wrong:** editing `0006_personal_items.sql` to add a kind.
