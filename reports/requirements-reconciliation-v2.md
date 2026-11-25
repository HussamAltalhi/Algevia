# Requirements Reconciliation — Algevia V2.0

Date: 2026-11-25 · Specification: *ALGEVIA — Master Continuation, Requirements Reconciliation & Implementation Specification V2.0* (`Prompt1.md`).
Status vocabulary: Not Started · In Progress · Implemented · Tested · Verified · Blocked · Deferred · Requires Owner Approval.

## 1. Actual baseline found (V2-P0)

| Item | Finding |
|---|---|
| Project root | `D:\Algevia` existed with an empty V2 skeleton (`app/`, `engines/<14 categories>/`, `library/`, `docs/`, … all empty). |
| Previous work | Entire previous project ("Personal Math & Puzzle Studio", folder `9999`) had been copied by robocopy on 2026-11-24 from `C:\Users\…\Desktop\9999` to `archive/legacy-9999` (13,621 files, 581 MB, 0 failures — `logs/migration-robocopy.log`). **The Desktop original no longer exists**, so the archive is the only copy. |
| Specs / CLAUDE.md / README / roadmap / decision log | **None existed** (no `.md` documents anywhere in the project or archive). Requirements of the previous phase were reconstructed from code, data and reports. |
| Git | No repository. Initialized locally (`main`), no remote. |
| Legacy code | Python package `10_Exercise_Generator/studio` (exact rational/linear-algebra core, 14 volume generators, validator, Sudoku/crossword/word-search/cryptogram generators, HTML→PDF renderer via headless Edge, OpenLibrary research client). |
| Legacy data | 14 volumes × 1,000 exercises (`14_Databases/exercises/V01–V14.json`, 14,000 records); validation reports V01–V14 all "PASS" (legacy validator). |
| Databases | `14_Databases/research.sqlite` (32.5 MB; 29,731 OpenLibrary works, 40,441 query hits, 599 queries) and `arabic_lexicon.sqlite` (817 Arabic clues). |
| PDFs | 8 workbook PDFs (V01–V04 compact + write-on-page, ≈198 MB) and 3 answer-key PDFs in the archive. |
| Library | `01_Downloaded_Books/*` category folders exist but are **empty**: no books were downloaded. Research produced 709 candidate resource records (`12_Research_Sources/agent_findings`). |
| Runtime | Project-local Python 3.12.10 in `runtime/python312` (installed yesterday), Node 22.23.5 system-wide. Legacy venv / npm cache in the archive. |
| Sensitive artefact | `archive/legacy-9999/18_Temporary/browser_profile` is a full Edge profile (may contain cookies). Git-ignored; never deployed; recommend deletion after owner review. |

## 2. Recoverable baseline

- `backups/baseline-2026-11-25/legacy-9999.sha256` — SHA-256 of 698 important legacy files.
- `backups/baseline-2026-11-25/legacy-9999-critical.zip` (167 MB, `testzip` OK, own `.sha256`) — catalogs, PDFs, answer keys, generator code, research, reports, databases, logs, checkpoints, fonts, node manifests.
- Same-disk backups do not protect against disk failure → copy the zip to another device (see `docs/BACKUP_AND_RESTORE.md`).
- Nothing in the archive was modified or deleted (verified: SQLite hashes unchanged after export).

## 3. Reconciliation matrix

