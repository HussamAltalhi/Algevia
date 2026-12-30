# Next Steps

**2026-12-30 (D-81):** Algevia 4.0 is in progress (`docs/ROADMAP.md`, `docs/ALGEVIA_4_REQUIREMENTS.md`). Releases R
(engineering skills, educational content format, checks), S (Design System 2.0), T (Learning Center), U (lessons for
every category and puzzle type), V (data, AI, research and professional domains), W (laboratories and tools), X
(personal learning), Y (puzzles) and Z (workspace, search, offline content, several devices) are released. Release AA
(integration, regression, final report) is the last one. It begins when the owner says so; after it, development waits for
the owner's feedback.

Noticed while building R to Z, for Release AA to check and settle:
- Text that fell behind: `docs/USER_GUIDE.md` (quick start, the English part, the Computer Science paragraph), `README.md` (opening line,
  repository layout), `docs/cloud/DATABASE_DESIGN.md` and `docs/cloud/API_DESIGN.md` (their first lines), `docs/STORAGE_POLICY.md`, the title of
  `docs/PROGRESS.md`, and the browser-test command in `docs/TESTING_GUIDE.md` (without `academy.spec.ts`).
- During an exam the Mathematics page still shows the batch settings above the questions. The Arabic texts use two words for Computer
  Science («علوم الحاسب», «علوم الحاسوب»).
- `APP_VERSION` in `Dashboard.tsx` follows `package.json` when 4.0 is finished. Four exports are used by nobody (`prefValue`, `hasAccessToken`,
  `_test` of `cloud/sync.ts`, `lastAnswers`).
- Ideas, not requirements: pages of the change feed limited by bytes instead of numbers; both versions of a note that was edited on two
  devices; a hint in the start page when the scripts do not arrive; an update that copies unchanged files from the version before.

**2026-12-20 (D-80):** Algevia 3.5.1 (Hidden Password word search, resumable puzzles) is the current release. Wait
for the owner's feedback. Known limits: the Hidden Password support table is tied to dictionary 3.0 (re-run
`scripts/sweep-wordsearch-password.ts` after a dictionary change); most English themes are too small for Hidden
Password; paused puzzle state is local to the device that played it.

**2026-12-10 (D-61):** the cloud layer is live in production. Development is now feedback-driven: the owner uses Algevia and reports issues. A Feedback module is a possible future enhancement, not planned. CL-006–CL-010 are started only on request.

The prioritised task list with acceptance criteria is in `docs/ROADMAP.md`. Short version (2026-12-01):

## Recommended engineering work
1. **R-001** — independent verification of worked-solution steps for determinant, system and matrix categories.
2. **AUD-005 / AUD-006** — KaTeX fonts inside formulas; batch layout without scrollbars or hidden content.
3. **AUD-007 / AUD-008** — mixed difficulty across levels; error boundary and strict import validation.
4. ~~R-004~~ — done and released 2026-12-01: dataset downloads follow corpus updates (versioned chunk URLs, checksum on every file).
5. ~~AUD-018~~ — done and released 2026-12-01 (with the font-test fix, D-30): test runs write to the git-ignored `reports/local/latest/`; tracked evidence changes only on purpose.
6. ~~R-008~~ — done and released 2026-12-01: determinant equations show ad − bc with x or the cofactor expansion along a line through x; dataset 2.1.0.
7. ~~R-012~~ — done and released 2026-12-01: the licence check fails on a licence outside the allow-list.
8. ~~AUD-031~~ — done and released 2026-12-01: the hang guard stops and names a test that never yields; the
   2026-11-25 hang was the Sudoku contradiction test running against the solver before its early check.
9. ~~AUD-019 / AUD-010 / AUD-013~~ — done and released 2026-12-01: new exercise under a filter, dark-mode first click,
   batch kept across navigation (in memory for the open tab), each with an E2E test.
