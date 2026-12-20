---
name: algevia-pdf
description: >-
  Maintains and validates Algevia's authorised PDF workbooks — puzzles only: Sudoku, crosswords, word search (D-62) and the
  logic puzzles (D-63, D-69: sum grid, picture logic, arithmetic cages, inequality grid, magic square, letter sums) — built in the browser with
  pdf-lib + fontkit: layouts (A4/Letter, portrait/landscape, Sudoku 1–9 per page, 0–30 mm margins), pagination, answer keys, font embedding as glyph outlines,
  correct Arabic shaping/RTL for crossword clues, puzzle correctness (unique Sudoku solutions, valid grids), templates,
  build history and exact rebuild, and the versioned crossword dictionaries (2.0 frozen, 3.0 current). Use
  for any change to app/frontend/src/pdf, the Workbook page, the dictionaries or the Sudoku/crossword engines, and for any request to
  print or export exercises — including requests to add PDF export for other categories, which need owner approval.
---

# Algevia PDF workbooks (puzzles only: Sudoku, crosswords, word search, logic puzzles)

**Scope is an owner decision (O-02 in `docs/DECISION_LOG.md`, restated in `docs/PDF_GENERATION_POLICY.md`):** PDF
export exists for Sudoku, crosswords, (since D-62, owner feedback FB-03) word search and (since D-63/D-69, "new printable
puzzle types") the six logic puzzles of D-68. Mathematics exercises are shown on screen with answers and worked solutions.
The Workbook offers only `PRINTABLE_KINDS` (`src/engines/logic/common.ts`): the six Release F kinds and, since D-75,
six Release L kinds (number paths, number search, logic grid, number patterns, mine detection). Sliding tiles and
memory pairs are screen-only. `logicDims(p, key)` may be smaller for a key (logic-grid clues and the number-search
list are left out); text that varies in length (logic-grid clues, shared with the screen through
`engines/logic/logicgrid-text.ts`) is wrapped and shrunk inside its reserved lines, never measured outside the box.

**Release G (D-69) rules:** `src/pdf/logic.ts` draws a logic board in units; `logicDims(p)` must contain everything it
draws (`app/frontend/tests/unit/pdf-logic.test.ts` checks every kind and level) — change both together. Dictionaries: never edit
`public/data/dictionaries/ar.json`/`en.json` (2.0, frozen: stored puzzles rebuild from them; their SHA-256 is pinned in
`app/frontend/tests/unit/dictionaries.test.ts`); change 3.0 only through `data/source/dictionaries/` (`corrections-3.json` by id with
a reason, or the `*-3.additions.source.json` files) and `python -I scripts/data/build_dictionaries.py`, which refuses a
clue that contains its own answer. A generator change that alters output needs a new generator version, and the old
path kept for stored puzzles (crossword 2.0.0 → 2.1.0). Workbook templates and history are LocalStorage settings only.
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
| Puzzle engines | `app/frontend/src/engines/puzzles/sudoku.ts`, `app/frontend/src/engines/puzzles/crossword.ts`, `app/frontend/src/engines/puzzles/arabic.ts`; logic puzzles `app/frontend/src/engines/logic/` |
| Hidden Password word search (3.5.1, D-80) | engine `app/frontend/src/engines/puzzles/wordsearch-password.ts` (verifier, `WS_PASSWORD_SUPPORT` measured by `app/frontend/scripts/sweep-wordsearch-password.ts` — re-run after any dictionary change); question page `drawPasswordBlock` (instruction in the puzzle's language from `labels.password`, clue, empty boxes, never the password), key circles password cells and prints the password; sections without `mode` stay classic |
| Logic-puzzle drawing | `app/frontend/src/pdf/logic.ts` (`logicDims`, `logicArrangement`, `drawLogic`) |
| Dictionaries | `app/frontend/public/data/dictionaries/` (2.0 `ar.json`/`en.json` frozen; 3.0 `ar-3.json`/`en-3.json`), loader `app/frontend/src/data/dictionaries.ts` (`DICT_VERSION`, `dictVersionOf`), sources `data/source/dictionaries/`, builder `scripts/data/build_dictionaries.py` |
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
