# Claude Code Skills — catalogue (Engineering Skills 2.0, D-81)

Project skills live in `.claude/skills/<name>/SKILL.md` and are loaded automatically by Claude Code in this
repository. Each one holds a repeatable procedure so that `CLAUDE.md` can stay short. There are 16 project skills.

Validate them after any edit (both run in the regression gate and in CI):

```
node .claude/skills/regression-gate/scripts/lint-skills.mjs      # structure, sections, paths, commands, catalogue
node .claude/skills/regression-gate/scripts/test-skills.mjs      # realistic scenarios and seeded defects
```

| Skill | Owns | Invocation | Executable checks |
|---|---|---|---|
| `algevia-curriculum` | Structure of the learning content: domains, subjects, topics, concept graph, prerequisites, paths, coverage, identifiers | automatic, `/algevia-curriculum` | `validate-content.ts --coverage`, `learn-content.test.ts` |
| `algevia-lesson-authoring` | Lesson text, examples, knowledge checks, glossary, formulas, tutorials; both languages; terminology; provenance | automatic, `/algevia-lesson-authoring` | `validate-content.ts` |
| `algevia-content-verification` | Whether educational examples, calculations, programs and sources are right | automatic, `/algevia-content-verification` | `verify_lessons.py`, `test_verify_lessons.py` |
| `algevia-visualization` | Laboratories, tools, plots, simulations, concept maps: safe input, limits, exact or approximate | automatic, `/algevia-visualization` | `viz*.test.ts` |
| `algevia-puzzle-integrity` | Puzzle rules, checkers, uniqueness, levels, versions, identity, hints, editors | automatic, `/algevia-puzzle-integrity` | puzzle unit tests, `puzzle-reproducibility.test.ts` |
| `algevia-learning` | Evidence, scoring, Mistake Bank, schedules, mastery, tests, plans, goals, reports, resume, workspace | automatic, `/algevia-learning` | learning unit tests |
| `algevia-ux` | Design System 2.0, RTL, fonts, KaTeX readability, themes, navigation, accessibility | automatic, `/algevia-ux` | `math-layout.spec.ts`, visual evidence tool |
| `math-integrity` | Published exercises: generators, verifiers, steps, answers, quotas, datasets | automatic, `/math-integrity` | `corpus-inventory.mjs`, SymPy and step verifiers |
| `offline-architecture` | Static app, database-free content, service worker, caches, downloads, storage, size budgets | automatic, `/offline-architecture` | `check-budgets.ts`, `audit-public.ts`, `offline.spec.ts` |
| `algevia-pdf` | Puzzle-only PDF workbooks, answer keys, templates, dictionaries | automatic, `/algevia-pdf` | `pdf-logic.test.ts`, `dictionaries.test.ts` |
| `algevia-sync` | Opt-in IndexedDB store, outbox, conflicts, consent per category, cross-device puzzle resume | automatic, `/algevia-sync` | sync unit and cloud browser tests |
| `algevia-d1` | Private D1 schema, forward-only migrations, SQL, row budgets | automatic, `/algevia-d1` | Worker tests on local D1 |
| `algevia-cloud` | Worker API, owner sign-in, CORS and CSP, secrets, operations | automatic, `/algevia-cloud` | `npm run check` in `cloud/worker` |
| `algevia-audit` | Read-only assessment of the project or a programme | automatic, `/algevia-audit [full\|requirements\|architecture\|security\|<area>]` | `check-requirements.mjs`, `project-facts.mjs` |
| `regression-gate` | Which checks a change needs, running them, PASS or FAIL | automatic before commits, `/regression-gate` | `affected-checks.mjs`, `lint-skills.mjs`, `test-skills.mjs` |
| `pages-release` | Release, live verification, rollback | **owner only**: `/pages-release [check\|release\|verify\|rollback]` (`disable-model-invocation: true`) | `verify-deployment.mjs`, `live-offline-check.mjs` |

## Standard form

