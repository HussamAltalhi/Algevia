---
name: algevia-pdf
description: >-
  Maintains Algevia's PDF workbooks, which exist for puzzles only: Sudoku, crosswords, word search and the
  printable logic boards, built in the browser with pdf-lib and fontkit — page formats, orientations, 0–30 mm
  margins, 1–9 Sudoku per page, answer keys, glyph-outline fonts, Arabic shaping, templates, build history and
  exact rebuild, and the versioned word dictionaries. Use for any change to app/frontend/src/pdf, the Workbook
  page or the dictionaries, for adding a printable puzzle type, and for any request to print or export
  exercises, including requests for PDF of other categories, which need an owner decision.
---

# Algevia PDF workbooks (puzzles only)

## Purpose

Produce puzzle workbooks that print correctly in Arabic and English, whose keys match their puzzles, and that rebuild
identically from a stored history entry. Keep the scope the owner set.

## When to use

- Any change to `app/frontend/src/pdf`, `app/frontend/src/ui/pages/Workbook.tsx` or the dictionaries.
- Making a puzzle type printable, or changing a print option, template or stored workbook.
- Any request to print, export or "save as PDF".

Not for: whether a puzzle is valid (`algevia-puzzle-integrity`) or on-screen layout (`algevia-ux`).

## Inputs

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

## Constraints

**Scope is an owner decision (O-02 in `docs/DECISION_LOG.md`, restated in `docs/PDF_GENERATION_POLICY.md`):** PDF
export exists for Sudoku, crosswords, (since D-62, owner feedback FB-03) word search and (since D-63/D-69, D-75 and D-88) the logic boards in
`PRINTABLE_KINDS`: 19 printable puzzle types in all. Mathematics exercises are shown on screen with answers and worked solutions.
The Workbook offers only `PRINTABLE_KINDS` (`src/engines/logic/common.ts`). Sliding tiles, memory
pairs and mental arithmetic are screen-only. `logicDims(p, key)` may be smaller for a key (logic-grid clues and the number-search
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

**Kept by every change (4.0, H11 and §36):** the 19 printable puzzle types, Sudoku 1–9 per page, both orientations,
A4 and Letter, 0–30 mm margins, compact, standard and full keys, Arabic and English layouts, the Hidden Password
rules, and the rebuild of older workbooks. A screen-only game stays screen-only unless it has a sensible paper form;
the Workbook page names which types are printable.

**Page designs (D-82):** `WorkbookOptions.design` is 2 for new workbooks and 1 for a stored one without a value. What
design 1 draws is frozen: `app/frontend/tests/e2e/workbook-design.spec.ts` compares page contents with hashes taken from
the released 3.5.1. A new look is a new design number with the same geometry.

## Workflow

1. State the scope: puzzle type, option, or a request outside the puzzles (then answer from Constraints, change nothing).
2. Read the drawing code and its dimension function together; for a new type add `logicDims` and the drawing in one step.
3. Generate a sample before the change (`ALGEVIA_EVIDENCE` unset) to compare with.
4. Implement; keep option defaults and stored template fields readable, new fields optional.
5. Run the checks below, open the sample pages, and compare them with the ones made before.
6. Update `docs/PDF_GENERATION_POLICY.md` when a rule changes.

## Validation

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

Commands:

- `cd app/frontend && npx vitest run tests/unit/puzzles.test.ts --reporter=default`
- `cd app/frontend && npx vite build && npx playwright test app.spec.ts -g "PDF"` — renders the generated PDFs with
  pdf.js and checks pages; samples land in `pdf-samples/` and screenshots in `screenshots/` under the git-ignored
  `reports/local/latest/`. To replace the tracked samples in `reports/pdf-samples/` and `reports/screenshots/` on
  purpose, run the same command with `ALGEVIA_EVIDENCE=1`.
- Open a sample PDF and look at an Arabic clue at high zoom; state explicitly if visual inspection was not done.

## Output

- **Change to puzzle PDFs:** scope confirmation (puzzles only), checks run with results, sample files
  inspected, open issues.
- **Out-of-scope request (PDF for other categories):** a short decline citing O-02, the existing alternatives above,
  and what the owner would need to approve to proceed — no code changes.

Reply to the owner in the language they use (identifiers in English).

## Failure conditions

- A clipped cell, a clue without a glyph, a key that differs from its puzzle, or a page number that skips.
- A stored workbook that rebuilds into a different puzzle: a generator changed without a new version.
- A network request during generation.
- A dictionary file of version 2.0 changed, or a clue that contains its answer.
- PDF of mathematics or Computer Science exercises, in any form, without a new owner decision.

## Examples

- **Right:** "Print arithmetic crosswords" → checker and uniqueness first (`algevia-puzzle-integrity`), then `logicDims`
  and drawing, `PRINTABLE_KINDS`, key, both languages, 30 mm margin, `pdf-logic.test.ts`.
- **Right:** "Add PDF export for determinants" → decline citing O-02, offer the existing copy and save options.
- **Wrong:** shrinking the default margin to fit one more board, or measuring text after the box is drawn.
- **Wrong:** correcting a typo in `ar.json`; dictionary 2.0 is frozen, corrections go into 3.0 through the builder.
