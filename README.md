# Algevia · ألجيفيا

**Generate · Solve · Practice · Master** — a bilingual (Arabic/English), offline-first practice library and generator
for mathematics and puzzles, designed for solving on paper. Static web app: no backend, no database, open-source
stack, zero running cost.

**Live site:** https://hussamaltalhi.github.io/Algevia/

## What it does

- **51,000 verified mathematics exercises** in 15 tracked categories (2×2 and 3×3 determinants, Cramer's rule,
  linear systems, first-degree equations, fraction equations, nested parentheses, Gauss-Jordan, Gaussian
  elimination, matrix polynomials, cofactor matrix, vector triple product, Gauss-Seidel, matrix equations, matrix
  equality). Each one is checked twice — by an independent TypeScript verifier and by SymPy — with exact integer
  final answers and step-by-step worked solutions.
- **On-demand generation** in the browser (seeded, reproducible, deduplicated, in a Web Worker).
- **Practice modes:** batch (answers beside the questions), single exercise, questions only, detailed solutions,
  mixed practice; show/hide answers and solutions per exercise or globally; copy/export as text, Markdown, LaTeX
  or JSON.
- **Sudoku** (4×4, 6×6, 9×9; uniqueness proven by two solvers) and **crosswords** in Arabic (RTL) and English, with
  printable **PDF workbooks** (PDF is offered for Sudoku and crosswords only).
- **Typography:** independent Arabic, English, code and math settings; Aref Ruqaa, Aref Ruqaa Ink and Baloo
  Bhaijaan 2 included; every font is self-hosted.
- **Offline (PWA)** after the first visit; datasets are downloaded per category only on request.

## Quick start

```bash
cd app/frontend
npm ci
npx vite                 # http://localhost:5173/
```
Windows helper scripts: `scripts\windows\Setup-Algevia.ps1`, `Start-Algevia.cmd`, `Run-Tests.ps1` (and others in
`scripts/windows/`). Full instructions: [`docs/INSTALLATION_GUIDE.md`](docs/INSTALLATION_GUIDE.md) ·
Arabic user guide: [`docs/USER_GUIDE.md`](docs/USER_GUIDE.md).

## Tests and builds

From `app/frontend`:

| Command | What it checks |
|---|---|
| `npx tsc --noEmit -p .` | type check |
| `npx eslint .` | lint (ESLint) |
| `npx prettier --check .` | format check (Prettier); `npx prettier --write .` formats |
| `npx vitest run` | 229 unit, property (fast-check) and data-integrity tests |
| `node scripts/validate-data.ts` | every published data file against its JSON Schema (`schemas/`) |
| `npx vite build` | production build (relative base); `ALGEVIA_BASE=/Algevia/` for GitHub Pages |
| `npx playwright test app.spec.ts offline.spec.ts math-layout.spec.ts robustness.spec.ts practice-mixed.spec.ts` | 34 end-to-end tests (Arabic RTL, fonts, visibility, routing, PDFs, offline incl. dataset updates, math typography, batch layout, error recovery, import re-verification and the current-version offer, mixed difficulty) — needs a build |
| `node scripts/audit-public.ts` | public artifact allow-list audit of `dist/` |
| `node scripts/license-report.mjs` | dependency licence check |

From the repository root: `python -I scripts/verify/verify_corpus_sympy.py` (SymPy verification of all 51,000
exercises) and `python -m pytest -q tests/python`. To run exactly the checks a change needs:
`node .claude/skills/regression-gate/scripts/affected-checks.mjs --run`.
Details: [`docs/TESTING_GUIDE.md`](docs/TESTING_GUIDE.md).

## Deployment

Pushes to `main` run the full CI gate and then deploy to GitHub Pages with GitHub Actions; pull requests are
validated but never deployed. See [`docs/GITHUB_PAGES_DEPLOYMENT.md`](docs/GITHUB_PAGES_DEPLOYMENT.md).

## Repository layout

```
app/frontend/            React + TypeScript + Vite static app
  src/core               exact rational arithmetic (BigInt), matrices, seeded RNG, schema types
  src/engines/math       15 category generators + independent verifiers
  src/engines/puzzles    Sudoku, crossword, Arabic normalisation
  src/pdf                Sudoku/crossword PDF (pdf-lib + fontkit)
  src/ui, src/i18n, src/typography, src/settings, src/data, src/workers
  public/data            published dataset (manifests + 250-record JSON chunks + dictionaries)
  scripts                corpus build, benchmarks, public audit, licence report, deployment smoke test
  tests/unit, tests/e2e  Vitest and Playwright suites
scripts/verify           independent SymPy verifier (Python)
scripts/migrate          legacy SQLite → JSON exporter (historical, read-only)
scripts/windows          PowerShell maintenance scripts
docs/                    specifications, guides, roadmap, traceability
reports/                 validation reports, screenshots and sample PDFs
.claude/skills/          Claude Code project skills (see docs/SKILLS.md)
.github/workflows/       CI and GitHub Pages deployment
```

## Project status

Status and evidence: [`docs/PROGRESS.md`](docs/PROGRESS.md) · requirements coverage:
[`docs/REQUIREMENTS_TRACEABILITY.md`](docs/REQUIREMENTS_TRACEABILITY.md) · prioritised work:
[`docs/ROADMAP.md`](docs/ROADMAP.md) · decisions: [`docs/DECISION_LOG.md`](docs/DECISION_LOG.md).

## Licence

**No licence has been chosen yet.** Until a `LICENSE` file is added, the owner keeps all rights to Algevia's own code
and content; the repository is public so the site can be hosted on GitHub Pages. Options under consideration
(owner decision): MIT or Apache-2.0 for the code; CC BY 4.0 or CC BY-SA 4.0 for the exercise corpus and crossword
dictionaries. Third-party components keep their own licences — see
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) (fonts are SIL OFL 1.1).
