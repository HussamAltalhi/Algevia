# Sudoku Specification

- Sizes/boxes: 4×4 (2×2), 6×6 (2 rows × 3 columns), 9×9 (3×3). Engine: `src/engines/puzzles/sudoku.ts` (`sudoku@2.0.0`).
- Generation: random full grid (backtracking) → remove clues in random order, keeping uniqueness (Solver A) and never exceeding the target level; keep the last state at the target level.
- Uniqueness: Solver A (bitmask backtracking with MRV; contradictory givens rejected) and Solver B (Algorithm X exact cover) must both return exactly 1 solution.
- Difficulty (technique-based logical solver: naked single, hidden single, locked candidates, naked/hidden pair, X-wing, else "search"):
  - 9×9: L1 naked singles only · L2 hidden singles · L3 locked candidates · L4 pairs · L5 X-wing or beyond (search).
  - 6×6: L1 naked singles, ≥ 50 % clues · L2 naked singles, < 50 % · L3 hidden singles · L4 ≥ 3 hidden-single steps and < 45 % clues · L5 locked candidates or beyond.
  - 4×4: only L1–L2 are achievable (every unique 4×4 puzzle is solvable with naked singles); higher levels are disabled in the UI.
- Duplicate key: relabeled digits (see DUPLICATE_POLICY). IDs: `SDK<size>-L<level>-<hash8>`.
- UI: size, level, quantity (1–200), seed; per-puzzle and global solution visibility; clue count and hardest technique shown. PDF via Workbook Builder.
- No approved quantity target exists for Sudoku (generated on demand).
