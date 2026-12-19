---
name: algevia-ux
description: >-
  Guides changes to Algevia's educational interface: Arabic RTL and English LTR, independent Arabic/English/code/math
  font settings (Aref Ruqaa, Aref Ruqaa Ink, Baloo Bhaijaan 2 required, self-hosted), KaTeX formula readability,
  batch mode with answers beside questions, single-exercise mode, show/hide of answers and worked solutions,
  responsive layout and accessibility, and the grouped navigation and Home sections (src/ui/nav.ts, D-70). Use for
  any edit to app/frontend/src/ui, App.tsx, index.css, i18n strings, typography or settings; for bug reports about layout, fonts, RTL, translations, dark mode or visibility controls;
  and to verify formula glyphs and fonts, clipped or hidden math, scrollbars, zoom and batch rendering speed with
  measured before/after evidence.
---

# Algevia UX (bilingual, RTL, typography, practice views)

The owner solves exercises on paper, so the screen must make questions, answers and worked solutions easy to read,
in both languages. Preserve the existing interaction model; improve it, do not replace it.

## Requirements that must keep holding

- **Practice views:** batch (primary — final answer beside each question), single exercise, questions only, detailed
  solutions, mixed practice. Per-exercise and global show/hide for answers and solutions; toggling visibility never
  regenerates or reorders exercises.
- **Languages:** every user-visible string exists in Arabic and English in `app/frontend/src/i18n/strings.ts`
  (no hard-coded English in components — `app/frontend/tests/unit/i18n-coverage.test.ts` scans every `.tsx` and fails
  on literal text or an unused key). Keep a message that outlives a render as a key and translate it when shown.
  Arabic sets `dir="rtl"`; English `ltr`.
- **Large pages (R-013):** every exercise row carries `exercise-item` (`content-visibility: auto`) and the estimated
  height from `app/frontend/src/ui/rowEstimate.ts`; a new row layout needs the estimate fitted again (D-40).
- **Accessibility:** the skip link stays the first keyboard stop; form controls and bordered buttons use
  `border-control` (≥ 3:1), not `border-line`; touch targets ≥ 44 px under `(pointer: coarse)` (AUD-022).
- **Typography independence:** Arabic, English, code and math settings are independent and persisted
  (`app/frontend/src/settings/store.ts`, LocalStorage prefix `algevia:v2:`). Mathematics is always LTR, isolated,
  rendered by KaTeX with KaTeX fonts — UI font choices must never change digits or operators inside formulas.
- **Fonts:** self-hosted Fontsource packages only (`app/frontend/src/typography/fonts.ts`); never Google Fonts or any
  CDN (the CSP and `app/frontend/scripts/audit-public.ts` enforce this).
- **Static constraints:** hash routing, no server calls (except the opt-in cloud module of O-09, which must never
  block a page), works under the `/Algevia/` sub-path.

## Fixed — keep them fixed

- **AUD-005** (fixed 2026-11-30): UI fonts must reach formulas through nothing. Language-island rules use
  `[lang|='ar']` / `[lang|='en']`, never `:lang()` (which matched KaTeX's inner spans and drew digits, operators and
  the ≠ slash U+E020 with the UI font).
- **AUD-006** (fixed 2026-11-30): batch rows wrap answer/solution below the question only when the formula does not
  fit (`.batch-*` rules in `app/frontend/src/index.css`); `.math` padding + equal negative margins absorb KaTeX's 2 px
  strut and tall delimiters without moving layout; genuinely wide formulas scroll inside their own box.
- **R-010** (fixed 2026-12-02, D-44): top-level `\qquad`/`\quad` pieces render separately and wrap
  (`app/frontend/src/ui/mathSplit.ts`); systems of equations carry `math-sys`, the only class KaTeX is trusted to add,
  with tighter operator columns below 768 px. Never widen `trust` beyond that class.
- **AUD-030** (fixed 2026-12-02, D-45): compact batch rows show a shared instruction once above the table and a
  one-line id line (59 px one-line rows); a change to the row layout needs the R-013 estimate checked again.
- **R-017** (fixed 2026-12-04, D-46): below 768 px the row number sits in the id line and a formula slightly too wide
  is drawn smaller (`--fit` ≥ 0.81, `app/frontend/src/ui/mathFit.ts`). Nothing is observed on wide screens; measuring
  must stay limited to formulas near the screen (R-013 skips the rest).
- Guarded by `app/frontend/tests/e2e/math-layout.spec.ts`. How to measure fonts actually used, clipping, overflow,
  zoom and batch performance, and how to produce before/after evidence:
  [references/visual-verification.md](references/visual-verification.md).

## Known open defects (from the 2026-11-26 audit — check before "discovering" them again)

| ID | Problem | Where |
|---|---|---|
| AUD-011 | "Hide all answers" has no effect in detailed-solutions mode **[owner decides the behaviour]** | `app/frontend/src/ui/pages/Practice.tsx` |

Fixed since: AUD-010, AUD-013, AUD-019 (D-34), AUD-023 (D-38), AUD-022/024/025/026 (D-39). A screen-reader pass
has not been done.

## Procedure

1. Read the component and its strings; identify which views/languages/themes are affected.
2. Make the change with Tailwind tokens already in use (`app/frontend/tailwind.config.js`); keep components accessible
   (labels, focus order, keyboard shortcuts already covered by E2E).
3. Verify in a real browser — run the app (`cd app/frontend && npx vite`, or build + `npx vite preview`) and check:
   Arabic and English; light and dark; widths 360, 390, 768, 1024, 1280, 1440, 1920 px; batch with a 3×3 determinant
   and an augmented matrix (C07 L5) visible without hidden content; a formula containing `\neq`; fonts switched in
   Typography do not alter formula digits; show/hide per exercise and globally. For any change to CSS, `MathTex` or
   the practice views, run the evidence tool before and after the change and compare `metrics.json`
   (references/visual-verification.md) — screenshots alone miss 2 px scrollbars and clipped ink.
4. Run `cd app/frontend && npx playwright test app.spec.ts math-layout.spec.ts` (RTL, fonts, visibility, responsive,
   routing, math fonts, batch layout, clipping) and add an E2E assertion for the defect you fixed — make sure it fails
   on the old build first. Then use the regression-gate skill before committing.

## Output

What changed, which views/languages/widths were verified (with screenshots if taken), test results, and any
remaining visual issue. Owner-facing summaries in the language the owner uses.
