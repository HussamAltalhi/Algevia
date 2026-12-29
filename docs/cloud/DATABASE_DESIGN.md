# D1 database design (documentation only)

Status: **design (CL-001, revised after the CL-001 review on 2026-12-09); migrations 0001–0003 implemented and run on
local D1 only (CL-002–CL-004). Since D-61 the production database `algevia-personal` exists; later additive
migrations (0005–0008) are recorded in `docs/PROGRESS.md`.** The SQL below is the starting point for
`cloud/worker/migrations/`. Each table is created by the phase
that first needs it (§6), not all at once.

## 1. Principles

- **Private, mutable learning records only.** The published corpus (61,500 mathematics and 9,000 Computer Science exercises, questions, answers, steps) is
  never stored in D1. A record points at an exercise by its natural key; the app shows the exercise from the public
  JSON or regenerates it.
- **Minimal.** One row per fact; derived data (schedules, scores, exam results, dashboards) is computed in the browser,
  not stored. An index exists only for a query the Worker runs; today those are the change feed (`rev`), session
  lookup and the exercise-reference upsert.
- **Single owner.** No `users` table, no `user_id` column, no device registry: the Worker admits only the owner
  (`AUTHENTICATION.md`); a signed-in browser is a row in `sessions`.
- **Sync-ready.** Every synced row carries `rev` (server change number), `changed_at` (client time of the edit, ms
  UTC), `device_id` (random id chosen by the browser, used only as a tie-break and label), `mutation_id` (the last
  mutation applied, for duplicate detection) and `deleted_at` (tombstone) — see `OFFLINE_SYNC.md`.
- **Bounded.** Every text column has a length check; JSON columns have a size check and are validated by the Worker
  before insert.
- **Time:** integers, milliseconds since 1970-01-01 UTC. **Ids** created in the browser: 26-character ULIDs.
  Server-only surrogate keys: `INTEGER PRIMARY KEY`.

## 2. Entities evaluated

| Proposed entity | Decision | Why |
|---|---|---|
| Owner identity | **No table.** The owner's GitHub numeric id is a Worker secret | One owner; a table would invite multi-user drift |
| Registered devices | **No table.** A signed-in browser is a `sessions` row (with a label); records carry a browser-chosen `device_id` without a foreign key | Two or three browsers do not need a registry; revoking the session is revoking the device |
| Sessions (auth) | `sessions`, `login_handoffs` | Revocable refresh tokens; one-time sign-in hand-off |
| Exercise reference | `exercise_refs` (server-internal) | Normalises the long natural key used by attempts, favourites, notes, flags, collections |
| Practice sessions | `practice_sessions` (kind `practice` / `exam` / `review`) | Groups attempts; holds an exam's configuration |
| Exercise attempts | `attempts` (insert-only) | The core learning fact |
| Exam sessions and results | **Merged** into `practice_sessions` + `attempts` | A result is computed from the attempts of an `exam` session; storing it twice could disagree |
| Mistake bank | **Derived** from attempts (`incorrect`, `partial`, `revealed`) + `review_flags` | No duplicate list to keep consistent |
| Review schedules | **Derived** deterministically from attempt history + flags (CL-008) | Recomputable, explainable, conflict-free across devices |
| Favourite exercises | `favorites` | Mirrors today's LocalStorage favourites |
| Personal notes | `notes` | Free text, optionally attached to an exercise |
| Saved batches, collections | **Merged:** `collections` (kind `collection` / `saved_batch`) + `collection_items` | A saved batch is a collection with a generation spec |
| Study goals | `goals` | Small, explicit targets |
| Personal preferences | `preferences` (key → JSON) | Allow-listed synced settings only |
| Unfinished puzzles (G06, D-89) | `puzzle_snapshots`: one document per unfinished puzzle, tombstone when it ends | `puzzle_sessions` holds results, which are final and last-writer-wins; a snapshot needs a base revision and conflicts instead. Two consents also need two rows |
| Lesson, flashcard, diagnostic and revision records, bookmarks (D-89) | `learning_items`: the columns of `personal_items` and `base_rev` | Two devices add to one record, so a write names the revision it continues. The kind list of `personal_items` is a `CHECK` that only a rebuild could change; a rebuild would touch existing records |
| Sync mutations | **No table.** Writes are idempotent by construction (insert-by-id, last-writer-wins upserts) and each row keeps the `mutation_id` it was last written by | A log plus its pruning would cost more writes than every other part of a push |
| Sync checkpoints | **No table.** `meta.rev` (global counter) and `meta.epoch` (changes on restore); each browser keeps its own checkpoint | Server stays stateless per browser |
| Deletion tombstones | **Column** `deleted_at`, pruned after 180 days; `meta.horizon_rev` / `meta.horizon_time` record the pruning point | No second table to keep in step |
| Schema migration history | **Wrangler's** `d1_migrations` table | Built-in; the schema version reported by `/v1/health` is a build constant |

