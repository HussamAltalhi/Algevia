# Algevia 4.0 — final report

Releases R to AA, decisions D-81 to D-90. Written 2026-12-30 for section 50 of the brief "Algevia 4.0 — Personal Learning Academy". The numbers of the
sections are those of the brief. A result is stated only when the check was run; what was not checked is named in section 39.

**Verdict: PASS.** All 99 requirements are implemented, every required check passed, and version 4.0.0 is published and was checked on its site. What was not checked is named in section 39.

## 1. Executive summary

Algevia 3.5.1 was a collection of exercises and puzzles. Version 4.0.0 is an academy around them: it explains, lets the learner try things out, asks, and
plans what comes next. All of it works without an account and without a connection.

- **Explanations:** 163 lessons in seven domains, a glossary, a formula library, a map of concepts, flashcards, a tutor and 31 learning paths, all in Arabic and
  English. Every one of the 66 exercise categories and 22 puzzle types has a lesson.
- **Trying out:** 16 laboratories and 12 tools.
- **Personal learning:** diagnostic, study plan, goals, weak areas, revision, exam simulator, report and achievements, all calculated from the learner's own results.
- **Puzzles:** five new types, a daily pack, an editor, staged hints and 14 explained Sudoku strategies.
- **Workspace:** one search over everything, a notebook, bookmarks, a page for offline content and, on request, unfinished puzzles on several devices.
- **Design:** one design system, a menu in 14 groups, light and dark, from 360 to 1920 pixels.

All 99 requirements are implemented. The 129,000 published exercises are unchanged to the byte, and results, saved games and workbooks of version 3.5.1 still work.

## 2. Final version

App 4.0.0 · learning content 1.6.0 · service `algevia-personal-api` with database schema 8 (unchanged since Release Z) · seven exercise datasets with the versions
they had in 3.5.1.

## 3. Production address

https://hussamaltalhi.github.io/Algevia/

## 4. Engineering skills

16 project skills in `.claude/skills/`; catalogue and audit in `docs/SKILLS.md`.

| Group | Skills |
|---|---|
| Content | `algevia-curriculum`, `algevia-lesson-authoring`, `algevia-content-verification`, `math-integrity`, `algevia-puzzle-integrity` |
| Application | `algevia-visualization`, `algevia-learning`, `algevia-ux`, `algevia-pdf` |
| Platform | `offline-architecture`, `algevia-sync`, `algevia-d1`, `algevia-cloud` |
| Process | `regression-gate`, `algevia-audit`, `pages-release` (only the owner can start it) |

Five of them are new in 4.0 (curriculum, lesson authoring, content verification, puzzle integrity, visualisation); the others were revised.

## 5. Validation of the skills

- `lint-skills.mjs`: 16 skills, 0 warnings (structure, links, commands and files they name).
- `test-skills.mjs`: 200 assertions passed: 25 requests lead to the right skill, 18 kinds of change to the right checks, and 22 planted defects are noticed.

## 6. The 99 requirements

Status of all 99: **Fully implemented**. None is partially implemented, implemented differently, deferred or not applicable. Existing state, acceptance criteria,
tests and evidence of each one: `docs/ALGEVIA_4_REQUIREMENTS.md`, checked by `check-requirements.mjs`.

