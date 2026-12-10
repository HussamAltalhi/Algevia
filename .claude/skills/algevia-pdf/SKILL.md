---
name: algevia-pdf
description: >-
  Maintains and validates Algevia's authorised PDF workbooks — Sudoku, crosswords and word search (D-62) only — built in the browser with
  pdf-lib + fontkit: layouts (A4/Letter, portrait/landscape, Sudoku 1–9 per page, 0–30 mm margins), pagination, answer keys, font embedding as glyph outlines,
  correct Arabic shaping/RTL for crossword clues, and puzzle correctness (unique Sudoku solutions, valid grids). Use
  for any change to app/frontend/src/pdf, the Workbook page or the Sudoku/crossword engines, and for any request to
  print or export exercises — including requests to add PDF export for other categories, which need owner approval.
---

# Algevia PDF workbooks (Sudoku, crosswords and word search only)

**Scope is an owner decision (O-02 in `docs/DECISION_LOG.md`, restated in `docs/PDF_GENERATION_POLICY.md`):** PDF
export exists for Sudoku, crosswords and (since D-62, owner feedback FB-03) word search. Mathematics exercises are shown on screen with answers and worked solutions.
If asked to add PDF for any other category, do not implement it — explain that it needs the owner to change O-02, note
that `workbook.ts` has no math/matrix renderer (it would be new work, not a button), and offer what already exists on
the Mathematics page (`app/frontend/src/ui/pages/Practice.tsx`, helpers in `app/frontend/src/data/io.ts`):
"Questions only" / "Questions and final answers" / "full solutions" copy content in plain text, Markdown, LaTeX or
JSON (same order, so a worksheet and its answer key match), **Save batch (JSON)** to reload the same exercises, and the
questions-only and detailed-solutions views. Pointing the owner to the browser's own print / "Save as PDF" is fine
(a print stylesheet hides navigation and `.no-print` toolbars), but say it is untested and do not build a PDF feature
for those categories without approval.

## Where things are

| What | Where |
|---|---|
| Workbook generation, layout, fonts | `app/frontend/src/pdf/workbook.ts`, `app/frontend/src/pdf/layout.ts`, `app/frontend/src/pdf/fonts.ts` |
| UI | `app/frontend/src/ui/pages/Workbook.tsx` (lazy chunk, ~1.2 MB with pdf-lib) |
| Puzzle engines | `app/frontend/src/engines/puzzles/sudoku.ts`, `app/frontend/src/engines/puzzles/crossword.ts`, `app/frontend/src/engines/puzzles/arabic.ts` |
| Policies/specs | `docs/PDF_GENERATION_POLICY.md`, `docs/SUDOKU_SPECIFICATION.md`, `docs/CROSSWORD_SPECIFICATION.md` |
| Tests | `app/frontend/tests/unit/puzzles.test.ts` (uniqueness by two solvers), PDF tests in `app/frontend/tests/e2e/app.spec.ts` |

Design decision D-08 (`docs/DECISION_LOG.md`): text is drawn as **glyph outlines** with fontkit shaping + GPOS
positions, because pdf-lib text embedding drops mark positioning and breaks Arabic dots. Consequence: PDF text is not
selectable/searchable — accepted trade-off. Keep it unless the owner decides otherwise.

## Validation checklist

1. **Puzzle correctness:** every Sudoku has exactly one solution (two independent solvers agree); 4×4 offers only
   levels 1–2 (D-12); crossword grids are connected, words intersect correctly, numbering is right-to-left for Arabic.
2. **Answer keys** match the puzzles in the same document, in order.
3. **Layout:** A4 and Letter, portrait or landscape, margins 0–30 mm in 0.5 mm steps applied exactly (FB-01); answer keys compact (default), standard or full (FB-02); Workbook sections with cover page (FB-04); Sudoku 1–9 per page, crosswords 1 or 2 per page (a crossword whose clues do not fit half
   a page gets its own page); nothing clipped at margins; page numbers run 1..n across puzzles and an appended key
   (the key is drawn into the same document, AUD-020); requested quantity produced or the shortfall shown on the page.
4. **Arabic:** clues shaped (joined letters, dots/diacritics in place) in every offered Arabic font, including Aref
   Ruqaa and Noto Naskh Arabic; RTL order. Brackets, punctuation and digits inside Arabic words are drawn with the
   Latin font in browser order (`app/frontend/src/pdf/bidi.ts`; the Arabic font files have none of them), and
   `app/frontend/tests/unit/pdf-bidi.test.ts` checks every clue word has a glyph in every font. Aref Ruqaa Ink is a colour font: PDFs
   draw it with Aref Ruqaa outlines (D-43, `app/frontend/src/pdf/fonts.ts`), and the pages say so.
5. **Fonts embedded** from local packages; no network access during generation (works offline).

## How to verify

- `cd app/frontend && npx vitest run tests/unit/puzzles.test.ts --reporter=default`
- `cd app/frontend && npx vite build && npx playwright test app.spec.ts -g "PDF"` — renders the generated PDFs with
  pdf.js and checks pages; samples land in `pdf-samples/` and screenshots in `screenshots/` under the git-ignored
  `reports/local/latest/`. To replace the tracked samples in `reports/pdf-samples/` and `reports/screenshots/` on
  purpose, run the same command with `ALGEVIA_EVIDENCE=1`.
- Open a sample PDF and look at an Arabic clue at high zoom; state explicitly if visual inspection was not done.

## Output

- **Change to puzzle PDFs:** scope confirmation (Sudoku/crossword only), checks run with results, sample files
  inspected, open issues.
- **Out-of-scope request (PDF for other categories):** a short decline citing O-02, the existing alternatives above,
  and what the owner would need to approve to proceed — no code changes.

Reply to the owner in the language they use (identifiers in English).
