# Algevia · ألجيفيا

**Generate · Solve · Practice · Master** — a bilingual (Arabic/English), offline-first personal learning academy for
mathematics, computer science, data, artificial intelligence, research, professional technology and puzzles (app version 4.0.0).
A static web app on GitHub Pages, usable without an account; an optional private cloud layer (one owner, free tier)
synchronises personal records. Open-source stack, zero running cost.

**Live site:** https://hussamaltalhi.github.io/Algevia/

## What it does

**Learn.** 163 bilingual lessons in seven domains, written for Algevia: every exercise category and every puzzle type has one.
A lesson leads from a question to theory, definitions, worked examples that open step by step, common mistakes, knowledge
checks, and the exercises and laboratories that belong to it. Around the lessons: 31 learning paths, a formula library (116 formulas), a
glossary (495 terms), flashcards, study guides, a concept map (259 concepts) and a step-by-step tutor. The answers of examples are
recomputed by an independent check wherever they can be calculated. Rules:
[`docs/EDUCATIONAL_CONTENT_SPEC.md`](docs/EDUCATIONAL_CONTENT_SPEC.md) · contents: [`docs/CURRICULUM.md`](docs/CURRICULUM.md).

**Practise.** 129,000 verified exercises, each with an exact answer and worked steps, plus seeded generation in the browser with
options for subcategory, answer range, signs, matrix size and more. Lessons are never counted as exercises.

| Dataset | Exercises | Content |
|---|---|---|
| mathematics 2.1.0 | 51,000 | determinants, Cramer's rule, linear systems and equations, Gauss-Jordan, Gaussian elimination, Gauss-Seidel, matrix polynomials and equations, cofactors, triple products (15 categories) |
| mathematics 3.0.0 | 10,500 | number bases, modular arithmetic, GCD/LCM, combinatorics, eigenvalues, inclusion–exclusion |
| mathematics 3.1.0 | 6,000 | quadratic equations, complex numbers, probability |
| mathematics 3.2.0 | 32,500 | statistics, exponents and logarithms, sequences, calculus, trigonometry, optimisation, numerical methods, logic, Boolean algebra, sets, graphs, linear algebra ([`docs/MATH_DATASET_32.md`](docs/MATH_DATASET_32.md)) |
| Computer Science 1.0.0, 1.1.0, 1.2.0 | 29,000 | 29 categories from binary arithmetic and SQL to automata, networks, cryptographic mathematics and software testing ([`docs/CS_DATASET_12.md`](docs/CS_DATASET_12.md)); never counted as mathematics |

Every answer is checked twice, by an independent TypeScript verifier and in Python (SymPy or a second method), and every worked
step is derived again. Answers may be fractions, roots, complex numbers, sets, choices, tables or a query result, and are compared
exactly ([`docs/ANSWER_FORMS.md`](docs/ANSWER_FORMS.md)).

**Experiment.** 16 laboratories (functions, linear algebra, calculus, statistics, probability, algorithms, data structures, database design, SQL,
digital logic, operating systems, networks, optimisation, automata, numerical methods, regular expressions) and 12 tools, from an
exact scientific calculator to a subnet calculator. Steps, examples and limits are shown; results are marked exact, rounded or
simulated. SQL runs in a throw-away in-memory database on the device; nothing else that is typed is run as code
([`docs/LABORATORIES.md`](docs/LABORATORIES.md)).

**Assess and plan.** Practice with hints, timed and untimed tests, an exam simulator with sections and breaks, a diagnostic, a study plan from
goals and free time, a Mistake Bank with spaced repetition, Smart Practice, revision sessions, performance by concept, reports and
achievements. Every figure comes from recorded results by a written rule, and reading never counts as mastery
([`docs/ASSESSMENT.md`](docs/ASSESSMENT.md)).

**Puzzles.** 22 puzzle types: Sudoku (uniqueness proven by two solvers), crosswords, word search with a hidden password, and nineteen logic
puzzles from sum grids to original chess problems, cryptograms and mental arithmetic. Staged hints, a daily pack, a puzzle editor, and every unfinished puzzle goes on where
it was left ([`docs/PUZZLE_POLICY.md`](docs/PUZZLE_POLICY.md)). The Workbook Builder prints 19 printable types as PDF, with answer keys, templates and
exact rebuild. PDF is offered for puzzles only.

