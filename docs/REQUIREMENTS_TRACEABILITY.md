# Requirements Traceability

Baseline: approved requirements (V2.0 specification `Prompt1.md`, owner decisions in `docs/DECISION_LOG.md`) as
restated by the owner on 2026-11-30. Last verified: **2026-11-30** on commit `ca5dac6` + working-tree repairs.

This is the matrix of version 2.0 and stays as it was written; tasks that it lists as open were finished later (`docs/ROADMAP.md`). Later programmes have
their own: Algevia 3.0 in `docs/REQUIREMENTS_RECONCILIATION_3.md`, 3.5 in `docs/ALGEVIA_3_5_FINAL_REPORT.md`, 4.0 in
`docs/ALGEVIA_4_REQUIREMENTS.md`.

Evidence labels: **run** = executed on 2026-11-30 · **hist** = earlier report (2026-11-25/26), not repeated ·
**code** = concluded from reading code. Gap IDs (AUD-xxx, R-xxx) are tracked in `docs/ROADMAP.md`.
Priorities: P0 critical · P1 essential · P2 quality · P3 optional. A more detailed 88-row matrix from the 2026-11-26
audit is kept locally (git-ignored) because it contains machine-specific details.

## Mathematics and exercise generation

| Requirement | Status | Evidence | Gap | Priority |
|---|---|---|---|---|
| ≈51,000 unique, verified exercises | Complete | run: corpus inventory 51,000 stored = target; SymPy 51,000 checked, 0 failed | — | — |
| 14 categories / 15 tracked targets (2×2 and 3×3 determinants separate) | Complete | code: `app/frontend/src/engines/catalog.ts` (15 entries, `TOTAL_TARGET` 51,000) | — | — |
| Mathematically correct exercises, independent verification | Complete | run: vitest 132/132 (93 property tests over 15 engines); SymPy re-derives every answer from `data` | — | — |
| Exact integer final answers (no rounding) | Complete | run: 158,514 answer leaves, 0 non-integer (C12 decimal approximation excluded by design; exact solution integer) | — | — |
| Correct worked solutions (every step) | Complete | run: `verify_steps.py` re-derives all 406,094 steps of the 51,000 records from `data`, 0 failures (2026-12-01, after R-008: determinant equations now show ad − bc with x or the cofactor expansion along a line through x, and the verifier requires it — 2,996 failures on the earlier corpus); mutation-tested (67,475 single changes detected, 7 provably equivalent survivors); in CI | — | — |
| Complete worked solutions (no missing working) | **Partial** | run: every record has 2–23 steps; determinant-equation exercises (2,996) show "det = ax + b" without the expansion that produces it | R-008 | P2 |
| Unambiguous notation in solutions | **Partial** | run: verify_steps notes — Sarrus factors juxtaposed (3,557 steps), `\|−1\| = −1` for 1×1 minors (754), negative denominators (1,262), `+ 0` terms (126) | R-007 | P3 |
| Uniqueness and duplicate detection | Complete | run: 0 duplicate ids, fingerprints, structured data, question LaTeX, cross-fingerprints | — | — |
| On-demand generation (seeded, deduplicated, Web Worker) | Complete | run: E2E "generate-new uses a worker"; code: `src/workers/gen.worker.ts` | — | — |
| Mixed difficulty batches | Complete | run 2026-11-30: unit (10 seeds × 3 categories: all 5 levels in every 50-item batch, quotas within ±1; allocation property test) + E2E through the interface (C04, C13, C07 ≥ 4 levels); before: one level per batch | — (AUD-007 fixed) | — |
| Generation options (ranges, signs, dimensions, unknowns, subcategory) | Complete (Release C, D-65) | run: unit `gen-options.test.ts` (fast-check per category: every accepted exercise verified, meets every option, regenerates from its seed alone; impossible options produce nothing and say so) + E2E "generation options (AUD-014)"; code: `src/engines/math/options.ts`, `src/ui/GenOptions.tsx` | — | — |

## User interface

