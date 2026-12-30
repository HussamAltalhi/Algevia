# Assessment, results and puzzles (owner feedback FB-01 … FB-09, D-62)

This document defines how Algevia checks answers, scores sessions, computes the dashboard metrics, keeps and
synchronises results, and builds puzzles and printouts since the owner-feedback release (2026-12-10). The code is
the reference implementation. Each rule below names the module that holds it; the tests named in §10 check them.

## 1. Activity modes (FB-05)

| Mode | What it does | Records |
|---|---|---|
| **Browse** (default) | The exercise library as before: answers and worked solutions shown or hidden by the owner | nothing |
| **Practice** | Type an answer and press *Check*. Feedback is shown at once. *Try again*, *Next step* (the next worked-solution step) and *Show solution* are available | one session per batch |
| **Test** | Configure (categories, levels, count ≤ 100, from the corpus or generated), answer in any order, leave questions blank, review, then submit. Answers and solutions stay hidden until submission. An unfinished test resumes after a reload. *Retake* starts a new session and the submitted one is kept unchanged | one session per test |
| **Play** (Sudoku, crossword, word search) | Solve on screen | one session per puzzle |

- Selecting Browse, or simply reading, never creates a record. A practice session starts with the first check, hint
  or reveal.
- `src/ui/pages/MathAssess.tsx`, `src/ui/play.tsx`.

## 2. Answer checking (FB-05) — `src/learning/assess.ts`

- **Answer shapes.** Every answer shape in the 51,000-exercise corpus and every generator is one of:
  - named unknowns;
  - a determinant;
  - one or more matrices;
  - left/right vectors;
  - the Gauss–Seidel iterate;
  - one integer `{value}` (extension categories C15–C18, C20, Release C);
  - eigenvalues `{values}`, one row in ascending order, a repeated eigenvalue entered twice (C19, Release C);
  - an ordered list `{sequence}`, one row in the order asked — an array, a traversal, a truth-table column, the four
    octets of an IPv4 address (Computer Science, Release D); a different order is not correct;
  - an answer form `{form}` (dataset 3.1.0, Algevia 3.1 Release J, D-72; `docs/ANSWER_FORMS.md`): an exact number in
    Q(i, √d), or a set of them. The page shows one wide field. The learner types an expression such as `(1 + √5)/2`,
    `3 - 2i` or `2, -3`, and the field shows how it was read.

  The page shows one field per value. A shape the checker does not recognise is labelled *unassessable* and is never
  scored.
- **Exact comparison.** Every field is parsed into an exact rational number and compared by rational equality. A field
  may be an integer, a decimal or `a/b`. Arabic-Indic digits, the Unicode minus sign and the Arabic decimal separator
  are accepted. So `6`, `6.0`, `12/2` and `٦` are the same answer, while `6.01` is not.
- **Gauss–Seidel iterates.** These are stored rounded to 4 decimals, so they are accepted within ±0.0001, still in
  exact arithmetic.
- **Answer forms (D-72).** A form field is read by the safe parser `src/core/expr.ts`. It is a bounded arithmetic
  grammar (numbers, `+ − × ÷ ^`, √, i, π, a few functions, declared variables) parsed into a tree, never code. The
  value is compared exactly in Q(i, √d), so `(2+2√5)/4` equals `(1+√5)/2`. A set is compared as a set: every typed
  value is a solution and every solution is typed. Unreadable input is *malformed*, as above.
- **Nothing is evaluated as code.**
  - Outside answer forms no expression is evaluated, and nowhere is `eval`, `Function` or dynamic code used.
  - Input such as `1+1`, `2*3`, `alert(1)`, `0x10`, `Infinity` or `2e3` is *malformed*. Practice shows a notice and
    does not record it; at test submission it counts as incorrect.
- **All or nothing.** A question is correct only when every field is correct. The number of correct fields is kept
  for review only.
- **Source data is untouched.** Source exercises and verified solutions are never modified. The checker reads the
  published answer.

## 3. Scoring (FB-06) — `src/learning/scoring.ts`

- **Points.** One point per mathematics question.
  - `earned` = correct questions.
  - `possible` = assessable questions.
  - `percent = earned / possible × 100`.
  - Unanswered questions score 0 and are counted separately. Unassessable questions are excluded from both points and
    percentages.
- **Test.**
  - The answer held at submission is scored.
  - Blanks count as *unanswered*.
  - A malformed or incomplete answer counts as *incorrect*.
- **Practice.**
  - *First-attempt correct*: the first check was correct and was made before any hint or solution.
  - *Final correct*: any check was correct.
  - *Assisted*: a hint or the solution was shown.
  - These three are kept apart. Every check is stored in order (up to 10 per question, with a counter beyond that),
    so a retry never overwrites an earlier attempt.
- **Puzzles** are not exams.
  - Their percentage is a **completion rate**: correct cells (Sudoku), correct words (crossword) or found words (word
    search) out of the total.
  - It is always labelled as completion and never mixed into mathematics accuracy.
  - Using reveal or hints marks the puzzle *assisted*.
- **Active time** (`src/learning/timer.ts`).
  - Time counts only while the page is visible and the owner interacted (pointer, key, touch or scroll) within the
    last 2 minutes.
  - A hidden tab, a locked screen or a long pause stops the clock. Wall-clock time is never used as study time.
- **Finality.** A completed session is final. A later save of the same session id is ignored on the device and
  refused (*superseded*) by the server. Only a deletion removes it.

## 4. Dashboard metrics (FB-08) — `src/learning/metrics.ts`

| Metric | Definition |
|---|---|
| Question | A mathematics item of a practice session or of a **submitted** test. A test still in progress is not graded: until it is submitted every page, the search, notes and the export say how many of its questions are answered, never how many are right (D-90) |
| Scored outcome | Test: the submitted answer. Practice: the first check |
| Attempts | Every practice check plus every answered test question |
| Answered | Scored outcome correct or incorrect |
| Correct / Incorrect / Unanswered | Counts of scored outcomes |
| Accuracy | correct ÷ answered. Shown as "—" when nothing is answered: missing evidence is not reported as 0 % |
| Corrected after retry | Practice questions whose first check was wrong and a later one right |
| Unique exercises solved | Distinct exercise id + fingerprint with a correct scored outcome |
| Tests completed / average / best score | Submitted tests and the mean and maximum of their percentages. Under a filter for a subject, a category or a level a test counts only when all its questions match, as in §18 (D-90; before, a filter for a category or a level showed none) |
| Study time | Active time of the matching questions. A session that holds other questions too gives the share of the matching ones: by the questions' own time, or by their number where none was recorded (practice). Mathematics and Computer Science each show their own (D-90; before, the mathematics card showed the time of every activity) |
| Time per question | That study time ÷ answered questions |
| With help | Answered questions where a hint or the solution was shown before the scored answer |
| By category / by level | Accuracy per group. A group with fewer than 5 answers is marked as little evidence |
| Strongest / needs practice | Categories with at least 5 answers **without help**: 70 % or more (the limit of *proficient*, §12) is strong, best first; below that it needs practice, weakest first; at most 3 each (D-90; before, the better half was strong, whatever its accuracy) |
| Puzzles | Per kind: played, completed, assisted, average completion |

- **Filters:**
  - period: all, 7 days, 30 days or a custom range;
  - activity, mode, category, difficulty and language. A puzzle's language is the puzzle's own language;
    mathematics is not filtered by language.
- **Counting rules.**
  - A session is counted once (keyed by its id), so synchronised copies cannot double the figures.
  - Abandoned sessions are excluded.
- **Chart.** The single chart is answered questions per day (one series, one axis), with a table view.
- **Offline.** Everything is computed on the device and works offline.

## 5. Storage and synchronisation (FB-07)

- **Local first** (`src/learning/store.ts`).
  - Results are kept in their own IndexedDB database `algevia-results`. It works signed out, offline and in builds
    without the cloud layer.
  - Browsing never creates the database.
  - What the browser does not store (storage full, IndexedDB not available) stays in the open tab and lies over what is stored in
    everything that this tab reads. The app says so in its frame, with "Try again" and a way to free space, and every later write
    tries again, too; one failed write no longer switches the whole tab to memory (Release Z). Notes, imports and kept versions of a
    puzzle are not held in this way: the page that still has the text or the file reports the failure.
  - A choice is shown at once and stored a moment later. Every write is ended explicitly (`commit`, Release Z), so it is rarely lost when the
    page is closed right after the click (1 of 15 in a trial, before 6 of 15).
- **Synchronisation** is optional and only for the owner. It applies only when:
  - the owner is signed in;
  - cloud sync is on; and
  - the owner separately chose **"Also sync my learning results"** in the sync set-up, or the *Sync learning
    results* button.

  Without that choice nothing about results leaves the device, and the device does not download results either.
  Turning it on later takes a snapshot, so the account's results arrive. Since Release Z (D-89) this choice covers results,
  tests and practice; *unfinished puzzles* and *lesson progress* are two further choices (§22, §23).
- **Upload path.**
  - The existing outbox, mutation ids, epochs, last-writer-wins and tombstones are reused (`src/cloud/sync.ts`,
    `local.ts`).
  - A changed or new session is queued. A deletion in Results History queues a deletion of the account's copy.
  - An older copy never replaces a newer one, and a cleared results store never deletes the account's copies. A better end of the same
    puzzle replaces another end (solved > solution shown > ended without a result; Release Z).
