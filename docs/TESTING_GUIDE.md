# Testing Guide

| Suite | Location | Run | Covers |
|---|---|---|---|
| Unit / property / integrity (132) | `app/frontend/tests/unit` | `npx vitest run` | exact arithmetic (fast-check), every category × level (verified, unique, integer answers, steps), determinism/regeneration, duplicate keys incl. cross-category, linear-step equivalence, Gauss-Seidel honesty, shortfall reporting, Sudoku two-solver uniqueness, Arabic normalization (hamza/alif/taa marbuta/alif maqsura/diacritics), crossword structure + corrupted-grid detection, i18n parity, settings recovery & font independence, self-hosted fonts, import safety, questions-only export, dataset checksums, no DB/private files in `public/` |
| Python (17) | `tests/python` | `runtime\python312\python.exe -m pytest -q tests\python` | SymPy verifier checks (incl. Hypothesis), SQLite export round-trip, full-corpus report, step verifier (incl. mutation test) |
| E2E (22) | `app/frontend/tests/e2e/app.spec.ts`, `offline.spec.ts`, `math-layout.spec.ts` | build, then `npx playwright test app.spec.ts offline.spec.ts math-layout.spec.ts` | dashboard counts (AR light/dark), batch visibility semantics and ID preservation, modes + shortcuts, worker generation, copy safety, typography (3 required fonts, independence, persistence, no CDN), font failure fallback, Sudoku sizes, Arabic crossword RTL, Sudoku + Arabic crossword PDFs rendered with pdf.js, responsive tablet/mobile, routing + invalid import, offline PWA; **math typography** (fonts actually used inside formulas under all 27 UI fonts, ≠ present) and **batch layout** (no hidden-but-fitting formula, no stray scrollbar, no clipped ink, wrapping rows, keyboard-reachable wide formulas, table roles) |
| Benchmark | `tests/e2e/bench.spec.ts`, `scripts/benchmark.ts` | `npx playwright test bench.spec.ts`; `node scripts/benchmark.ts` | measured timings |
| Corpus verification | `scripts/verify/verify_corpus_sympy.py` | `--stamp` | all 51,000 records |
| Visual evidence (manual run) | `app/frontend/tests/visual/` (+ `tests/helpers/mathprobe.ts`) | `VISUAL_OUT=../../reports/visual/<label> npx playwright test --config tests/visual/visual.config.ts` | screenshots + metrics.json: 7 widths × 2 languages, zoom 125/200 %, every UI font, clipping pixel check, single/solutions views, 50/250-row performance, console errors — run before and after UI changes |
| Worked-solution steps | `scripts/verify/verify_steps.py` (+ `texmath.py`) | `python -I scripts/verify/verify_steps.py [--only C07] [--json out.json]` | every one of the 395,114 steps re-derived from `data` with exact rationals (no project code, no SymPy); unknown step kinds fail; ambiguous notation counted as notes |
| Step-verifier sensitivity | `tests/python/test_verify_steps.py` | part of `pytest tests/python` | helpers vs SymPy (Hypothesis), evaluator cases, one record per subcategory verifies, every single-number / sign mutation of those records is detected |
| Corpus invariants | `.claude/skills/math-integrity/scripts/corpus-inventory.mjs` | `node …/corpus-inventory.mjs` (repo root) | counts vs targets and quotas, checksums, schema fields, integer answers, 5 duplicate keys — independent of project code |
| Deployment smoke | `app/frontend/scripts/verify-deployment.mjs` | `node scripts/verify-deployment.mjs <url> [--all-chunks]` | live/previewed site: shell, base path, service worker, precache files, manifests, chunk checksums, dictionaries |
| Check selection | `.claude/skills/regression-gate/scripts/affected-checks.mjs` | `--run`, `--full`, `--base main` | runs exactly the checks a change requires and prints PASS/FAIL |

CI (`.github/workflows/ci.yml`) runs type check, Vitest, build, artifact audit, licence check and E2E (Chromium) in
one job and SymPy + step verification + pytest in another, on every pull request; the Pages workflow reuses it as
its gate.

Screenshots: `reports/screenshots/`; sample PDFs: `reports/pdf-samples/`; JSON results: `reports/data/`.
Never report a suite as passing unless it was run; results of the last run are in `docs/PROGRESS.md`.
