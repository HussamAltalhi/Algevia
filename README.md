# Algevia · ألجيفيا

**Generate · Solve · Practice · Master** — a bilingual (Arabic/English), offline-first personal learning platform for
mathematics, Computer Science, graphing and puzzles (app version 3.5.1). A static web app on GitHub Pages; an optional private cloud layer (one owner, free tier)
synchronises personal records. Open-source stack, zero running cost. Roadmap: Algevia 3.0 (`docs/ROADMAP.md`, D-63).

**Live site:** https://hussamaltalhi.github.io/Algevia/

## What it does

- **51,000 verified mathematics exercises** in 15 tracked categories (2×2 and 3×3 determinants, Cramer's rule,
  linear systems, first-degree equations, fraction equations, nested parentheses, Gauss-Jordan, Gaussian
  elimination, matrix polynomials, cofactor matrix, vector triple product, Gauss-Seidel, matrix equations, matrix
  equality), dataset 2.1.0. Each one is checked twice — by an independent TypeScript verifier and by SymPy — with
  exact integer final answers and step-by-step worked solutions, every step re-derived.
- **10,500 more in six new categories** (Algevia 3.0, dataset 3.0.0, published beside 2.1.0 without changing it):
  number bases, modular arithmetic, GCD/LCM by Euclid, combinatorics, eigenvalues and inclusion–exclusion — verified
  the same way, by different methods.
- **6,000 more with exact non-integer answers** (Algevia 3.1, dataset 3.1.0): quadratic equations (roots with square
  roots or complex numbers), complex numbers and probability (exact fractions). Answers are typed as expressions —
  `(1 + √5)/2`, `3 - 2i`, `5/12` — read by a safe parser and compared exactly (`docs/ANSWER_FORMS.md`).
- **32,500 more in thirteen subjects** (Algevia 3.5, dataset 3.2.0, `docs/MATH_DATASET_32.md`): statistics, exponents
  and logarithms, sequences and series, differential and integral calculus, trigonometry, optimisation and linear
  programming, numerical methods, propositional logic, Boolean algebra, set operations, graph theory and further
  linear algebra — exact answers (fractions, surds, sets, tuples), every step re-derived and every answer checked
  again by SymPy. **100,000 verified exercises** in all.
- **Computer Science (علوم الحاسب), 29,000 verified exercises** in three datasets of its own (`algevia-cs` 1.0.0,
  Release D, 1.1.0, Release K, and 1.2.0, Algevia 3.5 Release P) and on its own page: binary arithmetic, logic circuits, SQL queries, sorting and
  searching, data structures, CPU scheduling, IP subnetting, finite automata, code tracing, advanced SQL (joins,
  HAVING, CTEs, window functions), complexity and Big-O, normalisation and keys, memory management, cryptographic
  mathematics, networking and error detection, software engineering and debugging; and (1.2.0) ER modelling,
  functional dependencies, writing SQL, graph algorithms, processes and threads, synchronisation and deadlock,
  routing, network protocols, NFAs, pushdown and Turing machines, formal languages, programming fundamentals,
  design principles and software testing — with typed, multiple-choice, multiple-selection, matching, ordering and
  table answers, and graph and state-machine diagrams. Never counted as mathematics. A local **SQL sandbox** runs one read-only SELECT on an exercise's synthetic
  tables in a throw-away in-memory SQLite database (sql.js in a Web Worker, 3 s limit); it never touches results, the
  cloud or the network; the **SQL lab** (CS19) assesses a written query by comparing its result with the expected rows
  (NULLs, duplicates, row and column order, numbers and text; `docs/ANSWER_FORMS.md` §6). No other code runs in the app.
- **Graphing & Visualisation (Algevia 3.0 Release E):** a function plotter with parameters, roots and
  intersections; calculus (symbolic derivative, tangent and secant, limit tables, Riemann sums, trapezoid and Simpson
  with a reference value); 2×2 linear transformations with determinant and eigenvectors; dice and coin simulations
  beside exact probabilities; truth tables, BFS/DFS/Dijkstra and finite automata. Release Q (D-79) adds the domain
  and vertical asymptotes of a function, 3D vectors with the cross and triple products, named distributions
  (binomial, geometric, uniform exact; Poisson, normal approximate) and logic circuits drawn from the truth-table
  expression. Expressions are read by Algevia's own bounded parser — never run as code — and everything works offline.
