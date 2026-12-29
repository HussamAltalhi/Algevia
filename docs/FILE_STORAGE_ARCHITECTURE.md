# File Storage Architecture (database-free)

This describes the published app and corpus, which stay database-free. Private personal learning records under owner
decision O-09 (opt-in IndexedDB + optional D1) are described in `docs/cloud/DATABASE_DESIGN.md` and
`docs/cloud/OFFLINE_SYNC.md`; results and personal items of this device are in the IndexedDB database `algevia-results` (D-62, D-63).

| Data | Where | Format | Published? |
|---|---|---|---|
| Verified corpus | `app/frontend/public/data/mathematics/<slug>/level-<n>/part-NNN.json` | JSON, 250 records/chunk | yes |
| Manifests | `public/data/manifest.json`, `…/<slug>/manifest.json`, `difficulty-levels.json` | JSON | yes |
| Crossword dictionaries | `public/data/dictionaries/{ar,en}.json` (2.0), `{ar,en}-3.json` (3.0) + `manifest.json`; compact copies of 3.0 for the app in `dictionaries/app/` (D-88) | JSON | yes |
| Dictionary sources | `data/source/dictionaries/` | JSON | repo only |
| Lessons, concepts, terms, formulas (4.0) | `public/data/learn/`: `manifest.json` (index), `<domain>/*.json`, `names.json` (names for the search), `graph.json` (concept graph without texts) | JSON, SHA-256 of every file in the index | yes |
| Lesson sources | `data/source/learn/` | YAML | repo only |
| Legacy DB exports | `data/private/legacy-migration/` | JSONL + manifest | **no** (git-ignored) |
| Library catalogs | `library/_catalog/`, `catalog/` | JSON + CSV | **no** |
| Settings, favorites, recent categories | browser LocalStorage `algevia:v2:*` | JSON (versioned, sanitized) | per browser |
| Practice batches | user-downloaded files (`Save batch (JSON)`) | JSON | user's disk |
| Puzzles made in the editor | IndexedDB `algevia-results`, store `items`, kind `custom-puzzle`; never synchronised (D-88) | JSON records | this browser only |
| Results, unfinished puzzles, notes, bookmarks, lesson progress | IndexedDB `algevia-results` (stores `sessions`, `play`, `items`); leaves the device only by the owner's separate choices (`docs/cloud/OFFLINE_SYNC.md`) | JSON records | this browser |
| Offline copies | Cache API: `algevia-shell-*`, `algevia-fonts`, `algevia-data-v2` (exercises), `algevia-learn-v1` (lessons) | HTTP responses | per browser |
| In-flight state | React memory | — | — |

Rules for published content: no IndexedDB, no SQLite (the in-memory SQL sandbox of D-73 is the one exception), no server. LocalStorage holds only small settings (favorites store IDs/seeds, max 2,000). Browser storage can be cleared by the browser — users are told to export.
The public build is produced from `public/` + bundle only; private folders are outside `app/frontend` and git-ignored; `scripts/audit-public.ts` enforces an allowlist.