**My Workspace.** Notes with formatting, formulas, tags and links to what they are about; bookmarks, collections, favourites and goals; one search in
Arabic and English over everything, on the device; focus mode, keyboard shortcuts, a Home whose parts can be arranged, and a
feedback notebook that never leaves the device.

**Languages and type.** Arabic (right to left) and English, light and dark, with independent Arabic, English, code and mathematics settings; Aref Ruqaa,
Aref Ruqaa Ink and Baloo Bhaijaan 2 included. Every font is self-hosted.

**Offline and private.** The app works offline after the first visit; lessons, exercises and print fonts are downloaded one by one, only on request
([`docs/OFFLINE_OPERATION.md`](docs/OFFLINE_OPERATION.md)). Results stay in the browser. An optional sync for the owner (Cloudflare Worker and D1,
Free plan, GitHub sign-in) has a separate consent for favourites and settings, results, workspace, lesson progress and unfinished
puzzles; it is off by default, credentials stay in memory, and exercises and lessons never enter the database
([`docs/cloud/`](docs/cloud/)).

## Quick start

```bash
cd app/frontend
npm ci
npx vite                 # http://localhost:5173/
```
Windows helper scripts: `scripts\windows\Setup-Algevia.ps1`, `Start-Algevia.cmd`, `Run-Tests.ps1` (and others in
`scripts/windows/`). Full instructions: [`docs/INSTALLATION_GUIDE.md`](docs/INSTALLATION_GUIDE.md) ·
user guide (Arabic and English): [`docs/USER_GUIDE.md`](docs/USER_GUIDE.md).

## Tests and builds

From `app/frontend`:

| Command | What it checks |
|---|---|
| `npx tsc --noEmit -p .` | type check |
| `npx eslint .` | lint (ESLint) |
| `npx prettier --check .` | format check (Prettier); `npx prettier --write .` formats |
| `npx vitest run` | unit, property (fast-check) and data-integrity tests |
| `node scripts/validate-data.ts` | every published data file against its JSON Schema (`schemas/`) |
| `npx vite build` | production build (relative base); `ALGEVIA_BASE=/Algevia/` for GitHub Pages |
| `npx playwright test app.spec.ts offline.spec.ts math-layout.spec.ts robustness.spec.ts practice-mixed.spec.ts design-system.spec.ts workbook-design.spec.ts learn.spec.ts labs.spec.ts personal.spec.ts puzzles.spec.ts academy.spec.ts` | end-to-end tests in a real browser, both languages (what each file covers: [`docs/TESTING_GUIDE.md`](docs/TESTING_GUIDE.md)) — needs a build |
| `node scripts/audit-public.ts` | public artifact allow-list audit of `dist/` |
| `node scripts/check-budgets.ts` | size limits of the build (`budgets.json`) |
| `node scripts/validate-content.ts --coverage` | educational content: structure, links, prerequisites, both languages, a lesson for every category and puzzle type |
| `node scripts/build-learn.ts --check` | the published lessons and `docs/CURRICULUM.md` equal their source |
| `node scripts/license-report.mjs` | dependency licence check |
| `npx playwright test --config tests/cloud/cloud.config.ts` | cloud E2E tests (sign-in with a mock Worker; sync with the real Worker on local D1) |
| `cd cloud/worker && npm run check` | Worker typecheck, format, tests on local D1, hygiene, licences |

From the repository root: `python -I scripts/verify/verify_corpus_sympy.py` (SymPy verification of all 51,000
exercises of dataset 2.1.0; add `--root mathematics-ext/manifest.json` for the 10,500 of dataset 3.0.0, `--root mathematics-31/manifest.json` and `--root mathematics-32/manifest.json` for 3.1.0 and 3.2.0, `--root cs/manifest.json` for the 9,000 Computer Science exercises of 1.0.0, `--root cs-11/manifest.json` for the 7,000 of 1.1.0 and `--root cs-12/manifest.json` for the 13,000 of 1.2.0) and `python -m pytest -q tests/python`. To run exactly the checks a change needs:
`node .claude/skills/regression-gate/scripts/affected-checks.mjs --run`. The examples of the lessons are recomputed by
`python -I -B scripts/verify/verify_lessons.py`.
Details: [`docs/TESTING_GUIDE.md`](docs/TESTING_GUIDE.md).

