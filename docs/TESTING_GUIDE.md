# Testing Guide

| Suite | Location | Run | Covers |
|---|---|---|---|
| Unit / property / integrity (236) | `app/frontend/tests/unit` | `npx vitest run` | the row-height estimate follows what a row shows (R-013), no literal interface text in the components (TypeScript parse of every `.tsx`), every translation key used, import errors carry a translated code, "reset to defaults" keeps the language (AUD-024/025), every generated exercise names a subcategory its engine lists, per category (R-006); JSON Schema validation of the published data (the data passes; 15 mutations of a small copy each fail naming the file and the record, including a subcategory used but not listed in the manifest and one listed but unused; an unlisted and a non-JSON file fail; schema step kinds = labelled step kinds) and the lint and format configurations reach the code (AUD-017), a test or test file that never yields is stopped and named by the hang guard, and no worker process stays behind (a nested Vitest run on `tests/fixtures/hang`, AUD-031), `Rng` refuses ranges it can never draw from, the licence check fails on a licence outside the allow-list (fixture trees, R-012), determinant equations show their expansion before the linear form (R-008), where results are written (AUD-018), dataset versioning (versioned chunk URLs, revalidated manifests, chunk refused when its SHA-256 differs from the manifest, download status none/current/outdated and update) with `tests/helpers/publicData.ts` (static-site fetch + in-memory Cache API), import re-verification (published records and regenerated exercises compared with the imported ones: edited answer text, value, step, question or verification claim rejected; offline verifier fallback flagged; export drops the marker; R-011: the current version offered for a refused record is the published record or the regeneration, in file order, kept once, and nothing is offered when a refused record has no trusted counterpart), mixed-difficulty allocation (property + 10 seeds × 3 categories + fixed-level snapshot), strict batch import (12 malformed-record cases, round-trip of corpus and generated exercises), exact arithmetic (fast-check), every category × level (verified, unique, integer answers, steps), determinism/regeneration, duplicate keys incl. cross-category, linear-step equivalence, Gauss-Seidel honesty, shortfall reporting, Sudoku two-solver uniqueness, Arabic normalization (hamza/alif/taa marbuta/alif maqsura/diacritics), crossword structure + corrupted-grid detection, i18n parity, settings recovery & font independence, self-hosted fonts, import safety, questions-only export, dataset checksums, no DB/private files in `public/` |
| Python (108) | `tests/python` | `runtime\python312\python.exe -m pytest -q tests\python` | SymPy verifier checks (incl. Hypothesis), SQLite export round-trip, full-corpus report, step verifier (incl. mutation test; a determinant equation without its expansion, or expanded along a line without x, fails) |
| E2E (41) | `app/frontend/tests/e2e/app.spec.ts`, `offline.spec.ts`, `math-layout.spec.ts`, `robustness.spec.ts`, `practice-mixed.spec.ts` | build, then `npx playwright test app.spec.ts offline.spec.ts math-layout.spec.ts robustness.spec.ts practice-mixed.spec.ts` | skip link and ≥ 3:1 control borders in both themes, ≥ 44 px targets on a touch screen, no English in the Arabic interface (labels, import error, settings import confirmation in the new language), confirmed reset that keeps the language, offline card "Ready for offline use" on the first visit (AUD-022/024/025/026), every one of the 34 fonts goes "loading" → "loaded" when first chosen, never "failed" on the way (AUD-023), "Generate new exercise" under a filter (AUD-019), one-click theme switch in 4 start states (AUD-010), batch and its state kept across pages (AUD-013), dashboard counts (AR light/dark), batch visibility semantics and ID preservation, modes + shortcuts, worker generation, copy safety, typography (3 required fonts, independence, persistence, no CDN), font failure fallback, Sudoku sizes, Arabic crossword RTL, Sudoku + Arabic crossword PDFs rendered with pdf.js, responsive tablet/mobile, routing + invalid import, offline PWA, **dataset updates** (a downloaded category follows a new manifest online, outdated download flagged and updated, pre-R-004 download still serves offline); **math typography** (fonts actually used inside formulas under all 27 UI fonts, ≠ present) and **batch layout** (a 250-row page with every solution open lays out only the rows near the viewport, keeps its length within 25 % of the real one, reaches its last row, prints every row — R-013; the formula probe leaves at most one live DOM Range — R-009; no hidden-but-fitting formula, no stray scrollbar, no clipped ink, wrapping rows, keyboard-reachable wide formulas, table roles); **robustness** (malformed import rejected with a message; injected render error → recoverable Arabic/English message, shell intact), **import re-verification** (a published exercise with an edited answer refuses the file; untouched exercises show the "Imported" badge; offline import flagged "answer only"; a file exported before an update offers the current version, loads nothing until accepted, and a refused file without counterparts offers nothing — R-011) and **mixed difficulty** through the interface |
| Lint | `app/frontend/eslint.config.js` | `npx eslint .` | `@eslint/js` + `typescript-eslint` recommended rules on source, tests, scripts, configs and `public/sw.js`; React hook rules on `src/` (AUD-017) |
| Format | `app/frontend/.prettierrc.json`, `.prettierignore` | `npx prettier --check .` (fix: `npx prettier --write .`) | single quotes, 120 columns; published data, build output, fixtures and the lockfile are not formatted |
| Data schemas | `app/frontend/schemas/*.schema.json`, `scripts/validate-data.ts` | `node scripts/validate-data.ts [--data <folder>]` | every manifest, chunk, record and dictionary in `public/data` against its JSON Schema; chunk headers against manifests and records; each manifest lists exactly the subcategories its records use (R-006); no unlisted JSON file |
| Benchmark | `tests/e2e/bench.spec.ts`, `scripts/benchmark.ts` | `npx playwright test bench.spec.ts`; `node scripts/benchmark.ts` | measured timings |
| Corpus verification | `scripts/verify/verify_corpus_sympy.py` | `--stamp`; `--root mathematics-ext/manifest.json` for dataset 3.0.0 | all 51,000 records; 10,500 in the extension (report `sympy-verification-ext.json`) |
| Extension verifiers | `scripts/verify/steps_ext.py`, `tests/python/test_ext_verifiers.py` | `verify_steps.py --root mathematics-ext/manifest.json` | 58,555 steps of C15–C20 re-derived with the standard library; one record per subcategory verifies, every single-number/sign mutation and a wrong answer are detected |
| Computer Science verifiers | `scripts/verify/steps_cs.py`, `tests/python/test_cs_verifiers.py` | `verify_steps.py --root cs/manifest.json`; `verify_corpus_sympy.py --root cs/manifest.json` | 44,824 steps of CS01–CS09 re-derived with the standard library (SQL through `sqlite3` in memory, after a read-only check); SymPy cross-checks Boolean algebra, inversions and automaton counts; mutations, wrong answers and refused SQL are detected |
| Visualisation maths | `tests/unit/viz.test.ts` (`src/viz/`) | `npx vitest run tests/unit/viz.test.ts` | the expression parser (accepted syntax, refused names and code, length/size/depth bounds with error codes), symbolic derivative against a central difference, roots, integration-rule error orders and Simpson's exactness on cubics, limit tables, sampling breaks at poles, ticks, 2×2 algebra identities, exact distributions and moments, seeded simulations, truth tables, BFS/DFS/Dijkstra against Floyd–Warshall, the automata against brute-force enumeration |
| Logic puzzles | `tests/unit/logic.test.ts` (`src/engines/logic/`) | `npx vitest run tests/unit/logic.test.ts` | determinism and ids per kind and level; every generated puzzle accepted by its rule checker and solved uniquely by its solver, equal to the stored solution; uniqueness by brute force (all 4×4 Latin squares, all 9! magic-square arrangements, every digit assignment of small cryptarithms, an independent Kakuro counter, every 5×5 nonogram row pattern); the line solver against enumeration (fast-check); mutated solutions rejected; Kakuro's solver budget reported |
| Logic puzzles in PDF, dictionaries 3.0 | `tests/unit/pdf-logic.test.ts`, `tests/unit/dictionaries.test.ts` (`src/pdf/logic.ts`, `public/data/dictionaries/`) | `npx vitest run tests/unit/pdf-logic.test.ts tests/unit/dictionaries.test.ts` | every kind and level draws inside its `logicDims` box (puzzle and key); keys print the solution; the board arrangement is optimal and legible; 2.0 dictionaries byte-identical (SHA-256); manifest sizes and hashes; 3.0 entries valid, labelled, new answers unique, no clue containing its own answer; corrections applied by id; every theme makes crosswords and word searches; version routing (none recorded = 2.0); crossword 2.1.0 identical under another sort implementation, 2.0.0 not |
| Visual evidence (manual run) | `app/frontend/tests/visual/` (+ `tests/helpers/mathprobe.ts`) | `VISUAL_OUT=../../reports/visual/<label> npx playwright test --config tests/visual/visual.config.ts` | screenshots + metrics.json: 7 widths × 2 languages, zoom 125/200 %, every UI font, clipping pixel check, single/solutions views, 50/250-row performance, console errors — run before and after UI changes |
| Worked-solution steps | `scripts/verify/verify_steps.py` (+ `texmath.py`) | `python -I scripts/verify/verify_steps.py [--only C07] [--json out.json]` | every one of the 406,094 steps re-derived from `data` with exact rationals (no project code, no SymPy); unknown step kinds fail; a determinant equation must show its expansion before `det = ax + b`; ambiguous notation counted as notes |
| Step-verifier sensitivity | `tests/python/test_verify_steps.py` | part of `pytest tests/python` | helpers vs SymPy (Hypothesis), evaluator cases, one record per subcategory verifies, every single-number / sign mutation of those records is detected |
| Corpus invariants | `.claude/skills/math-integrity/scripts/corpus-inventory.mjs` | `node …/corpus-inventory.mjs` (repo root) | counts vs targets and quotas, checksums, schema fields, integer answers, 5 duplicate keys — independent of project code |
| Deployment smoke | `app/frontend/scripts/verify-deployment.mjs` | `node scripts/verify-deployment.mjs <url> [--all-chunks]` | live/previewed site: shell, base path, service worker, precache files, manifests, chunk checksums, dictionaries |
| Check selection | `.claude/skills/regression-gate/scripts/affected-checks.mjs` | `--run`, `--full`, `--base main` | runs exactly the checks a change requires and prints PASS/FAIL |

