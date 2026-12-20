# Algevia 3.5.1 — final report (Hidden Password word search and resumable puzzles, D-80)

Date: 2026-12-20. Brief: "Algevia 3.5.1 — Word Search Hidden Password and Puzzle Persistence", §33. Every result says
whether it was **executed** (and where), **not executed**, or **waived** by the owner earlier.

**Verdict: PASS WITH CONDITIONS.** FB-10 … FB-17 are implemented, merged through green CI, deployed, and verified on
the live site, online and offline. Conditions (item 24): the new Arabic texts have had no native-speaker review;
Hidden Password supports only a few English themes; saved puzzle progress stays on the device that played it (by
design, as the brief allows).

## 1. Version
App version **3.5.1** (`package.json`, Dashboard). Datasets unchanged (2.1.0, 3.0.0, 3.1.0, 3.2.0; CS 1.0.0, 1.1.0,
1.2.0).

## 2. URL
https://hussamaltalhi.github.io/Algevia/ — service-worker shell `082d503a6ac8` after deploy run #63.

## 3. Requirements
| ID | Requirement | Status |
|---|---|---|
| FB-10 | Hidden Password word search | Implemented, released |
| FB-11 | Resumable Sudoku | Implemented, released |
| FB-12 | Resumable crosswords | Implemented, released |
| FB-13 | Resumable word search | Implemented, released |
| FB-14 | Resumable number search | Implemented, released |
| FB-15 | Resumable sliding tiles | Implemented, released |
| FB-16 | Resumable memory pairs | Implemented, released |
| FB-17 | Unified unfinished puzzle sessions | Implemented, released |

IDs follow FB-01 … FB-09 (D-62); no conflict.

## 4. Generation strategy
A separate generator `wordsearch-password@1.0.0` (ids `WSP-…`). The password (a single word of dictionary 3.0, from
the theme when one is chosen, never shuffled) is drawn from the seed. One password cell is reserved on each of L
distinct rows. A bounded depth-first search then covers every other cell with listed words: most-constrained cell
first, overlaps preferred, a second occurrence of any listed word rejected. Limits: max(400, n²) nodes and
1.5 M evaluations per attempt, 6 attempts, 4 M per puzzle. It returns a reason on failure, never filler letters.
Every puzzle passes an independent 8-check verifier before it is returned:
1. words at their positions;
2. directions allowed by the difficulty;
3. overlaps consistent;
4. password cells uncovered;
5. every other cell covered;
6. the remaining letters equal the password;
7. unambiguous (each word occurs exactly once, none nested, no palindromes, the password is not a listed word);
8. reproducible.

Generation runs in the Web Worker. Details: `docs/ASSESSMENT.md` §7.1.

## 5. Languages and ranges
Arabic and English. Grid 8, 10, 12, 15, 20 × easy, medium, hard: all supported without a theme.
- Arabic: password length 3–8 on 8×8, 3–10 on larger grids.
- English: 3–8 on 8×8, 3–10 on 10×10, 3–11 on 12×12 and larger.
- Themes: Arabic 17 themes (118 rows), English 4 themes (16 rows); none at 20×20.

Length is "Automatic" (prefers ≥ 5 letters) or a measured length. Unsupported combinations are not offered; a bilingual
note explains why and Generate is disabled.

## 6. Generation-validation results (executed, 2026-12-20, `scripts/sweep-wordsearch-password.ts`, run twice, same counts)
| | Value |
|---|---|
| Combinations swept | 3,765 |
| Puzzles attempted / generated (all) | 95,750 / 93,516 (2,234 failures, all `exhausted`, all in combinations marked unsupported) |
| Supported combinations | 1,211 — 72,400 attempted, 72,400 generated, failure rate 0 % |
| Time, supported only | mean 32.8 ms, worst 485 ms (8 threads, wall clock) |
| Unsupported combinations | 2,554 (refused by the generator, not offered in the UI) |
| Duplicate fingerprints | 0 |
| Ambiguous or invalid (verifier failures) | 0 |
| Reproducibility (every 10th puzzle regenerated) | 9,631 of 9,631 |