- **Server** (migration `0005_learning_results.sql`, additive): table `learning_sessions`.
  - One row per session. The session document is stored as JSON, at most 60 KiB. It holds references, typed
    answers, outcomes and timing; no corpus text, answers or solutions are copied.
  - `activity`, `mode`, `status` and `started_at` are kept as columns.
  - Index on `rev`.
  - A completed row is changed only by a deletion or by a better end of the same session (`endRank`, Release Z); this is enforced in the
    decision step and again in the SQL `WHERE` guard.
  - Pushes keep the D-59 bounds: at most 50 mutations, the device keeps a push under 64 KiB (200 before Release Z, D-89), and
    there are 2 D1 batches per push.
  - The change feed returns at most 8 sessions per page (20 before Release Z).
  - A session over 60 KiB is rejected per mutation (`too_large`) and stays on the device.
- **Privacy.**
  - Same owner-only authorisation as favourites.
  - No tokens are stored.
  - Data from another API origin is refused (`binding`), so staging and production never mix.
  - Nothing is public. The corpus is not in D1.

## 6. Results History (FB-09) — `src/ui/pages/HistoryPage.tsx`

- **Finding sessions.**
  - Search by exercise id or category (code or name).
  - Sort by newest, oldest, best score, lowest score or longest.
  - The dashboard's filters apply here too.
  - 20 sessions per page.
- **Each row** shows the activity, mode, date, duration (active time), score or completion, and assistance.
- **One name for a result (D-90, `src/ui/sessionname.ts`).** History, Home, My Workspace, the daily pack, the search and the links of
  notes name a session in the same way: subject and activity ("Mathematics · Practice", "Computer Science · Test", "Sudoku"), what it
  practised (the title of an exam, two categories and how many more there are, the level of a puzzle), how it went, and when.
- **How a puzzle ended:** *solved without help* · *solved, its solution was known* (`again`, §33) · *solved after wrong tries* (a chess
  task with a wrong try, §33) · *solved with help* (a hint, a check or a shown password) · *finished* (a round of mental arithmetic) ·
  *solution shown* · *time was up* · *ended early* · *ended unsolved*. The first counts as solved alone, and so does a finished round of
  mental arithmetic in which every answer was right (§33).
- **A test that is still running** stands with the number of its answered questions and a button that continues it. Its answers, marks and
  solutions are neither shown nor exported before it is submitted (D-90).
- **A link to one result.** `#/history?s=<session id>` shows this result alone and opened, whatever the filters say. A result that is not
  on this device is named as such.
- **Details.**
  - The submitted answer next to the correct answer.
  - Every practice attempt, in order.
  - The worked solution.
  - An exercise that changed since (different fingerprint) is labelled.
- **Retry and repeat.**
  - *Practise the incorrect ones* opens the incorrect questions in Practice.
  - *Repeat as a new test* starts a **new** test with the same questions. The original result is never replaced.
- **Puzzles.**
  - Sudoku is rebuilt from its snapshot.
  - Crosswords and word searches are regenerated from seed and parameters, then checked against the stored
    fingerprint.
  - The rebuilt puzzle can be played again.
- **Export** as JSON (the full documents) or CSV (one row per session, UTF-8 with BOM for spreadsheet apps).
- **Delete** asks for confirmation. When results are synced, it also deletes the account's copy: the server keeps
  only a tombstone (id, kind, status, sync columns) and the stored document becomes `{}`.

## 7. Word Search (FB-03) — `src/engines/puzzles/wordsearch.ts`

- **Parameters.**
  - Arabic (RTL) and English (LTR).
  - Grid 8, 10, 12, 15 or 20.
  - Easy, medium or hard.
  - Number of words and theme, from the bundled project-original dictionaries.
  - Seed. The output is deterministic: the same parameters and seed give the same puzzle.
- **Directions.**
  - Easy reads forwards and downwards.
  - Medium adds the forward diagonals.
  - Hard adds every reversed direction.
- **Arabic normalisation.** Grid letters follow the crossword normalisation: diacritics and tatweel are removed, alif
  variants become bare alif, and ء ؤ ئ ة ى stay distinct. The word list shows the dictionary spelling.
- **Checks on every puzzle** (`verifyWordSearch`):
  - each word reads correctly at its recorded place;
  - each word occurs exactly once in all 8 directions;
  - no word contains another;
  - no word is a palindrome;
  - every cell is a letter of the alphabet.

  If fewer words fit than were asked for, the page says so.
- **Play.**
  - Drag or tap the first and last letter (mouse or touch), or use the keyboard: arrows, then Enter on the first and
    last letter, and Escape to cancel.
  - Lists of found and remaining words.
  - Hint (rings the first letter of a remaining word), reveal, restart and new puzzle.
  - The progress line is announced to screen readers.
- **Print.** Use the Workbook. The answer key shows the solution lines.

### 7.1 Hidden Password (3.5.1, FB-10, D-80) — `src/engines/puzzles/wordsearch-password.ts`

- **Two games.** *Hidden Password* («البحث عن الكلمات مع كلمة السر», the default for new puzzles and new Workbook
  sections) and *Classic* («البحث عن الكلمات التقليدي», unchanged: same generator, ids and fingerprints; classic
  fingerprints are pinned by a test). Workbook configurations and templates saved before 3.5.1 have no `mode` and stay
  classic; a classic result is never reinterpreted as a Hidden Password puzzle.
- **Guarantees** (each puzzle is checked by `verifyPasswordWordSearch`, independent of the generator, before it is
  returned): (1) every listed word reads its letters at its recorded start and direction; (2) its direction belongs to
  the difficulty; (3) overlapping words agree on shared letters; (4) no listed word covers a password cell; (5) every
  other cell is covered by at least one listed word — there are **no filler letters**; (6) the uncovered cells, read in
  reading order, spell exactly the normalized password; (7) unambiguous: every listed word occurs exactly once in all 8
  directions, none contains another, none is a palindrome, none is the password; (8) reproducible: the seed and options
  regenerate the same fingerprint (checked by `checkPasswordReproducible`). The password is a single word of the same
  dictionary (version 3.0), from the chosen theme when one is chosen; its letters are never shuffled.
- **Reading order.** Logical coordinates count columns from the start side of the language, so row-major logical
  order is left→right, top→bottom in English and right→left, top→bottom in Arabic. The screen, the answer
  explanation and the PDF all use the same coordinates.
- **Algorithm.** Draw the password (seeded) of length L; reserve one password cell on each of L distinct seeded rows
  (rejecting reservations that leave a free cell without a straight free run of ≥ 3 in an allowed direction); cover
  the free cells by a bounded depth-first search that always takes the free cell with the fewest candidate placements,
  prefers overlaps, and rejects any placement that makes a listed word occur twice. Limits: max(400, n²) nodes and
  1.5 M slot evaluations per attempt, at most 6 attempts, 4 M evaluations per puzzle. On failure it returns a reason
  (`length`, `theme`, `exhausted`) — it never inserts filler. Generation runs in the Web Worker (`gen.worker.ts`
  job `wspassword`), so the page never freezes.
- **Configurations (measured).** `WS_PASSWORD_SUPPORT` lists, per language, theme (or none), size and difficulty, the
  password lengths that succeeded on 100 of 100 seeds (no theme; ≥ 99 % required) or, with a theme, on all 50 seeds of
  every length in the row. Without a theme every size 8/10/12/15/20 × easy/medium/hard is supported in both languages:
  Arabic lengths 3–8 on 8×8 and 3–10 above; English 3–8 on 8×8, 3–10 on 10×10, 3–11 on 12×12 and above. With a theme:
  Arabic 17 themes (118 rows), English 4 themes (16 rows), none at 20×20. Only supported combinations are offered;
  others show a bilingual explanation and the Generate button is disabled. Length is *Automatic* (prefers ≥ 5 letters)
  or one of the measured lengths. The number of words follows from covering every cell (about 22 on 10×10, about 90 on
  20×20) and is not configurable in this game.
- **Sweep** (`node scripts/sweep-wordsearch-password.ts`, 2026-12-20, dictionary 3.0): 3,765 combinations, 95,750
  puzzles attempted, 93,516 generated (all 2,234 failures `exhausted` and all in combinations marked unsupported);
  supported combinations: 1,211, 72,400 attempted, 72,400 generated (0 % failure), mean 32.8 ms, worst 485 ms
  (parallel load); duplicates 0; verifier failures (invalid or ambiguous) 0; reproducibility 9,631 of 9,631.
- **Play.** The page shows the game, the password length, the optional clue (the password's dictionary clue; can be
  hidden), the answer field, "Check password", feedback and the number of attempts. Finding every word does not end
  the puzzle and never shows the password. Completion needs every word **and** the correct password (compared after
  the same Arabic normalisation as the grid). "Show the password" reveals it and counts as assistance. After solving
  (or showing), the password cells are numbered on the grid and an explanation shows how the remaining letters,
  in reading order, spell it.
- **Scoring.** Total = words + 1; correct = words found + (1 if the password was entered correctly). Completed when
  all words are found and the password is solved. Hints, a revealed solution and a shown password make the result
  assisted (as for every puzzle). At most 50 password attempts are kept (time, answer, correct).
