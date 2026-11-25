# Implementation Plan (as executed in session 2026-11-25)

1. Inspect `D:\Algevia` and the archived legacy project; record baseline; git init; checksum list + verified zip backup (originals untouched).
2. Export both SQLite databases to JSONL with count + hash verification (read-only).
3. Core exact arithmetic + 15 category engines with independent verifiers (TS); smoke-test every category × level.
4. Sudoku (two solvers, technique grader) and crossword (Arabic/English) engines; dictionaries built from project-original sources.
5. Corpus builder: legacy import (re-solve + verify) then deterministic generation to quotas; chunked JSON + manifests.
6. Independent SymPy verification of all 51,000 records; stamp manifests.
7. React/TS UI: practice modes and visibility controls, Sudoku, crosswords, Workbook Builder (PDF), favorites, settings, typography; i18n AR/EN.
8. PWA service worker; production CSP; public artifact audit; bundle splitting.
9. Tests: vitest (+fast-check), pytest (+Hypothesis), Playwright on Edge incl. PDF rendering with pdf.js and offline mode; benchmarks.
10. CI + manual-only deploy workflow; Windows scripts; documentation; reports; local git checkpoints.
Next iterations: see `docs/NEXT_STEPS.md`.
