---
name: algevia-visualization
description: >-
  Builds and checks Algevia's interactive laboratories (linear algebra, calculus, statistics, probability,
  algorithms, data structures, databases, SQL, digital logic, operating systems, networks, optimisation,
  automata, numerical methods, regular expressions), utility tools (calculators, converters, truth tables,
  sets, subnets, encoding, LaTeX, integration, complexity), graphs, charts and concept maps. Use for any change
  to app/frontend/src/viz, app/frontend/src/sandbox or their pages, for a new laboratory, calculator,
  simulation or chart, for safe parsing of learner input and resource limits, and when a plotted, simulated or
  calculated result looks wrong.
---

# Algevia laboratories, tools and visualisation

## Purpose

Let the learner change something and see a correct consequence at once: safe input, bounded work, and an honest
statement of what is exact, approximate or simplified.

## When to use

- A new or changed laboratory, calculator, simulation, plot, diagram, step player or concept map.
- A parser for something a learner types, or a limit on what it may cost to compute.
- "This graph is wrong", "the calculator says 0.30000000000000004", "the page freezes".

Not for: page layout and tokens (`algevia-ux`), exercise engines (`math-integrity`), lesson text around the tool
(`algevia-lesson-authoring`), where files are cached (`offline-architecture`).

## Inputs

- What exists already: `app/frontend/src/viz/` (expression parser, numerics, distributions, circuits, vectors, discrete
  models), `app/frontend/src/ui/viz/`, `app/frontend/src/ui/pages/VizPage.tsx`, `app/frontend/src/sandbox/`, `app/frontend/src/core/` and the
  category engines. Search there first.
- D-67, D-73, D-78 and D-79 in `docs/DECISION_LOG.md`; rows B01–B15 and E01–E12 of `docs/ALGEVIA_4_REQUIREMENTS.md`.
- The lesson and exercise categories the tool belongs to.

## Constraints

1. **One computation, many views.** A laboratory, a calculator, a tutor and an exercise that need the same result call
   the same pure module. Extend it; never write a second implementation for a second page.
2. **No code from input.** No `eval`, `Function`, dynamic import or HTML from what is typed. Input goes through a bounded
   whitelist parser (`viz/expr.ts`, `core/expr.ts`, or a new one with stated grammar, length, depth and node limits).
3. **Exact where possible, marked where not.** Rational and surd results use `core/`; a decimal approximation shows "≈"
   and its method; a sampled or simulated result says how many samples and which seed.
4. **Bounded work.** Every loop over user input has a limit that is shown when reached. Anything longer than about
   50 ms runs in a worker that can be stopped.
5. **Regular expressions** typed by the learner never reach the browser's `RegExp`: use an own matcher that simulates
   the automaton, linear in the text.
6. **SQL** stays in the D-73 sandbox: fresh in-memory database, synthetic tables, one read-only statement, row and time
   limits, never D1.
7. **Networks, operating systems, security:** simulations only; no packet, scan, process or request leaves the page.
8. **Complexity analysis** covers declared structures (nested loops, recurrences, known algorithms) by documented rules
   and answers "not covered" otherwise. It never pretends to analyse arbitrary programs.
9. **LaTeX input** is rendered with the app's KaTeX options; `trust` and the size and expansion limits stay as they are.
10. **Every laboratory has** an objective, short instructions, editable parameters with sensible defaults, presets, reset,
    immediate feedback, steps where there is a procedure, links to lessons and exercises, and keyboard control.
11. **Charts:** a text or table alternative, colours from tokens, no meaning by colour alone, axis labels and units.

## Workflow

1. Name the one idea the learner should discover, and the parameter that shows it.
2. Find the existing module or engine; write down what is missing.
3. Write the pure module with its limits and unit tests: known results, edge cases, hostile input. Compare with an
   independent source of truth: the exercise engine, SymPy values, brute force, or an identity.
4. Build the view as a lazy chunk in the shared page frame; presets first, free input second.
5. State exactness, assumptions and simplifications next to the result, in both languages.
6. Register it for navigation, lessons and search; add the row's evidence to the matrix.

## Validation

- `cd app/frontend && npx vitest run tests/unit/viz.test.ts tests/unit/viz-dist.test.ts tests/unit/viz-vec3.test.ts tests/unit/viz-circuit.test.ts` plus the new module's tests.
- Hostile input: empty, 10,000 characters, deep nesting, division by zero, huge numbers, right-to-left text.
- Browser: `npx playwright test app.spec.ts -g "visuali"` after a build; keyboard only; 360 px; both languages; offline.
- `node scripts/check-budgets.ts`: a tool never enlarges the first load.

## Output

The idea it teaches, the module used or added with its limits, the comparison that shows it is right, what is exact or
approximate, presets, and languages, widths and input methods checked.

## Failure conditions

- Two pages give different results for the same input, or a tool contradicts the exercise engine.
- An approximation shown as exact, a wrong domain drawn as a line, a pole joined.
- Input that freezes the page, or a limit that cuts silently.
- A new dependency for something a small module can do, or one that evaluates code.
- A picture without a text alternative, or a control that needs a pointer.

## Examples

- **Right:** "Scheduling simulator" → reuse the scheduling engine of category CS06, draw its timeline, step through it,
  compare with the engine for random jobs in a property test.
- **Right:** "Truth-table generator" (E07) → give the existing table its own entry and an export; no new parser.
- **Wrong:** `new RegExp(userPattern)` with a timeout; it cannot be interrupted on the main thread.
- **Wrong:** a numerical integral displayed as `= 0.3333` instead of `≈`, or an animation without steps or pause.
