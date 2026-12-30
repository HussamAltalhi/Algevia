# Typography Specification

- Registry: `src/typography/fonts.ts` (family, script arabic/latin/mono, Fontsource package, offered weights, serif/sans, ligature support, required flag, fallback stack).
- Loading: `import.meta.glob` over the exact Fontsource CSS files offered (Arabic subsets for Arabic fonts, Latin for others; Baloo Bhaijaan 2 loads both). Only the selected face is imported; `document.fonts.load` confirms availability; status = loading/loaded/failed; failure keeps the CSS fallback stack.
- CSS variables (set in `App.tsx`): `--font-ar --font-en --font-code --size-ar --size-en --size-code --weight-ar --weight-en --lh-ar --lh-en --lh-code --math-scale --eq-spacing --code-liga --code-feat --ui-scale`.
- Body font follows UI language (`html[lang]`), and islands of the other language (`[lang|='ar']`, `[lang|='en']`) keep their own family — never `:lang()`, which also matched the inner parts of formulas (AUD-005); `<bdi>` isolates mixed text.
- Math: KaTeX fonts only; `.math` is `dir=ltr`, `unicode-bidi: isolate`, horizontally scrollable when wider than its cell; scale independent of UI size.
- Code: always LTR; ligatures off by default (`liga`/`calt` 0), toggle per user.
- No letter-spacing is applied to Arabic text (joining preserved).
- Settings page sections: Arabic, English, Programming, Mathematical, PDF; each with live preview and its own reset; global UI scale 75–150 % and density in Settings → General.
- Defaults: Arabic Noto Sans Arabic 16/400/1.7; English Inter 16/400/1.55; Code JetBrains Mono 14/1.5; math scale 1.1.
