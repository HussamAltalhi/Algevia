-- Migration 0001 (CL-002): server counters for the change feed (docs/cloud/DATABASE_DESIGN.md §5).
-- rev          global change number, incremented in the same batch() as every applied write
-- epoch        changes on every restore, so devices re-push and take a fresh snapshot (docs/cloud/OFFLINE_SYNC.md §7)
-- horizon_rev  newest pruned tombstone rev; a change-feed checkpoint below it gets 410 (docs/cloud/API_DESIGN.md §5)
-- horizon_time newest pruned tombstone changed_at; older mutations are rejected (docs/cloud/OFFLINE_SYNC.md §4)
-- Forward-only: never edit this file after it has been applied anywhere; add a new numbered migration instead.
CREATE TABLE meta (
  key   TEXT PRIMARY KEY CHECK (key IN ('rev', 'epoch', 'horizon_rev', 'horizon_time')),
  value INTEGER NOT NULL CHECK (typeof(value) = 'integer' AND value >= 0)
);
INSERT INTO meta (key, value) VALUES ('rev', 0), ('epoch', 1), ('horizon_rev', 0), ('horizon_time', 0);
