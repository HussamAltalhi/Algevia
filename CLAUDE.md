# CLAUDE.md — working notes for AI assistants on Algevia

Algevia is a bilingual (Arabic/English), offline-first personal learning academy: a static React +
TypeScript + Vite app with a Learning Center (163 lessons, 31 learning paths, glossary, formulas, 16 laboratories, 12 tools), 100,000 pre-verified mathematics exercises in JSON (51,000 in dataset 2.1.0 + 10,500 in extension dataset 3.0.0 + 6,000 in extension dataset 3.1.0 + 32,500 in extension dataset 3.2.0, answer forms) plus 29,000 Computer Science exercises (dataset `algevia-cs` 1.0.0, `public/data/cs/`, CS01–CS09, 9,000; `algevia-cs-11` 1.1.0, `public/data/cs-11/`, CS10–CS16, 7,000, D-73; `algevia-cs-12` 1.2.0, `public/data/cs-12/`, CS17–CS29, 13,000, D-78, with multiple selection, matching, ordering, tables and query-result answers; never counted as mathematics; local SQL sandbox and SQL lab in a worker), in-browser generation, Graphing & Visualisation, learning tools (Mistake Bank, Smart Practice, tests, exams, study plan, workspace, local feedback
notebook), Sudoku, crosswords, word search and nineteen logic puzzles (22 puzzle types, 19 printable), a daily puzzle pack and a puzzle editor, with puzzle-only PDF workbooks. App version 4.0.0.
Programmes so far: 3.0 (D-63 … D-70), 3.1 (D-71 … D-75), 3.5 (D-76 … D-79, `docs/ALGEVIA_3_5_FINAL_REPORT.md`), 3.5.1 (D-80, Hidden Password and resumable puzzles, `docs/ALGEVIA_3_5_1_REPORT.md`), 4.0 (D-81 … D-90, `docs/ALGEVIA_4_FINAL_REPORT.md`).
**Algevia 4.0 (Personal Learning Academy, D-81) is complete:** 99 requirements in `docs/ALGEVIA_4_REQUIREMENTS.md`, releases R to AA with their state in `docs/ROADMAP.md`. Start no new programme: development waits for the owner's feedback (`docs/NEXT_STEPS.md`). `node .claude/skills/regression-gate/scripts/project-facts.mjs` prints the current numbers.
Public repo `HussamAltalhi/Algevia`, deployed to https://hussamaltalhi.github.io/Algevia/.
Specification: V2.0 (`Prompt1.md`); requirement status `docs/REQUIREMENTS_TRACEABILITY.md`; plan `docs/ROADMAP.md`.
Communicate with the owner in the language of their latest brief (**English** since D-62/D-63; chat, docs and code comments); the app UI stays bilingual.

## Hard rules (owner decisions)
- **Offline-first, JSON corpus remains database-free.** O-09 allows a separate Cloudflare Workers API + D1 for private single-owner learning records and optional IndexedDB for offline personal records/sync only. Existing LocalStorage settings and Cache API asset/dataset behavior remain supported. No CDN, no paid services, no public registration. Design of record: `docs/cloud/` (CL-001); cloud features default off, the corpus never enters D1, no secrets in Git; production deployed 2026-12-10 (D-61: Worker `algevia-personal-api-production`, D1 `algevia-personal`, Pages variable `ALGEVIA_API_ORIGIN`). Scope is personal use (D-61). **Algevia 3.0 (D-63, 2026-12-18)** is owner-approved and authorises releases A–H (`docs/ROADMAP.md`) with branches, PRs, merges, additive migrations and deployment through the existing process; outside that programme, production changes still need owner approval and no operational complexity is added unasked.
- **PDF only for puzzles (D-62, D-63):** Sudoku, crosswords, word search and new printable puzzle types. Mathematics exercises are never exported as PDF.
- Baseline corpus **51,000** (15 targets, `app/frontend/src/engines/catalog.ts`), dataset 2.1.0: its 220 chunks, ids and fingerprints stay byte-identical. D-63 allows new verified mathematics only as separate versioned datasets (100,000 in total reached by 3.2.0): extension dataset **3.0.0** (D-65, `public/data/mathematics-ext/`, own root manifest, `EXT_CATEGORIES` C15–C20, 10,500) and **3.1.0** (D-72, `public/data/mathematics-31/`, `M31_CATEGORIES` C21–C23, 6,000, answer forms) and **3.2.0** (D-77, `public/data/mathematics-32/`, `M32_CATEGORIES` C24–C36, 32,500, answer forms; 100,000 in total). Never inflate counts; never change quotas without approval.
- Final math answers are **exact** (never by rounding): integers in datasets 2.1.0, 3.0.0 and CS 1.0.0; answer forms (exact numbers in Q(i, √d), sets, multiple choice, …; `docs/ANSWER_FORMS.md`, D-72/D-73) in new datasets such as 3.1.0 and CS 1.1.0. Worked steps must be valid, not just the answer.
- Required Arabic fonts: Aref Ruqaa, Aref Ruqaa Ink, Baloo Bhaijaan 2 — self-hosted (Fontsource), no CDN.
- Ask before: deletion, **any push to `main` (it deploys publicly)**, force-push or history rewrite (never without explicit approval), paid services, quota changes, scope expansion, system-wide installs.
- Never modify or delete `archive/legacy-9999` (only copy of previous work). Never commit private folders (`library/`, `catalog/`, `research/`, `archive/`, `backups/`, `runtime/`, `data/private/`, local audit evidence) or personal identifiers; commits use the GitHub no-reply identity.

