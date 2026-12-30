---
name: algevia-ux
description: >-
  Guides Algevia's interface: Design System 2.0 (tokens, shared components, navigation groups, page frames),
  Arabic RTL and English LTR, independent Arabic, English, code and math fonts (Aref Ruqaa, Aref Ruqaa Ink,
  Baloo Bhaijaan 2 required), KaTeX readability, batch and single views, show and hide of answers, light and
  dark themes, responsive layout, accessibility and loading behaviour. Use for any edit to app/frontend/src/ui,
  App.tsx, index.css, tailwind.config.js, i18n strings or typography, for layout, font, translation, contrast
  or dark-mode reports, and to measure formula glyphs, clipping, zoom and rendering speed before and after a
  change.
---

# Algevia UX (bilingual, RTL, design system, practice views)

## Purpose

The owner solves exercises on paper, so the screen must make questions, answers and worked solutions easy to read,
in both languages. Preserve the existing interaction model; improve it, do not replace it.

## When to use

- Any visible change: component, page, string, colour, spacing, icon, menu, dialog, chart frame.
- A report about layout, fonts, right-to-left order, translation, contrast, focus, zoom, or slow rendering.
- A new page kind (lesson, laboratory, tool, search): it takes the shared page frame, not its own layout.

Not for: what a number means (`algevia-learning`), chart mathematics (`algevia-visualization`), lesson wording
(`algevia-lesson-authoring`), PDF pages (`algevia-pdf`).

## Inputs

- The component, its strings in `app/frontend/src/i18n/strings.ts`, and the views, languages and themes it appears in.
- Tokens in `app/frontend/src/index.css` and `app/frontend/tailwind.config.js`; components in
  `app/frontend/src/ui/kit.tsx`, `app/frontend/src/ui/parts.tsx` (page header, tabs, pager, tables, charts, code, states),
  `app/frontend/src/ui/overlay.tsx` (dialog, drawer, confirm, notice) and `app/frontend/src/ui/math.tsx` (formulas, steps); routes and groups in
  `app/frontend/src/ui/nav.ts`. Catalogue: `docs/DESIGN_SYSTEM.md`.
- [references/visual-verification.md](references/visual-verification.md) for CSS, `MathTex` or practice-view changes.
- For 4.0 work, rows H01–H12 of `docs/ALGEVIA_4_REQUIREMENTS.md`.

Open defect, owner decides (check before "discovering" it again): AUD-011, "Hide all answers" has no effect in
detailed-solutions mode (`app/frontend/src/ui/pages/Practice.tsx`). A screen-reader pass has not been done.

## Constraints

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

### Design System 2.0 (Release S, D-82)

- **Tokens only.** Colours, radii, shadows, spacing steps, motion and chart colours come from tokens; a page never
  hard-codes a colour. Each token has a light and a dark value, and text pairs meet WCAG AA (4.5:1), controls and
  chart marks 3:1. Compute contrast; never judge it by eye.
- **Shared components first.** Extend `kit.tsx`, `parts.tsx` or `overlay.tsx` instead of a second button, dialog, table, tab or
  empty state. Dialogs and drawers trap focus, close with Escape and return focus.
- **Direction-neutral CSS:** logical properties (`ms-`, `pe-`, `start-`), never `left`/`right` for layout; directional
  icons flip in Arabic.
- **Routes are permanent.** The menu may be regrouped; an existing hash route, link or bookmark never breaks, and one
  function never gets two pages.
- **Formulas on demand (D-90):** only what draws a formula imports `math.tsx` (KaTeX, 77 KB compressed). Titles and names hold none and are
  drawn by `Name` (`app/frontend/src/ui/learn/names.tsx`); Home loads neither KaTeX nor the exercise generators (`catalog.test.ts`).
- **Quiet pages:** no decorative label, badge or explanatory sentence that does not help the next action.
- **Staged migration:** page by page behind the same behaviour, with before and after evidence; no rewrite.
- Motion respects `prefers-reduced-motion`; loading states keep the layout stable.

### Fixed — keep them fixed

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

## Workflow

1. Read the component and its strings; identify which views/languages/themes are affected.
2. Make the change with Tailwind tokens already in use (`app/frontend/tailwind.config.js`); keep components accessible
   (labels, focus order, keyboard shortcuts already covered by E2E).
3. Verify in a real browser — run the app (`cd app/frontend && npx vite`, or build + `npx vite preview`) and check:
   Arabic and English; light and dark; widths 360, 390, 768, 1024, 1280, 1440, 1920 px; batch with a 3×3 determinant
   and an augmented matrix (C07 L5) visible without hidden content; a formula containing `\neq`; fonts switched in
   Typography do not alter formula digits; show/hide per exercise and globally. For any change to CSS, `MathTex` or
   the practice views, run the evidence tool before and after the change and compare `metrics.json`
   (references/visual-verification.md) — screenshots alone miss 2 px scrollbars and clipped ink.
4. Run `cd app/frontend && npx playwright test app.spec.ts math-layout.spec.ts design-system.spec.ts` (RTL, fonts, visibility, responsive,
   routing, math fonts, batch layout, clipping) and add an E2E assertion for the defect you fixed — make sure it fails
   on the old build first. Then use the regression-gate skill before committing.

## Validation

- `cd app/frontend && npx playwright test app.spec.ts math-layout.spec.ts --fully-parallel --workers=4` after a build.
- `npx vitest run tests/unit/i18n-coverage.test.ts tests/unit/row-estimate.test.ts tests/unit/math-fit.test.ts`.
- Visual evidence before and after, on the same data:
  `VISUAL_OUT=../../reports/visual/<label> npx playwright test --config tests/visual/visual.config.ts`.
- `node scripts/check-budgets.ts` after a build: the first load must not grow unnoticed.
- Then `regression-gate`.

## Output

What changed, which views/languages/widths were verified (with screenshots if taken), test results, and any
remaining visual issue. Owner-facing summaries in the language the owner uses.

## Failure conditions

Not acceptable, whatever the reason:
- a string in one language only, a mirrored formula, or a UI font inside KaTeX;
- sideways page scroll between 360 and 1920 px, clipped ink, a focus ring that disappears, a pointer-only control;
- contrast below the limits in either theme, or meaning carried by colour alone;
- a lost route, a changed show/hide or batch behaviour, or a slower first load without a decision;
- "looks fine" without naming the languages, themes and widths actually checked.

## Examples

- **Right:** "Add a confirm step to Delete" → the shared dialog, both languages, Escape and focus return tested, 360 px
  and desktop, Arabic and English, light and dark.
- **Right:** "The Arabic batch view cuts off the augmented matrix" → reproduce at the reported width, write the failing
  assertion in `math-layout.spec.ts`, fix the rule, compare `metrics.json` before and after.
- **Wrong:** `text-[#1e40af]` on one page because it looks better there; `margin-left` in a card used in Arabic.
- **Wrong:** a second "Statistics" page because the new menu has a group for it; link the existing page instead.
