-- 0007_puzzle_sessions.sql (Algevia 3.0 Release F, D-68): the owner's results for the new logic puzzles (Kakuro-style
-- sums, nonograms, arithmetic cages, Futoshiki, magic squares, cryptarithms and later puzzle types) — one row per play
-- session, the same document and sync columns as learning_sessions (0005). A separate table because the activity
-- list of learning_sessions is a CHECK constraint that SQLite cannot change without rebuilding the table; this
-- migration touches no existing table or row. The Worker decides which activities are allowed (src/entities.ts);
-- the constraint here only keeps the four activities of 0005 out and the name short and plain.
-- Additive only: no existing table is changed. Forward-only: never edit this file after it has been applied anywhere.

CREATE TABLE puzzle_sessions (
  id          TEXT PRIMARY KEY CHECK (length(id) = 26),
  activity    TEXT NOT NULL CHECK (length(activity) BETWEEN 3 AND 24 AND activity NOT GLOB '*[^a-z]*' AND activity NOT IN ('math', 'sudoku', 'crossword', 'wordsearch')),
  mode        TEXT NOT NULL CHECK (mode = 'play'),
  status      TEXT NOT NULL CHECK (status IN ('active', 'completed', 'abandoned')),
  started_at  INTEGER NOT NULL CHECK (typeof(started_at) = 'integer'),
  body        TEXT NOT NULL CHECK (length(body) <= 61440 AND json_valid(body)),
  device_id   TEXT NOT NULL CHECK (length(device_id) = 26),
  mutation_id TEXT NOT NULL CHECK (length(mutation_id) = 26),
  changed_at  INTEGER NOT NULL,
  rev         INTEGER NOT NULL,
  deleted_at  INTEGER
);
CREATE INDEX puzzle_sessions_rev ON puzzle_sessions (rev);
