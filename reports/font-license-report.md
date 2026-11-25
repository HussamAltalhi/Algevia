# Font License Report

All web fonts come from Fontsource npm packages (version 5.3.x) and are licensed under the **SIL Open Font License 1.1** (`license: OFL-1.1` in each package.json; the full OFL text ships as `LICENSE` in every package — checked by `tests/unit/app.test.ts`). KaTeX math fonts are OFL-1.1 (KaTeX code MIT).

| Family | Package | License | Upstream |
|---|---|---|---|
| Aref Ruqaa (required) | @fontsource/aref-ruqaa | OFL-1.1 | Aref Ruqaa project (Google Fonts) |
| Aref Ruqaa Ink (required) | @fontsource/aref-ruqaa-ink | OFL-1.1 | Aref Ruqaa project |
| Baloo Bhaijaan 2 (required) | @fontsource/baloo-bhaijaan-2 (+ variable pkg) | OFL-1.1 | Ek Type |
| Noto Sans Arabic, Noto Naskh Arabic, Noto Kufi Arabic, Noto Sans, Noto Serif | @fontsource/noto-* | OFL-1.1 | Google Noto |
| IBM Plex Sans Arabic, IBM Plex Sans, IBM Plex Mono | @fontsource/ibm-plex-* | OFL-1.1 | IBM |
| Cairo, Tajawal, Amiri, Almarai, Readex Pro, Vazirmatn, Lateef, Scheherazade New | @fontsource/* | OFL-1.1 | respective foundries |
| Inter, Roboto, Open Sans, Lato, Source Sans 3, Nunito, Merriweather, Source Serif 4, Lora | @fontsource/* | OFL-1.1 | respective foundries |
| JetBrains Mono, Fira Code, Cascadia Code, Source Code Pro, Roboto Mono, Inconsolata | @fontsource/* | OFL-1.1 | respective foundries |
| KaTeX fonts | katex 0.19.1 | OFL-1.1 (fonts), MIT (code) | KaTeX |

Obligations (OFL 1.1): fonts may be used, embedded (PDF outlines), bundled and redistributed with the application; they may not be sold on their own; modified versions must not use Reserved Font Names; the license must accompany redistributed font files (satisfied: package LICENSE files are referenced in `THIRD_PARTY_NOTICES.md`; the deployed build contains only WOFF/WOFF2 binaries — the notices file should be published with the site if deployed, see GitHub Pages readiness).

PDF usage: glyph outlines are extracted from the same WOFF files at runtime in the browser (fontkit) — permitted embedding under OFL.
Legacy fonts in `archive/legacy-9999/00_Runtime/web/fonts` (Amiri, Noto, Source Serif 4 + OFL texts) are archived, not used.
