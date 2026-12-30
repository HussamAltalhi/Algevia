# Progress — Algevia

Last update: 2026-12-30. Evidence links point to `reports/`.

## 2026-12-30 — Algevia 4.0.0 released (Release AA, D-90)

- **Released (REAL, with the owner's approval):** PR #42 merged as `8820596` (tree identical to the tested `c26b370`), after all eight checks on GitHub; Pages run 52817357509 passed, all seven
  jobs. The Worker and the database were not touched.
- **Live checks (REAL, Edge, synthetic records):** 35 of 35 checks of the deployment with every data file (shell `ea771e74a0cb`); 56 of 56 without a connection; 188 browser tests on the site itself (puzzles and
  workspace 81, laboratories and tools 64, the others of this release 18, a choice of the general ones 25); 23 of 23 read-only checks of the cloud service. One laboratory test failed there
  at first, because it takes every address but that of the test computer for a foreign one; as a copy that names the site it passed with the other 63.
- **Rollback target:** site `9bf1515` (Release Z). The way back was tried in one browser with artificial records before the release (REAL): 59 results, 24 items, 5 saved boards and 7 settings
  unchanged; the results, eight unfinished puzzles, a goal with its new date and three workbooks open there. A workbook of page design 3 is then built with the design that Release Z knows.
- **The programme ends here.** No new one starts by itself; development waits for the owner's feedback (`docs/NEXT_STEPS.md`).

## 2026-12-30 — Algevia 4.0 Release AA: integration and completion (D-90), on `release-aa-integration`

- **Read again:** the brief, line by line against the app, by two AI agents whose only task was to find what is missing. Personal learning, puzzles, workspace and
  synchronisation: 226 demands, 200 met, 26 partly, none missing. Content, laboratories, tools and design: 23 points. Three more agents read the changed code and named 29 faults. All are
  corrected, each with a test where a test can show it. Decisions: D-90. What a user notices: `docs/RELEASE_NOTES.md`. No requirement changed its status; the evidence in
  `docs/ALGEVIA_4_REQUIREMENTS.md` names what was added.
- **Built (REAL):** the lesson on evaluation methods, more theory in ten lessons, 25 terms and seven references (content 1.6.0); one Arabic word for one thing in the whole
  app; pages that open at their top and are found again on "Back"; formulas that a screen reader can read; the laboratory *Functions and graphs* in place of the page with
  the same drawings; page design 3 for workbooks; one rule for strong and weak categories; goals whose date can be changed; the register
  `docs/CURRICULUM.md`. No exercise, dataset, generator version, Worker or migration changed.
- **Every page looked at (REAL, Edge):** a program opened 3,285 views in seven combinations of language, theme and width (360 to 1920 px) and looked for sideways scrolling, clipped or
  overlapping text, weak contrast, controls without a name, small targets and errors. Visual run of the final build: 35 pages in six combinations, no sideways scrolling, no weak contrast, no
  error. All 23,749 different Arabic texts and the texts of 759,459 worked steps were drawn and measured for numbers and signs that stand the wrong way round. Keys were typed into 1,728
  text fields on 503 pages: each keeps the cursor.
- **Old data and old puzzles (REAL, one browser, artificial records):** the update from 3.5.1 (24 results, 6 items, 6 saved boards, 6 settings) and from Release Z (58, 22, 7, 7): nothing lost,
  nothing changed. One unfinished puzzle of each of the 17 types of 3.5.1 went on, and so did the five newer types, an open test, a running exam, a lesson, a stored workbook and downloads,
  also without a connection. The same seeds give the same 606 puzzles and 6,600 exercises as the original program of 3.5.1.
- **Loading (REAL, processor slowed four times):** the first visit needs 532 KB in 91 requests (3.5.1: 718 KB, 103 requests; Release Z: 802 KB), and the heading of Home stands after 781 ms (874). The
  start needs more calculation than in 3.5.1 (longest 118 ms, before 57). All numbers: `docs/ALGEVIA_4_FINAL_REPORT.md` §33.
- **Found by the checks of this release itself:** faults that its own changes had brought, corrected before the first commit and each held by a test: the start page loaded every exercise
  generator again through a helper; a file could not be imported when the connection was lost during the very first visit; an import said "not a valid batch" when the code that checks it had not
  arrived; a digit could stand in a crossword; Escape did not close a question after a double click.
- **Synchronisation (REAL, local D1):** unchanged in what it does; 1,000 long random histories of several devices passed, and all 42 cloud browser tests.
- **Offline (REAL, Edge, final build):** 56 of 56 checks.
- **Regression gate (REAL, local, Edge, `--full --run`):** 26 of 26, working tree clean: 2,106 unit tests, 412 browser tests, 42 cloud browser tests (real Worker on a local D1), 150 Worker
  tests, 216 Python tests. All seven datasets verified again: 129,000 answers, 759,459 steps, no duplicate. Lessons: 1,855 examples and questions, 1,802 by a program and 53 by reading, 2,061
  calculations, 253 programs, 300 chess positions. First load 220.3 of 230 KB, start page 298.1 of 320 (new limit), shell 6,118 of 6,200. Afterwards only its results were entered in documents.
  Sub-path build: 35 of 35 checks with every data file.
- **First round on GitHub (REAL), `6087c21`:** six of eight checks passed. Both runs of the app check failed in the same one of 412 browser tests: right after a click on a tab it typed a
  function into the view that was just leaving. The app was right. In an older Chromium on this computer the test failed 7 of 16 times, in Edge never. With every change of the address
  250 ms late, five more places like it showed up in seven tests. All are corrected; then 411 of 412 browser tests passed with late addresses, late files and a busy database at once (the
  last one only knows its usual port), and all 42 cloud browser tests. The rule: `docs/TESTING_GUIDE.md`.
- **A fault of the app, found by the gate for these corrections (REAL):** one of 412 browser tests pressed a key before the app listened for keys. The listeners for keys and for a new
  address came only after the first picture had been drawn. A tap on the menu in that moment changed the address and not the page, and the same link did nothing afterwards; shown with
  3.5.1, with Release Z and with this build. Now they are there with the picture (`App.tsx`). Two new tests tap and press in that very moment: both failed before the correction and
  passed 12 of 12 times after it. With everything that React does after drawing 350 ms late, 412 of 414 browser tests pass; the other two cannot run in that set-up (one knows only its usual
  port, one waits for more than a thousand frames).
- **Full gate on the corrected state (REAL, `--full --run`):** 26 of 26, working tree clean, 414 browser tests; the other numbers as above. Afterwards only its results were entered in documents.
- **Not verified:** Safari, Firefox, real phones, a printer and a screen reader; no expert of a subject, no lawyer and no native speaker has read all lessons. The list of
  limits: `docs/ALGEVIA_4_FINAL_REPORT.md` §39.
- **Next:** green checks on GitHub, then publishing, which the owner has approved. After that no new programme starts; development waits for the owner's feedback.

## 2026-12-30 — Algevia 4.0 Release Z released (D-89)

- **Cloud service first (REAL, with the owner's approval),** after all eight checks of the commit `51ef563` had passed.
  - *Staging:* version `0881b50f`, 18 of 18 health checks with schema 8, no row changed (migration `0008` was applied there before the measurement).
  - *Backup:* a private export of the production database, verified by its checksum and restored into an isolated local database.
  - *Production:* 23 of 23 health checks before. Migration `0008` applied. The row counts of every table are the same before and after it, and again after
    the release (results 2, puzzles 0, favourites 2, settings 7; the two new tables are empty). The Worker before passed 23 of 23 on the new database, too.
    New version `ade68163`: 23 of 23, health schema 8.
- **Released (REAL):** PR #41 merged as `9bf1515` (tree identical to the tested `51ef563`); Pages run 52645904284 passed, all seven jobs. Its last job confirmed for
  the first time that the server delivers exactly the release that was built.
- **Live checks (REAL, Edge, synthetic records):** `verify-deployment --all-chunks` 35 of 35 (every dataset chunk, 169 Learning Center files, content 1.4.0; shell
  `c40e3aa6ab8d`), the offline check 56 of 56, and the 61 tests of `academy.spec.ts` and `puzzles.spec.ts`. The live page may connect to its own origin and to the
  Worker only.
- **Rollback targets:** site `2ea881c` first, then Worker `1e28a815`. The two new tables can stay; older versions ignore them.
- **Requirements:** G06 was the last open one; all 99 are fully implemented. Release AA checks them once more.
- **Not verified:** no unfinished puzzle and no lesson progress has travelled through the live service yet, because that needs the owner's sign-in; the tests
  cover it on a local D1, and synthetic puzzles travelled through a copy of the service on staging.

## 2026-12-29 — Algevia 4.0 Release Z: workspace, search, offline content, several devices (D-89), on `release-z-workspace`

- **Built (REAL):** G01–G10. One search in both languages over lessons, concepts, terms, formulas, exercises, laboratories, tools, puzzles and own
  records; notes with formatting, formulas, tags, several links and an import with a preview; bookmarks; lessons and paths that go on where
  reading stopped; focus mode; keyboard shortcuts with a list; the page *Offline content* (`#/offline`); a Home of parts that can be hidden,
  moved and arranged in four ready-made ways; related topics; unfinished puzzles and lesson progress on several devices, each on a consent of its
  own. Rules: `docs/ASSESSMENT.md` §17, §23, §37, §38, `docs/OFFLINE_OPERATION.md`, `docs/cloud/OFFLINE_SYNC.md` §4 and §15–§19. No exercise,
  dataset or lesson changed; no new dependency; no limit of `budgets.json` raised.
- **Cloud service:** migration `0008` adds two tables and changes none. It has to be applied, and the Worker deployed, before the site. On local D1 a state of an unfinished puzzle writes 3–4 rows; around the clock on two devices that is at most 4.3 % of the
  rows a free plan may write in a day (`docs/cloud/COST_AND_CAPACITY.md` §8).
- **Independent review:** three AI agents had the task to break it: synchronisation, downloads with Home, search with notebook. They reported 38
  findings; all are corrected, each with a test where a test can show the fault. Among others:
  - *Synchronisation:* a row counted as received although the page closed or the storage refused before it was written; the clock of one device
    decided over answers it had never seen; a puzzle solved on one device could give way to an attempt only ended on another; one failed write
    switched the whole tab to memory without a word; a deletion was lost when the page closed during a running cycle; a cycle that the owner
    had paused still ended as "synchronised".
  - *Downloads:* "Remove" was undone by a larger download that was still running; the search did not work offline after everything had been
    removed and one subject downloaded again; sizes were not those of the files; "Stop" waited for a request that hangs.
  - *Home:* two parts showed another number than the page behind them.
  - *Notebook:* some mathematics typed as plain text was changed by the formatting; an edit could replace a newer version from another tab; one
    damaged note took a page down.
  - *Reading and search:* the reading place moved on without the reader; short Arabic nouns and plurals were not found.
- **Several devices in one test:** `tests/unit/support/sync-lab.ts` runs the app's own synchronisation on two or three simulated devices against the
  Worker's own code and SQL, with lost answers, closed pages, full storage, wrong clocks and an account restored from a backup. In random
  histories no progress may be lost, all devices must end equal and nothing may be sent for ever.
- **Are the tests good enough?** The rules of the storage and the synchronisation were broken on purpose, one at a time. The first run showed
  that 65 of 115 such mistakes went unnoticed. `sync-rules.test.ts` and more cases in `results-store.test.ts` and `puzzle-sync.test.ts` close
  the gap: of now 132 mistakes 127 are noticed; the other five change nothing that can be seen, because a second safeguard stands behind
  them. The Worker's own tests notice all nine rules tried there, in the code and in the SQL guard that repeats them; the rule tests of
  unfinished puzzles notice 31 of 31. Then 2,000 long random histories of devices and 20,000 of single puzzles passed.
  Writing these tests showed five more faults, all corrected: a note that was deleted while its category was off did
  not come back when an edit of it still waited; a note or result that had never been sent, deleted while its category was off, would have been sent
  afterwards; after a restored backup every puzzle that had gone on was presented as a choice between two versions, and one that was discarded
  shortly before came back; a deletion during a running cycle could remove a later edit of another device.
- **Older faults found and fixed (in the published app until this release):** an exercise category downloaded alone could not always be opened
  offline; favourites, history and imports did not recognise Computer Science exercises by their identifier; after an update the app could fail to
  open without a connection; and in the synchronisation of results: rows that were never written, deleted results that
  came back, a deletion that was lost when the page closed during a synchronisation, changes of a device with a slow clock that were ignored,
  a solved puzzle that gave way to an attempt only ended elsewhere, a choice that did not stop a running upload.
- **The update rehearsed (REAL, Edge):** the published version (`2ea881c`) was used with synthetic data of every kind, then the new version was delivered at
  the same address to the same browser profile, once at the root and once under `/Algevia/`.
  - The first run found a defect of every version since D-71: after the update the app did not open without a connection. The new shell held the start
    page of the version before, from the browser's cache. Cause and correction: D-89, "A version is installed whole or not at all".
  - After the correction nothing was lost or changed: 22 sessions, 10 personal items, 9 stored games, 5 settings. 20 unfinished puzzles were listed as
    before, and one of each of 20 types was compared and continues exactly. Older downloads are recognised, and the app opens without a connection.
  - The way back was rehearsed too: the published version opens with everything the new one had written (a formatted note with tags, a bookmark,
    reading places, another Home), changes none of it and works without a connection; then the new version takes over again.
  - Five browser tests repeat an update as GitHub Pages delivers it (renamed scripts, the old ones gone, old copies for ten minutes); all five fail on
    the version before the correction. 20 unit tests cover the service worker; 22 of its rules were broken on purpose and each was noticed.
- **Release workflow:** the check of the live site now waits until the server delivers exactly the release that was built. Before, it could have
  confirmed the release before, or a mixture of the two.
- **Continuous integration:** the cloud browser tests are a job of their own, because they take longer now and the web job has a time limit. On the first
  commit (`8af7dd1`) seven of the eight checks passed; one of the two runs of the browser tests failed 1 of 326. The test ended a puzzle from a second
  tab while the first tab was still storing its last state. The app was right; the test waits for that now.
- **Browser tests that failed by chance:** on the second commit (`b6fa06b`) six of the eight checks passed. Both runs of the browser tests failed, in 1
  and in 2 of 329, in three tests that had always passed here. Each read a page or left it before it was ready; the app was right. They are corrected,
  and every other place that reads at once was read again in all browser tests. Since the publishing workflow runs these tests once more, chance must
  not decide. The whole suite therefore also ran under a condition made to show such faults: a second connection kept the results database busy, and
  the files of the app arrived 60 to 260 ms late. The test of the goals had failed 3 of 5 times under it; after the correction all 329 passed. How
  to write such tests: `docs/TESTING_GUIDE.md`, "Browser tests that read too early".
- **The third commit (`0b290e2`)** passed six of the eight checks. One of the two runs of the browser tests failed 1 of 329, one of the two runs of the
  cloud browser tests 1 of 41. Both causes were found on this machine:
  - *A message that vanished.* When the server had ended the session, the app said so for 0.4 s and then "Not signed in."; the test failed when it looked
    later. The published version has the same fault. The reason now stays in every tab until the next sign-in. Two tests look twice; both
    fail on the published version.
  - *An app that did not open.* The update test closed the last page and opened the app again at once, while the new version was taking over. In that
    moment Chromium can stop the version before although it still has to answer (known and open: Chromium issue 589233823, Playwright issue
    44287); with a test tool attached the page then never opens (4 of about 250 runs here). The test now waits until the new version is in charge, as
    in real use: 120 of 120 runs passed. Without any test tool, in an ordinary Edge on an overloaded computer, 2 of 300 updates left an
    empty page when the app was opened again within 0.04 s, and 1 of 238 showed the error page when it was opened after 0.1 to 0.5 s. Loading the page
    again opened the app every time.
  - *What this search also showed:* "Try again" on the error page could not help when a file of the app had not arrived, and a missing file of the new
    search or of the new list of shortcuts took the whole app with it. After an update both can happen in a second tab that is still open. "Try
    again" loads the app again now, and the two dialogs are closed with a notice. Three tests; all three fail on the build before.
- **Before the fourth commit** the first full gate passed 24 of 26 checks. On the computer under full load 2 of 332 browser tests and 1 of 150 Worker
  tests failed, each for a reason of its own:
  - *The caret came a frame late.* After "bold" in a note (new), and after a symbol button of the tutor (published since Release T), the caret was set
    with the next drawn frame. What was typed before that replaced the marked word or stood at the end of the line. It is set at once now.
  - *A key that nobody heard.* The keys of a lesson (N, P, B; new) were registered after the lesson had been drawn; a key pressed in between did nothing.
    They are registered together with the lesson now. For the same reason the puzzle editor reads its address like the other pages and the daily
    pack moves the focus to an opened puzzle at once.
  - *A refused request.* The Worker refuses a body that is too large before it has read it. Under load the closed connection reached the test before the
    answer did. Only the helper of the tests was changed: it sends such a request again.
  - Two new tests make these moments happen every time: 12 of 12 runs failed on the build before, 12 of 12 passed after the correction.
  - *The search for more of them:* on a trial build everything that React does "after drawing", and every drawn frame, comes 350 ms later. 333 of 334
    browser tests and 42 of 42 cloud browser tests passed on it. The remaining one (R-017) reads more than a thousand drawn frames and only ran
    out of time; in the ordinary gate it needs 32 of its 120 s.
- **The fourth commit (`bb24ac3`)** passed all eight checks. With the owner's approval the test service (staging) was updated then: migration `0008`
  applied, the row counts of all other tables unchanged, 18 of 18 health checks before and after, 15 of 15 checks of the new tables with made-up
  rows (removed again). Two faults were found before the live service was touched, both older than this release:
  - *Requests above the computing time of the free plan.* On Cloudflare a request filled to the limits took up to 13.8 ms (sending) and 12.5 ms
    (receiving) of the 10 ms that the free plan allows. All were answered, but nothing promises that. A push now takes at most 64 KB instead of 200, a
    page 8 unfinished puzzles and 8 sessions instead of 20 each. The second measurement, filled a little more than that, stayed at 4.6 to 8.7 ms, with one
    push of 75 KB at 11.5 ms and two pages of 10 sessions just above 10 ms. A page of 8 states at the size limit took up to 16.6 ms; no puzzle type
    comes near that size. Ordinary use needs 1 to 4 ms. In all 197 requests; numbers:
    `docs/cloud/COST_AND_CAPACITY.md` §8. The made-up rows and the temporary copy of the service were removed.
  - *The first tap on a puzzle board.* On a busy device a board could be tapped before it had finished what it does after drawing. The first tap was
    then lost (number and word boards, chess), or, on a paused puzzle that had just come back, began a second unfinished attempt. The
    trial build with late drawing had shown it as one failed chess test. Both are done together with the drawing now. Five new browser tests tap in the
    very moment the board appears: 15 of 15 runs failed on the build before, 25 of 25 passed after the correction.
  - Random histories of several devices: 1,000 passed with sizes close to the new ones, 500 with exactly these, and 500 with one record per page
    and requests of 1.5 KB. The 34 cloud browser tests of the published version (`2ea881c`) passed against the new service, so its users notice
    nothing between the two steps of the release (local D1).
- **A write counts at once:** both databases now end a write explicitly (`commit`). When a tab was closed at once after a write, 6 of 15 were lost before
  and 1 of 15 after the change (Edge). A unit test closes the page at every moment; 2,000 random histories of several devices passed again.
- **Regression gate (REAL, local, Edge, `--full --run`):** before each of the five commits 26 of 26 checks passed and the working tree stayed clean; before
  the fourth only after the corrections above. The last run (1,228 s): types, lint, format, unit 2,012, Python 216, all datasets with SymPy and step
  verification, lessons, chess, schemas, content, build, audit, licences, skills, 339 browser tests, 42 cloud browser tests, 150 Worker tests. Sizes: first
  load 216.1 of 230 KB, shell 6,136 of 6,200 KB. On the last local build the offline check passed 56 of 56, and the update from the published
  version, the way back and forward again were rehearsed once more: no record was lost or changed.
- **Not done here:** the owner's sign-in was not used, so no real unfinished puzzle has travelled through the deployed service; the tests cover it
  on a local D1. No Safari, no screen reader, no real phone; the Arabic texts were reviewed by AI only.
  A note edited on two devices while both were offline keeps the later edit; a puzzle open in two tabs of one device keeps the later save.

## 2026-12-29 — Algevia 4.0 Release Y released (D-88)

- **Cloud service first (REAL, with the owner's approval):** the Worker accepts the five new puzzle kinds. `npm run check` passed (121 tests).
  Staging version `e49c8e49`: 18 of 18 smoke checks. Production version `1e28a815`: 23 of 23, health schema 7, no migration. The row
  counts of every table were the same before and after (production: learning 2, puzzles 0, favourites 2).
- **Released (REAL):** PR #40 merged with the owner's approval as `2ea881c` (tree identical to the tested `8651544`), after all six
  CI checks had passed; Pages run 52462202787 passed. Live `verify-deployment --all-chunks` passed (every dataset chunk, 169
  Learning Center files, content 1.4.0); the offline check passed 49 of 49, and the 37 tests of `puzzles.spec.ts` passed against the
  live site (Edge, synthetic records). Rollback targets: site `12c2d14`, Worker `ec5ab148`.
- **Not verified:** no result of a new puzzle kind has travelled through the live service yet, because that needs the owner's sign-in; the
  tests cover it on a local D1.

## 2026-12-29 — Algevia 4.0 Release Y: puzzles (D-88), on `release-y-puzzles`

- **Built (REAL):** F02–F10: chess puzzles, cryptograms, anagrams, arithmetic crosswords, mental arithmetic; daily puzzle pack;
  puzzle editor for eight types; explained Sudoku steps with 14 strategies; hints in stages. 22 puzzle types, 19 of them
  printable; 17 and 15 before. Two new pages (`#/pack`, `#/editor`). Rules: `docs/PUZZLE_POLICY.md`, `docs/ASSESSMENT.md`
  §33–§36. The generators, versions and stored samples of the earlier types are unchanged.
- **Learning Center:** six new tutorials (one per new type, a second for Sudoku), a path for word puzzles, content 1.4.0: 162 lessons,
  1,218 worked examples, 623 knowledge questions. Lesson verification: 1,841 items, 2,044 displayed calculations, 252 programs,
  0 failures, 50 items by review only.
- **Chess (REAL):** 300 positions, each with exactly one key. Proved by the app's search in the unit tests, and again by
  `scripts/verify/chess_puzzles.py` with another board model, after five published perft counts.
- **Offline storage:** the shell precache had 45 KB left at the start. Compact copies of the two dictionaries made room; the limit
  stays 6,200 KB.
- **Independent review:** AI agents checked the lessons and word lists, the engines (11 findings) and the pages with printing (24
  findings). All were corrected, with tests where a test can show the fault; the last one is the order of the release (cloud service
  first). Corrected among others:
  - *Puzzles:* four chess positions whose tactic failed in a deeper search were replaced; cryptograms with a second reading, because
    82 frequent Arabic words were missing from the list that proves the reading; reasons in hints that were not true on the board
    (cryptarithms, arithmetic crosswords) or were missing (nonograms); own cryptarithms and word searches without a fair solution.
  - *Daily pack:* in the afternoon the page offered tomorrow's pack; packs of three never offered 4 of the 22 types; a puzzle begun on
    another device was called damaged; a page left open over midnight stayed on yesterday.
  - *Editor:* what was typed during a check was lost; "Continue" stayed on Home after a puzzle was deleted.
  - *Results:* rounds of mental arithmetic had no accuracy in History and Performance.
  - *Printing:* arithmetic crosswords failed with a layout that was offered; a clue without spaces ran into the next column; signs that the
    print fonts lack are now named; without a connection the page says that a font is missing.
  - *Phones:* the ends of long words were hidden in cryptograms; touch screens stretched the cells of older boards.
- **Older faults found and fixed:** a solved Sudoku or crossword could still be changed, and each change was recorded as another quick
  result; a restarted puzzle kept the hints and time of the finished one; a note about a word puzzle opened it in the language of the
  interface; opening a second address while a puzzle was being made could show the first one.
- **Check of the corrections:** a third AI agent tested the corrected app against the 34 findings: 33 were gone, one partly. It found six more
  faults. All are corrected, and each has a test that fails on the build before:
  - own puzzles of six types (Sudoku, crossword, picture logic, inequality grid, letter sums, cryptogram) started again after every saved
    move, so entries and hints were lost. The first two reviews and the tests had missed it, because the tests played without a pause. A new test lets
    every own type rest after each move; the 22 types on their own pages were checked the same way once, without a fault;
  - a round of mental arithmetic started again from the workspace gave the pack the ended round as its result;
  - a check that could not run could not be repeated; a puzzle in the making was replaced without a question;
  - a legal chess move typed without its starting square ("Rg1" with two rooks) was called illegal;
  - on the very first visit the print fonts were not kept, although the page said so.
- **Regression gate (REAL, local, Edge, `--full --run`):** 26 of 26 checks passed and the working tree stayed clean (types, lint, format, unit
  1,752, Python 216, SymPy and steps on all seven datasets, lessons, chess proofs, Worker 121, E2E 302, cloud E2E 34 among them). Sizes: first
  load 209.1 of 230 KB, shell precache 5,985.6 of 6,200 KB, largest script 718.8 of 760 KB. On the local build the deployment check
  passed, and the offline check, which now also opens the pack and the editor, passed 49 of 49.
- **CI of PR #40:** on the first commit one of the two web runs failed 1 of 302 browser tests, the other passed all. The test read the
  stored result in the moment the page showed it, before the last save was written; the app was right. Seven places in the new tests wait for the
  save now; 111 repeated runs with eight browsers at once passed. The next local gate failed one older test in a similar way (it saved the puzzle on
  screen and read the number of the one generated after it; reproduced by holding back the generator). Three tests wait for the new puzzle now, three
  more reads of the store wait too, and a check of playing time no longer assumes a fast computer.
- **Cloud service:** the Worker knows the five new kinds (`PUZZLE_ACTIVITIES`), tested on local D1; no migration. **Not yet deployed:** it has
  to be deployed before the site.
- **Not done here:** no screen-reader review and no real phone; the Arabic texts were reviewed by AI only. The clues of self-made
  crosswords are not checked by the app, and it says so.

## 2026-12-28 — Algevia 4.0 Release X released (D-87)

- **Released (REAL):** PR #39 merged with the owner's approval as `12c2d14` (tree identical to the tested `2d87928`), after all six
  CI checks had passed; Pages run 52379779849 passed. Live `verify-deployment --all-chunks` passed (every dataset chunk, 163
  Learning Center files, content 1.3.0); the 16 tests of `personal.spec.ts` passed against the live site (Edge, synthetic records).
  Rollback target: `d4a3e18`.
- **Offline check extended:** `scripts/live-offline-check.mjs` now opens the pages of Release X and takes an exam without a network,
  with a reload in between. 47 of 47 passed in Edge, on the local build and on the live site.

## 2026-12-28 — Algevia 4.0 Release X: personal learning (D-87), on `release-x-personal`

- **Built (REAL):** D01–D10: diagnostic for a learning path, study plan and learning goals, next steps with their reasons, concept
  mastery, weak areas, revision session, exam simulator, report, achievements. Three new pages (plan, diagnostic, revision), three
  new views in Performance, one new view in Tests. Rules: `docs/ASSESSMENT.md` §24–§32. Lesson content 1.3.0: 117 concepts name the
  exercise types that test them; no exercise, dataset, Worker or D1 change; no new dependency.
- **Independent review:** three AI agents checked the calculations, the pages and the links between concepts and exercises.
  Corrected among others: exercises counted for a concept they do not test (19 types are now listed without a concept); a plan that
  never reached the lessons when a category goal filled a short day; a gap before the path that got no step; an exam section that
  reopened when the clock was set back.
- **Older faults found and fixed:** typed test answers were stored only on the next click, so a reload lost them; with one test in
  two tabs the last save erased the other answers; "Continue" now and then opened an empty page; days and weeks moved by
  one around a clock change in some time zones.
- **Regression gate (REAL, local, Edge, `--full --run`):** the first full run passed 24 of 25 checks and the clean tree. One of 263
  E2E tests failed (one exam in two tabs). The cause was the lost hand-over above, not the test: before the correction it
  failed in 1 of 14 repetitions under load, after it in 0 of 60. After the correction the complete gate ran again:
  25 of 25 checks passed and the working tree stayed clean (types, lint, format, unit 1,576, Python tests, SymPy and steps on
  all seven datasets, lessons, Worker 121, E2E 263 of 263, cloud E2E among them).
- **Size:** first load 206.7 KB gzip (limit 230), shell precache 6,155 KB (6,200, nearly used up), largest script 722.6 KB (760).
- **Not done here:** no screen-reader review and no real phone; no native Arabic editor. Diagnostics and revision sessions
  stay on the device until Release Z.

## 2026-12-28 — Algevia 4.0 Release W released (D-86)

- **Released (REAL):** PR #38 merged with the owner's approval as `d4a3e18` (tree identical to the tested `4dfe6d5`), after all six
  CI checks had passed; Pages run 52274807069 passed at the first attempt. Live `verify-deployment --all-chunks` passed (every
  dataset chunk, 163 Learning Center files, content 1.2.0); Edge offline check of the live site 38/38, with a laboratory and a
  tool among them. Rollback target: `2a99476`.

## 2026-12-28 — Algevia 4.0 Release W: laboratories and tools (D-86), on `release-w-labs`

- **Built (REAL counts):** 15 laboratories and 12 tools with 77 views, in one shared frame: goal, instructions, examples, reset,
  exactness, links to lessons and exercises. B01–B15 and E01–E12 are fully implemented. The tools of `#/viz` became views of the
  laboratories; `#/viz` keeps its page and addresses.
- **Verification (REAL):** the calculations are compared with the exercise engines, SymPy, mpmath, Python's own modules or brute
  force; the evidence stands in each row of the requirements matrix.
- **Independent review:** a second AI agent recomputed each of the five batches and corrected it. Most serious: the scientific
  calculator showed wrong digits after cancellation without a remark; bisection guaranteed errors it could not guarantee; Newton
  and secant reported a zero where there was none; one regular expression froze the page; a banker's example called "safe" was
  not; a "shortest" Boolean form was claimed after the search had been cut off.
- **Older faults found and fixed:** the check of the SQL sandbox could be passed by nested comment marks (since 3.1; only the
  throw-away in-memory database was reachable; 17 hostile texts are tests); a formula in an imported file could freeze the page by
  macros (the macro bomb was timed in Node, not through an import); steep lines in plots had a wrong slope (since 3.0); rounded
  values in `#/viz` stood after "=".
- **Regression gate (REAL, local, Edge, `--full --run`):** the first full run passed 22 of 25 checks and the clean tree:
  Python 211, Worker 121, cloud E2E, SymPy and steps on all seven datasets among them. Unit, E2E and skills failed: the menu test
  did not know the two new routes, one label had no Arabic, the new E2E test took the calculus tool's word "undefined" for a leak,
  and a scenario of the skills test needed an open requirement. After the corrections (one label, tests, one script) the checks
  they can affect ran again and passed: types, lint, format, unit 1,505, skills 173, facts, requirements, build, artifact audit,
  budgets, E2E 247 of 247, clean tree. The other checks were not repeated.
- **CI (REAL):** the first run on `ff81a6b` failed 2 of 247 E2E tests (linear algebra, both languages); all other checks passed, but
  the cloud E2E did not start. After a click on the next tab the new test counted the examples of the previous view. Reproduced
  by letting the page hear of a new address 400 ms late: the old test fails with the same message, the corrected one passes
  for all 27 entries. The test now waits for the chosen tab and example. No application code changed.
- **Size:** first load 205.8 KB gzip (limit 230), shell precache 6,029 KB (6,200), largest script 722.7 KB (760).
- **Not done here:** no screen-reader review and no real phone; no native Arabic editor; Gauss–Seidel was checked only by its own
  tests; very long formulas in the LaTeX editor can take up to about 0.2 s per change.

## 2026-12-28 — Algevia 4.0 Release V released (D-85)

- **Released (REAL):** PR #37 merged with the owner's approval as `2a99476` (tree identical to the tested `e232026`), all six CI
  checks and Pages run 52244181745 passed at the first attempt. Live `verify-deployment --all-chunks` passed (every dataset
  chunk, 163 Learning Center files, content 1.2.0); Edge offline check of the live site 36/36. Rollback target: `6bdafa8`.

## 2026-12-28 — Algevia 4.0 Release V: data, AI, research and professional domains (D-85), on `release-v-domains`

- **Content (REAL counts):** 72 new lessons — data 18, artificial intelligence 17, research and statistics 11, professional
  technology 26 — with 479 worked examples and 286 knowledge checks. In all: 156 lessons, 1,063 worked examples, 603 checks,
  452 terms, 116 formulas with an example each, 249 concepts, 27 paths. Content version 1.2.0. C01–C18 are fully implemented;
  the published lessons were compared with the lists in sections 20–24 of the brief.
- **Verification (REAL):** of 1,782 examples and checks 1,732 were executed (1,041 claims, 485 scripts, 206 programs); 50 are
  editorial reviews. 1,988 displayed calculations were recomputed and 252 programs run. 1,553 formulas have no value to
  compare (symbols, definitions) and were only read.
- **Independent review:** a second AI agent recomputed each of the 13 batches and answered the review-only questions before
  seeing the key. Corrected among others: a question on delivery order with a second right answer; a wrong statement on when Git
  reports a conflict; "a container image runs everywhere"; the SQL standard's definition of `SERIALIZABLE`; an access check
  that could be bypassed; an encryption example that seemed to reveal its key. Ten scenarios close to common textbooks were
  replaced. No person has read all lessons.
- **Sources:** 30 references with version or date, address and day of access; the reviewers opened the standards and laws
  again. The Saudi implementing regulations were not examined, and the lesson says so.
- **Found by tests, fixed:** answer fields for three numbers wider than a phone (also in exercises); with cloud sign-in on, a
  session check still under way when the connection ended showed "Signed in" instead of "Offline" (older than 4.0; the new test
  fails without the fix).
- **Regression gate (REAL, local, Edge, `--full --run`):** 24 of 25 checks and the clean tree passed — unit 1224, Python 211,
  Worker 121, cloud E2E 34, SymPy and steps on all seven datasets. The E2E check ended 186 of 187: the screenshot test for cut
  formulas ran out of its two minutes on a busy machine. It now photographs the screen instead of the whole page (15 s instead
  of 38–60 s, same comparison, its deliberately cut formula still detected); the complete E2E suite then passed 187 of 187.
- **Size:** first load 204.7 KB gzip (limit 230), shell precache 5,381 KB (6,200), lesson index 77.9 KB (limit raised from 64 to
  90 by D-85).
- **Not done here:** no screen-reader review; no comparison with a textbook; legal lessons were not read by a lawyer.

## 2026-12-28 — Algevia 4.0 Release U released (D-84)

- **Released (REAL):** PR #36 merged with the owner's approval as `6bdafa8` (tree identical to the tested `b7d6498`), all six CI
  checks and Pages run 52224399008 passed at the first attempt. Live `verify-deployment --all-chunks` passed (every dataset
  chunk, 87 Learning Center files, content 1.1.0); Edge offline check of the live site 36/36. Rollback target: `5ce6da4`.

## 2026-12-28 — Algevia 4.0 Release U: Mathematics, Computer Science and Puzzle Academy (D-84), on `release-u-academy`

- **Content (REAL counts):** 84 lessons (T: 9) for all 66 exercise categories and all 17 puzzle types, 584 worked examples
  (at least five per lesson), 317 knowledge checks, 243 terms, 87 formulas with an example each, 150 concepts, 15 paths.
  Content version 1.1.0. F01 is fully implemented; the brief's list of Sudoku strategies is complete.
- **Verification (REAL):** of 988 examples and checks 983 were executed (559 claims, 350 scripts, 74 programs); five are
  editorial reviews. 1,059 displayed calculations were recomputed and 97 programs run. 1,223 formulas have no value to
  compare (symbols, definitions) and were only read.
- **Independent review:** a second AI agent recomputed each of the 14 batches by hand or with its own programs. It found no
  wrong calculated result, but three questions with a second right answer (two crossword clues, one on bisection) and
  several statements that were true only under a condition; most corrections were wording and Arabic. No person has read
  all lessons.
- **Found on screen and by tests, fixed:** labels of loops cut off in state diagrams (also in exercises), weights drawn over
  each other, 9×9 boards hiding their first column on Arabic phones, a formula page wider than a phone, a verifier that
  rejected any content other than the repository's own.
- **Regression gate (REAL, local, Edge, `--full --run`):** all 25 checks and the clean tree passed — unit 1224, Python 211,
  Worker 121, E2E 170, cloud E2E, SymPy and steps on all seven datasets. An earlier run on an unfinished state had found
  the formula page and verifier faults above.
- **Size:** first load 204.7 KB gzip (limit 230), shell precache 5,342 KB (6,200), lesson index 40 KB (64).
- **Not done here:** no screen-reader review; the lessons were not compared with an external word list or textbook.

## 2026-12-28 — Algevia 4.0 Release T released (D-83)

- **Released (REAL):** PR #35 merged with the owner's approval as `5ce6da4` (tree identical to the tested `a475d7e`).
  Live `verify-deployment --all-chunks` passed (every dataset chunk, 12 Learning Center files, content 1.0.0); Edge offline
  check of the live site 36/36. Rollback target: `733f1f2`.
- **The first deployment attempt failed and published nothing:** Pages run 52206666465, attempt 1, stopped at an E2E test
  (`design-system.spec.ts`, chart tables) that read a table before its rows were drawn. Attempt 2 on the same commit passed
  all jobs including the check after deployment. The test now waits for the rows (on `release-u-academy`).

## 2026-12-28 — Algevia 4.0 Release T: Learning Center (D-83), on `release-t-learn`

- **Built:** seven pages (Learning Center, paths, step tutor, flashcards, formulas, glossary, concept map), the publication
  of lessons as static files with an index, offline reading, links from exercise and puzzle pages. A01–A12 with evidence in
  `docs/ALGEVIA_4_REQUIREMENTS.md`. No dataset, engine, Worker, D1 or sync change.
- **Content (REAL counts):** nine lessons with 45 worked examples, 7 formulas with their examples, 31 terms, 19 concepts,
  3 paths. Of 70 examples and checks 69 were executed (61 claims, 8 programs), one is an editorial review. Lessons for all
  categories and puzzle types are Release U.
- **Defects found and fixed before release:** the lesson page crashed in newer browsers (a scroll call returns a promise);
  arrows of the concept map ran behind boxes; the next flashcard review showed a number instead of a date.
- **Regression gate (REAL, local, Edge, `--full --run`, 619 s):** 24 of 25 checks and the clean tree passed — unit 1204,
  Python 180, Worker 121, cloud E2E, SymPy and steps on all seven datasets. E2E: 158 of 159. The failing test was wrong, not
  the app: Smart Practice chooses by date, that day's first question asked for an order, and the test could only type. It now
  picks a typed question and also passed on 16 other simulated dates.
- **A second test fault found by running E2E again:** the search for cut-off formula ink reported a cut where the arrow of
  the breadcrumb, inside the examined strip since Release S, differed by 1 of 255 in five pixels. The strip no longer
  contains page content (20 of 20 under load), and the test now proves that a real cut is found. After both
  corrections all 159 E2E tests passed; types and lint were run again. The app itself did not change after the gate.
- **Size:** first load 204.4 KB gzip (limit 230), shell precache 5,309 KB (6,200), lesson index 18.1 KB (64).
- **Not done here:** no person other than the author has read the lessons; no screen-reader review.

## 2026-12-28 — Algevia 4.0 Release S released (D-82)

- **Released (REAL):** PR #34 merged with the owner's approval as `733f1f2` (tree identical to the tested `c5d76e6`, CI
  6/6); Pages run 52174392015 passed (shell `64d908f579f4`). Live `verify-deployment --all-chunks` passed with every chunk
  of the seven datasets; Edge offline check of the live site 36/36. Rollback target: `b21298e`.
- **The offline check itself was corrected:** its first run reported two failures (Smart Practice, History). The app was
  right: the day's first question asks for an order, and the script could only fill typed fields. It now answers options
  and orders too, requires an answer judged incorrect, and its Mistake Bank step, which passed on any text, counts the
  listed mistakes. It exits with an error when a step fails.
- **Seen on the live Home page and fixed on `release-t-learn`:** the text of an unfinished session was squeezed to one word
  per line beside its button in a narrow card.

## 2026-12-28 — Algevia 4.0 Release S: Design System 2.0 (D-82), on `release-s-design`

- **Built:** tokens and shared components, grouped and collapsible menu with icon rail and phone drawer, breadcrumbs,
  search entry, configurable Home, one page frame for all 20 pages, dialogs and notices, chart tables, a second page design
  for puzzle PDFs. H01–H12 with evidence in `docs/ALGEVIA_4_REQUIREMENTS.md`. No dataset, engine, Worker or sync change.
- **Before and after (REAL, same machine, 20 pages × 6 combinations):** median time to the heading 352–376 ms → 266–358 ms;
  no sideways scroll, no text below AA contrast and no console error in either run. Processor time until a page stands
  (12 loads each): Home 240 → 190 ms, Settings 194 → 169 ms. Layout shift on Home 0.221 → 0.002. First load 196.1 →
  202 KB gzip (limit 230), shell precache 5,149.5 → 5,174 KB (limit 6,200). On a processor slowed four times the first
  paint came up to 44 ms later in single comparisons and the heading between 22 ms earlier and 71 ms later.
- **Printed pages (REAL):** two workbooks (11 and 4 pages, English and Arabic) built by the live 3.5.1 site and by this
  branch have identical page contents with the classic design; the refined pages were looked at in both languages.
- **Defects found by the new tests and fixed:** the search field did not receive the focus; the first Escape only emptied
  it; an exact name in the other language ranked below a longer title.
- **Regression gate (REAL, local, Edge, `--full --run`, 808 s):** 24 of 25 checks and the clean tree passed — unit 1134,
  Python 178, E2E 145, cloud E2E, SymPy and steps on all seven datasets. The Worker tests failed once: the backup drill hit
  its 60 s limit beside other heavy checks. Run alone, without a change, they passed 121 of 121. The gate now gives that
  check more of the machine; its limit is unchanged.
- **Not done here:** no person reviewed the pages with a screen reader; the refined PDF was not printed on paper.

## 2026-12-27 — Algevia 4.0 Release R released (D-81)

- **Released (REAL):** PR #33 merged with the owner's approval as `b21298e` (tree identical to the tested `0159ff1`, CI
  6/6); Pages run 52164057287 passed (shell `082d503a6ac8`). Live `verify-deployment --all-chunks` 33/33; Edge offline
  check of the live site 36/36. Seen in the in-app browser: Settings, and Logic Puzzles at 375 px without sideways scroll.
  That browser refuses service workers, as recorded on 2026-12-19; Edge registers it. Rollback target: `8230ea6`.
- **Planted errors reconciled:** all 29 in `docs/CONTENT_ERROR_TRIAL.md`. 24 are reported by the checks and five need a
  reader; no record supports an earlier figure of 26. Two of the 24 are found only when the author declares `values`.

## 2026-12-27 — Algevia 4.0 Release R: Engineering Skills 2.0 (D-81)

- **Baseline (REAL):** production = `main` `8230ea6`, live `verify-deployment` 33/33, 129,000 exercises stored = target.
- **Built:** 11 skills rewritten to one standard form, five new skills, the 99-row requirements matrix, the educational
  content format with validator and independent verifier, size budgets, checkers for skills, facts and matrix, parallel
  regression gate, CI steps for all of them. No application feature, dataset, Worker or production change.
- **Skill tests (REAL):** a fresh reader chose the expected skill for 25 of 25 requests; a fresh agent wrote a lesson with
  the skills alone and planted 29 mistakes, which led to six improvements of the checkers; 24 of the 29 are now reported,
  five need a reader (`docs/SKILLS.md`). `test-skills.mjs`: 173 assertions, 17 seeded defects refused.
- **Regression gate (REAL, local, Edge, `--full --run`, 558 s):** 25 of 25 checks and the clean tree passed — unit
  1018, Python 145, E2E 129, cloud E2E 33, Worker 121, SymPy and steps on all seven datasets.
- **Budgets (REAL, build of this state):** first load 196.1 KB gzip, largest script 721 KB, shell precache 5,149.5 KB.
- **Not done here:** no lesson content exists yet; the Arabic wording rules were not reviewed by a second person.

## 2026-12-20 — Algevia 3.5.1 released, final report (D-80)

- **Released (REAL):** PR #31 merged as `0a2af1c` (CI runs #135/#136, 6/6 green; tree identical to the tested
  branch); Pages run #63 passed (shell `082d503a6ac8`). Live `verify-deployment` 33/33; Edge offline check of the live
  site 36/36.
