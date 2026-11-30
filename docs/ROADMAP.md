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
| R-001 | Independent verification of worked-solution steps for determinant, system and matrix categories (C01–C03, C07–C14) | `scripts/verify/verify_corpus_sympy.py` or a new verifier; engines' step emitters | A correct final answer is not enough; today only C04–C06 steps are machine-checked | Every intermediate matrix/value in every step of all 51,000 records is re-derived and consistent; final step equals `answer.value`; 0 failures, wired into CI | math-integrity · SymPy step report |
| AUD-005 | Keep KaTeX fonts inside formulas (language font rules must not reach `.katex`); render `\neq` | `app/frontend/src/index.css` | Mathematics must be independent of UI fonts; 7,144 exercises show a missing glyph | Digit/operator computed font is KaTeX under three UI fonts; `\neq` renders; new E2E assertion | algevia-ux · E2E |
| AUD-006 | Batch layout: no scrollbar under fitting formulas, no hidden content at 820–1024 px | `.math` CSS, `src/ui/pages/Practice.tsx` | Core reading experience in batch mode | 0 overflowing cells at 1366/1920 px; nothing hidden at 820/1024 px; E2E check | algevia-ux · E2E + screenshots |
| AUD-007 | "Mixed" difficulty from the corpus draws all levels | `app/frontend/src/data/corpus.ts` (`loadFromCorpus`) | A 50-item mixed batch currently contains one level | ≥ 4 levels in a 50-item batch for 10 seeds; determinism by seed kept | math-integrity · unit test |
| AUD-008 | Error boundary per page; importer rejects records missing fields the views read | `src/App.tsx`, `src/data/io.ts` | One malformed import blanks the whole app | Malformed file rejected with a message; injected render error recoverable | algevia-ux · unit + E2E |
| AUD-004 | Restore `scripts/library/build_bibliography.py` (damaged, never committed) and review `catalog.py` for publication | `scripts/library/` (git-ignored for now) | Library tooling lost; depends on **[owner]** wanting it public | Both scripts reviewed; rebuild reproduces the 709-record catalogue | algevia-audit |

## P2 — quality, usability, performance

| ID | Task | Files / area | Acceptance criteria | Skill |
|---|---|---|---|---|
| R-004 | Version the dataset cache (`algevia-data-v2` is fixed and `/data/` is cache-first) so a corpus update cannot serve stale manifests/chunks | `public/sw.js`, `src/data/corpus.ts` | After a dataset version bump, a previously downloaded category serves the new manifest; offline E2E extended | offline-architecture |
| AUD-018 | Tools and tests write into tracked `reports/` files | `vitest.config.ts`, `playwright.config.ts`, e2e specs, scripts | A full test run leaves `git status` clean; evidence refreshed only on purpose | regression-gate |
| AUD-017 | Add lint/format (ESLint, Prettier) and JSON-Schema validation of chunks to CI | `app/frontend`, `.github/workflows/ci.yml` | CI fails on lint errors and schema violations | regression-gate |
| AUD-011 | Define and implement "hide all answers" in detailed-solutions mode **[owner]** | `Practice.tsx` | Agreed behaviour covered by E2E | algevia-ux |
| AUD-019 / AUD-010 / AUD-013 | Single mode under a filter; dark-mode toggle first click; keep the batch across navigation | `Practice.tsx`, `App.tsx` | Each defect has a passing automated test | algevia-ux |
| AUD-012 | Re-verify imported exercises and mark provenance "imported" | `src/data/io.ts` | A tampered answer is rejected or visibly flagged | math-integrity |
| AUD-014 | Generation options panel (ranges, signs, zero, dimensions, unknowns, subcategory) **[owner priority]** | engines, Practice UI | Each option verified by property tests | math-integrity, algevia-ux |
| AUD-031 | Global per-test timeout and hang diagnosis for the unit suite | `vitest.config.ts` | Suite finishes within its timeout on three consecutive runs; no orphan Node processes | regression-gate |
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
| R-006 | C07 manifest `subcategories` omits `gauss_jordan_3x3_legacy` (360 records) and `gauss_jordan_4x4_legacy` (180) that records use; check all manifests | math-integrity |
| AUD-015 / AUD-016 | New categories (programming, logic, SQL) and personal-library acquisition — scope decisions **[owner]** | algevia-audit |

## Recommended next task

**R-001 — independent verification of worked-solution steps.** It is the only open item that touches mathematical
correctness of what is already published, it is fully automatable, and it extends the existing SymPy gate in CI.
Then AUD-005 and AUD-006 (the two visible defects in mandatory display areas).
