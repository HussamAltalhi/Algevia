# Algevia · ألجيفيا

**Generate · Solve · Practice · Master** — a personal, bilingual (Arabic/English) practice platform for mathematics, logic and puzzles, designed for solving on paper. Database-free, browser-first, static (GitHub Pages compatible), open-source stack, zero running cost.

## What it does
- **51,000 verified mathematics exercises** in 15 tracked categories (determinants, Cramer, systems, linear equations, fractions, nested parentheses, Gauss-Jordan, Gaussian elimination, matrix polynomials, cofactors, vector triple product, Gauss-Seidel, matrix equations, matrix equality) — every one independently verified twice (TypeScript verifier + SymPy), exact integer final answers, detailed step-by-step solutions.
- **On-demand generation** in the browser (seeded, reproducible, deduplicated, Web Worker).
- **Practice modes:** batch (questions with answers beside them — primary), single exercise, questions only, detailed solutions, mixed practice; per-exercise and global show/hide of answers and solutions; copy/export as text, Markdown, LaTeX or JSON.
- **Sudoku** 4×4 / 6×6 / 9×9 (uniqueness proven by two independent solvers; technique-based difficulty) and **crosswords** in Arabic (RTL) and English.
- **Workbook Builder:** PDF only for Sudoku and crosswords (A4/Letter, 1–6 per page, answer keys), correct Arabic shaping in every offered font.
- **Typography:** independent Arabic, English, code and math settings; Aref Ruqaa, Aref Ruqaa Ink and Baloo Bhaijaan 2 included; all fonts self-hosted.
- **Offline (PWA)** after first visit; datasets downloaded per category only on request.

## Quick start (Windows)
```powershell
# one-time (installs from lockfiles; caches stay on D:)
D:\Algevia\scripts\windows\Setup-Algevia.ps1
# run (development server, opens the browser)
D:\Algevia\scripts\windows\Start-Algevia.cmd
# or the production build preview
D:\Algevia\scripts\windows\Start-Algevia.ps1 -Preview
```
Other scripts in `scripts/windows/`: `Run-Tests`, `Build-Algevia`, `Generate-Exercises`, `Validate-Exercises`, `Check-Licenses`, `Check-Storage`, `Backup-Algevia`, `Health-Check-Algevia`, `Import-Books`, `Rebuild-Index`, `Stop-Algevia`.

Arabic quick start: `docs/USER_GUIDE.md` (القسم العربي).

## Repository layout
```
app/frontend/            React + TypeScript + Vite static app
  src/core               exact rational arithmetic (BigInt), matrices, seeded RNG, schema types
  src/engines/math       15 category generators + independent verifiers
  src/engines/puzzles    Sudoku, crossword, Arabic normalization
  src/pdf                Sudoku/crossword PDF (pdf-lib + fontkit)
  src/ui, src/i18n, src/typography, src/settings, src/data, src/workers
  public/data            published dataset (manifests + 250-record JSON chunks + dictionaries)
  scripts                corpus build, benchmarks, public audit, license report
  tests/unit, tests/e2e  Vitest (+fast-check) and Playwright suites
scripts/verify           SymPy independent verifier (Python)
scripts/migrate          legacy SQLite → JSON exporter (read-only)
scripts/library          private library catalog tools
scripts/windows          PowerShell maintenance scripts
docs/                    specifications and guides      reports/  validation and status reports
archive/legacy-9999      previous phase (preserved, git-ignored)  library/, catalog/ private (git-ignored)
```

## Status
See `docs/PROGRESS.md` and `reports/final-project-report.md`. Not publicly deployed (requires owner approval — `docs/GITHUB_PAGES_DEPLOYMENT.md`).

## Licenses
Own code: owner's; not relicensed. Third-party: `THIRD_PARTY_NOTICES.md`.