| ID | Requirement | Release | Status |
|---|---|---|---|
| A01 | Learning Center | T | Fully implemented |
| A02 | Interactive lessons | T | Fully implemented |
| A03 | Learning paths | T | Fully implemented |
| A04 | Formula library | T | Fully implemented |
| A05 | Arabic–English glossary | T | Fully implemented |
| A06 | Flashcards | T | Fully implemented |
| A07 | Concept maps | T | Fully implemented |
| A08 | Prerequisite checker | T | Fully implemented |
| A09 | Real-world examples | T | Fully implemented |
| A10 | Step-by-step tutor | T | Fully implemented |
| A11 | Bilingual reading mode | T | Fully implemented |
| A12 | Study guides | T | Fully implemented |
| B01 | Linear Algebra Lab | W | Fully implemented |
| B02 | Calculus Lab | W | Fully implemented |
| B03 | Statistics Lab | W | Fully implemented |
| B04 | Probability Lab | W | Fully implemented |
| B05 | Algorithm Visualizer | W | Fully implemented |
| B06 | Data Structures Lab | W | Fully implemented |
| B07 | Database Design Lab | W | Fully implemented |
| B08 | Advanced SQL Lab | W | Fully implemented |
| B09 | Digital Logic Lab | W | Fully implemented |
| B10 | Operating Systems Lab | W | Fully implemented |
| B11 | Network Lab | W | Fully implemented |
| B12 | Optimization Lab | W | Fully implemented |
| B13 | Automata Lab | W | Fully implemented |
| B14 | Numerical Methods Lab | W | Fully implemented |
| B15 | Regular Expressions Lab | W | Fully implemented |
| C01 | Data Management | V | Fully implemented |
| C02 | Data Governance | V | Fully implemented |
| C03 | Data Quality | V | Fully implemented |
| C04 | Data Engineering | V | Fully implemented |
| C05 | Artificial Intelligence | V | Fully implemented |
| C06 | Machine Learning | V | Fully implemented |
| C07 | Deep Learning | V | Fully implemented |
| C08 | Research Methodology | V | Fully implemented |
| C09 | Applied Statistics | V | Fully implemented |
| C10 | Cybersecurity | V | Fully implemented |
| C11 | Data Privacy | V | Fully implemented |
| C12 | Cloud Computing | V | Fully implemented |
| C13 | DevOps | V | Fully implemented |
| C14 | Software Architecture | V | Fully implemented |
| C15 | Design Patterns | V | Fully implemented |
| C16 | Database Administration | V | Fully implemented |
| C17 | Advanced SQL | V | Fully implemented |
| C18 | Data Analytics | V | Fully implemented |
| D01 | Diagnostic assessment | X | Fully implemented |
| D02 | Study planner | X | Fully implemented |
| D03 | Adaptive learning path | X | Fully implemented |
| D04 | Concept-level mastery | X | Fully implemented |
| D05 | Personal learning report | X | Fully implemented |
| D06 | Weakness analysis | X | Fully implemented |
| D07 | Exam simulator | X | Fully implemented |
| D08 | Revision sessions | X | Fully implemented |
| D09 | Learning goals | X | Fully implemented |
| D10 | Personal achievements | X | Fully implemented |
| E01 | Scientific calculator | W | Fully implemented |
| E02 | Matrix calculator | W | Fully implemented |
| E03 | Number-system converter | W | Fully implemented |
| E04 | Statistics calculator | W | Fully implemented |
| E05 | Subnet calculator | W | Fully implemented |
| E06 | Boolean expression tool | W | Fully implemented |
| E07 | Truth-table generator | W | Fully implemented |
| E08 | Set operations tool | W | Fully implemented |
| E09 | Base64 and encoding tools | W | Fully implemented |
| E10 | LaTeX equation editor | W | Fully implemented |
| E11 | Numerical integration calculator | W | Fully implemented |
| E12 | Complexity analyzer | W | Fully implemented |
| F01 | Puzzle Academy | U | Fully implemented |
| F02 | Chess puzzles | Y | Fully implemented |
| F03 | Cryptograms | Y | Fully implemented |
| F04 | Anagrams | Y | Fully implemented |
| F05 | Arithmetic crosswords | Y | Fully implemented |
| F06 | Mental arithmetic | Y | Fully implemented |
| F07 | Daily puzzle pack | Y | Fully implemented |
| F08 | Custom puzzle editor | Y | Fully implemented |
| F09 | Advanced Sudoku strategies | Y | Fully implemented |
| F10 | Progressive hints | Y | Fully implemented |
| G01 | Global search | Z | Fully implemented |
| G02 | Knowledge notebook | Z | Fully implemented |
| G03 | Educational bookmarks | Z | Fully implemented |
| G04 | Reading progress | Z | Fully implemented |
| G05 | Focus mode | Z | Fully implemented |
| G06 | Cross-device puzzle resume | Z | Fully implemented |
| G07 | Offline content manager | Z | Fully implemented |
| G08 | Keyboard shortcuts | Z | Fully implemented |
| G09 | Custom dashboard | Z | Fully implemented |
| G10 | Related topics | Z | Fully implemented |
| H01 | Unified design system | S | Fully implemented |
| H02 | Grouped navigation | S | Fully implemented |
| H03 | Configurable dashboard | S | Fully implemented |
| H04 | Consistent page layouts | S | Fully implemented |
| H05 | Responsive layouts | S | Fully implemented |
| H06 | Light and dark themes | S | Fully implemented |
| H07 | Formulas, tables, diagrams, charts | S | Fully implemented |
| H08 | Breadcrumbs, contextual navigation, search | S | Fully implemented |
| H09 | Typography | S | Fully implemented |
| H10 | Buttons, dialogs, icons, notifications | S | Fully implemented |
| H11 | Puzzle print layouts | S | Fully implemented |
| H12 | Loading behaviour | S | Fully implemented |

