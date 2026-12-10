-- 0003_personal_core.sql (CL-004): exercise references, favourites and synced preferences
-- (docs/cloud/DATABASE_DESIGN.md §3 and §5, docs/cloud/OFFLINE_SYNC.md §4). Every synced row carries rev (server change
-- number, from meta.rev in the same batch), changed_at + device_id (last-writer-wins tuple), mutation_id (duplicate
-- detection) and deleted_at (tombstone). The corpus itself is never stored here: a reference is a natural key only.
-- Forward-only: never edit this file after it has been applied anywhere; add a new numbered migration instead.

CREATE TABLE exercise_refs (
  id                INTEGER PRIMARY KEY,
  kind              TEXT NOT NULL CHECK (kind IN ('corpus', 'generated')),
  exercise_id       TEXT NOT NULL CHECK (length(exercise_id) BETWEEN 4 AND 60),
  fingerprint       TEXT NOT NULL CHECK (length(fingerprint) BETWEEN 8 AND 64),
  generator_version TEXT NOT NULL CHECK (length(generator_version) BETWEEN 3 AND 40),
  dataset_version   TEXT CHECK (dataset_version IS NULL OR length(dataset_version) <= 20),
  seed              TEXT CHECK (seed IS NULL OR length(seed) <= 300),
  category          TEXT NOT NULL CHECK (length(category) BETWEEN 2 AND 12),
  difficulty        INTEGER NOT NULL CHECK (difficulty BETWEEN 1 AND 5),
  CHECK ((kind = 'corpus' AND dataset_version IS NOT NULL) OR (kind = 'generated' AND seed IS NOT NULL)),
  UNIQUE (exercise_id, fingerprint, generator_version)
);

CREATE TABLE favorites (
  ref_id      INTEGER PRIMARY KEY REFERENCES exercise_refs(id),
  device_id   TEXT NOT NULL CHECK (length(device_id) = 26),
  mutation_id TEXT NOT NULL CHECK (length(mutation_id) = 26),
  changed_at  INTEGER NOT NULL,
  rev         INTEGER NOT NULL,
  deleted_at  INTEGER
);
CREATE INDEX favorites_rev ON favorites (rev);

CREATE TABLE preferences (
  key         TEXT PRIMARY KEY CHECK (length(key) BETWEEN 1 AND 64),
  value       TEXT NOT NULL CHECK (length(value) <= 4096 AND json_valid(value)),
  device_id   TEXT NOT NULL CHECK (length(device_id) = 26),
  mutation_id TEXT NOT NULL CHECK (length(mutation_id) = 26),
  changed_at  INTEGER NOT NULL,
  rev         INTEGER NOT NULL,
  deleted_at  INTEGER
);
CREATE INDEX preferences_rev ON preferences (rev);