Every `SKILL.md` has these sections, in this order: Purpose, When to use, Inputs, Constraints, Workflow, Validation,
Output, Failure conditions, Examples (at least one **Right** and one **Wrong** execution). "When to use" also names the
neighbouring skill for what does not belong here. Long background goes into `references/`. Numbers that change (test
counts, totals) are not written into skills; `project-facts.mjs` prints them, and `project-facts.mjs --check` fails when
a stated number is no longer true, in the skills and in the documents that describe the present state (since D-90 also lessons, paths, terms, formulas,
examples, laboratories, tools and routes).

## Who owns what (where two skills meet)

| Question | Skill |
|---|---|
| Is this published exercise right? / Is this lesson example right? | `math-integrity` / `algevia-content-verification` |
| What comes before this lesson? / How is it explained? | `algevia-curriculum` / `algevia-lesson-authoring` |
| Is the puzzle valid? / How is its result or saved game treated? / How is it printed? | `algevia-puzzle-integrity` / `algevia-learning` / `algevia-pdf` |
| Is the plotted value right? / Is the chart readable, in tokens, in both directions? | `algevia-visualization` / `algevia-ux` |
| Where is it stored and does it work offline? / Does it travel to another device? | `offline-architecture` / `algevia-sync` |
| Interface label / educational text | `algevia-ux` / `algevia-lesson-authoring` |

## Audit of Release R (2026-12-27)

All 11 existing skills were kept. Each was compared with the source, the decision log and its neighbours:

| Skill | Found | Changed |
|---|---|---|
| all | no common form; most lacked activation limits, failure conditions or wrong-execution examples | standard sections, enforced by lint |
| `pages-release` | live check asked for 61,500 and 9,000 exercises (totals of two programmes ago); no pull-request procedure although every release uses one | numbers come from the facts script; merge-with-approval procedure and offline check added; still owner-only |
| `algevia-audit` | engine and puzzle counts outdated; only the 3.0 requirements named | counts from the facts script; 4.0 matrix |
| `algevia-pdf` | outdated number of logic puzzles, "Sudoku/crossword only" in the output rule | number and scope text corrected |
| `regression-gate` | outdated PDF wording; checks ran one after another | invariants completed; parallel lanes; content, budgets, facts, matrix and skill checks added |
| `algevia-learning` | owned puzzle correctness only by habit; no rule for reading as evidence | puzzle correctness moved to its own skill; evidence rules for lessons, cards and recommendations |
| `algevia-ux` | fixed defects listed beside open ones; no design-system rules | Design System 2.0 rules; one open defect left (AUD-011) |
| `offline-architecture` | no size limits | budgets and rules for content packs |
| `algevia-sync`, `algevia-d1`, `algevia-cloud` | implementation inventories inside the purpose; rule numbers out of order in `algevia-cloud` | inventories moved to `references/`; design rules for cross-device puzzle resume |
| `math-integrity` | long background in the procedure | moved to `references/`; frozen-datasets rule |

New skills were created only for a responsibility that is distinct and repeats:

| Candidate | Decision |
|---|---|
| `algevia-curriculum` | created: the graph is designed and checked before any text exists |
| `algevia-lesson-authoring` | created |
| `algevia-content-verification` | created: the author of an example must not be its verification |
| `algevia-puzzle-integrity` | created: rules were scattered over three skills |
| `algevia-visualization` | created: safe input, limits and exactness repeat in every laboratory and tool |
| `algevia-instructional-design` | merged: sequencing into `algevia-curriculum`, lesson design into `algevia-lesson-authoring` |
| `algevia-bilingual-content` | merged into `algevia-lesson-authoring` (terminology reference); interface strings stay with `algevia-ux` |
| `algevia-cs-education` | merged: text into `algevia-lesson-authoring`, programs into `algevia-content-verification`, exercises stay with `math-integrity` |

### Tests of the skills (2026-12-27)

- **Choice:** a fresh reader saw only the 16 descriptions and 25 realistic requests
  (`.claude/skills/regression-gate/scripts/skill-scenarios.json`) and chose the expected skill for all 25. Six borders
  the reader called unclear were then stated in the descriptions.
