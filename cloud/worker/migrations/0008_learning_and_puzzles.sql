-- 0008_learning_and_puzzles.sql (Algevia 4.0 Release Z, D-89): two additive tables, each behind its own consent on the
-- device (docs/cloud/OFFLINE_SYNC.md §18–§19).
--  puzzle_snapshots: one row per unfinished puzzle that the owner continues on several devices (G06). `body` is the
--    snapshot as the app stores it (session and play record), never a corpus exercise. A write must name the revision it
--    continues (the Worker compares it with `rev`); `base_rev` keeps what the writer knew. An ended puzzle keeps only a
--    tombstone: `ended` says how, `body` is '{}'.
--  learning_items: progress in lessons, flashcards, diagnostics and revision sessions, and educational bookmarks, with
--    the columns of personal_items (0006) and `base_rev`: two devices add to the same record, so a write that does not know
--    the current revision never replaces it; the device joins the two and sends the result. A separate table because the
--    kind list of 0006 is a CHECK constraint that SQLite cannot change without rebuilding the table; here the Worker's
--    list decides (src/entities.ts).
-- Additive only: no existing table is changed. Forward-only: never edit this file after it has been applied anywhere.

CREATE TABLE puzzle_snapshots (
  id          TEXT PRIMARY KEY CHECK (length(id) = 26),
  activity    TEXT NOT NULL CHECK (length(activity) BETWEEN 3 AND 24 AND activity NOT GLOB '*[^a-z]*' AND activity <> 'math'),
  ended       TEXT CHECK (ended IS NULL OR ended IN ('completed', 'abandoned', 'deleted')),
  base_rev    INTEGER NOT NULL CHECK (typeof(base_rev) = 'integer' AND base_rev >= 0),
  body        TEXT NOT NULL CHECK (length(body) <= 49152 AND json_valid(body)),
  device_id   TEXT NOT NULL CHECK (length(device_id) = 26),
  mutation_id TEXT NOT NULL CHECK (length(mutation_id) = 26),
  changed_at  INTEGER NOT NULL,
  rev         INTEGER NOT NULL,
  deleted_at  INTEGER,
  CHECK ((ended IS NULL) = (deleted_at IS NULL))
);
CREATE INDEX puzzle_snapshots_rev ON puzzle_snapshots (rev);

CREATE TABLE learning_items (
  id          TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 160),
  kind        TEXT NOT NULL CHECK (length(kind) BETWEEN 3 AND 24 AND kind NOT GLOB '*[^a-z-]*' AND kind NOT IN ('review', 'pref', 'collection', 'note', 'test-template')),
  base_rev    INTEGER NOT NULL CHECK (typeof(base_rev) = 'integer' AND base_rev >= 0),
  body        TEXT NOT NULL CHECK (length(body) <= 32768 AND json_valid(body)),
  device_id   TEXT NOT NULL CHECK (length(device_id) = 26),
  mutation_id TEXT NOT NULL CHECK (length(mutation_id) = 26),
  changed_at  INTEGER NOT NULL,
  rev         INTEGER NOT NULL,
  deleted_at  INTEGER
);
CREATE INDEX learning_items_rev ON learning_items (rev);
