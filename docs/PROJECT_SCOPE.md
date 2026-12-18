# Project Scope — V2.0

**In scope and implemented:** 15-target mathematics corpus (51,000, dataset 2.1.0) + 6-category extension dataset 3.0.0 (10,500, D-65) + in-browser generators with generation options; Sudoku 4×4/6×6/9×9; Arabic and English crosswords; PDF workbooks for Sudoku/crosswords only; bilingual RTL/LTR UI; independent typography; offline PWA; JSON-only storage; private local library tooling; GitHub Pages readiness.

**Candidate categories (not approved, not implemented — assessment):**
| Family | Examples | Overlap | Generation / validation feasibility | Handwriting | Suggested priority |
|---|---|---|---|---|---|
| Programming tracing | output prediction, loop/array/recursion tracing, stack/queue, postfix | none | High: run trusted templates in a sandboxed interpreter at build time; deterministic outputs | excellent | **1** |
| Elementary math | order of operations, GCD/LCM, prime factorization, long division, sequences, inequalities, absolute value | C04 (linear) | High (exact arithmetic exists) | excellent | 2 |
| Digital logic | base conversion, binary arithmetic, bitwise, truth tables, K-maps | none | High | good | 3 |
| Number puzzles | magic squares, Futoshiki, Takuzu, KenKen, Kakuro, Killer Sudoku, Skyscrapers, Nonograms, cryptarithms | Sudoku solver reusable | Medium (uniqueness solvers per type) | good | 4 |
| SQL reasoning | output prediction on fixed tables | none | Medium; must not embed a DB engine — precomputed results with explicit ORDER BY | fair | 5 |
Representative examples and quotas require owner approval (no arbitrary targets added).

**Legacy-only categories (in archive, owner decision):** inverse matrices, matrix add/sub/scalar/transpose, matrix multiplication, vector operations, polynomial algebra, Arabic word search, Arabic cryptograms.
