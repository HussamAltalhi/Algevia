---
name: algevia-ux
description: >-
  Guides changes to Algevia's educational interface: Arabic RTL and English LTR, independent Arabic/English/code/math
  font settings (Aref Ruqaa, Aref Ruqaa Ink, Baloo Bhaijaan 2 required, self-hosted), KaTeX formula readability,
  batch mode with answers beside questions, single-exercise mode, show/hide of answers and worked solutions,
  responsive layout and accessibility. Use for any edit to app/frontend/src/ui, App.tsx, index.css, i18n strings,
  typography or settings, and for bug reports about layout, fonts, RTL, translations, dark mode or visibility controls.
---

# Algevia UX (bilingual, RTL, typography, practice views)

The owner solves exercises on paper, so the screen must make questions, answers and worked solutions easy to read,
in both languages. Preserve the existing interaction model; improve it, do not replace it.

## Requirements that must keep holding

- **Practice views:** batch (primary — final answer beside each question), single exercise, questions only, detailed
  solutions, mixed practice. Per-exercise and global show/hide for answers and solutions; toggling visibility never
  regenerates or reorders exercises.
- **Languages:** every user-visible string exists in Arabic and English in `app/frontend/src/i18n/strings.ts`
  (no hard-coded English in components). Arabic sets `dir="rtl"`; English `ltr`.
- **Typography independence:** Arabic, English, code and math settings are independent and persisted
  (`app/frontend/src/settings/store.ts`, LocalStorage prefix `algevia:v2:`). Mathematics is always LTR, isolated,
  rendered by KaTeX with KaTeX fonts — UI font choices must never change digits or operators inside formulas.
- **Fonts:** self-hosted Fontsource packages only (`app/frontend/src/typography/fonts.ts`); never Google Fonts or any
  CDN (the CSP and `app/frontend/scripts/audit-public.ts` enforce this).
- **Static constraints:** hash routing, no server calls, works under the `/Algevia/` sub-path.

## Known open defects (from the 2026-11-26 audit — check before "discovering" them again)

| ID | Problem | Where |
|---|---|---|
| AUD-005 | `:lang(ar)` / `:lang(en)` rules in `app/frontend/src/index.css` reach KaTeX spans: digits use UI fonts and `\neq` shows a missing glyph | `index.css` language rules |
| AUD-006 | Batch table: 2 px overflow → scrollbar under every matrix; wide systems hidden at ≤ 1024 px | `.math` rules, Practice page |
| AUD-010 | Dark-mode toggle reads DOM during render; first click does nothing when starting dark | `app/frontend/src/App.tsx` |
| AUD-011 / AUD-019 | "Hide all answers" no effect in solutions mode; single mode + filter "generate new" invisible | `app/frontend/src/ui/pages/Practice.tsx` |
| AUD-022 / AUD-024 | No skip link, weak input borders; a few untranslated English labels | kit, strings |

## Procedure

1. Read the component and its strings; identify which views/languages/themes are affected.
2. Make the change with Tailwind tokens already in use (`app/frontend/tailwind.config.js`); keep components accessible
   (labels, focus order, keyboard shortcuts already covered by E2E).
3. Verify in a real browser — run the app (`cd app/frontend && npx vite`, or build + `npx vite preview`) and check:
   Arabic and English; light and dark; widths 375, 820, 1024, 1366 px; batch with a 3×3 determinant and an augmented
   matrix (C07) visible without hidden content; a formula containing `\neq`; fonts switched in Typography do not alter
   formula digits; show/hide per exercise and globally.
4. Run `cd app/frontend && npx playwright test app.spec.ts` (Arabic RTL, fonts, visibility, responsive, routing) and add
   an E2E assertion for the defect you fixed. Then use the regression-gate skill before committing.

## Output

What changed, which views/languages/widths were verified (with screenshots if taken), test results, and any
remaining visual issue. Owner-facing summaries in the language the owner uses.
