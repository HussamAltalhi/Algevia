# Laboratories and tools

Algevia 4.0, decisions D-86 and D-90, requirements B01–B15 (laboratories) and E01–E12 (tools). A laboratory lets the
learner change something and see what follows, step by step. A tool computes something for the learner's own values. Both use
the same frame and the same calculations as the exercises.

## Parts

| Part | File | What it does |
|---|---|---|
| Registry | `src/labs/registry.ts` | Every entry: permanent id, requirement, title and goal in both languages, lessons, exercise categories, related entries. `eigenvalues@plane` in a list says which view this lesson or category opens. Lists, search, lessons and exercise pages read it. |
| Views | `src/labs/views.ts` | The names of all views, so that the search and the links of notes need not load a laboratory. A test compares them with the code. |
| Page | `src/ui/pages/LabsPage.tsx` | `#/labs?l=<id>&p=<view>&x=<example>` and `#/tools?…`: list, or one entry in the common frame |
| Entry | `src/ui/labs/items/<id>.tsx` | Its views (`Panel[]`): instructions, exactness, examples, component. Loaded when it is opened. |
| Shared parts | `src/ui/labs/kit.tsx` | Checked input fields, matrix input, step player, tables, cells, results with their exactness, copying. `Field` and `Inline` keep sizes, dates and labels such as `f(x) =` in order in Arabic. |
| Drawings | `src/ui/viz/*` | One component per kind of drawing. `drawn.ts` tells a drawing the width it gets, so that its letters never fall below 9.5 px, and lets a finger move the page over it. |
| Input | `src/labs/read.ts` | Bounded readers for numbers and lists; also digits typed with an Arabic keyboard |
| Calculation | `src/labs/*.ts` | Pure modules without React. They call `src/core/`, `src/engines/` and `src/viz/`; nothing is computed twice in different ways. |

**Graphing & Visualisation** (`#/viz`, D-67) is the laboratory `functions` in the same frame, followed by links to the other drawings. The
drawings it once held as tabs are views of their laboratories; an address of before, such as `#/viz?t=linear`, leads there.

**Addresses are permanent.** Identifiers of entries and views never change. `x` is the place of an example in its view: new examples
are added at the end, and none is moved or removed, because notes and links name them.

## Rules

1. **Frame.** Goal, instructions, at least one example, Reset, exactness, and links to lessons and exercises come from the
   frame. A view starts from an example; another example or Reset mounts it again from the beginning.
2. **Exactness is stated.** `=` for exact values, `≈` for rounded ones, `~` for simulated ones with number of samples and
   seed. The line under each view names simplifications. A rounded value shows only digits its error bound supports; without
   a proved bound the view says "no guarantee".
3. **No code from input.** Own bounded parsers only. Regular expressions typed by the learner never reach the browser's
   `RegExp`. SQL runs only in the isolated sandbox of D-73. LaTeX uses the application's KaTeX options, and no formula
   anywhere may define macros (`macroIn` in `src/core/tex.ts`).
4. **Limits are visible.** An input over a limit gets a message at its field, and the old result disappears.
5. **Simulation only.** Networks, operating systems and machines are models; nothing leaves the page.
6. **Steps.** The learner sets the pace: buttons, slider, arrow keys, or play and pause. Nothing starts by itself.
7. **Accessible.** Every control works by keyboard, every drawing has a text or table, colour never carries meaning alone.

## Adding an entry

Add it to `registry.ts`, write the pure module with tests against an independent source, write `items/<id>.tsx`, and add the
lessons and categories it belongs to. `tests/unit/labs.test.ts` fails when an entry has no code, a text is missing in one
language or a link leads nowhere; `tests/e2e/labs.spec.ts` opens every view with every example in both languages.
