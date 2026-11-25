# Localization Guide

- Resources: `src/i18n/strings.ts` — one English table defines the keys (`Key` type); the Arabic table must have exactly the same keys (compile-time `Record<Key,string>` + unit test for parity and non-empty values; another test checks that every step/instruction key emitted by the engines exists).
- Use `useT()` (`src/ui/i18n.ts`); `t(key, {param})` substitutes `{param}`.
- Direction: `<html lang dir>` set from settings; layout uses logical CSS (`ms-/me-/ps-/start-`), so it mirrors automatically. Directional icons (previous/next chevrons) swap in RTL.
- Math is always LTR and isolated; code is always LTR; IDs/seeds rendered in `code`/`dir=ltr`.
- Numbers: Western digits in the UI (`ar-SA-u-nu-latn`) for consistency with math; Arabic-Indic digits appear only in previews.
- Solution steps store keys, not text, so stored exercises display in either language.
- Crosswords: Arabic grids render with `dir=rtl` (logical column 0 at the right); numbering scans right-to-left. See `docs/CROSSWORD_SPECIFICATION.md` for normalization.