CI (`.github/workflows/ci.yml`) runs lint, format check, type check, Vitest, data-schema validation, build, artifact
audit, licence check and E2E (Chromium) in
one job and SymPy + step verification + pytest in another, on every pull request; the Pages workflow reuses it as
its gate. Both jobs end by failing if the checks left `git status` non-empty.

E2E tests that fake a failure of the app's own requests with `page.route()` must block service workers
(`test.use({ serviceWorkers: 'block' })`): the app's worker answers font and data requests itself, out of the route's
sight, so the fake failure would apply only when the worker had not yet taken control (D-30). Offline tests keep the
worker and use `context.setOffline()`.

## Tests that never finish (AUD-031)

`testTimeout` (120 s) fails a test that waits too long, but it is a timer on the test worker's event loop: code that
never yields — an endless loop, an exhaustive search — blocks that loop, so the timeout never fires, the run never
ends and its Node processes stay behind. That happened on 2026-11-25: a run spent 23.6 CPU-hours in the Sudoku solver
proving that a grid with two 5s in one row has no solution, before its early contradiction check existed.

The hang guard (`tests/unit/support/hang-guard.ts`, a `setupFiles` entry) runs a watchdog thread in every test
worker. When a test, the hooks after it or the loading of a test file has blocked the worker for longer than the hang
limit (testTimeout + 30 s = 150 s), it prints