| Requirement | Status | Evidence | Gap | Priority |
|---|---|---|---|---|
| Individual exercise display | Complete (defect) | run: E2E "single, questions-only and detailed-solution modes" | AUD-019: "generate new" invisible under an active filter | P2 |
| Multiple exercises simultaneously (batch) | Complete | run 2026-11-30: E2E batch tests + `math-layout.spec.ts` (2 languages × 4 widths × 3 wide categories): no formula hidden when it would fit, no stray scrollbars, no clipped ink, no page-level horizontal scroll; evidence `reports/visual/aud-005-006-*`; R-010: E2E 4×4 systems at 360/390/640 px in both languages fit without sideways scrolling | — (AUD-006, R-010 fixed; R-017 C14 at ≤ 390 px scrolls in its own box) | P3 |
| Final answers beside questions in bulk mode | Complete | run: E2E "batch: side-by-side answers…" | — | — |
| Worked solution display | Complete | run: E2E detailed-solution mode | — | — |
| Hide/show answers and solutions | **Partial** | run: E2E individual + global visibility never regenerate; hist: "Hide all answers" has no effect in solutions mode | AUD-011 (needs owner decision on intended behaviour) | P2 |
| Arabic and English interfaces | **Partial** | run: E2E Arabic dashboard; unit AR/EN key parity | AUD-024: a few hard-coded English labels | P3 |
| Correct RTL layout for Arabic | Complete | run: E2E Arabic crossword RTL numbering, Arabic dashboard light/dark, tablet/mobile | — | — |
| Independent Arabic and English font preferences | Complete | run: E2E typography "selections independent, persisted" | — | — |
| Mathematics independent of interface fonts | Complete | run 2026-11-30: CDP font check under all 27 UI fonts — every glyph inside formulas drawn by KaTeX fonts; ≠ renders (before: UI fonts in all 27, ≠ a missing glyph) | — (AUD-005 fixed) | — |
| Required fonts Aref Ruqaa, Aref Ruqaa Ink, Baloo Bhaijaan 2 (self-hosted) | Complete | run: E2E "required Arabic fonts load … no CDN"; unit "font CSS is self-hosted" | — | — |

## Export

| Requirement | Status | Evidence | Gap | Priority |
|---|---|---|---|---|
| Sudoku PDF | Complete | run: E2E "Sudoku PDF workbook with appended answer key" (page numbers 1..n, AUD-020) | — | — |
| Crossword PDF (Arabic shaping) | Complete | run: E2E Arabic crossword PDF in Noto Naskh Arabic (1 per page) and Aref Ruqaa (2 per page); E2E "crossword PDF two per page"; unit: every clue word has a glyph in all 15 Arabic fonts (R-014) and visible outlines in the font drawn for each choice (R-016; Aref Ruqaa Ink prints as Aref Ruqaa) | — | — |
| No PDF for other categories | Complete | code: Workbook page offers Sudoku and crosswords only | — | — |

## Architecture

| Requirement | Status | Evidence | Gap | Priority |
|---|---|---|---|---|
| Offline-first | Complete | run: E2E offline PWA; live: service worker activated with 124/124 shell files after fixing the precache list (it never installed on Pages before `5f758fd`). R-004 (2026-12-01): a downloaded category follows a dataset update online (before: stored manifest forever), outdated downloads flagged and updated, every chunk hashed against its manifest, downloads made before versioned URLs still serve offline; new app under the previous service worker verified online and offline | — | — |
| Static site, no backend (historical baseline) | Complete for current release; optional Worker planned (O-09) | run: live site https://hussamaltalhi.github.io/Algevia/ passes `verify-deployment.mjs --all-chunks` 14/14; no requests outside the origin (CSP `default-src 'self'`) | — | — |
| Database-free JSON corpus; optional private D1/IndexedDB learning records (O-09) | Current baseline complete; cloud track: CL-002 local Worker foundation, CL-003 owner sign-in and CL-004 offline-first sync of favourites and settings done locally (off by default; default build has no cloud code) | code: `app/frontend` lockfile and `src/` contain no database package or IndexedDB call; the Worker lives in `cloud/worker` with its own lockfile; test: E2E `app.spec.ts` "cloud features are off by default" (unchanged CSP, no IndexedDB database, no cross-origin request; CL-002); Worker tests on local D1 (88 after CL-004); cloud E2E 28 (CL-004 sync against the real Worker on local D1: `app/frontend/tests/cloud/sync.spec.ts`) | — | — |
| JSON files and on-demand loading | Complete | run: 15 manifests, 220 chunks, all SHA-256 match | — | — |
| LocalStorage only for small preferences | Complete | code: `src/settings/store.ts` prefix `algevia:v2:`; hist: 666 bytes | — | — |
| JSON import/export | **Implemented** | run 2026-11-30: round-trip of corpus and generated exercises of all 15 categories; 12 malformed-record cases rejected (incl. the audit file without `verification`); page error boundary with retry (E2E fault injection); before: blank app. AUD-012: every imported record compared with the published record or its regeneration — edited answer text (987654321), answer value, step, question or verification claim rejected for corpus and generated exercises (16 unit + 2 E2E tests, fail on the old code); offline fallback to the independent verifier, flagged "answer only"; 6,000 untouched records of all 15 categories accepted | Exports made before a corpus/engine update are refused; R-011 offers the current version of those exercises instead (trusted copies, 6 unit + 2 E2E tests) | — |
| Open-source dependencies, no paid services | Complete | run: licence check 49 runtime + 150 dev packages, 0 flagged | — | — |

