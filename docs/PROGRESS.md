# Progress — Algevia V2.0

Last update: 2026-11-30. Evidence links point to `reports/`.

## 2026-11-30 — repository publication, CI/Pages pipeline, project skills

Working copy moved to a new Windows computer. Baseline before any change (as found): type check **failed**
(3 TypeScript library files and `playwright.config.ts` unreadable), Vitest **39 of 132** loaded (damaged
`fast-check`), Python 6/6 passed. Cause: files corrupted on the previous disk (AUD-001) and copied along.
Repairs: 5 tracked files restored from Git (corrupted copies kept in git-ignored `backups/`), `npm ci`.

| Suite (executed 2026-11-30) | Command | Result |
|---|---|---|
| Type check | `npx tsc --noEmit -p .` | pass (0 errors) |
| Unit/property/integrity | `npx vitest run` | **132/132 passed** |
| Python tooling | `pytest tests/python` | **6/6 passed** |
| SymPy corpus verification | `verify_corpus_sympy.py` (no `--stamp`) | **51,000 checked, 0 failed, 0 duplicates** |
| Corpus inventory (independent) | `corpus-inventory.mjs` | 51,000 = target; quotas exact; 0 duplicates; 158,514 integer answer leaves |
| E2E (Edge) | `npx playwright test app.spec.ts offline.spec.ts` | **15/15 passed** |
| Public artifact audit | `node scripts/audit-public.ts` | passed (579 files, 98.8 MB) — relative and `/Algevia/` builds |
| Licence check | `node scripts/license-report.mjs` | 49 runtime + 150 dev, 0 flagged |
| Sub-path smoke test | `verify-deployment.mjs http://127.0.0.1:4181/Algevia/ --all-chunks` | 14/14 checks, 220 chunks checksum-verified |

GitHub results (CI, deployment, live-site checks) are recorded in `docs/GITHUB_PAGES_DEPLOYMENT.md` and the
section below.


| Milestone | Status | Evidence |
|---|---|---|
| V2-P0 Baseline & reconciliation | **Verified** | reconciliation report; backup zip + SHA-256 list; git init |
| V2-P1 Database-free architecture | **Verified** | DB export counts/hashes match; no DB runtime deps; schema 2.0 manifests |
| V2-P2 Mathematical engines | **Verified** | 15 TS engines + independent verifiers; SymPy 51,000/51,000 |
| V2-P3 Core practice interface | **Verified** | E2E: batch/single/questions/solutions, individual + global visibility, IDs preserved |
| V2-P4 Typography & localization | **Verified** | E2E: 3 required fonts load, independent selection, persistence, no CDN; AR/EN key parity test |
| V2-P5 Sudoku & crosswords + PDF | **Verified** | unit (two-solver uniqueness, structure validation), E2E PDFs rendered with pdf.js and inspected |
| V2-P6 Verified corpus 51,000 | **Verified** | `exercise-corpus-audit.md`, `mathematical-validation-report.md` |
| V2-P7 Performance & offline | **Verified** | measured benchmarks; offline E2E |
| V2-P8 Personal library & research | **In Progress** | catalogs (JSON/CSV) built from legacy research (709 records); **0 books acquired** (target 600); research not continued this session |
| V2-P9 GitHub Pages readiness | **Implemented + Tested locally**; deployment **Requires Owner Approval** | readiness report; public audit passed |
| V2-P10 QA & delivery | **Implemented** | test results below; final report |

## Test results (actually executed 2026-11-25)
| Suite | Command | Result |
|---|---|---|
| TypeScript typecheck | `npx tsc --noEmit -p .` | pass |
| Unit/property/integrity | `npx vitest run` | **132 passed** |
| Python tooling | `pytest tests/python` | **6 passed** |
| E2E (Edge) | `npx playwright test app.spec.ts offline.spec.ts` | **15 passed** |
| Browser benchmark | `npx playwright test bench.spec.ts` | completed (data in `reports/data`) |
| SymPy corpus verification | `verify_corpus_sympy.py --stamp` | **51,000 checked, 0 failed, 0 duplicates** |
| Public artifact audit | `node scripts/audit-public.ts` | passed (578 files, 98.8 MB) |
| License check | `node scripts/license-report.mjs` | 0 flagged |

## Counts
Corpus 51,000 published = generated 51,000 = validated 51,000 (5,852 legacy-derived). Dictionaries: 817 Arabic, 175 English entries.

## Known defects / limitations
See `reports/final-project-report.md` §22.

## Git checkpoints (local)
`cb18ade` baseline+engines · `8899cee` gitattributes · `32a4e45` app/tests/tooling · `d9e1616` dataset · (docs/reports commit follows).