## 7. Gameplay and scoring
The page shows the game, password length, optional clue, answer field, Check, feedback and attempts.
- Finding every word neither completes the puzzle nor shows the password.
- Completion needs all words **and** the correct password (compared after Arabic normalisation).
- "Show the password" counts as assistance.
- After solving, the password cells are numbered on the grid and the reading is explained.
- Scoring: total = words + 1; correct = words found + 1 if the password was solved. Hints, revealing and showing the
  password make the result assisted.
- At most 50 attempts are kept.

Executed: E2E in English and Arabic (wrong guess, resume, all words, correct password, one result); E2E for showing
the password.

## 8. PDF and Workbook Builder
- New Workbook word-search sections default to Hidden Password. Sections and templates saved earlier (no `mode`) stay
  classic.
- Question page: grid, word list, the instruction in the puzzle's language (the exact Arabic and English sentences of
  the brief), the optional clue, and one empty box per letter. The password is never on the question page.
- Answer key (compact and full): word lines, password cells circled, the password after the puzzle number.
- Orientation, margins, fonts, seeds, rebuild from history and all 15 printable types are unchanged.

Executed:
- E2E: an Arabic + English Hidden Password workbook rendered by pdf.js, with its pages inspected;
- the all-15-types workbook at 30 mm, now including Hidden Password;
- a classic word-search workbook.

One defect was found and fixed: an Arabic password in an English workbook key was laid out right to left.

## 9. Resumability matrix (17 types)
| Type | Resumes | How |
|---|---|---|
| Sudoku, crossword, word search (both games), number search, sliding tiles, memory pairs | yes (new in 3.5.1) | local play record: puzzle snapshot + state |
| Kakuro, futoshiki, magic square, cages, letter sums, number path, consecutive, logic grid, pattern, mines, nonogram | yes (Release N) | session `progress` |

Correction: earlier documents counted "twelve" progress-based boards; the code has eleven (11 + 6 = 17).

## 10. Sudoku verification (executed, E2E)
Covered:
- digit and pencil marks (new), then leave → Home Continue → exact state;
- refresh → page offer → exact state;
- complete → one completed session and one History row;
- close and reopen the browser (persistent profile) offline → exact state;
- Arabic, right to left: pencil marks and the resume offer.

Unit tests cover given-cell integrity (a changed given is rejected) and note bit masks. The live site was checked in
Edge: a pencil mark was saved, the browser closed and reopened offline, and the pencil mark was restored.

## 11. Crossword verification (executed, E2E)
Letters entered, leave/resume, refresh, completion with one result, and close/reopen offline. The resume uses the
stored snapshot (grid, words, numbering) and never regenerates. A unit test rejects a snapshot whose shape was
changed.

## 12. Other puzzles (executed, E2E)
The same leave/resume/refresh/complete/one-result test and the close/reopen-offline test pass for:
- **Word search:** found words, paths, attempts. The password is not on the page before solving, after resume, or after
  all words are found.
- **Number search:** found targets and a hint.
- **Sliding tiles:** exact board and move count; a board with two tiles swapped is rejected as damaged and offered
  for discard.
- **Memory pairs:** matched pair and turns; a card left face up is face down again on resume.

Unit tests: reachability property test (200 runs), memory pair and turn checks, and word-search paths.

## 13. Home and Workspace (executed, E2E and dev-server review)
- **Home "Continue learning":** paused puzzles with type, level, language, progress, active time and last played.
- **My Workspace "Unfinished puzzles":** filter by type and sort by last played. Resume, Restart and Discard each ask
  for confirmation; restart ends the attempt and opens a new one.
- **Puzzle pages:** "Resume puzzle / Start a new puzzle / Manage unfinished puzzles", with a choice when there are
  several.

E2E covers two sliding puzzles kept side by side, discard (becomes `abandoned`, not in History) and restart. The dev
server was reviewed in Arabic, dark, 375 px and in English, light, desktop.

## 14. Timer and duplicates (executed, E2E)
- Active time resumes from the stored value. After 2.5 s away from the puzzle, the stored time grew by less than 2 s
  across leaving, resuming and refreshing, so the time away was not added. The value never decreased.
- One session id from start to completion: exactly one session and one History row per puzzle in every test.
- Autosaves are not attempts; abandoned sessions are never counted as completed.