## 3. Referencing exercises

| Kind | Natural key stored in `exercise_refs` | Reproduction |
|---|---|---|
| Published (`corpus`) | `exercise_id` (e.g. `C01-A-L1-000001`), `fingerprint` (16 hex), `generator_version` (e.g. `C01-A@2.1.0`), `dataset_version` (e.g. `2.1.0`), `category`, `difficulty` | Load by id from the public chunks; if the fingerprint there differs, the exercise changed after the attempt — the UI says so and the attempt keeps its original meaning. The exact historical text is reproducible from the Git tag of that dataset version (CL-006 adds a `dataset-<version>` tag per release) |
| Generated (on demand) | `exercise_id` (prefixed id), `fingerprint`, `generator_version`, `seed`, `category`, `difficulty` | Regenerate with seed + engine version; a fingerprint mismatch flags an engine change |

Uniqueness: `(exercise_id, fingerprint, generator_version)` — the same id with a new fingerprint (after a corpus
rebuild) is a different, historical reference, never an overwrite. On the wire, records carry the natural key; the
integer `exercise_refs.id` never leaves the Worker.

## 4. Entity–relationship diagram

```mermaid
erDiagram
  exercise_refs ||--o{ attempts : "of"
  practice_sessions |o--o{ attempts : "groups"
  exercise_refs ||--o| favorites : "is"
  exercise_refs |o--o{ notes : "about"
  exercise_refs ||--o| review_flags : "flagged"
  collections ||--o{ collection_items : "contains"
  exercise_refs ||--o{ collection_items : "listed"
  meta { text key PK }
  sessions { text id PK }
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
```

## 5. Proposed initial schema (SQL, SQLite dialect)