## Skills (`.claude/skills/`, catalogue and audit in `docs/SKILLS.md`)
Content: `algevia-curriculum` (structure, prerequisites, paths) · `algevia-lesson-authoring` (bilingual lessons, terms, examples) · `algevia-content-verification` (are examples and sources right) · `math-integrity` (published exercises, engines, verifiers, corpus, quotas) · `algevia-puzzle-integrity` (puzzle rules, uniqueness, versions, hints)
Application: `algevia-visualization` (laboratories, tools, plots) · `algevia-learning` (evidence, scoring, mastery, plans, resume, workspace) · `algevia-ux` (Design System 2.0, RTL, fonts, views) · `algevia-pdf` (puzzle PDFs)
Platform: `offline-architecture` (static app, database-free content, downloads, budgets; names the O-09 exception) · `algevia-sync` (IndexedDB, outbox, cross-device resume) · `algevia-d1` (schema, migrations, SQL) · `algevia-cloud` (Worker, owner sign-in, secrets, operations)
Process: `regression-gate` (run before every commit) · `algevia-audit` (read-only assessment) · `/pages-release` (owner-only release)

Educational content (4.0): authored as YAML in `data/source/learn/`, rules in `docs/EDUCATIONAL_CONTENT_SPEC.md`; identifiers are permanent; an example counts as verified only when a check was executed; lessons are never counted as exercises and never enter D1. Published by `build-learn.ts` to `public/data/learn/`, with the register `docs/CURRICULUM.md` (generated, do not edit); it refuses to drop a published identifier. Reading, flashcards and the tutor never change mastery (D-83, `docs/ASSESSMENT.md` §23). Every exercise category and puzzle type has a lesson (D-84); a new one needs its lesson too (`validate-content.ts --coverage`). Lessons use the Arabic words of the exercises (`bilingual-terminology.md` of algevia-lesson-authoring). Personal learning (D-87, `docs/ASSESSMENT.md` §24–§32) reads concept mastery from the exercise types that concepts name in `evidence`; plan, diagnostic, revision, exam, report and achievements are derived from the records, never stored as results.

Workspace, search, offline and several devices (4.0, D-89; `docs/ASSESSMENT.md` §17, §23, §37, §38, `docs/OFFLINE_OPERATION.md`, `docs/cloud/OFFLINE_SYNC.md` §15–§19): a search query never leaves the tab; note text is never drawn as HTML; bookmarks, reading and notes are no evidence; a part of Home takes its number from the page behind it; downloads are chosen on `#/offline` and their removal touches caches only; every shortcut stands in `ui/shortcuts.ts`. Unfinished puzzles and lesson progress each have their own consent; a state names the revision it continues, two versions are the owner's choice, the better end of a puzzle wins. Migration 0008: Worker before site, on a rollback the site before the Worker. After a change of `learning/store.ts`, `src/cloud/{sync,local,puzzles}.ts` or the Worker's `sync.ts` also run many random histories: `SYNC_LAB_HISTORIES=1000 npx vitest run tests/unit/sync-devices.test.ts -t random`.

Puzzles (4.0, D-88): rules, proofs and the capability of each type in `docs/PUZZLE_POLICY.md`, results in `docs/ASSESSMENT.md` §33–§36. The chess bank, the cryptogram sentences and the groups of the daily pack are final (append or reorder only under a new version). Custom puzzles stay on the device and count in no statistic. A new puzzle kind reaches the Worker (`PUZZLE_ACTIVITIES`) before the site.

