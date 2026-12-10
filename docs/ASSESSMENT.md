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
  - the Gauss–Seidel iterate.

  The page shows one field per value. A shape the checker does not recognise is labelled *unassessable* and is never
  scored.
- **Exact comparison.** Every field is parsed into an exact rational number and compared by rational equality. A field
  may be an integer, a decimal or `a/b`. Arabic-Indic digits, the Unicode minus sign and the Arabic decimal separator
  are accepted. So `6`, `6.0`, `12/2` and `٦` are the same answer, while `6.01` is not.
- **Gauss–Seidel iterates.** These are stored rounded to 4 decimals, so they are accepted within ±0.0001, still in
  exact arithmetic.
- **Nothing is evaluated.**
  - No expression is evaluated, and no `eval`, `Function` or dynamic code is used.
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
| Question | A mathematics item of a practice session or of a **submitted** test. A test still in progress is not graded, so it shows nothing before submission |
| Scored outcome | Test: the submitted answer. Practice: the first check |
| Attempts | Every practice check plus every answered test question |
| Answered | Scored outcome correct or incorrect |
| Correct / Incorrect / Unanswered | Counts of scored outcomes |
| Accuracy | correct ÷ answered. Shown as "—" when nothing is answered: missing evidence is not reported as 0 % |
| Corrected after retry | Practice questions whose first check was wrong and a later one right |
| Unique exercises solved | Distinct exercise id + fingerprint with a correct scored outcome |
| Tests completed / average / best score | Submitted tests and the mean and maximum of their percentages |
| Study time | Active time of every session (all activities) |
| Time per question | Active time of mathematics sessions ÷ answered questions |
| With help | Answered questions where a hint or the solution was shown before the scored answer |
| By category / by level | Accuracy per group. A group with fewer than 5 answers is marked as little evidence |
| Strongest / needs practice | Groups ranked by accuracy (at most 3 each, never the same group twice) |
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
  - If IndexedDB is unavailable, results are kept in memory for the open tab and the pages say so.
- **Synchronisation** is optional and only for the owner. It applies only when:
  - the owner is signed in;
  - cloud sync is on; and
  - the owner separately chose **"Also sync my learning results"** in the sync set-up, or the *Sync learning
    results* button.

  Without that choice nothing about results leaves the device, and the device does not download results either.
  Turning it on later takes a snapshot, so the account's results arrive.
- **Upload path.**
  - The existing outbox, mutation ids, epochs, last-writer-wins and tombstones are reused (`src/cloud/sync.ts`,
    `local.ts`).
  - A changed or new session is queued. A deletion in Results History queues a deletion of the account's copy.
  - An older copy never replaces a newer one, and a cleared results store never deletes the account's copies.
- **Server** (migration `0005_learning_results.sql`, additive): table `learning_sessions`.
  - One row per session. The session document is stored as JSON, at most 60 KiB. It holds references, typed
    answers, outcomes and timing; no corpus text, answers or solutions are copied.
  - `activity`, `mode`, `status` and `started_at` are kept as columns.
  - Index on `rev`.
  - A completed row is changed only by a deletion; this is enforced in the decision step and again in the SQL
    `WHERE` guard.
  - Pushes keep the D-59 bounds: at most 50 mutations, the device keeps a push under 200 KiB, and there are 2 D1
    batches per push.
  - The change feed returns at most 20 sessions per page.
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
- **Workbook Builder.**
  - Sections of Sudoku, crossword or word search, each with its own parameters.
  - Sections can be added, removed and moved up or down.
  - An optional cover page with contents.
  - Page numbers continue across puzzles and keys.

PDF stays limited to Sudoku, crosswords and word search: mathematics exercises are not exported to PDF.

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