| ID | Previous requirement / state | V2 requirement | Existing implementation | Affected files | Migration / compatibility / data-loss risk | Required change | Tests | Status | Acceptance | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| R-DB | SQLite used for research and Arabic lexicon | No database in the app | `research.sqlite`, `arabic_lexicon.sqlite`, `studio/research/rdb.py`, `puzzles/cluedb.py` | archive only | Data loss if deleted → kept untouched; exported read-only | Export to JSON Lines with counts + content hashes; app never touches SQLite | `tests/python/test_tooling.py::test_sqlite_export_roundtrip`; app test "no database files in public" | Verified | 0 DB runtime deps; all rows exported | `reports/database-migration-report.md` |
| R-JSON | Volume JSON files (V01–V14) | Versioned, chunked JSON + manifests with checksums | `14_Databases/exercises/*.json` | `app/frontend/public/data/**` | Legacy schema differs (no steps, rational answers) | Schema 2.0, per-level 250-record chunks, SHA-256 per file | `app.test.ts` integrity tests; SymPy verifier checks checksums | Verified | Manifests list counts, sizes, checksums, generator & schema versions | `public/data/manifest.json` |
| R-BROWSER | Python CLI + HTML/PDF renderer | Browser-first static app | none | `app/frontend` (React 19, TS, Vite 6) | — | New static SPA; Python kept for offline tooling | E2E 15 tests | Verified | Runs from static files only | `reports/data/e2e-results.json` |
| R-PAGES | — | GitHub Pages compatible | — | `vite.config.ts` (`ALGEVIA_BASE`), hash routing, relative SW scope | Sub-path hosting | Relative base, hash routes, manual-only deploy workflow | E2E direct navigation; audit | Implemented + tested locally; **public deployment requires owner approval** | Build works under `/repo/` base | `reports/github-pages-readiness-report.md` |
| R-PY | Python engines generated volumes | Python for dev/verification only | `studio/*` | `scripts/verify`, `scripts/migrate`, `scripts/library` | Legacy algorithms re-implemented in TS for the browser | Legacy engines **Archived** (kept, not deleted); SymPy verifier is the independent checker | pytest 6 | Verified | No Python server needed | — |
| R-CORPUS | 14 legacy volumes (different categories) | 51,000 verified, 15 tracked targets | 14,000 legacy records | `scripts/build-corpus.ts` | Legacy volumes only partially overlap V2 categories; many legacy answers are non-integer | Import all legacy records that meet V2 rules (5,852), regenerate the rest | Full SymPy pass on 51,000 | Verified | 51,000/51,000 unique, verified | `reports/exercise-corpus-audit.md` |
| R-PDF | General workbook PDFs (V01–V04 made) | PDF **only** for Sudoku & crosswords | `render/workbook.py`, `printer.py` (Edge headless) | `src/pdf/workbook.ts` | Historical PDFs kept in archive | General PDF export removed; new browser PDF for puzzles only | E2E 3 PDF tests (rendered with pdf.js) | Verified | No other PDF path in app | `reports/pdf-validation-report.md` |
| R-SINGLE | — | Mode A single exercise | — | `Practice.tsx` SingleView | — | prev/next/generate new/favorite | E2E "single…" | Verified | — | screenshot `single-en.png` |
| R-BATCH | — | Mode B batch (primary) | — | `Practice.tsx` BatchList | — | numbered rows, ID, answer beside question, per-row controls | E2E "batch…" | Verified | 50 default | `batch-en-*.png` |
| R-SIDE | — | Side-by-side answers | — | grid columns # / Exercise / Final answer / Solution | Narrow screens stack | Responsive grid; no truncation (math scrolls horizontally inside its cell) | E2E responsive (no page overflow at 390 px) | Verified | — | `batch-ar-mobile.png` |
| R-VIS-I | — | Individual show/hide answer & solution | — | eye / eye-off buttons with labels incl. ID | — | — | E2E: only the clicked answer revealed | Verified | — | — |
| R-VIS-G | — | Global show/hide answers, show/hide/expand/collapse solutions | — | toolbar + Alt shortcuts | Hide-all also hides solutions | — | E2E | Verified | IDs/order unchanged | — |
| R-TYPO-AR | Legacy used Amiri / Noto Naskh / Noto Sans Arabic in PDFs | Independent Arabic font incl. 3 required fonts | legacy fonts in `00_Runtime/web/fonts` | `src/typography/fonts.ts`, Typography page | — | 15 Arabic fonts; required ones marked | E2E loads all 3; unit tests | Verified | Aref Ruqaa, Aref Ruqaa Ink, Baloo Bhaijaan 2 available | `font-*.png` |
| R-TYPO-EN | — | Independent English font | — | 12 Latin fonts (8 sans, 4 serif) | — | — | E2E independence | Verified | — | — |
| R-TYPO-CODE | — | Independent code font, ligatures toggle | — | 7 mono fonts | Ubuntu Mono not installed (no evaluated need) | — | E2E | Verified | Code always LTR | — |
| R-FONTCFG | — | Typography settings page, live preview, persistence, reset | — | `Typography.tsx`, `settings/store.ts` | LocalStorage may be cleared | Namespaced key `algevia:v2:settings`, sanitizer, export/import | unit + E2E reload | Verified | — | — |
| R-OFFLINE | — | PWA offline where practical | — | `public/sw.js`, Settings → offline datasets | Cache API only (no IndexedDB) | — | E2E offline | Verified | Nothing large downloaded by default | `reports/offline-validation-report.md` |
| R-LIB | Library folders + research | Private, file-based, never deployed | empty book folders; 709 research records | `scripts/library/*.py`, `catalog/` (git-ignored) | Research DB exported | JSON/CSV catalogs | audit: no private paths in dist | Implemented (no books acquired yet) | — | `catalog/bibliography-candidates.csv` |
| R-SEARCH | research.sqlite queries | File-based search/filter | — | Practice filter (ID/text/level), manifest id-range lookup (`loadById`) | Static keyword index not built (not needed at current size) | — | unit + E2E | Implemented | — | — |
| R-STORE | — | LocalStorage for small settings; JSON import/export | — | `settings/store.ts`, `data/io.ts` | — | size limit 25 MB, schema checks, prototype-pollution guard | unit | Verified | — | — |
| R-DOCS | none existed | Full doc set | — | `docs/`, `README.md`, `CLAUDE.md` | — | Created | — | Implemented | — | this report |