## Commands (from `app/frontend` unless noted)
```
npm ci                                            # after any lockfile change or odd "binary file" errors
npx tsc --noEmit -p .                             # typecheck
npx eslint .                                      # lint (CI fails on errors)
npx prettier --check .                            # format check; `npx prettier --write .` to fix
npx vitest run                                    # unit, property and integrity tests
node scripts/validate-data.ts                     # JSON Schema check of every published data file
npx vite build                                    # production build (ALGEVIA_BASE=/Algevia/ for Pages)
npx playwright test app.spec.ts offline.spec.ts math-layout.spec.ts robustness.spec.ts practice-mixed.spec.ts design-system.spec.ts workbook-design.spec.ts learn.spec.ts labs.spec.ts personal.spec.ts puzzles.spec.ts academy.spec.ts --fully-parallel --workers=4   # E2E (needs a build; Edge locally, Chromium in CI)
npx playwright test --config tests/cloud/cloud.config.ts   # cloud E2E on a build with ALGEVIA_API_ORIGIN (sign-in with a mock Worker, sync with the real Worker on local D1; builds dist-cloud/)
VISUAL_OUT=../../reports/visual/<label> npx playwright test --config tests/visual/visual.config.ts   # before/after UI evidence
node scripts/build-corpus.ts                      # rebuild corpus (deterministic) — only on purpose
node scripts/build-ext.ts                         # rebuild extension dataset 3.0.0 (deterministic, never touches 2.1.0) — only on purpose
node scripts/build-ext.ts --dataset cs            # rebuild Computer Science dataset 1.0.0 (deterministic) — only on purpose
node scripts/build-ext.ts --dataset m31           # rebuild mathematics extension 3.1.0 (deterministic, answer forms) — only on purpose
node scripts/build-ext.ts --dataset m32           # rebuild mathematics extension 3.2.0 (C24–C36, deterministic, answer forms; --only C27,C28 for some) — only on purpose
node scripts/build-ext.ts --dataset cs11          # rebuild Computer Science dataset 1.1.0 (CS10–CS16, deterministic) — only on purpose
node scripts/build-ext.ts --dataset cs12          # rebuild Computer Science dataset 1.2.0 (CS17–CS29, deterministic) — only on purpose
node scripts/build-option-table.ts                # re-measure generation options (after an engine version bump; ~4 min) — only on purpose
node scripts/build-app-dictionaries.ts            # compact dictionary copies for the app, after build_dictionaries.py (--check only compares)
node scripts/build-brand-assets.ts                # regenerate the PNG icons and link-preview image from public/icon.svg — only on purpose
node scripts/audit-public.ts                      # public artifact allowlist audit
node scripts/check-budgets.ts                     # size budgets of the build (budgets.json; raise a limit only by decision)
node scripts/validate-content.ts --coverage       # educational content: structure, links, prerequisites, languages
node scripts/build-learn.ts                       # publish the lessons to public/data/learn/ (deterministic; --check only compares)
node scripts/verify-deployment.mjs <site-url>     # smoke-test a deployed/previewed site
# cloud/worker (O-09, local only): npm ci · npm run check (typecheck, format, tests on local D1 with a fake GitHub incl. the backup drill, hygiene, licences) · npm run db:reset · npm run dev (creates a git-ignored .dev.vars with synthetic values)
# repository root:
node .claude/skills/regression-gate/scripts/affected-checks.mjs [--run|--full]   # parallel lanes; --jobs 1 = one at a time
node .claude/skills/regression-gate/scripts/lint-skills.mjs         # skills and workflows; test-skills.mjs = scenarios
node .claude/skills/regression-gate/scripts/project-facts.mjs --check   # stated numbers equal the source
node .claude/skills/regression-gate/scripts/check-requirements.mjs  # 4.0 matrix: ids, statuses, evidence
runtime\python312\python.exe -I -B scripts\verify\verify_lessons.py   # lesson examples, calculations, programs
runtime\python312\python.exe -I -B scripts\verify\chess_puzzles.py --jobs 4   # all chess positions, by a second program
node .claude/skills/math-integrity/scripts/corpus-inventory.mjs
runtime\python312\python.exe -I scripts\verify\verify_corpus_sympy.py [--stamp]
runtime\python312\python.exe -I scripts\verify\verify_steps.py   # every worked-solution step, exact re-derivation
# both verifiers take --root mathematics-ext/manifest.json for the extension dataset (C15–C20; steps in steps_ext.py),
# --root mathematics-31/manifest.json for 3.1.0 (C21–C23; forms read by scripts/verify/forms.py),
# --root mathematics-32/manifest.json for 3.2.0 (C24–C36; one module per category in scripts/verify/m32/cNN.py),
# and --root cs/manifest.json for Computer Science (CS01–CS09; steps in steps_cs.py; SQL only in sqlite3 :memory:),
# --root cs-11/manifest.json for CS 1.1.0 (CS10–CS16; steps in steps_cs11.py),
# --root cs-12/manifest.json for CS 1.2.0 (CS17–CS29; one module per category in scripts/verify/cs12/csNN.py, standard library only)
```
After changing any engine: rebuild corpus → SymPy verify (`--stamp`) → `verify_steps.py` → vitest → E2E; bump the engine `version` and `DATASET_VERSION`. A new step kind needs a checker in `verify_steps.py`, a label in both languages and an entry in `schemas/exercise.schema.json`.

