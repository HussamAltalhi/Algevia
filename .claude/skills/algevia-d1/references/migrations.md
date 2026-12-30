# D1: applied migrations and SQL modules

Applied locally and in production (CL-002–CL-005, D-61; 0005 by D-62; 0006 by Release B; 0007 by Release F; 0008 with Release Z, before its site; on staging since 2026-12-30): `0001_foundation.sql` (`meta`), `0002_auth.sql` (`sessions`,
`login_handoffs`), `0003_personal_core.sql` (`exercise_refs`, `favorites`, `preferences`), `0004_memory_sessions.sql` (D-56: drops and
recreates `sessions` without `key_jwk`, with `prev_refresh_hash`; the only reviewed `DROP TABLE`, allowed by name in
`test/migrations.test.ts`; no personal data lived there), `0005_learning_results.sql` (D-62: `learning_sessions`, one JSON session document per row
(≤ 60 KiB), final once completed), `0006_personal_items.sql` (D-63 Release B, D-64: `personal_items`, one JSON item
document per row (≤ 32 KiB), kinds `review`/`pref`/`collection`/`note`/`test-template` by `CHECK`; schema 6), `0007_puzzle_sessions.sql` (D-68
Release F: `puzzle_sessions`, the logic-puzzle sessions, same columns and finality guard as `learning_sessions`;
`activity` any lowercase name except the four of `learning_sessions`, `mode` `play`; the Worker routes by activity
(`sessionTable` in `entities.ts`); schema 7), `0008_learning_and_puzzles.sql` (D-89 Release Z: `puzzle_snapshots`, one row per unfinished
puzzle, write guarded by the base revision, an end is a tombstone; `learning_items`, the columns of `personal_items` and `base_rev` for the kinds the Worker
lists in `LEARNING_ITEM_KINDS`; schema 8). The next migration is `0009`; a new kind of `learning_items` needs none. Backups:
`cloud/worker/scripts/backup.mjs` (manifest with SHA-256, verify, restore into an isolated local D1 with `PRAGMA quick_check` —
D1 refuses `integrity_check`); drill `test/backup.test.ts`. Sync SQL lives in
`cloud/worker/src/sync.ts`: one read batch, one write batch per push (rev allocation + guarded upsert per mutation),
then one read batch; the change feed is one batch of per-table `rev` queries (`_LIVE` variants for snapshots).
