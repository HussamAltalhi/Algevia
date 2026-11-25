# Testing Guide

| Suite | Location | Run | Covers |
|---|---|---|---|
| Unit / property / integrity (132) | `app/frontend/tests/unit` | `npx vitest run` | exact arithmetic (fast-check), every category × level (verified, unique, integer answers, steps), determinism/regeneration, duplicate keys incl. cross-category, linear-step equivalence, Gauss-Seidel honesty, shortfall reporting, Sudoku two-solver uniqueness, Arabic normalization (hamza/alif/taa marbuta/alif maqsura/diacritics), crossword structure + corrupted-grid detection, i18n parity, settings recovery & font independence, self-hosted fonts, import safety, questions-only export, dataset checksums, no DB/private files in `public/` |
| Python (6) | `tests/python` | `runtime\python312\python.exe -m pytest -q tests\python` | SymPy verifier checks (incl. Hypothesis), SQLite export round-trip, full-corpus report |
| E2E (15) | `app/frontend/tests/e2e/app.spec.ts`, `offline.spec.ts` | build, then `npx playwright test app.spec.ts offline.spec.ts` | dashboard counts (AR light/dark), batch visibility semantics and ID preservation, modes + shortcuts, worker generation, copy safety, typography (3 required fonts, independence, persistence, no CDN), font failure fallback, Sudoku sizes, Arabic crossword RTL, Sudoku + Arabic crossword PDFs rendered with pdf.js (incl. Aref Ruqaa), responsive tablet/mobile, routing + invalid import, offline PWA |
| Benchmark | `tests/e2e/bench.spec.ts`, `scripts/benchmark.ts` | `npx playwright test bench.spec.ts`; `node scripts/benchmark.ts` | measured timings |
| Corpus verification | `scripts/verify/verify_corpus_sympy.py` | `--stamp` | all 51,000 records |
Screenshots: `reports/screenshots/`; sample PDFs: `reports/pdf-samples/`; JSON results: `reports/data/`.
Never report a suite as passing unless it was run; results of the last run are in `docs/PROGRESS.md`.
