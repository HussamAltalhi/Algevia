# D1 database design (documentation only)

Status: **design (CL-001). No database exists; no migration has been run.** The SQL below is the proposed starting
point for `cloud/worker/migrations/`. Each table is created by the phase that first needs it (§6), not all at once.

## 1. Principles

- **Private, mutable learning records only.** The published corpus (51,000 exercises, questions, answers, steps) is
  never stored in D1. A record points at an exercise by its natural key; the app shows the exercise from the public
  JSON or regenerates it.
- **Minimal and normalised.** One row per fact; derived data (schedules, scores, exam results, dashboards) is computed,
  not stored, unless measurement in a later phase proves it necessary.
- **Single owner.** No `users` table and no `user_id` column: the Worker admits only the owner (`AUTHENTICATION.md`).
  If multi-user were ever wanted it would be a new owner decision, not a migration.
- **Sync-ready.** Every synced row carries `rev` (server change number), `changed_at` (client time of the edit, ms
  UTC), `device_id`, and `deleted_at` (tombstone) — see `OFFLINE_SYNC.md`.
- **Bounded.** Every text column has a length check; JSON columns have a size check and are validated by the Worker
  before insert.
- **Time:** integers, milliseconds since 1970-01-01 UTC. **Ids** created on a device: 26-character ULIDs (sortable,
  no coordination). Server-only surrogate keys: `INTEGER PRIMARY KEY`.

## 2. Entities evaluated

| Proposed entity | Decision | Why |
|---|---|---|
| Owner identity | **No table.** The owner's GitHub numeric id is a Worker secret | One owner; a table would invite multi-user drift |
| Registered devices | `devices` | Sessions, sync attribution, revocation of a lost device |
| Sessions (auth) | `sessions`, `login_handoffs` | Revocable server-side sessions; one-time sign-in hand-off |
| Exercise reference | `exercise_refs` (server-internal) | Normalises the long natural key used by attempts, favourites, notes, flags, collections |
| Practice sessions | `practice_sessions` (kind `practice` / `exam` / `review`) | Groups attempts; holds an exam's configuration |
| Exercise attempts | `attempts` (append-only) | The core learning fact |
| Exam sessions and results | **Merged** into `practice_sessions` + `attempts` | A result is computed from the attempts of an `exam` session; storing it twice could disagree |
| Mistake bank | **Derived** from attempts (`incorrect`, `partial`, `revealed`) + `review_flags` | No duplicate list to keep consistent |
| Review schedules | **Derived** deterministically from attempt history + flags (CL-008) | Recomputable, explainable, conflict-free across devices |
| Favourite exercises | `favorites` | Mirrors today's LocalStorage favourites |
| Personal notes | `notes` | Free text, optionally attached to an exercise |
| Saved batches, collections | **Merged:** `collections` (kind `collection` / `saved_batch`) + `collection_items` | A saved batch is a collection with a generation spec |
| Study goals | `goals` | Small, explicit targets |
| Personal preferences | `preferences` (key → JSON) | Allow-listed synced settings only |
| Sync mutations | `mutations` (idempotency log, pruned after 30 days) | Duplicate/replayed pushes return the first result |
| Sync checkpoints | **No table.** Global `rev` counter in `meta`; each device keeps its own checkpoint locally | Server stays stateless per device |
| Deletion tombstones | **Column** `deleted_at` on synced tables, pruned after 180 days (`meta.tombstone_horizon`) | No second table to keep in step |
| Schema migration history | **Wrangler's** `d1_migrations` table | Built-in (`d1 migrations apply` records applied files) |

## 3. Referencing exercises