- **Execution:** a fresh agent wrote a bilingual lesson ("Precision and recall") with the three content skills alone, then
  planted 29 mistakes. The lesson passed on the fourth run. The trial exposed gaps, now closed: the shown problem was not
  compared with the checked data; only the first value of a list answer was tested; the conclusion of a program example
  was not compared with its output; inline calculations were not read; intermediate values could not be checked; schema
  errors came one at a time without a hint. The full list is in `docs/CONTENT_ERROR_TRIAL.md` and is repeated by
  `tests/python/test_planted_errors.py`. Of the 29 mistakes, 24 are now reported; the other five (a number written as a
  word, a wrong number in a sentence, two wrong symbolic formulas, a reversed Arabic definition) need a reader, which the
  specification and the verification skill say.
- **Seeded defects:** `test-skills.mjs` breaks copies of the skills, the facts and the matrix in 17 ways; each is refused.

## Earlier design choices

- **Merged:** the proposed `exercise-catalog` skill is part of `math-integrity` — targets, quotas, uniqueness and
  coverage are checked by the same corpus pipeline and the same inventory script.
- **Not duplicated:** diff-level code review and security review use Claude Code's built-in `/code-review` and
  `/security-review`; `algevia-audit` covers project-level assessment only.
- **Owner-only:** `pages-release` deploys publicly, so Claude never starts it on its own.
- **Cloud track (O-09, CL-001):** the six proposed cloud skills became three. Authentication and operations are part
  of `algevia-cloud` (one small single-owner surface, same files and reviewers); `algevia-d1` is separate because
  schema and migration mistakes are the hardest to undo; `algevia-sync` is separate because it runs in the browser
  next to the offline guarantees. A learning-analytics skill was deferred until there was code to guard; it exists
  since Algevia 3.0 Release A as `algevia-learning` (D-63).
- **Algevia 3.0 (D-63):** no new skill was needed for Releases D–H. Computer Science exercises follow the same
  corpus pipeline and verifiers as mathematics (`math-integrity`: `src/engines/cs`, `build-ext.ts --dataset cs`,
  `steps_cs.py`); Graphing & Visualisation and the grouped navigation are UI work under `algevia-ux` (the parser's
  no-eval rule is restated in `docs/ARCHITECTURE.md`); the logic puzzles' play and results sit under
  `algevia-learning` and their PDFs under `algevia-pdf`.
- **Algevia 3.5 (D-76):** no new skill. CS 1.2.0 (Release P, D-78) sits under `math-integrity` (`src/engines/cs/p`,
  `build-ext.ts --dataset cs12`, one checker module per category in `scripts/verify/cs12/`); the SQL lab under
  `offline-architecture` (the D-73 sandbox, now with `src/sandbox/run.ts`) and `algevia-learning` (assessment of the
  new answer formats); the answer widgets and diagrams under `algevia-ux`.
- **Scripts over prose:** checks that must give the same answer every time (corpus invariants, check selection,
  skill/workflow lint, live-site smoke test) are scripts; skills describe judgement and procedure.

## Examples

- "I changed the cofactor generator — is everything still correct?" → `math-integrity`, then `regression-gate`.
- "Write the lesson on Bayes' theorem" → `algevia-curriculum` (place, concepts), `algevia-lesson-authoring`,
  `algevia-content-verification`.
- "This Kakuro has two solutions" → `algevia-puzzle-integrity`.
- "Add a CPU scheduling simulator" → `algevia-visualization`, then `algevia-ux`.
- "The Arabic batch view cuts off the augmented matrix on my tablet" → `algevia-ux`.
- "Continue my unfinished Sudoku on my phone" → `algevia-sync` with `algevia-learning`, `algevia-d1`.
- "Add an endpoint that lists my weak categories" → `algevia-cloud` (prefer computing it in the browser).
- "Add PDF export for determinants" → `algevia-pdf` (out of scope without a new owner requirement).
- `/pages-release check` → readiness table; `/pages-release release` → push after the owner confirms.