For Release AA the brief was read once more, line by line, against the published application by two AI agents whose only task was to find what is missing. In the
sections on personal learning, puzzles, workspace and synchronisation they took 226 single demands: 200 were met, 26 only partly, none was missing. In the sections on
content, laboratories, tools and design they named 23 points. All of them were corrected in this release, each with a test where a test can show it.

Three more agents then read the program code. They found 29 faults, among them one that was as old as version 3.1: an answer in words, fractions or sets could be typed only one
key at a time. All 29 are corrected, each with a test that fails without the correction. The last checks before publishing showed one more, at least as old as 3.5.1: a tap on the menu in the
very moment in which the app appeared changed the address but not the page. It is corrected, too.

## 7. Interface and design system

- **One set of tokens and components** (`docs/DESIGN_SYSTEM.md`): colours, type scale, spacing, dialogs, drawers, notices, tables, charts, code. A test calculates the contrast
  of every pair of colours in both themes and refuses fixed colours in a page.
- **Menu** in the 14 groups of the brief, breadcrumbs, search from every page, a menu of icons only, a drawer on phones. All addresses of 3.5.1 still work.
- **Home** consists of parts that can be hidden and moved, with four ready-made arrangements.
- **Release AA:** a page opens at its top and "Back" returns to the place that was left; language, direction and theme are there before the first picture; the labels of
  drawings can be read on a phone (none below 9.5 pixels, before down to 4.2); a finger on a drawing moves the page, two fingers enlarge a board; screen readers get a
  readable form of every formula; one Arabic word for one thing; whatever ends an attempt asks first; long names are no longer cut in the performance charts.

## 8. Before and after

`reports/visual/release-aa/`: version 3.5.1 beside 4.0.0 with the same synthetic results (`desktop-light-en.jpg`, `desktop-dark-ar.jpg`, `phone-360.jpg`), and nine pages that are
new (`new-pages.jpg`). The step of Release S alone: `reports/visual/release-s/`.

## 9. Domains

| Domain | Subjects | Lessons | Concepts | Terms | Formulas |
|---|---|---|---|---|---|
| Mathematics | 7 | 38 | 69 | 113 | 64 |
| Computer Science | 9 | 29 | 59 | 119 | 22 |
| Data | 5 | 18 | 27 | 45 | 2 |
| Artificial Intelligence | 3 | 17 | 23 | 50 | 13 |
| Research and Statistics | 2 | 12 | 19 | 47 | 10 |
| Professional Technology | 8 | 26 | 31 | 76 | 4 |
| Puzzle Academy | 3 | 23 | 31 | 45 | 1 |
| **All** | **37** | **163** | **259** | **495** | **116** |

The register with every subject, lesson and path is `docs/CURRICULUM.md`; it is written from the content source.

## 10. Lessons and topics

163 lessons on 161 topics in 37 subjects; 259 concepts with their prerequisites, checked to be free of circles; 629 questions of understanding. 43 references, each opened and
dated.

## 11. Worked examples

1,226: 1,110 in lessons and one with each of the 116 formulas.

## 12. Independently verified examples

| | All | Checked by a program | Reviewed by reading only |
|---|---|---|---|
| Worked examples | 1,226 | 1,222 | 4 |
| Questions of understanding | 629 | 580 | 49 |