## Deployment

Pushes to `main` run the full CI gate and then deploy to GitHub Pages with GitHub Actions; pull requests are
validated but never deployed. See [`docs/GITHUB_PAGES_DEPLOYMENT.md`](docs/GITHUB_PAGES_DEPLOYMENT.md).

## Repository layout

```
app/frontend/            React + TypeScript + Vite static app
  src/core               exact rational arithmetic (BigInt), matrices, seeded RNG, schema types
  src/engines/catalog.ts names, targets and datasets of all 66 categories; the generators load when an exercise is made
  src/engines/math       generators and independent verifiers of the 37 mathematics categories, generation options
  src/engines/cs         generators and independent verifiers of the 29 Computer Science categories
  src/engines/puzzles    Sudoku, crossword, word search, Arabic normalisation
  src/engines/logic      nineteen logic puzzles: generators, rule checkers, uniqueness solvers, staged hints
  src/engines/custom.ts  puzzles made in the editor: checks and verdicts (docs/PUZZLE_POLICY.md)
  src/labs               laboratories and tools: registry and calculations (docs/LABORATORIES.md)
  src/viz                plots and drawings: bounded expression parser, numerics, models
  src/learning           answer checking, scoring, results store, metrics, mastery, schedules, diagnostic, plan, exams, workspace
  src/learn, src/ui/learn  Learning Center: content loading, search terms, boards, tutor, pages
  src/cloud              optional owner sign-in and offline-first sync (IndexedDB outbox)
  src/pdf                puzzle PDF workbooks (pdf-lib + fontkit)
  src/ui (nav.ts: routes and menu groups), src/i18n, src/typography, src/settings, src/data, src/workers
  public/data            published datasets (manifests + 250-record JSON chunks), lessons (learn/), dictionaries
  scripts                corpus and lesson builds, benchmarks, public audit, licence report, deployment smoke test
  tests/unit, tests/e2e  Vitest and Playwright suites
cloud/worker             optional private Cloudflare Worker API + D1 migrations (O-09)
data/source/learn        source of the lessons, glossary, formulas and paths (YAML)
scripts/verify           independent verifiers in Python: exercises, worked steps, lesson examples, chess problems
scripts/migrate          legacy SQLite → JSON exporter (historical, read-only)
scripts/windows          PowerShell maintenance scripts
docs/                    specifications, guides, decisions, roadmap, traceability; CURRICULUM.md is generated
reports/                 validation reports, screenshots and sample PDFs
.claude/skills/          Claude Code project skills (see docs/SKILLS.md)
.github/workflows/       CI and GitHub Pages deployment
```

## Project status

Algevia 4.0: final report [`docs/ALGEVIA_4_FINAL_REPORT.md`](docs/ALGEVIA_4_FINAL_REPORT.md) · its requirements:
[`docs/ALGEVIA_4_REQUIREMENTS.md`](docs/ALGEVIA_4_REQUIREMENTS.md) · test results by date: [`docs/PROGRESS.md`](docs/PROGRESS.md) · releases:
[`docs/RELEASE_NOTES.md`](docs/RELEASE_NOTES.md) · roadmap: [`docs/ROADMAP.md`](docs/ROADMAP.md) · decisions:
[`docs/DECISION_LOG.md`](docs/DECISION_LOG.md) · requirements of the first version:
[`docs/REQUIREMENTS_TRACEABILITY.md`](docs/REQUIREMENTS_TRACEABILITY.md).

## Licence

**No licence has been chosen yet.** Until a `LICENSE` file is added, the owner keeps all rights to Algevia's own code
and content; the repository is public so the site can be hosted on GitHub Pages. Options under consideration
(owner decision): MIT or Apache-2.0 for the code; CC BY 4.0 or CC BY-SA 4.0 for the exercise corpus and crossword
dictionaries. Third-party components keep their own licences — see
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) (fonts are SIL OFL 1.1).