## Conventions
- A page opens through `ui/arrive.ts` (top, title, focus on the heading, place on "Back"); a new page only needs `PageHeader`. Formulas get their form for screen readers from `ui/mathRead.ts`.
- A page that only names categories imports `engines/catalog.ts`; generators come through `engines/load.ts`, formulas from `ui/math.tsx`, titles from `ui/learn/names.tsx` (`catalog.test.ts` keeps both away from Home). Parts loaded on demand go through `later()` of `ui/later.ts`, never React's `lazy` alone.
- A button that loads something before it opens a page asks `stillHere()` (`ui/arrive.ts`) first: the reader may have gone on. A number, size or sign in an Arabic text is held together (`turned()` in `scripts/learn/model.ts` checks lessons and `src`).
- Three print designs (`PRINT_DESIGN` in `src/pdf/layout.ts`): a change of a page needs a new design number; stored workbooks keep theirs (hashes in `workbook-design.spec.ts`).
- One Arabic word for one thing (`bilingual-terminology.md` of algevia-lesson-authoring), British English; a dataset is not rewritten for a word (`publishedAr`).
- Node runs `.ts` scripts directly (type stripping): imports use `.ts` extensions; no enums/namespaces/parameter properties (`erasableSyntaxOnly`).
- Code in `app/frontend` is formatted by Prettier and linted by ESLint; CI fails otherwise (AUD-017). The 2026-12-01 reformat is in `.git-blame-ignore-revs`.
- Every UI string in both languages (`src/i18n/strings.ts`); math stays LTR-isolated and rendered by KaTeX with its own fonts.
- Tests/tools write results to the git-ignored `reports/local/latest/` (AUD-018, `app/frontend/scripts/evidence.ts`); a test run must leave `git status` clean (gate `clean-tree` row, CI step). Tracked evidence under `reports/` changes only on purpose: `ALGEVIA_EVIDENCE=1 <command>`, a full `build-corpus.ts`, or a full `verify_corpus_sympy.py --stamp`.
- `[hang-guard] <test>: still running after N s` in a unit run names code that never yields (an endless loop or search; `testTimeout` cannot stop it): fix that code, never raise the limit (AUD-031, `tests/unit/support/hang-guard.ts`).
- Docs: update `docs/PROGRESS.md` (results actually run), `docs/DECISION_LOG.md` (decisions), `docs/ROADMAP.md` (tasks). Test counts belong in PROGRESS with their date, not here. Never report a check as passed unless it ran.

## Environment quirks (owner's Windows machine)
- Project-local Python 3.12 with SymPy in `runtime\python312` (git-ignored); system Python lacks SymPy. Run tooling with `-I`; scripts that use multiprocessing need an `if __name__ == "__main__"` guard when wrapped.
- Git Bash rewrites `/Algevia/` in env vars to a Windows path: prefix with `MSYS_NO_PATHCONV=1`.
- No GitHub CLI installed; Git Credential Manager handles pushes (account `HussamAltalhi`). Public API (`api.github.com`) works unauthenticated for this public repo.
- A previous disk silently corrupted files with unchanged size/timestamps; if a tracked file behaves oddly compare `git hash-object` with the index.
- Restricted networks: the lockfile already uses `esbuild-wasm`/`@rollup/wasm-node` overrides and Tailwind 3.

## Definition of Done
Change matches the hard rules · `regression-gate` verdict SAFE (all required checks actually ran and passed) · tests added for fixed defects · docs/decision log updated · no private data in the diff · owner told (in their current language) what changed, what was verified and what was not.
