# Design System 2.0 (Algevia 4.0, Release S, H01–H12)

Status: complete (decision D-82; rows H01–H12 of `docs/ALGEVIA_4_REQUIREMENTS.md`). Skill: `algevia-ux`.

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

## Type scale (H09)

| Step | Class | Use |
|---|---|---|
| Page title | `text-title` (1.5 rem) | the one `h1` of a page, drawn by `PageHeader` |
| Card and dialog title | `text-base font-semibold` | |
| Text and controls | `text-sm`, the default size for reading | |
| Notes, column heads, breadcrumbs | `text-xs` | never for the only instruction on a page |

Steps are relative, so the interface scale and the separate Arabic, English and code settings still apply. Formulas are
outside the scale: KaTeX fonts, their own size, left to right.

## Components

| Component | File in `app/frontend/src/ui/` | Notes |
|---|---|---|
| `Btn`, `IconBtn`, `Field`, `Select`, `Toggle`, `Card`, `MathTex`, `Steps` | `kit.tsx` | an icon button always has a name |
| `PageHeader` | `parts.tsx` | breadcrumbs, title, one line of help, actions; every page uses it |
| `Tabs`, `Pager`, `Popover` | `parts.tsx` | one tab stop; arrow keys follow the reading direction |
| `TableFrame`, `ChartFrame`, `CodeBlock` | `parts.tsx` | wide content scrolls inside the frame; a chart offers its values as a table |
| `Alert`, `FieldError`, `EmptyState`, `Loading`, `PageSkeleton`, `ProgressBar` | `parts.tsx` | tone is never colour alone |
| `Dialog` (also the drawer), `askConfirm`, `notify` | `overlay.tsx` | the browser's `<dialog>`: focus stays inside and returns, Escape closes. `data-autofocus` names the control to start on. A notice of a problem stays until it is closed |

The browser's own `confirm`, `alert` and `prompt` are not used.

## Menu, search and Home

- Groups live in `nav.ts` in the order of the brief. A group without content does not exist yet: Learn, Data & AI Academy
  and Research & Professional Knowledge join with Releases T and V. A group with one page is a plain link.
- Routes are permanent. `#/math?c=C07`, `#/cs?c=CS01` and `#/viz?t=linear` open a category or a laboratory.
- Search (Ctrl+K) covers pages, categories, laboratories, puzzles, lessons, paths, concepts, terms, formulas and the learner's own notes and
  collections, in both languages or by identifier (G01; rules in `docs/ASSESSMENT.md` §38). Another address closes it.
- The arrangement of Home and of the menu is stored on the device only (`src/settings/layout.ts`, key `algevia:v2:layout`);
  a stored value that is damaged or incomplete is completed, never trusted. The parts of Home: `docs/ASSESSMENT.md` §37.

## Focus mode and keyboard (Release Z, G05, G08)

- Focus mode (`src/ui/focus.ts`) hides the header, the menu and the breadcrumbs (`nav-part`); the page, its controls and one button to leave stay.
  It lives in the memory of the tab, so a reload never starts in it. Escape leaves it unless something nearer uses the key.
- Shortcuts stand in one list, `src/ui/shortcuts.ts`. A page says with `useShortcuts` what a key does while it is open; the help (`?`) and the tests
  read the same list. A new key goes into that list, never into a listener of its own.
- Single keys do nothing in fields, in elements marked `data-keys` (puzzle boards and everything else with keys of its own) and under a dialog. An
  Arabic keyboard counts by the place of the key. No key of the browser is taken over except Ctrl+K and, only while a batch is shown one exercise at a
  time, Alt+← and Alt+→ (previous and next exercise, as before; everywhere else they stay the browser's back and forward). Settings turn all of them off.

## Printed pages

Two page designs with one geometry: rule 6 of `docs/PDF_GENERATION_POLICY.md`.

## Rules, checked by `app/frontend/tests/unit/design-tokens.test.ts`

- Text pairs reach 4.5:1 and controls and graph marks 3:1 in both themes, computed from the tokens.
- Pages use tokens, never a fixed palette colour or hex value. One exception: the preview frame of a printed page is white.

## Evidence

`tests/visual/pages.visual.ts` opens all pages in six combinations of language, theme and width and records sideways
overflow, the contrast of every visible text, console errors and the time to the first heading. A planted defect proves
that the measurements notice one. Output: a git-ignored folder under `reports/local/visual/`; `scripts/compare-visual.ts`
compares two runs. Before and after Release S: `reports/visual/release-s/`.