10. ~~R-011~~ — done and released 2026-12-01: a batch file refused because it was exported before an update offers
    the current version of those exercises (the trusted copies, never the file's text).
11. ~~AUD-017~~ — done and released 2026-12-01: ESLint, Prettier and JSON Schema validation of every published data
    file, in CI and the regression gate.
12. ~~R-006~~ — done and released 2026-12-01: every manifest lists exactly the subcategories its records use, and
    the validator enforces it.
13. ~~AUD-023~~ — done and released 2026-12-02: a newly chosen font shows "loading", then "loaded" — never "failed"
    on the way, never stuck on "loading".
14. ~~AUD-022 / AUD-024 / AUD-025 / AUD-026~~ — done and released 2026-12-02: skip link, 3:1 control borders, 44 px
    touch targets, no English left in the Arabic interface, confirmed reset that keeps the language, accurate offline
    card. A screen-reader pass still needs a person.
15. ~~R-009~~ — closed and released 2026-12-02: the 60 s was the measuring tool; a 5,000-exercise batch shows its
    first page in 1.1–1.5 s.
16. ~~R-013~~ — done and released 2026-12-02: expanding every solution on a 250-row page takes 1.4 s instead of
    4.3–4.8 s; rows off screen are laid out when they come near.
17. ~~AUD-020~~ — done and released 2026-12-02: page numbers run 1..n across an appended answer key;
    crosswords can print two per page; a shortfall is shown on the Workbook page.
18. ~~R-014 / R-015~~ — done and released 2026-12-02: brackets, colons and digits inside Arabic clue words print
    (they were boxes in every Arabic font) and in browser order; Aref Ruqaa Ink no longer crashes on "ج".
19. ~~R-016~~ — done and released 2026-12-02 (owner chose Aref Ruqaa outlines): PDFs print Aref Ruqaa Ink
    with the letterforms of Aref Ruqaa in black, and the Workbook and Typography pages say so.
20. ~~R-010~~ — done and released 2026-12-02: 4×4 systems and their augmented matrices are fully visible on
    360/390 px phones and at 200 % zoom (the matrix wraps below the system; tighter operator columns on phones).
21. ~~AUD-030~~ — done and released 2026-12-04 (owner chose "rows only"): compact batch rows are 59 px instead
    of 94 — 14 one-line exercises per screen of the list at 1366 × 900 (9 before), 6 on first load (4 before).
22. ~~R-017~~ — done and released 2026-12-04 (owner chose "fold + shrink to fit"): on phones the row number sits
    in the id line and a formula still slightly too wide is drawn smaller (≥ 81 %); every published formula fits 360
    and 390 px.
23. ~~R-018~~ — done and released 2026-12-04: the practice controls fit phones down to 280 px (no sideways
    page scroll; before: Arabic +3 px at 320, +43 at 280; English +32 at 280).
24. ~~AUD-028~~ — done and released 2026-12-04 (merge `b952ca2`, deploy run 47379274153, live smoke 15/15): PNG app icons (192/512, maskable), Apple touch icon and a link-preview
    image, all derived from the existing mark; Edge reports the app installable with no errors.
25. ~~R-019~~ — done and released 2026-12-09 (PR #4, merge `48b2c46`, deploy run 48337428340, live smoke 15/15):
    the Settings offline-datasets list fits phones (before: up to +238 px sideways scroll in English at 280 px, names
    squeezed to 14 px at 768 px).
26. ~~CL-001~~ — done 2026-12-09 (documentation and skills, awaiting owner review): cloud architecture, D1 design,
    owner sign-in, sync, security, backup and capacity in `docs/cloud/`.
27. ~~CL-002~~ — done 2026-12-09 (local only, awaiting owner review): Worker package `cloud/worker/` with migration
    0001, default-deny private routes, 41 tests on local D1, CI job `worker`, default-off E2E guard.
28. ~~CL-003~~ — done locally 2026-12-09 (awaiting owner review; D-54): GitHub OAuth owner sign-in, sessions with
    signed refresh and immediate revocation, Settings card (only in a build with `ALGEVIA_API_ORIGIN`). Nothing
    registered or provisioned.
29. ~~CL-004~~ — done locally 2026-12-09 (authorised by the owner; draft PR into `cl-003-owner-signin`, awaiting owner
    review; D-55): offline-first sync of favourites and settings — IndexedDB outbox, `/v1/sync/push` and
    `/v1/sync/changes` on migration 0003, explicit migration with preview, export and consent, sync card in both
    languages; tested with the real Worker on local D1 and synthetic data. Nothing provisioned or deployed. Report:
    `docs/cloud/CL-004_IMPLEMENTATION_REPORT.md`. Security closure 2026-12-09 (D-56): no credential in browser
    storage, memory-only sessions.
30. ~~CL-005 local preparation~~ — done 2026-12-09 (branch `cl-005-operations`, draft PR; D-57): deployment template
    and preflight, smoke test, backup tooling with a passing local drill, verified limits, release guide. **Remote
    steps are the owner's:** `docs/cloud/CL-005_RELEASE_GUIDE.md`.

## Needs an owner decision
1. Off-device backup destination for the git-ignored private folders (R-002; read-only assessment 2026-12-04: one
   verified 168 MB zip holds all unique content).
2. Cloud track (O-09): which Cloudflare account to use (a separate Free account is recommended), registering the two
   GitHub OAuth Apps and running the staging and production checklists (`docs/cloud/CL-005_RELEASE_GUIDE.md`),
   approving the merge of the stacked cloud PRs into `main`, and confirming the synced-settings allow-list as implemented (learning
   settings always; display and font settings only on devices that opt in) — see `docs/cloud/CL-004_IMPLEMENTATION_REPORT.md`.
3. Licence for code and content (R-005; options in `README.md`).
4. Intended behaviour of "hide all answers" in detailed-solutions mode (AUD-011); whether to add an in-app list of
   saved batches (AUD-013 — the batch is now kept across pages for the open tab).
5. Cleanup of the legacy Edge browser profile, npm cache, venv and `temp/dl-*` in `archive/` and `temp/`.
6. Batch quantity presets (D-15); legacy-only categories; candidate categories (programming, logic, SQL);
   crossword targets; resuming legal book acquisition (V2-P8).
