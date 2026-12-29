---
name: algevia-puzzle-integrity
description: >-
  Guards the correctness and identity of Algevia's puzzles: rules, seeded generators, independent checkers,
  uniqueness proofs, difficulty levels, generator versions and reproducibility, hints, custom puzzles, the daily
  pack, and new types such as chess, cryptograms, anagrams, arithmetic crosswords and mental arithmetic. Use for
  any change to app/frontend/src/engines/puzzles or app/frontend/src/engines/logic, for a new puzzle type,
  level, hint or editor, for the boards and strategy steps shown in tutorials, and when a puzzle is reported as
  unsolvable, ambiguous, repeated, mislabelled or different from a saved one.
---

# Algevia puzzle integrity (engines, uniqueness, identity)

## Purpose

Every puzzle obeys its rules, has the solution it claims, and can be rebuilt exactly from its identity years later.

## When to use

- Engine, checker, solver, level or identity changes; a new puzzle type; an editor; the daily pack.
- Hints and strategy explanations: a hint is a claim about the puzzle and must be sound.
- "Two solutions", "impossible", "my saved puzzle looks different", "the same puzzle again".

Not for: results, timers and resume rules (`algevia-learning`), printing (`algevia-pdf`), sending puzzle state to the
Worker (`algevia-sync`).

## Inputs

- The engine and its header comment (rules, uniqueness method), `app/frontend/src/engines/logic/common.ts` (kinds, base
  fields, printable kinds), `app/frontend/src/learning/puzzleplay.ts` (`checkPlay`).
- `docs/SUDOKU_SPECIFICATION.md`, `docs/CROSSWORD_SPECIFICATION.md`, `docs/ASSESSMENT.md` §7, §22 and §33–§36,
  `docs/PUZZLE_POLICY.md` (proof and capability of every type), D-68, D-74, D-80, D-88.
- For 4.0 work, rows F01–F10 of `docs/ALGEVIA_4_REQUIREMENTS.md`.

## Constraints

1. **Identity.** `id`, seed, level, `generatorVersion` and fingerprint determine the puzzle. Output that changes for an
   existing seed needs a new generator version, and the old path stays for stored puzzles and workbooks.
2. **Independent checker.** The checker reads the rules, not the stored solution. A solution is accepted by the checker,
   never by comparing it with the generator's.
3. **Uniqueness is proved where it is promised** by an exhaustive count that stops at two, or by two independent solvers
   (Sudoku). Where several answers are valid (anagrams, word paths, some number paths), every valid one is accepted. A
   type whose uniqueness holds only within declared rules says so.
4. **Seeded and bounded.** No `Math.random` or clock in a generator. Every search has a limit and a reported failure,
   and runs in the worker if it can take longer than a frame.
5. **Levels mean something** measurable (technique needed, size, givens), not only fewer clues.
6. **Hints are sound and staged:** where to look, why, then the value. Each stage counts as assistance. A solver that
   cannot explain a step offers no explanation instead of a guess.
7. **Original content.** No newspaper, book, app or game-database puzzle, layout or artwork. Word lists, texts and chess
   positions are original or carry a recorded licence.
8. The existing types, their results and saved games keep working unchanged; a new game is a new kind or mode, never
   a reinterpretation of an old puzzle.
9. **A new kind** is registered in `LogicKind` or `PUZZLE_KINDS` and in the Worker's `PUZZLE_ACTIVITIES`; the Worker is
   deployed before the app release that uses it.
10. **Custom puzzles** are validated by the same checker and solver, marked as custom, stored locally, and never counted
    as published or generated content. A type without a sound validator gets no editor.

Type-specific rules for the 4.0 types and tools: [references/new-types.md](references/new-types.md).

## Workflow

1. Write the rules in one paragraph, the solution concept (unique, any valid, best) and the difficulty measure.
2. Build the checker first, with hand-made valid and invalid boards; then the solver; then the generator on top.
3. Define identity: id prefix, version string `<kind>@1.0.0`, fingerprint over the content that matters.
4. Test: every level, at least 50 seeds, checker and uniqueness on each; mutate a solution and expect rejection; same
   seed gives the same puzzle; time limit holds.
5. Add the kind to `puzzle-reproducibility.test.ts` (fixture written on purpose with
   `node tests/unit/support/puzzle-golden.ts --write` in `app/frontend`).
6. Add play, resume state with `checkPlay`, staged hints, History and Performance through `algevia-learning`; strings
   through `algevia-ux`; print through `algevia-pdf` only if paper suits it.
7. For generators with failure risk, measure a support table over all options (as for Hidden Password) and offer only
   supported ones.

## Validation

```
cd app/frontend
npx vitest run tests/unit/puzzles.test.ts tests/unit/logic.test.ts tests/unit/logic-l.test.ts tests/unit/wordsearch.test.ts tests/unit/wordsearch-password.test.ts tests/unit/puzzle-reproducibility.test.ts tests/unit/puzzle-sessions.test.ts
npx vitest run tests/unit/chess tests/unit/words-numbers tests/unit/hints tests/unit/sudoku-steps tests/unit/pack tests/unit/custom tests/unit/puzzle-policy     # types and tools of D-88
npx playwright test app.spec.ts puzzles.spec.ts -g "puzzle" --fully-parallel --workers=4     # needs `npx vite build`
```

Chess (root): `runtime\python312\python.exe -I -B scripts/verify/chess_puzzles.py --jobs 4`.

`node .claude/skills/regression-gate/scripts/project-facts.mjs --check` (root) confirms that the app and the Worker know
the same kinds.

## Output

Rules and solution concept, checker and uniqueness method, seeds and levels tested with failures and times, generator
version and whether any existing seed changed, capability row (play, resume, hints, print, edit), content origin.

## Failure conditions

- A puzzle with two solutions in a type that promises one, or with none.
- `puzzle-reproducibility.test.ts` fails: never rewrite the fixture to pass; decide on a new version first.
- A hint that is false for the board, or a strategy example that a simpler technique already solves.
- An endless or unbounded search, or generation that blocks the page.
- A checker that compares with the stored solution; a kind the Worker does not know.
- Content whose origin cannot be shown.

## Examples

- **Right:** "This Kakuro has two answers" → rebuild from its id, count solutions with the solver, add the seed as a
  failing test, fix, new generator version.
- **Right:** X-Wing tutorial board → the solver confirms that no simpler technique makes progress there, and that each
  elimination agrees with the solution.
- **Wrong:** accepting only the dictionary word `LISTEN` for an anagram that `SILENT` also solves.
- **Wrong:** changing the random order in a generator "for variety" without a version.