- **Print.** The question page shows the grid, the word list, the instruction in the puzzle's own language (Arabic:
  «بعد العثور على جميع الكلمات وشطبها، اقرأ الحروف المتبقية بالترتيب من اليمين إلى اليسار ومن الأعلى إلى الأسفل
  لاكتشاف كلمة السر.»; English: "After crossing out all the listed words, read the remaining letters from left to right
  and top to bottom to discover the hidden password."), the optional clue and one empty box per letter — never the
  password. The answer key (compact or full) shows the word lines, circles the password cells and prints the password
  after the puzzle number.

## 8. Printing and the Workbook Builder (FB-01, FB-02, FB-04) — `src/pdf/layout.ts`, `src/pdf/workbook.ts`

- **Sudoku pages.**
  - 1–9 per page, portrait or landscape, on A4 or Letter.
  - Margins from 0 to 30 mm in 0.5 mm steps, applied exactly. At 0 mm there is no hidden extra margin.
  - Grids are never clipped: the page shrinks the grid, not the content area.
  - The page notes that most printers cannot print to the paper edge.
- **Answer keys.**
  - *Compact* (default) packs many small solution grids on a page.
  - *Standard* uses medium-sized grids.
  - *Full* repeats the puzzle layout.
  - Every key is labelled with its puzzle number and id. Keys carry no clue text.
  - Minimum cell size is 12 pt. Arabic keys run right to left.
  - Since page design 3 (D-90) small keys that follow each other share pages, also across sections, and a clue that would be printed below 5 pt is left
    out of a small key.
- **Rules on paper** (D-90): the rules of a logic puzzle stand above it. *Rules above logic puzzles* switches them off. A layout that has no room for them
  is not offered.
- **Page designs:** a stored workbook is rebuilt in the design it was made with (`docs/PDF_GENERATION_POLICY.md`, rule 6).
- **Workbook Builder.**
  - Sections of Sudoku, crossword or word search, each with its own parameters.
  - Sections can be added, removed and moved up or down.
  - An optional cover page with contents.
  - Page numbers continue across puzzles and keys.

PDF stays limited to puzzles: Sudoku, crosswords, word search and the logic puzzles that suit paper (table in `docs/PUZZLE_POLICY.md`
§5). Mathematics exercises, mental arithmetic included, are not exported to PDF.

## 9. Known limitations

- **A puzzle interrupted by closing the page** stays *in progress* until it is resumed. After an hour it is listed as
  *ended*.
- **"With help" differs between History and the dashboard.**
  - The History row's "help" counts any help used in the session.
  - The dashboard's *With help* counts only help shown before the scored answer (§4).
- **Word-search grid cells are at most 30 pt** in the PDF.
- **A session over 60 KiB is not synchronised.** It stays on the device; a test of 100 questions is well below this.
- **Clearing results on a device (browser storage) does not remove the account's copies.** They are not downloaded
  again unless the device takes a snapshot, for example by turning results sync off and on.
- **Release A: review marks, goals and Smart Practice settings stay on the device** (§11–§14). Release B syncs them
  with the other personal items (collections, notes, templates). The mistake bank, the schedule and mastery are
  derived from the sessions, so they are already the same on every device that has the same synced results.
- **Release A: Smart Practice has no time limit.** It is set by the number of questions; timed sessions are part of
  the Release B test builder.
- **Release A: the Daily Challenge differs offline** when a category of the day is not downloaded: that exercise is
  generated in the browser from the same date seed instead of read from the corpus.

## 10. Tests

- **Unit tests** (`app/frontend/tests/unit/`):
  - `learning.test.ts`: assessment over every category and level, parsing, malformed input, scoring, metrics and the
    active clock.
  - `wordsearch.test.ts`: both languages, every size, difficulty and seed; determinism and normalisation.
  - `pdf-layout.test.ts`: 1–9 per page, orientations, margins and packing.
  - `cloud-sync-protocol.test.ts`: session changes on the wire.
- **E2E tests:**
  - `tests/e2e/app.spec.ts`: workbooks, modes, history, dashboard and word-search play.
  - `tests/cloud/sync.spec.ts`: results sync between two devices with the real Worker on local D1.
- **Worker tests:** `cloud/worker/test/sync.test.ts` (learning sessions: storage, finality including the SQL guard,
  idempotency, size limit, validation, feed paging), `design-schema.test.ts` and `backup.test.ts`.

## 11. Mistake Bank and review schedule (Release A, D-63) — `src/learning/review.ts`

Nothing new is stored for the bank: every entry and every due date is recomputed from the learning sessions and the
owner's review marks. The same history gives the same bank on every device; a session synchronised twice counts once
(sessions are keyed by id); no result is ever changed.

- **Evidence (one review event per question answered):**
  - Practice: the *first* check decides, as on the dashboard (§4). Incorrect → *incorrect*; correct with no hint or
    solution shown before it → *correct*; correct after help → *assisted*. A question only viewed or revealed gives
    no event. Practice checks count as soon as they are made (they never change afterwards), even if the tab was closed
    before the session ended.
  - Test: submitted tests only; the submitted answer, correct or incorrect. Unanswered and unassessable questions give
    no event.