*Checked by a program* means: `scripts/verify/verify_lessons.py` calculates the answer again in another way (exact arithmetic, SymPy, a second method, or by running the
program or SQL of the example), and the check fails for a wrong answer. The 53 others ask for a judgement, for example whether a sentence is a testable
requirement; each states why nothing can be calculated. An AI wrote and reviewed them; no expert of the subject has confirmed them.

## 13. Flashcards

868: 495 terms, 116 formulas and 257 concepts. They are read from the glossary, the formula library and the lessons, so nothing is written twice. Reviews follow the
schedule of the Mistake Bank with records of their own and never change mastery.

## 14. Formulas and glossary

116 formulas, each with variables, conditions, a checked example and its lessons. 495 terms in both languages, each with a definition and related terms.

## 15. Learning paths

31. Every lesson belongs to at least one path; nothing is locked.

| Path | Level | Lessons |
|---|---|---|
| From one equation to Cramer's rule | beginner | 5 |
| How a computer stores whole numbers | beginner | 2 |
| From logic to database queries | beginner | 2 |
| Equations, step by step | beginner | 5 |
| Linear algebra: systems, inverses, eigenvalues | intermediate | 16 |
| From functions to areas | intermediate | 9 |
| Counting, chance and data | intermediate | 5 |
| The numbers behind encryption | intermediate | 3 |
| Databases, from question to design | intermediate | 7 |
| Programs and algorithms | intermediate | 7 |
| Inside the computer | intermediate | 9 |
| How data finds its way | intermediate | 6 |
| What a machine can decide | intermediate | 4 |
| Software that can change | intermediate | 5 |
| Number puzzles by reasoning | beginner | 6 |
| Words and letters | beginner | 4 |
| Calculating with a goal | beginner | 4 |
| Excluding what cannot be | beginner | 5 |
| Looking, remembering, planning ahead | beginner | 4 |
| Data you can trust | intermediate | 8 |
| From source to warehouse | intermediate | 9 |
| Answers from data | intermediate | 6 |
| Search and responsible automation | intermediate | 7 |
| Learning from examples | intermediate | 11 |
| Neural networks, one number at a time | advanced | 6 |
| Planning a study | intermediate | 7 |
| What a sample can say | intermediate | 7 |
| Protecting systems and people | intermediate | 8 |
| Running a service | intermediate | 7 |
| Designing software | intermediate | 7 |
| Keeping a database fast and safe | intermediate | 10 |

## 16. Mathematics exercises

100,000 in 37 categories, unchanged in 4.0.

- **2.1.0 — 51,000:** C01-A, C01-B, C02, C03, C04, C13 and C14 with 5,000 each; C05 to C12 with 2,000 each.
- **3.0.0 — 10,500:** C15, C16, C17, C19 and C20 with 2,000 each; C18 with 500.
- **3.1.0 — 6,000:** C21 to C23 with 2,000 each.
- **3.2.0 — 32,500:** C24 to C36 with 2,500 each.

## 17. Computer Science exercises

29,000 in 29 categories of 1,000 each, unchanged in 4.0 and never counted as mathematics: 1.0.0 (CS01 to CS09), 1.1.0 (CS10 to CS16), 1.2.0 (CS17 to CS29).

## 18. New verified datasets

None. Version 4.0 added no exercises; lessons, examples and questions are never counted as exercises.

## 19. Laboratories

16, with 57 views: functions and graphs, linear algebra, calculus, statistics, probability, algorithms, data structures, database design, SQL, digital logic, operating
systems, networks, optimisation, automata, numerical methods, regular expressions. The first one replaces the earlier page *Graphing & Visualisation* under the same address.

## 20. Tools

12, with 25 views: scientific calculator, matrix calculator, number-system converter, statistics calculator, subnet calculator, Boolean expressions, truth tables, set
operations, text encodings, LaTeX editor, numerical integration, complexity analyser.

58 of the 66 exercise categories lead to a laboratory or tool.

## 21. Diagnostic and adaptive features

