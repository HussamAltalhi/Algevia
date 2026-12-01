# Roadmap

Evidence-based plan as of **2026-11-30** (after the repository was published and the CI/Pages pipeline was set up).
Order within a priority follows: mathematical correctness → regression prevention → stable deployment → core
functionality → Arabic/English usability → performance → extras. Owner decisions are marked **[owner]**.
Requirement status: `docs/REQUIREMENTS_TRACEABILITY.md`. Skills: `docs/SKILLS.md`.

## Milestone history

| Milestone | Status |
|---|---|
| V2-P0 … V2-P7 (baseline, database-free architecture, engines, interface, typography, puzzles + PDF, 51,000 corpus, performance/offline) | Verified 2026-11-25; re-verified 2026-11-30 (typecheck, 132 unit, 6 Python, 15 E2E, SymPy 51,000/0) |
| V2-P8 Personal library | In progress — catalogue only, 0 books acquired |
| V2-P9 GitHub Pages | Public repository + Actions deployment set up 2026-11-30 (see `docs/GITHUB_PAGES_DEPLOYMENT.md`) |
| V2-P10 QA & delivery | Reports in `reports/`; project skills in `.claude/skills/` |

## P0 — critical

| ID | Task | Files / area | Reason · dependencies | Acceptance criteria | Skill · verification |
|---|---|---|---|---|---|
| R-002 | Off-device backup of the untracked private folders (`archive/legacy-9999` — the only copy of the previous phase — plus `library/`, `catalog/`, `data/private/`, `research/`) | local folders (git-ignored) | Tracked work is now on GitHub, but these folders exist on one disk; the previous disk silently corrupted files (AUD-001). **[owner]** chooses the destination | A dated copy on a second device; SHA-256 lists match | — · hash comparison |

## P1 — essential

| ID | Task | Files / area | Reason · dependencies | Acceptance criteria | Skill · verification |
|---|---|---|---|---|---|
| ~~R-001~~ | **Done 2026-11-30.** Independent verification of every worked-solution step | `scripts/verify/verify_steps.py`, `scripts/verify/texmath.py`, `tests/python/test_verify_steps.py`, CI math job | — | 51,000 records / 395,114 steps re-derived, 0 failures; 67,475 single-number/sign mutations detected except 7 provably equivalent ones; runs in CI | math-integrity |
| ~~R-008~~ | **Done and released 2026-12-01** (owner approved the rebuild; merge `a01c040`, deploy run 46612303069, live smoke 14/14, live dataset 2.1.0). Determinant equations (C01-A L4/L5, C01-B L5, 2,996 records) write out ad − bc with x, or the cofactor expansion along the row/column through x, before "det = 13x + 29"; dataset 2.1.0, engines 2.1.0 | `src/engines/math/determinants.ts`, `scripts/verify/verify_steps.py`, rebuilt C01 data | — | verify_steps requires the expansion (2,996 failures on the old corpus, 0 after; 406,094 steps); SymPy 51,000/0; ids, fingerprints, questions and answers unchanged | math-integrity |
| ~~AUD-005~~ | **Done 2026-11-30 (branch `feature/aud-005-006-math-ui`).** UI fonts no longer reach formulas: `:lang()` → `[lang|=…]` | `app/frontend/src/index.css` | — | CDP check: 0 of 27 UI fonts leak into formulas (before: 27/27 + ≠ drawn as a missing glyph); E2E `math-layout.spec.ts` | algevia-ux |
| ~~AUD-006~~ | **Done 2026-11-30 (same branch).** Content-aware batch rows (answer/solution wrap below the question only when the formula does not fit); `.math` padding/negative margins absorb KaTeX's 2 px strut and tall delimiters | `app/frontend/src/index.css`, `src/ui/pages/Practice.tsx` | — | 1,680 formulas × 42 width/language/category cases: hidden-but-fitting 252 → 0, stray scrollbars 154 → 0, visible ink cut 21/82 → 0; overflow left only where a formula is wider than a phone screen (scrolls in its own box) | algevia-ux |
| ~~AUD-007~~ | **Done 2026-11-30 (branch `feature/aud-007-008`).** "Mixed" draws every level in proportion to what each level publishes (largest remainders, shortfalls redistributed), levels interleaved by seed; fixed-level batches unchanged | `app/frontend/src/data/corpus.ts` | — | 10 seeds × 3 categories: every 50-item mixed batch has all 5 levels (before: 1 level); property test of the allocation; fixed-level snapshot identical to pre-fix | math-integrity |
| ~~AUD-008~~ | **Done 2026-11-30 (same branch).** Importer requires every field the views read (verification, provenance, handwriting, instruction key, subcategory, seed, fingerprint, step parameters, safe id); error boundary around every page with retry; verification line renders defensively | `src/data/io.ts`, `src/ui/PageErrorBoundary.tsx`, `src/App.tsx`, `Practice.tsx`, strings | — | The audit's file (records without `verification`) is rejected with a message; an injected render error shows a recoverable Arabic/English message instead of an empty `#root` (before: 0 bytes of DOM, no navigation) | algevia-ux |
| AUD-004 | Restore `scripts/library/build_bibliography.py` (damaged, never committed) and review `catalog.py` for publication | `scripts/library/` (git-ignored for now) | Library tooling lost; depends on **[owner]** wanting it public | Both scripts reviewed; rebuild reproduces the 709-record catalogue | algevia-audit |