| Kind | Natural key stored in `exercise_refs` | Reproduction |
|---|---|---|
| Published (`corpus`) | `exercise_id` (e.g. `C01-A-L1-000001`), `fingerprint` (16 hex), `generator_version` (e.g. `C01-A@2.1.0`), `dataset_version` (e.g. `2.1.0`), `category`, `difficulty` | Load by id from the public chunks; if the fingerprint there differs, the exercise changed after the attempt — the UI says so and the attempt keeps its original meaning. The exact historical text is reproducible from the Git tag of that dataset version (CL-006 adds a `dataset-<version>` tag per release) |
| Generated (on demand) | `exercise_id` (prefixed id), `fingerprint`, `generator_version`, `seed`, `category`, `difficulty` | Regenerate with seed + engine version; a fingerprint mismatch flags an engine change |

Uniqueness: `(exercise_id, fingerprint, generator_version)` — the same id with a new fingerprint (after a corpus
rebuild) is a different, historical reference, never an overwrite.

## 4. Entity–relationship diagram

```mermaid
erDiagram
  devices ||--o{ sessions : "signs in"
  devices ||--o{ attempts : "recorded on"
  exercise_refs ||--o{ attempts : "of"
  practice_sessions |o--o{ attempts : "groups"
  exercise_refs ||--o| favorites : "is"
  exercise_refs |o--o{ notes : "about"
  exercise_refs ||--o| review_flags : "flagged"
  collections ||--o{ collection_items : "contains"
  exercise_refs ||--o{ collection_items : "listed"
  devices ||--o{ mutations : "sent"
  meta { text key PK }
  devices { text id PK }
  sessions { text token_hash PK }
  login_handoffs { text code_hash PK }
  exercise_refs { integer id PK }
  practice_sessions { text id PK }
  attempts { text id PK }
  favorites { integer ref_id PK }
  notes { text id PK }
  review_flags { integer ref_id PK }
  collections { text id PK }
  collection_items { text collection_id PK }
  goals { text id PK }
  preferences { text key PK }
  mutations { text id PK }
```

## 5. Proposed initial schema (SQL, SQLite dialect)

To confirm in CL-002 against local D1 (Miniflare/workerd): foreign-key enforcement default, `STRICT` table support,
partial-index support, `RETURNING`. The statements avoid all four where a portable form exists.

