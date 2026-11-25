# Database Migration Report

Date: 2026-11-25 · Tool: `scripts/migrate/export_sqlite.py` (read-only `mode=ro` connection; the only place `sqlite3` is used).

## Databases discovered
| Database | Location | Size | SHA-256 (unchanged before/after) | Dependent components |
|---|---|---|---|---|
| research.sqlite | `archive/legacy-9999/14_Databases/` | 32.5 MB | `f9e44cd3…245a` | legacy `studio/research/rdb.py`, `openlibrary.py`, `ol_plan.py` (archived) |
| arabic_lexicon.sqlite | same | 120 KB | `c68a453d…ba40` | legacy `studio/puzzles/cluedb.py` (archived) |

## Schemas, record counts and verification
Each table exported to JSON Lines; record counts and a SHA-256 of the canonical row serialization were computed from the source and again from the re-read export. All matched.

| Table | Records | Export | Content hash match |
|---|---|---|---|
| research.ol_docs (work_key, json, first_query, first_seen) | 29,731 | `ol_docs.jsonl` | ✓ |
| research.ol_doc_hits | 40,441 | `ol_doc_hits.jsonl` | ✓ |
| research.search_queries | 599 | `search_queries.jsonl` | ✓ |
| research.sqlite_sequence | 1 | ✓ | ✓ |
| research.ol_editions / ol_editions_fetched / ia_items / sources | 0 each | empty files | ✓ |
| arabic_lexicon.clues (id, answer, norm, length, words, clue, category, …) | 817 | `clues.jsonl` | ✓ |

Output: `data/private/legacy-migration/{research,arabic_lexicon}/` + `manifest.json` (schemas, columns, counts, hashes). Private (git-ignored, not deployed).

## Replacement
- Arabic lexicon → `app/frontend/public/data/dictionaries/ar.json` (built from the identical `arabic_clues.json`, 817 entries, normalization re-checked: 0 mismatches).
- Research database → JSONL archive + `catalog/bibliography-candidates.{json,csv}` (709 researched resource records, 685 unique titles).
- The active application has **no database dependency**: no SQLite/IndexedDB/Dexie/ORM package in `package-lock.json` runtime tree (see dependency report); unit test asserts no `.sqlite/.db` files in `public/`.

## Data-loss safeguards
Original files untouched (hashes identical), plus zip backup `backups/baseline-2026-11-25/legacy-9999-critical.zip`. Deletion of the legacy databases is **not** performed and requires owner approval.

## Test
`tests/python/test_tooling.py::test_sqlite_export_roundtrip` — Arabic text round-trip, counts, source unmodified. Passed.