## P2 — quality, usability, performance

| ID | Task | Files / area | Acceptance criteria | Skill |
|---|---|---|---|---|
| ~~R-004~~ | **Done and released 2026-12-01** (merge `b6719ce`, deploy run 46520895808, live smoke 14/14, both offline E2E tests pass against the live site). Manifests revalidated / network-first; chunk URLs versioned by SHA-256; every chunk hashed against its manifest before use or storage; downloads `none`/`current`/`outdated` with "Update" in Settings and ↻ on the Dashboard; downloads made before versioned URLs still serve offline | `public/sw.js`, `src/data/corpus.ts`, Settings, Dashboard | After a dataset version bump, a previously downloaded category serves the new manifest (before: the stored one); outdated download flagged and refreshed; offline E2E extended; new app under the old service worker verified | offline-architecture |
| ~~AUD-018~~ | **Done and released 2026-12-01** (merge `93be408`, deployed with the font-test fix `d03deca`: deploy run 46604221309, live smoke 14/14). Tests and tools write to the git-ignored `reports/local/latest/` (same layout as `reports/`, one helper `scripts/evidence.ts`); tracked evidence changes only with `ALGEVIA_EVIDENCE=1`, a full SymPy `--stamp` run or a full corpus build; partial runs never replace it; runner JSON reports never leave the run folder (they hold local paths); gate `clean-tree` row and a CI step fail when checks change the working tree | `scripts/evidence.ts`, test configs, e2e specs, scripts, `verify_corpus_sympy.py`, gate runner, `ci.yml`, Windows scripts | A full test run leaves `git status` clean: 29 tracked files rewritten before, 0 after; `--only` SymPy run no longer breaks `test_published_corpus_report_passed` | regression-gate |
| ~~AUD-017~~ | **Done 2026-12-01 (branch `aud-017-lint-format-schema`).** ESLint (typescript-eslint, react-hooks) and Prettier on the frontend code (formatting in its own commit, listed in `.git-blame-ignore-revs`); JSON Schemas for every published data file (`app/frontend/schemas/`, `scripts/validate-data.ts`); CI steps and gate rows `lint`, `format`, `schema` (D-36) | `app/frontend`, `.github/workflows/ci.yml`, gate | CI fails on lint errors and schema violations: on `main` ESLint reports 35 errors and Prettier 62 files; 13 mutations of the data each fail naming file and record; the published data passes (240 files, 51,000 records) | regression-gate |
| AUD-011 | Define and implement "hide all answers" in detailed-solutions mode **[owner]** | `Practice.tsx` | Agreed behaviour covered by E2E | algevia-ux |
| ~~AUD-019 / AUD-010 / AUD-013~~ | **Done and released 2026-12-01** (merge `7a81d20`, deploy run 46700087516, live smoke 14/14). AUD-019: "Generate new exercise" inserts after the current exercise in the batch and shows it; if it does not match the active filter the filter is cleared. AUD-010: the dark state comes from the settings and the computer's setting (followed while open), not from the page during render. AUD-013: each practice page (Mathematics, Mixed Practice) keeps its batch, shown answers/solutions, mode, filters, page, position and form in memory for the open tab; saved batches stay the JSON files **[owner: an in-app list of saved batches]** | `Practice.tsx`, `App.tsx`, `src/ui/practiceSession.ts` | 3 E2E tests, each failing on the old code at the defect: counter stays "1 / 1" → "4 / 51" with the new G- exercise; theme in 4 start states (saved dark/light, system dark/light) plus a change of the computer's setting: one click switches, icon matches; batch, page 2, a shown answer, filter and form survive Dashboard → Mathematics, Mixed Practice keeps its own | algevia-ux |
| ~~AUD-012~~ | **Done 2026-11-30 (branch `feature/aud-012-import-reverify`).** Every imported record is compared with a trusted copy — the published corpus record (C…-L…-nnnnnn) or the exercise regenerated from its seed (G-…) — and the whole file is refused if any record differs; offline, the independent verifier recomputes the answer and the record is flagged "answer only". "Imported" badge + check in the verification line; the marker is never exported | `src/data/importCheck.ts`, `src/data/io.ts`, `Practice.tsx`, strings | A tampered answer is rejected or visibly flagged — edited answer text (the audit's 987654321), answer value, step, question or verification claim: all rejected, corpus and generated | math-integrity |
| AUD-014 | Generation options panel (ranges, signs, zero, dimensions, unknowns, subcategory) **[owner priority]** | engines, Practice UI | Each option verified by property tests | math-integrity, algevia-ux |
| ~~AUD-031~~ | **Done and released 2026-12-01** (merge `88f8868`, deploy run 46686844260, live smoke 14/14). Diagnosis: the 2026-11-25 run that used a CPU core for 23.6 hours was the Sudoku contradiction test running against the solver before its early contradiction check (commit `cb18ade`; the check came with the test in `16e5202`). Hang guard: a watchdog thread in every test worker stops a test, its hooks or the loading of a test file that blocks the worker beyond testTimeout + 30 s (150 s), names it, and Vitest fails the file; `Rng.nonzero` over [0, 0] and `Rng.int` over more than 2³² values throw instead of looping forever | `tests/unit/support/hang-guard.ts`, `vitest.config.ts`, `tests/unit/hang-guard.test.ts`, `tests/fixtures/hang/`, `src/core/rng.ts` | Nested run on a never-yielding fixture: killed after 60 s still running before, ends by itself in ~5 s naming the test and the blocked file after, no process left; the 2026-11-25 solver re-created: stopped after 151 s naming the test; three consecutive full runs 184/184 in 9–10 s, no Node process left; corpus rebuilt with the new `Rng`: 220 chunks byte-identical | regression-gate |
| ~~R-012~~ | **Done and released 2026-12-01** (merge `4d7265b`, deploy run 46617997057, live smoke 14/14). `scripts/license-report.mjs` exits 1 and names each package (runtime or development) whose licence is outside the allow-list or missing; `--no-report` checks without writing; `Check-Licenses.ps1` fails too (after writing the SBOM); the gate runs the licence and audit checks when their scripts change | `app/frontend/scripts/license-report.mjs`, `tests/unit/license-check.test.ts` | A GPL and an unlicensed package in a fixture tree: exit 0 before, exit 1 naming both after; an allowed tree passes; real tree 49 runtime + 150 dev, 0 flagged | regression-gate |
| R-005 | Choose a licence for code and content **[owner]** | `LICENSE`, `README.md` | Licence file committed; README updated | — |

## P3 — optional enhancements

| ID | Task | Skill |
|---|---|---|
| AUD-020 | PDF: continuous page numbers across answer keys; 2-per-page crosswords; report shortfalls | algevia-pdf |
| AUD-022 / AUD-024 / AUD-025 / AUD-026 | Skip link and stronger control borders; remaining translations; confirm "reset to defaults"; first-visit offline wording | algevia-ux |
| AUD-023 | Font status race ("failed" flashes before "loaded") | algevia-ux |
| AUD-027 | Remove unused `@fontsource-variable/baloo-bhaijaan-2` and empty skeleton folders **[owner approval for deletion]** | regression-gate |
| AUD-028 | Brand assets: PNG/maskable PWA icons, social preview image | algevia-ux |
| AUD-029 | Semantic review of 992 crossword clues; grow the English dictionary | algevia-pdf |
| AUD-030 | Denser compact batch rows | algevia-ux |
| R-009 | A 5,000-exercise batch at a level with only 400 published exercises (e.g. C07 L5) generates the other 4,600 in the worker: ≈ 60 s before the first page (measured 2026-11-30, unchanged by AUD-006). Show progress or cap generation per request | algevia-ux, math-integrity |
| R-010 | On phones (≤ 390 px) and at 200 % zoom, 4×4 Gauss-Jordan systems are wider than the screen and scroll horizontally inside their own box (genuine, not clipped). Consider a stacked/compact rendering for very narrow screens; Safari does not make scroll boxes keyboard-focusable (Chromium/Firefox do) | algevia-ux |
| R-007 | Clearer notation flagged by verify_steps notes (all mathematically correct): Sarrus factors written side by side, e.g. `234` for 2·3·4 (3,557 steps); 1×1 minors written `\|−1\| = −1` (754); negative denominators `\dfrac{1}{-3}` in Gauss-Seidel formulas (1,262); `+ 0` constant terms (126); `0X` in matrix-equation questions (40) | step emitters; corpus rebuild **[owner approval]** | algevia-ux, math-integrity |
| ~~R-011~~ | **Done and released 2026-12-01** (merge `9eced2f`, deploy run 46725997896, live smoke 14/14). A refused batch file whose refused records all have a trusted counterpart (published record by id, or regeneration from the seed) offers **Load the current version** with a notice; the loaded records are the trusted copies, marked "current version"; otherwise the file is refused as before (D-35) | `src/data/importCheck.ts`, `Practice.tsx`, strings | algevia-ux, math-integrity |
| R-006 | C07 manifest `subcategories` omits `gauss_jordan_3x3_legacy` (360 records) and `gauss_jordan_4x4_legacy` (180) that records use; check all manifests | math-integrity |
| AUD-015 / AUD-016 | New categories (programming, logic, SQL) and personal-library acquisition — scope decisions **[owner]** | algevia-audit |

## Recommended next task

R-001, AUD-005 … AUD-008, AUD-012, R-004, AUD-018 (with the font-test fix, D-30), R-008 (dataset 2.1.0), R-012 and
AUD-031, AUD-019/AUD-010/AUD-013 and R-011 are released (the last eight on 2026-12-01). AUD-017 is done on
`aud-017-lint-format-schema` (awaiting release approval). Next, without owner approval: **R-006** (manifest
`subcategories` lists that omit values the records use; the new schema validator can check them), then AUD-023 (font
status race).