- **Entry:** an exercise enters the bank with its first incorrect event, or when the owner flags it. Identity is the
  exercise id + fingerprint (the dashboard's key for unique exercises): one entry per exercise, every event kept, so
  the original submitted answer, the dates, the number of mistakes (scored) and of incorrect checks (including retries)
  and the later corrections are all shown.
- **Schedule — Leitner boxes replayed in time order, by calendar day (local time):**

  | Event | Effect |
  |---|---|
  | incorrect | box 0, one more lapse, due tomorrow |
  | assisted (correct only with help) | box unchanged, due tomorrow |
  | correct, before half of the current interval has passed | nothing changes (too early to show retention) |
  | correct, otherwise | box + 1 (max 6), due after 1, 3, 7, 14, 30 or 60 days for boxes 1–6 |

  The interval is × 0.75 for levels 4–5 and × 0.5 after 3 or more lapses (rounded, at least 1 day).
  Status: boxes 0–2 *learning*, 3–4 *reviewing*, 5–6 *mastered* (still checked after 30 and 60 days).
- **Due:** *overdue* (before today), *due today*, *upcoming*. *Completed reviews* are the events after an exercise
  entered the bank.
- **Owner overrides (review marks, stored as personal items):** *Review today*, *+1/+3/+7 days* or a chosen date
  (in force until the next answer); *Flag for review* (due at once and shown as flagged; also available on every
  practice question); *Remove from review* (hidden until a new mistake brings it back; history kept); *Back into
  review* and *Use the computed date* undo them.
- **Practice from the bank:** all due, selected entries, one entry, or every entry of a category. The batch opens on
  the Mathematics page in Practice mode; each question shows why it is there, and the session records its origin
  (`origin.kind = "review"`).

## 12. Mastery estimate (Release A, D-63) — `src/learning/mastery.ts`

A personal learning estimate per category and per category × level; it is not a grade or a credential.

- **Evidence:** independent scored outcomes only: the first check of a practice question made without a hint or the
  solution, and submitted test answers. Browsing, revealed solutions, assisted answers and unanswered questions are
  never evidence (assisted answers are counted and shown apart).
- **One per exercise per day:** a second answer to the same exercise on the same day is ignored, so repeating a
  question right after seeing its answer adds nothing; synchronised duplicates cannot double the evidence.
- **Window:** the most recent 20 outcomes of a cell, 30 of a category.
- **Levels:** *No evidence* (0) · *Insufficient evidence* (< 5) · *Developing* (accuracy < 70 %) · *Proficient*
  (≥ 70 %) · *Strong mastery* (≥ 90 % over at least 10 outcomes answered on at least 3 different days).

## 13. Smart Practice (Release A, D-63) — `src/learning/adaptive.ts`, `src/ui/pages/SmartPage.tsx`

Deterministic: the same history, settings, seed and day give the same plan. The default seed is the date; *Another
selection* draws a new seed. Every question carries its reason, shown on the plan and beside the question.

- **Settings** (stored on the device): number of questions (1–50), domain and categories (all are ticked at first; none ticked means all, too), lowest and highest
  level, share of reviews (0–100 %), adapt to my results (on/off). Invalid values are clamped, never rejected. A change of the domain keeps the chosen categories that belong to
  it.
- **1. Reviews:** due bank entries in the chosen categories and levels, most overdue first (then flagged, then the
  most lapses), up to *share × count*. With fewer due reviews the rest are new questions.
- **2. New questions, adaptive:** each chosen category gets a weight from its mastery: no evidence 3, developing 3,
  insufficient evidence 2, proficient 1.5, strong 1 (a retention check). The new questions are split by weight
  (largest remainders, ties in seeded order) and taken in turn across categories. Within a category the level is the
  lowest level of the range that is not yet proficient; if every level is proficient or strong, the highest level.
- **3. Not enough history:** with fewer than 10 independent outcomes in the chosen categories, or with adaptation
  off, the new questions are balanced: categories in turn (seeded order), levels drawn evenly from the range. The page
  says so instead of inventing a mastery level.
- **4. No repetition:** exercises answered in the last 7 days are not chosen as new questions; no exercise appears
  twice. New questions come from the published corpus, or are generated in the browser when the corpus cannot be read
  (offline and not downloaded).
- The session records `origin.kind = "smart"` and the reason of each exercise. History shows the origin.
- Below the plan stands the estimate of §12 it was made from: the categories with an answer, all of them on request (D-90).

## 14. Daily learning (Release A, D-63) — `src/learning/daily.ts`, `src/ui/home/Day.tsx`

- **Home** shows, among other parts (§37): reviews due (with *Review now*), the Daily Challenge, a recommended practice (the
  category that needs practice most, with its reason, and *Start Smart Practice*), and optional goals and streak.
- **Daily Challenge:** 5 published exercises chosen by the date alone, the same on every device. Categories rotate
  through the 15 in registry order, 5 a day (all 15 every 3 days); levels 2, 3, 3, 4, 4. Done when all 5 are checked
  in practice sessions started from that day's challenge (`origin.kind = "daily"`).
- **Goals** (off by default; stored on the device): questions answered today (one per question per session,
  assisted included) and active study minutes over the last 7 days (all activities).
- **Streak** (off by default, also without the goals): consecutive study days, ending today or yesterday. A study day has at
  least one answered question or one completed puzzle (`studyDays` in `review.ts`); §18 counts the same days.

Tests: `app/frontend/tests/unit/learning-review.test.ts` (§11–§14) and the E2E block "intelligent learning
(Release A, D-63)" in `tests/e2e/app.spec.ts`.

## 15. Advanced tests and confidence (Release B, D-63) — `src/learning/tests.ts`, `src/ui/pages/MathAssess.tsx`

- **Test types** (`config.kind`; a test recorded before Release B has none and is a *standard* test):
  - *Standard* — questions from the page's selection (1–100), as before.
  - *Diagnostic* — one question at level 2 and one at level 4 in every selected category (two per category).
    Placement per category: level 4 correct → placed at level 4, continue at 5; only level 2 correct → placed at 2,
    continue at 3; neither → not placed yet, continue at 1. A correct level-4 answer counts even after a slip at
    level 2 (the harder question was solved independently).
  - *Speed drill* — a short test (default 20 questions, 5 minutes; both adjustable); the report adds the pace.
- **Time limit** (`config.timeLimitMin`, 0 = untimed; 5–120 minutes): a wall-clock deadline `startedAt + limit`.
  The active-time clock pauses when the page is idle, so it cannot bound a test; the deadline does. At zero the held
  answers are submitted (`endReason: "timeUp"`). A test reopened after its deadline is submitted at once and its
  `endedAt` is the deadline, not the moment it was reopened.
- **Pace:** answered questions ÷ minutes used. Minutes used = wall time from start to end (capped at the deadline) for
  a timed test, otherwise the active time. Seconds per answer = time used ÷ answered questions.
- **Mark for review** (`marked`) is a navigation aid: the navigator and the review list show it. It never changes a
  score.
- **Templates** (`test-template` items) keep the type, categories, level, quantity, source and time limit — never the
  seed, so every start draws new questions.
- **Confidence** (`sure` / `unsure` / `guess`, optional, `MathItem.confidence`). Practice records it with the first
  check only; a test keeps the value held at submission. It is never part of a score: `scoring.ts` is unchanged and a
  unit test proves that marks and confidence leave every summary identical.
- **Calibration:** for each confidence, answers given with it and how many were correct. Practice: the first check
  (the moment the confidence was given). Tests: the submitted answer of completed tests. Unanswered or unassessable
  questions and answers without a confidence are left out.

## 16. Performance Dashboard 2.0 (Release B, D-63) — `src/learning/insights.ts`, `src/ui/pages/Insights.tsx`

Below the FB-08 metrics (§ unchanged), *Learning insights*:
- **Mistake Bank and retention** — the queue today (overdue, due today, upcoming, mastered) and, in the selected
  period, reviews done and *remembered* = reviews of Mistake Bank exercises answered correctly without help ÷ all such
  reviews (`completedReviews`, §11).
- **Confidence and accuracy** — the calibration above, for sessions in the selected period.
- **Tests by type** — completed tests grouped by type and timed/untimed: count, mean of the tests' percentages,
  answers per minute (all answered questions ÷ all minutes used) and how many were submitted by the clock.
- **Mastery map** — the categories with an answer (all of them on request, D-90) × levels 1–5 with the §12 rules: the share of recent
  independent answers correct; a dot means no answers; the colour repeats the mastery level, which is also given as text (title and
  accessible label) and in the *Overall* column, so it is never colour alone.
The period filter applies to retention, calibration and tests; the queue and the mastery map describe the present.

## 17. My Workspace (Release B, D-63) — `src/learning/workspace.ts`, `src/ui/pages/WorkspacePage.tsx`

Personal items in `algevia-results` (store `items`, kinds `collection`, `note`, `test-template`, plus Release A's
`review` and `pref`):
- **Collections** — up to 150 exercise *references* (id, fingerprint, dataset/generator version; never the exercise
  text), without duplicates. Practise (origin `collection`) or take as a test; rename, remove, delete.
- **Notes** — up to 8,000 characters, optionally about one exercise (added from the practice card). Since Release Z the
  notebook of §38.
- **Templates** — §15.
- **Goals** — a summary of Release A's goals, edited on Home.
- **Export** — every personal item as one JSON file (`algevia-workspace`, version 1). Since Release Z it can be read back (§38).
Items sync only on the owner's separate choice (`cloud/OFFLINE_SYNC.md` §16).

Tests: `tests/unit/learning-workspace.test.ts` (§15–§17), the E2E block "tests, confidence, workspace and insights
(Release B, D-63)" in `tests/e2e/app.spec.ts` and "workspace items" in `tests/cloud/sync.spec.ts`.

## 18. Performance Dashboard 3.0 (Algevia 3.5 Release N, D-76) — `src/learning/progress.ts`, `src/ui/pages/Progress.tsx`

Added below the FB-08 counts on the existing Performance page (no second dashboard). Every section follows the page's
filters (period, subject, activity, mode, category, level, language). Under a filter for a subject, a category or a level, a
session counts with its matching questions and their share of its time (§4), a test only when all its questions match, and a puzzle
not at all. Sessions are de-duplicated by id, so a
synchronised copy is never counted twice; abandoned sessions never count.

| Metric | Calculation | Denominator / rule |
|---|---|---|
| Question record | a mathematics or Computer Science question of a matched session | a test's questions only after it was submitted; a running test is never graded |
| Answered | scored outcome correct or incorrect (`metrics.ts` `scoredOutcome`: a test's submitted answer, a practice question's first check) | unanswered and unassessable questions are never answered and never correct |
| First-attempt accuracy | correct scored outcomes | answered |
| Final accuracy | answered questions that ended correct (practice: a correct retry counts; test: the submitted answer) | answered |
| Independent accuracy | correct among answered questions with no hint or solution before the scored answer (practice: the first check's own hints/reveal; test: none are offered) | independent answered |
| Accuracy with help | correct among the other answered questions | assisted answered |
| Rate display | a percentage is shown only when its denominator reaches `MIN_RATE` = 5; below that only "correct/answered" | — |
| Trends (day, week, month) | per period: answered, first-attempt accuracy, active time of answered questions ÷ answered, mean difficulty of answered questions, study time | the last 12 periods with activity; weeks start on Monday |
| Learning calendar | study time and answered questions per day, 26 weeks; where the screen is narrower it opens at the newest | days without a session are empty |
| Study time | active time of sessions (ActiveClock: idle and hidden time excluded), by mathematics, Computer Science, puzzles and by mode | a session mixing mathematics and CS questions is split as in §4 |
| Coverage | categories with at least one answered question | categories published in that subject; the levels practised are listed |
| Personal records | best submitted test score; most answers in a day; longest and current streak of study days (§14); longest run of independent correct answers in time order; fastest puzzle solved alone (§33) | puzzle times only within one kind and level, named as on the page of the puzzle; in mental arithmetic also within the same options; puzzle completion rates are never averaged with mathematics or across kinds |
| Test history | submitted tests, score as `scoring.ts`, change in percentage points against the previous run of the same repeat chain | timed tests are marked |

Charts are inline CSS bars and a CSS grid (no chart library), each with a table or text equivalent and an accessible
label; colours are the theme's accent and muted tokens, so they follow light/dark; tables scroll inside their card on
a phone.

## 19. Session continuity (Release N, D-76) — `src/learning/continuity.ts`, `src/ui/continue.tsx`

- **Paused instead of silently completed.** A practice session (mathematics or CS) stores its batch (`batch`, at most
  `MAX_RESUME` = 50 references, which keeps the session far below the Worker's 60 KB limit) when it starts. When the
  page, the batch or the activity changes before every exercise of the batch was tried, the session stays `active`
  (paused). With every exercise tried, a larger batch, or a session from before 3.5 (no batch) it is completed as before.
- **Logic boards.** The eleven board kinds (kakuro, futoshiki, magic square, cages, cryptarithm, number path,
  consecutive, logic grid, pattern, mines, nonogram) record the board in `progress`; an unsolved, unrevealed board
  stays `active` when left. (Earlier versions of this section said "twelve"; the code has always had eleven.) Since
  3.5.1 (D-80) the other six puzzle types are resumable too — see §22.
- **Tests** were already resumable (Release A) and stay `active` until submitted.
- **Continue learning** (Home, up to 3; My Workspace, up to 6) lists tests, paused practice and paused boards, newest
  activity first. Continuing hands over the same session: same id, items, answers, hints, reveals and active time;
  the clock resumes from the stored `activeMs`. Resolving a batch needs its exercises; an exercise that cannot be read
  (offline, missing) stops the resume with a message instead of changing the batch.
- **Timer and interruptions.** Only active time counts (idle after `IDLE_MS`, hidden tabs and pauses add nothing). A
  Smart Practice length (5–60 minutes, optional) is a guide shown beside the batch: reaching it shows a message and
  never ends or submits anything.
- **Ending.** "End" completes a paused session with what it holds; questions not tried stay unanswered (never
  correct). Nothing is finalised automatically; History shows a resumable session idle for an hour as "Paused".
- **Counting once.** A resumed session keeps its id, so metrics, the Mistake Bank and synchronisation see one session;
  practice evidence was never tied to completion, so pausing changes no score. Two devices continuing the same synced
  paused practice concurrently keep the newer version (existing last-writer rule; a completed session is final). Unfinished
  *puzzles* follow §22 instead since Release Z: there both versions are kept.

## 20. Tests page (Release N, D-76) — `src/ui/pages/TestsPage.tsx`, `src/learning/tests.ts`

- A dedicated route `#/tests` under "Practise smarter". The test still runs in the existing runner on the
  Mathematics/CS page; scoring (`scoring.ts`) is unchanged; all routes and templates of earlier releases still work.
- *Unfinished tests* stand first, exams included, with the answers given so far and the time until which they are open (§19). (D-90)
- Kinds: standard, diagnostic (two questions per category, levels 2 and 4), speed drill (timed, 5 minutes by
  default). Difficulty: one level ("fixed"), mixed levels, or a custom distribution.
- **Distribution.** Exact counts per level (1–100 questions in total) or whole percentages that must add up to exactly
  100, turned into counts by largest remainder (ties to the lower level; a level at 0 % never gets a question).
  Invalid input is shown and blocks the start; nothing is silently corrected. Stored as `TestConfig.distribution`
  with `level: 'mixed'`; a distribution that does not match the question count is ignored. Each level is loaded with
  its own seed, then the test is shuffled.
- **Comparison.** Submitted tests with the same kind, categories, difficulty (level or distribution), size and time
  limit are one test; its runs are listed in time order with score, change, accuracy (correct ÷ answered), active
  time, "time up" and mean difficulty.

## 21. My Workspace hub (Release N, D-76) — `src/ui/pages/WorkspacePage.tsx`

- One overview of favourites, the Mistake Bank (due, overdue, in review), collections, notes, test templates, saved
  logic configurations and Workbook templates, each read from the store that owns it (nothing copied), plus Continue
  learning and the 8 most recent sessions.
- Notes can refer to a category, a recorded result or a saved puzzle configuration (`Note.link`, validated by
  `cleanLink`; any other shape is dropped). Existing notes and their exercise references are unchanged. A link is
  part of the note document, which syncs only under the existing "Also sync my workspace" opt-in — no new category of
  personal data is uploaded.

## 22. Resumable puzzles (3.5.1, FB-11 … FB-17, D-80) — `src/learning/puzzleplay.ts`, `src/ui/play.tsx`, `src/ui/resume.tsx`

- **Every puzzle type resumes** where it was left. The 17 types of 3.5.1: the eleven logic boards (since Release N, through the session's
  `progress`) and, since 3.5.1, Sudoku, crosswords, word search (both games), number search, sliding tiles and memory
  pairs. The five types of Release Y (D-88) keep a play record too: chess (moves, wrong tries, hints), cryptogram (letters), anagram (answers
  and hints per word), arithmetic crossword (numbers and hints), mental arithmetic (answers; the clock continues, one try per question as before).
  Leaving the page, refreshing, closing and reopening the browser, and working offline all keep the puzzle.
- **Model.** The learning session (`LearningSession`, unchanged shape and `SESSION_SCHEMA` 1) stays the record of the
  attempt: stable id, puzzle reference (id, fingerprint, generator version, seed, language, parameters including the
  dictionary version and difficulty), progress, hints, reveal, active time, created/updated and status. For the six
  new types a **play record** (IndexedDB `algevia-results` version 3, store `play`, keyed by the session id; added by an
  additive upgrade that touches no existing store) holds the exact puzzle snapshot and its play state, versioned by
  `PLAY_SCHEMA` = 1:
  - Sudoku: digits, pencil marks (a bit mask per cell), checks, the selected cell;
  - crossword: letters per cell, checks, the selected cell (the snapshot carries grid, words and clue numbering, so a
    later dictionary change never alters a paused crossword — it is never regenerated);
  - word search: found words with their paths, hinted words, hints, and for Hidden Password the password attempts and
    whether the password was shown;
  - number search: found targets and hints; sliding tiles: the board, moves and hints; memory pairs: matched pairs,
    turns and hints.
- **Autosave.** The session is saved after every meaningful action (a digit, a note, a letter, a found word, a move,
  a turn, a hint, a check, a password attempt), as one IndexedDB write of the session followed by one write of the play
  record; there is no debounce window, so at most the action in flight is lost. Leaving the page, `pagehide` and the
  tab becoming hidden save the active time as well. The puzzle shows "Saving…", "Saved on this device" or "Unable to
  save on this device — progress is kept only while this page is open" (storage disabled or full); progress is never
  dropped silently.
- **What a puzzle tells while it goes on (D-90).** The progress line, the card on Home, the list in the workspace, two versions
  side by side and Results History show how much is *filled in*, right or not (`filled` of the session item: cells, letters, whole words of
  a crossword, shaded cells of a nonogram, decided cells of a minefield). Up to Release Z they showed how many entries were *right*:
  with every digit typed one could read off whether it was right, while "Check" counts as help for the same answer. Where every step
  is judged at once (word search, number search, memory, chess, anagram) and in older results nothing changes. When everything is filled in and something is wrong, the
  page says so without saying where. `correct` is recorded as before.
- **Ending an attempt asks first (D-90).** "Show solution" ends the attempt, "End" on Home makes it impossible to continue, "Restart"
  clears the board: each asks once in its place; the keyboard goes to "Cancel", Escape closes. "Restart" does not ask on an untouched
  or finished board. It saves the empty board at once: before, a page that was left after "Restart" came back with the old entries.
- **Validation on resume** (`checkPlay`): the play record must have a known schema, belong to the session's puzzle
  (id and fingerprint) and fit the puzzle — Sudoku givens unchanged and digits in range, the crossword shape
  unchanged, word-search paths spelling their words, password attempts only on a Hidden Password puzzle, number-search
  targets existing, a sliding board that is a permutation **reachable** from the start (permutation parity = parity of
  the blank's Manhattan distance; a swapped pair is rejected), memory pairs that are partners with turns ≥ pairs. A
  record that fails is never repaired, regenerated or reset: the owner sees a bilingual explanation and may discard it
  (after confirmation); until then it is kept.
- **Interrupted turns.** A memory card turned over when the puzzle was left is face down again on resume (only matched
  pairs are shown; the turn was not counted). A sliding puzzle resumes on its exact board, never reshuffled.
- **Timer.** Active time only (§19): the clock resumes from the stored `activeMs`; time while the app is closed, the
  tab hidden or the owner idle is never added, and nothing is counted twice. Exam deadlines are unchanged.
- **Completion.** Completing keeps the same session id: one result, never a duplicate; the play record is deleted.
  Autosaves are not attempts. A revealed solution or a shown password is assisted (as before). Abandoned sessions are
  never counted as completed.
- **Several puzzles.** Starting a new puzzle never ends a paused one. Home "Continue learning" lists unfinished
  puzzles with type, difficulty, language, progress, active time and last played. My Workspace → "Unfinished puzzles"
  lists them all, filtered by type and sorted by last played, with Resume, Restart (confirmation; ends the attempt with
  what it holds and opens the same puzzle as a new attempt — the existing new-attempt semantics) and Discard
  (confirmation; the session becomes `abandoned`: its record stays, is listed nowhere and never counted; its play record is deleted). Each
  puzzle page offers "Resume puzzle / Start a new puzzle / Manage unfinished puzzles" when it has paused puzzles, and
  lets the owner choose when there are several. Generating a puzzle that is already paused continues it.
- **Local and cloud.** Every move is saved on this device first, with or without the cloud. Since Release Z (G06, D-89) the owner can
  choose "Also sync unfinished puzzles": then the session and its play record travel together as one snapshot, queued on leaving,
  hiding or pausing and otherwise at most every two minutes, and the puzzle continues on another device with its board, hints and
  time. The choice is off by default; without it the play record never leaves the device. The learning-results choice carries finished
  puzzles only. Different progress on two devices is shown to the owner, who chooses; the other version is kept for 30 days. Rules,
  states and limits: `docs/cloud/OFFLINE_SYNC.md` §18.
- **Active time of several devices.** A session that was continued elsewhere keeps the time per device (`times`); a device adds only
  what the other side does not contain yet, so no minute is lost and none counts twice.
- **Compatibility.** Sessions from before 3.5.1 have no play record: they are not offered for resuming and are shown,
  completed or not, exactly as before. Puzzle ids, seeds, configurations, templates and results are unchanged.

## 23. Learning Center (Algevia 4.0 Release T, D-83) — `src/learn/`, `src/ui/learn/`

**Reading is not mastery.** Opening and finishing a lesson, the answers to its knowledge checks and flashcard reviews are
personal items of the kinds `lesson` and `card` in `algevia-results`. No learning session is written, so accuracy, the
Mistake Bank, mastery, goals and Smart Practice do not change. They stay on the device unless the owner chooses "Also sync my
lesson progress and bookmarks" (Release Z, D-89): records of two devices are joined, not overwritten (`src/learning/itemmerge.ts`,
`docs/cloud/OFFLINE_SYNC.md` §19).

- **Lesson record** (`records.ts`): first and last opening; *finished* only when the learner presses "I finished reading",
  with the edition read; for each check the **first** answer, the number of tries and, since Release X, the first answer of
  each later day. The mark can be taken back.
- **Reading place** (Release Z, G04; `useReadingPlace.ts`, `reading.ts`): the part of the lesson that stood on the reading line, a third
  down the window, for two seconds. It is a part and not a scroll position, so it fits every width, language and edition; a part that no
  longer exists is ignored. At the very top nothing is stored, so opening a lesson again does not lose the place. The page offers to
  continue there and never jumps by itself. *Continue reading* lists lessons that were opened and not marked as finished, and paths a
  lesson was read in, the latest first, with the first unfinished lesson as the next step.
- **Bookmarks** (Release Z, G03; `bookmarks.ts`): lessons, paths, concepts, terms, formulas, laboratories and tools, one item each with
  the title in both languages. Favourite exercises are a separate list and were not changed. A bookmark is evidence of nothing.
- **Related topics** (Release Z, G10; `related.ts`): *builds on* = published lessons of the concepts that a lesson's concepts require,
  *leads to* = the same relation backwards, *see also* = what the validated lesson names, *exercises* = the categories those lessons
  cover. Nothing is written by hand, so a link always leads to a published lesson.
- **Evidence for a concept** (`graph.ts`, `evidenceFor`), the strongest that is recorded:
  *practised* (*proficient* or *strong* by the exercise types that test the concept, §24) → *checked* (every answered
  question of its lesson was right, §24) → *read* → *assumed* (school knowledge without a lesson) → *none*,
  shown as "No evidence yet". Nothing is estimated.
- **"Start with"** lists the lessons of required concepts whose evidence is *none*, prerequisites first. Nothing is locked.
- **Learning paths:** the position is the number of finished lessons, the next lesson is the first unfinished one. A lesson opened from a path leads on to the
  next lesson of this path (`&p=` in its address), any other to the next one of its subject. The
  diagnostic of a path is described in §26 (since Release X), the next steps in §27.
- **Flashcards:** one card per term, formula and explained concept (`decks.ts`, no separate text). The learner judges the
  recall: *not known* = incorrect, *with effort* = assisted, *known* = correct, on the schedule of §11 at level 1. The state
  is replayed from the reviews, so it depends on nothing else. A day brings the due cards, longest overdue first, then at most ten
  new ones. In a round a card not known comes back at the end; only its first judgement is recorded.

**Step-by-step tutor** (`tutor.ts`), five kinds of problems; nothing is recorded and nothing typed is executed:

| Kind | A line is accepted when | Not decided |
|---|---|---|
| Order of operations | it has exactly the same value (rational arithmetic) | anything but numbers, + − · / ^ and brackets |
| Linear equation | it has the same solution set | non-linear terms, other letters |
| Elimination, 2 or 3 unknowns | the whole system has the same solutions | non-linear terms, a line that cannot be read |
| Boolean algebra | its truth table is the same | more than the variables A–D, other symbols |
| Truth table | every value of a column is right (columns of parts first) | — |

A Boolean statement of one's own that grows beyond 120 characters when → and ↔ are written out is refused at once (D-90). An unchanged line is neither right nor wrong. A wrong line is explained by what can be computed (its value, the solution
it would have, a row of the truth table, a frequent mistake that gives exactly this line). Whatever cannot be read is *not
supported*, never *wrong*. Hints come in three steps: the idea, the operation, the line; in a truth table they name the column to fill, say how its value
follows, and fill it. *Worked solution* shows every line of the problem, or the whole table. The tutor judges only these
kinds; it does not judge proofs.

Tests: `tests/unit/tutor.test.ts`, `tests/unit/learn-center.test.ts`, `tests/e2e/learn.spec.ts`.

## 24. Concept mastery (Algevia 4.0 Release X, D-87) — `src/learning/concepts.ts`

A concept names what tests it: whole exercise categories (`C04`) or single exercise types (`C35/walks`). The published
reference lists each type with the levels it is asked at; `build-learn.ts` refuses a type that is not published, and a type
of a used category that no concept claims, unless `UNTIED` (`scripts/learn/exercise-types.ts`) lists it with the reason why no
concept fits. An answer counts only for the concepts its exercise type tests; answers of one moment keep their order in the session.

Two scales, never combined:

| Scale | Evidence | Denominator |
|---|---|---|
| Exercises | independent outcomes of §12 (one per exercise per day), the last 30 of the concept's types | answers in that window |
| Knowledge questions | answers in the lesson, a diagnostic or a revision session: the first of a day counts, the latest day decides | answered questions of the lesson |

One status, the first that applies: *strong*, *proficient*, *developing* (the rule of §12, five answers or more) → *missed*
(a question of its lesson was wrong last time) → *checked* (all answered questions right) → *insufficient* (one to four
answers) → *read* → *assumed* → *none*. The levels of the counted answers are shown with it.

A concept is **shown** when it is proficient or strong; when no exercise tests it, when it is *checked*. A lesson is
**understood** when all its concepts are shown. Reading, opening and revealed answers never lead there.

*Case:* C35 with five handshake questions (4 right) and six walk questions (3 right): "graph" is proficient (4/5), "adjacency
matrix" is developing (3/6). Per category it would have been one number, 7/11, for both.

## 25. Weak areas (Release X, D-87) — `src/learning/weakness.ts`

*Weak* means *developing*: at least five independent answers, less than 70 % right. Below five answers nothing is called weak. A
knowledge question answered wrongly is listed apart as "check again", because it is one answer.

Each weak concept shows its evidence (right / answers, last date, levels), its open entries in the Mistake Bank and the
required concepts that are weak, missed or have too little evidence. "Start with" names the first required concept, foundations
first, that is itself weak or missed. Order: concepts that other weak concepts rest on, then lower accuracy, then the identifier.

## 26. Diagnostic (Release X, D-87) — `src/learning/placement.ts`, `src/ui/pages/DiagnosticPage.tsx`

A diagnostic belongs to a learning path and also covers what the path builds on directly. Topics with exercises are asked by
the diagnostic test of §15 (two questions per category, levels 2 and 4; same runner and scoring); lessons without
exercises by one of their knowledge questions, stored with its time as a personal item of the kind `diagnostic` (it leaves the device only as
in §23). Asked is the first question that has no answer yet, neither in the lesson nor in a diagnostic; when all have one, the question answered longest
ago (`nextCheck`, D-90: before, it was always the first, which a reader of the lesson had seen by then). The latest day decides, and on it the first answer,
whichever question was asked. A question can belong to several paths; the date that Home and
Performance show for a path is the last time a diagnostic of *this* path was answered (`askedPaths`, Release Z).

| Placement of a lesson | Answers |
|---|---|
| known | the level 4 question, or the knowledge question, was right |
| partly | only the level 2 question was right |
| start here | answers, none right |
| not enough evidence | asked, nothing answered |
| not asked | no diagnostic asked about it |

Suggested start: the first lesson "start here", else the first "partly"; else "no gap was found" when something was right, and
"not enough evidence" when nothing was. The latest submitted diagnostic of a category counts. The test answers are ordinary
evidence of §12; two answers never make a level. Nothing is locked.

## 27. Next steps on a path (Release X, D-87) — `src/learning/nextsteps.ts`

A list derived from the concept graph, the records and the day. Each step names the evidence that asked for it:

| Step | When | Reason shown |
|---|---|---|
| Lesson | the path builds on it and nothing is recorded | needed first |
| Lesson | not finished, not known, its concepts not shown | next, or the result of the diagnostic |
| Lesson, practice | before the path, when the diagnostic found a gap there | the result of the diagnostic |
| Questions | read, or known by the diagnostic, and a concept without exercises was never asked | confirm |
| Questions | one was wrong last time | missed |
| Practice | a tested concept has fewer than five answers: exactly the missing ones | n of 5 answers |
| Practice | a tested concept is weak: five questions | right / answers |

Practice takes the lowest level whose category × level cell (§12) is not proficient; after a diagnostic it starts at the
level of §15 instead, except for a weak concept. Only exercise types that test the concept are used. A topic found weak or
missed today comes after the others. The list ends when every concept of the path is shown.

## 28. Study plan and learning goals (Release X, D-87) — `src/learning/plan.ts`, `src/learning/pathprogress.ts`

Stored are only the owner's choices (`study-plan` and `learning-goals`, kind `pref`, synchronised under the existing
workspace consent): domains, study days, minutes a day, review preferences, goals with an optional date.

**Goals:** *finish the lessons* of a path (finished, or understood; labelled as reading) · *show understanding* of a path (concepts
shown / concepts) · reach *proficient* or *strong* in a category (§12). The goals of §14 are unchanged.
The date and the level of a goal can be changed later; the same goal cannot be set twice (D-90).

**Schedule** of 14 days, recomputed on every visit. A study day is filled in this order:
1. Reviews due by that day, first mistakes, then cards, up to their share of the day's minutes, but at least one. Reviews
   already done today count against the share.
2. One category goal a day, the one practised longest ago first, then in turn: five questions, or as many as fit. A turn done
   today is not planned again. On a day too short for a goal and a step, the two take turns by the calendar day.
3. The steps of §27, goals with the nearest date first; a step shared by two goals appears once. A long step continues on the
   next study day; no part is shorter than ten minutes (or half the day's minutes, if less), except the end of a step.

A goal to finish the lessons asks only for the path's own lessons that are neither finished nor understood, also those a
diagnostic found known, because the goal counts them. Without a path goal, the first unfinished path of the chosen domains is proposed. Today's minutes are reduced by the active
time of today's practice and tests, by lessons finished and cards judged today. Puzzles are no part of the plan and use none of
its time (D-90).

**Estimates:** lessons as published; a question takes the owner's mean time (five answers or more), else 2 minutes; a card 0.5; the
questions of a lesson 3. **Date:** the day on which the last step would end at this pace, at most a year ahead; answers that
turn out wrong add steps, so it moves. No date is given without a study day, because then there is no pace, nor for a goal of a category, whose level
depends on answers that nobody can foresee (D-90). A later date than the target is stated neutrally; nothing is ever overdue.

*Case:* Monday and Wednesday, 30 minutes, lessons of 20, 25 and 10 minutes: Monday 20 + 10, Wednesday 15 + 10.

## 29. Revision session (Release X, D-87) — `src/learning/revision.ts`, `src/ui/pages/RevisionPage.tsx`

Up to five parts: due mistakes, questions missed last time, due cards, short recaps of lessons, practice of weak concepts. The
part with the least time so far gets the next item that still fits, so the parts receive equal time as long as they have
material. Mistakes and practice are ordinary practice sessions (origins `review` and `smart`), cards use the card schedule, a
recap is reading. Recaps come first from the lessons of weak or missed concepts, then from finished lessons not opened for 14
days. *Finish this part* completes the practice session of the part, with untried questions left unanswered; leaving the page
only pauses it. A part without an answer leaves no session. **There is no total:** each part shows its own result. The state is a local item of the kind `revision`, so
a reload continues with the next open part.

## 30. Exam simulator (Release X, D-87) — `src/learning/exam.ts`, `src/ui/pages/ExamSetup.tsx`

An exam is a standard test with up to six sections (title, categories, level, questions, minutes; 100 questions in all),
instructions, a break between sections and a review rule: *move freely in the open section*, or *forward only*. Runner, storage and
scoring are those of §3 and §15. `examPhase` derives the open section from the start and the recorded marks:

- A section ends at its deadline or when the learner ends it; an ended section never reopens.
- The next one starts when the break is over, or earlier if the learner wants.
- The clock is wall time and also runs while the app is closed. After the last section the held answers are submitted once, with
  the time at which it ended. A recorded end or start is final, also when the computer's clock is set back.
- What is typed is stored within half a second and when the page is hidden or left (also in ordinary tests). Two tabs with
  the same test are joined (`mergeTest`): the last change of a question wins, an untouched question never erases an answer, and
  a section ended in one tab is ended in both.

While a test or an exam runs, the page shows nothing else: no links to lessons, laboratories or settings (D-90).

The report adds one row per section with the same outcomes and denominator as the total. Working time excludes breaks; when a
section has no limit, the active time is shown. Earlier
versions of the app read such a session as an ordinary test.

## 31. Report and period comparison (Release X, D-87) — `src/learning/report.ts`

The report shows a period beside the same number of days before it. It calls the functions behind the Performance page, so equal
names mean equal numbers. Every rate shows right / answers and has no percentage below five. Sections stay apart: study time,
mathematics, Computer Science, reviews, reading and cards, puzzles. No overall score is formed.

*Review completion:* the schedule of §11 is replayed; each review counts on the day it was due. On time = answered that day, or
earlier when that already moved the schedule; late; open = the day has passed. Reviews due today, days set by hand and everything
after an exercise was removed from the bank are not counted. Denominator = on time + late + open. A knowledge question counts
once a day.

*What changed* compares levels of categories and statuses of concepts at the start and end of the period; changes by reading
alone are not listed. Markdown and JSON contain the rows of the screen and no personal data.

*Case:* a mistake on day 0, right on days 1, 2 and 7: due on 1 (on time), 2 (on time), 5 (late): 2 of 3 on time.

## 32. Achievements (Release X, D-87) — `src/learning/achievements.ts`

Replayed from the history, with the time of the answer that reached each step; nothing is stored, announced or lost.

| Achievement | Counts | Steps |
|---|---|---|
| Strong categories | categories that were *strong* once (§12) | 1, 5, 15 |
| Paths understood | paths whose concepts were all shown at least once (§24) | 1, 3, 10 |
| Mistakes mastered | exercises of the Mistake Bank that reached box 5 | 1, 10, 50 |
| Long memory | any exercise answered right without help 14 days or more after its previous answer | 1, 10, 50 |
| Series | independent right answers in a row (§18) | 10, 25, 50 |
| Solved alone | different exercises solved without help | 100, 500, 2000 |
| Hard ones | the same, levels 4 and 5 | 10, 50, 200 |
| Tests | submitted tests, 10 questions or more, 90 % or more | 1, 5, 20 |
| Puzzles | puzzles solved alone (§33) | 1, 25, 100 |

A test counts as a whole: a step is reached when it was submitted. Opening pages, reading and help count for none of them.

Tests for §24–§32: `tests/unit/personal-learning.test.ts`, `tests/unit/exam.test.ts`, `tests/unit/launch.test.ts`,
`tests/unit/exercise-types.test.ts`, `tests/e2e/personal.spec.ts`.

## 33. The puzzle types of Release Y (D-88) — `src/ui/logic/{ChessPlay,WordNumberPlay}.tsx`, `src/learning/puzzleplay.ts`

Five kinds joined the puzzles of §7 and §22: `chess`, `cryptogram`, `anagram`, `arithcross`, `mental`. Session shape, active
clock, one result per attempt and resuming are the same as for every other puzzle. The exact state is a play record
(§22), checked by `checkPlay` before it is continued.

| Kind | `total` | `correct` | `completed` |
|---|---|---|---|
| Chess | the player's own moves in the line (1 to 3) | own moves found without a wrong try before them and without a hint that names the move | the task is solved |
| Cryptogram | letters to find (without the given ones) | of these, right in the moment of saving | the whole sentence is right |
| Anagram | words of the round | words answered with a listed word | all words are found |
| Arithmetic crossword | numbers of the list | numbers in their place | every equation is true |
| Mental arithmetic | questions of the round | right answers | every question was answered, right or wrong |

- **Chess.** A legal move that does not solve the task is taken back together with the reply that refutes it, and counted as a
  wrong try. A move the rules forbid is not a try, and neither is a typed text that fits several moves: the page
  asks which one is meant. Any move that keeps the forced mate in the stated number of moves counts as right.
  "Restart" within an attempt puts the pieces back but keeps its wrong tries and hints.
- **Anagram.** Right letters without a listed word are answered as "not in the list". That is no error: nothing is counted.
- **Mental arithmetic: accuracy and time stay apart (brief §33).** The result shows right answers of answered questions, accuracy,
  active time, and active time per answer. They are never combined into one number. One try per question. The time limit (none, 1, 2, 3 or
  5 minutes) runs on active time. A round that is stopped or runs out of time is saved with what was answered and with the
  reason (`stopped`: `player` or `time`), and is not *completed*. A round without an answer is no result. The answers are shown one by one; a round
  that is started again before its end, on the page or from the workspace, therefore stays in the history without being a result, and the
  new round is marked as a second attempt (`again`). Rounds with other operations, another number of questions or another limit are
  other exercises: **a best time is compared only within the same options and level.**
  Results History shows *right / answered* and the accuracy of each round next to its progress (right of all questions). Performance adds up
  all rounds of the filter: accuracy = right / answered (from 5 answers on, the minimum of §18), and active time / answered. The time of a
  round that was stopped includes the question that was left open.
- **Solved alone** (personal records of §18, achievement "Puzzles" of §32) means completed without a hint or a reveal, at the first attempt. A
  chess task and a round of mental arithmetic can be finished with wrong answers on the way; they are solved alone only when every answer
  was right at once.
- **A second attempt right after the end.** A solved or revealed board takes no more input. "Restart" then begins a new attempt with its own
  hints and time. The solution was just seen, so the session is marked (`again: true`): it stands in the history, and is neither a
  personal record nor "solved alone". Before Release Y a changed cell of a finished board was recorded as another quick result.
  The same holds for a puzzle whose solution was on the screen before, on whichever page and also by "Show solution" and "Show all answers"
  beside the puzzles: it counts as known until the app is loaded again (D-90).
- **Continuing.** `checkPlay` accepts a stored board only if it could have been reached: letters of the alphabet, listed anagram answers, numbers of
  the list in number cells, answers of the round. For chess the moves are replayed by the rules. Anything else is explained and never repaired (§22).
- Mental arithmetic counts as a puzzle and never as mathematics evidence: it changes no accuracy, mastery, Mistake Bank or
  review date of §3–§13.

## 34. Daily puzzle pack (Release Y, D-88) — `src/learning/pack.ts`, `src/ui/pages/PackPage.tsx`

- **The plan is a function of the date and the choices:** 3 or 5 puzzles, easy, medium or hard, and the language of the word
  puzzles. The 22 types stand in five groups; a pack of five takes one type of each group, a pack of three takes three neighbouring
  groups. A group moves on by one type each time it is taken, so every type comes up within five days in packs of five and within nine
  days in packs of three, and no type stands in the packs of two days in a row. The date is the local calendar day; at midnight the page goes on to the new
  day unless a day was chosen. `PACK_VERSION` is part of the plan; the groups are never changed or reordered under the same version.
- **An ordinary puzzle.** Each place is a normal puzzle with a seed made from the date. It is generated on the device: no
  download, no request. Its session has the origin `{kind: 'pack', date, pack: '1/5/medium/ar'}`.
- **One result per puzzle.** The state of a place is read from the sessions of that day. *Finished*: the puzzle was solved, its solution was
  shown, or a round of mental arithmetic was stopped or ran out of time. *Paused*: the board is on this device and continues as the same session. *Away*: it was begun
  on another device and only its result was synchronised; the page says so and offers a new start here. A finished place is
  not offered again; if two devices finished it, the first result is shown. The page says of each finished place how it ended (§6) and how many
  of them were solved without help, so a pack of shown solutions does not read like a solved one (D-90). "End" and "Restart" in the workspace, and "Restart" in the middle of
  a round of mental arithmetic, end an attempt without a result; the new attempt belongs to the pack again. A puzzle played again after it was finished is ordinary practice without the origin.
- **The choices of a day are fixed by its first puzzle.** Until then they can be changed. They are a personal setting (item `pref`, id
  `pack`) and synchronise with the other settings under the existing consent.
- **After the whole pack** one suggestion is shown with its reason: the type that went least well one level lower; else the one
  with the most hints one level lower; else, when everything was solved without help, the hardest one level higher. At level 1
  or level 5 the level stays, and the text says that it is the lowest or highest one. The suggestion can be ignored.
- The pack is separate from the Daily Challenge (§14). It adds no streak and no reminder; its puzzles count in Performance
  like any other puzzle, once.

## 35. Staged hints (Release Y, D-88) — `src/engines/logic/hints.ts`, `src/engines/puzzles/sudoku-steps.ts`

- **Where, why, value.** The first press marks the place, the second gives the reason, the third fills in the value. **Each press
  counts as one hint.** Entering a value before the last stage leaves the count as it is.
- A wrong entry is named first; then the reason stage is skipped, because the entry is simply not right. If no short argument exists, the hint
  says so and gives a value without a reason.
- Sudoku counts checks and hints together, as before (`hints` of the session); its solving path (every step with its strategy) opens
  only after the puzzle is solved or revealed.
- **Meaning of existing results unchanged.** A result with any hint was *with help* before and still is. Older results are not touched. What
  changed is the number of presses until a value appears, so counts from before Release Y are not comparable one to one with later ones.
- Which types have stages: `docs/PUZZLE_POLICY.md` §5.

## 36. Custom puzzles (Release Y, D-88) — `src/engines/custom.ts`, `src/learning/custom.ts`, `src/ui/pages/EditorPage.tsx`

- Stored as personal items of the kind `custom-puzzle` on this device only. The kind is not synchronised, and neither are the sessions
  of custom puzzles; the preview before synchronisation is turned on does not count them. The workspace export contains them.
- Saving stores what the form showed when the button was pressed. What is typed during the check stays in the form as a change that is not
  saved. Deleting a puzzle ends its paused game; finished results stay in the history. After a change to the puzzle, a game paused on the earlier
  version cannot be continued and can be discarded.
- **No evidence.** The player wrote the solution, so a result says nothing about solving. It stands in Results History with the
  mark "custom" and counts nowhere else: not in metrics, study time, records, streak, daily goals, achievements, reports or the daily pack.
  In the CSV export it is marked in the last column (`own_puzzle`).
- Only a puzzle that passed the check of its type can be played (`docs/PUZZLE_POLICY.md` §4). The check runs again when the puzzle is
  opened, so a changed or damaged item is refused instead of played. A check that could not run or took too long is no verdict: the
  same button makes it again.
- A game keeps the puzzle it was opened with while its moves are saved. A puzzle that is still being made and is not saved is not replaced
  by another one without a question.

Tests for §33–§36: `tests/unit/{chess,chess-proof-mate,chess-proof-win,words-numbers,hints,sudoku-steps,pack,custom,puzzle-lessons,puzzle-policy}.test.ts`,
`tests/e2e/puzzles.spec.ts`, `scripts/verify/chess_puzzles.py`.

## 37. Parts of Home (Algevia 4.0 Release Z, G09, D-89) — `src/ui/home/`, `src/settings/layout.ts`

Home calculates nothing of its own. Each part calls the function of the page it leads to, so the two cannot disagree:

| Part | Shows | Function | Page |
|---|---|---|---|
| Continue | unfinished tests and practices, lessons and paths being read | `unfinishedSessions` (§19), `openLessons`, `openPaths` (§23) | the activity itself |
| Lessons for you | the next 3 lessons with their reason | `nextLessons` | Learn |
| Reviews | mistakes due today and overdue; when the next ones are due and how many come within seven days (D-90) | `queueCounts`, `comingReviews` (§11) | Mistake Bank |
| Daily Challenge | state of today's 5 exercises and of the puzzle pack | `dailyStatus` (§14), `packStatus` (§34) | Mathematics, Daily puzzles |
| Practice | the category that needs practice most, with its reason | `mostNeeded` (§13) | Smart Practice |
| Goals | today's questions and minutes, streak, the first two learning goals and a link to the others; with learning goals it has a row of its own | §14, §28 | Study plan |
| Puzzles | unfinished puzzles | `unfinishedSessions` with the play records (§22) | My Workspace |
| Results | the last 5 *completed* sessions | the session list of §6 | Results History |
| Concepts | taught concepts by level of evidence | `countGroups` (§24) | Performance |
| Diagnostic | the newest result and where to start | `diagnosed`, `placementText` (§26) | Diagnostic |
| Library, Recent, Sections, Datasets | published numbers, last pages, links, downloads (the table of all categories opens on request) | manifests, `#/offline` | — |

- **Arrangement.** Every part can be hidden and moved, also with the keyboard. Four ready-made arrangements exist: standard, learning,
  puzzles, short. The arrangement describes one screen: it stays on the device and is not part of the exported settings.
- **Earlier arrangements.** The former part "today" became seven parts in its place. Whoever arranged Home before keeps the order and
  what was hidden; new parts are offered in the dialog and not shown unasked. Whoever arranged nothing gets the standard of the version.
- **No records yet:** each part says what would appear there and offers the first step.
- Reading appears under *Continue* and *Lessons for you* only, never as mastery.

Tests: `tests/unit/{navigation-home,personal-learning,progress,learning-review}.test.ts`, "G09" in `tests/e2e/personal.spec.ts` (each part is
compared with its page), the Home test in `tests/e2e/design-system.spec.ts`.

## 38. Notebook and search (Release Z, G01, G02, D-89) — `src/learning/{notes,notetext,transfer}.ts`, `src/ui/{search,searchIndex}.ts`

- **Note.** Title, text (≤ 8,000 characters), up to 8 links, up to 10 tags, pinned, formatted or plain. A note from an earlier version keeps
  its shape: new fields appear only when they are used, and a single link that an earlier version can show stays where that version looks
  for it. Links lead to an exercise, category, result, puzzle, lesson, path, concept, term, formula, laboratory or tool.
- **Saving an edited note** compares the stored note with the one the editing began with. When it was changed or deleted meanwhile in another
  tab or by the synchronisation, nothing is replaced: the text becomes a note of its own and the page says so. (Edits of two devices
  that were both offline are decided by the account: the later one stays, `docs/cloud/OFFLINE_SYNC.md` §16.)
- **Formatting** is a small part of Markdown (headings, lists, quotations, bold, italic, code, formulas, links). It is read into data and drawn as
  elements; HTML stays text. A link leads to a page of the app or an https address. A formula passes the limits of the LaTeX editor, and at most 100 are
  drawn in one note.
- **Export and import.** The workspace file contains every personal item. An import first shows per kind what would be added, updated, left as it
  is or refused, and changes nothing before it is confirmed. It never deletes; of two versions of one item the later one stays, and
  learning records are joined as between two devices.
- **Search** covers pages, categories, laboratories, tools, puzzles, lessons, paths, concepts, terms, formulas, notes with their text, tags and
  links, collections, templates and own puzzles, in both languages at once.
  - *Normalisation:* letter case, vowel marks, forms of alif, ى/ي, ة/ه, digits of both scripts, the Arabic article and joined particles.
  - *Order:* the whole name, the beginning of the name, words of the name, other names, text. Results without filler words ("of", "the", «في»)
    come after those that contain every word. One typing error is forgiven only when nothing matches otherwise, and the page says so.
  - A query is not sent, not stored and not written into the address. Offline it works with what the device holds: the index of lessons
    always, the names of concepts, terms and formulas once they were loaded.

Tests: `tests/unit/{notebook,transfer,search,related,reading}.test.ts`, `tests/e2e/academy.spec.ts`.
