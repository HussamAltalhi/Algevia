# PDF Generation Policy

1. PDF output exists **only** for puzzles: Sudoku, crossword and word-search puzzles (Workbook Builder, `src/pdf/workbook.ts`; word search added by D-62) and the six logic puzzles of D-68 (`src/pdf/logic.ts`; added by D-69 under D-63's "new printable puzzle types"). All other exercises are displayed on screen; structured exports (JSON/Markdown/LaTeX/text) are allowed for backup and portability.
2. PDFs are generated on demand in the browser and downloaded by the user; none are stored on the host.
3. Historical general-workbook PDFs from the previous phase are preserved in `archive/legacy-9999` (not deleted, not used).
4. No LaTeX installation is required (none was found installed; the legacy pipeline used headless Edge, now archived).
5. Arabic text must be shaped (GSUB) and positioned (GPOS); implementation draws fontkit-shaped glyph outlines (see `reports/pdf-validation-report.md`). Any new PDF library must pass the same Arabic tests (`tests/e2e/app.spec.ts` "Arabic crossword PDF").
