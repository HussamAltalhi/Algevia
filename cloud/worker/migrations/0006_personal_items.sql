-- 0006_personal_items.sql (Algevia 3.0 Release B, D-63): the owner's personal items — review marks, goals, Smart
-- Practice and test settings, collections, notes and test templates — one row per item (docs/cloud/DATABASE_DESIGN.md
-- §5). `body` is the item document exactly as the app stores it on the device ({id, kind, updatedAt, data}); never
-- exercise text, answers or solutions from the corpus. One generic table instead of one per kind (D-63): every kind
-- has the same sync rules (last writer wins by (changed_at, device_id), deletions are tombstones whose body is '{}').
-- Additive only: no existing table is changed. Forward-only: never edit this file after it has been applied anywhere.

CREATE TABLE personal_items (
  id          TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 160),
  kind        TEXT NOT NULL CHECK (kind IN ('review', 'pref', 'collection', 'note', 'test-template')),
  body        TEXT NOT NULL CHECK (length(body) <= 32768 AND json_valid(body)),
  device_id   TEXT NOT NULL CHECK (length(device_id) = 26),
  mutation_id TEXT NOT NULL CHECK (length(mutation_id) = 26),
  changed_at  INTEGER NOT NULL,
  rev         INTEGER NOT NULL,
  deleted_at  INTEGER
);
CREATE INDEX personal_items_rev ON personal_items (rev);