- **Live feature check (REAL, Edge, fresh temporary profile, synthetic data):** Hidden Password is the default game
  and generated in the worker (`WSP-EN-10-E-7279a12d`); a wrong attempt and a Sudoku pencil mark were saved; after
  closing and reopening the browser offline both puzzles were listed and resumed exactly; showing the password
  worked. 8/8 feature checks passed. The script's version line failed because it read the page before the Dashboard
  rendered; the live Dashboard shows "Application version: 3.5.1".
- **Final report:** `docs/ALGEVIA_3_5_1_REPORT.md` (the 25 items of §33), verdict PASS WITH CONDITIONS.

## 2026-12-20 — Algevia 3.5.1: Hidden Password word search and resumable puzzles (D-80)

- **Built:** Hidden Password word search (FB-10; engine, verifier, support table and sweep written by a subagent from
  one brief and reviewed here; page, Web Worker job, History, Workbook and PDF here) and resumable Sudoku, crosswords,
  word search, number search, sliding tiles and memory pairs with unified management (FB-11 … FB-17). App 3.5.1.
- **Sweep (REAL, `scripts/sweep-wordsearch-password.ts`, dictionary 3.0, 8 threads, 662 s, run twice with the same
  counts):** 3,765 combinations, 95,750 attempted, 93,516 generated; supported combinations 1,211 — 72,400 of 72,400
  generated (0 % failure), mean 32.8 ms, worst 485 ms; duplicates 0; verifier failures 0; reproducibility 9,631 of
  9,631. Details in `docs/ASSESSMENT.md` §7.1.
- **Regression gate (REAL, local, Edge):** typecheck, lint, unit 992/992 (was 939), schema, build, audit, licences,
  E2E 129/129 (was 115; +10 resumable puzzles incl. close/reopen with a persistent profile offline, restart/discard,
  damaged state, storage failure, Arabic pencil marks; +3 Hidden Password play en/ar and assistance; +1 Hidden
  Password workbook), cloud E2E 33/33, skills, clean tree. Format failed once (4 files) and passed after
  `prettier --write` (whitespace only; typecheck and lint re-run).
- **Review (REAL, dev server):** Word Search in Arabic, dark, 375 px (game, length, clue, password boxes, no
  overflow); My Workspace "Unfinished puzzles" in English, light, desktop; the Hidden Password PDF pages (Arabic and
  English question pages, compact key with circled password cells and the password) inspected. One defect found and
  fixed: an Arabic password in an English workbook key was laid out right to left (".No 1").

## 2026-12-19 — Algevia 3.5 complete: Release Q released, final report (D-79)

- **Release Q released (REAL):** PR #29 merged as `9ed91ae` (CI 6/6 on `e501db5`, tree identical); Pages run #61
  passed; live `verify-deployment` 33/33, Edge offline check 36/36; on the live site the Functions domain, 3D vectors
  (u × v = (6, −3, 1)), distributions (57/64) and the 5-gate circuit gave the expected results with no KaTeX error.
- **Observation (not a defect of the site):** the in-app browser refuses service-worker registration ("unknown error
  … fetching the script" while `sw.js` returns 200); Edge registers it (offline check 36/36).
- **Final report:** `docs/ALGEVIA_3_5_FINAL_REPORT.md` (the 20 items of §8). Verdict PASS WITH CONDITIONS. Checked
  for the report (REAL): `git diff 5689861..9ed91ae` shows no change to datasets 2.1.0, 3.0.0, 3.1.0, CS 1.0.0 and
  1.1.0, nor to `cloud/`; category counts read from the published manifests.

## 2026-12-19 — Algevia 3.5 Release Q: visualisation completion, UI review, puzzle and print regression (D-79)

- **Release P follow-up released (REAL):** PR #28 merged as `f7c6c52` (CI 6/6, tree identical); Pages run #60
  passed; live `verify-deployment` 33/33, Edge offline check 36/36; on the live site (Edge, first visit to the CS
  page in that tab) a CS19 reference query typed into the lab ran, showed 5 rows and was marked correct.
- **Built:** domain over the view (`numeric.ts` `domainOver`) in the Functions tool; 3D vectors tab (`viz/vec3.ts`,
  `ui/viz/Vectors3D.tsx`); named distributions under Probability (`viz/distributions.ts`,
  `ui/viz/Distributions.tsx`); logic circuit under the truth table (`viz/circuit.ts`, `ui/viz/Circuit.tsx`). Three
  of the four models were written by parallel subagents from one brief and reviewed here.
- **Review (REAL, dev server, Arabic, 375 px):** the three new tools rendered without overflow or KaTeX errors; u × v
  = (6, −3, 1) for the defaults; the circuit for A'B + AB' has 5 gates and F = 1 at A = 1, B = 0; B(10, 1/2) gives
  P(3 ≤ X ≤ 7) = 57/64. One defect found and fixed: the standard deviation "√10/2 ≈ 1.58114" was reordered by the
  right-to-left layout (now kept left to right on one line).
- **Q2 (REAL):** new E2E sweep of 20 pages × {Arabic, English} × {light, dark} at 375 px: 0 overflow, 0 KaTeX
  errors, 0 console errors.
- **Q3 (REAL):** new E2E: one workbook with all 15 printable types at 30 mm and a compact key (A4, 4 pages rendered
  by pdf.js and inspected: boards inside the margins, key from page 16); Sudoku per-page choices 1–9 at 0 and 22 mm in
  both orientations, 1–8 at 30 mm landscape (9 fits up to 27 mm on A4, 22 mm on Letter, measured with
  `sudokuLayoutFits`).
- **Tests (REAL):** unit 892 → 938, then 939 with the CI fix below (domain: exact ends, poles on and off samples, a property over five families;
  vectors: Levi-Civita, Lagrange identity, triple product by two determinants, surds against brute force; distributions:
  exact sums, binomial against enumeration, closed-form moments, normal CDF against Simpson; circuit: netlist against
  `evalBool` on random expressions, layout properties). Full gate `gate-q1` EXIT 0: typecheck, lint, format, unit 938,
  inventory, schema, SymPy, steps, pytest 108, build, audit, licences, E2E 115, cloud E2E 33, Worker typecheck,
  format, 121 tests, hygiene, licences, skills, clean tree.
- **CI defect (test only):** the first CI run of PR #29 failed one property test in `viz-vec3.test.ts` on seed
  −942754564, counterexample u = (−8, −2, 6), v = (8, 2, −6). The tool showed exactly 180° (right); the test's
  reference `acos(u·v/(|u||v|))` gave 179.99999…° because acos is ill-conditioned near −1. The test now compares
  cosines (well conditioned) and a fixed case checks 180°, 0° and 90° exactly; 15 repeated runs of the four
  visualisation test files with fresh seeds: 0 failures. Affected checks `gate-q3` EXIT 0 (typecheck, lint, format,
  unit 939, build, E2E 115, cloud E2E 33, clean tree).
- **Not executed:** a native-speaker review of the new Arabic strings; the new tools on a physical phone (waived
  programme-wide).

## 2026-12-19 — Release P follow-up: the SQL sandbox time limit counts only the query (D-78)

- **Release P released (REAL):** PR #27 merged as `62ca7d8` (tree identical to the CI-tested branch; CI 6/6 after a
  test-only fix, see below); Pages run #59 passed; live `verify-deployment` 33/33 (CS 1.2: dataset, 13 categories /
  13,000, 13 chunk checksums), Edge offline check 36/36.