- **Laboratories and tools (Algevia 4.0 Release W, `docs/LABORATORIES.md`):** fifteen interactive laboratories with steps,
  examples and links to lessons and exercises, and twelve tools (exact scientific and matrix calculators, number systems,
  statistics, subnets, Boolean expressions, truth tables, sets, text encodings, LaTeX, integration, complexity). Results are
  marked exact, rounded or simulated. Everything runs on the device; the SQL laboratory uses the same isolated sandbox.
- **Logic Puzzles (Algevia 3.0 Release F):** six original puzzle types in five levels — sum grids (Kakuro-style),
  picture logic (nonograms), arithmetic cages, inequality grids (Futoshiki), magic squares and letter sums
  (cryptarithms). Each is generated from a seed on the device, proved to have exactly one solution and checked by its
  own rules; play with mouse, touch or keyboard, with hints, reveal and a timer; links and saved puzzles reopen the
  same puzzle; results go to History and Performance as completion rates, apart from mathematics scores.
- **Puzzle groups B and C (Algevia 3.1 Release L):** eight more original puzzles in the same five levels — number
  paths with and without diagonals (Hidato- and Numbrix-style), number search (calculations from level 4), a logic grid
  with seats and clues, number patterns, mine detection (no guessing needed), sliding tiles (exact fewest moves on 3×3)
  and memory pairs (a calculation and its value). Same checks, hints, reveal, restart, timer, links and results.
- **Chess, words and mental arithmetic (Algevia 4.0 Release Y, [`docs/PUZZLE_POLICY.md`](docs/PUZZLE_POLICY.md)):** 300 original chess
  puzzles (mates in one to three and tactics, each with exactly one key move, proved by two programs), cryptograms and
  anagrams in Arabic and English, arithmetic crosswords with exactly one solution, and mental arithmetic with accuracy and time
  as separate figures. Hints come in stages (where, why, value); a solved Sudoku explains every step with its strategy, up to
  X-Wing, swordfish and colouring.
- **Daily puzzle pack and puzzle editor (Algevia 4.0 Release Y):** three or five puzzles a day of different types, the same on every
  device without a download; and an editor for eight types that lets a puzzle be played only when its check accepts it. Own
  puzzles stay on the device and count in no statistic.
- **Workbook Builder (Algevia 3.0 Release G):** PDF workbooks of Sudoku, crosswords, word search and sixteen logic
  puzzle types, in mixed sections with a cover and contents, answer keys, ink saving, spacing, named templates and a
  build history whose *Rebuild* reproduces a workbook from its seed. Crosswords and word search draw on reviewed
  dictionaries (version 3.0: 930 Arabic, 437 English entries); puzzles made before keep rebuilding from 2.0.
- **Feedback notebook and navigation (Algevia 3.0 Release H):** a personal notebook for notes about the app (problem,
  idea, content, other; tied to a page), kept on the device only — never synchronised or sent — and exported as JSON
  or Markdown. The menu is grouped (Learn, Mathematics, Laboratories, Assessment, Performance, Puzzles, My
  Workspace, Settings) and Home lists every section; every earlier page keeps its address. **Mixed Practice** draws one batch from several categories, and
  **Favorites** collects starred exercises.
- **Learning Center (Algevia 4.0, in progress):** 162 bilingual lessons: one for every exercise category, a tutorial
  for each of the 22 puzzle types, and 72 lessons on data, artificial intelligence, research and professional technology.
  They come with worked examples that open step by step, short knowledge checks, learning paths,
  a formula library, a glossary, flashcards, a concept map and a step tutor. Examples are original and recomputed by an
  independent check; they are not counted as exercises.
  Rules: [`docs/EDUCATIONAL_CONTENT_SPEC.md`](docs/EDUCATIONAL_CONTENT_SPEC.md).
- **Search, notebook and offline content (Algevia 4.0 Release Z):** one search in Arabic and English over lessons, terms,
  formulas, exercises, laboratories, tools, puzzles and own notes, on the device; notes with formatting, formulas, tags and
  links to what they are about; bookmarks; lessons that go on where reading stopped; a focus mode and keyboard shortcuts; a
  Home whose parts can be hidden and rearranged. *Offline content* downloads lessons, exercises and print fonts one by one and
  removes them again without touching personal records.
- **On-demand generation** in the browser (seeded, reproducible, deduplicated, in a Web Worker), with **generation
  options** for every category: subcategory, answer range, signs, zero, matrix size and number of unknowns.
