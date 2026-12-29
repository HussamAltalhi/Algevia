# Sudoku Specification

- Sizes/boxes: 4×4 (2×2), 6×6 (2 rows × 3 columns), 9×9 (3×3). Engine: `src/engines/puzzles/sudoku.ts` (`sudoku@2.0.0`).
- Generation: random full grid (backtracking) → remove clues in random order, keeping uniqueness (Solver A) and never exceeding the target level; keep the last state at the target level.
- Uniqueness: Solver A (bitmask backtracking with MRV; contradictory givens rejected) and Solver B (Algorithm X exact cover) must both return exactly 1 solution.
- Difficulty (technique-based logical solver: naked single, hidden single, locked candidates, naked/hidden pair, X-wing, else "search"):
  - 9×9: L1 naked singles only · L2 hidden singles · L3 locked candidates · L4 pairs · L5 X-wing or beyond (search).
  - 6×6: L1 naked singles, ≥ 50 % clues · L2 naked singles, < 50 % · L3 hidden singles · L4 ≥ 3 hidden-single steps and < 45 % clues · L5 locked candidates or beyond.
  - 4×4: only L1–L2 are achievable (every unique 4×4 puzzle is solvable with naked singles); higher levels are disabled in the UI.
- Solving steps (D-88): `src/engines/puzzles/sudoku-steps.ts` (`sudoku-strategies@1.0.0`) explains a board step by step with 14 strategies, always the simplest that makes progress: naked and hidden single, pointing, claiming, naked and hidden pair, naked and hidden triple, X-Wing, swordfish, XY-Wing, XYZ-Wing, colouring, contradiction (assume a digit and refute it). Each step names its cells, its units, the digit it places or the candidates it removes. It serves the staged hints, the solving path shown after the puzzle and the tutorials.
  - It does not grade. The levels above stay the work of the grader in `sudoku.ts`, whose strategies end with X-Wing; harder puzzles are "search" there and shown as "Trial or an advanced strategy".
  - Tests: every step agrees with the solution on 9×9 puzzles of every level, on 4×4 and on 6×6; the steps to the next digit contain none that is not needed; each advanced strategy has its own hand-made board.
- Duplicate key: relabeled digits (see DUPLICATE_POLICY). IDs: `SDK<size>-L<level>-<hash8>`.
- UI: size, level, quantity (1–200), seed; per-puzzle and global solution visibility; clue count and hardest technique shown. PDF via Workbook Builder.
- No approved quantity target exists for Sudoku (generated on demand).