| Feature | How it works |
|---|---|
| Diagnostic | asks exercises and questions of a path and proposes where to begin; it locks nothing |
| Study plan and goals | turns goals and free time into sessions for 14 days; made again on every visit |
| Next steps on a path | the order follows prerequisites and what the learner's answers have shown |
| Mastery of concepts | from answers to exercises only; below the minimum it says "not enough evidence" |
| Weak areas | names the evidence behind each entry |
| Revision, exam simulator, report, achievements | calculated from the results; nothing of it is stored as a result |

Everything follows fixed rules (`docs/ASSESSMENT.md` §24 to §32) and gives its reason. No external AI is asked, and reading alone never raises mastery.

## 22. Puzzles

22 types: Sudoku, crosswords, word search (classic and Hidden Password) and 19 logic, word and number puzzles. New in 4.0: chess (300 original positions, each checked by a second
program), cryptograms, anagrams, arithmetic crosswords and mental arithmetic. A daily pack, an editor for eight types, staged hints for 17 types.

## 23. Printable puzzles

19 types. Sliding tiles, memory pairs and mental arithmetic are for the screen only. A workbook made before 4.0 is rebuilt with the page design it had. Mathematics exercises are not exported
as PDF.

## 24. Which puzzles can be continued

All 22.

| Type | On this device | On another device, if wanted | What is kept besides time and hints |
|---|---|---|---|
| Sudoku | since 3.5.1 | since 4.0 | digits, notes, checks, selected cell |
| Crossword | since 3.5.1 | since 4.0 | the exact grid, letters, checks, selected cell |
| Word search and Hidden Password | since 3.5.1 | since 4.0 | found words with their places, attempts at the password |
| Kakuro, nonogram, arithmetic cages, futoshiki, magic square, cryptarithm, number path, consecutive path, logic grid, pattern recognition, mine detection | since 3.5 | since 4.0 | everything entered or marked on the board |
| Number search | since 3.5.1 | since 4.0 | found targets |
| Sliding tiles | since 3.5.1 | since 4.0 | the board and the moves |
| Memory pairs | since 3.5.1 | since 4.0 | matched pairs and turns; a card turned over lies face down again |
| Chess | since 4.0 | since 4.0 | moves and wrong tries |
| Cryptogram | since 4.0 | since 4.0 | letters |
| Anagram | since 4.0 | since 4.0 | answers of each word |
| Arithmetic crossword | since 4.0 | since 4.0 | numbers |
| Mental arithmetic | since 4.0 | since 4.0 | answers; the clock goes on where it stood |

Puzzles made in the editor are continued on the device that made them only.

Kept after leaving the page, closing the browser and without a connection. The test of the update continued one unfinished puzzle of each of the 17 types that 3.5.1 could
continue.

## 25. Synchronisation

- **On the device:** results, notes, goals, settings and puzzles are stored first and always on the device. Nothing else is needed.
- **On several devices, only on request:** the owner signs in with GitHub, and each kind has its own consent: favourites and settings, results, workspace, unfinished puzzles, lesson
  progress and bookmarks. All are off at first. The sign-in is kept in the memory of the tab only.
- **Unfinished puzzles:** sent on leaving and at most every two minutes, never per move. If two devices went on differently, the owner chooses; the other version is kept for
  30 days. A finished puzzle never becomes active again and never counts twice.
- **Always local:** feedback notes and puzzles made in the editor.

## 26. Offline

The app, its pages, laboratories, tools, puzzle generators and the generators of the exercises work without a connection after the first visit. Lessons (by domain or subject), exercises (by
category) and the fonts for printing are downloaded only when the learner chooses them on `#/offline`, with size, progress and removal. Removing a download touches no
note, result or puzzle.

## 27. Scientific verification

| What | How | Result |
|---|---|---|
| Answers of the 129,000 published exercises | a second program (Python with SymPy) solves each one again from its question alone | all agree |
| Their 759,459 worked steps | each step is derived again, exactly | no wrong step |
| Identities and duplicates | `corpus-inventory.mjs` over all seven datasets | none missing, none twice |
| Examples and questions of the lessons | 1,855: recalculated 1,061, checked by a script of their own 534, program run 207 | 1,802 right; 53 can only be judged by reading |
| Calculations written out in lessons | 2,061 recalculated | none wrong |
| Programs and database queries in lessons | 253 run, output compared with the one shown | all agree |
| Chess positions | 300 solved by a second program | all right |
| Structure of the lessons, terms, formulas and paths | `validate-content.ts --coverage` | no missing prerequisite, link, language or lesson |

