# Laboratories and tools

Algevia 4.0 Release W, decision D-86, requirements B01–B15 (laboratories) and E01–E12 (tools). A laboratory lets the
learner change something and see what follows, step by step. A tool computes something for the learner's own values. Both use
the same frame and the same calculations as the exercises.

## Parts

| Part | File | What it does |
|---|---|---|
| Registry | `src/labs/registry.ts` | Every entry: permanent id, requirement, title and goal in both languages, lessons, exercise categories, related entries. Lists, search, lessons and exercise pages read it. |
| Page | `src/ui/pages/LabsPage.tsx` | `#/labs?l=<id>&p=<view>` and `#/tools?l=<id>&p=<view>`: list, or one entry in the common frame |
| Entry | `src/ui/labs/items/<id>.tsx` | Its views (`Panel[]`): instructions, exactness, examples, component. Loaded when it is opened. |
| Shared parts | `src/ui/labs/kit.tsx` | Checked input fields, matrix input, step player, tables, cells, results with their exactness, copying |
| Input | `src/labs/read.ts` | Bounded readers for numbers and lists; also digits typed with an Arabic keyboard |
| Calculation | `src/labs/*.ts` | Pure modules without React. They call `src/core/`, `src/engines/` and `src/viz/`; nothing is computed twice in different ways. |

`#/viz` (Graphing & Visualisation) keeps its page and all its addresses. Its tools are separate components
(`src/ui/viz/*Tool.tsx`), and the laboratories show the same components as views.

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
