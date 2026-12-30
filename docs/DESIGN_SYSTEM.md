# Design System 2.0 (Algevia 4.0, Release S, H01–H12)

Status: complete (decisions D-82, D-89, D-90; rows H01–H12 of `docs/ALGEVIA_4_REQUIREMENTS.md`). Skill: `algevia-ux`.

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

Emerald, the colour of the Algevia mark, stands for success and progress; it is no longer the colour of every button. There is one
action colour and no secondary one: a second-rank button has a border instead of a fill.

## Spacing and widths

- **Spacing** uses the steps of Tailwind, 1 step = 0.25 rem. In use: 0.5 and 1 inside a control or a line, 1.5 and 2 between controls, 3 and
  4 inside cards and between the parts of a page, 5 between the parts of a long card, 6 between columns. Relative steps follow the interface scale.
- **Widths:** the layout changes at 640 px (`sm`: fields side by side), 768 px (`md`: rows of a batch become a table), 1024 px (`lg`: the menu
  stands beside the page instead of behind a button) and 1280 px (`xl`: three columns). Below 680 px the answer of an exercise stands below its
  question; below 400 px the header drops the name of the app beside its mark. Supported from 360 px.
- **Height:** fields, choices and buttons are 34 px high beside each other (`min-height` of `select` in `index.css`: its own height follows the font, and
  Arabic fonts have high lines).
- **Touch** (`pointer: coarse`): every control is at least 44 px high and wide, a line with a box counting as a whole; except dense boards (the clue
  buttons of the logic grid and similar parts, 32 to 40 px). A link in a text or a list keeps the height of its line and stands at least 24 px from the
  next one. Two fingers enlarge a board and one finger moves the page, also where a drag paints cells.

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
| `MathTex`, `Steps` | `math.tsx` | formulas, always from left to right; a file of its own, so that a page without formulas does not load KaTeX |
| `Btn`, `IconBtn`, `Field`, `Select`, `NumInput`, `Toggle`, `Card` | `kit.tsx` | an icon button always has a name; a number field can be emptied while typing and corrects itself when it is left |
| `linkButton` | `parts.tsx` | a link that looks like a button; what opens a page is a link, what does something is a button |
| `ConfirmBtn` | `kit.tsx` | "Show solution", "Restart" and "End" ask in place before they do it |
| `PageHeader` | `parts.tsx` | breadcrumbs, title, one line of help, actions; every page uses it |
| `Tabs`, `Pager`, `Popover` | `parts.tsx` | one tab stop; arrow keys follow the reading direction |
| `TableFrame`, `ChartFrame`, `CodeBlock` | `parts.tsx` | wide content scrolls inside the frame (`.x-scroll`: a shadow at the edge shows that it goes on; `--under` names the ground when it is not a card); a chart offers its values as a table; a program names its language |
| `Finder` | `learn/Finder.tsx` | filter and list of the glossary, the formulas and the concepts |
| `Alert`, `FieldError`, `EmptyState`, `Loading`, `PageSkeleton`, `ProgressBar` | `parts.tsx` | tone is never colour alone |
| `Dialog` (also the drawer), `askConfirm`, `notify` | `overlay.tsx` | the browser's `<dialog>`: focus stays inside and returns, Escape closes. `data-autofocus` names the control to start on. A notice of a problem stays until it is closed |

The browser's own `confirm`, `alert` and `prompt` are not used.

## Menu, search and Home

- Groups live in `nav.ts` in the order of the brief. Data & AI Academy and Research &
  Professional Knowledge open domains of the Learning Center; they are no pages of their own (`NavItem.domain`). A group whose only page has the group's
  name is a plain link. The entry of the present page is brought into view, and the button that shrinks the menu stays visible.
- Routes are permanent. `#/math?c=C07`, `#/cs?c=CS01`, `#/labs?l=calculus&p=limit` and `#/history?s=<id>` open a category, a view of a laboratory or a
  result. An address that moved leads to its new place, and one that names nothing says so and offers the list.
- Search (Ctrl+K) covers pages, categories, laboratories, puzzles, lessons, paths, concepts, terms, formulas and the learner's own notes and
  collections, in both languages or by identifier (G01; rules in `docs/ASSESSMENT.md` §38). Another address closes it.
- The arrangement of Home and of the menu is stored on the device only (`src/settings/layout.ts`, key `algevia:v2:layout`);
  a stored value that is damaged or incomplete is completed, never trusted. The parts of Home: `docs/ASSESSMENT.md` §37.

## How a page opens (Release AA, D-90)

- `src/ui/arrive.ts`: a link opens its page at the top, with its name in the title of the tab and the focus on its heading, so that a screen reader says
  where the reader is. "Back" and "Forward" return to the place that was left, also when the content arrives later. A choice on a page (a tab, a filter, a
  view) is not another page.
- `public/first.js` sets language, direction and theme before the first picture, so that no page starts light or from the other side.
- A page loads what it draws: names of categories from `engines/catalog.ts`, titles from `ui/learn/names.tsx`, formulas from `ui/math.tsx`, exercise generators
  through `engines/load.ts` when an exercise is made. Home needs neither KaTeX nor a generator.
- `src/ui/mathRead.ts` puts MathML beside every formula, out of sight, for screen readers. It does so when the browser is idle; the drawing is hidden from them.

## Focus mode and keyboard (Release Z, G05, G08)

- Focus mode (`src/ui/focus.ts`) hides the header, the menu and the breadcrumbs (`nav-part`); the page, its controls and one button to leave stay.
  The button stands on a line of its own above the content and covers nothing. The mode lives in the memory of the tab, so a reload never starts in it. Escape leaves it unless something nearer uses the key.
- Shortcuts stand in one list, `src/ui/shortcuts.ts`. A page says with `useShortcuts` what a key does while it is open; the help (`?`) and the tests
  read the same list. A new key goes into that list, never into a listener of its own.
- Single keys do nothing in fields, in elements marked `data-keys` (puzzle boards and everything else with keys of its own) and under a dialog. An
  Arabic keyboard counts by the place of the key. No key of the browser is taken over except Ctrl+K and, only while a batch is shown one exercise at a
  time, Alt+← and Alt+→ (previous and next exercise, as before; everywhere else they stay the browser's back and forward). Settings turn all of them off.

## Two directions in one line

- Formulas, code and identifiers run from the left in both languages. A name of the other direction inside a sentence is isolated (`<bdi>`), so that
  numbers and signs beside it keep their place.
- The browser takes the direction of an isolated name from its first letter. For an Arabic name that begins with a Latin word or an identifier
  ("SQL المتقدم", "C24 · الإحصاء الوصفي") that is the wrong one: such names get `dir={dirOf(lang, text)}` (`src/ui/i18n.ts`).

## Printed pages

Three page designs, of which a stored workbook keeps its own: rule 6 of `docs/PDF_GENERATION_POLICY.md`.

## Rules, checked by `app/frontend/tests/unit/design-tokens.test.ts`

- Text pairs reach 4.5:1 and controls and graph marks 3:1 in both themes, computed from the tokens.
- Pages use tokens, never a fixed palette colour or hex value. One exception: the preview frame of a printed page is white.

## Evidence

`tests/visual/pages.visual.ts` opens all pages in six combinations of language, theme and width and records sideways
overflow, the contrast of every visible text, console errors and the time to the first heading. A planted defect proves
that the measurements notice one. Output: a git-ignored folder under `reports/local/visual/`; `scripts/compare-visual.ts`
compares two runs. Before and after Release S: `reports/visual/release-s/`; version 3.5.1 beside 4.0.0: `reports/visual/release-aa/`.