What no program can decide: definitions, history, law and research. AI read them against the 43 references, each of which was opened. In running text 1,571 formulas with symbols
only were read, not calculated. No figure of confidence is given, because none could be justified.

## 28. Both languages

- The validator requires both languages for every text of a lesson, term, formula and path, with the same formulas, numbers and code on both sides; a test requires both for every text of the interface.
- One Arabic word for one thing: list in `bilingual-terminology.md` of the skill `algevia-lesson-authoring`.
- Direction: the browser turns some numbers and signs round in an Arabic line and draws 2×3 as 3×2, or −7 as 7−. For this release all 23,749 different Arabic texts of the app and its
  lessons were drawn and measured, and so were the texts of all 759,459 worked steps. What stood the wrong way round is corrected, and a rule refuses it from now on, in lessons and
  in the program.
- The Arabic texts were written and reviewed by AI. A native speaker has not read all of them.

## 29. Test results

Full regression gate of 2026-12-30, 26 of 26 checks, no file changed by them:

| Tests | Passed |
|---|---|
| Unit, property and integrity tests of the app | 2,106 of 2,106 |
| Browser tests | 414 of 414 |
| Browser tests with the cloud service (the real Worker on a local database) | 42 of 42 |
| Worker tests | 150 of 150 |
| Tests of the verifying programs (Python) | 216 of 216 |

The other checks: types, lint and format of both packages, schemas, answers, steps and duplicates of all exercises, lessons, chess positions, public files, size limits, licences, skills, the matrix of the
requirements and the numbers stated in documents. Beside the gate: 1,000 long random histories of several synchronised devices, 210 page views for layout and contrast, and the two updates of
section 36.

## 30. GitHub checks

Every pull request of the releases R to Z was merged only after all its checks had passed: app, Worker and mathematics, since Release Z also the cloud browser tests on their own, each for the branch
and for the pull request (six checks, now eight). Browser tests run there in Chromium.

Release AA: the first round, on `6087c21`, failed in one of 412 browser tests, in both runs: right after a click on a tab the test typed into the view that was just leaving. The app was right; this
test and seven more like it were corrected. The gate for that change showed the lost first tap named in section 6, which was corrected as well. On `c26b370` all eight checks passed, and
the publishing run repeated them.

## 31. Check of the published site

Version 4.0.0, published 2026-12-30 with the owner's approval (merge `8820596`, run 52817357509):

- 35 of 35 checks of the deployment with every data file (shell `ea771e74a0cb`), and all seven jobs of the publishing run.
- 188 browser tests on the site itself, in Edge with artificial records: puzzles and workspace (81), all laboratories and tools (64), the other tests written for this release (18) and a
  choice of the general ones (25), among them batches, printing, Computer Science and every page on a phone in both languages and themes. The laboratory tests ran as a copy that names the
  site; the original knows only the address of the test computer.
- 23 of 23 read-only checks of the cloud service, which this release does not change.

## 32. Offline check

- *This build on the computer, before the release:* `live-offline-check.mjs` with real Edge, 56 of 56. Without a connection: 28 pages, the search, lessons and exercises
  from a download, new puzzles, an exam, saved results and the Mistake Bank.
- *Downloads made by 3.5.1 and by Release Z* still open without a connection after the update; one that is out of date says so and can be updated.
- *The published site:* the same program, 56 of 56.

## 33. Speed and size

Edge on the owner's computer, both versions turn by turn over HTTP/2 with 10 Mbit/s and 40 ms delay, the processor slowed down four times as a stand-in for a simple phone. Medians of 5 to
57 trials.