```sql
-- 0001_foundation.sql (CL-002)
CREATE TABLE meta (
  key   TEXT PRIMARY KEY CHECK (key IN ('rev', 'tombstone_horizon', 'schema')),
  value INTEGER NOT NULL
);
INSERT INTO meta (key, value) VALUES ('rev', 0), ('tombstone_horizon', 0), ('schema', 1);

CREATE TABLE devices (
  id           TEXT PRIMARY KEY CHECK (length(id) = 26),
  label        TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 60),
  created_at   INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  revoked_at   INTEGER
);

CREATE TABLE mutations (               -- idempotency log; rows older than 30 days are pruned
  id          TEXT PRIMARY KEY CHECK (length(id) = 26),
  device_id   TEXT NOT NULL REFERENCES devices(id),
  received_at INTEGER NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('applied', 'conflict', 'rejected')),
  result_rev  INTEGER
);
CREATE INDEX mutations_received ON mutations (received_at);

-- 0002_auth.sql (CL-003)
CREATE TABLE sessions (
  token_hash   TEXT PRIMARY KEY CHECK (length(token_hash) = 64),   -- hex SHA-256 of the bearer token
  device_id    TEXT NOT NULL REFERENCES devices(id),
  created_at   INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL,                                  -- absolute limit (90 days)
  last_used_at INTEGER NOT NULL,                                  -- idle limit (30 days); written at most hourly
  revoked_at   INTEGER
);
CREATE INDEX sessions_device ON sessions (device_id);

CREATE TABLE login_handoffs (          -- one-time code, 120 s, created only after the owner is verified
  code_hash  TEXT PRIMARY KEY CHECK (length(code_hash) = 64),
  challenge  TEXT NOT NULL CHECK (length(challenge) = 43),         -- base64url SHA-256 from the browser
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at    INTEGER
);

-- 0003_personal_core.sql (CL-004)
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
  ref_id     INTEGER PRIMARY KEY REFERENCES exercise_refs(id),
  device_id  TEXT NOT NULL,
  changed_at INTEGER NOT NULL,
  rev        INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX favorites_rev ON favorites (rev);

CREATE TABLE preferences (
  key        TEXT PRIMARY KEY CHECK (length(key) BETWEEN 1 AND 64),
  value      TEXT NOT NULL CHECK (length(value) <= 4096 AND json_valid(value)),
  device_id  TEXT NOT NULL,
  changed_at INTEGER NOT NULL,
  rev        INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX preferences_rev ON preferences (rev);

-- 0004_history.sql (CL-006)
CREATE TABLE practice_sessions (
  id         TEXT PRIMARY KEY CHECK (length(id) = 26),
  device_id  TEXT NOT NULL,
  kind       TEXT NOT NULL CHECK (kind IN ('practice', 'exam', 'review')),
  config     TEXT CHECK (config IS NULL OR (length(config) <= 4096 AND json_valid(config))),
  started_at INTEGER NOT NULL,
  ended_at   INTEGER,
  changed_at INTEGER NOT NULL,
  rev        INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX practice_sessions_rev ON practice_sessions (rev);

CREATE TABLE attempts (                 -- append-only; correction = tombstone + new attempt
  id          TEXT PRIMARY KEY CHECK (length(id) = 26),
  session_id  TEXT REFERENCES practice_sessions(id),
  ref_id      INTEGER NOT NULL REFERENCES exercise_refs(id),
  device_id   TEXT NOT NULL,
  outcome     TEXT NOT NULL CHECK (outcome IN ('correct', 'partial', 'incorrect', 'skipped', 'revealed')),
  duration_ms INTEGER CHECK (duration_ms IS NULL OR duration_ms BETWEEN 0 AND 86400000),
  answered_at INTEGER NOT NULL,
  changed_at  INTEGER NOT NULL,
  rev         INTEGER NOT NULL,
  deleted_at  INTEGER
);
CREATE INDEX attempts_rev ON attempts (rev);
CREATE INDEX attempts_ref_time ON attempts (ref_id, answered_at);
CREATE INDEX attempts_session ON attempts (session_id);

-- 0005_review.sql (CL-008)
CREATE TABLE review_flags (
  ref_id     INTEGER PRIMARY KEY REFERENCES exercise_refs(id),
  state      TEXT NOT NULL CHECK (state IN ('flagged', 'suspended')),
  reason     TEXT CHECK (reason IS NULL OR length(reason) <= 200),
  device_id  TEXT NOT NULL,
  changed_at INTEGER NOT NULL,
  rev        INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX review_flags_rev ON review_flags (rev);

-- 0006_organisation.sql (CL-010)
CREATE TABLE notes (
  id         TEXT PRIMARY KEY CHECK (length(id) = 26),
  ref_id     INTEGER REFERENCES exercise_refs(id),
  body       TEXT NOT NULL CHECK (length(body) <= 8000),
  device_id  TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  changed_at INTEGER NOT NULL,
  rev        INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX notes_rev ON notes (rev);
CREATE INDEX notes_ref ON notes (ref_id);

CREATE TABLE collections (
  id         TEXT PRIMARY KEY CHECK (length(id) = 26),
  kind       TEXT NOT NULL CHECK (kind IN ('collection', 'saved_batch')),
  name       TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  spec       TEXT CHECK (spec IS NULL OR (length(spec) <= 8192 AND json_valid(spec))),  -- saved batch: categories, levels, seed, quantity
  device_id  TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  changed_at INTEGER NOT NULL,
  rev        INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX collections_rev ON collections (rev);

CREATE TABLE collection_items (
  collection_id TEXT NOT NULL REFERENCES collections(id),
  ref_id        INTEGER NOT NULL REFERENCES exercise_refs(id),
  position      INTEGER NOT NULL CHECK (position >= 0),
  device_id     TEXT NOT NULL,
  changed_at    INTEGER NOT NULL,
  rev           INTEGER NOT NULL,
  deleted_at    INTEGER,
  PRIMARY KEY (collection_id, ref_id)
);
CREATE INDEX collection_items_rev ON collection_items (rev);

CREATE TABLE goals (
  id          TEXT PRIMARY KEY CHECK (length(id) = 26),
  metric      TEXT NOT NULL CHECK (metric IN ('attempts', 'minutes', 'correct', 'categories')),
  target      INTEGER NOT NULL CHECK (target BETWEEN 1 AND 100000),
  period      TEXT NOT NULL CHECK (period IN ('day', 'week', 'month')),
  scope       TEXT CHECK (scope IS NULL OR (length(scope) <= 1024 AND json_valid(scope))),
  active_from INTEGER NOT NULL,
  active_to   INTEGER,
  device_id   TEXT NOT NULL,
  changed_at  INTEGER NOT NULL,
  rev         INTEGER NOT NULL,
  deleted_at  INTEGER
);
CREATE INDEX goals_rev ON goals (rev);
```

