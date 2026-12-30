# PDF Generation Policy

1. PDF output exists **only** for puzzles: Sudoku, crossword and word-search puzzles (Workbook Builder, `src/pdf/workbook.ts`; word search added by D-62) and sixteen logic puzzles (`src/pdf/logic.ts`, `src/pdf/logic-y.ts`; six by D-69 under D-63's "new printable puzzle types", six by D-75, four by D-88). `PRINTABLE_KINDS` (`src/engines/logic/common.ts`) is the list; the table in `docs/PUZZLE_POLICY.md` §5 names all printable and screen-only types. Sliding tiles, memory pairs and mental arithmetic are never printed. A puzzle made in the editor prints like a generated one. All other exercises are displayed on screen; structured exports (JSON/Markdown/LaTeX/text) are allowed for backup and portability.
2. PDFs are generated on demand in the browser and downloaded by the user; none are stored on the host.
3. Historical general-workbook PDFs from the previous phase are preserved in `archive/legacy-9999` (not deleted, not used).
4. No LaTeX installation is required (none was found installed; the legacy pipeline used headless Edge, now archived).
5. Arabic text must be shaped (GSUB) and positioned (GPOS); implementation draws fontkit-shaped glyph outlines (see `reports/pdf-validation-report.md`). Any new PDF library must pass the same Arabic tests (`tests/e2e/app.spec.ts` "Arabic crossword PDF").
6. Page designs (`PrintDesign` in `src/pdf/layout.ts`). A stored workbook is always rebuilt in the design it was made with; what an existing design draws never changes, a new look gets the next number (`tests/e2e/workbook-design.spec.ts` compares the page contents of designs 1 and 2 with recorded hashes).
   - `1`, or no value: the page of versions up to 3.5.1.
   - `2` (D-82, Releases S to Z): title at the reading start with a rule, number and identifier apart, page n / total, contents with leaders. Same geometry as 1.
   - `3` (D-90, the present one): as 2, and the rules of a logic puzzle stand above it in 9 pt, a little smaller only in a very wide font (they can be switched off); small answer keys of all sections share pages; clues that a small key could only show below 5 pt are left out there, because the solution shows the answer.