## 4. Gap-analysis matrix (component classification)

| Component | Classification | Dependencies / data verified | Notes |
|---|---|---|---|
| `archive/legacy-9999/10_Exercise_Generator/studio/mathcore` (rational, linalg) | **Archive** (superseded by `src/core`) | none at runtime | algorithms re-implemented in TS with BigInt |
| `studio/gen/*`, `studio/volumes.py` | **Archive** | legacy JSON produced by it is migrated | V2 generators: `src/engines/math` |
| `studio/validate.py` | **Archive** | replaced by TS verifiers + SymPy verifier | — |
| `studio/puzzles/sudoku.py` | **Migrate** (ported) | two-solver design kept | 16×16 not in V2 scope |
| `studio/puzzles/crossword.py`, `arabic.py`, `clue_data.py` | **Migrate** (ported; data reused) | 817 clues → `dictionaries/ar.json` | normalization policy unchanged |
| `studio/puzzles/wordsearch.py`, `cryptogram.py`, `sentences.py` | **Requires owner decision** | not in V2 approved list | kept in archive |
| `studio/render/*` (HTML→PDF via Edge) | **Deprecate** | general PDF superseded | kept in archive |
| `studio/research/*` + `research.sqlite` | **Migrate** (data → JSONL) | 70,772 rows exported & hash-verified | `data/private/legacy-migration/research` |
| `arabic_lexicon.sqlite` | **Migrate** | 817 rows exported | identical to `arabic_clues.json` |
| Legacy exercise volumes V01–V07, V12, V13 | **Migrate** (partial import) | 5,852 records imported & re-verified | rest excluded by V2 rules (see corpus audit) |
| Legacy volumes V08 (inverse), V09, V10, V11, V14 | **Requires owner decision** | not V2 categories | archived |
| Legacy PDFs (V01–V04 workbooks + keys) | **Archive** (preserve) | historical | not deleted |
| `00_Runtime/venv`, `npm-cache`, Edge `browser_profile` | **Archive** → recommend deletion (owner approval) | none | profile may hold cookies |
| `runtime/python312` | **Retain** | dev tooling | — |
| `temp/dl-*` (Python download leftovers, 33 MB) | **Deprecate** (safe to delete after approval) | none | — |

## 5. Conflicts and resolutions
1. **Category mismatch.** Legacy volumes were organized for printed workbooks (e.g. "Long and Complex Linear Equations", "Inverse Matrices"). V2 defines C01-A…C14. Resolution: structural classification of legacy equations (fractions → C05, nesting depth ≥ 2 → C06, else C04); legacy systems mapped by method volume (V02→C03, V03→C02, V12→C08, V13→C07); non-V2 volumes archived.
2. **Integer-answer rule vs legacy rational answers.** Legacy levels D/E deliberately had rational solutions; dependent/inconsistent "special" sections existed. Resolution: excluded from the V2 corpus (kept in archive). Not counted.
3. **Legacy difficulty = number size.** V2 forbids size-only difficulty. Resolution: V2 generators use structure/method-based levels; imported legacy items keep their legacy level ordinal and are labeled with `legacy_*` subcategories.
4. **PDF scope.** Previous phase produced general workbooks; V2 restricts PDF to Sudoku/crosswords. Resolution: general PDF removed from the active app; historical PDFs preserved.
5. **Batch quantity list.** The spec's numbered list lost its first five values in transmission. Resolution: offered 10, 20, 50, 100, 500, 1,000, 5,000 + custom (default 50). **Owner may confirm the intended five values.**
6. **Native build tools blocked.** The organization's npm/PyPI proxy returns 403 for packages with native binaries (esbuild, rollup, lightningcss, PyMuPDF, Hypothesis ≥ 6.140) and for Playwright browser downloads. Resolution: wasm builds (`esbuild-wasm`, `@rollup/wasm-node`) via npm overrides, Tailwind 3 (pure JS), Playwright with the installed Microsoft Edge, Hypothesis 6.139 (pure Python). Documented in `docs/INSTALLATION_GUIDE.md`.
7. **shadcn/ui.** Not adopted: it needs its CLI/registry and Radix packages; equivalent minimal accessible components were written with Tailwind + Lucide (smaller bundle). Decision D-07.

## 6. Decisions requiring owner approval
See `docs/DECISION_LOG.md` (section "Open"): public deployment; deletion of the Edge browser profile and download leftovers; the five batch-quantity values; adding legacy-only categories (inverse matrices, matrix addition/multiplication, vector operations, polynomial algebra, word search, cryptograms) as approved categories; crossword quantity targets and English dictionary scope; programming/logic/SQL category priorities; resumption of book acquisition (600-title target).