Cloud integration requirements (approved direction; CL-002, CL-003 and CL-004 (with the D-56 security closure: no credential in browser storage) implemented locally and tested with synthetic data — `cloud/worker/test/`, `app/frontend/tests/cloud/` — CL-005 prepared (D-57), staged (D-58), optimised (D-59) and **deployed to production on 2026-12-10 (D-61; owner sign-in, favourite and settings sync, offline queue and logout verified on production)**; the second-account and physical iPhone/iPad tests were owner-waived; CL-006–CL-010 not implemented): see CL-001–CL-010 in `docs/ROADMAP.md` and the
CL-001 design in `docs/cloud/` (readiness: `docs/cloud/CL-001_READINESS_REPORT.md`); existing evidence above describes the static baseline, not the future cloud features. Existing offline and free-service constraints remain active.

## Copyright, security and delivery

| Requirement | Status | Evidence | Gap | Priority |
|---|---|---|---|---|
| No copyrighted textbooks or question banks published | Complete | run: `library/`, `catalog/`, `research/`, `archive/` git-ignored and absent from history; corpus generated by own engines; dictionaries project-original; fonts SIL OFL 1.1 with notices | crossword clues reviewed in Release G (AUD-029, D-69): dictionary 3.0 | — |
| No secrets or personal data in the public repository | Complete (decision recorded) | run: regex scan of all history and tracked files: no keys, tokens, credentials or personal paths | an organisational e-mail-domain pattern in history was handled per owner decision (`docs/DECISION_LOG.md`) | — |
| Public repository + GitHub Pages via Actions | Complete | run: public repo `HussamAltalhi/Algevia`; run 46415468000 green (CI gate, build, deploy, live smoke); browser checks in `docs/PROGRESS.md` | — | — |
| Licence for own code and content | Open decision | `README.md` § Licence lists options | owner decision | P2 |

## Algevia 3.1 (D-71, from 2026-12-19)

The Algevia 3.0 rows below record what each release delivered; they are **not** a statement that every requirement of
the 3.0 brief is met. The requirement-by-requirement reconciliation is `docs/REQUIREMENTS_RECONCILIATION_3.md`
(322 fully implemented, 37 partially, 10 deferred, 52 not implemented, 19 implemented differently, 2 not applicable of
442 rows, 2026-12-19); its open rows are planned in `docs/ROADMAP.md` ("Algevia 3.1", Releases I–M).

| Requirement | Release | Status | Evidence |
|---|---|---|---|
| Requirements reconciliation of the 3.0 brief | I | Done (D-71) | `docs/REQUIREMENTS_RECONCILIATION_3.md`: code evidence per row; key findings re-checked by hand (integer-only answers: inventory 0 non-integer leaves; CS sessions counted as `activity: 'math'`) |
| Offline operation verified in a real browser; service-worker updates; word puzzles offline; network-failure messages | I | Implemented (D-71) | run: live site in Edge 159 (29 checks of the shell, routes, datasets, puzzles, Smart Practice, records), local build before/after (36/36 after); service-worker update proven in Edge (no update while `sw.js` unchanged; update and prompt with the stamp); unit `offline-loading.test.ts` (4); E2E `offline.spec.ts` (crossword and word search offline after clearing the HTTP cache); `audit-public.ts` refuses an unstamped `sw.js` |

## Algevia 3.0 (D-63, from 2026-12-18)

Requirements of the owner's Algevia 3.0 brief, by release (`docs/ROADMAP.md`). Evidence: **run** = executed for the
release named; **code** = concluded from reading code. Rules: `docs/ASSESSMENT.md` §11–§17.