- **Browse, Practice and Test modes:** browse batches with answers and solutions shown or hidden; practise with exact
  answer checking (rational comparison, no expression evaluation), hints and retries; untimed tests that are
  scored only after submission and can be resumed. Rules: [`docs/ASSESSMENT.md`](docs/ASSESSMENT.md).
- **Intelligent learning (Algevia 3.0 Release A):** a **Mistake Bank** with a deterministic **spaced-repetition**
  schedule, **Smart Practice** that picks due reviews and new questions from your own results and explains each
  choice, a **mastery estimate** per category and level (assisted answers never count), and a **Daily Challenge** with
  optional goals and streak on Home.
- **Tests and workspace (Algevia 3.0 Release B):** timed or untimed tests submitted by the clock at the deadline,
  **diagnostic** tests that suggest a level per category, **speed drills** with pace, *mark for review*, reusable
  **test templates**, optional **confidence** (never scored); **My Workspace** with collections of exercises, notes,
  goals and a JSON export.
- **Results History and Performance Dashboard:** every session kept on the device, searchable, exportable as CSV/JSON;
  documented metrics with valid denominators, plus learning insights (retention, review workload, mastery map, tests
  by type, confidence calibration).
- **Puzzles:** **Sudoku** (4×4, 6×6, 9×9; uniqueness proven by two solvers), **crosswords** and **word search** in
  Arabic (RTL) and English, playable on screen and printable as **PDF workbooks** (1–9 Sudoku per page, 0–30 mm
  margins, compact/standard/full answer keys, cover page). PDF is offered for puzzles only.
  Word search has two games: **Hidden Password** (no filler letters — the letters left after crossing out every word
  spell a secret word) and the classic one (3.5.1). Every puzzle (all 22 types) **resumes** where it was left, also
  after closing the browser or offline; unfinished puzzles are managed in My Workspace.
- **Typography:** independent Arabic, English, code and math settings; Aref Ruqaa, Aref Ruqaa Ink and Baloo
  Bhaijaan 2 included; every font is self-hosted.
- **Offline (PWA)** after the first visit; datasets are downloaded per category only on request. Learning results
  live in the browser (IndexedDB) first.
- **Optional private sync** (owner only, off by default): a Cloudflare Worker + D1 (Free plan) with GitHub sign-in
  holds favourites, settings and — each on a separate opt-in — learning and puzzle results, the workspace
  (marks, goals, collections, notes, test templates), lesson progress with bookmarks, and unfinished puzzles, which can then
  be continued on another device; two diverging versions are shown, never overwritten. Feedback notes are never synchronised. Credentials stay in memory only; the
  exercise corpus never enters the database. Design: [`docs/cloud/`](docs/cloud/).

## Quick start

```bash
cd app/frontend
npm ci
npx vite                 # http://localhost:5173/
```
Windows helper scripts: `scripts\windows\Setup-Algevia.ps1`, `Start-Algevia.cmd`, `Run-Tests.ps1` (and others in
`scripts/windows/`). Full instructions: [`docs/INSTALLATION_GUIDE.md`](docs/INSTALLATION_GUIDE.md) ·
Arabic user guide: [`docs/USER_GUIDE.md`](docs/USER_GUIDE.md).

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
| `npx playwright test app.spec.ts offline.spec.ts math-layout.spec.ts robustness.spec.ts practice-mixed.spec.ts design-system.spec.ts workbook-design.spec.ts learn.spec.ts labs.spec.ts personal.spec.ts puzzles.spec.ts academy.spec.ts` | end-to-end tests (Arabic RTL, fonts, visibility, routing, PDFs, offline incl. dataset updates, math typography, batch layout, error recovery, import re-verification, mixed difficulty, practice/test/history, Mistake Bank, Smart Practice, Computer Science, Graphing & Visualisation, Logic Puzzles (groups A, B, C), logic-puzzle workbooks, templates and rebuild, dictionary versions, grouped menu and Home, feedback notebook) — needs a build |
| `node scripts/audit-public.ts` | public artifact allow-list audit of `dist/` |
| `node scripts/check-budgets.ts` | size limits of the build (`budgets.json`) |
| `node scripts/validate-content.ts` | educational content source (from Algevia 4.0) |
| `node scripts/license-report.mjs` | dependency licence check |
| `npx playwright test --config tests/cloud/cloud.config.ts` | cloud E2E tests (sign-in with a mock Worker; sync with the real Worker on local D1) |
| `cd cloud/worker && npm run check` | Worker typecheck, format, tests on local D1, hygiene, licences |

