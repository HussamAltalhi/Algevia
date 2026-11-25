# Typography Validation Report

Date: 2026-11-25 · Browser: Microsoft Edge (headless, Playwright `msedge` channel) against the production build.

## Implemented
- Settings → Typography page (`#/typography`, shortcut Alt+T) with independent **Arabic**, **English**, **Programming**, **Mathematical** and **PDF** sections; each has family, size (12–24 px presets + custom 10–40), weight (only weights the font provides), line height, live preview and its own Reset.
- Independence: Arabic, English and code settings are separate CSS variables (`--font-ar`, `--font-en`, `--font-code`); explicit `lang` islands keep their script font regardless of UI language. KaTeX keeps its own math fonts (UI fonts are never applied to math glyphs); math scale, equation spacing and alignment are independent.
- Persistence: LocalStorage key `algevia:v2:settings` (versioned, sanitized; corrupted values fall back to defaults; export/import JSON in Settings).
- Lazy loading: only the selected face (font × subset × weight) is imported; each is a separate CSS chunk. Status shown: loading / loaded / failed (fallback) / available offline.
- Self-hosted: Fontsource packages bundled at build time; no Google Fonts or other CDN at runtime.

## Required Arabic fonts (verified in the browser)
| Font | Package (v5.3.0) | Weights offered | Result |
|---|---|---|---|
| Aref Ruqaa | `@fontsource/aref-ruqaa` | 400, 700 | loaded; `document.fonts.check` true; preview computed `font-family` = Aref Ruqaa — `screenshots/font-aref-ruqaa.png` |
| Aref Ruqaa Ink | `@fontsource/aref-ruqaa-ink` | 400, 700 | loaded — `screenshots/font-aref-ruqaa-ink.png` |
| Baloo Bhaijaan 2 | `@fontsource/baloo-bhaijaan-2` (static) | 400, 500, 600, 700, 800 | loaded — `screenshots/font-baloo-bhaijaan-2.png`. The variable package `@fontsource-variable/baloo-bhaijaan-2` (wght 400–800) is installed but not used: static weights give exact weight choices and identical PDF behavior. |

Note (measured): Aref Ruqaa / Aref Ruqaa Ink Arabic subsets do not include Latin digits; mixed text falls back to the English font for digits (visible in the preview line "0123456789 — ٠١٢٣٤٥٦٧٨٩", Arabic-Indic digits render in Ruqaa).

## Other fonts
Arabic (12 more): Noto Sans Arabic (default), Noto Naskh Arabic, IBM Plex Sans Arabic, Cairo, Tajawal, Amiri, Almarai, Readex Pro, Vazirmatn, Noto Kufi Arabic, Lateef, Scheherazade New. Not included: Changa, Reem Kufi, Harmattan (kept the set moderate; can be added the same way).
English: Inter (default), Noto Sans, Roboto, Open Sans, Lato, Source Sans 3, IBM Plex Sans, Nunito (sans); Merriweather, Noto Serif, Source Serif 4, Lora (serif). Not included: Montserrat, Poppins, Work Sans, Manrope, Libre Baskerville, Crimson Pro.
Code: JetBrains Mono (default), Fira Code, Cascadia Code (ligature fonts), IBM Plex Mono, Source Code Pro, Roboto Mono, Inconsolata. Ubuntu Mono not included. Ligatures are off by default (`font-variant-ligatures`, `liga/calt` features); toggling never changes the source text. Code is always `dir=ltr` with `unicode-bidi: isolate`. The preview includes `0O o 1lI | - − <= >= != == { } ( ) ;`.

## Automated tests (passed)
E2E `typography: required Arabic fonts load, selections independent, persisted, no CDN`: selects the three required fonts, verifies load + computed family, sets English = Merriweather and code = Fira Code, asserts the Arabic choice is unchanged, code direction LTR, KaTeX font family on math, persistence across reload, and **zero requests to any host other than the local server**.
E2E `font loading failure falls back`: blocks Aref Ruqaa Ink files → status "failed — fallback", page intact.
Unit: settings sanitizer (script-mismatched fonts rejected, unsupported weights coerced), required fonts registered, Fontsource CSS has no `http(s)://` URLs and each package ships the OFL text.
Benchmark: font switch 61–422 ms (first switch includes CSS chunk + font file fetch) — `reports/data/benchmark-browser.json`.

## Visual inspection
Screenshots in `reports/screenshots/` were examined: Arabic joining correct in all three required fonts; no clipping in previews; RTL/LTR mixed preview correct; math unaffected by UI font.
