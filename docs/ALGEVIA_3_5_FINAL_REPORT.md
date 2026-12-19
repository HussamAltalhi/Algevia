# Algevia 3.5 — final report (Releases N–Q, D-76…D-79)

Date: 2026-12-19. Brief: "Algevia 3.5 — Completion and Consolidation Program", §8. Every result below says whether it
was **executed** (and where), **not executed**, or **waived** by the owner earlier.

**Verdict: PASS WITH CONDITIONS.** All four releases are implemented, merged through CI and deployed, and the live
site passes its smoke and offline checks. The conditions are listed in item 19: one requirement is partial (resuming
some puzzle types), the new Arabic strings have had no native-speaker review, and production D1 data was not
re-inspected (no release touched the Worker or D1).

## 1. Version and production URL
App version **3.5.0** (unchanged since Release N; datasets carry their own versions). Production:
https://hussamaltalhi.github.io/Algevia/ (service-worker shell `ca7058ab3740` after deploy run #61).

## 2. Releases N–Q
| Release | Content | Decision |
|---|---|---|
| N | Performance 3.0 (accuracy split, trends, calendar, coverage, records, filters), Tests page (distributions, templates, comparison, kinds), Smart Practice subject and length, session continuity, Workspace hub with linked notes | D-76 |
| O | Mathematics dataset 3.2.0 (C24–C36, 32,500) → 100,000; generation options (input constraints vs answer filters, impossible options named) | D-77 |
| P | Computer Science dataset 1.2.0 (CS17–CS29, 13,000) → 29,000; answer formats multi, match, order, tok, table, rows; graph and automaton diagrams; SQL lab; sandbox column-type and time-limit fixes | D-78 |
| Q | Domain and asymptotes, 3D vectors, named distributions, logic circuits; UI sweep; puzzle and print regression; final matrix | D-79 |

## 3. Mathematics by category (100,000)
- **2.1.0 (51,000):** C01-A 2×2 determinants 5,000; C01-B 3×3 determinants 5,000; C02 Cramer's rule 5,000; C03 systems
  of linear equations 5,000; C04 first-degree equations 5,000; C05 linear equations with fractions 2,000; C06 nested
  parentheses 2,000; C07 Gauss–Jordan 2,000; C08 Gaussian elimination 2,000; C09 matrix polynomials 2,000; C10 cofactor
  matrix 2,000; C11 vector triple product 2,000; C12 Gauss–Seidel 2,000; C13 matrix equations 5,000; C14 matrix
  equality 5,000.
- **3.0.0 (10,500):** C15 number bases 2,000; C16 modular arithmetic 2,000; C17 GCD and LCM 2,000; C18 combinatorics
  500; C19 eigenvalues 2,000; C20 inclusion–exclusion 2,000.
- **3.1.0 (6,000):** C21 quadratic equations, C22 complex numbers, C23 probability, 2,000 each.
- **3.2.0 (32,500):** C24 descriptive statistics, C25 exponents and logarithms, C26 sequences and series, C27
  differential calculus, C28 integral calculus, C29 trigonometry, C30 optimisation and linear programming, C31
  numerical methods, C32 propositional logic, C33 Boolean algebra, C34 set operations, C35 graph theory, C36 linear
  algebra II, 2,500 each.

## 4. Mathematics against the 100,000 milestone
51,000 + 10,500 + 6,000 + 32,500 = **100,000**, reached exactly (Release O). No quota was changed.

## 5. Computer Science by category (29,000)
- **1.0.0 (9,000):** CS01 binary arithmetic, CS02 logic circuits, CS03 SQL queries, CS04 sorting and searching, CS05
  data structures, CS06 CPU scheduling, CS07 IP subnetting, CS08 finite automata, CS09 code tracing — 1,000 each.
- **1.1.0 (7,000):** CS10 advanced SQL, CS11 complexity, CS12 normalisation and keys, CS13 memory management, CS14
  cryptographic mathematics, CS15 networking and error detection, CS16 software engineering and debugging — 1,000 each.
- **1.2.0 (13,000):** CS17 ER modelling, CS18 functional dependencies, CS19 SQL lab, CS20 graph algorithms, CS21
  processes and threads, CS22 synchronisation and deadlock, CS23 routing, CS24 network protocols, CS25 NFAs, pushdown
  and Turing machines, CS26 formal languages, CS27 programming fundamentals, CS28 design principles, CS29 software
  testing — 1,000 each.
Computer Science is never counted as mathematics.

## 6. Independently verified published exercises
**129,000** (100,000 mathematics + 29,000 CS) in 659 files. Executed in the Release Q full gate (`gate-q1`): JSON Schema
validation 0 violations; corpus inventory 0 failures; the independent Python verifiers (SymPy pass and exact
re-derivation of every worked step) passed for every dataset, e.g. CS 1.2.0: 13,000 records, 77,761 steps, 0 failures.

## 7. Puzzles
17 types (Sudoku, crosswords, word search and 14 logic kinds in groups A, B, C); **15 printable** (sliding tiles and
memory pairs are screen-only). Sudoku 1–9 per page; margins 0–30 mm; compact keys by default.

## 8. Performance and Workspace (Release N)
Performance 3.0: first-attempt and final accuracy, independent vs assisted, daily/weekly/monthly trends, a 26-week
calendar, study-time split, category coverage and level progression, mathematics/CS/puzzle sections, personal
records, test trends, filters. Workspace: one hub over favourites, Mistake Bank, reviews, collections, templates,
puzzle configurations, workbook templates, notes (with links to exercises, categories, results and configurations),
goals, unfinished and recent work; sync only under the existing opt-in.

