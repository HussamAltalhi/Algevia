# Algevia 3.0 — requirements reconciliation (Algevia 3.1, Release I, D-71)

Every requirement of the owner's **original approved Algevia 3.0 brief** (2026-12-18, D-63; sections 6–16 and 20)
compared with the code on `main` at `f41308f` (app 3.0.0), 2026-12-19. Completing the release labels A–H did **not**
complete every requirement: several were narrowed or deferred during implementation, and this table says which.

Method. A read-only sweep classified each bullet from the code and test files (paths and symbols below). The project's
own records (`REQUIREMENTS_TRACEABILITY.md`, `ROADMAP.md`, D-63…D-70, `RELEASE_NOTES.md`) were treated as claims, not
evidence. Spot checks of the most consequential findings were re-done by hand: the answer model is integer-only (the
corpus inventory reports 0 non-integer answer leaves in 70,500 exercises), and Computer Science answers are stored as
`activity: 'math'` sessions, so the Performance totals count them as mathematics (`src/learning/metrics.ts`). Rows were
not executed as tests; where a row says "uncertain", its note says what was checked. The original brief is not in the
repository (it is the owner's message); the requirement text in the rows is a faithful short form of it.

Where each open row is taken up: `docs/ROADMAP.md`, "Algevia 3.1" (Releases I–M). A row changes status only when the
work is merged, deployed and verified, and the change is recorded in that release's PROGRESS entry.

Path shorthand: `src/` = `app/frontend/src/`; `unit/` = `app/frontend/tests/unit/`; `verify/` = `scripts/verify/`.

Status values: **Fully** = Fully implemented · **Partial** = Partially implemented · **Deferred** = explicitly deferred
in a decision · **Not impl.** = Not implemented · **Different** = Implemented differently · **N/A** = Not applicable.

---

## 6.1 Mistake Bank

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 6.1 | Collect incorrect answers from completed practice and submitted tests | Fully | `src/learning/review.ts` `itemEvent`, `collectEvents` (tests only when `status==='completed'`) | Also collects CS exercises (same `activity:'math'`) |
| 6.1 | Exercise identity | Fully | `review.ts` `exerciseKey` (id + fingerprint) | |
| 6.1 | Original question | Fully | `src/ui/pages/ReviewPage.tsx` `EntryDetails` (exercise resolved from ref) | Needs the exercise to be loadable (offline/missing notice shown) |
| 6.1 | Original submitted answer | Fully | `ReviewEvent.answer`; `ReviewPage.tsx` `AnswerText … first.answer` | |
| 6.1 | Correct answer | Fully | `ReviewPage.tsx` (`ex.answer.latex`) | |
| 6.1 | Worked solution | Fully | `ReviewPage.tsx` `entry-solution` → `Steps` | |
| 6.1 | Date of incorrect attempt | Fully | `ReviewEntry.firstMistake.at`, `entry-history` | |
| 6.1 | Category and difficulty | Fully | `ReviewEntry.ref.category/difficulty` | |
| 6.1 | Number of incorrect attempts | Fully | `ReviewEntry.mistakes`, `wrongChecks` | |
| 6.1 | Subsequent correction history | Fully | `ReviewEntry.reviews`, `entry-history` | |
| 6.1 | Last reviewed date | Fully | `ReviewEntry.lastReviewedAt` | |
| 6.1 | Review status | Fully | `statusOf` (learning/reviewing/mastered) | |
| 6.1 | Next scheduled review | Fully | `ReviewEntry.due`, `entry-due` | |
| 6.1 | Manual flagging | Fully | `ReviewMark.flaggedAt`, `entry-flag` | |
| 6.1 | Search, filtering, sorting | Fully | `ReviewPage.tsx` `review-search`, `review-category`, `review-status`, `review-sort` | Text search matches only exercise id and category name |
| 6.1 | Practise selected mistakes | Fully | `practise-selected` | |
| 6.1 | Practise all due mistakes | Fully | `practise-due`, `dueEntries` | |
| 6.1 | Review by category | Fully | `practise-category` | |
| 6.1 | Mark for additional review | Fully | flag → due at once (`scheduleEntry`) | Same control as flagging |
| 6.1 | Do not overwrite history | Fully | Bank derived from sessions, nothing stored (`review.ts` header, D-63) | |
| 6.1 | Solution viewing ≠ mastery | Fully | `itemEvent` (reveal/view gives no event; help → `assisted`) | |
| 6.1 | Deduplicate by id + fingerprint, keep attempts | Fully | `buildBank` groups events by key; sessions deduped by id | |
| 6.1 | Reuse Results History and retry | Fully | `ReviewPage.tsx` `practise` → launch; `HistoryPage.tsx` retry | |

## 6.2 Spaced repetition

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 6.2 | Deterministic, transparent schedule | Fully | `review.ts` Leitner replay, `INTERVALS`; `docs/ASSESSMENT.md` §11; `unit/learning-review.test.ts` | |
| 6.2 | Considers first-attempt correctness | Fully | `itemEvent` (first check decides) | |
| 6.2 | Subsequent correctness | Fully | `scheduleEntry` replay | |
| 6.2 | Assistance | Fully | `assisted` → due tomorrow, box unchanged | |
| 6.2 | Failed review attempts | Fully | incorrect → box 0, `lapses++` | |
| 6.2 | Time since last successful review | Fully | half-interval "too early" rule | |
| 6.2 | Difficulty | Fully | `intervalFor` ×0.75 for levels 4–5 | |
| 6.2 | Repeated errors | Fully | `intervalFor` ×0.5 after ≥3 lapses | |
| 6.2 | Due today | Fully | `dueState`, `queueCounts.today` | |
| 6.2 | Overdue | Fully | `queueCounts.overdue`, `daysOverdue` | |
| 6.2 | Upcoming reviews | Fully | `queueCounts.upcoming`, status filter | |
| 6.2 | Completed reviews | Fully | `completedReviews`, `review-recent` | |
| 6.2 | Next review date | Fully | `entry-due` | |
| 6.2 | Review history | Fully | `entry-history` | |
| 6.2 | Owner override | Fully | `dueOverride` (`entry-today`, `entry-postpone-n`, `entry-date`), remove/restore | |
| 6.2 | No external AI; no random scores | Fully | pure functions in `review.ts`/`mastery.ts` | |

## 6.3 Adaptive (Smart) Practice

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 6.3 | Evidence: incorrect answers | Fully | `adaptive.ts` reviews from `dueEntries` | |
| 6.3 | Evidence: category-level performance | Fully | `categoryNeed` weights by mastery | |
| 6.3 | Evidence: difficulty-level performance | Fully | lowest non-proficient level in range | |
| 6.3 | Evidence: first-attempt accuracy | Fully | mastery evidence = first independent check | |
| 6.3 | Evidence: review schedules | Fully | due reviews share | |
| 6.3 | Evidence: recently attempted | Fully | `RECENT_DAYS = 7` exclusion | |
| 6.3 | Evidence: unpractised categories | Fully | reason `unpractised`, weight 3 | |
| 6.3 | Evidence: retention checks of mastered topics | Fully | reason `retention` | |
| 6.3 | Config: number of questions | Fully | `SmartConfig.count` (≤50) | |
| 6.3 | Config: categories | Fully | `SmartConfig.categories` (all 30 incl. CS) | |
| 6.3 | Config: difficulty range | Fully | `minLevel`/`maxLevel` | |
| 6.3 | Config: session duration | Not impl. | `SmartConfig` has no duration field | Project's own traceability admits it; no decision defers it |
| 6.3 | Config: review vs new balance | Fully | `reviewShare` | |
| 6.3 | Config: adaptive on/off | Fully | `adaptive` | |
| 6.3 | Avoid repeating identical questions | Fully | recent exclusion, no duplicates in a plan | |
| 6.3 | Explain recommendations | Fully | `Reason` codes per slot (`types.ts` `ReasonCode`) | |
| 6.3 | Balanced selection with insufficient history | Fully | `MIN_ADAPTIVE_EVIDENCE`, `balancedFallback` | |

## 6.4 Mastery estimation

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 6.4 | By category and difficulty | Fully | `mastery.ts` `computeMastery` (category and category×level) | |
| 6.4 | Levels none/insufficient/developing/proficient/strong | Fully | `MasteryLevel` | |
| 6.4 | Genuine outcomes; no browsing/revealed/assisted/duplicated sync | Fully | `mastery.ts` header rules; sessions deduped by id | |
| 6.4 | Documented calculation and minimum evidence | Fully | `docs/ASSESSMENT.md` §12; `MIN_OUTCOMES`, `STRONG_*` | |
| 6.4 | Not an academic credential | Fully | strings.ts ("not a grade or a credential") | |

## 6.5 Daily learning

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 6.5 | Daily Challenge | Fully | `daily.ts` `dailyPlan`, `dailyStatus`; `TodayCard.tsx` | Rotates only the 15 baseline categories (D-65) |
| 6.5 | Recommended Practice | Fully | `TodayCard.tsx` `home.recommended` via `categoryNeed` | |
| 6.5 | Daily learning goals | Fully | `Goals.dailyQuestions` | |
| 6.5 | Weekly learning goals | Fully | `Goals.weeklyMinutes`, `progress().weekMs` | Rolling last 7 days, minutes only (no weekly question goal) |
| 6.5 | Optional study streak | Fully | `Goals.streak` (off by default) | |
| 6.5 | Due review count | Fully | `TodayCard.tsx` `home.reviews` | |
| 6.5 | Continue unfinished learning session | Partial | `TodayCard.tsx` `unfinished` (only `mode==='test' && status==='active'`) | Unfinished practice, Smart Practice and puzzle sessions cannot be resumed |
| 6.5 | Motivation optional, non-intrusive | Fully | `DEFAULT_GOALS.enabled=false`, `streak=false` | |

## 7.1 Advanced Test Builder

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 7.1 | Timed examinations | Fully | `tests.ts` `deadlineOf`, `test-timer` | |
| 7.1 | Untimed examinations | Fully | `TIME_LIMITS[0] = 0` | |
| 7.1 | Custom category combinations | Fully | `TestConfig.categories[]`; Mixed page | |
| 7.1 | Custom difficulty distributions | Partial | `TestConfig.level: Difficulty \| 'mixed'` | One level or "mixed" only; no per-level distribution |
| 7.1 | Mixed-category examinations | Fully | `loadTestExercises` (`type:'mixed'`) | |
| 7.1 | Diagnostic tests | Fully | `DIAGNOSTIC_LEVELS`, `diagnosticReport`, `diagnostic-report` | Fixed rule: levels 2 and 4, two questions per category |
| 7.1 | Speed challenges | Fully | kind `speed`, `SPEED_DEFAULTS`, `pace()` | |
| 7.1 | Saved examination templates | Fully | `workspace.ts` `TEMPLATE_KIND`; `template-save`, `template-start` | |
| 7.1 | Mark questions for review | Fully | `MathItem.marked`, `mark-question` | |
| 7.1 | Navigate between questions | Fully | `test-nav` | |
| 7.1 | Review before submission | Fully | `test-review`, `review-marked` | |
| 7.1 | Resume interrupted examinations | Fully | `MathAssess.tsx` `resume`, `resume-test`; Home `home-resume` | |
| 7.1 | Configurable time limits | Fully | `TIME_LIMITS` 5–120 min, `test-time-limit` | Fixed list of choices |
| 7.1 | Auto-submit at expiry | Fully | `submit('timeUp')`, `endReason`; reopened-after-deadline rule (D-64) | |
| 7.1 | Repeat as a new attempt | Fully | `HistoryPage.tsx` `repeat-test`, `repeatOf` | |
| 7.1 | Compare historical examination results | Partial | `insights.ts` `testBreakdown` (mean by kind/timed); History lists tests with "repeat" tag | No side-by-side comparison of attempts of the same test or score trend |
| 7.1 | Deterministic scoring unchanged | Fully | `scoring.ts` untouched by marks/confidence (D-64) | |
| 7.1 | Timed/adaptive distinguishable from fixed | Fully | `kindOf`, `timed` in `TestRow` | |
| 7.1 | Adaptive examinations (record sequence) | N/A | — | Adaptive exams not built; conditional requirement |

## 7.2 Confidence tracking

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 7.2 | Optional confidence before correctness | Fully | `types.ts` `Confidence`; `MathAssess.tsx` (first check only) | |
| 7.2 | Levels (unsure / somewhat / confident) | Fully | `'sure' \| 'unsure' \| 'guess'` | Labels differ slightly from brief's examples |
| 7.2 | Confidence vs correctness analysis | Fully | `tests.ts` `calibration`, `Insights.tsx` `ins-calibration` | |
| 7.2 | Not mandatory | Fully | optional field | |

## 7.3 Performance Dashboard 2.0

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 7.3 | Improve existing dashboard (no duplicate) | Fully | `PerformancePage.tsx` + `Insights.tsx` section | |
| 7.3 | Total learning attempts | Fully | `Metrics.attempts` | |
| 7.3 | Unique solved exercises | Fully | `Metrics.uniqueSolved` | |
| 7.3 | First-attempt accuracy | Fully | `Metrics.accuracy` (practice first check) | Labelled just "Accuracy" |
| 7.3 | Final accuracy | Partial | `Metrics.correctedAfterRetry` (a count) | No final-accuracy percentage |
| 7.3 | Assisted vs independent | Fully | `Metrics.assisted/unassisted` | |
| 7.3 | Average score | Fully | `averageScore` | |
| 7.3 | Best score | Fully | `bestScore` | |
| 7.3 | Completed examinations | Fully | `testsCompleted`, `testBreakdown` | |
| 7.3 | Study time | Fully | `studyMs` | |
| 7.3 | Average time per question | Fully | `msPerQuestion` | |
| 7.3 | Accuracy trend | Partial | `PerformancePage.tsx` `Timeline` | Chart plots answered count per day; accuracy only in hover title |
| 7.3 | Speed trend | Not impl. | — | No time-per-question over time |
| 7.3 | Mastery heatmap | Fully | `insights.ts` `masteryMap`, `ins-map` | |
| 7.3 | Category coverage | Partial | mastery map lists all 30 categories ('·' = none) | No explicit coverage figure |
| 7.3 | Difficulty progression | Partial | `byDifficulty`, map columns L1–L5 | Static snapshot; no progression over time |
| 7.3 | Knowledge retention | Fully | `reviewInsight.retention` | |
| 7.3 | Review queue | Fully | `reviewInsight` (`QueueCounts`) | |
| 7.3 | Personal records | Partial | `bestScore` only | No records (longest streak, fastest drill, best puzzle times…) |
| 7.3 | Learning calendar | Partial | `Timeline` (per active day, last 60) | Not a calendar view |
| 7.3 | Strong and weak categories | Fully | `perf-strongest`, `perf-weakest` | |
| 7.3 | Puzzle-specific performance | Fully | `perf-puzzles` (incl. six logic kinds) | |
| 7.3 | Computer science performance | Partial | CS categories in category filter, bars and mastery map | CS sessions are `activity:'math'`; the "Mathematics" totals include CS answers; no CS section or filter |
| 7.3 | Valid denominators; explain missing evidence | Fully | `perf.definitions`, `ins.*Note`, `perf.notEnough` | |
| 7.3 | Assisted not shown as mastery; puzzle scales kept apart | Fully | mastery rules; separate puzzle table | |
| 7.3 | Existing date/activity filters | Fully | `PerformancePage.tsx` filters | |
| 7.3 | Lightweight, accessible, bilingual charts | Fully | SVG/table charts with text alternatives | |

## 7.4 My Workspace

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 7.4 | Favorites | Different | separate `Favorites.tsx` page | Not inside the Workspace |
| 7.4 | Mistake Bank | Different | separate `ReviewPage.tsx` | Not inside the Workspace |
| 7.4 | Saved exercise collections | Fully | `workspace.ts` `createCollection`; `WorkspacePage.tsx` | |
| 7.4 | Saved examination templates | Fully | `ws-templates` | |
| 7.4 | Saved puzzle configurations | Different | `LogicPage.tsx` saved puzzles (LocalStorage, ≤20) | Logic puzzles only; not in Workspace, not synced |
| 7.4 | Saved workbook templates | Different | `Workbook.tsx` `algevia.workbook.templates` (LocalStorage) | Only on the Workbook page; not synced |
| 7.4 | Personal notes | Fully | `NOTE_KIND`, `note-editor` | |
| 7.4 | Learning goals | Fully | `ws-goals` (summary; edited on Home) | |
| 7.4 | Pending reviews | Different | shown on Home and Mistake Bank | Not in Workspace |
| 7.4 | Unfinished sessions | Not impl. | — | Not in Workspace; only an unfinished test on Home/test page |
| 7.4 | Recent activities | Different | Home `home-recent`, Dashboard "Recently used categories", History | Not in Workspace |
| 7.4 | Named collections (PhD, Linear Algebra, SQL, Discrete…) | Fully | free-named collections | |
| 7.4 | Exercise in multiple collections | Fully | collections hold refs; no exclusivity | |
| 7.4 | Edit/organise without duplicating records | Fully | refs only (`MAX_COLLECTION` 150), rename/remove | No reordering or folders/tags |
| 7.4 | Notes may reference exercises | Fully | `Note.ref?: MathRef` | |
| 7.4 | Notes may reference categories | Not impl. | — | |
| 7.4 | Notes may reference results | Not impl. | — | |
| 7.4 | Notes may reference puzzle configurations | Not impl. | — | |
| 7.4 | Notes may reference learning topics | Not impl. | — | Only free-text title |
| 7.4 | Safe plain text | Fully | plain text rendering | |
| 7.4 | Offline + owner-controlled sync | Fully | `algevia-results` items; separate opt-in, migration 0006 | |

## 8 Mathematics library expansion (general)

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 8 | 51,000 protected baseline | Fully | `registry.ts` `CATEGORIES`, `TOTAL_TARGET`; dataset 2.1.0 untouched (D-65) | Byte-identity not re-hashed in this audit |
| 8 | ~100,000 verified exercises milestone | Fully | 51,000 + 10,500 + 6,000 + 32,500 (`M32_TOTAL_TARGET`, dataset 3.2.0, Release O, D-77) = 100,000 | Reached in Release O; every record SymPy-checked and step-re-derived |
| 8 | No inflation (duplicates, puzzles, CS) | Fully | separate `CS_CATEGORIES`, fingerprints, D-65/D-66 | |

### 8.1 Priority domains (each)

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 8.1.1 | Discrete Mathematics | Fully | C18, C20; C34 set operations, C35 graph theory (3.2.0) | Release O |
| 8.1.2 | Mathematical Logic | Fully | C32 `propEngine` (3.2.0) | Truth values, truth tables, tautologies, equivalence, satisfiability; no proofs (never auto-verified) |
| 8.1.3 | Boolean Algebra | Fully | C33 `boolEngine` (3.2.0); CS02 stays CS | Canonical forms, minterms/maxterms, inclusion–exclusion |
| 8.1.4 | Number Systems | Fully | C15 `baseEngine` (bases 2–13 → base 10) | Conversions into base 10 only |
| 8.1.5 | Set Theory | Fully | C20; C34 `setEngine` (3.2.0, set answers) | Operations, complements, set-builder, three sets |
| 8.1.6 | Probability | Deferred | — | D-65: "left for later" (answers are fractions) |
| 8.1.7 | Statistics | Fully | C24 `statEngine` (3.2.0) | Descriptive statistics; rational answers |
| 8.1.8 | Combinatorics | Fully | C18 `combEngine` (500) | Smaller quota (D-65) |
| 8.1.9 | Graph Theory | Fully | C35 `graphEngine` (3.2.0) | Handshake, Dijkstra, MST, matrix-tree theorem, walks |
| 8.1.10 | Eigenvalues and Eigenvectors | Fully | C19 eigenvalues; C36 L3 eigenvectors (3.2.0, tuple answers) | |
| 8.1.11 | Extended Linear Algebra | Fully | C36 `linalgEngine` (3.2.0) | Rank, inverse entries, eigenvectors, projections, powers |
| 8.1.12 | Quadratic Equations | Not impl. | — | |
| 8.1.13 | Exponents and Logarithms | Fully | C25 `expoEngine` (3.2.0) | |
| 8.1.14 | Sequences and Series | Fully | C26 `seqEngine` (3.2.0) | Arithmetic, geometric, infinite sums, repeating decimals |
| 8.1.15 | Numerical Methods | Fully | C12; C31 `numerEngine` (3.2.0) | Bisection, Newton, secant, trapezoid, Simpson — exact values the methods produce |
| 8.1.16 | Calculus | Fully | C27 `diffEngine`, C28 `integEngine` (3.2.0) | Polynomial and rational functions; no transcendental integrals |
| 8.1.17 | Optimisation / Linear Programming | Fully | C30 `optEngine` (3.2.0) | Two-variable LP, calculus optimisation |
| 8.1.18 | Number Theory | Fully | C16 modular arithmetic, C17 GCD/LCM | Elementary scope |
| 8.1.19 | Trigonometry | Fully | C29 `trigEngine` (3.2.0, a + b√d and set answers) | |
| 8.1.20 | Complex Numbers | Not impl. | — | |

### 8.2 Requirements for every new category

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 8.2 | Purpose, scope, subcategories, levels, templates, constraints defined | Fully | `docs/MATH_DATASET_32.md` (purpose, levels, prerequisites, answer form, checks per category), `docs/MATHEMATICAL_CATEGORY_REGISTRY.md` | Written out for 3.2.0; earlier datasets keep the registry table |
| 8.2 | Worked-solution and independent-verification strategy | Fully | engines' `runChecks`; `verify/steps_ext.py`; D-65 | |
| 8.2 | Identity, fingerprint, dedup rules | Fully | engine `canonical`/fingerprint; `docs/DUPLICATE_POLICY.md` | |
| 8.2 | Deterministic seeded generation | Fully | `core/rng.ts`; `unit/math-ext.test.ts` | |
| 8.2 | Exact rational arithmetic where applicable | Fully | `core/rational.ts`, `detM(...)` in C19 verifier | |
| 8.2 | Symbolic-expression answers | Not impl. | `learning/assess.ts` shapes | |
| 8.2 | Irrational-number answers | Fully | answer form `num` in Q(√d) (D-72); C21, C29 | |
| 8.2 | Complex-number answers | Not impl. | — | |
| 8.2 | Approximate answers (new domains) | Not impl. | — | Only baseline C12 tolerance |
| 8.2 | Proof-style answers | Not impl. | — | |
| 8.2 | Structured output | Partial | `{values}` (C19), `{sequence}` (CS) | Integer lists only |
| 8.2 | Do not force new subjects into integer-only model | Fully | answer forms (D-72) used by 3.1.0 and 3.2.0: rationals, surds, sets, tuples, choices | |
| 8.2 | Backward-compatible schema extension | Fully | `schemas/exercise.schema.json` `{value}`/`{values}`/`{sequence}` | |
| 8.2 | Review workflow for proof/unassessable answers | N/A | `assess.ts` "unassessable" never scored | No proof-oriented categories exist |
| 8.2 | Verify assumptions, domains, answers, steps, boundaries, difficulty, instructions, AR/EN | Fully | TS verifiers + `verify_corpus_sympy.py` + `steps_ext.py` | Not executed in this audit |

### 8.3 Independent verification

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 8.3 | SymPy where applicable; genuinely independent path | Fully | `verify/verify_corpus_sympy.py --root mathematics-ext/manifest.json`; TS verifiers by other methods | |
| 8.3 | Answer verification | Fully | same | |
| 8.3 | Step-level verification | Fully | `verify/steps_ext.py` | |
| 8.3 | Degenerate-case detection | Fully | e.g. `discrete.ts` `positiveInteger`, `countMatchesSize` checks | |
| 8.3 | Invalid-domain detection | Fully | verifier checks per engine | Not exhaustively reviewed |
| 8.3 | Duplicate detection | Fully | fingerprints in build | |
| 8.3 | Seed reproducibility | Fully | `unit/math-ext.test.ts` | |
| 8.3 | Cross-engine consistency | Fully | TS ↔ SymPy ↔ step checker | |
| 8.3 | No publication with unresolved failures | Fully | CI/gate run both datasets (claimed) | Not run here |

### 8.4 Corpus versioning

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 8.4 | 220 chunks byte-identical; ids/fingerprints kept | Fully | D-65; `unit/data-schema.test.ts` | Not re-hashed here |
| 8.4 | Separate versioned datasets | Fully | `public/data/mathematics-ext/manifest.json` (`kind:"extension"`), `cs/manifest.json` (`kind:"domain"`) | |
| 8.4 | Distinguish baseline corpus | Fully | `Dashboard.tsx` `dash.verifiedSplit` | |
| 8.4 | Distinguish new verified corpus | Fully | `dash.newDataset` | |
| 8.4 | Distinguish on-demand generated | Fully | `dash.generators` | |
| 8.4 | Distinguish CS corpus | Fully | `dash.csVerified`, `dash.csDataset` | |
| 8.4 | Distinguish puzzle generators | Fully | `dash.sudoku`, `dash.crosswords` | Logic puzzles not listed on that card |
| 8.4 | Displayed count = verified published records | Fully | `verifiedOf(root)` from manifests | |
| 8.4 | Selective download; no massive auto-download | Fully | `SettingsPage.tsx` per-category cache download | |
| 8.4 | Continue supporting 2.1.0 | Fully | `registry.ts` baseline unchanged | |

### 8.5 Advanced generation options (AUD-014)

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 8.5 | Numeric ranges | Different | `engines/math/options.ts` `answerMin/answerMax` | Filters accepted exercises by answer range; does not set input ranges (D-65 "filter, never steer") |
| 8.5 | Positive and negative values | Different | `allowNegative` | Applies to answer entries only |
| 8.5 | Inclusion/exclusion of zero | Different | `allowZero` | Answer entries only |
| 8.5 | Matrix dimensions | Fully | `dimension` | Filter |
| 8.5 | Number of variables | Fully | `unknowns` | Filter |
| 8.5 | Equation forms | Partial | `subcategory` | No separate form option; only via subcategory |
| 8.5 | Subcategories | Fully | `subcategory` | |
| 8.5 | Difficulty | Fully | level selector | |
| 8.5 | Answer constraints | Fully | answer range/sign/zero | |
| 8.5 | Validate, reject impossible combos without hanging | Fully | `BatchResult.exhausted`; `unit/gen-options.test.ts`; hang-guard | Panel only for generated single-category batches (`src/ui/GenOptions.tsx`) |

## 9 Computer Science

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 9 | Separate domain "Computer Science / علوم الحاسب" | Fully | `CS_CATEGORIES`, `nav.cs` both languages, route `cs` | |
| 9 | Not counted toward mathematics milestone | Fully | `CS_TOTAL_TARGET` separate; Dashboard card | (But learning stats merge CS into "Mathematics", see 7.3) |

### 9 Subject areas (each)

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 9.s1 | Number systems and binary arithmetic | Fully | CS01 `bitsEngine` (`engines/cs/systems.ts`) | |
| 9.s2 | Boolean algebra and logic gates | Fully | CS02 `logicEngine` | Expressions/truth tables; no gate diagrams |
| 9.s3 | SQL | Partial | CS03 `sqlEngine` (`engines/cs/sql.ts`) | Result prediction for one table; see SQL rows |
| 9.s4 | Relational database design | Not impl. | — | |
| 9.s5 | Database normalisation | Not impl. | — | |
| 9.s6 | Algorithms | Partial | CS04 `algoEngine` | Sorting/searching traces only |
| 9.s7 | Algorithm complexity | Not impl. | — | ROADMAP row D: "not included" (not integer); no follow-up task |
| 9.s8 | Data structures | Fully | CS05 `dsEngine` (stack, queue, BST, min-heap) | |
| 9.s9 | Operating systems | Partial | CS06 only | Scheduling only |
| 9.s10 | CPU scheduling | Fully | CS06 `schedEngine` (FCFS, SJF, SRTF, RR) | |
| 9.s11 | Memory-management algorithms | Not impl. | — | |
| 9.s12 | Networking | Partial | CS07 only | Subnetting only |
| 9.s13 | IPv4 subnetting and CIDR | Fully | CS07 `netEngine` | |
| 9.s14 | Educational cryptographic mathematics | Not impl. | — | (C16 modular inverse in maths is related, not crypto) |
| 9.s15 | Automata theory | Partial | CS08 `dfaEngine` (`engines/cs/theory.ts`) | DFAs only |
| 9.s16 | Formal languages | Partial | CS08 counts accepted strings | Regular languages via DFAs only |
| 9.s17 | Software engineering | Not impl. | — | |
| 9.s18 | Programming fundamentals | Partial | CS09 `traceEngine` | Through tracing only |
| 9.s19 | Code tracing | Fully | CS09 | |
| 9.s20 | Debugging and error identification | Not impl. | — | |

### 9 Question formats (each)

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 9.f1 | Exact numerical answers | Fully | `{value}` (`engines/cs/common.ts` `value`) | |
| 9.f2 | Structured answers | Partial | `{sequence}` | Integer lists only |
| 9.f3 | Multiple choice | Not impl. | `learning/assess.ts` has no choice shape | |
| 9.f4 | Multiple selection | Not impl. | — | |
| 9.f5 | Ordering | Different | typed `{sequence}` (e.g. array after a pass) | No ordering interaction |
| 9.f6 | Matching | Not impl. | — | |
| 9.f7 | Code traces | Fully | CS09 | |
| 9.f8 | Query-result prediction | Fully | CS03 | |
| 9.f9 | Truth tables | Fully | CS02 levels 3–4 (column as sequence) | |
| 9.f10 | Graph and state-machine questions | Partial | CS08 DFA runs; CS05 tree traversals | No general graph questions |
| 9.f11 | Worked examples | Fully | `solutionSteps`; `verify/steps_cs.py` | |
| 9 | Answers and explanations; deterministic generation/verification | Fully | CS engines + `steps_cs.py` + `unit/cs.test.ts` | |
| 9 | Curated reviewed banks for conceptual questions | Not impl. | — | Conceptual areas were omitted instead |

### 9 SQL practice

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 9.sql | Local interactive SQL environment ("if practical") | Not impl. | — | D-66: no SQL runs in the app |
| 9.sql | Synthetic educational datasets | Fully | `sql.ts` `emp` table per record | One table only |
| 9.sql | SELECT | Fully | `sql.ts` | |
| 9.sql | WHERE | Fully | `sql.ts` | |
| 9.sql | JOIN | Not impl. | — | |
| 9.sql | GROUP BY | Fully | `groupByMax` | |
| 9.sql | HAVING | Not impl. | — | |
| 9.sql | ORDER BY | Not impl. | — | |
| 9.sql | Aggregations | Fully | COUNT/SUM/MAX/MIN/AVG | |
| 9.sql | Subqueries | Fully | `subqueryAverage`, derived table | |
| 9.sql | Common table expressions | Not impl. | — | |
| 9.sql | Window functions | Not impl. | — | |
| 9.sql | Query-result comparison | Different | result prediction only | No comparison of an owner-written query |
| 9.sql | Sandbox isolated from D1 / no production SQL | Fully | `verify/steps_cs.py` sqlite3 `:memory:` offline only | |

### 9 Programming practice

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 9.p | Code reading | Fully | CS09 | |
| 9.p | Output prediction | Fully | CS09 (`print` line) | |
| 9.p | Algorithm tracing | Fully | CS04, CS06 | |
| 9.p | Complexity analysis | Not impl. | — | Excluded (ROADMAP D) |
| 9.p | Error identification | Not impl. | — | |
| 9.p | Conceptual programming exercises | Not impl. | — | |
| 9.p | No arbitrary code execution | Fully | closed AST interpreter in `theory.ts` `runProgram`; no eval in `src/` | |

### 9 Integration

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 9.i | Browse | Fully | `Practice.tsx` `domain="cs"`, activity `browse` | |
| 9.i | Practice | Fully | same | |
| 9.i | Test | Fully | `TestRunner` on CS page | |
| 9.i | Mistake Bank | Fully | `collectEvents` (activity `math`) | |
| 9.i | Smart Practice | Fully | `SmartPage.tsx` `ALL_CATEGORIES` | |
| 9.i | Results History | Fully | `HistoryPage.tsx` `ALL_CATEGORIES` | |
| 9.i | Performance Dashboard | Partial | category rows/map only | CS merged into "Mathematics" totals; no CS filter |
| 9.i | Personal collections | Fully | same Practice component (`ws.addToCollection`) | |
| 9 | Arabic and English | Fully | strings.ts | |

## 10 Graphing & Visualisation

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 10 | Dedicated section | Fully | `#/viz`, `ui/pages/VizPage.tsx` | |
| 10.f | Function Plotter | Fully | `FunctionsTool`, `ui/viz/Plot.tsx` | Up to three functions |
| 10.f | Equation Visualizer | Partial | intersections of f and g | No dedicated equation view |
| 10.f | Cartesian coordinates | Fully | `Plot.tsx` | |
| 10.f | Function intersections | Fully | `viz.fn.meet`, `numeric.ts` `roots` | Numerical |
| 10.f | Roots and intercepts | Fully | `viz.fn.roots`, `viz.fn.yint` | |
| 10.f | Domain and range | Partial | `VizPage.tsx` `range` (sampled over visible window, `undefinedPart`) | No domain analysis; range only over the view |
| 10.f | Adjustable parameters | Fully | `PARAMS` a, b, c sliders | |
| 10.la | Matrix Visualizer | Fully | `LinearTool` | 2×2 only |
| 10.la | Vector Visualizer | Fully | `LinearTool` vectors | 2-D |
| 10.la | Vector addition | Fully | drawn `u+v` | |
| 10.la | Dot products | Fully | `models.ts` `dot`, `lin-dot` | |
| 10.la | Cross products | Partial | `models.ts` `cross` (z-component of 2-D) | No 3-D cross product |
| 10.la | Linear transformations | Fully | `apply` on the grid | |
| 10.la | Matrix multiplication | Partial | `mul2`, `AB = …` TeX | Numeric 2×2 only; not visualised as composition |
| 10.la | Eigenvectors and eigenvalues | Fully | `eigen2`, `lin-eigen` | 2×2 |
| 10.la | Geometric determinant | Fully | `det2`, `viz.lin.detPos/Neg/Zero` | |
| 10.c | Limits | Fully | `limitTable` | Numerical evidence |
| 10.c | Derivative and tangent | Fully | symbolic derivative, tangent/secant | |
| 10.c | Definite integral | Fully | `integrate`, `adaptiveSimpson` | |
| 10.c | Area approximation | Fully | `ruleShapes` | |
| 10.c | Numerical integration | Fully | Riemann/trapezoid/Simpson | |
| 10.p | Dice and coin simulations | Fully | `ProbabilityTool`, `simulateTrials` | |
| 10.p | Probability distributions | Partial | `distribution` (sum of n dice / n coins) | No other distributions |
| 10.p | Histograms | Fully | `histogram` | |
| 10.p | Sampling | Partial | seeded sample of trials | No sampling-distribution demonstration |
| 10.p | Descriptive statistics | Fully | `describe` | |
| 10.p | Conditional probability | Fully | `exactEvent`, `viz.prob.given` | |
| 10.d | Truth tables | Fully | `TruthTool`, `truthTable` | |
| 10.d | Logic gates | Not impl. | — | No gate diagrams/simulator |
| 10.d | Graph Theory Visualizer | Fully | `GraphTool`, `parseGraph` | ≤12 nodes |
| 10.d | Nodes and edges | Fully | edge-list input | |
| 10.d | Graph traversal | Fully | `bfs`, `dfs` | |
| 10.d | Shortest path | Fully | `dijkstra` | |
| 10.d | Automata | Fully | `AutomatonTool`, `DFAS` | Four preset DFAs |
| 10.r | Interactive, responsive, bilingual | Fully | E2E "graphing and visualisation" (360 px Arabic) | E2E not run here |
| 10.r | Accurate maths; documented approximations | Fully | `unit/viz.test.ts`; `viz.*Method` notes | |
| 10.r | Safe parsing, no eval, bounded | Fully | `viz/expr.ts` whitelist parser; no `eval`/`new Function` in `src/` | |
| 10.r | Offline; lightweight deps | Fully | no new dependency (D-67) | |

## 11 Puzzles

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 11 | Preserve Sudoku, Crosswords, Word Search | Fully | `engines/puzzles/*`, pages | |
| 11 | Original implementations, no copied assets | Fully | D-68 | Not legally audited |
| 11.A | Kakuro-style | Fully | `engines/logic/kakuro.ts` | |
| 11.A | Nonogram | Fully | `nonogram.ts` | |
| 11.A | Arithmetic Cage | Fully | `cages.ts` | |
| 11.A | Futoshiki | Fully | `futoshiki.ts` | |
| 11.A | Magic Squares | Fully | `magic.ts` | |
| 11.A | Cryptarithms | Fully | `cryptarithm.ts` | |
| 11.B | Hidato-style | Deferred | — | D-68 / ROADMAP V3-F2 |
| 11.B | Numbrix-style | Deferred | — | V3-F2 |
| 11.B | Number Search | Deferred | — | V3-F2 |
| 11.B | Logic Grid | Deferred | — | V3-F2 |
| 11.B | Pattern Recognition | Deferred | — | V3-F2 |
| 11.C | Mine-detection logic | Deferred | — | V3-F3 |
| 11.C | Sliding Puzzle | Deferred | — | V3-F3 |
| 11.C | Memory Game | Deferred | — | V3-F3 |

Core features below were checked for the six group-A kinds (`ui/logic/LogicPlay.tsx`, `ui/pages/LogicPage.tsx`);
Sudoku/crosswords/word search were not re-audited.

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 11.cf | Local generation | Fully | `generateLogic` | |
| 11.cf | Difficulty selection | Fully | `logic-level` | |
| 11.cf | Reproducible seed / identity | Fully | `#/logic?k=&l=&s=`, ids `KAK-L…` | |
| 11.cf | Guaranteed valid solutions | Fully | solver must equal generator solution | |
| 11.cf | Independent solution checking | Fully | `check*` rule checkers | |
| 11.cf | Uniqueness verification | Fully | solvers count to 2; `unit/logic.test.ts` brute force | |
| 11.cf | Mouse | Fully | pointer handlers | |
| 11.cf | Touch | Fully | pointer events, drag paint | |
| 11.cf | Keyboard | Fully | `onKeyDown` | |
| 11.cf | Hints | Fully | `logic-hint` | |
| 11.cf | Solution reveal | Fully | `logic-reveal` | |
| 11.cf | Restart | Fully | `logic-restart` | |
| 11.cf | New puzzle | Fully | `logic-new` | |
| 11.cf | Completion detection | Fully | rule checker | |
| 11.cf | Active elapsed time | Fully | `logic-time` | |
| 11.cf | Personal results | Fully | puzzle sessions; `perf-puzzles` | |
| 11.cf | Historical replay | Fully | `HistoryPage.tsx` regenerates `LogicPlay` | |
| 11.cf | Favourites / saved configurations | Fully | `logic-save`, `logic-saved` (≤20, LocalStorage) | Not synced |
| 11.cf | Offline play | Fully | local generation | |
| 11.cf | Arabic and English | Fully | strings; Arabic-Indic digits | |
| 11 | Results in learning history; distinct from grades | Fully | migration 0007 `puzzle_sessions`; puzzle table separate | |
| 11.pr | Printable question sheets | Fully | `pdf/logic.ts`, workbook `type:'logic'` | Group A only |
| 11.pr | Compact answer keys | Fully | `keyLayout` compact | |
| 11.pr | Workbook Builder integration | Fully | `Workbook.tsx` | |
| 11.pr | Page orientation | Fully | portrait/landscape | |
| 11.pr | Adjustable margins | Fully | `MARGIN_RANGE` 0–30 | |
| 11.pr | Multiple puzzles per page | Fully | 1/2/4/6 per page | |
| 11.pr | Correct pagination | Fully | `logicArrangement`; `unit/pdf-logic.test.ts` | |
| 11.pr | Clear puzzle identifiers | Fully | `itemLabel(o, n, p.id, L…)` in `pdf/workbook.ts` | |

## 12.1 Workbook Builder

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 12.1 | Saved templates | Fully | `Workbook.tsx` `TEMPLATES` | LocalStorage, ≤20, device only |
| 12.1 | Named templates | Fully | `saveTemplate(name)` | |
| 12.1 | Mixed puzzle workbooks | Fully | multiple section types | |
| 12.1 | Existing puzzle types | Fully | `SECTION_TYPES` | |
| 12.1 | New printable puzzle types | Partial | `type:'logic'` (six group-A kinds) | Group B/C not built |
| 12.1 | Reusable section configurations | Fully | sections stored in templates | Whole-template reuse, not per-section presets |
| 12.1 | Reorder and remove sections | Fully | ArrowUp/ArrowDown/Trash2 controls | |
| 12.1 | Custom cover title | Fully | `coverTitle` | |
| 12.1 | Table of contents | Fully | `contents: true` with cover | Only when the cover is enabled |
| 12.1 | Difficulty distribution | Partial | level or `'mixed'` (levels 1–5 in turn) | No custom distribution |
| 12.1 | Independent answer-key layouts | Fully | `answerKey` none/appended/separate × `keyLayout` | |
| 12.1 | Page layout preview | Fully | `pdf-preview` iframe | Preview of the built PDF (after building) |
| 12.1 | Puzzle spacing | Fully | `spacing` compact/standard/wide | |
| 12.1 | Ink-saving mode | Fully | `inkSaving` | |
| 12.1 | Page orientation | Fully | `orientation` | |
| 12.1 | Margins including zero | Fully | `MARGIN_RANGE.min = 0` | |
| 12.1 | A4 and existing paper formats | Fully | A4, Letter | |
| 12.1 | Rebuild from seeds and settings | Fully | `HistoryEntry` seed + config | |
| 12.1 | Configuration history | Fully | `HISTORY` (last 10) | |
| 12.1 | Preserve Sudoku 1–9 per page | Fully | `pdf/layout.ts` `SUDOKU_PER_PAGE` | |
| 12.1 | Preserve portrait/landscape | Fully | | |
| 12.1 | Preserve 0–30 mm margins | Fully | `MARGIN_RANGE` | |
| 12.1 | Preserve compact/standard/full keys | Fully | `KeyLayout` | |
| 12.1 | Preserve AR/EN PDF rendering | Fully | `pdf/bidi.ts`; `unit/pdf-bidi.test.ts`, `pdf-fonts.test.ts` | Not run here |
| 12.1 | Preserve identifiers and key mapping | Fully | `itemLabel` | |
| 12.1 | Preserve PDF quality | Fully | vector outlines (D-69) | Not visually checked |
| 12.1 | No mathematics PDF export | Fully | no PDF path in `Practice.tsx` | |

## 12.2 Dictionaries

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 12.2 | Improve AR/EN dictionaries and clues; review AUD-029 | Fully | `public/data/dictionaries/ar-3.json` (930), `en-3.json` (437); `scripts/data/build_dictionaries.py`; `unit/dictionaries.test.ts` | |
| 12.2 | Themes: general, mathematics, CS, science, geography, technology, animals, nature, education, history, vocabulary | Fully | `category` counts in both 3.0 files (all 11 present; Arabic CS = `computing`) | |
| 12.2 | Spelling, semantic accuracy, ambiguity | Fully | `corrections-3.json` (76 corrections, D-69) | Model-assisted review; not re-reviewed here |
| 12.2 | Duplicates | Fully | build dedups normalised words | |
| 12.2 | Unicode normalisation, Arabic letters | Fully | `norm_ar` (NFC, diacritics, tatweel), `norm_en` | |
| 12.2 | Word length | Fully | `length` field, validity test | |
| 12.2 | Theme consistency | Fully | `categoryAr/categoryEn` labels | |
| 12.2 | Redistribution rights, provenance | Fully | `source`, `license` per entry | |
| 12.2 | Offline | Fully | static JSON | |

## 13 Feedback notebook

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 13 | Feedback title | Not impl. | `learning/feedback.ts` `FeedbackNote` has no title | |
| 13 | Description | Fully | `text` (≤4,000) | |
| 13 | Related page or module | Fully | `area` (route name) | |
| 13 | Category | Different | `FEEDBACK_TYPES = bug, idea, content, other` | Four types instead of the seven suggested |
| 13 | Priority | Not impl. | — | |
| 13 | Date | Fully | `createdAt`, shown and exported | No updated date shown |
| 13 | Status | Different | `FEEDBACK_STATUSES = open, done` | Two states instead of four |
| 13 | Search and filtering | Partial | `FeedbackPage.tsx` status filter (open/done/all) | No text search; no filter by type or page |
| 13 | Export JSON or Markdown | Fully | `feedbackJson`, `feedbackMarkdown`; `unit/feedback.test.ts` | |
| 13.c | Category: Bug | Fully | type `bug` ("Problem") | |
| 13.c | Category: Usability | Not impl. | — | |
| 13.c | Category: Mathematics | Different | type `content` | Generic "Content" |
| 13.c | Category: Puzzle | Not impl. | — | |
| 13.c | Category: Performance | Not impl. | — | |
| 13.c | Category: Printing | Not impl. | — | |
| 13.c | Category: Feature request | Different | type `idea` | |
| 13.s | Status: Open | Fully | `open` | |
| 13.s | Status: In progress | Not impl. | — | |
| 13.s | Status: Resolved | Different | `done` | |
| 13.s | Status: Deferred | Not impl. | — | |
| 13 | Export for future Claude Code sessions | Fully | Markdown export | |
| 13 | No GitHub issues / no transmission | Fully | kind `feedback` not in `ITEM_KINDS` (`cloud/protocol.ts`) | |
| 13 | Local-first, lightweight | Fully | IndexedDB `items` store | |

## 14 Navigation and Home

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 14 | Home | Fully | `ui/nav.ts` `dashboard` | |
| 14 | Mathematics | Fully | `math`, `mixed` | |
| 14 | Computer Science | Fully | `cs` | |
| 14 | Puzzles | Fully | group `navg.puzzles` | |
| 14 | Smart Practice | Fully | `smart` | |
| 14 | Tests | Different | test mode inside Mathematics / Mixed / CS pages | No Tests entry or page |
| 14 | Performance | Fully | `performance` | |
| 14 | Results History | Fully | `history` | |
| 14 | Workbook Builder | Fully | `workbook` | |
| 14 | Graphing & Visualisation | Fully | `viz` | |
| 14 | My Workspace | Fully | `workspace` | |
| 14 | Settings | Fully | `settings` | |
| 14 | Navigation groups; routes preserved; no duplicate pages | Fully | `NAV_GROUPS`, `ROUTES` | |
| 14.h | Continue learning | Partial | `TodayCard.tsx` `home-resume` | Unfinished tests only |
| 14.h | Recommended practice | Fully | `home.recommended` | |
| 14.h | Reviews due | Fully | `home.reviews` | |
| 14.h | Daily Challenge | Fully | `home.daily` | |
| 14.h | Recent activity | Fully | `home-recent`, `dash.recent` | Minimal: last activity time and recent categories |
| 14.h | Learning goals | Fully | `home.goals` | |
| 14.h | Quick access to mathematics and CS | Fully | `home-sections` (all routes) | CS is missing from the "quick" link row, present in Sections |
| 14.h | Quick access to puzzles | Fully | quick row + Sections | |

## 15–16 UI standards and data architecture (summary rows)

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 15 | Bilingual, RTL/LTR, dark/light, responsive, keyboard, states | Fully | `unit/i18n-coverage.test.ts`; E2E at 360–375 px | Uncertain: not re-audited page by page |
| 16 | Static data: baseline, new maths, CS, dictionaries as versioned JSON | Fully | `public/data/*` manifests | |
| 16 | Local mutable data (history, marks, goals, collections, notes, templates, puzzle results, feedback) | Fully | `learning/store.ts` (`algevia-results`); workbook templates/saved puzzles in LocalStorage | |
| 16 | Cloud: settings, favourites, results, selected workspace records; additive migrations | Fully | `cloud/worker/migrations/0006_personal_items.sql`, `0007_puzzle_sessions.sql` | Sync protocol not re-audited |
| 16 | No new private category uploaded silently; corpus not in D1 | Fully | separate workspace opt-in; feedback never synced | |

## 20 README

| Ref | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 20 | README reflects cloud architecture, learning assessment, puzzle types, features | Fully | `README.md` "What it does" (Releases A–H, Worker + D1, six logic types) | Does not state that groups B/C, most 8.1 domains or 11 CS areas are missing |

---

## Summary counts (rows above)

| Status | Rows |
|---|---:|
| Fully implemented | 322 |
| Partially implemented | 37 |
| Deferred (explicit decision) | 10 |
| Not implemented | 52 |
| Implemented differently | 19 |
| Not applicable | 2 |
| **Total** | **442** |

(Counts produced by tallying the Status column of this file. Many "Fully" rows are fine-grained sub-bullets of
well-built features (Mistake Bank, scheduling, puzzles group A, workbook); the gaps are concentrated in 8.1, 8.2, 9,
11 B/C, 13 and parts of 7.3/7.4. Tests were read, not run.)

## Most significant gaps

1. **Mathematics domains (8.1):** only 6 of 20 priority domains have real verified content (number systems, number
   theory, combinatorics fully; discrete maths, sets, eigenvalues partly). 11 are not implemented and not deferred by any
   decision (logic, graph theory, extended linear algebra, quadratics, exponents/logs, sequences, numerical methods,
   calculus, optimisation, trigonometry, complex numbers); probability/statistics are deferred (D-65). Total 61,500 vs
   the ~100,000 milestone.
2. **Answer model (8.2):** still integer-only. The brief says not to force new subjects into it; the project avoided
   non-integer subjects instead. No symbolic, irrational, complex, approximate or proof-style answers.
3. **Computer Science (9):** 6 of 20 areas are fully covered, 7 partly, 7 missing (DB design, normalisation,
   complexity, memory management, crypto maths, software engineering, debugging). There is no multiple-choice,
   multi-select or matching format, and no interactive SQL. JOIN, HAVING, ORDER BY, CTEs and window functions are absent.
4. **Puzzles (11):** groups B and C (8 types) are deferred to V3-F2/V3-F3. Even so, D-70 and the release notes say the
   3.0 programme is "complete".
5. **Feedback notebook (13):** no title and no priority. There are 4 types instead of the 7 categories and 2 statuses
   instead of 4. Filtering is by status only, with no search.
6. **Dashboard 2.0 (7.3):** speed trend is missing. Accuracy trend, final accuracy, personal records, calendar,
   coverage and difficulty progression are only partial. **CS answers are counted inside the "Mathematics"
   performance totals** (`activity:'math'`), and there is no CS breakdown.
7. **Workspace (7.4):** favourites, the Mistake Bank, pending reviews, recent activity, saved puzzle configurations and
   workbook templates live elsewhere and are not gathered in the Workspace. There are no unfinished sessions there.
   Notes can only reference exercises.
8. **Smaller items:**
   - Smart Practice has no session-duration setting.
   - "Continue" resumes unfinished tests only.
   - The test builder has no custom difficulty distribution and no comparison of results.
   - Generation options filter answers instead of setting input ranges.
   - Visualisation has no logic gates and no 3-D cross product, matrix multiplication is shown as numbers only, and
     domain and range analysis is limited.
   - "Tests" has no navigation entry of its own.

## Status after Release K (D-73, 2026-12-19)

The tables above record the state found by Release I and are kept as they were. These rows changed in Release K
(evidence: `src/engines/cs/{advsql,complexity,dbdesign,memory,crypto,network,software}.ts`, `scripts/verify/
steps_cs11.py`, `src/sandbox/`, `src/workers/sql.worker.ts`, `src/learning/metrics.ts`).

| Ref | Requirement | Status now | Evidence | Still missing |
|---|---|---|---|---|
| 7.3, 9.i | Computer science performance | Fully | Performance: separate Mathematics and Computer Science cards (`domain` filter) | — |
| 9.s3 | SQL | Fully | CS03 + CS10 | — |
| 9.s4 | Relational database design | Partial | CS12 keys and closures | ER design, decomposition |
| 9.s5 | Database normalisation | Partial | CS12 highest normal form (1NF–BCNF), prime attributes | Decomposition steps |
| 9.s7 | Algorithm complexity | Fully | CS11 counts and Big-O (multiple choice) | — |
| 9.s9 | Operating systems | Partial | CS06 scheduling, CS13 memory | Processes, synchronisation |
| 9.s11 | Memory-management algorithms | Fully | CS13 paging, FIFO/LRU/OPT | — |
| 9.s12 | Networking | Partial | CS07 subnetting, CS15 error detection and Go-Back-N | Routing, protocols |
| 9.s14 | Educational cryptographic mathematics | Fully | CS14 | — |
| 9.s17 | Software engineering | Partial | CS16 cyclomatic complexity, paths, failing tests | Design and process topics |
| 9.s20 | Debugging and error identification | Partial | CS16 buggy output, failing test | Bugs in more task kinds |
| 9.f2 | Structured answers | Partial | `{sequence}`, `choice` | Records and tables as answers |
| 9.f3 | Multiple choice | Fully | answer form `choice` (CS11, CS12, CS16) | — |
| 9.f4, 9.f6 | Multiple selection, matching | Not impl. | — | Both |
| 9.sql | Local interactive SQL environment | Fully | sql.js in a worker, fresh in-memory database, read-only, one SELECT, 3 s, 100 rows | — |
| 9.sql | JOIN, HAVING, ORDER BY, CTEs, window functions | Fully | CS10 | — |
| 9.sql | Query-result comparison | Different | the owner's query runs and shows its result | No automatic comparison with the expected result |
| 9.sql | Sandbox isolated from D1 | Fully | no storage or network access in the worker; `sqlite3 :memory:` offline | — |


## Status after Release L (D-74, 2026-12-19)

These rows changed in Release L (evidence: `src/engines/logic/{numberpath,numsearch,logicgrid,pattern,mines,sliding,
memory}.ts`, `src/ui/logic/LogicPlayL.tsx`, `tests/unit/logic-l.test.ts`, the E2E group "puzzle groups B and C").

| Ref | Requirement | Status now | Evidence | Still missing |
|---|---|---|---|---|
| 11.B | Hidato-style | Fully | `numberpath` (eight neighbours), solver + 4×4 brute force | Square grids only, no irregular shapes |
| 11.B | Numbrix-style | Fully | `consecutive` (four neighbours) | — |
| 11.B | Number Search | Fully | `numsearch`, each target exactly once in all eight directions; calculations from level 4 | — |
| 11.B | Logic Grid | Fully | `logicgrid`, domain-propagation solver + brute force (3 × 2, 4 × 3) | Answers go in a seat table, not a ✓/✗ grid |
| 11.B | Pattern Recognition | Partial | `pattern`, number sequences from five declared rule families | Figure and shape patterns; uniqueness holds only within the declared families |
| 11.C | Mine-detection logic | Fully | `mines`, no guessing needed (solver + 5×5 brute force) | — |
| 11.C | Sliding Puzzle | Fully | `sliding`, solvable by construction; exact fewest moves on 3×3 | 4×4 states a known solution length, not the minimum |
| 11.C | Memory Game | Fully | `memory`, expression–value pairs checked with exact rationals | — |
| 11.cf | Core features for groups B and C (generation, levels, seeds, rule checking, uniqueness, mouse/touch/keyboard, hints, reveal, restart, time, results, History replay, saved configurations, offline, Arabic and English) | Fully | `LogicPlay` model + `NumberSearchPlay`, `SlidingPlay`, `MemoryPlay`; puzzle sessions | — |
| 11.pr, 12.1 | Printable group B/C puzzles | Not impl. | — | Release M |

## Status after Release M (D-75, 2026-12-19)

These rows changed in Release M (evidence: `src/pdf/logic.ts`, `src/learning/feedback.ts`,
`src/ui/pages/FeedbackPage.tsx`, `src/viz/numeric.ts`, `src/engines/math/option-table.ts`, `src/ui/kit.tsx`
`straightenCode`, `tests/unit/{pdf-logic,feedback,viz,gen-options,code-typography,puzzle-reproducibility}.test.ts`,
the E2E group "refinements (Release M, D-75)"). The brief's §8 items are listed with the classification found when
they were checked.

| Ref | Requirement | Status now | Evidence | Still missing |
|---|---|---|---|---|
| 11.pr, 12.1 | Printable group B/C puzzles | Partial | Number paths (both), number search, logic grid, number patterns, mine detection with answer keys; E2E builds and renders them in English and Arabic | Sliding tiles and memory pairs have no paper form (screen-only by nature) |
| 13 | Feedback title | Fully | `title` (≤120) | |
| 13 | Category | Fully | Nine types: the seven of the brief plus the earlier content and other | |
| 13 | Priority | Fully | high, normal, low | |
| 13 | Date | Fully | `createdAt`; `editedAt` shown when the content changed | |
| 13 | Status | Fully | open, in progress, resolved (`done`), deferred | |
| 13 | Search and filtering | Fully | text search (Arabic and case folding), status, type and page filters | |
| 13 | Editing notes (§8) | Fully | inline edit, `updateFeedback` | |
| 13.c | Usability, Mathematics, Puzzle, Performance, Printing, Feature request | Fully | `FEEDBACK_TYPES` | |
| 13.s | In progress, Resolved, Deferred | Fully | `FEEDBACK_STATUSES` | |
| 10.f | Roots and intercepts (touching roots, §8) | Fully | `touchesZero`: rounding noise and curvature of f; 3,000-case sweep 0 wrong (released code: 355) | Numerical, as before |
| 8.5 | Option discovery without sampling gaps (§8) | Fully | measured table, up to 12,000 draws per category and level; rare subcategories marked | Table rebuilt after an engine change (enforced by a test) |
| §8 | Older open versions and newer synced puzzle results | Partial | 3.4.0+ labels unknown kinds and explains them | Versions already installed keep their old, harmless display until they update |
| §8 | Code and SQL typography | Fully | straight quotes inside `\texttt` for all 513 affected published questions; data unchanged | |
| §8 | Historical puzzle reproducibility | Fully | 78 golden puzzle ids + a released 3.0 id in a unit test | |
| 6.x, 7.x | Open Dashboard, Workspace, test-builder and Smart Practice rows | Unchanged | — | Not in M: new features, not refinements |

## Algevia 3.5 baseline and requirements matrix (D-76, 2026-12-19)

**Baseline verified before Release N (REAL):**
- `main` at `5689861` (PR #23), app 3.4.0.
- Mathematics: 67,500 in 24 categories (2.1.0: 51,000 in 15, 220 chunk files; 3.0.0: 10,500 in C15–C20; 3.1.0: 6,000 in C21–C23).
- Computer Science: 16,000 in 16 categories (1.0.0: CS01–CS09, 9,000; 1.1.0: CS10–CS16, 7,000). Total 83,500.
- Corpus inventory: 0 failures.
- 17 puzzle types, 15 printable (sliding tiles and memory pairs are screen-only).
- Pages + Worker + D1 on the Free plan; owner-only GitHub sign-in; offline-first.

Status values: **Completed**, **Partial**, **Not impl.**, **Different** (implemented differently, acceptable), **Deferred**
(explicitly), **N/A**. The rows record the state after Release N; Releases O–Q update them.

| Ref | Requirement (3.5 brief) | Status | Evidence | Gap or accepted difference |
|---|---|---|---|---|
| N1 | First-attempt / final accuracy | Completed | `progress.ts` `accuracySplit`; ASSESSMENT §18 | |
| N1 | Independent vs assisted | Completed | same; rates need ≥ 5 answers | |
| N1 | Accuracy and answer-time trends; daily/weekly/monthly | Completed | `periodSeries`, Trends table with a grain select | Table with inline bars, not a line chart (accessible, light) |
| N1 | Learning calendar | Completed | `learningCalendar`, 26-week grid | |
| N1 | Study-time distribution | Completed | `studySplit` (subject, mode) | |
| N1 | Category coverage; difficulty progression | Completed | `coverage`; mean level per period | |
| N1 | Mathematics, CS and puzzle performance | Completed | subject filter, CS card, puzzles table, fastest puzzles | |
| N1 | Personal records; test score trends | Completed | `personalRecords`, `testTrend` | |
| N1 | Retention; mastery heatmap; strongest/weakest; pending/overdue reviews | Completed | Release B insights (unchanged), strengths cards | |
| N1 | Filters: date, domain, category, difficulty | Completed | `FilterBar` (period, subject, category, level, activity, mode, language) | |
| N2 | Workspace hub over favourites, Mistake Bank, reviews, collections, templates, puzzle configurations, workbook templates, notes, goals, unfinished, recent | Completed | `WorkspacePage.tsx` `Overview` | Favourites, saved puzzles and workbook templates keep their own pages and LocalStorage (linked, not copied) |
| N2 | Notes reference exercises, categories, results, puzzle configurations | Completed | `Note.ref`, `Note.link` (`cleanLink`) | "Topics" are covered by categories (no separate topic store exists) |
| N2 | Sync only under existing opt-in | Completed | links live inside note documents | |
| N3 | Dedicated Tests entry | Completed | route `#/tests` | |
| N3 | Custom distributions (counts or percentages) | Completed | `resolveDistribution`, `validDistribution` | |
| N3 | Category and domain selection; saved configurations | Completed | Tests page; templates (`saveTemplate`) | |
| N3 | Historical comparison side by side | Completed | `testGroups` | Grouped by identical configuration (seed aside) |
| N3 | Fixed / mixed / diagnostic / speed | Completed | difficulty "one level" / "mixed" + kinds | |
| N4 | Smart Practice: duration, count, domain, categories, difficulty range, review/new balance, adaptive | Completed | `SmartConfig` `domain`, `minutes` | Duration is a guide, never a hard stop |
| N4 | Continue maths/CS practice, Smart Practice, tests | Completed | `continuity.ts`, `ContinueList` | Batches over 50 exercises are not kept for resuming |
| N4 | Continue supported puzzle sessions | Partial | the 12 logic board kinds | Sudoku, crosswords, word search, number search, sliding tiles and memory pairs are not resumable (completed on leaving, as before) |
| N4 | Explicit timer and interruption semantics; never finalise silently or count twice | Completed | ASSESSMENT §19 | |
| O1–O6 | Mathematics toward 100,000 (missing subjects); generation options | Fully (Release O, D-77) | dataset 3.2.0, C24–C36, 32,500 → 100,000; `options.ts` `optionProblem`/`contradictoryFilters`/`formNumbers`; `GenOptions.tsx` inputs vs answer filters | All 14 subjects of the brief; quadratic equations, probability and complex numbers stay as listed in 8.1 |
| P1 | CS subjects | Completed (Release P, D-78) | dataset 1.2.0, CS17–CS29 (`src/engines/cs/p/`, `docs/CS_DATASET_12.md`): ER modelling, functional dependencies and decomposition, writing SQL, graph algorithms, processes and threads, synchronisation and deadlock, routing, network protocols, NFAs/pushdown/Turing machines, formal languages, programming fundamentals, design principles, software testing | Normalisation keys and normal forms stay in CS12, debugging in CS16; conceptual topics (design principles) are rule-table exercises over fixed templates, not free text |
| P2 | Multiple selection, matching, ordering, tables, graph-based, state-machine formats | Completed (Release P, D-78) | `learning/forms.ts` `multi`, `match`, `order`, `tok`, `table`, `rows`; widgets in `ui/assessment.tsx`; `core/diagram.ts` + `ui/Diagram.tsx` (`data.diagram`, graph and fsm); `unit/cs-forms.test.ts` | Graph and state-machine questions are answered through these formats (orders, tables, selections), with the diagram drawn from the record; no free drawing |
| P3 | SQL lab (editable query, expected vs actual, NULLs, duplicates, order) | Completed (Release P, D-78) | CS19 `rows` form, `SqlField`; `sandbox/compare.ts` (columns by position, multiset rows, order only under τ, NULL = NULL only, numbers numerically, text exactly, truncated never accepted); "Compare with the question's query" in the CS03/CS10 sandbox | Runs only in the in-memory worker (never D1, never the results database); one SELECT, 2,000 characters, 100 rows, 3 s |
| Q1 | Visualization: equations, domain and range, 3D vectors, matrix transforms, distributions, logic circuits, graphs/state machines | Completed (Release Q, D-79) | `numeric.ts` `domainOver`; `viz/vec3.ts`, `viz/distributions.ts`, `viz/circuit.ts` with `ui/viz/Vectors3D.tsx`, `Distributions.tsx`, `Circuit.tsx`; `unit/viz*.test.ts`; E2E "visualisation completion" | Equations are shown as intersections of f and g (no separate equation tool); domain is found by sampling over the view; matrix transforms stay 2×2 |
| Q2 | UI review | Completed (Release Q, D-79) | E2E "UI review sweep": 20 pages × Arabic/English × light/dark on a 375 px phone; no overflow, KaTeX or console error | Automated checks plus a manual review of the new tools; no native-speaker review of new Arabic strings |
| Q3 | Puzzle and printing regression | Completed (Release Q, D-79) | E2E "puzzle and print regression": all 15 printable types in one workbook at 30 mm with a compact key; Sudoku per-page choices against margins; earlier unit/E2E PDF tests | Sudoku 9 per page in landscape needs a margin ≤ 27 mm (A4) / 22 mm (Letter); larger margins withhold it as illegible |
| Q4 | Final consolidated matrix | Completed (Release Q, D-79) | "Final consolidated matrix" below | |
| §2 | Waived: physical devices, second account, backup programme, monitoring | Deferred (waived by the owner) | earlier decisions | Not reopened |

## Status after Release P (D-78, 2026-12-19)

Release P adds the Computer Science dataset 1.2.0 (CS17–CS29, 13,000 exercises), six answer formats, graph and
state-machine diagrams and the SQL lab. Rows of §9 that change (the original rows above keep the Release I state):

| Ref | Was | Now | Evidence |
|---|---|---|---|
| 9.s4 Relational database design | Partial (K: CS12 keys and closures) | Fully | + CS17 ER modelling and its mapping to relations (`p/er.ts`) |
| 9.s5 Database normalisation | Partial (K: CS12 normal forms) | Fully | + CS18 minimal cover, lossless join, dependency preservation, BCNF decomposition (`p/fd.ts`) |
| 9.s6 Algorithms | Partial | Fully | + CS20 BFS, DFS, topological order, Dijkstra, Kruskal, Bellman–Ford (`p/graphalg.ts`) |
| 9.s9 Operating systems | Partial (K: CS06, CS13) | Fully | + CS21 processes and threads, CS22 synchronisation and deadlock |
| 9.s12 Networking | Partial (K: CS07, CS15) | Fully | + CS23 routing, CS24 TCP, DNS, HTTP, congestion control |
| 9.s15 Automata theory | Partial | Fully | + CS25 NFAs, ε-closure, subset construction, pushdown automata, Turing machines |
| 9.s16 Formal languages | Partial | Fully | + CS26 regular expressions, derivations, CYK, Chomsky hierarchy |
| 9.s17 Software engineering | Partial (K: CS16) | Fully | + CS28 design principles, CS29 software testing |
| 9.s20 Debugging and error identification | Partial (K: CS16) | Fully | + CS27 L5 type errors, CS29 L5 mutants and the tests that kill them |
| 9.s18 Programming fundamentals | Partial | Fully | + CS27 precedence, short-circuit, scope, parameter passing, recursion, types |
| 9.f2 Structured answers | Partial (K: lists, `choice`) | Fully | `table` form (cells as numbers or tokens), `rows` (query results) |
| 9.f4 Multiple selection | Not impl. | Fully | `multi` form |
| 9.f5 Ordering | Different | Fully | `order` form with move-up/down controls |
| 9.f6 Matching | Not impl. | Fully | `match` form |
| 9.f10 Graph and state-machine questions | Partial | Fully | CS20, CS22, CS23, CS25, CS28 with `data.diagram` |
| 9.sql Writing queries | — (K: prediction and a free sandbox) | Fully | CS19: the owner writes the SELECT; graded by result |
| 9.sql Query-result comparison | Different | Fully | `sandbox/compare.ts`; CS19 assessment and the sandbox compare button |
| 9.p Conceptual programming exercises | Not impl. | Fully | CS27 scope, parameter passing, types; CS28 |
| 9 Curated reviewed banks for conceptual questions | Not impl. | Different | CS28 uses 59 reviewed code-sketch templates × 8 domains with an exhaustive uniqueness check, not a hand-written bank |

## Status after Release Q (D-79, 2026-12-19)

Release Q completes the Graphing & Visualisation rows of §10 that were open (the original rows keep the Release I
state):

| Ref | Was | Now | Evidence |
|---|---|---|---|
| 10.f Equation Visualizer | Partial | Different | equations f(x) = g(x) are solved as the intersections of the two curves, with coordinates; no separate equation tool |
| 10.f Domain and range | Partial | Fully | `domainOver`: intervals with included/excluded ends, vertical asymptotes, jumps; range over the view (both labelled "over the view") |
| 10.la Cross products | Partial | Fully | 3D vectors tab: u × v with its determinant, exact |u × v|, areas, triple product |
| 10.la Vector Visualizer | Fully (2-D) | Fully | + 3-D drawing with rotation |
| 10.p Probability distributions | Partial | Fully | binomial, geometric, uniform (exact), Poisson, normal (approximate, method stated) |
| 10.d Logic gates | Not impl. | Fully | gate circuit from the truth-table expression, with input toggles and wire values |
| 10.la Matrix multiplication | Partial | Partial | unchanged: numeric 2×2, not visualised as composition |
| 10.p Sampling | Partial | Partial | unchanged: seeded samples, no sampling-distribution demonstration |

## Final consolidated matrix (Algevia 3.5, after Release Q, D-79)

| Ref | Requirement (3.5 brief) | Final status | Where |
|---|---|---|---|
| §1 | Baseline verified; requirements matrix kept | Completed | "Algevia 3.5 baseline" above; this table |
| N1 | Performance Dashboard 3.0 (accuracy split, trends, calendar, coverage, records, filters) | Completed | D-76 |
| N2 | My Workspace hub and linked notes | Completed | D-76 |
| N3 | Tests page: distributions, templates, comparison, kinds | Completed | D-76 |
| N4 | Smart Practice subject and length; continue practice, Smart Practice, tests | Completed | D-76 |
| N4 | Continue puzzle sessions | Partial | the 12 logic board kinds resume; Sudoku, crosswords, word search, number search, sliding tiles and memory pairs do not |
| O1–O6 | Mathematics to 100,000 (dataset 3.2.0) and generation options | Completed | D-77 |
| P1 | Computer Science subjects (dataset 1.2.0, 29,000 in all) | Completed | D-78 |
| P2 | Multiple selection, matching, ordering, tables, graph-based, state-machine formats | Completed | D-78 |
| P3 | SQL lab | Completed | D-78 (time-limit fix in the follow-up PR #28) |
| Q1 | Visualization | Completed, with one Different item | D-79 (equations as intersections) |
| Q2 | UI review | Completed | D-79 |
| Q3 | Puzzle and printing regression | Completed | D-79 |
| Q4 | Final consolidated matrix | Completed | this table |
| §2 | 51,000 baseline, 220 chunks byte-identical, ids and fingerprints | Completed | corpus inventory and SymPy/steps verification in every full gate; datasets 2.1.0–3.1.0 untouched by N–Q |
| §2 | Credentials memory-only; usable without signing in; offline-first; both languages and themes | Completed | no Worker or sign-in change in N–Q; offline E2E and live offline check; Q2 sweep |
| §2 | Free plans, no paid services or external AI, no corpus in D1, no mathematics PDF, no new sync categories | Completed | no cloud change in N–Q; PDF limited to puzzles |
| §2 | Physical devices, second account, backup programme, monitoring | Deferred (waived by the owner) | not reopened |

Final report: `docs/ALGEVIA_3_5_FINAL_REPORT.md`.

**Summary:** 18 rows: 16 Completed (one of them with a Different item), 1 Partial (N4 puzzle continuation), 1 Deferred
by the owner's waiver, 0 Not impl.

## Algevia 3.5.1 — FB-10 … FB-17 (D-80, 2026-12-20)

IDs FB-10 … FB-17 follow FB-01 … FB-09 (D-62); no conflict.

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| FB-10 | Hidden Password word search | Implemented | `wordsearch-password.ts`, 44 unit tests, sweep (ASSESSMENT §7.1), E2E Arabic + English play, PDF workbook E2E |
| FB-11 | Resumable Sudoku | Implemented | E2E leave/Home/refresh/complete, persistent profile + offline, Arabic pencil marks |
| FB-12 | Resumable crosswords | Implemented | same E2E set; snapshot never regenerated |
| FB-13 | Resumable word search | Implemented | Hidden Password E2E (found words and attempts after refresh, password not exposed) |
| FB-14 | Resumable number search | Implemented | same E2E set as FB-11 |
| FB-15 | Resumable sliding tiles | Implemented | same E2E set; reachability property test (200 runs); damaged board E2E |
| FB-16 | Resumable memory pairs | Implemented | same E2E set (interrupted turn) |
| FB-17 | Unified unfinished puzzles | Implemented | Workspace filter/sort/restart/discard E2E; Home Continue; page offer |

### Resumability matrix (17 puzzle types)

| Type | Resumes since | Stored in | Exact state |
|---|---|---|---|
| Sudoku | 3.5.1 | play record | digits, pencil marks, checks, selected cell; givens verified |
| Crossword | 3.5.1 | play record | snapshot (grid, clues, numbering) + letters, checks |
| Word search (classic and Hidden Password) | 3.5.1 | play record | found words with paths, hints, password attempts |
| Number search | 3.5.1 | play record | found targets, hints |
| Sliding tiles | 3.5.1 | play record | board (reachability verified), moves, hints |
| Memory pairs | 3.5.1 | play record | matched pairs, turns, hints (open card turned back) |
| Kakuro, futoshiki, magic square, arithmetic cages, letter sums, number path, consecutive, logic grid, pattern, mines, nonogram (11) | Release N (D-76) | session `progress` | board |

Printable types stay 15 (sliding tiles and memory pairs are screen-only); Hidden Password is a game of the word-search
type, not a new type.