- **Defect found live (REAL):** on the live site a CS19 reference query in the SQL lab stopped with "Stopped after
  3 s" twice. The worker itself answered in 40 ms when called directly. The cause: the 3 s timer started before the
  worker loaded sql.js's WebAssembly (688,280 bytes, 3,145 ms uncached in this browser, which had no service-worker
  controller), so each first run was stopped mid-download and the download never finished. Present since Release K;
  CI never saw it (local files load instantly).
- **Fix:** the worker posts `ready` once the engine has loaded; the client starts the 3 s query limit then, with a
  separate 30 s load limit (`LOAD_LIMIT_MS`). New E2E test delays the WebAssembly file by 4.5 s (through the browser
  context's route, which also sees worker requests): it fails with the old client and worker ("Stopped after 3 s"),
  passes with the fix; the Release K test that stops an endless query at 3 s still passes.

## 2026-12-19 — Algevia 3.5 Release P: Computer Science 1.2.0, answer formats, diagrams and the SQL lab (D-78)

- **Release O released (REAL):** PR #26 merged as `7c3b02a` (CI 6/6); Pages run #58 passed; live `verify-deployment`
  30/30, Edge offline check 36/36.
- **Built:** dataset `algevia-cs-12` 1.2.0, CS17–CS29, 13 × 1,000 = 13,000 (`docs/CS_DATASET_12.md`); engines in
  `src/engines/cs/p/`; answer forms multi, match, order, tok, table, rows with widgets; graph and state-machine
  diagrams (`src/core/diagram.ts`, `src/ui/Diagram.tsx`); the SQL lab (CS19) and "Compare with the question's query"
  in the CS03/CS10 sandbox (`src/sandbox/compare.ts`); Python checkers `scripts/verify/cs12/csNN.py`.
- **Verification (REAL):** deterministic build 13,000/13,000 (every level 200/200, 36.0 MB, 65 chunks); SymPy pass
  13,000 checked, 0 failed, 0 duplicate ids or fingerprints (stamped, `reports/data/sympy-verification-cs12.json`);
  steps 13,000 records / 77,761 steps, 0 failures; `validate-data` 659 files / 129,000 records, 0 violations; corpus
  inventory 0 failures (the new forms checked by the app's own `readForm`, written back unchanged); KaTeX parses all
  171,290 TeX strings of the dataset (questions, answers, steps, options, table headers and cells), 0 errors; option
  table re-measured (existing entries unchanged, 13 added); mathematics and CS 1.0.0/1.1.0 data unchanged.
- **Defects found and fixed while building and testing:**
  - verifier names with digits or `+` broke the schema pattern (CS21, CS22, CS27–CS29 renamed);
  - CS26 generated regular expressions with a redundant alternative such as `(a|a)` or `b*|b` (122 in 600; now
    filtered, 0);
  - the SQL sandbox typed columns from the first row, so a NULL there made a number column TEXT and returned its
    numbers as text — found by an E2E run where a record's own reference query was marked wrong; no CS03/CS10
    record has a NULL (2,000 checked), so nothing live was affected. Columns now take the type of their first
    non-NULL value (`src/sandbox/run.ts`); a unit test runs all 1,000 CS19 reference queries in sql.js and compares
    them (it fails with the old typing on CS19-L1-000007);
  - Arabic notes inside the left-to-right answer form (also the Release K "choose one" note) ran left to right; they
    now use `dir="auto"`.
  - CI (PR #27, REAL) timed out the generation-options property test for CS11 at 120 s (locally 0.3–96 s across
    earlier runs, by fast-check's seed): the test set "no negatives / no zero" on levels whose answers are a choice,
    which never meets an answer filter (D-77), so each such batch spent its whole 3,000-attempt budget. The test now
    draws only what the panel offers (`applicable`, as `GenOptionsPanel` does); all 66 property cases take about
    13 s. A test defect, present since Release O; no app change.
- **Gate (REAL, `reports/local/gate-p1.txt`):** EXIT 0, every row PASS — typecheck, lint, format; 892 unit tests (new:
  `cs-12.test.ts`, `cs-forms.test.ts`, the sql.js check); corpus inventory; data validation; SymPy and step
  verification of all seven datasets (0 failures); pytest 108; build; public audit; licences; 104 E2E (3 new:
  multiple selection, matching and ordering; the SQL lab; an Arabic table answer with diagrams and no overflow); 33
  cloud E2E; Worker 121; skills; clean tree.
- **Browser review (REAL, dev server, Arabic):** 65 batches of 50 published exercises (every CS17–CS29 level) with 0
  KaTeX errors and diagrams on the graph and automaton levels; the order widget, the CS20 graph and the SQL lab
  checked by screenshot.
- **Not verified:** a native speaker's review of the new Arabic strings; every subcategory on screen (all checked as
  data and by tests).

## 2026-12-19 — Algevia 3.5 Release O: mathematics dataset 3.2.0 (100,000) and generation options (D-77)

- **Release N released (REAL):** PR #24 merged as `42c6b8a`; Pages run #56 failed on a flaky word-search E2E (two words
  sharing a first letter let a wrong-direction drag find the other word); test-only fix PR #25 merged as `407500b`
  (CI 6/6); Pages run #57 passed; live `verify-deployment` 27/27, Edge offline check 36/36.
- **Built:** dataset `algevia-math-32` 3.2.0, C24–C36, 13 × 2,500 = 32,500 (`docs/MATH_DATASET_32.md`); engines in
  `src/engines/math/m32/`, checker modules `scripts/verify/m32/cNN.py` (`expect` re-derives question, answer and
  every step with the standard library; `chk` checks the answer by SymPy, `statistics` or brute force). Generation
  options (O6): input constraints vs answer filters, `formNumbers`, `optionProblem`, `contradictoryFilters`; option
  table re-measured.
- **Verification (REAL):** full deterministic build 32,500/32,500; SymPy 32,500 checked, 0 failed, 0 duplicate
  fingerprints (stamped); steps 32,500 records / 128,627 steps, 0 failures; `validate-data` 580 files / 116,000 records
  0 violations; corpus inventory 0 failures; datasets 2.1.0, 3.0.0, 3.1.0, CS unchanged (no diff under their folders).
- **Defects found and fixed while building:**
  - answer filters read answer-form internals (surd index d = 1, choice index k) — C21–C23 range filters were wrong;
  - C35 spanning-tree count capped at 5 vertices (by-hand cofactors at most 4×4);
  - C29 double-angle triples capped at hypotenuse 100 (denominators up to 10,000 instead of 40,000);
  - C36 inverse entries capped at |x| ≤ 12 — the real range was ±28 and a 12,000-draw sample recorded only
    [−18, 14], so the options table under-reported it (a 60-exercise probe found 15); with the cap three independent
    12,000-draw runs each record exactly [−12, 12];
  - the inventory's duplicate-question rule now keys on instruction + TeX (the same function under "maximum" and
    "minimum" is not a duplicate);
  - 17 Arabic strings (new and older: Cramer, complex numbers, logic, cryptography, Boolean algebra, sequences,
    optimisation, trigonometry) wrap inline formulas in Unicode isolates (LRI … PDI): "0° ≤ x < 360°" displayed as
    "x < 360° ≥ 0°" in right-to-left text; measured character positions now run left to right in order.
- **Gate (REAL, `reports/local/gate-o1.txt`):** EXIT 0, every row PASS — typecheck, lint, format; 840 unit tests (47 new: `math-32.test.ts`, O6 cases in `gen-options.test.ts`, per-category table checks for C24–C36); 101 E2E (three updated: 22 dataset badges, impossible options named before generation, coverage 1 / 37); 33 cloud E2E; Worker 121; SymPy and step verification of all six datasets (0 failures); pytest 108; data validation; build; public audit; licences; skills; clean tree. The first run (`gate-o1.txt`) failed those three E2E expectations and a skills-lint placeholder path; fixed and re-run.
- **Browser review (REAL, dev server):** C29 level 4 in English and Arabic: questions, answers and worked steps render
  with KaTeX; the solutions checked by hand.
- **Not verified:** every one of the 13 categories visually in both languages (one category reviewed in the browser;
  all strings reviewed as text).

## 2026-12-19 — Algevia 3.5 Release N: personal learning experience (D-76)

- **Release M released (REAL):** PR #23 merged as `5689861` (tree identical to the CI-tested branch; CI 6/6); Pages
  run #55 passed; live `verify-deployment` 27/27, Edge offline check 36/36; Dashboard "3.4.0 · 2.1.0 + 3.0.0 + 3.1.0 ·
  Computer Science 1.0.0 + 1.1.0".
- **Baseline re-verified before N (REAL):** 67,500 mathematics in 24 categories, 16,000 CS in 16, 220 baseline chunk
  files, corpus inventory 0 failures, 17 puzzle types (15 printable). Updated matrix in
  `docs/REQUIREMENTS_RECONCILIATION_3.md` ("Algevia 3.5 baseline and requirements matrix").
- **Built:** Performance Dashboard 3.0 (`learning/progress.ts`, `ui/pages/Progress.tsx`), session continuity
  (`learning/continuity.ts`, `ui/continue.tsx`), Smart Practice subject and planned length, Tests page
  (`ui/pages/TestsPage.tsx`, distributions in `learning/tests.ts`), My Workspace hub and note links. Definitions in
  `docs/ASSESSMENT.md` §18–21.
- **Defects found while testing and fixed:** a long category list widened phone pages (form controls now capped to
  their container; the calendar no longer stretches its grid column); Home hid the goals whenever a session was
  unfinished (now both are shown).
- **Gate (REAL, `reports/local/gate-n2.txt`, EXIT 0):** typecheck, lint, format; 793 unit tests (15 new in
  `progress.test.ts`); 101 E2E (5 new: practice paused and continued as one session, logic board continued, Tests page
  distribution/template/comparison, Performance 3.0 with the subject filter and an Arabic phone without overflow, note
  links); 33 cloud E2E (the sync helper now ends the paused practice before checking a completed session); Worker 121;
  SymPy and step verification of all five datasets (0 failures); pytest 108; data validation; build; public audit;
  licences; clean tree; skills.
- **First gate run** had two failures, both from the new pause rule: the Home goals card was hidden (fixed in the UI)
  and the cloud test's helper assumed leaving completes a practice (helper updated).
- **Not verified:** a resume on a second device of a synced paused session (covered by the existing last-writer rule,
  not exercised end to end).

## 2026-12-19 — Algevia 3.1 Release M: printable new puzzles and refinements (D-75)