Notes:
- `device_id` on synced tables is deliberately **not** a foreign key: a revoked and later pruned device must not make
  history unreadable.
- `rev` values come from `meta.rev`, incremented in the same D1 batch as the write (`OFFLINE_SYNC.md` §4); a batch
  runs as one SQLite transaction (Cloudflare D1 Worker API documentation, verified 2026-12-09).
- Indexes exist only for a query the API runs: `*_rev` for the change feed, `attempts_ref_time` for per-exercise
  history, `attempts_session` for exam/session views, `notes_ref` for exercise notes, `mutations_received` for pruning.
  Cloudflare counts an extra written row per index whose column a write touches, so every index costs writes
  (`COST_AND_CAPACITY.md`).

## 6. Rollout of tables by phase

| Migration | Phase | Tables |
|---|---|---|
| 0001 | CL-002 | `meta`, `devices`, `mutations` |
| 0002 | CL-003 | `sessions`, `login_handoffs` |
| 0003 | CL-004 | `exercise_refs`, `favorites`, `preferences` |
| 0004 | CL-006 | `practice_sessions`, `attempts` |
| 0005 | CL-008 | `review_flags` |
| 0006 | CL-010 | `notes`, `collections`, `collection_items`, `goals` |

Migration rules: forward-only numbered files; never edit an applied file; every migration is applied to a fresh local
database **and** to a copy of the previous schema with fixture data in CI; destructive changes (drop/rename) need a
backup export first and owner approval (`BACKUP_AND_RESTORE.md`).

## 7. Validation rules (Worker, before SQL)

Size of the whole request ≤ 256 KB; ≤ 100 mutations per push; ids match `^[0-9A-HJKMNP-TV-Z]{26}$`; timestamps within
`[2026-01-01, server now + 5 min]` (later values are clamped and flagged); exercise ids match the published id grammar
(`^[A-Z0-9-]{4,60}$`), fingerprints `^[0-9a-f]{8,64}$`; outcomes from the enum; preference keys from the allow-list
(`OFFLINE_SYNC.md` §8); JSON columns parsed and re-serialised (unknown keys dropped) before storage. D1's own limits
(100 bound parameters per query, 100 KB statement, 2 MB row) are never approached by these bounds.

## 8. Storage per record (estimate, not measured)

| Row | Data + key (bytes, est.) | With indexes and page overhead (est.) |
|---|---|---|
| `attempts` | ~110 | ~300 |
| `exercise_refs` | ~110 | ~200 (one per distinct exercise) |
| `mutations` (30-day window) | ~90 | ~160 |
| `favorites`, `review_flags` | ~50 | ~110 |
| `notes` | 60 + text | text + ~150 |

Growth scenarios are in `COST_AND_CAPACITY.md`; CL-002 replaces these estimates with measured sizes from a local
database filled with synthetic fixtures.
