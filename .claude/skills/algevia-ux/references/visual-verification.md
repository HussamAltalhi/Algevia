# Visual verification of formulas and the batch layout

Tools added for AUD-005/AUD-006. All run against a production build served by `vite preview` (Edge locally,
Chromium in CI). Paths are relative to `app/frontend`.

## Probes (`tests/helpers/mathprobe.ts`)

| Probe | What it proves | Notes |
|---|---|---|
| `platformFontsIn(page, selector)` | which fonts the browser **actually used** to draw every glyph inside `.katex` (CDP `CSS.getPlatformFontsForNode`) | Chromium only. Every family must start with `KaTeX_`; anything else is a UI font leaking in or a missing glyph falling back (the `\neq` slash is the private-use glyph U+E020 — only KaTeX_Main has it). Computed `font-family` alone is not enough: it shows the declared stack, not the fallback used. |
| `injectFixture(page)` | renders the symbol fixture (≠ = ≤ ≥ ± − × ÷ √ ∑ ∫ π ∞, fractions, powers, indices, matrices, determinants, augmented arrays, brackets) exactly like `MathTex` | uses the same KaTeX options as `src/ui/math.tsx` |
| `measureFormulas(page)` + `summarize()` | per formula: `overflow = scrollWidth − clientWidth`, the widest space the layout could give it (`avail`, margin-aware) | `hiddenButFits` (overflowing although it would fit) must be 0; remaining overflow is genuine and must be scrollable (`notScrollable` 0); `pageOverflow` must be ≤ 0 |
| `inkOutside(page, selector)` | pixel comparison of thin bands around each formula with normal vs `overflow: visible` — any difference = visible ink cut off | the only reliable clipping test: `scrollHeight` and text-range boxes include KaTeX's invisible struts and font boxes and overstate |

## Regression spec (`tests/e2e/math-layout.spec.ts`, part of the E2E run)

AUD-005: all registry fonts (15 Arabic + 12 English) → only KaTeX fonts inside formulas; computed style of digits /
operators and presence of ≠; a real Cramer solution under Aref Ruqaa. AUD-006: 2 languages × 4 widths × 3 wide
categories → no hidden-but-fitting formula, no unscrollable overflow, no page scroll; side-by-side vs wrapped rows;
no ink cut off; a genuinely wide formula scrolls in its own box and takes keyboard focus; table roles intact.

## Evidence run (`tests/visual/`, not part of the default E2E run)

```
npx vite build
VISUAL_OUT=../../reports/visual/<label> npx playwright test --config tests/visual/visual.config.ts
```
Writes screenshots and `metrics.json`: layout matrix (widths 360/390/768/1024/1280/1440/1920 × ar/en × C07-L5,
C02-L3, C13-L5), ink-cut pixel check, single and detailed-solutions views, zoom equivalents, fonts for every UI
font, performance (50-row page; 250-row pages of 1,000 and 5,000 with all answers and solutions open), console errors.
For a before/after comparison run it once on the base commit (restore only `src/` from it, build, capture, restore)
and once on the change, with the same tool version. Timings vary between runs by more than many real differences:
alternate two runs per build before reading anything into them.

A probe must not slow the page it measures: create at most one DOM `Range` and reuse it. Ranges stay live until
garbage-collected and the browser updates every live one on each DOM change; one per text node made the next batch
after a 250-row page take a minute, which was reported as the app's load time (R-009, guarded by a test in
`app/frontend/tests/e2e/math-layout.spec.ts`).

**Zoom** is emulated as the CSS viewport a 1280 px window has at that zoom (125 % → 1024 px at DPR 1.25,
200 % → 640 px at DPR 2) — equivalent for layout and media queries, not a literal browser-zoom keypress.

## Rules learned

- Never apply UI fonts with `:lang()` — it matches KaTeX's inner spans. Use `[lang|='ar']` / `[lang|='en']`.
- KaTeX's `.vlist-s` 2 px strut overhangs the formula box; any scroll box around math needs ≥ 2 px end padding.
- `overflow-y: hidden` (needed with `overflow-x: auto`) clips tall delimiters and small fractions unless the box has
  vertical padding; cancel padding with equal negative margins so layout does not move.
- End padding counts as scrollable overflow: cancel horizontal padding with negative margins and widen `max-width`
  by the same amount, or formulas within a few px of the available width get a scrollbar.
- Batch rows: only the formula may drive the question's intrinsic width (`contain: inline-size` on the other children),
  otherwise long instruction text decides whether the answer wraps.