Confirmed in CL-002 against local D1 (Miniflare/workerd, 2026-12-09; `cloud/worker/test/design-schema.test.ts`
applies this whole block): all 13 tables are created (14 since D-62 added `learning_sessions`, 15 since D-63 added `personal_items`, 16 since D-68 added `puzzle_sessions`, 18 since D-89 added `puzzle_snapshots` and `learning_items`); `PRAGMA foreign_keys` is 1 and a missing parent fails with
"FOREIGN KEY constraint failed"; `json_valid` works in `CHECK`; a 300-statement `batch()` succeeds. The statements
avoid `STRICT`, partial indexes and `RETURNING`. Migration 0001 is implemented in
`cloud/worker/migrations/0001_foundation.sql`, 0002 (CL-003) in `0002_auth.sql` and 0003 (CL-004) in
`0003_personal_core.sql`, 0004 (CL-004 security closure, D-56) in `0004_memory_sessions.sql` and 0005 (owner feedback
FB-07, D-62) in `0005_learning_results.sql` and 0006 (Algevia 3.0 Release B, D-63) in `0006_personal_items.sql`
0007 (Release F, D-68) in `0007_puzzle_sessions.sql` and 0008 (Algevia 4.0 Release Z, D-89) in `0008_learning_and_puzzles.sql` (each identical to the block below apart from comments, checked by the test). The three `proposal_*` blocks are the
original CL-006/CL-008/CL-010 designs; D-62 and D-63 replaced them with session documents and one generic
personal-item table, so they are not planned (kept to measure the design's costs).

```sql
-- 0001_foundation.sql (CL-002, implemented)
CREATE TABLE meta (
  key   TEXT PRIMARY KEY CHECK (key IN ('rev', 'epoch', 'horizon_rev', 'horizon_time')),
  value INTEGER NOT NULL CHECK (typeof(value) = 'integer' AND value >= 0)
);
INSERT INTO meta (key, value) VALUES ('rev', 0), ('epoch', 1), ('horizon_rev', 0), ('horizon_time', 0);

-- 0002_auth.sql (CL-003, implemented; identical to cloud/worker/migrations/0002_auth.sql apart from comments)
CREATE TABLE sessions (                 -- one row per signed-in browser
  id           TEXT PRIMARY KEY CHECK (length(id) = 26),          -- ULID issued by the Worker
  label        TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 60),
  refresh_hash TEXT NOT NULL UNIQUE CHECK (length(refresh_hash) = 64),   -- hex SHA-256 of the current refresh token
  key_jwk      TEXT NOT NULL CHECK (length(key_jwk) <= 512 AND json_valid(key_jwk)),  -- public ECDSA P-256 key (dropped by 0004)
  created_at   INTEGER NOT NULL CHECK (typeof(created_at) = 'integer'),
  last_used_at INTEGER NOT NULL CHECK (typeof(last_used_at) = 'integer'),               -- idle limit: 30 days (4 h since 0004)
  expires_at   INTEGER NOT NULL CHECK (typeof(expires_at) = 'integer' AND expires_at > created_at), -- 90 days (12 h since 0004)
  revoked_at   INTEGER CHECK (revoked_at IS NULL OR typeof(revoked_at) = 'integer')
);

CREATE TABLE login_handoffs (          -- one-time code, 120 s, created only after the owner is verified
  code_hash  TEXT PRIMARY KEY CHECK (length(code_hash) = 64),
  challenge  TEXT NOT NULL CHECK (length(challenge) = 43),         -- base64url SHA-256 from the browser
  state_hash TEXT NOT NULL UNIQUE CHECK (length(state_hash) = 64), -- one hand-off per sign-in attempt (replay)
  created_at INTEGER NOT NULL CHECK (typeof(created_at) = 'integer'),
  expires_at INTEGER NOT NULL CHECK (typeof(expires_at) = 'integer' AND expires_at > created_at),
  used_at    INTEGER CHECK (used_at IS NULL OR typeof(used_at) = 'integer')
);

-- 0003_personal_core.sql (CL-004, implemented; identical to cloud/worker/migrations/0003_personal_core.sql apart from comments)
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

-- 0004_memory_sessions.sql (CL-004 security closure, D-56, implemented; identical to cloud/worker/migrations/0004_memory_sessions.sql apart from comments)
-- Replaces the CL-003 sessions table: no key_jwk (no device key any more), prev_refresh_hash for reuse detection,
-- limits 4 h idle / 12 h absolute (src/config.ts). Every CL-003 session is dropped: each device signs in once more.
DROP TABLE sessions;

CREATE TABLE sessions (
  id                TEXT PRIMARY KEY CHECK (length(id) = 26),
  label             TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 60),
  refresh_hash      TEXT NOT NULL UNIQUE CHECK (length(refresh_hash) = 64),
  prev_refresh_hash TEXT CHECK (prev_refresh_hash IS NULL OR length(prev_refresh_hash) = 64),
  created_at        INTEGER NOT NULL CHECK (typeof(created_at) = 'integer'),
  last_used_at      INTEGER NOT NULL CHECK (typeof(last_used_at) = 'integer'),
  expires_at        INTEGER NOT NULL CHECK (typeof(expires_at) = 'integer' AND expires_at > created_at),
  revoked_at        INTEGER CHECK (revoked_at IS NULL OR typeof(revoked_at) = 'integer')
);

-- 0005_learning_results.sql (owner feedback FB-07, D-62, implemented; identical to cloud/worker/migrations/0005_learning_results.sql apart from comments)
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

-- 0006_personal_items.sql (Algevia 3.0 Release B, D-63, implemented; identical to cloud/worker/migrations/0006_personal_items.sql apart from comments)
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

-- 0007_puzzle_sessions.sql (Algevia 3.0 Release F, D-68, implemented; identical to cloud/worker/migrations/0007_puzzle_sessions.sql apart from comments)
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

-- 0008_learning_and_puzzles.sql (Algevia 4.0 Release Z, D-89; identical to cloud/worker/migrations/0008_learning_and_puzzles.sql apart from comments)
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

-- proposal_history.sql (CL-006, proposed per-attempt history; not planned — D-62 records results as session documents above)
CREATE TABLE practice_sessions (
  id          TEXT PRIMARY KEY CHECK (length(id) = 26),
  kind        TEXT NOT NULL CHECK (kind IN ('practice', 'exam', 'review')),
  config      TEXT CHECK (config IS NULL OR (length(config) <= 4096 AND json_valid(config))),
  started_at  INTEGER NOT NULL,
  ended_at    INTEGER,
  device_id   TEXT NOT NULL CHECK (length(device_id) = 26),
  mutation_id TEXT NOT NULL CHECK (length(mutation_id) = 26),
  changed_at  INTEGER NOT NULL,
  rev         INTEGER NOT NULL,
  deleted_at  INTEGER
);
CREATE INDEX practice_sessions_rev ON practice_sessions (rev);

CREATE TABLE attempts (                 -- insert-only; a correction is a tombstone + a new attempt
  id          TEXT PRIMARY KEY CHECK (length(id) = 26),
  session_id  TEXT REFERENCES practice_sessions(id),
  ref_id      INTEGER NOT NULL REFERENCES exercise_refs(id),
  outcome     TEXT NOT NULL CHECK (outcome IN ('correct', 'partial', 'incorrect', 'skipped', 'revealed')),
  duration_ms INTEGER CHECK (duration_ms IS NULL OR duration_ms BETWEEN 0 AND 86400000),
  answered_at INTEGER NOT NULL,
  device_id   TEXT NOT NULL CHECK (length(device_id) = 26),
  mutation_id TEXT NOT NULL CHECK (length(mutation_id) = 26),
  changed_at  INTEGER NOT NULL,
  rev         INTEGER NOT NULL,
  deleted_at  INTEGER
);
CREATE INDEX attempts_rev ON attempts (rev);

-- proposal_review.sql (CL-008; not planned — D-63 keeps review marks as personal items above)
CREATE TABLE review_flags (
  ref_id      INTEGER PRIMARY KEY REFERENCES exercise_refs(id),
  state       TEXT NOT NULL CHECK (state IN ('flagged', 'suspended')),
  reason      TEXT CHECK (reason IS NULL OR length(reason) <= 200),
  device_id   TEXT NOT NULL CHECK (length(device_id) = 26),
  mutation_id TEXT NOT NULL CHECK (length(mutation_id) = 26),
  changed_at  INTEGER NOT NULL,
  rev         INTEGER NOT NULL,
  deleted_at  INTEGER
);
CREATE INDEX review_flags_rev ON review_flags (rev);

-- proposal_organisation.sql (CL-010; not planned — D-63 keeps notes and collections as personal items above)
CREATE TABLE notes (
  id          TEXT PRIMARY KEY CHECK (length(id) = 26),
  ref_id      INTEGER REFERENCES exercise_refs(id),
  body        TEXT NOT NULL CHECK (length(body) <= 8000),
  created_at  INTEGER NOT NULL,
  device_id   TEXT NOT NULL CHECK (length(device_id) = 26),
  mutation_id TEXT NOT NULL CHECK (length(mutation_id) = 26),
  changed_at  INTEGER NOT NULL,
  rev         INTEGER NOT NULL,
  deleted_at  INTEGER
);
CREATE INDEX notes_rev ON notes (rev);

CREATE TABLE collections (
  id          TEXT PRIMARY KEY CHECK (length(id) = 26),
  kind        TEXT NOT NULL CHECK (kind IN ('collection', 'saved_batch')),
  name        TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  spec        TEXT CHECK (spec IS NULL OR (length(spec) <= 8192 AND json_valid(spec))),  -- saved batch: categories, levels, seed, quantity
  created_at  INTEGER NOT NULL,
  device_id   TEXT NOT NULL CHECK (length(device_id) = 26),
  mutation_id TEXT NOT NULL CHECK (length(mutation_id) = 26),
  changed_at  INTEGER NOT NULL,
  rev         INTEGER NOT NULL,
  deleted_at  INTEGER
);
CREATE INDEX collections_rev ON collections (rev);

CREATE TABLE collection_items (
  collection_id TEXT NOT NULL REFERENCES collections(id),
  ref_id        INTEGER NOT NULL REFERENCES exercise_refs(id),
  position      INTEGER NOT NULL CHECK (position >= 0),
  device_id     TEXT NOT NULL CHECK (length(device_id) = 26),
  mutation_id   TEXT NOT NULL CHECK (length(mutation_id) = 26),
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
  device_id   TEXT NOT NULL CHECK (length(device_id) = 26),
  mutation_id TEXT NOT NULL CHECK (length(mutation_id) = 26),
  changed_at  INTEGER NOT NULL,
  rev         INTEGER NOT NULL,
  deleted_at  INTEGER
);
CREATE INDEX goals_rev ON goals (rev);
```

Notes:
- `rev` values come from `meta.rev`, incremented in the same `batch()` as the write; a batch runs "in one SQLite
  transaction" and, if anything fails, "none of the changes in the batch take effect" (D1 Worker API, verified
  2026-12-09). A whole `batch()` counts as **one** query against the Free plan's 50 queries per invocation ("a
  `db.batch()` call counts as a single query against it, not one query per statement" — D1 limits, verified
  2026-12-09).
