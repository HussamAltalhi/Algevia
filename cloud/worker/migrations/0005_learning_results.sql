-- 0005_learning_results.sql (FB-07, owner feedback D-62): the owner's learning results — practice, test and puzzle
-- sessions — one row per session (docs/cloud/DATABASE_DESIGN.md §5, docs/ASSESSMENT.md §5). `body` is the session
-- document exactly as the app stores it on the device (exercise references, typed answers, outcomes, timing and the
-- computed summary; never exercise text, answers or solutions from the corpus). The columns beside it are what the
-- server needs without reading the body: the kind of session, whether it is final (a completed session is never
-- overwritten, only deleted) and the usual sync columns (rev, changed_at + device_id, mutation_id, deleted_at).
-- Additive only: no existing table is changed. Forward-only: never edit this file after it has been applied anywhere.

CREATE TABLE learning_sessions (
  id          TEXT PRIMARY KEY CHECK (length(id) = 26),
  activity    TEXT NOT NULL CHECK (activity IN ('math', 'sudoku', 'crossword', 'wordsearch')),
  mode        TEXT NOT NULL CHECK (mode IN ('practice', 'test', 'play')),
  status      TEXT NOT NULL CHECK (status IN ('active', 'completed', 'abandoned')),
  started_at  INTEGER NOT NULL CHECK (typeof(started_at) = 'integer'),
  body        TEXT NOT NULL CHECK (length(body) <= 61440 AND json_valid(body)),
  device_id   TEXT NOT NULL CHECK (length(device_id) = 26),
  mutation_id TEXT NOT NULL CHECK (length(mutation_id) = 26),
  changed_at  INTEGER NOT NULL,
  rev         INTEGER NOT NULL,
  deleted_at  INTEGER
);
CREATE INDEX learning_sessions_rev ON learning_sessions (rev);
