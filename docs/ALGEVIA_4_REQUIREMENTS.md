# Algevia 4.0 — consolidated requirements matrix (D-81)

One row per approved requirement of the owner's brief "Algevia 4.0 — Personal Learning Academy" (99 = 87 functional
A01–G10 + 12 design H01–H12). It is the single source for scope, evidence and status of the 4.0 programme; releases
update it, no other document repeats it. Checked by
`node .claude/skills/regression-gate/scripts/check-requirements.mjs` (all ids once, allowed statuses, evidence for
every finished row, skills that exist).

**Baseline verified 2026-12-27** (`main` = `8230ea6`, live site 33/33): app 3.5.1; 100,000 mathematics exercises in 37
categories and 29,000 Computer Science exercises in 29 categories (129,000, 66 categories, 0 duplicates); 17 puzzle
types, 15 printable, all resumable; 11 project skills. No lesson, glossary, formula, flashcard or curriculum content
exists yet.

**Status values.** Interim: `Open`, `In progress`. Final (the brief's §50 wording): `Fully implemented`,
`Partially implemented`, `Not implemented`, `Implemented differently`, `Explicitly deferred by owner`,
`Not applicable`. A page, a component, a document or a placeholder is not an implementation: a final status needs
behaviour verified end to end, and the Evidence cell names it.

**Skills** (short names in the tables): `curriculum` = algevia-curriculum, `lesson` = algevia-lesson-authoring,
`verify` = algevia-content-verification, `puzzle` = algevia-puzzle-integrity, `viz` = algevia-visualization,
`learning` = algevia-learning, `ux` = algevia-ux, `pdf` = algevia-pdf, `math` = math-integrity,
`offline` = offline-architecture, `sync` = algevia-sync, `d1` = algevia-d1, `cloud` = algevia-cloud.

**Releases:** R skills · S design system · T Learning Center · U mathematics, CS and puzzle academy · V data, AI,
research and professional academy · W laboratories and tools · X personal learning · Y puzzles · Z workspace, search,
offline and sync · AA integration.

## A — Learning Center

| ID | Requirement | Existing (3.5.1) | Gap and scope | Depends on | Acceptance criteria | Skills | Tests | Rel. | Status | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| A01 | Learning Center | Practice pages per domain; no lessons | Learn section: domains → subjects → topics → lessons from a content registry, reachable from the menu and from each category | content schema (R), H02, H04 | Every published subject reachable in ≤ 3 steps in both languages; deep links; loads only what is opened | curriculum, ux, offline | validator, E2E ar/en, offline E2E | T | Fully implemented | `src/ui/learn/LearnPage.tsx`, `src/ui/lessonLink.tsx`, `src/learn/content.ts`; E2E `learn.spec.ts` (menu → subject → lesson, files loaded, reload, category links, offline) |
| A02 | Interactive lessons | — | Lesson page rendering the 18-part structure from structured blocks (math, code, tables, diagrams, embedded lab, check) | A01 | All block types render in both languages and themes at 360 px; no raw HTML from content | lesson, ux | schema, unit, E2E | T | Fully implemented | `LessonView.tsx`, `content.tsx`, `LessonTool.tsx`; E2E: every lesson × 4 combinations of language, theme and width, one language and both (no overflow, no raw markup, no formula error) |
| A03 | Learning paths | — | Path registry, progression, next lesson, optional diagnostic entry; nothing locked | A01, A08 | Path position derived from recorded progress; any lesson opens directly | curriculum, learning | graph validator, unit, E2E | T | Fully implemented | `PathsPage.tsx`, `graph.ts`; 15 paths (T: 3); unit and E2E (position moves with a finished lesson, diagnostic, nothing locked) |
| A04 | Formula library | Formulas only inside worked steps | Searchable library: name, expression, variables, assumptions, conditions, example, lessons | A01 | Every formula renders, has all fields, and its example is verified | lesson, verify | validator, SymPy, E2E | T | Fully implemented | `FormulasPage.tsx`; 87 formulas (T: 7), each with variables, conditions and an executed example; filter by subject; E2E search in both languages |
| A05 | Arabic–English glossary | UI strings only | Versioned glossary with definition, context, related terms and lessons | A01 | One Arabic term per concept and domain unless documented; search in both languages | lesson | terminology validator, E2E | T | Fully implemented | `GlossaryPage.tsx`; 243 terms (T: 31); filter by subject; one Arabic term per English term enforced by the validator; E2E search in both languages |
| A06 | Flashcards | Spaced repetition for mistakes only (`review.ts`) | Decks from glossary, formulas and concepts; reuse of the schedule; own evidence kind | A04, A05 | Card reviews never change exercise mastery or accuracy; schedule deterministic | learning, lesson | unit (separation), E2E | T | Fully implemented | `CardsPage.tsx`, `records.ts`, `decks.ts`; unit (no session written, schedule independent of order), E2E round and next date |
| A07 | Concept maps | Graph drawing in Visualisation | Map drawn from the prerequisite graph with a text alternative | A08 | Same edges as the validated graph; keyboard usable; readable list view | curriculum, viz, ux | unit, E2E | T | Fully implemented | `ConceptsPage.tsx`, `layoutMap`; unit (edges equal the published graph, no arrow behind a box), E2E keyboard and list = map |
| A08 | Prerequisite checker | — | Shows which prerequisites have evidence, and what to study first | A01 | Deterministic; states "no evidence" rather than guessing; no cycles possible | curriculum, learning | graph validator, unit | T | Fully implemented | `graph.ts` (`evidenceFor`, `studyFirst`), "Before you start" in every lesson; unit and E2E; rules `docs/ASSESSMENT.md` §23 |
| A09 | Real-world examples | — | Application blocks inside lessons with synthetic data | A02 | Numbers verified; synthetic data labelled | lesson, verify | validator, verifier | T | Fully implemented | `applications` and application examples in the lessons; executed checks; invented data named as such in the text; every lesson of Release U adds its own |
| A10 | Step-by-step tutor | Step checkers exist only in Python; answers assessed as a whole | Tutor for declared step types (equations, elimination, arithmetic, Boolean, tables) with progressive hints and an explanation of a wrong step | A02, `core/expr.ts` | Accepts equivalent steps, rejects perturbed ones; says "not supported" for anything else | learning, verify, math | unit with accepted and rejected cases, E2E | T | Fully implemented | `src/learn/tutor.ts`, `TutorPage.tsx`; `tutor.test.ts` (accepted, perturbed and unsupported lines of five kinds), E2E |
| A11 | Bilingual reading mode | Whole-app language switch | Arabic, English, side by side, stacked on phones | A02 | Paired blocks stay aligned; math, code and SQL stay LTR | ux, lesson | E2E at 360, 768, 1280 | T | Fully implemented | Setting `reading` (interface, Arabic, English, both); E2E at 360, 768 and 1280 px: pairs beside each other or below, code and formulas left to right |
| A12 | Study guides | — | One-page guide per subject from lesson summaries, formulas and terms | A02, A04, A05 | Built from the same content, no second copy of facts | lesson, curriculum | validator, E2E | T | Fully implemented | Study guide of each subject from objectives, summaries, formulas and terms of the published files; E2E |

## B — Laboratories

| ID | Requirement | Existing (3.5.1) | Gap and scope | Depends on | Acceptance criteria | Skills | Tests | Rel. | Status | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| B01 | Linear Algebra Lab | 2×2 transforms, 3D vectors with exact results | Elimination and determinant step views, eigen view; laboratory frame (objective, presets, reset, links) | H04 | Steps equal the exact engine; existing tools moved, not copied | viz, math | unit against engines, E2E | W | Open | |
| B02 | Calculus Lab | Functions, limits, derivative, integral views | Laboratory frame, Taylor and tangent presets, links | H04 | Approximations marked; known results reproduced | viz | unit, E2E | W | Open | |
| B03 | Statistics Lab | Simulation statistics in Visualisation | Data entry, summary measures, regression, sampling | E04 | Exact values where rational; formula shown | viz, math | unit, SymPy cross-check, E2E | W | Open | |
| B04 | Probability Lab | Distributions and simulations | Laboratory frame, Bayes and tree views | H04 | Exact fractions kept; simulation labelled and seeded | viz | unit, E2E | W | Open | |
| B05 | Algorithm Visualizer | Algorithms only as exercises (CS04, CS20) | Step playback of sorting, searching and graph algorithms | H04 | Trace equals the CS engine's trace for the same input | viz, math | unit against engines, E2E | W | Open | |
| B06 | Data Structures Lab | Exercises only (CS05) | Stack, queue, list, tree, heap, hash table operations with steps | H04 | Invariants checked after every operation | viz | property tests, E2E | W | Open | |
| B07 | Database Design Lab | Exercises only (CS12, CS17, CS18) | Closures, keys, normal forms, ER drawing on bounded input | H04 | Results equal the CS engine; bounded attributes | viz, math | unit against engines, E2E | W | Open | |
| B08 | Advanced SQL Lab | Isolated sql.js sandbox and SQL lab (CS03, CS10, CS19) | Free practice on synthetic databases with presets and query explanation | — | D-73 limits unchanged; never D1 | viz, offline | worker limits, E2E | W | Open | |
| B09 | Digital Logic Lab | Truth table and circuit drawing | Karnaugh map, simplification, adders; laboratory frame | E06, E07 | Simplified form proved equivalent by full truth table | viz | property tests, E2E | W | Open | |
| B10 | Operating Systems Lab | Exercises only (CS06, CS13, CS21, CS22) | Scheduling, paging, banker's algorithm simulations | H04 | Schedules equal the CS engines | viz | unit against engines, E2E | W | Open | |
| B11 | Network Lab | Exercises only (CS07, CS15, CS23, CS24) | Subnet planner, CRC and checksum, routing simulation; no real traffic | E05 | Results equal the CS engines; no network request | viz, offline | unit, E2E request guard | W | Open | |
| B12 | Optimization Lab | Exercises only (C30) | Two-variable linear programme drawing, simplex steps, gradient descent | B01 | Optimum exact by vertex check; descent marked approximate | viz, math | unit, SymPy cross-check, E2E | W | Open | |
| B13 | Automata Lab | DFA runner and diagram | Editable DFA/NFA, subset construction, minimisation, PDA/TM runs with step limits | B15 | Equivalence tested on all short words; steps bounded | viz | property tests, E2E | W | Open | |
| B14 | Numerical Methods Lab | Root finding and integration helpers (`viz/numeric.ts`) | Bisection, Newton, secant, iteration, interpolation with error tables | B02 | Error bound or "no guarantee" stated | viz, math | unit, E2E | W | Open | |
| B15 | Regular Expressions Lab | Exercises only (CS26) | Own linear-time matcher (no backtracking `RegExp` on user patterns), automaton view | B13 | Pathological patterns finish within the step limit | viz | unit with pathological set, E2E | W | Open | |

## C — Data, AI, research and professional domains

Common scope of C01–C18: a curriculum (subjects, objectives, prerequisites, assessment) approved by the validator
before any lesson; bilingual lessons in the A02 structure; at least five verified worked examples per subject where
they make sense; knowledge checks with verified answers; glossary terms; references with version or date. Common
acceptance: `validate-content.ts` and `verify_lessons.py` pass, original text and synthetic data only, no fabricated
source, no claim of certification.

| ID | Requirement | Existing (3.5.1) | Gap and scope | Depends on | Acceptance criteria | Skills | Tests | Rel. | Status | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| C01 | Data Management | — | Lifecycle, architecture, metadata, master and reference data | A01–A03 | Common | curriculum, lesson, verify | validator, verifier, E2E sample | V | Open | |
| C02 | Data Governance | — | Operating models, ownership and stewardship, policies, catalogs | C01 | Common | curriculum, lesson, verify | validator, verifier | V | Open | |
| C03 | Data Quality | — | Dimensions, profiling, rules, metrics, observability, root cause | C01 | Common; metrics computed on the shown synthetic table | curriculum, lesson, verify | validator, verifier | V | Open | |
| C04 | Data Engineering | — | ETL/ELT, pipelines, warehouses, dimensional modelling, integration, lineage | C01, C17 | Common; SQL run in SQLite | curriculum, lesson, verify | validator, verifier | V | Open | |
| C05 | Artificial Intelligence | — | Foundations, search, heuristics, ethics | CS20 lessons | Common; search traces executed | curriculum, lesson, verify | validator, verifier | V | Open | |
| C06 | Machine Learning | — | Supervised, unsupervised, preprocessing, validation, metrics, ROC/AUC | C09, C28 lessons | Common; every number recomputed | curriculum, lesson, verify | validator, verifier | V | Open | |
| C07 | Deep Learning | — | Networks, activations, gradient descent, backpropagation | C06, C27 lessons | Common; gradients checked symbolically | curriculum, lesson, verify | validator, verifier | V | Open | |
| C08 | Research Methodology | — | Questions to writing, designs, sampling, validity, reproducibility, ethics | — | Common; named research only with a verified reference | curriculum, lesson, verify | validator | V | Open | |
| C09 | Applied Statistics | C23, C24 exercises | Estimation, tests, regression, interpretation | C23, C24 lessons | Common; links to existing material, no duplicate lesson | curriculum, lesson, verify | validator, verifier | V | Open | |
| C10 | Cybersecurity | CS14 exercises | Defensive foundations, authentication, access control, cryptography concepts | CS14 lessons | Common; defensive content only | curriculum, lesson, verify | validator, verifier | V | Open | |
| C11 | Data Privacy | — | Principles, minimisation, anonymisation limits, law with dated sources | C02 | Common; legal facts dated and sourced, no legal advice | curriculum, lesson, verify | validator | V | Open | |
| C12 | Cloud Computing | — | Service and deployment models, reliability, cost reasoning | CS15, CS21 lessons | Common; vendor facts dated | curriculum, lesson, verify | validator, verifier | V | Open | |
| C13 | DevOps | — | CI/CD, containers, configuration, monitoring | CS29 lessons | Common | curriculum, lesson, verify | validator, verifier | V | Open | |
| C14 | Software Architecture | CS28 exercises | Styles, quality attributes, decisions, trade-offs | CS28 lessons | Common; links to CS28 | curriculum, lesson, verify | validator, verifier | V | Open | |
| C15 | Design Patterns | CS28 exercises | Original examples in C#, TypeScript or Python | C14 | Common; code executed at development time | curriculum, lesson, verify | validator, code runner | V | Open | |
| C16 | Database Administration | CS13, CS12 exercises | Indexing, transactions, access control, backup, tuning | C17 | Common | curriculum, lesson, verify | validator, verifier | V | Open | |
| C17 | Advanced SQL | CS10, CS19 exercises, SQL lab | Lessons on joins, CTEs, windows, plans; links to existing exercises and lab | B08 | Common; every query result executed | curriculum, lesson, verify | validator, SQL runner | V | Open | |
| C18 | Data Analytics | — | Questions, measures, exploration, communication, chart choice | C03, C09 | Common | curriculum, lesson, verify | validator, verifier | V | Open | |

## D — Personal learning and assessment

| ID | Requirement | Existing (3.5.1) | Gap and scope | Depends on | Acceptance criteria | Skills | Tests | Rel. | Status | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| D01 | Diagnostic assessment | Diagnostic test kind (levels 2 and 4 per category) | Placement across prerequisites, suggested start per path | A03, A08 | Same answers give the same placement; "not enough evidence" shown | learning, curriculum | unit, E2E | X | Open | |
| D02 | Study planner | Daily and weekly goals, streak (optional) | Domains, study days, time, target dates, review preferences → suggested sessions | D09 | Plan derived and explained; no forced deadline | learning | unit with fixed calendar, E2E | X | Open | |
| D03 | Adaptive learning path | Smart Practice with reasons (exercises only) | Next lesson and practice from prerequisites, evidence and time | A03, D04 | Deterministic, reason shown for each step | learning, curriculum | unit, E2E | X | Open | |
| D04 | Concept-level mastery | Mastery per category and level (`mastery.ts`) | Concept → evidence mapping through categories, subcategories and checks | A01 | Reading and revealed answers are never evidence | learning, curriculum | unit | X | Open | |
| D05 | Personal learning report | Performance 3.0, workspace JSON export | Period report on screen with Markdown/JSON export | D04 | Each number equals the Performance value; denominators stated | learning | unit, E2E | X | Open | |
| D06 | Weakness analysis | Mastery map, Mistake Bank | Weak concepts and missing prerequisites with the evidence listed | D04, A08 | No label below the minimum evidence | learning | unit | X | Open | |
| D07 | Exam simulator | Tests page: templates, timing, distributions, marking | Sections, instructions, breaks, review rules over the existing runner | — | Same runner and scoring as tests; expiry submits once | learning | unit, E2E | X | Open | |
| D08 | Revision sessions | Review of due mistakes | One session mixing lessons, cards, mistakes, practice and checks | A06 | Each part keeps its own scale | learning | unit, E2E | X | Open | |
| D09 | Learning goals | Question, minutes and streak goals | Topic and path goals with dates | A03 | Progress derived from evidence; old goals unchanged | learning | unit | X | Open | |
| D10 | Personal achievements | Personal records | Achievements computed from real evidence | D04 | Recomputable from history; none for opening pages | learning | unit | X | Open | |

## E — Utility tools

| ID | Requirement | Existing (3.5.1) | Gap and scope | Depends on | Acceptance criteria | Skills | Tests | Rel. | Status | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| E01 | Scientific calculator | Safe parser (`viz/expr.ts`), exact Q(i, √d) (`core/expr.ts`) | Calculator with exact result where possible and decimal marked | — | No eval; exact and approximate distinguished | viz, math | unit, E2E | W | Open | |
| E02 | Matrix calculator | BigInt matrices (`core/matrix.ts`) | Operations, inverse, determinant, rank, elimination steps | B01 | Exact; size bounded; singular case explained | viz, math | unit, SymPy cross-check | W | Open | |
| E03 | Number-system converter | C15, CS01 engines | Any base 2–36, fractions, two's complement with steps | — | Round trip exact | viz, math | property tests | W | Open | |
| E04 | Statistics calculator | C24 engine | Data entry, measures, exact fractions | — | Equal to the engine | viz, math | unit | W | Open | |
| E05 | Subnet calculator | CS07 engine | IPv4 planning, VLSM; IPv6 prefix basics | — | Equal to the engine | viz, math | unit | W | Open | |
| E06 | Boolean expression tool | Boolean parser (`viz/models.ts`) | Simplification, normal forms, equivalence | E07 | Equivalence proved on the full table | viz | property tests | W | Open | |
| E07 | Truth-table generator | Exists inside Visualisation | Own tool entry, export as text | — | Existing behaviour kept, no second implementation | viz | unit, E2E | W | Open | |
| E08 | Set operations tool | C34 engine | Expressions on finite sets, Venn drawing for ≤ 3 sets | — | Equal to the engine | viz, math | unit | W | Open | |
| E09 | Base64 and encoding tools | — | UTF-8, Base64, Base64url, hex, URL encoding | — | Published test vectors; says encoding is not encryption | viz | unit vectors | W | Open | |
| E10 | LaTeX equation editor | KaTeX renderer (`kit.tsx`) | Editor with live preview, snippets and copy | — | KaTeX trust and limits unchanged | viz, ux | unit (hostile input), E2E | W | Open | |
| E11 | Numerical integration calculator | Integral view (`viz/numeric.ts`) | Trapezoid, midpoint, Simpson with error comparison | B14 | Known integrals reproduced; undefined ranges reported | viz | unit | W | Open | |
| E12 | Complexity analyzer | CS11 engine | Structured loops and recurrences, Master theorem, known algorithms | — | Only documented rules; "not covered" otherwise | viz, math | unit | W | Open | |

## F — Puzzles

| ID | Requirement | Existing (3.5.1) | Gap and scope | Depends on | Acceptance criteria | Skills | Tests | Rel. | Status | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| F01 | Puzzle Academy | Short rules on puzzle pages | Tutorial per existing type (17): rules, worked example, strategies, mistakes, practice link | A02 | Every example verified by the type's checker | puzzle, lesson | validator, unit | U | Fully implemented | 17 tutorials in `data/source/learn/lessons/dom-puzzles/`, each with at least five examples on boards (`src/learn/board.ts`, `BoardView.tsx`); every example solved again by `scripts/verify/learn/{number_grids,number_puzzles,words_logic}.py`; Sudoku from naked single to X-Wing; the secret word of Hidden Password in the word search tutorial; E2E: every type → tutorial → puzzle, boards readable at 360 px |
| F02 | Chess puzzles | — | Legal-move engine, original mate and tactic positions verified by search | — | Move generator passes perft reference counts; one key move | puzzle | perft, solver, E2E | Y | Open | |
| F03 | Cryptograms | Letter sums only (different type) | Substitution puzzles on original text, Arabic and English | — | Solution determined by the given letters; normalisation tested | puzzle | unit, E2E ar/en | Y | Open | |
| F04 | Anagrams | Dictionaries 3.0 | Anagrams that accept every dictionary answer | — | Alternative answers accepted; Arabic normalisation | puzzle | unit, E2E ar/en | Y | Open | |
| F05 | Arithmetic crosswords | — | Crossing equations with unique solution | — | Independent checker and uniqueness count | puzzle | property tests | Y | Open | |
| F06 | Mental arithmetic | — | Timed or untimed bounded drills | — | Accuracy and active time separate; exact answers | puzzle, learning | unit, E2E | Y | Open | |
| F07 | Daily puzzle pack | Daily Challenge (mathematics) | Seeded daily set over puzzle types | F02–F06 | Same date gives the same pack; one result per puzzle | puzzle, learning | unit, E2E | Y | Open | |
| F08 | Custom puzzle editor | — | Editors for types with a sound validator; capability matrix | — | Invalid or ambiguous boards cannot be saved as valid; local only | puzzle | unit, E2E | Y | Open | |
| F09 | Advanced Sudoku strategies | Solver knows 6 techniques up to X-Wing | Explained steps, further techniques as new version | F10 | Each step's eliminations sound against the solution | puzzle | property tests | Y | Open | |
| F10 | Progressive hints | One-level hints (reveal a value) on boards; check only in Sudoku and crosswords | Levels: where → why → value, where the solver supports it | — | Each level counted; existing results unchanged | puzzle, learning | unit, E2E | Y | Open | |

## G — Workspace, search, offline and synchronisation

| ID | Requirement | Existing (3.5.1) | Gap and scope | Depends on | Acceptance criteria | Skills | Tests | Rel. | Status | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| G01 | Global search | Category filter on practice pages | Prebuilt index, Arabic and English normalisation, ranking, personal records searched locally | A01, A04, A05 | Works offline; no request carries the query | offline, ux | unit (normalisation), E2E | Z | Open | |
| G02 | Knowledge notebook | Notes with links to exercises, tests, puzzles | Links to lessons, concepts, formulas, paths, labs; tags, search, safe Markdown | A01 | Existing notes and collections unchanged; no HTML execution | learning, sync | unit (old notes), E2E | Z | Open | |
| G03 | Educational bookmarks | Exercise favourites | Bookmarks for lessons, formulas, terms, tools | A01 | Favourites unchanged | learning, sync | unit, E2E | Z | Open | |
| G04 | Reading progress | — | Position, completed mark, resume | A02 | Never mastery evidence | learning | unit, E2E | Z | Open | |
| G05 | Focus mode | — | Hides navigation, keeps controls and exit | H04 | Keyboard exit; state not stuck after reload | ux | E2E | Z | Open | |
| G06 | Cross-device puzzle resume | Local play records (3.5.1), outbox sync for five item kinds | Opt-in, debounced, versioned snapshots; conflict choice; truthful status | play records | Brief §41 list; within the free tier by measurement | sync, d1, cloud | Worker tests, two-device E2E, staging | Z | Open | |
| G07 | Offline content manager | Dataset download list in Settings | Domains and packs: size, progress, update, removal | A01 | Removal keeps personal records; nothing downloaded automatically | offline, ux | offline E2E | Z | Open | |
| G08 | Keyboard shortcuts | A few practice keys | Shortcut map, help dialog, off in text fields and boards | H10 | No conflict with inputs, puzzles or the browser | ux | E2E | Z | Open | |
| G09 | Custom dashboard | — | Same feature as H03, plus Learning Center widgets | H03 | One implementation | ux, learning | unit, E2E | Z | Open | |
| G10 | Related topics | — | Derived from the content graph on lessons, exercises and tools | A01 | Links valid by construction | curriculum | validator, E2E | Z | Open | |

## H — Design

| ID | Requirement | Existing (3.5.1) | Gap and scope | Depends on | Acceptance criteria | Skills | Tests | Rel. | Status | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| H01 | Unified design system | 9 colour tokens, small `kit.tsx` | Full token set and component library, staged migration | — | Tokens documented and contrast-checked by script; no hard-coded colours in migrated pages | ux | token check, unit, visual | S | Fully implemented | `docs/DESIGN_SYSTEM.md`; `ui/{kit,parts,overlay}.tsx`; `tests/unit/design-tokens.test.ts` computes every text and control pair in both themes and refuses fixed colours |
| H02 | Grouped navigation | Six groups, 20 routes (`nav.ts`) | The brief's 14 groups, collapsible, phone navigation; groups without content stay hidden | H01 | Every old route and deep link works | ux | unit (routes), E2E | S | Fully implemented | `ui/nav.ts`, `ui/SideNav.tsx`; `tests/unit/navigation-home.test.ts` (order of groups, the 20 earlier routes); `tests/e2e/design-system.spec.ts` (groups close and stay closed, icon rail, drawer). Three groups without content are not shown: Learn (T), Data & AI and Research (V) |
| H03 | Configurable dashboard | Fixed Home sections | Hide and reorder widgets, default layout | H01 | Setting survives reload; reset available | ux, learning | unit, E2E | S | Fully implemented | `settings/layout.ts`, `ui/pages/HomeLayout.tsx`; unit (damaged and incomplete stored values), E2E (hide, move by keyboard, reload, default) |
| H04 | Consistent page layouts | Each page has its own header | Shared page frame for lessons, exercises, tests, labs | H01 | All pages use the frame | ux | E2E sweep | S | Fully implemented | `PageHeader` on all pages; E2E "every page has the shared frame" over 20 routes. Lessons and laboratories take the same frame when they are built (T, W) |
| H05 | Responsive layouts | Fits 280 px and up (R-018, R-019) | Tablet layouts, phone navigation | H02 | No sideways scroll at 360–1920 px | ux | E2E sweep | S | Fully implemented | E2E over 20 pages at 360 (English), 768 and 1920 px (Arabic); visual run at 360, 768, 1024 and 1366 px: 0 px sideways |
| H06 | Light and dark themes | Both exist | New palette in both; status and chart colours | H01 | WCAG AA text and 3:1 controls by script | ux | contrast script, E2E | S | Fully implemented | Contrast test of the tokens in both themes; contrast of every visible text on 20 pages in 6 combinations: no failure (`tests/visual/pages.visual.ts`) |
| H07 | Formulas, tables, diagrams, charts | KaTeX fitting, SVG plots | Shared table, chart and code containers | H01 | KaTeX fixes kept; charts have a table view | ux, viz | math-layout E2E | S | Fully implemented | `TableFrame`, `ChartFrame`, `CodeBlock`; E2E: the histogram's table adds up to the number of trials; `math-layout.spec.ts` unchanged in what it requires |
| H08 | Breadcrumbs, contextual navigation, search | — | Breadcrumbs and context links; search entry point (index in G01) | H02 | Correct in both directions | ux | E2E | S | Fully implemented | `ui/SearchDialog.tsx`, `ui/search.ts`, breadcrumbs in `PageHeader`; unit (every category by id, English and Arabic name), E2E in both languages. The index of lessons and personal items is G01 |
| H09 | Typography | Independent fonts and sizes | Type scale on tokens; required fonts kept | H01 | Aref Ruqaa, Aref Ruqaa Ink, Baloo Bhaijaan 2 still offered; formulas unaffected | ux | font E2E | S | Fully implemented | Type scale in `docs/DESIGN_SYSTEM.md`; the three required Arabic fonts and independent settings kept: font and formula E2E in `app.spec.ts` and `math-layout.spec.ts` |
| H10 | Buttons, dialogs, icons, notifications | Buttons consistent; browser confirms; no toasts | Dialog, drawer, popover, toast, alert | H01 | Focus trapped and returned; Escape closes | ux | unit, E2E | S | Fully implemented | `ui/overlay.tsx`; E2E: focus stays in the drawer and returns, Escape closes, confirm dialog, notice; no browser `confirm` left |
| H11 | Puzzle print layouts | 15 printable types, 0–30 mm margins | Refined headers, spacing and keys | — | Every existing option kept; old workbooks rebuild identically | pdf | pdf unit, print E2E | S | Fully implemented | Page design 2 in `pdf/workbook.ts`, design 1 kept; `tests/e2e/workbook-design.spec.ts`: workbooks stored by 3.5.1 give the same page contents (hashes from the released site), and both designs give the same number of pages |
| H12 | Loading behaviour | Lazy pages, text loading states | Skeletons, stable layout, measured first load | H01 | Not slower than the baseline; budgets pass | ux, offline | budgets, benchmark | S | Fully implemented | Skeletons, page code requested before the first render. Same machine, before → after: median heading time 352–376 → 266–358 ms; layout shift on Home 0.221 → 0.002; first load 196.1 → 202 KB gzip of 230; budgets pass |