- **Release L released (REAL):**
  - Worker first. Staging version 97965575: health schema 7, smoke 17/17. Production version ec5ab148: smoke 22/22.
  - Production row counts were identical before and after the deploy (learning 2, puzzles 0, favourites 2). No
    migration.
  - PR #22 was merged as `e7210d2` (tree identical to the CI-tested branch; CI 6/6). Pages run 50469036062 passed,
    including its smoke check.
  - Live: `verify-deployment` 27/27; Edge offline check 36/36.
  - The live app opened `#/logic?k=consecutive&l=5&s=2m7ixn` as `CNS-L5-48DC95B4`. The Dashboard shows "3.3.0 ·
    2.1.0 + 3.0.0 + 3.1.0 · Computer Science 1.0.0 + 1.1.0".
  - The Claude desktop browser pane refuses to register the service worker ("unknown error when fetching the
    script"), although `sw.js` itself loads with status 200. The Edge offline check (36/36) registers and uses it, so
    this is a limitation of that embedded browser, not of the site.
- **§8 items, each checked against the released code first:**
  - Touching roots (defect): a sweep of 3,000 random scaled double roots and near misses gave 355 wrong answers with
    the released code and 0 now. 13 named cases are in `viz.test.ts`.
  - Option discovery (defect): the 60-exercise sample missed C13 level 3 `fractional_2x2` (73 of 12,000 draws) and
    `fractional_3x3` (1 of 12,000).
    - The measured table (`build-option-table.ts`, 251 s, 40 categories × 5 levels, up to 12,000 draws) contains
      every declared subcategory and nothing undeclared.
    - CS11 level 4 was measured on 1,000 draws (generation takes about 60 s per 1,000; one subcategory).
  - Code and SQL typography (defect in rendering): 513 published questions (CS03 313, CS10 200) showed curly quotes
    inside SQL. They are now straight; no data file changed.
  - Newer synced puzzle results: older versions did not crash, but showed a raw key. They are now labelled.
    Versions already installed are unchanged.
  - Feedback notes: editing, title, priority, nine categories, four statuses, search and filters.
  - Puzzle reproducibility: 78 golden puzzle ids plus a released 3.0 id are fixed in a unit test.
- **Printable puzzles:** six of the eight Release L kinds print with answer keys. E2E builds them at level 5 (English)
  and a logic grid in Arabic; the rendered pages were inspected. Compact keys of logic grids and number patterns use
  a larger minimum cell so their words and numbers stay legible.
- **Tests (REAL):** unit 778/778 (+59); E2E 96 (+4). App version 3.4.0.
- **Full regression gate** (`reports/local/gate-m.txt`): 20 of 21 rows passed on the first run (unit 778, E2E 96,
  cloud E2E 33, Worker 121, SymPy and steps on all five datasets, clean tree). The skill lint failed on a path written
  without its `app/frontend/` prefix in the learning skill. After the fix it passes (`gate-m-skills.txt`), so the
  verdict is SAFE.
- **Not done in M:**
  - The reconciliation's open Dashboard, Workspace, test-builder and Smart Practice rows.
  - Sliding tiles and memory pairs are not printable (screen-only by nature).
  - Versions already installed keep their old display of newer puzzle kinds until they update.
  - No Worker change, no migration.

## 2026-12-19 — Algevia 3.1 Release L: puzzle groups B and C (D-74)

- **Release K released (REAL):** PR #21 was merged as `423d2ec` (tree identical to the CI-tested branch; CI 6/6).
  Pages run 50463436356 passed, including its post-deployment smoke check.
  - Live: `verify-deployment` 27/27, including CS 1.1.0 (7 categories, 7,000, chunks checked against the manifest).
  - Edge offline check of the live site: 36/36.
  - In the live app: the Dashboard shows 16,000 Computer Science exercises. The SQL sandbox ran a CS10 query
    (result 245) and refused `DELETE`.
  - Found live: the Dashboard's version line named only the first mathematics extension ("2.1.0 + 3.0.0"). Fixed in
    L, with an E2E assertion.
- **Eight new puzzle kinds** (`src/engines/logic/`): number paths with and without diagonals, number search, logic
  grid, number patterns, mine detection, sliding tiles and memory pairs, each in five levels. Each has a rule checker
  and either a uniqueness solver or a replayed solution. The Logic page groups the fourteen kinds as A, B, C. App
  version 3.3.0.
- **Engine checks (REAL):**
  - Scratch runs of 10–50 seeds per kind and level: every puzzle passes its checker. Path, mine and logic-grid
    puzzles are unique by an unbudgeted solve. 3×3 sliding hints take exactly the optimal number of moves.
  - 8,000 random-seed generations (8 kinds × 5 levels × 200): none missing, none slower than 1.5 s.
- **Defect found and fixed during L:** repeated E2E runs (random seeds) found about 1 in 60 sides-only 7×7 seeds
  with no puzzle; the random path search had run out of steps. It now restarts from another cell. Seeds that worked
  before give the same puzzle. A unit test keeps the five failing seeds.
- **Worker:** `PUZZLE_ACTIVITIES` lists the eight kinds; no migration (0007's CHECK already allows them). Worker tests
  121/121 on local D1, with the sync test pushing every kind. **Not yet deployed:** the Worker deploy needs the
  owner's release shell (CL-005).
- **Tests (REAL):**
  - Unit 719/719, with 19 new in `logic-l.test.ts`: brute force sharing no code with the solvers, and mutations.
  - E2E 92/92, with 5 new.
  - The Release L E2E group was repeated 5 times; this found the defect above.
- **Full regression gate** (`reports/local/gate-l2.txt`): 21/21, verdict SAFE (E2E 92, cloud E2E 33, SymPy and steps
  on all five datasets, the Worker). An earlier run (`gate-l.txt`) failed one new E2E test on a race in the test
  itself: it read the previous puzzle after a hash change. The test now waits for the new puzzle's id.
- **Not done in L:**
  - Printing the new kinds in the Workbook (Release M).
  - Number patterns are number sequences only; their uniqueness holds within the five declared rule families.
  - 4×4 sliding levels state a known solution length, not the proven minimum.

## 2026-12-19 — Algevia 3.1 Release K: Computer Science 1.1.0 and the SQL sandbox (D-73)

- **Release J released (REAL):** PR #20 was merged as `d08cf9c` (tree identical to the CI-tested branch; CI 6/6).
  Pages run 50460174526 passed, including its post-deployment smoke check.
  - Live: `verify-deployment` 24/24 (with main's script), and the Edge offline check of the live site 36/36.
  - The live Dashboard shows 67,500 verified mathematics exercises and 9,000 Computer Science exercises.
- **Dataset `algevia-cs-11` 1.1.0** (`node scripts/build-ext.ts --dataset cs11`, `public/data/cs-11/`): CS10–CS16
  (advanced SQL, Big-O, database design and normalisation, memory, cryptography mathematics, networking, software
  engineering and debugging), each 5 levels × 200 = 1,000, so 7,000 records in 43 files.
  - Every older dataset is unchanged (`git status`).
  - A new answer form, `choice` (multiple choice: the typed value is the option index).
  - Computer Science now has 16,000 records, still counted apart from mathematics.
- **SQL sandbox:** sql.js 1.17.0 (MIT) in a dedicated worker.
  - Each run gets a fresh in-memory database with the exercise's synthetic tables, then `PRAGMA query_only`.
  - Only one SELECT or WITH statement is accepted, up to 2,000 characters.
  - Results stop at 100 rows; a run is stopped after 3 s.
  - It never touches D1 or any stored data.
- **Verification (REAL):**
  - SymPy `--root cs-11/manifest.json --stamp`: 7,000/7,000, 0 duplicate ids or fingerprints.
  - `verify_steps.py`: 22,106 steps, 0 failures.
  - Mutation check: 30 records per category; every changed answer, step and question is caught.
  - Corpus inventory: 0 failures.
  - `validate-data`: 436 files, 83,500 records, 0 violations.
- **Tests (REAL):**
  - Unit: 700/700, with 15 new in `cs-11.test.ts`.
  - 2 new E2E tests: multiple choice, and the sandbox refusing writes, a second statement, and an endless query (stopped
    at 3 s).
  - Dev-server check of the sandbox: the exercise query returns the 4 rows computed by hand.
- **Full regression gate** (`reports/local/gate-k.txt`): 18 of 21 checks passed, including E2E 87/87, cloud E2E
  33/33, SymPy and steps on all five datasets, and the Worker tests.
  - Both public-artifact audits (`dist/`, `dist-cloud/`) refused the new `sql-wasm-browser-*.wasm`. The allowlist now
    names exactly that file, and both audits then passed. Lint, format and licences were re-run and passed.
  - The clean-tree row flagged only that script, which I edited during the run.
- **Not done in K:** multiple-selection and matching formats. Database design, networking, software engineering and
  debugging are covered only in part (see `docs/REQUIREMENTS_RECONCILIATION_3.md`). The sandbox does not compare
  the learner's result with the expected one automatically.

## 2026-12-19 — Algevia 3.1 Release J: answer forms and dataset 3.1.0 (D-72)

- **Release I released (REAL):** PR #19 was merged as `2008cc4` after CI passed 6/6, and the Pages run 50455314306
  passed with its post-deployment smoke check.
  - Live: `verify-deployment` 21/21, and the live `sw.js` starts with `// shell 24bdd764d621`.
  - Edge offline check of the live site: 36/36, including crosswords and word search offline.
  - The committed `live-offline-check.mjs` failed on a relative `createRequire` path. My earlier runs had used the
    scratch copy, so the committed script had not been run as committed. Fixed in J: the path is now resolved, and
    both a live URL and a local `dist` pass 36/36.
- **Answer architecture:**
  - `src/core/qfield.ts`: exact Q(i, √d).
  - `src/core/expr.ts`: a safe parser with exact and numeric evaluation, and the rational-function identity test.
  - `src/learning/forms.ts`: forms, comparison and display.
  - `assess.ts`: a new `Expected` kind `form` and a new `text` layout. Old shapes are unchanged.
  - The answer field shows a preview and the accepted notation.
  - Spec: `docs/ANSWER_FORMS.md`.
- **Dataset 3.1.0** (`node scripts/build-ext.ts --dataset m31`): C21, C22 and C23, each 5 levels × 400 = 2,000, so
  6,000 records in 34 files (6.7 MB). `git status` shows no change to `public/data/manifest.json`,
  `mathematics/`, `mathematics-ext/` or `cs/`.
- **Verification (REAL):**
  - TypeScript: every record verified when generated.
  - SymPy `--root mathematics-31/manifest.json --stamp`: 6,000/6,000 passed, 0 duplicate ids or fingerprints.
  - `verify_steps.py`: 21,492 steps, 0 failures.
  - Mutation check: a changed step, answer or question is rejected for each category.
  - Corpus inventory: 33 categories, 76,500 stored, 0 failures.
  - `validate-data`: 393 files, 76,500 records, 0 violations, with new strict schema rules for C21–C23 and `numForm`.
- **Tests (REAL):**
  - Unit: 678 pass, 45 of them new (`answer-forms` 26, `math-31` 16, and the updated counts).
  - The new E2E tests pass: typed roots with a preview, and Arabic complex and probability answers.
  - Dashboard: 67,500.
  - Visual check in the dev server: the answer field, the preview, the hints, an incorrect and a correct check.
  - Full regression gate (`reports/local/gate-j.txt`): 20 of 21 checks passed, including SymPy and steps on all
    four datasets, the build, the cloud E2E tests, the Worker tests and a clean tree. E2E failed 4 tests that still
    expected 30 categories (now 33) or 21 mathematics options (now 24). After updating those counts, E2E passed
    85/85.
- **Not done in J** (planned): statistics, logic, graph theory, Boolean algebra, extended linear algebra,
  eigenvectors, exponents and logarithms, sequences, numerical methods, calculus, optimisation, linear programming,
  trigonometry. The forms `approx`, `tuple` and `expr` are unused by any dataset.

## 2026-12-19 — Algevia 3.1 Release I: reconciliation and offline fixes (D-71)

- **Baseline verified (REAL):**
  - `main` was at `f41308f`, app 3.0.0.
  - Corpus inventory: 30 categories and 70,500 exercises (61,500 mathematics + 9,000 Computer Science). 0 duplicate
    ids or fingerprints, and 0 non-integer answer leaves.
  - Migrations 0001–0007; the production API `/v1/health` reports schema 7.
  - Nine puzzle types (Sudoku, crosswords, word search, six logic puzzles).
- **Reconciliation:** `docs/REQUIREMENTS_RECONCILIATION_3.md`, 442 rows against the original 3.0 brief.
  - Results: 322 fully implemented, 37 partially, 10 deferred, 52 not implemented, 19 implemented differently, 2 not
    applicable.
  - A read-only subagent swept the code. I re-checked the two most consequential findings by hand.
  - The main gaps:
    - mathematics: 11 of the 20 priority domains are missing, and answers are integer-only;
    - Computer Science: 7 of 20 areas are missing, with no choice formats and no JOIN/HAVING/ORDER BY/CTE/window SQL;
    - puzzle groups B/C are deferred;
    - the feedback notebook lacks title, priority, the 7 categories, 4 statuses and search;
    - Performance counts CS answers as mathematics;
    - several Dashboard, Workspace and test-builder rows are partial.
- **Offline verification (REAL), Microsoft Edge 159 through Playwright, fresh profile, synthetic data**
  (`app/frontend/scripts/live-offline-check.mjs`):
  - Live site: the service worker registers and controls the page, and the shell is cached (161 files).
  - Offline worked: every route; downloaded C04 (2.1.0), C15 (3.0.0) and CS04; Sudoku; logic puzzles; Smart
    Practice; a recorded answer listed in History and the Mistake Bank.
  - **Failed** offline, after the HTTP cache was cleared: crosswords and word search. C13 (not downloaded) showed
    "TypeError: Failed to fetch" instead of the offline message.
  - The built-in browser pane refuses service workers on every site (squoosh.app gives the same error), so it is
    excluded as a test environment.
- **Update defect proven (REAL)** in Edge with a local copy of the build:
  - A simulated new release with an unchanged `sw.js`: `update()` installed nothing, and the device kept shell
    `0699938c9fed`.
  - With the shell version stamped into `sw.js`: a new worker waited, and the update prompt appeared (and, after the
    fix, appeared again after a reload).
- **Fixed** on branch `release-i-offline` (D-71):
  - The build stamps the shell version on `sw.js`, and `audit-public.ts` checks the stamp.
  - A waiting worker is offered on load.
  - The current dictionaries are precached; older ones are kept by the service worker when used.
  - A failed dictionary load is retried.
  - The crossword page handles a failed load.
  - `isNetworkFailure` (Chromium, Firefox, Safari messages, also as text from a worker).
  - A new string `puzzle.offlineDictionary` in both languages; app version 3.0.1.
- **Local checks (REAL):**
  - The same Edge script against the fixed build passes 36/36.
  - New unit tests: `offline-loading.test.ts` (4).
  - `offline.spec.ts` now clears the HTTP cache and generates a crossword and a word search offline (2/2 pass).
  - The artifact audit passes with the stamp check. Typecheck and lint pass.

## 2026-12-19 — Algevia 3.0 complete: Release H released (D-63, D-70)

- **Release H released (REAL):** PR #17 (`324eebb` code, `82a1469` docs; CI 6/6) merged as `e3a48b6`, with a tree
  identical to the CI-tested head. Pages run 50447443714 succeeded; its validation gate re-ran the full CI.
- **Live checks (REAL):**
  - `verify-deployment`: 21 PASS (161 shell files).
  - The menu shows the five groups with 19 links, and Home shows *Sections*.
  - The footer reads "Application version: 3.0.0 · Dataset version: 2.1.0 + 3.0.0 · Computer Science 1.0.0".
  - `#/feedback` shows the notebook with its privacy note and the menu item marked current.
  - The Release F deep link `#/logic?k=kakuro&l=2&s=live1` still opens `KAK-L2-D419AC63`.
  - Nothing was entered on the live site.
- **Not verified:** service-worker registration in the built-in browser pane (it fails there with "An unknown error
  occurred when fetching the script", as at Release G; `sw.js` is unchanged). The offline E2E tests in Edge and in
  CI's Chromium cover it.
- **Algevia 3.0 (D-63) releases A–H are all done.** Open items needing owner decisions are unchanged: logic-puzzle
  groups B/C, AUD-011, AUD-016, R-002, R-005, R-007.

## 2026-12-19 — Algevia 3.0 Release H: feedback notebook, navigation and documentation (D-63, D-70)

- **Release G released (REAL):** PR #15 (`9f9ed7e` code, `b210dec` docs, `f0d7633` test fix) merged as `5677c07`
  (tree identical to the CI-tested head).
  - CI first failed on two new E2E tests on Linux Chromium that had passed locally in Edge. One counted changed bytes
    between two rebuilt PDFs (5 locally, 148 on CI); the other polled IndexedDB in a way that could create an empty
    database and never settle. Both were fixed in `f0d7633`; CI then passed 6/6.
  - The Pages run for the merge (50443215958) stopped in its own validation gate, so nothing was deployed. The rebuilt
    PDF was one byte shorter: the dates sit in a compressed object stream and can change the file length too. The
    length assertion was removed; the test now requires identical files once both are given the same dates (12/12
    locally).
  - The fix was PR #16 (`41390d8`, CI 6/6), merged as `ab0ef7d` (tree identical). Pages run 50445068543 succeeded,
    including the post-deployment smoke check.
  - Live `verify-deployment`: 21 PASS (158 shell files). Live in-app check: the Workbook Builder offers the *Logic
    Puzzles* section, spacing and templates; Home shows "930 Arabic and 437 English dictionary entries"; the
    dictionary manifest lists 2.0 and 3.0. Nothing was entered or built on the live site.
  - **Not verified:** in the built-in browser pane the service worker would not register ("An unknown error occurred
    when fetching the script"). `sw.js` is served (200, JavaScript) and is byte-identical to the repository and to
    Release F, and the offline E2E tests pass in Edge and in CI; this looks like a limit of the pane, not checked
    in another browser.
- **Implemented** on branch `release-h-navigation` (design D-70): the feedback notebook (`#/feedback`,
  `src/learning/feedback.ts`, `FeedbackPage.tsx`: type, page, text up to 4,000 characters, open/done, two-step
  delete, JSON and Markdown export). Notes are kind `feedback`, which is never synchronised, and the sync preview now
  counts only items that can be sent. The menu is grouped (`src/ui/nav.ts`, every earlier route kept); Home has
  *Sections*; the footer adds the Computer Science dataset version; app version 3.0.0 (`package.json`, lockfile,
  Dashboard). There are 34 new strings per language.
- **Documentation reconciliation (V3-H3):** a read-only subagent compared the docs with the app (about 40 findings).
  Every finding used was checked against the code, and corrected in README, CLAUDE.md, ARCHITECTURE,
  OFFLINE_OPERATION, the cloud architecture, database, backup and sync docs, USER_GUIDE (Arabic and English),
  TESTING_GUIDE (counts 629/83, cloud 33 and Worker 121 rows), SKILLS.md and seven skills (PDF scope, IndexedDB
  `algevia-results`, counts, the CS and logic engines, navigation, the feedback notebook). One stale item was a fixed
  `D:\Algevia` start path in the user guide.
- **Local checks (REAL):**
  - Regression gate `--full --run`: 19 of 21 checks passed (unit **629/629**, pytest 108/108, SymPy and steps 0
    failures, Worker 121/121, skills, clean tree). E2E and cloud E2E failed: 7 existing tests clicked a menu link by
    name while on Home, and Home's new *Sections* block has links with the same names (Playwright strict mode). The
    tests now scope those clicks to the *Menu* navigation. Re-run: E2E **83/83** (3 new), cloud E2E **33/33**;
    Prettier and the typecheck pass.
  - Dev-server check: notebook add, done and delete; Arabic RTL at 375 px with no overflow; Home sections in two
    columns on a phone.

## 2026-12-19 — Algevia 3.0 Release G: Workbook Builder and dictionaries (D-63, D-69)

- **Release F released (REAL):** PR #14 merged as `953b1e3` (tree identical to the CI-tested `6cb441a`; CI 6/6
  green). Staging: migration 0007 applied, Worker `3a2ad048` (schema 7, mode off), smoke 17/17, table and index
  present with 0 rows. Production: export `production-2026-12-19-pre-0007.sql` verified (SHA-256 recorded in its
  manifest), isolated local restore passed (meta revision 15, epoch 1); migration 0007 applied; Worker `028a7ede`,
  health `{"ok":true,"api":1,"schema":7,"mode":"on"}`, smoke 21/21; row counts after: learning_sessions 2,
  puzzle_sessions 0, favorites 2, revision 15 (no owner data changed). Pages run 50434372929 succeeded; live
  `verify-deployment` 21 PASS (157 shell files). Live in-app check: `#/logic?k=kakuro&l=2&s=live1` shows
  "Logic Puzzles" and id `KAK-L2-D419AC63`, the same id Node generates from that seed; nothing entered.
- **Implemented** on branch `release-g-workbook` (design D-69): logic-puzzle sections in PDF workbooks
  (`src/pdf/logic.ts`: all six kinds drawn as vectors and glyph outlines, `logicDims` box contract, legible
  arrangements of 1/2/4/6 per page, compact/standard/full keys, givens bold, *mixed* levels 1–5); ink saving (grey
  blocks and shading, black text); spacing (8/14/24 pt) for Sudoku and logic sections; named templates (20) and a
  build history (10) in LocalStorage with *Rebuild* by seed and dictionary version; 15 new strings per language (2 updated).
  Dictionaries 3.0 (`ar-3.json` 930, `en-3.json` 437; 2.0 byte-identical) from versioned sources with 76 reviewed
  corrections and 375 new original entries; loader versioning (`DICT_VERSION`, `dictVersionOf`), the version recorded
  in new crossword and word-search references, History rebuilding with the recorded version.
- **Defect found and fixed (REAL):** the crossword generator's random sort comparator made a seed give different
  crosswords in different JavaScript engines (measured: the same comparator called 960 times in Node 24 and 949 times
  in Chrome 156 on the same input; the 2.0 crossword for seed `before-d69` is `ae519f70…` in Node and `2b0ae2b4…` in
  the browser). Generator 2.1.0 draws the jitter before sorting; 2.0.0 kept for stored crosswords.
- **Clue review (REAL):** all 992 entries reviewed by a subagent (85 findings) and every finding checked by hand;
  76 applied, the rest rejected with reasons (D-69). The build refuses any 3.0 clue containing its own answer.
- **Visual check (REAL, dev server):** a 28-page workbook with all six logic kinds rendered with pdf.js — Kakuro
  clues, nonogram clues, cage outlines and labels, Futoshiki chevrons, magic-square header, cryptarithm columns;
  compact keys legible at 260 % (every Kakuro clue of one key checked by hand); ink saving on Kakuro; a rebuild from
  history gave a file of the same size differing in 5 bytes (the dates).
- **Local checks (REAL, this machine) before the gate:** typecheck, ESLint, Prettier; vitest **621/621** (new
  `pdf-logic.test.ts` 10 and `dictionaries.test.ts` 11; PDF font tests now cover both dictionary versions; data-schema
  file count 359); `validate-data` PASSED (359 files, 70,500 records); the three new E2E tests **3/3**.
- **Regression gate `--full --run` (REAL, this machine), verdict SAFE (21/21):** typecheck, ESLint, Prettier;
  vitest **621/621**; inventory; schema; SymPy and steps for all three datasets, 0 failures; pytest **108/108**;
  build; public audit; licences; E2E **80/80**; cloud E2E **33/33**; Worker typecheck, format, **121/121**, hygiene,
  licences; clean tree. The skill lint first failed on two test paths in the `algevia-pdf` skill written without
  `app/frontend/`; fixed and re-run: PASSED (11 skills).
- **Not run yet:** CI, merge, Pages deployment and live checks; physical devices (waived). No cloud step: G changes
  no Worker, schema or migration.

## 2026-12-19 — Algevia 3.0 Release F: logic puzzles, group A (D-63, D-68)

- **Release E released (REAL):** PR #13 merged as `c89211f` (tree identical to the CI-tested `911c46b`; CI 6/6
  green). Pages run 50426609566 succeeded; live `verify-deployment` PASS (153 shell files). Live in-app check of
  `#/viz`: heading correct; f(x) = x² − 4 has roots −2 and 2; `alert(1)` refused with "Unknown name “alert” at
  position 1."; P(two dice ≥ 9) = 5/18; eigenvalues 3 and 1; no horizontal overflow.
- **Implemented** on branch `release-f-puzzles` (design D-68): engines `src/engines/logic/` (Kakuro-style sums,
  nonograms, arithmetic cages, Futoshiki, magic squares, cryptarithms; seeded generators, independent rule checkers,
  solvers proving exactly one solution); page **Logic Puzzles / ألغاز منطقية** (`#/logic`, lazy-loaded; kind tabs,
  levels 1–5 with their sizes, seed, identity links, up to 20 saved puzzles) and `src/ui/logic/LogicPlay.tsx`
  (pointer, touch, keyboard, number pad, check, hints, reveal, restart, active time, completion by the rule checker);
  results as puzzle sessions in History (replay by regeneration and fingerprint), Performance and the activity
  filter; 71 new strings in English and Arabic; a worker request type `logic`. Cloud: migration
  `0007_puzzle_sessions.sql`, Worker routing by activity, schema 7.
- **Measured (REAL, scratch runs, 10–40 seeds per level):** worst generation 141 ms (Kakuro level 5); Futoshiki
  1–7 ms, cages ≤ 3 ms, magic squares ≤ 29 ms, cryptarithms ≤ 23 ms, nonograms ≤ 7 ms; Kakuro givens on average
  0.9/1.8/3.2/5.1/6.9 for levels 1–5. Every puzzle valid, unique and accepted by its checker.
- **Visual check (REAL, dev server, Arabic and English, dark):** all six kinds at several levels; keyboard entry,
  check (wrong cells red), hint, reveal; nonogram drag painting along a row and a column; History replay of a
  Futoshiki regenerated the same puzzle; every kind at level 5 on a 375 px phone with no overflow. The Kakuro blocks
  were inverted in the dark theme and the drag skipped cells; both fixed before the tests below.
- **Local checks (REAL, this machine) before the gate:** typecheck, ESLint, Prettier; vitest **600/600** (new
  `logic.test.ts`, 18 tests, and a metrics test for logic kinds and for a kind from a newer app version); the four new E2E tests (identity link and keyboard to completion and History replay;
  nonogram pointer/keyboard and reveal in Performance; every kind at level 5 and a saved puzzle across a reload;
  Arabic on a 360 px phone) **4/4**; Worker `npm run check` **121/121** (four new: routing to both tables in one
  feed, all six activities with finality and deletion, refusal of an unknown activity or a mode other than play,
  the table's own `CHECK`s), hygiene, licences.
- **Regression gate `--full --run` (REAL, this machine), verdict SAFE (21/21):** typecheck, ESLint, Prettier;
  vitest **600/600**; inventory; schema; SymPy and steps for all three datasets, 0 failures; pytest **108/108**;
  build; public audit; licences; E2E **77/77**; cloud E2E **33/33**; Worker typecheck, format, **121/121**, hygiene,
  licences; skill lint; clean tree.
- **Not run yet:** CI, the cloud release steps (staging, verified production export, migration 0007, production
  Worker) and live checks; physical devices (waived).

## 2026-12-19 — Algevia 3.0 Release E: Graphing & Visualisation (D-63, D-67)

- **Release D released (REAL):** PR #12 merged as `b493913` (tree identical to the CI-tested `890c08b`; CI 6/6
  green). Pages run 50421471578 succeeded; live `verify-deployment --all-chunks` PASS 21/21 (151 shell files;
  baseline 220 chunks, extension 55, Computer Science `algevia-cs` 1.0.0 `domain` with 9 categories, 9,000, 45
  chunks, all against their checksums). Live in-app check: Dashboard 61,500 mathematics (51,000 + 10,500) and a
  separate Computer Science card with 9,000 and nine CS badges; the Computer Science page served a published CS03
  batch (`CS03-L3-…`) with its tables and SQL rendered and no horizontal overflow; browse only, nothing recorded.
- **Implemented** on branch `release-e-viz` (design D-67): page **Graphing & Visualisation / الرسوم البيانية
  والتمثيل** (`#/viz`, lazy-loaded) with five tools — functions (three functions, parameters a/b/c, roots,
  y-intercepts, intersections, range, hover), calculus (symbolic derivative, tangent and secant, limit table,
  Riemann/trapezoid/Simpson with an adaptive-Simpson reference and the error), linear algebra (2×2 transformation of
  the grid and unit square, determinant, trace, eigenvalues and eigenvector lines, AB, vectors), probability (exact
  distribution as fractions beside a seeded simulation of 10–100,000 trials, statistics, P(total ≥ k) with an
  optional condition on the first die or coin), discrete mathematics (truth tables with minterms, BFS/DFS/Dijkstra
  with the path and settle order, DFA runs step by step). Own bounded parser (`src/viz/expr.ts`, no eval), numerics
  (`numeric.ts`), models (`models.ts`), SVG plot (`src/ui/viz/Plot.tsx`), series colours `--viz-1..3` for light and
  dark with dash patterns and legends; 127 new strings in English and Arabic. No data, scoring, learning-record,
  cloud or dependency change.
- **Visual check (REAL, dev server, Arabic, dark):** every tool rendered; values checked by hand — ∫₀³ (sin x + x/2) dx
  reference 4.23999 (= 1 − cos 3 + 9/4), eigenvalues 3 and 1 for [[2,1],[1,2]], P(two dice ≥ 9) = 5/18, Dijkstra
  A→C→B→D→E→F = 12, DFA "ends in ab" accepts abab; no console errors.
- **Local checks (REAL, this machine), regression gate `--full --run`, verdict SAFE (21/21):** typecheck, ESLint,
  Prettier; vitest **581/581** (new `viz.test.ts`, 19 tests); inventory; schema; SymPy and steps for all three
  datasets, 0 failures; pytest **108/108**; build; public audit; licences; E2E **73/73** (four new: functions with a
  refused `alert(1)`, calculus, probability/linear/discrete results, Arabic on a 360 px phone with no overflow);
  cloud E2E **33/33**; Worker typecheck, format, **117/117**, hygiene, licences; skill lint; clean tree. After the
  gate one line changed (the calculus tool's parser variables became a constant); typecheck, lint, format, the
  viz and i18n unit tests (23/23), the build and the four visualisation E2E tests were re-run and pass.
- **Not run yet:** CI and live checks (after the push); physical devices (waived).

## 2026-12-19 — Algevia 3.0 Release D: the Computer Science domain (D-63, D-66)

- **Release C released (REAL):** PR #11 merged as `6f48f36` (tree identical to the CI-tested `956b4f1`; CI 6/6
  green). Pages run 50412871984 succeeded; live `verify-deployment --all-chunks` PASS (151 shell files; baseline 15
  categories, 51,000, 220 chunks; extension 3.0.0, 6 categories, 10,500, 55 chunks). Live in-app check: Dashboard
  61,500 with the split and six dataset badges, a C19 corpus batch, the generation-options panel, Arabic RTL with a
  generated C19 batch and no overflow; nothing recorded. No Worker change.
- **Implemented** on branch `release-d-cs` (design D-66):
  - Dataset `algevia-cs` 1.0.0 (`public/data/cs/`, root `cs/manifest.json`, `kind: "domain"`, 45 chunks, 11.5 MB):
    CS01 binary arithmetic, CS02 logic circuits, CS03 SQL queries, CS04 sorting and searching, CS05 data
    structures, CS06 CPU scheduling, CS07 IP subnetting, CS08 finite automata, CS09 code tracing — 1,000 each,
    9,000 in all. Datasets 2.1.0 and 3.0.0 untouched (no diff under `public/data` outside `cs/`).
  - Engines `src/engines/cs/` (generator + independent verifier per category); `build-ext.ts --dataset cs`
    (deterministic: a rebuild elsewhere gave 45/45 byte-identical chunks, and 55/55 for 3.0.0); answer shape
    `{sequence}`; schemas extended additively; loader, offline download, `validate-data`, inventory, verifiers,
    gate, CI and the deployment smoke test over three roots; records carry dataset 1.0.0.
  - Interface: a **Computer Science / علوم الحاسب** page (own categories; Browse, Practice and Test); Mathematics and
    Mixed Practice list only the 21 mathematics categories; the Dashboard keeps 61,500 for mathematics and shows
    Computer Science (9,000) on its own card and with a badge per row; 83 new strings in English and Arabic.
  - Safety: no code or SQL runs in the app; SQL is checked offline in Python against an in-memory SQLite database
    after a read-only check; nothing touches D1.
- **Verification (REAL):**
  - `verify_steps.py --root cs/manifest.json`: 9,000 records, 44,824 steps, 0 failures;
  - `verify_corpus_sympy.py --root cs/manifest.json --stamp`: 9,000/9,000 checked, 0 failed, 0 duplicate ids or
    fingerprints;
  - TypeScript verifier vs generator: 0 rejections in about 80,000 drafts; a scratch mutation scan on 2,700 records
    caught every changed step digit, answer and question digit; pytest `test_cs_verifiers.py` (54 tests: every
    subcategory, single-step mutations, wrong answers in both verifiers, SQL refusal and isolation);
  - schema: 357 files, 70,500 records, 0 violations; inventory: three datasets pass (51,000 + 10,500 + 9,000).
- **Local checks (REAL, this machine), regression gate `--full --run`, verdict SAFE (21/21):** typecheck, ESLint,
  Prettier; vitest **562/562** (new `cs.test.ts`, 59 tests); inventory (three datasets); schema (357 files, 70,500
  records, 0 violations); SymPy 51,000 + 10,500 + 9,000, 0 failed; steps for all three datasets, 0 failures; pytest
  **108/108**; build; public audit; licences; E2E **69/69** (two new CS tests; four expectations moved from 21 to 30
  tracked categories, and "SQL" allowed in the Arabic text check because it is the category's name); cloud E2E
  **33/33**; Worker typecheck, format, **117/117**, hygiene, licences; skill lint; clean tree.
- **Not run yet:** CI and live checks (after the push); physical devices (waived).

## 2026-12-19 — Algevia 3.0 Release C: new verified mathematics and generation options (D-63, D-65)

- **Release B released (REAL, recorded here as usual):** PR #10 merged as `7210b53` (tree identical to the CI-tested
  `f111e79`; CI 6/6 green). Worker: staging version 30a68e32 (cloud off, smoke 18/18, schema 6), production version
  fcbcf95a (smoke 23/23, schema 6) after a verified pre-migration export (isolated restore PASSED) and migration 0006;
  the owner's production records were identical before and after. Pages run 50401342113 succeeded; live
  `verify-deployment --all-chunks` PASS (151 shell files, 15 categories, 51,000, 220 chunks); `/v1/health` → schema 6,
  mode on. Live in-app check: a collection, a 3-question 5-minute speed drill (timer, mark, confidence, report with
  pace and calibration), Performance insights, Arabic RTL at 375 px without overflow; synthetic results deleted
  afterwards.
- **Implemented** on branch `release-c-math-ext` (design D-65):
  - Extension dataset `algevia-math-ext` 3.0.0 (`public/data/mathematics-ext/`, own root manifest, 55 chunks):
    C15 number bases, C16 modular arithmetic, C17 GCD/LCM, C18 combinatorics, C19 eigenvalues, C20
    inclusion–exclusion — 10,500 exercises (2,000 each, C18 500). Dataset 2.1.0 untouched (no diff under
    `public/data` outside `mathematics-ext/`).
  - Builder `scripts/build-ext.ts` (deterministic: a rebuild elsewhere gave 55/55 byte-identical chunks), loader with
    two roots, per-record dataset version, answer shapes `{value}`/`{values}`, schemas extended additively,
    `validate-data` over both roots, verifiers `--root`, step checker `steps_ext.py`, CI and gate over both datasets,
    inventory per dataset, deployment smoke test for the extension, Dashboard and Settings showing both datasets.
  - AUD-014 generation options (subcategory, answer range, signs, zero, matrix size, unknowns) for every category,
    as accept-only filters (never passed to the engines).
- **Mathematical verification (REAL):**
  - SymPy `--root mathematics-ext/manifest.json --stamp`: 10,500/10,500 checked, 0 failed, 0 duplicate ids /
    fingerprints;
  - `verify_steps.py --root mathematics-ext/manifest.json`: 10,500 records, 58,555 steps, 0 failures;
  - mutation checks: every single-digit change of a step and every wrong answer detected (pytest
    `test_ext_verifiers.py`, 34 tests);
  - schema: 302 files, 61,500 records, 0 violations; inventory: both datasets pass (51,000 + 10,500, 0 duplicates,
    0 non-integer answers).
- **Local checks (REAL, this machine), regression gate `--full --run`:** typecheck, ESLint, Prettier; vitest **494/494**; corpus inventory (both datasets); schema (302 files, 61,500
  records, 0 violations); SymPy 51,000/51,000 and 10,500/10,500; steps 406,094 + 58,555, 0 failures; pytest **54/54**;
  build; public audit; licences; E2E **67/67**; cloud E2E **32/33** in the gate — the offline sign-in test counted the
  session-list request that follows sign-in, which can now arrive a moment later because Settings loads two dataset
  roots; the test now waits for that request before counting (a test race, not an app change) and passed 8/8 alone
  and **33/33** in a full re-run; Worker typecheck, format, **117/117** tests, hygiene, licences; skill lint;
  clean tree.
- **Not run:** CI and live checks (after the push); physical devices (waived).

## 2026-12-19 — Algevia 3.0 Release B: tests, confidence, insights and My Workspace (D-63, D-64)

- **Release A released (REAL, recorded here as usual):** PR #9 merged as `08656bf` (tree identical to the CI-tested
  `ba976a7`); both CI runs green; Pages run 50376459636 succeeded; live smoke `verify-deployment --all-chunks` 15/15
  (149 precached files, 220 chunks checksum-verified, 51,000 exercises). Live functional check in the in-app browser:
  Smart Practice gave a 10-question balanced plan, a wrong answer reached the Mistake Bank (Learning, due the next day),
  History showed the origin, Arabic was RTL with no overflow; the synthetic results were deleted afterwards. Production
  API `/v1/health` → `schema 5, mode on`.
- **Owner instruction 2026-12-19:** continue through releases B–H, each validated, merged and deployed, without
  pausing between them (D-64 records the Release B design).
- **Implemented** on branch `release-b-workspace` (rules in `docs/ASSESSMENT.md` §15–§17, `cloud/OFFLINE_SYNC.md` §16):
  - Test types (standard, diagnostic with placement, speed drill with pace), time limits with auto-submit at the
    wall-clock deadline (also after reopening), mark for review, test templates.
  - Optional confidence on practice and test questions; calibration. Scoring unchanged.
  - Performance → Learning insights: review workload and retention, calibration, tests by type, mastery map.
  - My Workspace page (`#/workspace`): collections, notes, templates, goals summary, JSON export; *Add to collection*
    and *Note* on practice questions.
  - Sync: entity `personal_item`, migration `0006_personal_items.sql` (additive), schema 6, its own opt-in, ≤ 32 KiB
    per item, tombstones, no resurrection.
- **Local checks (REAL, this machine), regression gate verdict SAFE:**
  - typecheck, ESLint, Prettier, build, public artifact audit, skill lint (11), clean tree;
  - unit 421/421 (14 new);
  - main E2E 64/64 on Edge (4 new);
  - cloud E2E 33/33 (1 new: workspace items between two browsers against the real Worker on local D1);
  - Worker `npm run check`: 117/117 (5 new), hygiene, licences.
- **Not run:** data validation and SymPy verification (no engine or data file changed); physical devices (waived).

## 2026-12-18 — Algevia 3.0 Release A: intelligent learning (D-63; owner-authorised)

- **State checked before starting:** `main` `44f30ea` = `origin/main`; Pages deploy of `44f30ea` succeeded; production
  API `GET /v1/health` → `{"schema":5,"mode":"on"}`.
- **Phase 0:**
  - decision D-63;
  - the "Algevia 3.0" release plan A–H in `docs/ROADMAP.md`, reconciling CL-006–CL-010 and the AUD items;
  - a 3.0 section in `docs/REQUIREMENTS_TRACEABILITY.md`;
  - new skill `algevia-learning`;
  - README, CLAUDE.md and SKILLS.md updated.
- **Implemented** on branch `release-a-learning` (rules in `docs/ASSESSMENT.md` §11–§14):
  - Mistake Bank page (`#/review`): entries, schedule, history, owner overrides, and practising due, selected or one
    category's mistakes.
  - Deterministic spaced repetition (Leitner boxes replayed from the sessions).
  - Mastery estimate per category and level.
  - Smart Practice page (`#/smart`): explained, deterministic selection with a balanced fallback.
  - Home "today" cards: reviews due, Daily Challenge, recommendation, continue a test, optional goals and streak.
  - Flag for review on practice questions.
  - Session origin shown in History.
  - Storage: `algevia-results` v2 adds the `items` store (non-destructive). Nothing derivable is stored.
  - No Worker, D1 or corpus change.
- **Local checks (REAL, this machine):**
  - typecheck, ESLint and Prettier;
  - unit 407/407 (22 new);
  - data validation: 240 files, 51,000 records, 0 violations;
  - build;
  - main E2E 60/60 on Edge (3 new). One existing test (AUD-013) needed its "Mathematics" link lookup scoped to the
    menu, because Home now has a quick link of the same name;
  - cloud E2E 32/32 and the public artifact audit;
  - skill lint (11 skills);
  - gate `clean-tree` passed.
  - The first gate run flagged Prettier on CRLF line endings written by an edit script. After normalising to LF:
    format, typecheck, lint and unit passed again.
- **Visual check (REAL, dev preview):**
  - Home, Mistake Bank and Smart Practice in Arabic RTL, dark theme, desktop;
  - the Mistake Bank details at 375 px.
- **Not run:** the before/after visual evidence tool; physical devices (waived).

## 2026-12-10 — Owner feedback: deletion clears the stored session (D-62 follow-up)

- **Found by the live check:** after the owner authorised sign-in, two test sessions (one practice item, one
  word search) were synced to production, then deleted in Results History. The tombstones kept the full session
  documents in D1. They were never sent back to any device, but the confirmation says the account's copy is deleted.
- **Fix:** a deletion now stores `{}` as the body (`cloud/worker/src/sync.ts`); the Worker test asserts it (it failed
  before the fix).
- **Local checks (REAL):** Worker `npm run check` 112/112 with hygiene and licences; cloud E2E results-sync test.
- **Released (REAL, recorded 2026-12-18 with the next change):**
  - PR #7 merged as `5669a8f`; Pages run 48513630479 passed.
  - PR #8 merged as `44f30ea` (tree identical to the CI-tested `6c39932`); Pages run 48520038207 passed.
  - Live smoke 15/15 after each deploy.
  - Production Worker versions `44d1c6c4` then `eba1b2e2`; smoke 23/23 with `schema: 5`.
  - Live, with the owner's sign-in:
    - two test sessions were uploaded (revs 12–13), deleted in History and tombstoned (revs 14–15);
    - their bodies were scrubbed to `{}` after the fix;
    - owner data unchanged (2 favourites, 7 settings, 2 references, epoch 1);
    - the browser was left with results sync off and favourites/settings sync on.
  - Checked by hand on the live site: word search, practice, History and Performance. PDF and Test mode were covered
    by E2E only.

## 2026-12-10 — Owner feedback FB-01 … FB-09 (D-62; owner-authorised)

- **Implemented** on branch `owner-feedback`:
  - Sudoku printing: 1–9 per page, orientation, exact 0–30 mm margins.
  - Compact, standard and full answer keys.
  - Word Search: generator, play and print.
  - Workbook sections with a cover page.
  - Browse / Practice / Test modes with exact answer checking.
  - Scoring and active time.
  - Local results store and owner opt-in results sync (migration 0005, `learning_sessions`).
  - Performance dashboard and Results History.
  - Definitions: `docs/ASSESSMENT.md`; release notes: `docs/RELEASE_NOTES.md`.
- **Local checks (REAL, this machine):**
  - unit tests 385/385;
  - typecheck, ESLint and Prettier;
  - data validation: 240 files, 51,000 records, 0 violations;
  - Worker `npm run check`: 112/112 on local D1, hygiene, licences;
  - cloud E2E 32/32, including results sync between two browsers against the real Worker on local D1;
  - skill lint.
- **Main E2E (REAL, Edge):** 57/57 on a fresh build; public artifact audit passed.
- **CI (REAL):** PR #7 at `8461a0b`: push and pull_request runs passed (Web incl. E2E, Worker, Mathematics with
  the full SymPy corpus verification).
- **Staging (REAL, Free plan):**
  - Preflight passed; migration 0005 applied to `algevia-personal-staging`.
  - Focused checks on the real staging D1, synthetic rows only (removed afterwards; 0 left):
    - the table and its `rev` index exist;
    - the Worker's own session UPSERT stored a completed session, and a newer "active" write from another device left
      it unchanged (SQL guard);
    - the CHECK constraint refused an unknown activity;
    - the feed query uses the `rev` index.
  - Worker deployed with the cloud **off**. Smoke 18/18 with `schema: 5`; the first run, during the rollout, still
    reached the previous version (`schema 4`), and the rerun passed.
  - Staging remains cloud-off.
- **Production (REAL):**
  - Preflight passed.
  - A verified pre-migration export was taken (git-ignored `backups/`, SHA-256 recorded).
  - Migration 0005 applied (additive).
  - Owner data identical before and after: 2 favourites, 7 settings, 2 exercise references, 1 sign-in session, rev 11,
    epoch 1; `learning_sessions` empty.
  - Worker `algevia-personal-api-production` deployed; smoke 23/23 with `schema: 5` and the cloud on.
- **Separation:** staging and production use different D1 databases, Worker names, OAuth Apps and app origins
  (production: `https://hussamaltalhi.github.io`; staging: the local preview origin). The app refuses data bound to
  another API origin.
- **Unchanged:** 51,000 exercises, dataset 2.1.0, the corpus files and verified solutions (no engine or data file
  changed).
- **Pages deploy and live check:** recorded with the next change; see the final report of this release.

## 2026-12-10 — Cloud layer deployed to production (D-61; owner-authorised)

- **Merged into `main`:** the stack was up to date with `main` (PR #4 / R-019 included), so there were no conflicts.
  The PRs were merged in dependency order, each retargeted to `main`, with all checks green:
  - #1 `5d022a1`
  - #2 `64b4e39`
  - #3 `9ccbda8`
  - #5 `65bd340`
  - #6 `c905be6`

  The tree of `main` is identical to the tested `cl-005-operations` head.
- **Pages (REAL):** the deploy run for `c905be6` passed its full CI gate (SymPy corpus verification and step checks,
  Worker tests, web lint/unit/build/audit/E2E). Live smoke 15/15 without cloud code. After the repository variable
  `ALGEVIA_API_ORIGIN` was set, the workflow re-ran: smoke 15/15, and the CSP `connect-src` lists only the
  production Worker.
- **Production Worker and D1 (REAL, Free plan):**
  - D1 `algevia-personal` with migrations 0001–0004.
  - Worker `algevia-personal-api-production`: first `CLOUD_MODE` off (smoke 18/18), then on (smoke 23/23).
  - Four secrets: generated or piped, and the client secret typed by the owner at a hidden prompt; none displayed.
  - OAuth App "Algevia personal": one exact callback, wildcard off, Device Flow off, no scopes.
  - Staging is unchanged and `CLOUD_MODE` off.
- **Owner checks on production (REAL, desktop app's built-in Chromium):**
  - Owner GitHub sign-in, after the owner authorised the app.
  - Sync set-up with consent.
  - Two favourites and a setting reached production D1.
  - A simulated outage queued a change, and it was sent after reconnecting.
  - No token in LocalStorage, SessionStorage, IndexedDB or Cache Storage.
  - Sign-out revoked the session in D1, and the data was kept.
  - Production Worker today: 39 requests, 0 errors, max CPU 7.5 ms.
- **Unchanged:** 51,000 exercises, 220 chunks, dataset 2.1.0, 15 categories; anonymous practice works without signing
  in.
- **Owner-waived (D-61), not run:**
  - the second-account `not_owner` test;
  - physical iPhone/iPad acceptance;
  - extra backup and operations work;
  - weekly CPU monitoring;
  - further benchmarking.
- **Next:** feedback-driven use. Nothing else is started.

## 2026-12-10 — CL-005 benchmark cleanup (D-60, owner-authorised; staging only)

- **Backup first (REAL):** staging D1 export (2.16 MB), SHA-256 verified, isolated restore PASSED. The cleanup SQL
  was rehearsed on a local copy: 0 synthetic rows left, integrity ok, 0 foreign-key violations.
- **Staging D1 (REAL):**
  - Deleted 5,122 synthetic favourites, 5,122 exercise references, 9 benchmark sessions and 16 benchmark hand-off
    rows. Each was identified by two markers, or by the exact hashes recorded when it was seeded.
  - Restored the 2 genuine settings the benchmark had overwritten.
  - Set `horizon_rev` to 5597 so devices re-snapshot.
  - Kept: 4 favourites, 4 references, 7 preferences, 3 owner sessions, 2 hand-offs, `meta` and migrations.
  - `quick_check` ok, `foreign_key_check` empty.
- **Workers (REAL):** `algevia-cpu-bench-staging` and `algevia-cpu-probe-staging` were deleted; the account lists
  only `algevia-personal-api-staging` (unchanged, `CLOUD_MODE` off, smoke test 18/18).
- **Unchanged:** production smoke 15/15; corpus 51,000, 220 chunks, dataset 2.1.0; `main` unchanged.
- **Not verified:** the in-app browser's reaction to the new pruning point (staging stays cloud-off), which is covered
  by the CL-004 tests.
- Evidence: `docs/cloud/CL-005_CPU_OPTIMIZATION_REPORT.md` §10–§11; benchmark data in the git-ignored
  `reports/local/cl005-cpu-d59/`.

## 2026-12-10 — CL-005 Worker CPU optimisation (D-59, branch `cl-005-operations`; staging only, production untouched)

- **Measured first (Cloudflare analytics, per-second attribution, a temporary benchmark Worker running the real code
  with synthetic keys on the staging D1, a primitive probe Worker):** D1 round trips and statement counts dominate
  CPU; the per-request config decode defeated the `CryptoKey` caches; a 100-mutation push used 11.2–16.9 ms.
- **Changed:** config once per isolate; owner check inside the sync routes' first batch (401 still outranks
  validation errors); set-based push (2 D1 queries); fewer round trips for session creation and refresh; push cap 50
  (server and app). Worker tests 104/104 (new: 401-before-400 for revoked/old-epoch tokens, consecutive revs in
  mutation order, no table scan in the set-based statements, cap 50).
- **Result (like-for-like workload):** p50/p95/p99/max 2.1/5.3/8.4/10.6 ms before → 1.3/3.8/6.5/6.9 and
  1.7/4.5/6.0/6.2 ms after (two runs, 229 requests); cold isolates ≤ 8.3 ms (30 samples); 0 errors, 0 `exceededCpu`.
- **Staging acceptance repeated (REAL):** smoke 23/23 on, 18/18 off afterwards; real owner GitHub sign-in (callback
  3.2–5.4 ms CPU); a setting synced to D1; simulated outage → queued → sent; sign-out revoked the session; protocol
  check 26/26 (hand-off once, PKCE, duplicate, superseded, tombstone, 51 → 413, epoch change, forged token, CORS,
  rotation, replay revocation, logout); backup export + verify + isolated restore PASSED. Production smoke 15/15;
  corpus 51,000 / 220 chunks unchanged.
- **Gate:** see the commit; one run found lint/format failing on the local `dist-staging/` build output (now ignored
  like `dist-cloud/`) and the design-schema test still validating 100 mutations (fixed).
- **Not verified:** `not_owner` with a second GitHub account; the installed iPhone/iPad web app; a physical device.
- Report: `docs/cloud/CL-005_CPU_OPTIMIZATION_REPORT.md`.

## 2026-12-09 — CL-005 staging activated (D-58, branch `cl-005-operations`; staging only, production untouched)

- **Provisioned (owner's Cloudflare account, Free plan behaviour, no payment method):** scoped Wrangler OAuth sign-in
  (`account:read user:read workers_scripts:write d1:write`), `workers.dev` subdomain `algevia`, D1
  `algevia-personal-staging` (migrations 0001–0004 verified: 7 tables, 2 indexes, `quick_check` ok), Worker
  `algevia-personal-api-staging`, four secrets (values never displayed), GitHub OAuth App "Algevia Staging" (no
  scopes, one exact callback). Smoke test against the real Worker: `--mode off` 18/18, `--mode on` 23/23, back to
  off 18/18.
- **Real acceptance tests** (local build at `http://127.0.0.1:4174` against the deployed Worker; in-app browser in
  Arabic + the owner's Chrome in English as two independent contexts): owner sign-in, preview/consent, sync both ways,
  same-key conflict (later write wins), tombstones, no duplicates, re-sign-in after a real reload with the queue kept
  and replayed once, sign-out revokes exactly that session, forced expiry refuses a still-valid access token, 401 for
  missing/forged tokens, forged OAuth state refused, CORS only for the staging origin and never with credentials,
  nothing token-like in any browser storage, no Worker response cached — all PASS. Offline: **simulated** in the page
  (2 changes queued, replayed after reconnection). **Not run:** `not_owner` with a second GitHub account; installed
  iPhone/iPad web app (no device).
- **Backup (real):** `d1 export --remote` → manifest → verify → `restore-local` into an isolated database → RESTORE
  CHECK PASSED; remote staging not modified; Time Travel `info` only.
- **Usage today:** 104 Worker requests, 0 errors; D1 555 rows read / 139 written; 94.2 kB; cost USD 0. **Condition:**
  deployed CPU p99 11.5 ms, max 15.1 ms (Free limit 10 ms, not rejected) during sign-ins and first syncs.
- **Fixed:** preflight placeholder scope (`b554c70`); `verify-worker.mjs` reports an unreachable Worker; `dist-staging/`
  git-ignored. **Incident:** one client secret was shown by an echoing prompt; it was revoked on GitHub and replaced.
- **Production unchanged:** live smoke test PASS, CSP `connect-src 'self' blob:`; corpus 51,000, data tree `9558ff9`
  identical to `main`. Report: `docs/cloud/CL-005_STAGING_REPORT.md`.

## 2026-12-09 — CL-004 security closure (D-56) and CL-005 local preparation (D-57) (branches `cl-004-offline-sync` and `cl-005-operations`, local only, nothing provisioned or deployed)

- **Credential storage (owner: "Move them out"):** sessions are memory-only in the signing-in tab; other tabs borrow
  access tokens over `BroadcastChannel('algevia-cloud-session')`; IndexedDB v3 deletes the CL-003 `auth` store
  (`purgeLegacyCredentials()` on load); migration `0004_memory_sessions.sql` (no `key_jwk`, `prev_refresh_hash`); the
  custom ECDSA refresh signature is removed; 4 h idle / 12 h absolute; `SCHEMA_VERSION` 4. Assessment:
  `docs/cloud/AUTHENTICATION.md` §8.
- **Found and fixed by the E2E run:** a sign-in arriving while a sync cycle ran left the queue waiting for the next
  timer — `runSync` now schedules one more cycle; two test expectations assumed sign-in creates no database (sync
  opens it) and one reused an unchanged setting value.
- **CL-005 tooling:** `deploy/wrangler.deploy.example.jsonc` (staging + production, placeholders, hygiene-checked;
  filled copy git-ignored), `scripts/preflight.mjs`, `new-key.mjs`, `verify-worker.mjs` (read-only smoke test),
  `backup.mjs` (manifest/verify/restore-local), `jsonc.mjs`; loopback app origin for staging; D1 daily-limit errors →
  503 with `Retry-After` to 00:00 UTC; Pages workflow passes the repository variable `ALGEVIA_API_ORIGIN` (unset).
- **Backup drill (run, synthetic data, isolated local D1 via the real Wrangler CLI):** export → SHA-256 manifest →
  verify → restore with identical content digests; accidental deletion recovered (25 favourites); bit flip,
  truncation, missing and tampered manifests, newer schema refused. D1 refuses `PRAGMA integrity_check`
  (`SQLITE_AUTH`); the tool uses `quick_check`. Evidence: `reports/local/latest/data/backup-drill.json`.
- **Limits re-verified from Cloudflare docs (2026-12-09):** unchanged; the Workers daily request limit is per account.
- **Full gate (`affected-checks.mjs --full --run`):** typecheck, lint, format, unit 319/319, inventory, schema (240
  files, 51,000 records), SymPy 51,000, worked steps 406,094 (0 failures), pytest 20, build, audit, licences, E2E
  52/52, cloud E2E **31/31** (15 sign-in + 16 sync), Worker typecheck/format/**100 tests in 9 files**/hygiene/licences
  — all PASS. First run: `skills` failed (two skill paths not repository-relative, fixed; lint then PASSED 10
  skills) and `clean-tree` flagged four docs edited by hand during the run (not by a check).
- **Corpus:** `app/frontend/public/data` tree `9558ff9` identical to `main`; not regenerated.
- **Not done (by instruction):** any Cloudflare resource, deployment, remote D1, OAuth App, real credential, merge,
  CL-006. Owner steps: `docs/cloud/CL-005_RELEASE_GUIDE.md`.

## 2026-12-09 — CL-004: offline-first sync of favourites and settings (branch `cl-004-offline-sync`, local only, nothing provisioned or deployed; D-55)

- **Authorised by the owner 2026-12-09.** Baseline: CL-003 head `e434d47` after reconciling the stack with `main`
  (R-019 release `48b2c46`) by plain merges — CL-001 `ea98291`, CL-002 `9c3d017`, CL-003 `e434d47`, pushed without
  force. CI on the three heads (checked 2026-12-09 through the public API): all green except the **pull-request** run
  of CL-003 (`48344907477`), whose Worker job failed in `auth.test.ts` "rejects … tokens" (a token accepted, 200)
  while the push run of the same commit passed.
- **CL-003 blocker found and fixed:** the test altered the *last* base64url character of the 32-byte HMAC; that
  character carries two padding bits, so for one ending in A–D the "altered" signature decoded to the same bytes
  (1 run in 16 failed). `hmacVerify` now accepts only the canonical encoding (re-encodes and compares); the test alters
  a data character and asserts a non-canonical variant is refused — both deterministic (auth suite 12 consecutive runs
  27/27). Committed alone as `9ebabc9`, checked on the CL-003 tree by itself (Worker check 69/69, typecheck, format,
  hygiene, licences) and fast-forwarded onto `cl-003-owner-signin` (pushed, no force). The token-shape test also
  allows 1 s between workerd's clock and the test process (it failed by 3 ms under load).
- **Worker:** migration `0003_personal_core.sql` (`exercise_refs`, `favorites`, `preferences`, exactly the design SQL);
  `src/sync.ts` (push: one read batch, decisions in memory, one write batch, one read batch for applied/superseded;
  change feed: one batch of per-table rev queries; `snapshot=1`; `410` below the horizon; `epoch: 0` first contact),
  `src/entities.ts` (14 setting keys with `sanitizeSettings`' value rules, 4 KB); `SCHEMA_VERSION` 3.
- **Browser:** IndexedDB `algevia-personal` v2 (`records`, `outbox`, `attention`, `meta`; the CL-003 `auth` store
  kept), `src/cloud/{idb,local,sync,service,resolve,protocol,ulid}.ts`, `ui/pages/SyncPanel.tsx` (81 new strings in
  each language). Loaded only in a build with `ALGEVIA_API_ORIGIN` and only after the owner turns the cloud on.
- **Worker tests (run, local workerd + local D1, fake GitHub): 88/88 in 7 files** — new `sync.test.ts` 19 (revs, both
  entities, epoch 0 and old epoch, replay, last-writer-wins both orders and on equal time, delete vs late upsert,
  unknown tombstone, two mutations of one record, future/too-old/invalid-value rejections, Arabic/English font keys
  independent, SQL-shaped strings verbatim, 400/413, 100-mutation push, five kinds of bad token → 401, read-only mode,
  paging, tombstones, snapshot, 410, strict query, two devices converge).
- **Cloud E2E (run, Edge, configured build): 28/28** — CL-003 sign-in 12 (mock Worker) and **CL-004 sync 16 against
  the real Worker on an in-memory local D1** (`tests/cloud/real-worker.ts`; fake GitHub, any request to the real GitHub
  fails the test): migration with preview, export, consent, LocalStorage byte-identical, references only, no
  duplicates on repeat; two browsers converge after offline edits; offline edit survives a reload; lost responses
  replayed as duplicates; partial rejection + "Send again"; interrupted 250-change pull resumes; revoked session →
  "Sign in to sync" with the queue kept, 401 for unauthorised calls; quota exhaustion; cloud off/on keeps the queue;
  mass-removal confirmation; no API response in Cache Storage; server restore (epoch); v1 → v2 upgrade keeps the
  CL-003 entry; Arabic 360/1366 px and English 390/1366 px without sideways scroll. Unit: 319/319 (new: 9 protocol).
- **Found and fixed during testing:** (1) "keep the account's settings" sent this device's settings with
  `changed_at = 1`, so a second device could win the tie by device id — now held back until the first complete pull
  (D-55); (2) the card could say "synced" before the first cycle and "0 changes waiting" after a pull — `synced` is now
  set only by a completed cycle; (3) "Sync now" was disabled while the session was held but the server unreachable;
  (4) the CL-003 offline E2E assumed the service worker already controlled the page after the sign-in redirect — it
  now waits for control (a timing race exposed by CL-004's start-up work, not a behaviour change).
- **Debugging note:** in the first runs of the new spec the harness did not yet intercept GitHub's authorize redirect,
  so the test browser loaded the public `github.com/login` page (no credentials entered; only the synthetic client id
  in the URL). The harness now completes the fake approval inside the API route and blocks `github.com`.
- **Full gate (`affected-checks.mjs --full --run`, final tree): PASS all 21** — typecheck, lint, format, unit
  319/319, inventory, schema (240 files), SymPy 51,000/51,000, steps 406,094/0 failures, pytest 20/20, build, audit,
  licences (49 runtime + 248 dev, 0 flagged), E2E 52/52, `ecloud` 28/28 + configured-build audit, Worker typecheck,
  format, tests 88/88, hygiene, licences, skills lint, clean tree. (An earlier gate run made while the docs were being
  edited flagged `clean-tree`, two skill paths and the 3 ms clock assertion — all fixed before this run.) Corpus inventory (run): 15 categories,
  51,000/51,000 records, 220 chunks, 0 checksum mismatches, 0 duplicates, 0 non-integer answers;
  `app/frontend/public/data` tree `9558ff9` equals `main`.
- **CI (GitHub Actions):** CL-003 fix `9ebabc9` green (push and pull-request runs). The first CL-004 runs (`cdcbf60`)
  failed only the cloud E2E step: 12 sign-in tests passed, the 16 sync tests could not start because the Web job did not
  install `cloud/worker`'s dependencies (Miniflare, esbuild); the job now runs `npm ci` there first (`ci.yml`).
- **Not tested (CL-005):** a deployed Worker, a real OAuth App, a real iOS device, an outbox of 2,000 favourites.
  No new dependency in either package.

## 2026-12-09 — CL-003: owner sign-in with GitHub OAuth (branch `cl-003-owner-signin`, local only, nothing registered or deployed; D-54)

- **Baseline:** built on the validated CL-002 head `6208e45` (draft PR #2, CI green: push 48287989138, pull request
  48288004537), on CL-001 `fca51c6` (draft PR #1). No GitHub OAuth App, Cloudflare resource, secret or deployment was
  created or used. GitHub's OAuth web-flow and token-revocation documentation was re-checked on 2026-12-09.
- **Worker:** migration `0002_auth.sql`; `src/signin.ts` (start, callback, hand-off, refresh, logout, sessions),
  `auth.ts` (access token + per-request session/epoch check), `github.ts` (exchange, `/user`, revoke; 8 s timeouts,
  no redirects), `crypto.ts`; fail-closed configuration (503); `npm run dev` creates a git-ignored `.dev.vars` with
  synthetic values. Sign-in and refresh read only `meta.epoch` (1 row).
- **Browser:** `ALGEVIA_API_ORIGIN` build variable (validated; one extra CSP origin), `src/cloud/` and the Settings card
  only in such a build; access token in memory, refresh token + non-extractable P-256 key in IndexedDB, Web Locks
  refresh; statuses signed in / offline / server unavailable / expired / signed out; all messages in Arabic and
  English. A forged or stale `#/settings?login=` link is refused before any storage is touched.
- **Worker tests (run, local workerd + local D1, fake GitHub through Miniflare's outbound service, synthetic ids and
  random keys): 69/69 in 6 files** — auth 27 (start; callback for owner, non-owner, missing/forged/foreign/replayed
  state, cancelled, six provider failures; hand-off shape, wrong verifier burns the code, used/expired/unknown/raced
  codes, strict input, 413, 415; forged, expired, wrong-epoch and spoofed-header access; refresh rotation, reuse
  revokes, race, unsigned/wrong-key/stale signatures, idle and absolute limits; logout and session revocation;
  CORS/CSRF; no token or secret in logs or error bodies), API 12, validation 12, D1 8, migrations 4, design schema 6
  (new: the documented 0001/0002 SQL equals the migrations).
- **Cloud E2E (run, Edge, build with `ALGEVIA_API_ORIGIN=https://api.algevia.test`, strict mock Worker that verifies
  PKCE, the public key and every refresh signature): 12/12, three consecutive runs** — configured CSP and anonymous
  practice with no API request; owner sign-in (URL cleaned, access token in no storage, private key
  non-extractable, verifier removed) and sign-out; not-owner/cancelled/provider messages in English and Arabic RTL;
  forged link (no flag, no database); forged code while signed in (session kept); revoked session → "expired";
  server 503 → "unavailable", session kept; offline and back online (no request while offline, revocation noticed on
  reconnect); two tabs refreshing at once (refresh token used once); 360 px Arabic card inside the screen; turning
  off deletes the database. Unit: 310/310 (new: 12 origin-validation cases).
- **Full gate (`affected-checks.mjs --full --run`):** PASS typecheck, lint, format, unit 310/310, inventory (51,000
  records, checksums match, 0 duplicates), schema (240 files), SymPy 51,000/51,000, steps 406,094/0 failures, pytest
  20/20, build, audit, licences, `ecloud` (12/12 + audit of the configured build), all five Worker checks, skills,
  clean tree. **E2E 50/51 in that run:** R-017 timed out after 28 min because Windows was in Modern Standby from
  15:29 to 17:17 (Kernel-Power 506/507) while the suite ran; re-run with the machine kept awake: **51/51 (5.4 min)**,
  audit passed, tree unchanged.
- **Found and fixed during testing:** the error message after a redirect could be lost when React discarded a render
  (now cleared only after mount); server errors were shown as "offline"; a forged code link turned cloud on.
  **Recorded, not fixed (pre-existing, outside CL-003):** in Arabic at 360 px the Settings offline-datasets list
  overflows the screen by 25 px (each "Make available offline" button starts at −25 px); the cloud card itself fits.
- **Not tested (needs CL-005):** a real OAuth App and GitHub sign-in, a deployed Worker, Pages ↔ workers.dev cookies,
  the installed iPhone/iPad web app. No new dependency in either package.
- **Corpus untouched:** `app/frontend/public/data` tree `9558ff9` equals `main`; no engine, core or build-script change.

## 2026-12-09 — CL-002: local Worker and D1 foundation (branch `cl-002-local-worker`, local only, nothing deployed; D-53)

- **Baseline:** built on the CL-001 head `fca51c6` (draft PR #1, CI green: runs 48270444866 and 48270430973). No
  Cloudflare account, remote database, secret or deployment was used or created.
- **Package `cloud/worker/`** (own lockfile, development tools only, versions in D-53): `wrangler.jsonc` local-only
  (`CLOUD_MODE` "off"), migration `0001_foundation.sql` (`meta` counters with integer, non-negative checks), router
  with exact-origin CORS and security headers, `GET /v1/health`, strict validation of the push body, the change-feed
  query and exercise references, and default-deny for every private route (401 before any body is read or D1 is
  touched; owner sign-in is CL-003). `npm run deploy` refuses to run.
- **Worker tests (run, local workerd + in-memory local D1, synthetic data): 41/41 in 5 files** — validation 12, API 12
  (health; CORS incl. forged and look-alike origins; preflight; 404/405; 401 on every private route for 9 header
  variants; auth before body limits; no D1 write; logs free of tokens and bodies; modes off/read-only; invalid
  configuration → 503; missing migration → 503), D1 8 (CHECK constraints, batch rollback, after-restore counters,
  SQL-injection strings stored verbatim and tables intact, damaged `meta`), migrations 4 (real
  `wrangler d1 migrations apply --local`, second run "No migrations to apply", identical schema in two fresh
  databases and the harness, forward-only numbering), design schema 5 (all 13 tables of `DATABASE_DESIGN.md` §5,
  foreign keys enforced, `json_valid`).
- **Measured** (local D1, synthetic; `reports/local/latest/data/worker-measurements.json`): attempt mutation 6 rows
  written / 5 read with a new exercise reference, 4 / 5 with an existing one; 174 bytes per attempt, 309 with a new
  reference; 300-statement batch 40/40 succeeded (local median 14 ms, max 26 ms); empty change-feed probe 9 rows read,
  page of 200 → 208; validation of a 41 KB, 100-mutation body 0.38 ms median, 2.2 ms p99. Capacity tables updated.
- **`wrangler dev --local`** (run): `/v1/health` → `{"ok":true,"api":1,"schema":1,"mode":"on"}`; push without a token →
  401 with ACAO for the app origin, `no-store` and the CSP header; processes stopped afterwards. `npm run db:reset` applies 0001.
- **Hygiene and licences (run):** no `.dev.vars`, `.wrangler/`, database file, export or secret-shaped string tracked;
  `wrangler.jsonc` local-only (a planted `account_id` + `workers_dev: true` fails the check). 125 packages: MIT 102,
  Apache-2.0 7, MIT OR Apache-2.0 5, ISC 3, BSD-3 2, BSD-2 2, MPL-2.0 2, CC0 1, plus the reviewed `@img/sharp` LGPL
  exception (D-53).
- **Default-off guard:** new E2E `app.spec.ts` "cloud features are off by default" (CSP unchanged, no IndexedDB
  database, no cross-origin request after practice, generation, settings and reload) — passed (Edge).
- **CI and gate:** job `worker` in `ci.yml` (no credentials); gate checks `wtypecheck`, `wformat`, `wtest`,
  `whygiene`, `wlicenses` mapped to `cloud/worker`, `.gitignore`, workflows and `DATABASE_DESIGN.md`.
- **Full gate (`affected-checks.mjs --full --run`, local):** PASS typecheck, lint, format, unit 298/298, inventory
  (51,000 records, every chunk SHA-256 matches its manifest, 0 duplicates, 0 non-integer answers), schema (240 files),
  SymPy 51,000/51,000, steps 406,094/0 failures, pytest 20/20, build, audit, licences, all five Worker checks, skill
  lint, clean tree. **E2E 50/51: R-017 "matrix-equality questions fit 360 and 390 px phones" fails locally**
  (Arabic C14-L5 at 360 px and C14-L4 at 390 px scroll by 12–41 px). The app source, configuration, lockfile and that
  test are byte-identical to `main`/`fca51c6`; local Edge updated to 158.0.4370.61 on 2026-12-05, after the test last
  passed locally. The first gate run also flagged the new Worker README's formatting (fixed, re-run passed).
- **CL-002 closure — the R-017 failure (investigated 2026-12-09):** CI passed it in both runs on `5747251` (push
  48280522356, pull request 48280949550; Chromium). Locally on Edge 158.0.4370.61 it then passed every time: full
  suite **51/51**; the test alone 6/6; 3/3 with all 12 CPU cores saturated; and a diagnostic sweep at 1×, 4×, 8× and
  16× CPU throttling (Chrome DevTools Protocol) over the failing cases left 0 formulas overflowing in 12/12 sweeps.
  Baseline: `main` (`b952ca2`) built in a separate worktree passed 3/3, and its `dist/` is **byte-identical** to this
  branch's (584 files, SHA-256). Classification: an **intermittent test-environment failure** (two failures within
  ~10 minutes right after the full gate, not reproducible since), not an application regression — the shipped files
  cannot differ — and not a reproducible baseline defect. No application code changed and the test was not
  weakened; its failure message now also reports each overflowing formula's `--fit` value ("unfitted" = never
  measured near the screen), so a recurrence shows whether fitting was skipped or fell short. Local Chromium could not
  be used (Playwright wants headless shell 1255; 1243 is installed and downloads are blocked by policy).
- **Corpus untouched:** `app/frontend/public/data` tree `9558ff9` and `app/frontend/src` tree `342166b` equal `main`.

## 2026-12-09 — CL-001: cloud architecture, readiness and skills (branch `cl-001-architecture-readiness`, documentation only; D-48…D-51)

- **Baseline:** `main` = `b952ca2`; draft PR #1 (O-09 and CL-001…CL-010 in the roadmap) open, mergeable, CI green on
  `438eabb` (runs 48260461249, 48260514292). This branch builds on it.
- **Checked against official documentation on 2026-12-09** (URLs in `docs/cloud/CL-001_READINESS_REPORT.md` §3): Workers
  Free 100,000 requests/day (Error 1027, reset 00:00 UTC), 10 ms CPU; D1 Free 500 MB per database, 5 GB per account,
  5 M rows read and 100 k rows written per day, Time Travel 7 days, no billing on the Free plan; Access needs a zone and
  cookies; `github.io` and `workers.dev` are Public Suffix List entries; GitHub OAuth supports PKCE S256.
- **Designed** (`docs/cloud/`, 10 files): default-off Worker + D1 for private records only; GitHub OAuth owner check
  + bearer sessions (no cookies on API calls); 15-table schema rolled out by phase, corpus referenced by id +
  fingerprint + version, never copied; IndexedDB outbox sync with idempotent mutations, tombstones, explicit migration of
  favourites/settings; security, backup/restore/disable and capacity (storage per database is the only limit reached:
  ≈ 3.3 years at 1,000 attempts/day — estimate).
- **Skills:** new `algevia-cloud`, `algevia-d1`, `algevia-sync`; `offline-architecture` reconciled with O-09;
  `regression-gate` maps `app/frontend/src/cloud/`.
- **Gate** (`--full --run`): all 15 rows PASS — unit 298/298, inventory 51,000/0 violations, SymPy 51,000/0 failed,
  steps 406,094/0, pytest 20, E2E 50/50, skills 10/0, clean tree. No file under `app/` changed. Nothing provisioned.
- **Final review (same day, D-52):** an independent reviewer that had not seen the design reasoning found 20 defects
  (5 high: two sync data-loss paths, a `410` loop, restore divergence, a false claim that the token is readable only by
  the cloud module). All 20 resolved in the documents and skills; two D1 limits re-read on the official page (a
  `batch()` counts as one query; at most 5 `SELECT` terms per compound statement). Schema now 13 tables, ≈ 6 rows
  written per attempt; storage per database reached after ≈ 4 years at 1,000 attempts/day (estimate). Corpus
  (`app/frontend/public/data`) and `app/frontend/src` tree hashes identical to `main`. Validation: readiness report §6.

## 2026-12-04 — AUD-028: brand assets (branch `aud-028-brand-assets`, released 2026-12-04: merge `b952ca2`, deploy run 47379274153, live smoke 15/15; D-47)

- **Before:** one 282-byte SVG icon; no PNG or maskable icon, no Apple touch icon, no link-preview image.
- **Made** from that mark only (`scripts/build-brand-assets.ts`, rendered in Edge, fonts embedded from Fontsource):
  `icon-192.png` 3.5 KB, `icon-512.png` 13.8 KB, `icon-maskable-192.png` 2.3 KB, `icon-maskable-512.png` 8.8 KB
  (mark at 88 %: at full size the tip of the "+" reached 41 % of the size from the centre, past the 40 % safe circle),
  `apple-touch-icon.png` 2.4 KB, `og-image.png` 44.5 KB. Two runs gave files of identical size. All six inspected.
- **Wired:** manifest icons (SVG first, then 192/512 any and maskable); `apple-touch-icon`, Open Graph and Twitter tags
  in `index.html`; absolute preview URLs on the Pages build (`ALGEVIA_SITE_URL`) — checked: Pages-style build gives
  `og:image https://hussamaltalhi.github.io/Algevia/og-image.png`, a local build `./og-image.png`, a non-https value
  stops the build; artifact audit allows exactly these six PNG names; deployment check: every manifest icon, the touch
  icon and the preview image load as images, and on the live site og:image is absolute (local preview: 15/15).
- **Installability** (Edge, DevTools protocol): manifest errors 0; installability errors 0 in a normal profile (only
  "in-incognito" in the test browser's private session). Windows and Android browsers based on Chromium use these icons;
  iOS uses the touch icon — not tested on a device. How a social site shows the preview is not tested either.
- **Tests:** unit (3): every manifest PNG exists with its declared size, 192/512 for both purposes, touch icon 180 and
  preview 1200 × 630 linked, the audit allows exactly these PNGs.
- **Gate** (`affected-checks.mjs --run`): typecheck, lint, format, unit (Vitest 298/298 full run), build, public audit,
  licences, E2E (50), skill and workflow lint 7/7, clean-tree — PASS. Not run (not affected): SymPy, steps, schema.

## 2026-12-09 — R-019: the Settings offline-datasets list fits phones (released 2026-12-09: PR #4, merge `48b2c46`, deploy run 48337428340, live smoke 15/15)

- **Found** while testing CL-003 at 360 px, then measured on this branch's `main` build (Edge, 280–1280 px, ar/en):
  the list's single grid column took the width of its widest row, so rows never shrank. Page sideways scroll: Arabic
  +105/+65/+25 px at 280/320/360; English +238/+198/+158/+128 px at 280/320/360/390. In the two-column layout
  English names were squeezed to 14 px (768) and 30 px (1024).
- **Change** (`SettingsPage.tsx` only): `grid-cols-1` (`minmax(0, 1fr)`); each row is two groups — id + name
  (at least 9rem) and status + buttons (aligned to the row's end) — that sit side by side when they fit and wrap
  otherwise.
- **Result (measured, before/after in `reports/data/r019-settings-widths.json`):** 40 cases — Arabic and English,
  light and dark, 280, 320, 360, 390, 768, 1024, 1280, 1366, 1440 and 1920 px. After: 0 px sideways scroll and no
  row element past the screen in all 40; narrowest name 105 px (was 14). Unchanged (identical measurements): 20/40 —
  every width from 1280 px in both languages and Arabic 768–1024 px. Changed: the 16 defective cases, English 768 and
  1024 px (status and buttons now wrap below a readable name) and Arabic 390 px (rows spilled into the page margin —
  the first button started 5 px from the screen edge, now 29 px; still one line, names 105 px instead of 129).
  Theme does not change any measurement. Screenshots (ar 360, en 280, en 768) inspected; local only.
- **Test:** E2E "offline-datasets list fits phones and keeps names readable (R-019)" — fails on `main` with the 16
  problems above, passes on the fix.
- **Gate** (`affected-checks.mjs --run`): typecheck, unit 298/298, build, E2E **51/51**, clean-tree — PASS. Lint and
  format failed only on a git-ignored-elsewhere local build folder (`dist-cloud/`, left from the CL-003 branch);
  re-run on the project files: ESLint 0 problems, Prettier all formatted. Not affected: SymPy, steps, schema, audit.
- **Corpus unchanged:** `app/frontend/public/data` tree `9558ff9` equals `main`; inventory 51,000/51,000 stored,
  0 checksum mismatches, 0 duplicates, 0 non-integer answers. The PR changes six files, none of them data.
- **CI on `966d3a0`:** push 48331372256 and pull request 48331544824 — success (web: lint, format, typecheck, unit,
  schemas, build, audit, licences, E2E incl. the new test on Chromium; mathematics: SymPy on the full corpus).
- **Release (verified 2026-12-09 during CL-004 reconciliation):** `main` = `48b2c460` (merge of PR #4); GitHub Pages deploy
  run 48337428340 — success on that commit; `verify-deployment.mjs` against the live site re-run: 15/15 checks
  passed (corpus 51,000, chunk checksums verified).

## 2026-12-04 — R-018: practice controls fit a 280 px phone (released 2026-12-04: merge `e6f034f`, deploy run 47254451932, live smoke 14/14)

- **Found** with a scan of every element against the screen edge (pages math, mixed, sudoku, crosswords, workbook,
  settings, typography, favorites, dashboard; 280–390 px; ar/en): nothing overflows until a batch is loaded; then two
  controls do — the filter text input (no width set: 20 characters, 311 px in Arabic) and the "Display" select on the
  same line as its label (227 px, its longest option). Page sideways scroll: Arabic +3 px at 320, +23 at 300, +43 at
  280; English +12 at 300, +32 at 280.
- **Change** (`Practice.tsx`): both fields and controls may shrink to the screen (`min-w-0 max-w-full`); the Display
  label wraps above its select when the line is too narrow.
- **Result:** 0 px sideways scroll and no control past the screen edge at 280, 300, 320 and 360 px, ar and en, #/math
  and #/mixed. At 390, 768 and 1366 px every measured position and size (Display select and label, an input, the
  list's top) is identical to `main`. Screenshots at 280 px inspected (ar and en). (A first look at screenshots showed
  clipped content: they had been overwritten by the comparison run on `main`; retaken on the fix.)
- **Test:** E2E "practice controls fit a small phone …" — page width and no control past the edge; fails on `main`
  with the 10 overflows listed above (the page-width part; the edge check was added after).
- **Gate** (`affected-checks.mjs --run`): typecheck, lint, format, unit (Vitest 295/295), build, E2E 50/50, clean-tree —
  PASS. Not run (not affected): SymPy, steps, schema, audit, licences.

## 2026-12-04 — R-017: wide matrix-equality formulas fit a phone (released 2026-12-04: merge `502f6c2`, deploy run 47247862517, live smoke 14/14; owner decision D-46)

- **Measured first** (C14, 50 questions per level, answers hidden): L3 fits; at 360 px L4 29/50 and L5 33/50 scrolled
  (up to 87 / 113 px), at 390 px 19/50 and 22/50 (57 / 79 px). Options prototyped with CSS: no number column (+40 px)
  halved them (L5 at 360: 19/50, up to 73 px); tighter matrix columns barely helped (33 → 32); both: 17/50, 62 px.
  Full fit needed ≥ 0.81 scale; the owner chose "fold + shrink to fit".
- **Change:** below 768 px the number and selection box sit at the start of the id line (CSS only; cell order unchanged);
  a formula still too wide is drawn at `--fit` of its size, ≥ 0.81 (`src/ui/mathFit.ts`).
- **Result:** C14 L4/L5 at 360 and 390 px, en and ar: 0/50 scroll (twice), 10–19 drawn smaller, smallest 0.815; formula
  width 322 px at 360 (was 282) and 352 at 390 (was 312). All 15 categories at L5, 360 px, answers and solutions open:
  0 formulas overflow (27 drawn smaller: 19 in C14, 4 in C06 ≥ 0.987, 4 in C08 ≥ 0.963). At 320 px the widest C14
  questions stop at 0.81 and scroll 24 px in their own box. 1440 px and 640 px: nothing drawn smaller.
- **Problems found and fixed on the way:** (1) formulas that already overflowed were not refitted when KaTeX fonts
  arrived or their content changed (an overflowing box keeps its width) — refit on `loadingdone` and on each content
  change; (2) the first attempt to skip rows the browser has not laid out used `checkVisibility`, then an
  IntersectionObserver (kept); (3) with observers on every formula at 1440 px, the evidence tool's ink probe reported
  3–4 "cut" formulas per run (`main`: 0 in two runs; observers disabled: 0 in two runs) although nothing changed
  on screen — observers now run only below 768 px: 0 in two runs. Pixel ink check of the 37 scaled C14 formulas at 360
  px: none cut.
- **Row estimate (R-013)** at 390 px after the fold, 50 rows, answers shown: page sums −17 % … +22 % (en C07 −17 %,
  ar C02 +22 %; before the fold −19 % … +18 %); Arabic and English rows now differ by up to 28 px and the estimate does
  not know the language, so it was not refitted. The R-013 E2E (page within 25 %) passes.
- **Evidence tool** (before = `main`, `reports/local/latest/visual-r017/`, not tracked): every metric identical except one
  ink "cut" in the before run that two later runs on `main` did not repeat (matrix equality is not among its cases).
- **Found, not fixed:** R-018 — at 320 px a form field in the practice controls overflows the page by 3 px (also on
  `main`).
- **Tests:** E2E (3 new): C14 L4/L5 at 360/390/1440 px, en and ar — no question scrolls, scale ≥ 0.81, something is
  scaled on phones and nothing on 1440; crossing 768 px without reload; the number in the id line on a phone, in its
  own column at 1440 (the fit test and the number-position test fail on `main`; the crossing test was not run there). The "genuinely wide formula" test now uses a 320 px phone (scale
  0.81 and still scrolling). Unit (4): `fitScale`.
- **Gate** (`affected-checks.mjs --run`): typecheck, lint, format, unit (Vitest 295/295 full run), build, E2E 49/49,
  clean-tree — PASS. Not run (not affected): SymPy, steps, schema, audit, licences.

## 2026-12-02 — AUD-030: denser compact batch rows (released 2026-12-04: merge `ed01f00`, deploy run 47236986382, live smoke 14/14; owner decision D-45)

- **Options measured first** (1366 × 900, compact, C04 L1, CSS prototypes): instruction once 74 px rows; plus a one-line
  id line 59 px; id and formula on one line — worse (the answer drops below). The controls above the list take 492 px,
  so no row change alone gives ≥ 8 rows on first load; the owner chose "rows only".
- **Result** (header-aware count, rows wholly visible below the sticky header):

  | 1366 × 900, compact, one-line equations | Before | After |
  |---|---|---|
  | Row height (en / ar) | 94 / 96 px | 59 / 61 px |
  | A screen of the list (en / ar) | 9 / 8 | 14 / 14 |
  | First load (en / ar) | 4 / 3 | 6 / 5 |

  Comfortable density unchanged (102 px rows, instruction on every row); mixed practice keeps per-row instructions.
- **Row estimate (R-013)**: compact one-line rows estimated 66 px for 59 real, 4×4 systems 120 for 118, at 390 px 180
  for 181 and 264 for 265 (before the correction the wide one-line estimate was 76, +29 %).
- **Evidence tool** (before = `main`, `reports/local/latest/visual-aud030/`, not tracked): every layout, clipping and
  font metric identical — formulas are laid out exactly as before. Screenshot of the compact batch inspected.
- **Tests:** E2E "compact batch rows …" — shared instruction once and no per-row instruction in compact, ≥ 12 one-line
  rows on a screen of the list in en and ar (14), comfortable keeps 50 per-row instructions, mixed practice keeps
  different per-row instructions (on `main`: fails — no shared instruction); 1 unit test for the estimate.
- **Gate** (`affected-checks.mjs --run`): typecheck, lint, format, unit (Vitest 291/291 full run), build, E2E 46/46,
  clean-tree — PASS. Not run (not affected): SymPy, steps, schema, audit, licences.

## 2026-12-02 — R-010: 4×4 systems fit a phone (released 2026-12-02: merge `813e6f1`, deploy run 46845894739, live smoke 14/14; D-44)

- **Cause:** a Gauss-Jordan / Gaussian question is one formula: the system, `\qquad`, its augmented matrix — about
  twice a phone's width, with no line-break opportunity between them, so 10 of 10 questions scrolled sideways by up to
  335 px at 360 px (305 at 390, 71 at 200 % zoom = 640 px).
- **Change:** top-level `\qquad`/`\quad` pieces render separately and wrap (`src/ui/mathSplit.ts`, D-44): the matrix goes
  below the system on a narrow line, side by side as before on a wide one (also matrix equations, whose pieces are
  `… = C,\qquad A = …,\quad B = …`). Systems of equations get the class `math-sys` (the only one KaTeX is trusted to
  add) and below 768 px their operator columns are 0.15em instead of 0.45em; wrapped inline pieces get 0.3em above and
  below. The exercise data is unchanged (9,000 questions split, 38,666 systems marked — counted by a unit test).
- **Measured** (all 15 categories, L5, answers and solutions open, en, 360/390/640 px): before, C07 and C08 questions
  10/10 overflowed (335/305/71 px), C02 questions 7/10 (18 px), C03 solutions 7/100 (30 px), C14 solutions 25/152
  (71 px); after, all of these 0. Left: C14 questions at 360/390 px (95/65 px, matrices with long expressions; R-017),
  one C06 question by 13 px and one C08 step by 6 px at 360 px — they scroll in their own box.
- **Evidence tool** (`tests/visual`, before = `main`, `reports/local/latest/visual-r010/`, not tracked): 23 metrics
  differ, all improvements — gauss-jordan L5 hidden width 343 → 0 px (360) and 313 → 0 (390) in both languages, 200 %
  zoom 71 → 0, single and detailed views at 360 px 1 and 10 → 0 overflowing; every other layout, clipping and font
  metric identical (desktop unchanged). Screenshots inspected: Arabic batch row and English single view at 360 px.
- **Row estimate (R-013)** checked at 390 px after the change (50 rows, answers shown): page sums within −19 % to +18 %
  of the real height, every C07/C08/C02/C03 row within ±20 %; C13 closed rows 50 % within ±20 %, as at 1440 px
  (not affected by this change). Not refitted.
- **Tests:** `math-split.test.ts` (9): splitting rules; every published formula keeps its text when split and every
  system is marked (38,666); the first exercise of every file renders in KaTeX with the class; other `\htmlClass`,
  `\href`, `\htmlStyle` stay refused. E2E (2): C07/C08 L5 questions at 360/390/640 px, ar and en, have no sideways
  scroll (on `main`: fails — every combination shown, 10 lines, scrolled, up to 335 px); system above matrix at 360 px and side by side at 1440 px, batch and
  single view. The "genuinely wide formula" test now uses C14.
- **Gate** (`affected-checks.mjs --run`): typecheck, lint, format, unit (Vitest 290/290 full run), build, E2E 45/45,
  clean-tree — PASS. Not run (not affected): SymPy, steps, schema, audit, licences.

## 2026-12-02 — R-016: Aref Ruqaa Ink in PDFs is printed with Aref Ruqaa outlines (released 2026-12-02: merge `c5ff7a7`, deploy run 46838102298, live smoke 14/14; owner decision D-43)

- Before: every Arabic word, letter and label in a PDF set in Aref Ruqaa Ink had empty outlines (unit test: all
  2,409 words invisible), so titles, clues and answer letters were blank; only Latin pieces showed.
- After: the PDF builder loads Aref Ruqaa for that choice (`pdfOutlineFont`); a note on the Workbook and Typography
  pages says PDFs print it in black. The Aref Ruqaa Ink PDF font file is no longer bundled with the workbook chunk.
- **Tests:** `pdf-fonts.test.ts` (17): Aref Ruqaa Ink's own outlines are empty for every word (the defect); the mapping;
  for each of the 15 choices every answer, answer letter, clue word and label has outlines in the font actually drawn.
  E2E: Arabic crossword PDF in Aref Ruqaa Ink (note shown only for that font; page numbers, metadata). Inspected the
  rendered E2E pages: title, headings, clues, answer letters and page labels visible.
- **Gate** (`affected-checks.mjs --run`): typecheck, lint, format, unit (Vitest 281/281 full run), build, E2E 43/43,
  clean-tree — PASS. Not run (not affected): SymPy, steps, schema, audit, licences.

## 2026-12-02 — R-014 / R-015: Arabic clue punctuation in PDFs; Aref Ruqaa Ink crash (released 2026-12-02: merge `9c9447a`, deploy run 46829257629, live smoke 14/14)

- **R-014.** A clue word with Arabic letters was drawn whole with the Arabic font. Those font files are Arabic-only
  subsets: none of the 15 has ")", ":", "." or digits, only Amiri has "(". So `(المحيط`, `العربي)`, `(البحر`, `(طريق`,
  `قال:` and `1187م` (6 words in 8 clues) printed boxes in every Arabic font. Words without Arabic letters such as
  `...)` were drawn left to right without mirroring. Each word on a right-to-left line is now split into runs
  (`visualRuns`, D-42): Arabic letters in the Arabic font, brackets, punctuation and digits in the Latin font, ordered and
  mirrored as a browser shows them. Visible change: Arabic clue numbers now read "1." from the right.
- **R-015** (found by the new test). fontkit threw "Cannot read properties of null (reading 'xCoordinate')" on Aref
  Ruqaa Ink's final "ج" (NULL mark anchor): 25 words, 34 of 817 Arabic clues, and the letter "ج" alone in every answer
  key that contains it — the PDF failed to build. A run-time guard skips such a subtable as HarfBuzz does.
- **R-016** (found while inspecting; fixed afterwards, see above): Aref Ruqaa Ink is a colour font (COLR/CPAL, the only
  one of the 15); fontkit returns empty outlines, so its Arabic letters are invisible in PDFs (titles, clues, answer
  letters). Pre-existing.
- **Tests:** `pdf-bidi.test.ts` (22): run order and mirroring; every word of every Arabic clue, heading and label has a
  glyph in the font that draws it in all 15 Arabic and 4 Latin fonts (regular and bold), and every English clue word in
  the Latin fonts; the old whole-word drawing gives missing glyphs for `العربي)`, `قال:`, `1187م` in all 15.
  `pdf-fontkit-fix.test.ts` (2): without the guard Aref Ruqaa Ink throws on "ج" and "الخليج" and no other font throws;
  with it nothing throws and every word that shaped before shapes identically (glyphs and positions) in all 15 fonts.
- **Inspected:** a level-2 Arabic crossword with the 11 clues that hold brackets, digits or Latin rendered with pdf.js in
  Noto Naskh Arabic, Aref Ruqaa and Aref Ruqaa Ink — brackets, `قال:`, `1187م`, `H2O`, `Fe`, `(2 - 6)` read correctly; the
  Aref Ruqaa Ink pages show R-016.
- **Gate** (`affected-checks.mjs --run`): typecheck, lint, format, unit (Vitest 264/264 full run), build, E2E 42/42,
  clean-tree — PASS. Not run (not affected): SymPy, steps, schema, audit, licences.

## 2026-12-02 — AUD-020: PDF workbooks — continuous page numbers, two crosswords per page, shortfalls shown (released 2026-12-02: merge `befdfa2`, deploy run 46825895226, live smoke 14/14)

- **Page numbers:** the appended answer key restarted at "Page 1" (it was built as a second PDF and merged). It is now
  drawn into the same document: 5 Sudoku at 4 per page + key → "Page 1, 2, 3". The merge also re-saved the file with
  pdf-lib's own Producer; combined and separate PDFs now both say "Algevia (pdf-lib, fontkit)".
- **Two crosswords per page:** 1 or 2 per page (2 is preselected when switching from a Sudoku layout of 4 or 6). A
  crossword takes a half page when its grid (cell ≥ 14 pt) and wrapped clues fit; otherwise it gets its own page.
  Level-1 English, 5 crosswords + key: 6 pages instead of 10. While here: on a full page whose clues overflow, the
  "Down" column now continues on the page "Across" continued on instead of being drawn over it.
- **Shortfalls:** the Workbook page shows "Only n of m unique puzzles …" when fewer were produced, and an error
  instead of an empty PDF. Probe (Node, 3 seeds each): 6×6 level 5 reached 300/300 and 4×4 levels 1–2 300/300, so
  the notice cannot be triggered from the interface with today's generators; it has no E2E test.
- **Tests:** E2E renders every page's footer and requires all to differ, plus Producer/Creator, on the Sudoku and both
  Arabic crossword PDFs (against the old builder 2 failed — the key page's footer equalled page 1's); new E2E
  "crossword PDF two per page with appended key" (6 pages); the Arabic tests now cover 1 per page (Noto Naskh) and 2
  per page (Aref Ruqaa); 4 unit tests for `placeCrosswords`. Rendered pages inspected: English 2-per-page pages 1 and
  4, Arabic Aref Ruqaa pages 1–2 — layout clean; found R-014 (pre-existing: a "(" inside an Arabic clue is drawn as a
  box in Aref Ruqaa).
- **Gate** (`affected-checks.mjs --run`): typecheck, lint, format, unit, build, E2E 42/42, clean-tree — PASS; Vitest
  240/240 (full run); skill lint 7/7. Not run (not affected): SymPy, steps, schema, audit, licences.

## 2026-12-02 — R-013: a 250-row page lays out only what is near the viewport (released 2026-12-02: merge `7ea0ac7`, deploy run 46821972456)

| 250 rows of C07 L5 (production build, Edge, 1440 px; two alternating runs per build) | Before | After |
|---|---|---|
| "Expand all solutions" (page frozen until done) | 4.3–4.8 s | 1.4 s |
| Expand again after collapsing | 3.3 s | 0.7 s |
| "Collapse all" | 0.35 s | 0.07 s |
| "Show all answers" | 0.12 s | 0.06 s |
| "New batch" while 250 solutions are open | 0.83 s | 0.08 s |
| Visual tool, show + expand all (1,000 × 250 / 5,000 × 250) | 4.8 / 4.4 s | 2.5 / 1.6 s |

Profile of "Expand all" before (5.4 s): browser style and layout of the ~4,500 formulas 4.4 s, React 0.6 s, KaTeX
under 0.5 s. Every exercise row now has `content-visibility: auto`: rows far from the viewport are not styled, laid
out or painted until they come near it, keep their place, stay in find-in-page and the accessibility tree, and print
in full (print turns it off). Each row also gets an estimated height (`src/ui/rowEstimate.ts`): with one constant
estimate the page grew from 53,000 to 74,000 px while being scrolled and a jump to the last row landed elsewhere. The
estimate is a least-squares fit on 2,880 measured rows — 12 categories, Arabic and English, 1440 and 390 px,
question/answer/solution states, features: question lines, answer lines, worked steps, matrix lines of the steps — 90 %
within ±20 % and the total height exact; separate coefficients below 768 px, scaled with the interface scale.
Visual evidence (`tests/visual`, before = `main`): all 852 layout, clipping, overflow and font metrics identical
(the layout probe still measures all 4,486 formulas, skipped rows included).
Tests: one E2E test (`math-layout.spec.ts`): with every solution open more than 200 of 250 rows are skipped (0 on the
old code), the page is within 25 % of its real length, a jump to the last row reaches it, printing lays out every
row; 3 unit tests for the estimate. Full gate (`affected-checks.mjs --full --run`): typecheck, lint, format, Vitest
236/236, inventory, schema 240 files / 51,000 records / 0, SymPy 51,000/0, steps 406,094/0, pytest 20/20, build, audit,
licences, E2E 41/41, skill lint 7/7, clean-tree — PASS.

## 2026-12-02 — R-009: the "60 s large batch" was the measuring tool (released 2026-12-02: merge `1a97e37`, deploy run 46771519160, live smoke 14/14; app unchanged)

R-009 said a 5,000-exercise batch at a level with 400 published exercises (C07 L5) generated the missing 4,600 in
the worker and took about 60 s to show its first page. Neither holds for the app:

| Measure (C07 L5, 5,000 requested, production build, Edge) | Reported | Measured now |
|---|---|---|
| From the published exercises: first page | ≈ 60 s ("generates the other 4,600") | 1.1 s — the 400 published exercises and the notice "Only 400 of 5000 unique exercises could be produced …"; nothing is generated |
| Generated in the browser (worker): first page | — | 1.5 s, 5,000 exercises (100 pages) |
| The visual tool's "5000 × 250" step: new batch after a measured 250-row page | 60.5 s (and 61.7–66.7 s on 2026-12-02) | 1.9 s and 5.3 s (two runs) |

The 60 s came from the layout probe (`tests/helpers/mathprobe.ts`, `measureFormulas`), which created one DOM
Range per text node to find clipped glyphs — tens of thousands on a 250-row page. A Range stays live until it is
garbage-collected and the browser updates every live one on each DOM change, so the next batch, which replaces those
rows, waited about a minute; the tool timed it as the app's load. Timed inside the page, the click handler returned
at once and the next frame came 62.6 s later; with one reused Range, 1.0 s. The probe now reuses one Range.
What the replays did show is a real cost, recorded as **R-013**: "Show all answers" + "Expand all solutions" on a
page of 250 rows takes 4.3–17.3 s (the page is unresponsive meanwhile), and the next batch after such a page about 4.6
s to clear it.
Tests: one E2E test (`math-layout.spec.ts`) counts the Ranges the probe creates on a 10-exercise page: 506 with the
old probe, 1 now. No app code changed. Full gate (`affected-checks.mjs --full --run`): typecheck, lint, format, Vitest
233/233, inventory, schema 240 files / 51,000 records / 0, SymPy 51,000/0, steps 406,094/0, pytest 20/20, build, audit,
licences, E2E 40/40, skill lint 7/7, clean-tree — PASS.

## 2026-12-02 — AUD-022 / AUD-024 / AUD-025 / AUD-026: interface polish (released 2026-12-02: merge `0a48fcf`, deploy run 46765676119, live smoke 14/14; app shell → 41cc707a7f6f — one update prompt)

| Measure | Before | After |
|---|---|---|
| First Tab on any page (AUD-022) | the logo link | "Skip to content" / «تخطَّ إلى المحتوى», visible; Enter moves the focus to the page content, the route stays |
| Border of fields and menus against their background | 1.29:1 light, 1.42:1 dark (measured on the practice form) | ≥ 3:1 in both themes (`--control`: 3.49 / 3.33 light, 3.83 / 4.21 dark against surface / background) |
| Buttons, menus and fields on a touch screen (375 px, coarse pointer) | controls under 44 px (the audit measured 25–27 px for the smallest) | none under 44 px |
| English in the Arabic interface (AUD-024) | "ID", "New seed", "Clipboard unavailable", "Plain text", "Letter", batch-import reasons ("unsupported schemaVersion 9.9"); the settings-import confirmation in the previous language | all from the resource file («المعرّف», «بذرة جديدة», «نص عادي», «إصدار المخطط 9.9 غير مدعوم» …); the confirmation in the language the file selects |
| Unused translation keys | 16 | 0 (15 removed, `common.id` now used) |
| "Reset to defaults" (AUD-025) | immediate, and the interface switched to Arabic | a confirmation first; the interface language is kept |
| Offline card on the first visit (AUD-026) | "Offline shell not installed (only in production build)" until another page was opened | "Preparing offline use…", then "Ready for offline use" as soon as the service worker takes control; "Available offline" marks have labels ("Not downloaded — Settings → Offline datasets") |

Tests: 4 unit tests (literal text in the components — a TypeScript parse of every `.tsx`; unused keys; import errors
carry a translated code; reset keeps the language) and 5 E2E tests in `app.spec.ts`, all failing on the old code at
the defect (no skip link; controls under 44 px; "ID" in the Arabic table; no dialog; no offline status line), passing
twice in a row on the new build.
Visual evidence (`tests/visual`, before = `main` build, after = this branch): all 852 layout, clipping, overflow and
font metrics identical (7 widths × 2 languages, zoom 125/200 %, every UI font). Rendering times vary between runs by
more than any difference between the builds (two alternating runs each: 50 rows 487–506 ms old vs 502–634 ms new;
5,000 rows 61.7–66.7 s old vs 65.9–66.4 s new — the 5,000-row figure is the probe artefact explained under R-009). The visual tool's batch helper relied on leaving the page to reset the
practice state, which AUD-013 deliberately keeps: its single-exercise step waited forever for batch rows; it now
reloads the page, as the E2E helpers do since AUD-013.
Full gate (`affected-checks.mjs --full --run`): typecheck, lint, format, Vitest 233/233, inventory, schema 240 files /
51,000 records / 0, SymPy 51,000/0, steps 406,094/0, pytest 20/20, build, audit, licences, E2E 39/39, skill lint 7/7,
clean-tree — PASS.
Not done: a screen-reader pass (needs a person with a screen reader). Names that read the same in both interfaces stay
(the endonym "English", Markdown, LaTeX, JSON, PDF, px, the English typography sample).

## 2026-12-02 — AUD-023: font status shows "loading", then "loaded" (released 2026-12-02: merge `aebaa17`, deploy run 46747620462, live smoke 14/14; app shell → b525e3ff5ecd — one update prompt)

| Measure | Before | After |
|---|---|---|
| Choosing each of the 34 fonts for the first time (status lines recorded in the browser) | "failed" on the way for most fonts, e.g. `aref-ruqaa: loading>failed`, `cairo: loading>failed>loaded` | `loading>loaded` for all 34 |
| Opening Typography directly (the app shell has already started loading the chosen fonts) | all three status lines stay "Loading font…" although the browser reports the fonts loaded (found while writing the test) | "Font loaded" |
| A blocked font file | "Font failed to load — showing fallback" | unchanged |

Two causes in the same place. The app shell and the typography page each started a load of the chosen font; the second
found the face before its `@font-face` rule was in place and reported "failed" until the first finished — concurrent
requests for a face now share one load. And the page read the status during render but subscribed afterwards, so a
load that finished in between was never shown — it now reads the status with React's `useSyncExternalStore`, which
re-reads after subscribing. The status is also read under the face actually loaded (a weight a font lacks maps to 400,
as the loader already did).
Tests: one E2E test records every status line while each of the 34 fonts is chosen for the first time; on the old code
it stops at the first status ("Loading font…" never changes), and with only the page fixed it lists the "failed"
sequences above; passes three runs in a row. The font-failure and typography tests still pass. Full gate
(`affected-checks.mjs --full --run`): typecheck, lint, format, Vitest 229/229, inventory, schema 240 files / 51,000
records / 0, SymPy 51,000/0, steps 406,094/0, pytest 20/20, build, audit, licences, E2E 34/34, skill lint 7/7,
clean-tree — PASS. No markup or CSS changed, so no visual-evidence run.

## 2026-12-01 — R-006: manifests list the subcategories their records use (released 2026-12-01: merge `43a9a24`, deploy run 46742004227, live smoke 14/14, live C07 manifest lists both legacy subcategories; app shell → d6d3db60ff65 — one update prompt)

| Measure | Before | After |
|---|---|---|
| Category manifests whose `subcategories` miss values their records use | 10 of 15: C02–C08 omitted every legacy-import subcategory (e.g. C07 `gauss_jordan_3x3_legacy` 360 records, C04 nine `legacy_v0x_*`); C13 and C14 listed form names (`basic`, `direct_entries`) while every record carries the size (`basic_3x3`, `direct_entries_2x2`) — 76 violations in all | 0: each manifest lists exactly the subcategories its records use (C13 23, C14 10, C04 15, C05 14 …), in order of first appearance |
| C13 / C14 engine `subcategories` | 12 and 5 form names, none of which a generated exercise carries | every form × 2x2/3x3 (24 and 10) |
| Validation | nothing compared the lists with the records | `validate-data.ts` fails on a subcategory used but not listed (with its count and first record) and on one listed but unused |

Two causes: the corpus builder copied the engine's list into the manifest, which cannot know the legacy imports, and
the C13/C14 engines listed forms without the size their exercises append. The builder now lists the subcategories of
the records it writes. The published manifests were corrected in place — only the `subcategories` field, every other
byte kept (indent 1 and CRLF, as the SymPy stamping writes them; the stamps stay valid because no record changed); the
220 chunks are untouched. A rebuild into a scratch folder with the new builder gives the same lists (manifests differ
only in `created` and the SymPy stamp, chunks byte-identical), so a future rebuild keeps them. The app reads neither
list, and a downloaded category stays "current" (its status compares the dataset version and chunk checksums only).
Tests: 15 unit tests (one per category: every generated exercise names a subcategory its engine lists — C13 and C14
fail on the old code) and 2 mutation cases in `data-schema.test.ts` (a record whose subcategory is not listed, a
listed subcategory no record uses — both fail on the old validator); the published-data test fails on the old
manifests (76 violations). Full gate (`affected-checks.mjs --full --run`): typecheck, lint, format, Vitest 229/229,
inventory, schema 240 files / 51,000 records / 0, SymPy 51,000/0, steps 406,094/0, pytest 20/20, build, audit,
licences, E2E 33/33, skill lint 7/7, clean-tree — PASS.

## 2026-12-01 — AUD-017: lint, format check and JSON Schema validation in CI (released 2026-12-01: merge `7a9dedc`, deploy run 46736183280, live smoke 14/14; app shell → 2508107e7968 — one update prompt)

| Measure | Before | After |
|---|---|---|
| ESLint (typescript-eslint, react-hooks) on `app/frontend` | no linter | 35 findings in the existing code, all fixed; 0 now; CI step and gate row `lint` |
| Prettier | not used: 62 of the 82 code files differed from it | formatted in its own commit `173d946` (layout only, see below); `prettier --check .` in CI and gate row `format` |
| JSON Schema of the published data | none (structure checked only by the inventory script and the batch importer) | 7 schemas in `app/frontend/schemas/` (records with per-category `data` and answer, chunks, category and root manifests, dictionaries and their manifest, difficulty levels); `node scripts/validate-data.ts`: 240 files, 51,000 records, 0 violations, 1.5 s; CI step and gate row `schema` |

Lint findings fixed without changing behaviour: `any` in the corpus builder and benchmark typed (10); the Sudoku
grader's helper `use`, which ESLint took for React's `use` hook, renamed `record` (8); dead assignments (3),
`let` → `const` (2), a comma expression (1), a needless escape (1), invisible characters inside two regular
expressions written as `\u` escapes (2), unused variables (2: `DATA_CACHE` in `sw.js`, `requested` in the worker).
React rules (5): the Sudoku and crossword pages compute their random seed once instead of on every render; the
crossword theme is reset when the language is changed rather than by an effect; the workbook shows the largest layout
that fits when the chosen one does not, instead of overwriting the choice in an effect (the choice comes back when it
fits again); `doCopy` is declared before the shortcut effect that uses it.
Evidence that behaviour is unchanged: the corpus rebuilt from the final code into a scratch folder gives 220 chunks
byte-identical to the published ones (the manifests differ only in `created` and the SymPy stamp); for the formatting
commit, the production build before and after is identical once file-name hashes are normalised, except `sw.js` and
`index.html` (identical once both are formatted) and the Typography chunk, where three JSX texts became adjacent
strings that join to the same text. The app shell still changes (formatted `sw.js`, new bundle hashes): one update
prompt. The first full gate found one thing the reformat did break: the E2E helper that lists the registry's fonts
read `src/typography/fonts.ts` as one-line text and found 0 fonts instead of 27 once Prettier put each entry on
several lines. The helper now accepts both layouts (second commit, so the formatting commit alone fails that test).
Tests: 22 unit tests — the published data passes; a small copy passes and 13 mutations of it each fail naming the file
and the record (import marker in a record, level 6, non-integer answer, unlabelled step kind, failed verification,
no steps, unknown field, another category's data, non-integer Gauss-Seidel exact answer, record of another level,
chunk header against manifest, missing SymPy stamp, dictionary entry without clue); an unlisted JSON file and a
non-JSON file fail; the schema's step kinds equal the labelled ones; ESLint reports hook, unused-variable, `any` and
`const` errors in a probe and covers source, tests, scripts and `sw.js` but not the data or `dist`; Prettier uses
the project style and skips the data. On `main`, ESLint reports 35 errors and Prettier 62 files, so the new CI steps
fail on the old code. New development dependencies (7, MIT, each at least two weeks old, none in the app bundle):
eslint 10.15.0, @eslint/js 10.0.1, typescript-eslint 8.73.0, eslint-plugin-react-hooks 7.1.1, globals 17.14.0,
prettier 3.10.1, ajv 8.20.0; licence check 49 runtime + 248 development packages, 0 flagged.
Full gate (`affected-checks.mjs --full --run`): typecheck, lint, format, Vitest 212/212, inventory, schema 240 files /
51,000 records / 0, SymPy 51,000/0, steps 406,094/0, pytest 20/20, build, audit, licences, E2E 33/33, skill lint 7/7,
clean-tree — PASS.
Not done: the Python tools and the repository-root `.mjs` scripts are outside the lint and format scope; record
`subcategory` values were not yet checked against their manifest's list (done in R-006 above).

## 2026-12-01 — R-011: the current version is offered when an older batch file is refused (released 2026-12-01: merge `9eced2f`, deploy run 46725997896, live smoke 14/14; app shell → d8b7ceaa112a — one update prompt)

| Measure | Before | After |
|---|---|---|
| Batch file with a C01 exercise as exported before R-008 (generator 2.0.0, no expansion step) | refused: "exercise #2 (C01-A-L1-…) differs from the published exercise"; nothing else possible | the same refusal, plus "1 of its 3 exercises differ from their current version …" with **Load the current version** / **Cancel**; nothing is loaded until the user accepts; accepted: 3 exercises, the replaced one marked "Imported · current version", and saving the batch writes the published records |
| Generated (G-) exercise made by an older generator (other fingerprint for the same seed) | refused | the exercise regenerated from its seed is offered, with the id of its fingerprint |
| Refused record with no trusted counterpart (id not published, id naming another level than the record, offline verifier failure) | file refused | file refused, no offer (one such record refuses the whole file, as before) |

The offered exercises are always the trusted copy — the published record or the regeneration from the seed — never
the file's own content, so the AUD-012 guarantee is unchanged; an edited record is replaced the same way (its id names
the exercise). An exercise held twice in the file (before and after the update) is loaded once.
Tests: 6 unit tests (all fail on the old code) and 2 E2E tests in `robustness.spec.ts` (the offer test fails on the
old code; the "no offer" test guards the refusal that already existed); the 10 AUD-012 rejection tests now also check
that the offered copy is the trusted one. Full gate (`affected-checks.mjs --full --run`): typecheck, Vitest 190/190, inventory, SymPy 51,000/0,
steps 406,094/0, pytest 20/20, build, audit, licences, E2E 33/33, skill lint 7/7, clean-tree — PASS.

## 2026-12-01 — AUD-019 / AUD-010 / AUD-013: practice-view defects (released 2026-12-01: merge `7a81d20`, deploy run 46700087516, live smoke 14/14; app shell → 293d69174988 — one update prompt)

| Measure | Before | After |
|---|---|---|
| Single mode, filter matching one exercise, "Generate new exercise" (AUD-019) | nothing visible: counter stays "1 / 1" (the new exercise was inserted at the filtered position in the unfiltered list and did not match the filter) | the new G- exercise is shown right after the current one ("4 / 51"); the filter is cleared because the new exercise does not match it; with a matching filter the filter stays |
| Theme button when the app starts dark — saved "dark" or "system" on a dark computer (AUD-010) | moon icon; the first click did nothing (the state was read from the page before the class was applied) | sun icon; one click switches — checked in all 4 start states, both directions |
| "System" theme when the computer's setting changes while the app is open | not followed until a settings change | followed |
| Batch after Dashboard → Mathematics (AUD-013) | empty page | same 100 exercises, page 2 of 2, the shown answer still shown, filter and form kept; Mixed Practice keeps its own (empty) state; held in memory for the open tab — a reload starts afresh |

Tests: 3 E2E tests in `app.spec.ts`, each failing on the old code exactly at the defect (the counter after "Generate new
exercise"; the icon in the first start state; "Page 2 of 2" after returning). Logic only: no markup or CSS changed, so
no visual-evidence run. Full gate (`affected-checks.mjs --full --run`): typecheck, Vitest 184/184, inventory, SymPy
51,000/0, steps 406,094/0, pytest 20/20, build, audit, licences, E2E 31/31, skill lint 7/7, clean-tree — PASS.
First CI run (46692348865) failed in AUD-006's layout test: its helper went Dashboard → Mathematics to get an empty page, which AUD-013 deliberately no longer gives, so the C07 batch kept from the previous step satisfied the wait and was measured before the C04 batch arrived. The batch helpers of five E2E files, and the benchmark (which would have timed a kept batch as instant), now reload the page instead.
Not done (owner decision): an in-app list of saved batches (AUD-013's second half). A generation still running when
the user leaves the page is not kept.

## 2026-12-01 — AUD-031: a test that never yields can no longer hang the unit suite (released 2026-12-01: merge `88f8868`, deploy run 46686844260, live smoke 14/14; app shell 78314826d17d → 9b31980dfa16 because the `Rng` checks are bundled — one update prompt)

Diagnosis of the audit's hung run (started 2026-11-25 14:00:33; one worker on a full CPU core for 23.6 hours): the
Sudoku test "solvers detect multiple solutions and contradictions" ran against the solver of commit `cb18ade`
(13:41), which had no early contradiction check — proving that a grid with two 5s in one row has no solution meant
exhausting the search of an almost empty 9×9 grid. Commit `16e5202` (14:50) added the two-line check ("avoids an
exponential search") together with the tests; the old run was never stopped. Re-measured: that grid now takes 1.9 ms;
the `cb18ade` solver had not finished after 60 s. `testTimeout` (120 s) could not help: it is a timer on the event
loop that the search blocked.

| Measure | Before | After |
|---|---|---|
| Nested Vitest run on a test that never yields (fixture, testTimeout 3 s) | still running after 60 s, killed by the test | the hang guard names it after 4 s (the fixture's limit), Vitest fails the file, the run ends with exit 1 after about 5 s |
| A test file whose top-level code never yields (fixture) | the same | named as `loading tests/fixtures/hang/loading.fixture.ts` |
| Three 1.5 s tests in one file (4.5 s together, more than the 4 s limit) | pass | pass — the guard measures each test |
| Worker processes after those runs | none once the run was killed (Vitest's own watchdog) | none; checked by process id in the test |
| The 2026-11-25 solver re-created (check removed), `puzzles.test.ts` | would never finish | stopped after 151 s: `[hang-guard] tests/unit/puzzles.test.ts > Sudoku > solvers detect multiple solutions and contradictions` |
| `Rng.nonzero(0, 0)`; `Rng.int` over more than 2³² values | loop forever (no caller did this) | `RangeError` |
| Full unit suite, three consecutive runs | 182 tests | 184/184 each in 9.1–10.2 s; no Node process left after any run |

Every other loop and recursion in the engines, `src/core` and `src/data` was reviewed: each is bounded (attempt
counters, depth, searches with a limit). Corpus rebuilt with the new `Rng` into a scratch folder: 51,000 exercises, all
220 chunk files byte-identical to the published ones (manifests differ only in `created` and the SymPy stamp), so the
published data is unchanged. Tests: the hang-guard test (nested Vitest; before the guard: still running after 60 s)
and one `Rng` test (on the old `Rng`: stopped by the guard after 151 s, 79 earlier tests of the file passed).
Full gate (`affected-checks.mjs --full --run`): typecheck, Vitest 184/184, inventory, SymPy 51,000/0, steps 406,094/0, pytest 20/20, build, audit, licences, E2E 28/28, skill lint, clean-tree — PASS.
Not verified here: the nested run on Linux (CI runs it).

## 2026-12-01 — R-012: the licence check fails on an unreviewed licence (released 2026-12-01: merge `4d7265b`, deploy run 46617997057 — the CI gate's licence step now strict — live smoke 14/14, app shell unchanged)

| Measure | Before | After |
|---|---|---|
| Installed tree with a GPL-3.0-only package and one without a licence (fixture) | listed as "flagged", **exit 0** — CI step "fails on unreviewed licences" and the gate passed | exit 1; each named with its licence, relation and whether it ships at runtime |
| Tree with only allowed licences (fixture) | exit 0 | exit 0 |
| The project's own tree | 49 runtime + 150 dev, 0 flagged, exit 0 | unchanged |
| `Check-Licenses.ps1` | always succeeded | fails after writing the SBOM when a licence is flagged |
| Gate, change to a check's own script | licence/audit checks not planned | planned |

Tests: 2 unit tests running the real script on fixture trees (the failing case fails on the old script: exit 0).

## 2026-12-01 — R-008: determinant equations show their expansion (released 2026-12-01: merge `a01c040`, deploy run 46612303069, live smoke 14/14, live dataset 2.1.0 with the new steps)

Owner-approved rebuild of published data. Dataset 2.0.0 → 2.1.0; engines C01-A and C01-B 2.0.0 → 2.1.0.

| Measure | Before | After |
|---|---|---|
| 2×2 determinant equation (C01-A L4/L5, 2,000 records) | question, then "det = 13x + 29" | formula ad − bc → entries with x substituted, e.g. (2x + 1)·2 − 9·(−x − 3) → products (4x + 2) − (−9x − 27) → det = 13x + 29 |
| 3×3 determinant equation (C01-B L5, 996 records) | the same jump | cofactor expansion along the row or column through x (more zeros first; stored in `data.line`), each cofactor with its numeric minor, sum a·C → linear form |
| `verify_steps.py` | did not require the expansion | requires it before `\det = ax + b`, and a 3×3 line through x: **2,996 failures on the old corpus**, 0 on the rebuilt one (51,000 records, 406,094 steps, was 395,114) |
| Rebuilt data | — | 40 C01 chunk files + 16 manifests; the other 13 categories' chunks byte-identical; all 10,000 C01 records keep id, fingerprint, question and answer; the 7,004 evaluation records differ only in `generatorVersion`; the 2,996 equations also in steps, `data.line` (3×3) and `handwritingIntensity` (moderate → heavy: w = steps + cells/6 rose from 6–7 to 9–12) |

Checks: SymPy `--stamp` 51,000 checked / 0 failed (manifests stamped, tracked report written on purpose); corpus inventory
51,000 = target, 0 duplicates; rendering checked in English (C01-A L5) and Arabic (C01-B L5): 0 KaTeX errors in 10
expanded solutions each, two solutions re-derived by hand. Tests: 3 unit tests (fail on the old engine: no expansion
before the linear form), 2 pytest cases (an equation without its expansion fails; a 3×3 line without x fails); the
mutation test now changes every number and sign of the new steps (all detected). Full gate (`affected-checks.mjs
--full --run`): typecheck, Vitest 180/180, inventory, SymPy 51,000/0, steps 406,094/0, pytest 20/20, build, audit,
licences, E2E 28/28, skill lint 7/7, clean-tree — PASS.
Consequences once released: batch files exported earlier that contain C01-A or C01-B exercises are refused on import
(their `generatorVersion`, and for equations their steps, differ from the published copy — R-011); every category
downloaded for offline use shows "Update available" (dataset 2.1.0; outside C01 the update only refreshes the manifest).

## 2026-12-01 — Flaky E2E: the font-failure test and the service worker (released 2026-12-01: merge `d03deca`, deploy run 46604221309, live smoke 14/14)

The first deploy of AUD-018 (run 46598673436, merge `93be408`) stopped in its CI gate: 27/28 E2E passed; "font
loading failure falls back without breaking the page" found "تم تحميل الخط · متاح دون اتصال" (loaded, available
offline) instead of the failure message. The test blocks the font with `page.route()`, which does not see requests a
service worker answers; the font was in the worker's font cache, which only the worker writes after a successful
download — so in CI's Chromium the worker had taken control and fetched the blocked font itself. The same code had
passed on the branch run an hour earlier (timing). Not reproducible on this machine: two probes in Edge (worker in
control before the font request; font already in the worker's cache) still saw the block applied, and Playwright's
bundled Chromium cannot be installed here. Fix: the test runs with service workers blocked (Playwright's documented
remedy for request interception) and asserts that no worker controls the page; app code unchanged. Result: 20/20
repeated runs pass locally.

## 2026-12-01 — AUD-018: test runs leave tracked evidence alone (released 2026-12-01 with the fix above, deploy run 46604221309; the first deploy run 46598673436 had stopped on that flaky test)

| Measure | Before | After |
|---|---|---|
| Tracked files changed by one full test run as CI/CLAUDE.md run it (typecheck, Vitest, build, artifact audit, licences, E2E 28, SymPy, steps, pytest; all passed both times) | **29**: 5 JSON results, licence report, 3 sample PDFs, 20 screenshots | **0** (content hashes of the working tree identical before and after); the same results are in the git-ignored `reports/local/latest/` |
| `verify_corpus_sympy.py --only C04` | replaced the tracked 51,000-record report with a 5,000-record one; `test_published_corpus_report_passed` then failed (`5000 == 51000`) | report in the run folder; partial runs never replace the tracked report |
| Gate run on the old SymPy writer | evidence rewritten; a hint to `git restore -- reports` | new `clean-tree` row: FAIL listing `reports/data/sympy-verification.json`, exit 1 |
| Refreshing tracked evidence | every run, unintentionally | only on purpose: `ALGEVIA_EVIDENCE=1` (checked: audit report and 2 screenshots rewritten, JSON report kept local), a full SymPy `--stamp` run, or a full corpus build |
| Vitest/Playwright JSON reports (contain this machine's absolute paths) | rewritten into tracked files on every run | always stay in the run folder; new test: no home-folder path in any tracked evidence file |

Tests: 4 new unit tests (`tests/unit/evidence.test.ts`) and 1 new pytest; CI now fails when a job leaves `git status`
non-empty. A partial corpus build (`--only C04 --out <scratch>`) logged to the run folder and changed nothing tracked.
Full gate (`affected-checks.mjs --full --run`): typecheck, Vitest 177/177, inventory 51,000/51,000, SymPy 51,000/0,
steps 395,114/0, pytest 18/18, build, audit, licences, E2E 28/28, skill lint 7/7, clean-tree — PASS. Found on the way:
the licence check never fails (R-012).

## 2026-12-01 — R-004: dataset downloads follow corpus updates (released 2026-12-01: merge `b6719ce`, deploy run 46520895808, live smoke 14/14, both offline E2E tests pass against the live site)

| Measure | Before | After |
|---|---|---|
| Downloaded category whose stored manifest is from an earlier dataset version, online | the stored manifest is served (`previous-dataset`), forever | the published manifest is served (`2.0.0`) |
| Chunk whose bytes do not match the manifest (stale or corrupted) | shown | refused: "Dataset file … does not match its manifest" |
| Chunk request URL | `level-3/part-001.json` (same in every dataset version) | `level-3/part-001.json?v=<SHA-256 prefix>` (immutable cache entry) |
| Download from an earlier dataset version | shown as available offline, never refreshed | Settings: "Update available" + "Update" (fetches only changed files, removes old ones); Dashboard ↻ |
| Download made before this change (unversioned keys) | — | still serves offline; offered an update |
| New app under the previous service worker (until "Reload" is clicked), download stored the old way | — | batches load online and offline (verified with the old `sw.js` in the build) |

Tests: 5 new unit tests (with a shared static-site `fetch` and in-memory Cache API helper) and 1 new E2E test; 4 of the
5 unit tests and the E2E test fail on the old code — the E2E at the stale manifest (`previous-dataset` instead of
`2.0.0`); the fifth guards the fallback for older downloads. Full gate (`affected-checks.mjs --full --run`):
typecheck, Vitest 173/173, inventory, SymPy 51,000/0, steps 395,114/0, pytest 17/17, build, audit, licences,
E2E 28/28, skill lint 7/7 — PASS. Corpus unchanged. Arabic Settings/Dashboard checked by screenshot.

## 2026-11-30 — AUD-012: imported exercises are re-checked (released 2026-12-01: deploy run 46515563334, live smoke 14/14, AUD-012 E2E 2/2 against the live site)

| Measure | Before | After |
|---|---|---|
| Published exercise in a batch file with its answer text edited to 987654321 | accepted and shown as verified (the engine verifier only recomputes `answer.value`) | file refused: "exercise #2 (C02-L3-…) differs from the published exercise" |
| Edited answer value, solution step, question or forged `verification` claim (published and generated exercises) | value caught by the verifier only if re-run; the others accepted | all refused (published: compared with the corpus record; generated: with its regeneration from the seed) |
| Untouched batch file | shown without any sign it came from a file | every exercise shows "Imported" (tooltip and verification line say how it was checked) |
| Import while the published data is unreachable (offline) | — | independent verifier recomputes the answer, replaces the file's claim; badge "Imported · answer only" + notice |
| Untouched records accepted (200 generated + 200 published × 15 categories) | — | 6,000 / 6,000; ≤ 0.9 ms per exercise |

Tests: 17 new unit tests and 2 new E2E tests; the unit file and both E2E tests fail on the old code (module missing;
tampered file accepted, no badge — run against the pre-change build) and pass now. Full gate
(`affected-checks.mjs --full --run`): typecheck, Vitest 168/168, inventory, SymPy 51,000/0, steps 395,114/0, pytest 17/17,
build, audit, licences, E2E 27/27 — PASS; skill lint failed once on a relative path in the offline-architecture skill,
fixed, re-run 7/7 PASS. Corpus unchanged (`git diff -- app/frontend/public` empty). Screenshots checked in English light
and Arabic dark at 1,366 px and Arabic at 375 px (rejection message, badge, offline flag, verification line).

## 2026-11-30 — AUD-007 / AUD-008: mixed difficulty and error recovery (released 2026-11-30)

| Measure | Before | After |
|---|---|---|
| Levels in a 50-exercise "mixed" corpus batch (10 seeds × C04, C13, C07) | 1 (e.g. C04 seed-0: `{L2: 50}`) | 5 — C04/C07 10 per level; C13 3/8/15/17/7 (quotas 5/15/30/35/15 %) |
| Fixed-level batches for the same seed | — | identical to before (snapshot `d7523df324e4102c`) |
| Batch file whose records lack `verification` (the audit's file) | accepted, then the whole app went blank when a solution opened | rejected: "The file is not a valid Algevia batch: exercise #1 is invalid" |
| Render error inside a page (fault injection) | `#root` emptied: 129,347 → 0 bytes of DOM, no navigation | Arabic/English message with retry, dashboard link and details; header and navigation intact |

Tests: 19 new unit tests (allocation property test, 10 seeds × 3 categories, fixed-level snapshot, 12 malformed-record
cases, round-trip of corpus and generated exercises of all 15 categories) and 3 new E2E tests; all fail on the old code
and pass now. Full gate (`affected-checks.mjs --full --run`): typecheck, Vitest 151/151, inventory, SymPy 51,000/0,
steps 395,114/0, pytest 17/17, build, audit, licences 0 flagged, E2E 25/25, skill lint 7/7 — PASS. Corpus unchanged
(SHA-256 aggregate `a93d7fe…`). Evidence: `reports/visual/aud-007-008/`.

## 2026-11-30 — AUD-005 / AUD-006: math typography and batch layout (released 2026-11-30, merge `02396ca`)

Measured with the same tool before (base `7806273`) and after; evidence in `reports/visual/aud-005-006-before/` and
`reports/visual/aud-005-006-after/` (screenshots + `metrics.json`).

| Measure | Before | After |
|---|---|---|
| UI fonts drawing glyphs inside formulas (CDP, 27 Arabic + English font preferences) | 27 of 27; ≠ slash (U+E020) drawn with the UI font (missing glyph); ≤ ≥ ∞ ⋅ via system fallback | **0 of 27** |
| Formulas partly hidden although the layout could show them (1,680 formulas, 42 width × language × category cases) | 252 (up to 422 px hidden at 768–1280 px) | **0** |
| 1–4 px "stray" scrollbars | 154 | **0** |
| Visible ink cut off (pixel comparison, 82 formulas incl. braces, brackets, fractions, ∑/∫ limits) | 21 | **0** |
| Overflow that remains | — | only 4×4 Gauss-Jordan systems at 360/390 px and 200 % zoom: genuinely wider than the screen, scroll in their own box; page never scrolls horizontally |
| Show all answers + expand all solutions on a 250-row page (4,486 formulas) | 4.4–7.6 s | 4.3–6.2 s |
| Console errors during the evidence run | 0 | 0 |

Regression gate on the branch (all checks, `affected-checks.mjs --full --run`): typecheck, Vitest 132/132, corpus
inventory, SymPy 51,000/0, step verification 395,114/0, pytest 17/17, build, artifact audit, licences 0 flagged,
**E2E 22/22** (incl. Sudoku/crossword PDFs, offline and the 7 new `math-layout.spec.ts` tests), skill lint 7/7 — PASS.
The new tests fail on the old code (AUD-005: 83 violations; AUD-006: 30 violations) and pass with the fix.
Corpus untouched: `app/frontend/public/data` Git tree `1b97484…` and SHA-256 aggregate `a93d7fe…` identical to `7806273`.

## 2026-11-30 — R-001: every worked-solution step independently verified

New `scripts/verify/verify_steps.py` (+ exact LaTeX evaluator `texmath.py`, standard library only) re-derives every
number, matrix, row operation, substitution and intermediate equation of every step from the record's `data`.

| Check (executed 2026-11-30) | Result |
|---|---|
| All 51,000 records, 395,114 steps, 98 step kinds in 15 categories | **0 failures** (≈ 20–35 s on 11 processes) |
| Mutation test: every single number +1, every minus dropped, every `+` → `-` in every step of 8 records per subcategory | 67,475 mutants; 67,468 detected; the 7 survivors are provably equivalent (sign of a literal 0, coefficient of an identically-zero bracket) |
| `pytest tests/python` (adds 11 tests incl. an in-suite mutation test) | 17/17 passed |

The mutation test first exposed weak spots in the checker itself, fixed before the final run: "same solution" is not
enough for equation steps when x = 0 (now L − R must be preserved exactly); values cannot distinguish `A^{-1}` from
`A` when A = A⁻¹ or exponents of nilpotent A (now checked structurally). No defect was found in the published
mathematics. Notation notes (not errors): see roadmap R-007; missing expansion in determinant equations: R-008.

## 2026-11-30 — repository publication, CI/Pages pipeline, project skills

Working copy moved to a new Windows computer. Baseline before any change (as found): type check **failed**
(3 TypeScript library files and `playwright.config.ts` unreadable), Vitest **39 of 132** loaded (damaged
`fast-check`), Python 6/6 passed. Cause: files corrupted on the previous disk (AUD-001) and copied along.
Repairs: 5 tracked files restored from Git (corrupted copies kept in git-ignored `backups/`), `npm ci`.

| Suite (executed 2026-11-30) | Command | Result |
|---|---|---|
| Type check | `npx tsc --noEmit -p .` | pass (0 errors) |
| Unit/property/integrity | `npx vitest run` | **132/132 passed** |
| Python tooling | `pytest tests/python` | **6/6 passed** |
| SymPy corpus verification | `verify_corpus_sympy.py` (no `--stamp`) | **51,000 checked, 0 failed, 0 duplicates** |
| Corpus inventory (independent) | `corpus-inventory.mjs` | 51,000 = target; quotas exact; 0 duplicates; 158,514 integer answer leaves |
| E2E (Edge) | `npx playwright test app.spec.ts offline.spec.ts` | **15/15 passed** |
| Public artifact audit | `node scripts/audit-public.ts` | passed (579 files, 98.8 MB) — relative and `/Algevia/` builds |
| Licence check | `node scripts/license-report.mjs` | 49 runtime + 150 dev, 0 flagged |
| Sub-path smoke test | `verify-deployment.mjs http://127.0.0.1:4181/Algevia/ --all-chunks` | 14/14 checks, 220 chunks checksum-verified |

### On GitHub (2026-11-30)

Repository `HussamAltalhi/Algevia` created public; history cleaned of one organisational identifier before the first
push (O-07); Pages source = GitHub Actions.

| Run | Commit | Validate (CI gate: web + math) | Build | Deploy | Smoke (live) |
|---|---|---|---|---|---|
| [46414311017](https://github.com/HussamAltalhi/Algevia/actions/runs/46414311017) | `bce71eb` | success (E2E in Chromium, SymPy 51,000) | success | success | **failure** — 76 precached files 404 |
| [46415468000](https://github.com/HussamAltalhi/Algevia/actions/runs/46415468000) | `c53d9be` | success | success | success | success |

The first smoke check found a real, pre-existing defect: the precache list named 76 files that Vite had deleted, so
`cache.addAll` failed and the service worker never installed on the live site (confirmed in the browser: no
registration). `vite preview` had hidden it by answering missing paths with `index.html` (200). Fixed in `5f758fd`
(`enforce: 'post'`); `audit-public.ts` now fails on any precache entry missing from `dist/`.

**Live-site verification after the fix** (https://hussamaltalhi.github.io/Algevia/, built-in browser, 2026-11-30):
`verify-deployment.mjs --all-chunks` 14/14 (124 shell files, 220 chunks checksum-verified); service worker
*activated* and controlling, shell cache 124/124 entries, old broken cache removed; dashboard 51,000 / 51,000; Arabic
`dir=rtl` and English `dir=ltr`; deep-link reload on `#/math`; 3×3 determinant batch with answers beside questions
(one answer re-computed by hand: −2544), worked solution expanded, "hide all answers" keeps the same exercises,
single-exercise mode 1/10; Sudoku PDF (5 pages, `%PDF-1.7`) and Arabic crossword PDF in Aref Ruqaa (2 pages with
answer key) built in the browser; 375 px width without horizontal page overflow; no console errors.
Not checked on the live site: an actual offline reload (covered by the local offline E2E test), other browsers
(Firefox/Safari), real phones, screen readers. Visible known defects confirmed live: scrollbar under each matrix
(AUD-006), a status message not re-translated after a language switch and "New seed" untranslated (AUD-024), the
batch is lost when leaving the page (AUD-013).


| Milestone | Status | Evidence |
|---|---|---|
| V2-P0 Baseline & reconciliation | **Verified** | reconciliation report; backup zip + SHA-256 list; git init |
| V2-P1 Database-free architecture | **Verified** | DB export counts/hashes match; no DB runtime deps; schema 2.0 manifests |
| V2-P2 Mathematical engines | **Verified** | 15 TS engines + independent verifiers; SymPy 51,000/51,000 |
| V2-P3 Core practice interface | **Verified** | E2E: batch/single/questions/solutions, individual + global visibility, IDs preserved |
| V2-P4 Typography & localization | **Verified** | E2E: 3 required fonts load, independent selection, persistence, no CDN; AR/EN key parity test |
| V2-P5 Sudoku & crosswords + PDF | **Verified** | unit (two-solver uniqueness, structure validation), E2E PDFs rendered with pdf.js and inspected |
| V2-P6 Verified corpus 51,000 | **Verified** | `exercise-corpus-audit.md`, `mathematical-validation-report.md` |
| V2-P7 Performance & offline | **Verified** | measured benchmarks; offline E2E |
| V2-P8 Personal library & research | **In Progress** | catalogs (JSON/CSV) built from legacy research (709 records); **0 books acquired** (target 600); research not continued this session |
| V2-P9 GitHub Pages readiness | **Implemented + Tested locally**; deployment **Requires Owner Approval** | readiness report; public audit passed |
| V2-P10 QA & delivery | **Implemented** | test results below; final report |

## Test results (actually executed 2026-11-25)
| Suite | Command | Result |
|---|---|---|
| TypeScript typecheck | `npx tsc --noEmit -p .` | pass |
| Unit/property/integrity | `npx vitest run` | **132 passed** |
| Python tooling | `pytest tests/python` | **6 passed** |
| E2E (Edge) | `npx playwright test app.spec.ts offline.spec.ts` | **15 passed** |
| Browser benchmark | `npx playwright test bench.spec.ts` | completed (data in `reports/data`) |
| SymPy corpus verification | `verify_corpus_sympy.py --stamp` | **51,000 checked, 0 failed, 0 duplicates** |
| Public artifact audit | `node scripts/audit-public.ts` | passed (578 files, 98.8 MB) |
| License check | `node scripts/license-report.mjs` | 0 flagged |

## Counts
Corpus 51,000 published = generated 51,000 = validated 51,000 (5,852 legacy-derived). Dictionaries: 817 Arabic, 175 English entries.

## Known defects / limitations
See `reports/final-project-report.md` §22.

## Git checkpoints (local)
`cb18ade` baseline+engines · `8899cee` gitattributes · `32a4e45` app/tests/tooling · `d9e1616` dataset · (docs/reports commit follows).
