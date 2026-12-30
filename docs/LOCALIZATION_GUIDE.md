# Localization Guide

- Resources: `src/i18n/strings.ts` — one English table defines the keys (`Key` type); the Arabic table must have exactly the same keys (compile-time `Record<Key,string>` + unit test for parity and non-empty values; another test checks that every step/instruction key emitted by the engines exists).
- Texts that only some pages need stand in files of their own, `src/i18n/*.strings.ts`: a table `key → [English, Arabic]`, added with `addStrings` when the page is loaded. `strings.ts` holds what every page needs; it is part of the first load, so new texts go into the smaller files.
- `tests/unit/i18n-coverage.test.ts` fails on a text written directly in a component, a missing translation and a key nobody uses.
- One thing has one name in each language. The Arabic words are listed in `.claude/skills/algevia-lesson-authoring/references/bilingual-terminology.md`; exercises, lessons, laboratories and menus use the same ones. English spelling is British.
- A count is written as "label: n", which needs no plural forms in either language.
- Use `useT()` (`src/ui/i18n.ts`); `t(key, {param})` substitutes `{param}`.
- Direction: `<html lang dir>` set from settings; layout uses logical CSS (`ms-/me-/ps-/start-`), so it mirrors automatically. Directional icons (previous/next chevrons) swap in RTL.
- Math is always LTR and isolated; code is always LTR; IDs/seeds rendered in `code`/`dir=ltr`.
- Signs without a direction turn around in Arabic text: `2×3` was drawn as `3×2`, `C#` as `#C`, a date from the back. Sizes, dates, names of languages and labels such as `f(x) =` are therefore isolated (`Field` and `Inline` in the laboratories, `FROM_LEFT` in lessons, U+2066 … U+2069 in plain strings).
- Numbers: Western digits in the UI (`ar-SA-u-nu-latn`) for consistency with math; Arabic-Indic digits appear only in previews.
- Solution steps store keys, not text, so stored exercises display in either language.
- Crosswords: Arabic grids render with `dir=rtl` (logical column 0 at the right); numbering scans right-to-left. See `docs/CROSSWORD_SPECIFICATION.md` for normalization.