| | 3.5.1 | 4.0.0 |
|---|---|---|
| First visit: data loaded | 718 KB, 103 requests | 532 KB, 91 requests |
| First picture | 548 ms | 572 ms |
| Heading of Home | 874 ms | 781 ms |
| Largest part drawn | 904 ms | 928 ms |
| Movement of the page while it loads (layout shift) | 1.167 | 0.075 |
| Longest calculation without a pause | 57 ms | 118 ms |
| A page opened for the first time | 434 ms | 348 ms |
| A page opened again | 32 ms | 58 ms |
| 50 exercises of Gauss–Jordan elimination, first time | 612 ms | 540 ms |
| the next 50 | 410 ms | 427 ms |
| all 50 worked solutions shown | 1,595 ms | 1,443 ms |
| 606 puzzles of all earlier types, without slowing | 2.71 s | 2.74 s |
| 330 batches (6,600 exercises), without slowing | 0.74 s | 0.74 s |
| Kept by the browser after the first visit | 5.3 MB, 166 files | 6.3 MB, 195 files |
| Published files | 224.7 MB, 1,044 files | 231.9 MB, 1,246 files |

- **Slower than before,** on the slowed processor: the start needs more calculation, and a page opened again takes 26 ms more. Without slowing, no calculation of the start lasts 50 ms in either
  version, the largest part of Home is drawn after 728 ms (3.5.1: 788), and a page opened again stands after 17 ms (3.5.1: 9).
- **A page opened directly at the first visit** needs 556 KB on average of 19 pages (3.5.1: 630). Mathematics and Computer Science need 748 KB (618), because they bring along what Home uses and the
  list of the lessons.
- **New in 4.0, same conditions:** search opened and answered for the first time in 1.1 s, then 16 ms after a key (90 % within 24 ms); a lesson opened for the first time in 162 ms (90 % within 315), one
  of the 82 views of laboratories and tools in 95 ms (90 % within 161), their longest calculation 161 ms; all lessons of Mathematics downloaded in 3.6 s (359 KB).
- **Size limits,** checked at every build: main script and style 220 of 230 KB (compressed), start page 298 of 320, largest script 719 of 760, files stored at the first visit 6,118 of 6,200, list of
  the lessons 84 of 90. One limit was raised in 4.0: the list of the lessons from 64 to 90 KB in Release V (D-85), since it grows with their number. The one for the start page is new. The
  published build also holds the sign-in; there the files stored at the first visit stand at 6,198 of 6,200 KB, so the next addition needs a saving first or a decision on the limit.
- **Cloud service:** Release Z measured its rows and computing time (`docs/cloud/COST_AND_CAPACITY.md` §8). Release AA does not change it.

## 34. The original exercises

**Unchanged to the byte.** All 659 data files that version 3.5.1 published have the same SHA-1 identity in Git today, and the files in the working folder were hashed again on 2026-12-30:

| Files | Number |
|---|---|
| Mathematics 2.1.0 (51,000 exercises): 220 chunks and 15 lists | 235 |
| Mathematics 3.0.0, 3.1.0, 3.2.0 | 62, 34, 144 |
| Computer Science 1.0.0, 1.1.0, 1.2.0 | 55, 43, 79 |
| Dictionaries | 5 |
| Main list and table of levels | 2 |

Outside the lessons, 4.0 added two files, compact copies of the two dictionaries. Identities, fingerprints and answers of all 129,000 exercises are therefore those of 3.5.1.

## 35. Earlier puzzles

- Every type of 3.5.1 gives the same puzzle for the same seed, level and options: `puzzle-reproducibility.test.ts` compares with puzzles that were recorded before.
- Workbooks stored by 3.5.1 and by the releases S to Z are rebuilt with the same page contents (page designs 1 and 2, compared by their hashes in
  `workbook-design.spec.ts`). New workbooks use design 3.
- Same seeds in the original program of 3.5.1 and in this one: 606 of 606 puzzles and 6,600 of 6,600 exercises are equal.
- After an update from 3.5.1 one unfinished puzzle of each of its 17 types went on exactly where it had stood, and so did an open test with its answer. From Release Z the five newer
  types went on, too, with a daily pack, a puzzle from the editor, a running exam and a stored workbook.

## 36. The owner's data

- Nothing was deleted, moved or rewritten in 4.0. The database on the device keeps its version 3 and the names of its stores; new fields are optional, and records of earlier versions are
  read as they are.
