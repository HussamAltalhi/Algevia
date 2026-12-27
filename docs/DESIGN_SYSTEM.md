# Design System 2.0 (Algevia 4.0, Release S, H01–H12)

Status: in progress. Done: colour, shape, shadow and motion tokens with computed contrast. Open: components, navigation,
page frame, dashboard, print layouts (rows H01–H12 of `docs/ALGEVIA_4_REQUIREMENTS.md`). Skill: `algevia-ux`.

## Tokens (`app/frontend/src/index.css`, used through `app/frontend/tailwind.config.js`)

| Group | Tokens | Use |
|---|---|---|
| Surfaces | `bg`, `surface`, `muted`, `line` | page, cards, quiet fills, separating lines |
| Text | `ink`, `sub` | main text, secondary text |
| Controls | `control` | borders of fields and bordered buttons (3:1) |
| Primary | `accent`, `accent-ink` | academic blue: actions, links, the current place |
| Bar | `bar`, `bar-ink`, `bar-sub` | the navy application bar; add `on-bar` for its focus ring |
| Status | `success`, `warning`, `danger`, `info`, each with `-soft` | text and border in the colour, fill in `-soft`; always with a word or an icon |
| Highlighter | `mark-1` … `mark-9` | found words in puzzles, at 70 % under `ink` |
| Graph series | `--viz-1` … `--viz-3` | each series also has its own dash pattern and a legend |
| Shape | `rounded-md` (controls), `rounded-lg` (cards), `shadow-card`, `shadow-pop` | |
| Motion | `--motion` (140 ms; 0 when the system asks for reduced motion) | colour and shadow changes only |

Emerald, the colour of the Algevia mark, stands for success and progress; it is no longer the colour of every button.

## Rules, checked by `app/frontend/tests/unit/design-tokens.test.ts`

- Text pairs reach 4.5:1 and controls and graph marks 3:1 in both themes, computed from the tokens.
- Pages use tokens, never a fixed palette colour or hex value. One exception: the preview frame of a printed page is white.

## Evidence

`tests/visual/pages.visual.ts` opens all pages in six combinations of language, theme and width and records sideways
overflow, the contrast of every visible text, console errors and the time to the first heading. A planted defect proves
that the measurements notice one. Output: a git-ignored folder under `reports/local/visual/`.