- Indexes: the `*_rev` index on each synced table (change feed), `sessions.refresh_hash` (refresh), the
  `exercise_refs` unique key (upsert). Nothing else: per-exercise history, session views and dashboards are computed
  in the browser. Cloudflare counts an extra written row per index whose column a write touches
  (`COST_AND_CAPACITY.md`), so a new index needs a new server-side query to justify it.
- Foreign keys are validated by the Worker before the batch (`OFFLINE_SYNC.md` §4), so a missing parent becomes a
  per-mutation `rejected` result instead of failing the whole push.

## 6. Rollout of tables by phase

| Migration | Phase | Tables |
|---|---|---|
| 0001 | CL-002 | `meta` |
| 0002 | CL-003 | `sessions`, `login_handoffs` |
| 0003 | CL-004 | `exercise_refs`, `favorites`, `preferences` |
| 0004 | CL-004 security closure (D-56) | `sessions` replaced (no device key; previous refresh hash) |
| 0005 | Owner feedback FB-07 (D-62) | `learning_sessions` (one document per practice, test or puzzle session) |
| 0006 | Algevia 3.0 Release B (D-63) | `personal_items` (one document per review mark, preference, collection, note or test template) |
| 0007 | Algevia 3.0 Release F (D-68) | `puzzle_sessions` (results of the puzzle types added since 3.0) |
| 0008 | Algevia 4.0 Release Z (D-89) | `puzzle_snapshots` (unfinished puzzles), `learning_items` (lesson and card progress, bookmarks) |