From the repository root: `python -I scripts/verify/verify_corpus_sympy.py` (SymPy verification of all 51,000
exercises of dataset 2.1.0; add `--root mathematics-ext/manifest.json` for the 10,500 of dataset 3.0.0, `--root mathematics-31/manifest.json` and `--root mathematics-32/manifest.json` for 3.1.0 and 3.2.0, `--root cs/manifest.json` for the 9,000 Computer Science exercises of 1.0.0, `--root cs-11/manifest.json` for the 7,000 of 1.1.0 and `--root cs-12/manifest.json` for the 13,000 of 1.2.0) and `python -m pytest -q tests/python`. To run exactly the checks a change needs:
`node .claude/skills/regression-gate/scripts/affected-checks.mjs --run`.
Details: [`docs/TESTING_GUIDE.md`](docs/TESTING_GUIDE.md).

## Deployment

Pushes to `main` run the full CI gate and then deploy to GitHub Pages with GitHub Actions; pull requests are
validated but never deployed. See [`docs/GITHUB_PAGES_DEPLOYMENT.md`](docs/GITHUB_PAGES_DEPLOYMENT.md).

## Repository layout

```
app/frontend/            React + TypeScript + Vite static app
  src/core               exact rational arithmetic (BigInt), matrices, seeded RNG, schema types
  src/engines/math       21 category generators + independent verifiers (15 baseline, 6 extension), generation options
  src/engines/cs         Computer Science generators + independent verifiers (CS01–CS09)
  src/engines/puzzles    Sudoku, crossword, word search, Arabic normalisation
  src/engines/logic      nineteen logic puzzles: generators, rule checkers, uniqueness solvers, staged hints
  src/engines/custom.ts  puzzles made in the editor: checks and verdicts (docs/PUZZLE_POLICY.md)
  src/labs               laboratories and tools: registry and calculations (docs/LABORATORIES.md)
  src/viz                Graphing & Visualisation: bounded expression parser, numerics, models
  src/learning           answer checking, scoring, results store, metrics, Mistake Bank, schedule, mastery, Smart Practice, tests, workspace, insights, feedback notebook
  src/learn, src/ui/learn  Learning Center: content loading, tools, boards, tutor, pages (source: data/source/learn)
  src/cloud              optional owner sign-in and offline-first sync (IndexedDB outbox)
  src/pdf                puzzle PDF workbooks (pdf-lib + fontkit)
  src/ui (nav.ts: routes and menu groups), src/i18n, src/typography, src/settings, src/data, src/workers
  public/data            published dataset (manifests + 250-record JSON chunks + dictionaries)
  scripts                corpus build, benchmarks, public audit, licence report, deployment smoke test
  tests/unit, tests/e2e  Vitest and Playwright suites
cloud/worker             optional private Cloudflare Worker API + D1 migrations (O-09)
scripts/verify           independent SymPy verifier (Python)
scripts/migrate          legacy SQLite → JSON exporter (historical, read-only)
scripts/windows          PowerShell maintenance scripts
docs/                    specifications, guides, roadmap, traceability
reports/                 validation reports, screenshots and sample PDFs
.claude/skills/          Claude Code project skills (see docs/SKILLS.md)
.github/workflows/       CI and GitHub Pages deployment
```

## Project status

Status and evidence: [`docs/PROGRESS.md`](docs/PROGRESS.md) · requirements coverage:
[`docs/REQUIREMENTS_TRACEABILITY.md`](docs/REQUIREMENTS_TRACEABILITY.md) · prioritised work:
[`docs/ROADMAP.md`](docs/ROADMAP.md) · decisions: [`docs/DECISION_LOG.md`](docs/DECISION_LOG.md).

## Licence

**No licence has been chosen yet.** Until a `LICENSE` file is added, the owner keeps all rights to Algevia's own code
and content; the repository is public so the site can be hosted on GitHub Pages. Options under consideration
(owner decision): MIT or Apache-2.0 for the code; CC BY 4.0 or CC BY-SA 4.0 for the exercise corpus and crossword
dictionaries. Third-party components keep their own licences — see
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) (fonts are SIL OFL 1.1).