- The update was tried in one browser with the published files of the earlier version and then this one, with artificial records: from 3.5.1 with 24 results, 6 notes, goals and other
  items, 6 saved boards and 6 settings; from Release Z with 58, 22, 7 and 7. Every record was the same afterwards.
- Some figures are calculated differently since Release AA (named in the release notes). In the trial 2 of 56 compared figures changed for 3.5.1 and 12 of 75 for Release Z, each for such a
  reason.
- Production database at the last release (Z): the number of rows was the same before and after (2 results, 2 favourites, 7 settings). Release AA does not touch the service.

## 37. Cloud database

One additive migration in 4.0: `0008_learning_and_puzzles.sql` (Release Z) adds the tables `puzzle_snapshots` and `learning_items` and changes no other table. Schema 7 became 8 on staging and
production. The Worker was updated twice (Releases Y and Z). Release AA changes neither.

## 38. Recurring cost

USD 0. GitHub Pages and the free plan of Cloudflare; no paid dependency, no external AI, no payment method. Playing around the clock on two devices would use about 4.3 % of the rows that the free plan
may write in a day (estimate from measured rows, `docs/cloud/COST_AND_CAPACITY.md` §8).

## 39. Limits and what was not checked

- **People:** no expert has read all lessons, no lawyer the ones on law, no native speaker all Arabic texts. The reviews were made by AI.
- **Devices:** tested in Edge on Windows and in Chromium on GitHub. Not tested: Safari, Firefox, real phones, paper from a printer, and screen readers (only what they are given was
  read).
- **Synchronisation:** tested with the real Worker on a local database and with synthetic puzzles on staging. No unfinished puzzle and no lesson progress of the owner has travelled through the live
  service yet.
- **Laboratories:** eight exercise categories have none (C16, C17, CS09, CS14, CS16, CS27, CS28, CS29).
- **Small boards on a phone:** the cells of the largest nonogram are 17 pixels wide and those of the largest word search about 15; two fingers enlarge the board.
- **Two devices:** if a note was edited on both without a connection, the later edit stays. If a puzzle is open in two tabs of one device, the later save stays.
- **Updates:** for up to ten minutes after a release a device may not be offered the new version. If the app is opened in the very moment of the change, Chromium can show an empty page
  until it is loaded again.
- **Closing a tab** at the very moment of saving can still lose the last choice (1 of 15 trials).
- **Printing** needs a connection once for its fonts, or their download on `#/offline`.
- **Crossword clues in the editor** are the author's responsibility; the app checks the grid only. The sentences of the cryptograms are original but were not compared with
  outside collections.
- **"Hide all answers"** has no effect in the view *Detailed solutions* (AUD-011, a decision of the owner).

## 40. Deferred requirements

None of the 99. Not reopened, because the owner waived them earlier: tests on physical devices, a second account, the backup programme and monitoring.

## 41. Pull requests, commits and deployments

Base: version 3.5.1, `8230ea6` (2026-12-20). All pull requests: https://github.com/HussamAltalhi/Algevia/pulls?q=is%3Apr

| Release | Content | Pull request | Commit on `main` | Deployment run |
|---|---|---|---|---|
| R | Engineering skills | 33 | `b21298e` | 52164057287 |
| S | Design system | 34 | `733f1f2` | 52174392015 |
| T | Learning Center | 35 | `5ce6da4` | 52206666465 |
| U | Mathematics, Computer Science, Puzzle Academy | 36 | `6bdafa8` | 52224399008 |
| V | Data, AI, research, professional domains | 37 | `2a99476` | 52244181745 |
| W | Laboratories and tools | 38 | `d4a3e18` | 52274807069 |
| X | Personal learning | 39 | `12c2d14` | 52379779849 |
| Y | Puzzles | 40 | `2ea881c` | 52462202787, Worker `1e28a815` |
| Z | Workspace, search, offline, several devices | 41 | `9bf1515` | 52645904284, Worker `ade68163`, migration 0008 |
| AA | Integration and completion, version 4.0.0 | 42 | `8820596` | 52817357509 |

The address of a deployment run is `https://github.com/HussamAltalhi/Algevia/actions/runs/<number>`. Decisions: D-81 to D-90 in `docs/DECISION_LOG.md`.
