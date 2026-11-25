# PDF Validation Report (Sudoku and crosswords only)

Date: 2026-11-25.

## Scope enforcement
PDF generation exists only in `src/pdf/workbook.ts`, reachable only from the Workbook Builder for Sudoku and crosswords. No math/programming PDF, no general answer-key PDF. The legacy Edge-based HTML→PDF renderer is archived. Historical PDFs remain in `archive/legacy-9999/06_Generated_Workbooks` and `07_Answer_Keys` (untouched).

## Library evaluation (measured, not assumed)
- **pdf-lib 1.17.1 + @pdf-lib/fontkit 1.1.1** (MIT). fontkit was probed directly (`scripts/probe-fontkit.mjs`): it applies Arabic GSUB joining (glyph names `uni0643.init`, `uni066E.medi`, `.fina`) and returns RTL runs in visual order.
- **Finding:** pdf-lib's text embedding ignores GPOS x/y offsets. Measured on a 13-word Arabic sample: Noto Naskh Arabic, Noto Sans Arabic, Noto Kufi Arabic, Aref Ruqaa and Aref Ruqaa Ink build letters from skeleton + separately positioned dot glyphs (28 zero-advance mark glyphs; up to 52 offset glyphs) → dots would be misplaced. Cairo, Almarai, Vazirmatn, Readex Pro had 0 offset glyphs.
- **Implementation chosen:** shape with fontkit (GSUB + GPOS + bidi run order), then draw each glyph as a vector outline (`drawSvgPath`) at its exact position. Works for every offered font including the required Ruqaa fonts; trade-off: PDF text is not selectable/searchable (acceptable for printed puzzles; documented).
- Arabic Fontsource subsets lack ASCII digits (measured `.notdef`), so text is split into direction-homogeneous tokens: Arabic tokens use the Arabic font, digits/Latin use the Latin font; RTL lines place tokens right-to-left; a clue like "عاصمة فرنسا (5)" therefore renders correctly.

## Features
A4 (default) / Letter; margins; 1, 2, 4, 6 Sudoku per page (only layouts whose cell ≥ 14 pt are offered); grid line thickness (thick box lines = 2.5×); digit size; title size; page numbers; puzzle IDs + level; answer key none / appended / separate PDF; black-and-white only; Arabic and English labels; RTL page flow for Arabic Sudoku workbooks; crosswords one per page with Across/Down clue columns (Across on the right for Arabic), wrapping and automatic page breaks; separate grid-character font. Generated on demand in the browser; nothing is stored on the host.

## Tests (executed, passed) and visual inspection
| Test | Result | Evidence |
|---|---|---|
| Sudoku 9×9, 5 puzzles, 4/page, appended key | 3 pages (2 + 1 key page at 6/page); `%PDF-` header | `pdf-samples/sudoku-9x9-4pp.pdf`, `screenshots/pdf-sudoku.png` |
| Arabic crossword PDF, Noto Naskh Arabic | 2 pages (puzzle + key), shaped RTL clues | `pdf-samples/crossword-ar-noto-naskh-arabic.pdf`, `screenshots/pdf-crossword-ar-noto-naskh-arabic.png` |
| Arabic crossword PDF, **Aref Ruqaa** (required, GPOS-dependent) | dots correctly placed, joining correct | `screenshots/pdf-crossword-ar-aref-ruqaa.png` |
PDFs were rendered back to images with pdf.js (pdfjs-dist 4.10.38) inside Edge and inspected: joined letters, correct dot placement, RTL order, numerals, right-side numbering in Arabic grids, line wrapping, readable at print size.

## Known limitations
- Appended answer-key pages restart page numbering at 1.
- PDF text is outlines (not selectable).
- Crosswords: 1 per page only.
- Mixed-direction tokens inside a single word (e.g. an Arabic word glued to digits) are drawn with one font; not present in the current dictionaries.