## 15. Local vs cloud
- Play records are local only (IndexedDB `algevia-results` v3 store `play`) and never passed to synchronisation. The UI
  says "Saved on this device".
- The session syncs exactly as before, only under the owner's existing opt-in (debounced, no write per move).
- No D1 migration, no Worker change; cloud E2E 33/33 (executed, local D1).
- Production D1 was not inspected (not executed; nothing changed there).

## 16. Historical compatibility
- Puzzle ids, seeds, configurations, templates and results are unchanged.
- Classic word-search fingerprints are pinned by a unit test against the previous version.
- Sessions from before 3.5.1 have no play record and are shown exactly as before.
- Saved Workbook sections without a mode stay classic.
- Damaged or unsupported saved state is explained in both languages and kept until discarded (E2E). A storage failure
  shows "Unable to save on this device" (E2E).

## 17. Dataset and owner-data integrity (executed)
`git diff 0492719..0a2af1c` changes nothing under `app/frontend/public` (all published data), `cloud/`,
`src/cloud`, or the mathematics, CS and logic engines. Live `verify-deployment` checked every manifest and chunk
checksum (33/33). The IndexedDB upgrade is additive (one new store). No owner data was read, changed or deleted.

## 18. Local tests (executed, Edge, 2026-12-20)
Regression gate: typecheck, lint, format, unit **992/992** (was 939), schema, build, public audit, licences, E2E
**129/129** (was 115), cloud E2E **33/33**, skills, clean tree. Format failed once on whitespace in 4 files; it passed
after `prettier --write`, and typecheck and lint were re-run.

## 19. CI
PR #31: CI runs #135 and #136, 6/6 checks green, including the full SymPy verification of the corpus.

## 20. Production smoke (executed)
- `verify-deployment` on the live site: 33/33.
- Live feature check in Edge with a fresh temporary profile and synthetic data, 8/8 feature checks:
  - Hidden Password is the default game and generated `WSP-EN-10-E-7279a12d` in the worker;
  - a wrong attempt was recorded and saved;
  - a Sudoku pencil mark was saved;
  - after closing the browser and reopening it offline, both puzzles were listed and both resumed exactly;
  - showing the password worked.
- The script's version check failed because it read the page before the Dashboard rendered. The live Dashboard shows
  "Application version: 3.5.1" (checked separately).

## 21. Offline (executed)
`live-offline-check.mjs` on the live site in Edge: 36/36, including word search (now Hidden Password, in the Web
Worker) and crossword generation offline. Close/reopen offline is covered in item 20 and in E2E.

## 22. PRs and deployments
PR #31 was merged as `0a2af1c` (merge commit, no force-push; tree identical to the tested branch), then deployed by
Pages run #63 (success). This report and the release record follow in a docs-only PR.

## 23. Schema changes
- IndexedDB `algevia-results` version 2 → 3: additive, new store `play` (`PLAY_SCHEMA` 1).
- `LearningSession` and `SESSION_SCHEMA` unchanged.
- `WordSearch` type: optional `mode`, `password`, `requestedLength`.
- Workbook section: optional `mode`, `pwlen`, `clue`.
- Puzzle ref params: `mode` and `pwlen` for Hidden Password only.
- No D1 migration, no Worker or API change, no dataset change.

## 24. Limitations
- **Native review:** the new Arabic texts were written by the assistant and have not been reviewed by a native
  speaker.
- **Themes:** Hidden Password with a theme is limited, especially in English (4 themes) and at 20×20 (none).
- **Dictionary dependence:** the support table is tied to dictionary 3.0; re-run the sweep after a dictionary change.
- **Word count:** a Hidden Password puzzle's word count follows from covering every cell (about 22 on 10×10, about 90
  on 20×20) and cannot be chosen.
- **Device-local state:** a paused puzzle resumes only on the device that played it. Another device with results sync
  sees the session in History but not as resumable.
- **Arabic word starts:** many Arabic grid words start with "ال" (dictionary composition).
- **Waived earlier, not reopened:** physical-device testing, second-account testing, monitoring and the backup
  programme.
- **Not executed:** screen-reader pass.

## 25. Cost
$0. No new service, account, dependency or paid plan; GitHub Pages, Cloudflare Workers and D1 remain on their free
plans, unchanged.