```
[hang-guard] tests/unit/<file>.test.ts > <suite> > <test>: still running after 150 s (hang limit 150 s).
```

and ends that worker; Vitest reports the file as failed ("Worker exited unexpectedly") and the run finishes with exit
code 1. Fix the loop or search in the named test or the code it calls; do not raise the limit. If the run itself is
stopped (Ctrl+C, a CI timeout), Vitest's own watchdog ends its workers. `tests/unit/hang-guard.test.ts` runs a nested
Vitest on `tests/fixtures/hang/` (4 s limit) to check that the run ends, names what blocked and leaves no process.

## Where results go (AUD-018)

Every run writes its results to the git-ignored `reports/local/latest/` — JSON results in `data/`, screenshots in
`screenshots/`, sample PDFs in `pdf-samples/`, visual evidence in `visual/` (unless `VISUAL_OUT` names a folder),
licence report and SBOM at the top. Running tests or tools therefore never changes a tracked file; the regression gate
(`clean-tree` row) and CI check this.

The tracked evidence in `reports/` (`data/`, `screenshots/`, `pdf-samples/`, `dependency-license-report.md`,
`sbom.cyclonedx.json`) is refreshed only on purpose, and committed on its own:

| To refresh | Command |
|---|---|
| Any test or tool result | the same command with `ALGEVIA_EVIDENCE=1`, e.g. `ALGEVIA_EVIDENCE=1 npx playwright test app.spec.ts` (PowerShell: `$env:ALGEVIA_EVIDENCE='1'`, then remove it) |
| SymPy verification report | a full `verify_corpus_sympy.py --stamp` (writes the report together with the manifest stamps); `--only`/`--sample` runs never replace it |
| Corpus build log | a full `node scripts/build-corpus.ts` into `public/data` (the published corpus and its log change together) |

Never report a suite as passing unless it was run; results of the last run are in `docs/PROGRESS.md`.