## 9. Tests and Smart Practice (Release N)
Tests page with custom distributions (counts or percentages), category and domain selection, saved configurations,
side-by-side comparison of repeated configurations, fixed/mixed/diagnostic/speed. Smart Practice: subject, length,
categories, level range, review/new balance, adaptive; practice, Smart Practice and tests can be continued.

## 10. SQL lab and visualisation
SQL lab (P): the owner writes a SELECT; it runs only in an in-memory sql.js worker (never D1 or the results database;
one statement, 2,000 characters, 100 rows, 3 s for the query, 30 s to load the engine) and is assessed by result:
columns by position, rows as a multiset, order only when sorted, NULL only equals NULL, numbers by value, text exactly.
Visualisation (Q): functions with roots, intersections, domain, asymptotes and range; calculus; 2×2 transforms with
eigenvectors; 3D vectors with cross and triple products; dice/coin simulation and named distributions; truth tables
with logic circuits; graph algorithms; automata; question diagrams for graphs and state machines.

## 11. Local and CI tests
**Executed locally** (`gate-q1`, full, EXIT 0; then `gate-q3`, affected, EXIT 0 after a test-only fix): typecheck, lint,
format, **939 unit/property/integrity tests**, inventory, schemas, SymPy, steps, pytest 108, build, public audit,
licences, **115 E2E** (Edge), **33 cloud E2E** (mock Worker and real Worker on local D1), Worker typecheck, format,
**121 Worker tests**, hygiene, licences, skills, clean tree.
**Executed in CI:** PR #29 head `e501db5` 6/6 successful (the first run failed one property test on a new random
seed; cause and fix in `docs/PROGRESS.md`). PRs #24–#28 were each 6/6 before merging.
**Not executed:** a native-speaker review of the Arabic strings added in 3.5; tests on physical phones.
**Waived earlier by the owner (not reopened):** physical-device testing, a second account, the backup programme,
monitoring.

## 12. Production and offline verification
**Executed** after deploy run #61 (merge `9ed91ae`): `verify-deployment` 33/33 (dataset manifests, checksums of the
chunks it samples, CS 1.2 with 13 categories); Edge offline check 36/36; on the live site the new tools gave the
expected results (u × v = (6, −3, 1), P(3 ≤ X ≤ 7) = 57/64 for B(10, 1/2), a 5-gate circuit, no formula errors). The
SQL lab was checked live after deploy #60 (a reference query typed in, 5 rows, marked correct).
Note: the in-app browser used for spot checks refuses service-worker registration ("unknown error … fetching the
script" although `sw.js` answers 200); the offline check in Edge registers it normally.

## 13. Original corpus integrity
`git diff 5689861..9ed91ae` (3.5 baseline → final) over `public/data/manifest.json`, `mathematics/` (220 chunks + 15
category manifests), `mathematics-ext/`, `mathematics-31/`, `cs/` and `cs-11/`: **no change** (executed). The corpus
inventory and SymPy pass confirm 51,000 records in the 220 chunks with their checksums (executed in `gate-q1`).

## 14. Historical identity and reproducibility
Published ids and fingerprints of earlier datasets are unchanged (item 13). New datasets have their own id ranges and
no duplicate ids or fingerprints (SymPy pass). The puzzle-reproducibility test (recorded cases regenerate the same
puzzle at the same generator version) passed in every unit run. No generator version of an earlier dataset changed.

## 15. Production data integrity
No release in 3.5 changed the Worker, the D1 schema, migrations or what is synchronised (`git diff` over `cloud/`: no
change). Personal records were not touched by any migration. **Not executed:** a direct read of the production D1
database (not needed for an unchanged backend, and the brief forbids synthetic data in owner records).

## 16. Schema changes
- D1: **none**. IndexedDB result and sync stores: no version change.
- Published-data JSON Schemas (`app/frontend/schemas/`): additive changes in Releases O and P for the new step kinds,
  answer forms and dataset roots; every earlier file still validates (executed: 659 files, 0 violations).

## 17. Recurring operational cost
**USD 0.** GitHub Pages, Cloudflare Workers and D1 on free plans; no paid service, no external AI API, no new
resource created in 3.5.

## 18. Requirements reconciliation
`docs/REQUIREMENTS_RECONCILIATION_3.md`, "Final consolidated matrix": 18 rows — 16 Completed (one with a Different
item: equations are shown as intersections, no separate equation tool), 1 Partial, 1 Deferred by the owner's waiver,
0 not implemented.

## 19. Limitations and deferred items
- **Partial:** Sudoku, crosswords, word search, number search, sliding tiles and memory pairs cannot be resumed (the
  12 logic board kinds can).
- Domain and range are found by sampling over the visible window (stated in the interface); matrix transforms stay
  2×2; no sampling-distribution demonstration.
- Sudoku 9 per page in landscape is offered only up to 27 mm (A4) / 22 mm (Letter) margins (legibility minimum).
- Conceptual CS questions (CS28) come from reviewed templates, not a hand-written bank; graph and automaton questions
  are answered through the new formats, not by drawing.
- No native-speaker review of the new Arabic strings.
- Deferred by the owner's waiver: physical devices, a second account, the backup programme, monitoring.

## 20. References
| Release | PR | Merge commit | Deploy run | Live smoke / offline |
|---|---|---|---|---|
| N | #24, E2E fix #25 | `42c6b8a`, `407500b` | #57 | 27/27, 36/36 |
| O | #26 | `7c3b02a` | #58 | 30/30, 36/36 |
| P | #27, sandbox fix #28 | `62ca7d8`, `f7c6c52` | #59, #60 | 33/33, 36/36 |
| Q | #29 | `9ed91ae` | #61 | 33/33, 36/36 |

Repository: https://github.com/HussamAltalhi/Algevia. After this report no new expansion programme starts; the next
step is the owner's practical feedback.