The earlier proposals (`practice_sessions`/`attempts`, `review_flags`, `notes`/`collections`/`collection_items`/`goals`)
are not planned: sessions are documents (0005) and the other records are personal items (0006).

Migration rules: forward-only numbered files; never edit an applied file; every migration is applied to a fresh local
database **and** to a copy of the previous schema with fixture data in CI; destructive changes (drop/rename) need a
backup export first and owner approval (`BACKUP_AND_RESTORE.md`).

## 7. Validation rules (Worker, before SQL)

Request ≤ 256 KB; ≤ 50 mutations per push (100 before D-59); ids match `^[0-9A-HJKMNP-TV-Z]{26}$`; exercise ids
`^[A-Z0-9-]{4,60}$`, fingerprints `^[0-9a-f]{8,64}$`; outcomes from the enum; preference keys from the allow-list
(`OFFLINE_SYNC.md` §9); JSON columns parsed and re-serialised (unknown keys dropped). A malformed request (shape, type,
size) is rejected whole with `400`; a well-formed mutation that cannot be applied (missing parent, `changed_at` older
than `meta.horizon_time`, `changed_at` more than 5 minutes in the future) gets a per-mutation `rejected` result with a
reason. D1's own limits (100 bound parameters per statement, 100 KB statement, 2 MB row) are not approached.

## 8. Storage per record (attempts measured in CL-002; others estimated)

| Row | With indexes and page overhead | Source |
|---|---|---|
| `attempts` | **174 bytes** (existing reference) | measured: 2,000 synthetic attempts, local D1 `size_after` |
| `attempts` + a new `exercise_refs` row | **309 bytes** (so a reference ≈ 135 bytes) | measured: 2,000 attempts each with a new reference |
| `favorites`, `review_flags`, `preferences` | ~140 | estimate |
| `notes` | text + ~150 | estimate |

Rows counted by D1 for one attempt mutation (rev allocation, reference upsert, insert): **6 written and 5 read with a
new reference, 4 written and 5 read with an existing one** (measured, local D1 follows Cloudflare's counting rules).
Growth scenarios are in `COST_AND_CAPACITY.md`; CL-006 replaces the remaining estimates with real use.