| Requirement | Release | Status | Evidence |
|---|---|---|---|
| Mistake Bank: incorrect practice/test answers, original answer, correct answer, solution, dates, counts, correction history, status, next review, flag, search/filter/sort, practise selected/due/category | A | Implemented | run: unit `learning-review.test.ts`, E2E "mistake bank …" |
| Deterministic spaced repetition with explained rules and owner override | A | Implemented | run: unit schedule replay tests; E2E re-dating |
| Smart Practice: evidence-based, deterministic, explained, configurable, balanced when evidence is insufficient, no repeats | A | Implemented (no session duration setting: count only) | run: unit selection tests; E2E plan → practice |
| Mastery by category and difficulty (none … strong), assisted and browsing excluded | A | Implemented | run: unit mastery tests |
| Daily Challenge, recommended practice, goals, optional streak, due count, continue unfinished test | A | Implemented | run: unit daily tests; E2E daily + goals |
| Sync of review marks, goals, settings, collections, notes and templates (separate opt-in, tombstones, no resurrection) | B | Implemented (migration 0006, schema 6) | run: Worker `sync.test.ts` "personal items"; unit protocol test; cloud E2E "workspace items" |
| Advanced tests: timed/untimed, auto-submit at the deadline (also after reopening), mark for review, templates, diagnostic placement, speed drill with pace | B | Implemented | run: unit `learning-workspace.test.ts`; E2E "speed drill …", "diagnostic test …" |
| Confidence tracking (optional, never scored) and calibration | B | Implemented | run: unit "marks and confidence never change a score", calibration tests; E2E |
| Performance Dashboard 2.0: retention, review workload, mastery map, tests by type, calibration, documented denominators | B | Implemented (`ASSESSMENT.md` §16) | run: unit insights tests; E2E Performance checks |
| My Workspace: collections, notes, templates, goals summary, JSON export | B | Implemented (no folders/tags: collections only) | run: unit workspace tests; E2E "workspace: …" |
| New mathematics domains, ~100,000 verified exercises, generation options (AUD-014) | C | Implemented: extension dataset 3.0.0 (6 categories, 10,500; 61,500 in all), answer shapes `{value}`/`{values}`, generation options; the ~100,000 is a direction, not a quota (D-65) | run: SymPy 10,500/10,500, steps 58,555/0 failures, schema 61,500 records, inventory both datasets, unit `math-ext.test.ts`, pytest `test_ext_verifiers.py`, E2E "new verified mathematics" |
| Computer Science practice | D | Implemented: dataset `algevia-cs` 1.0.0 (CS01–CS09, 9,000; never counted as mathematics), own page, answer shape `{sequence}`, no code or SQL executed in the app (D-66). Complexity (big-O) left out: its answers are not integers | run: steps 44,824/0 failures, SymPy/sqlite3 9,000/9,000, schema 70,500 records, inventory three datasets, unit `cs.test.ts`, pytest `test_cs_verifiers.py`, E2E "Computer Science" |
| Graphing & visualization | E | Implemented (D-67): function plotter (three functions, parameters, roots, intercepts, intersections), calculus (symbolic derivative, tangent/secant, limit table, Riemann/trapezoid/Simpson with a reference value), linear algebra (2×2 transformation, determinant, eigenvectors, vectors), probability (exact distribution beside a seeded simulation, statistics, conditional probability), discrete (truth tables, BFS/DFS/Dijkstra, DFA runs); safe parser, no eval | run: unit `viz.test.ts` (parser bounds and refusals, derivative vs central difference, integration orders, graphs vs Floyd–Warshall, automata vs brute force); E2E "graphing and visualisation" (4, incl. Arabic on a 360 px phone) |
| New puzzle engines | F | Group A implemented (D-68): Kakuro-style sums, nonograms, arithmetic cages, Futoshiki, magic squares, cryptarithms — seeded generators, independent rule checkers, solvers proving exactly one solution; play with pointer, touch and keyboard, hints, reveal, restart, active time, identity links, saved puzzles; results as puzzle sessions (History replay, Performance), synced through migration 0007 (schema 7). Groups B and C not started (V3-F2, V3-F3) | run: unit `logic.test.ts` (determinism, ids, checker and solver agreement, brute-force uniqueness, line solver vs enumeration, mutated solutions rejected); E2E "logic puzzles" (4, incl. Arabic on a 360 px phone); Worker `sync.test.ts` "logic-puzzle sessions" (4) |
| Workbook templates, dictionaries (AUD-029) | G | Implemented (D-69): logic-puzzle sections in PDF workbooks with answer keys, ink saving, spacing, named templates, build history with exact rebuild; dictionaries 3.0 (Arabic 930, English 437; 2.0 frozen for replays), 76 reviewed corrections, new themes, version recorded per puzzle; crossword generator 2.1.0 independent of the browser's sort | run: unit `pdf-logic.test.ts` (every kind and level stays inside its box, keys print the solution, arrangement optimal), `dictionaries.test.ts` (2.0 hashes, manifest, validity, no clue gives its own answer, corrections applied, every theme generates, version routing, engine independence); PDF font tests over both dictionary versions; E2E "workbook and dictionaries" (3) |
| Feedback notebook, navigation groups, documentation reconciliation | H | Implemented (D-70): local feedback notebook (type, page, text ≤ 4,000, open/done; kind `feedback` never synchronised, not counted in the sync preview; JSON and Markdown export, text quoted); menu grouped into Learn / Practise smarter / Puzzles / Your progress / App with every earlier route kept; Home *Sections*; app version 3.0.0; README, user guide, testing guide, architecture, offline and cloud docs and skills checked against the app | run: unit `feedback.test.ts` (8); E2E "navigation, Home and the feedback notebook (Release H, D-70)" (3: grouped menu, all routes and deep links, exports, no request sent, Arabic RTL at 375 px) |
