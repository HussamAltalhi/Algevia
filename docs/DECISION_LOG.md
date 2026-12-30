# Decision Log

Format: ID · date · decision · reason · status. Superseded decisions are kept and marked.

## Owner decisions (V2.0 specification)
- **O-01** 2026-11-25 · Database-free architecture; JSON storage. *Partially superseded by O-09 for private learning data only; corpus remains JSON.* Supersedes the previous phase's SQLite research/lexicon databases (**superseded**, data exported).
- **O-02** · PDF only for Sudoku and crosswords. *Active.* Supersedes general workbook PDFs (**superseded**; historical PDFs preserved in archive).
- **O-03** · 51,000-exercise approved corpus (C01-A…C14). *Active.*
- **O-04** · Required Arabic fonts Aref Ruqaa, Aref Ruqaa Ink, Baloo Bhaijaan 2. *Active.*
- **O-05** · Static GitHub Pages target, zero cost; no deployment without approval. *Superseded by O-06.*
- **O-06** 2026-11-30 · Public repository `HussamAltalhi/Algevia` (personal account); every push to `main` deploys to GitHub Pages through GitHub Actions after the full CI gate; pull requests are validated, never deployed. Replaces the manual confirmation-phrase workflow. *Active.*
- **O-07** 2026-11-30 · Before the first public push, one line in `app/frontend/scripts/audit-public.ts` that contained an organisational e-mail-domain pattern was replaced in the three local commits that contained it (messages, dates and authors unchanged). The original history is kept only locally (`backups/git-history/*.bundle` and branch `local-backup/original-history`, never pushed). *Done.*
- **O-08** · Licence for own code and content not chosen yet (options in `README.md`). *Open.*

- **O-09** 2026-12-09 · Owner approved GitHub Pages + Cloudflare Workers + D1 for personal use, with optional IndexedDB for offline personal data/sync. Keep the static verified JSON corpus and offline practice; cloud stores private mutable learning records only. Free tier, one owner, no public registration, no paid runtime, no change to PDF/corpus rules, no private data committed. Approval is for the architectural direction and roadmap, not production provisioning or deployment. See CL-001–CL-010 in `docs/ROADMAP.md`. *Active; implementation pending.*

## Engineering decisions
- **D-01** Stack: React 19 + TypeScript 5.8 + Vite 6.4 (not 7/8: newer Vite requires esbuild/rolldown native versions blocked by the proxy). Tailwind **3.4** (v4 needs native oxide/lightningcss).
- **D-02** Native-binary npm packages are blocked (403) → `esbuild-wasm` and `@rollup/wasm-node` through npm `overrides`. Build ~17 s; acceptable.
- **D-03** Exact arithmetic with BigInt rationals (`src/core/rational.ts`) instead of math.js (smaller, exact, no float paths).
- **D-04** Legacy linear-equation AST adopted unchanged → legacy volumes importable; 5,852 legacy exercises preserved.
- **D-05** Corpus chunk size 250 records (0.25–0.7 MB per file): measured load + first render ≤ 1.1 s for 5,000-item batches; IDs encode category/level/index so a single chunk is located from manifest id ranges.
- **D-06** Pagination (25–250/page) instead of row virtualization: rows have highly variable height (matrices, expanded solutions); measured interaction times are well within targets.
- **D-07** No shadcn/ui: requires CLI/registry + Radix; equivalent accessible primitives written with Tailwind + Lucide.
- **D-08** PDF via pdf-lib + fontkit with **glyph outlines** (fontkit shaping + GPOS positions) because pdf-lib text embedding drops GPOS offsets (measured; breaks dots in Aref Ruqaa/Noto Naskh). Trade-off: non-selectable PDF text.
- **D-09** Hash-based routing for Pages (no 404 fallback needed).
- **D-10** Service worker hand-written (no Workbox/vite-plugin-pwa) to keep dependencies minimal; `ignoreVary` required (found in testing).
- **D-11** Difficulty for categories without an approved distribution: 20 % per level. C13/C14: 5/15/30/35/15 (approved).
- **D-12** Sudoku 4×4 offers only L1–L2: all unique 4×4 puzzles are solvable by naked singles, so higher levels cannot be honestly labeled.
- **D-13** Generated (non-corpus) exercises get content-derived IDs `G-<cat>-L<n>-<fingerprint>`; favorites of such items store seed + level for exact regeneration.
- **D-14** Crossword difficulty = grid size, word count and max length (L1 9×9/6–8 words … L5 15×15/16–22 words); dictionary entry difficulty is a documented length heuristic.
- **D-15** Batch quantities offered: 10, 20, 50, 100, 500, 1,000, 5,000 + custom (spec list partially lost) — *pending owner confirmation*.
- **D-16** Dataset committed to git as a separate commit (`d9e1616`) so it can be dropped before pushing if the owner prefers regenerating in CI.
- **D-17** Programming, digital-logic, SQL and additional puzzle categories are **not** implemented (candidate categories only; no approved quotas). Navigation shows only implemented modules.

- **D-18** 2026-11-30 · `ci.yml` is reusable (`workflow_call`) and is the gate of `deploy-pages.yml` (validate → build → deploy → smoke); minimal per-job token permissions; official actions at current majors (checkout v7, setup-node v7, setup-python v7, configure-pages v6, upload-pages-artifact v5, deploy-pages v5, upload-artifact v7). Pages base path comes from `actions/configure-pages`.
- **D-19** 2026-11-30 · Seven project skills in `.claude/skills/` (`docs/SKILLS.md`); the proposed `exercise-catalog` skill is merged into `math-integrity`; `pages-release` is owner-only (`disable-model-invocation`).
- **D-20** 2026-11-30 · Commits use the GitHub no-reply address of the owner's account (repository-local Git config); no personal e-mail in public history.
- **D-21** 2026-11-30 · Local audit evidence (`reports/ALGEVIA_CURRENT_STATE_AUDIT.*`, `reports/current-state-audit/`, `reports/local/`) and `scripts/library/` stay git-ignored: the former contains machine/security-software details, the latter is unreviewed and partly damaged (AUD-004).
- **D-22** 2026-11-30 · Worked-solution steps are verified by `scripts/verify/verify_steps.py`: standard library only (exact `Fraction`), so it is independent of both the TypeScript engines and SymPy and runs anywhere. Equation steps must preserve L − R exactly (not merely the solution, which is too weak when x = 0); formula shapes are checked as text where values cannot distinguish them (A = A⁻¹, nilpotent A). Every step kind needs a checker; sensitivity is guarded by a mutation test. Ambiguous-but-correct notation is reported as notes, not failures (R-007).
- **D-23** 2026-11-30 · UI language fonts are applied with `[lang|='ar']` / `[lang|='en']` attribute selectors, never `:lang()`, so they cannot reach KaTeX's internal spans (AUD-005).
- **D-24** 2026-11-30 · Batch rows are a wrapping flex line whose question width is driven by the formula only (`contain: inline-size` on other children): answer/solution stay beside the question when it fits and wrap below it otherwise — chosen over a viewport breakpoint because it adapts per row, language and zoom. `.math` keeps `overflow-x: auto` (genuinely wide formulas scroll in their own box); padding + equal negative margins absorb KaTeX's 2 px strut and tall delimiters without moving layout (AUD-006).
- **D-25** 2026-11-30 · "Mixed" corpus batches allocate the requested quantity over the levels in proportion to the exercises each level publishes (largest-remainder method, never more than a level holds, shortfalls redistributed), then interleave with the seeded RNG. Fixed-level batches keep their previous algorithm so existing seeds reproduce the same exercises (AUD-007).
- **D-26** 2026-11-30 · Every page renders inside an error boundary (retry, dashboard link, technical details; resets on route change) and the batch importer requires every field the views read. Fault-injection E2E instead of a test hook in production code (AUD-008).
- **D-27** 2026-11-30 · An imported batch is untrusted even when well formed. The engines' verifiers recompute `answer.value` but never read the displayed text (measured: an edited `answer.latex` still verified), and corpus records come from the legacy import so they cannot be regenerated. Therefore: published ids are compared with the published record, `G-` ids with the exercise regenerated from their seed (id re-derived from the fingerprint), comparing all content with sorted keys; one failing record refuses the whole file, with a localized reason. When the published copy cannot be fetched (offline, category not downloaded), the independent verifier replaces the file's verification claim and the record is visibly flagged "answer only" — offered instead of refusing, because offline use is a core requirement. The marker (`provenance.importCheck`) exists only in the app and is stripped on export. Consequence accepted: exports made before a corpus rebuild or engine version bump are refused (R-011) (AUD-012).
- **D-28** 2026-12-01 · Dataset versioning by content, not by cache name. Chunk URLs carry `?v=<first 16 hex of SHA-256>` (immutable entries, cache-first stays fast and needs no network for downloaded data); manifests are revalidated and served network-first, the stored copy only offline; the app hashes each chunk against its manifest and refuses a mismatch, which makes any cache mix-up visible instead of silent. The cache name `algevia-data-v2` is kept: renaming it per dataset version would orphan every existing download and still not tell the worker which version is current. Downloads made before versioned URLs remain usable offline via an unversioned fallback checked by the same hash, and Settings offers "Update". Chosen over network-first chunks (re-downloads data the user stored for offline use) and over per-version cache names (R-004).
- **D-29** 2026-12-01 · Run results and tracked evidence are separate. Tests and tools write to the git-ignored `reports/local/latest/`, which has the same layout as `reports/` (`data/`, `screenshots/`, `pdf-samples/`, `visual/`); one helper (`app/frontend/scripts/evidence.ts`, mirrored in the SymPy verifier and `scripts/windows/_common.ps1`) decides the folder. The tracked evidence changes only on purpose: `ALGEVIA_EVIDENCE=1` on the command, or a tool that rewrites the published data the evidence describes — a full corpus build (its log) and a full SymPy run with `--stamp` (its report, written together with the manifest stamps). Partial runs (`--only`, `--sample`, `--out`) never replace tracked evidence: a partial SymPy report used to overwrite the full one, and `test_published_corpus_report_passed` then failed. Enforced twice: the gate runner hashes the working tree before and after its checks (`clean-tree`), and CI fails if a job leaves `git status` non-empty. Chosen over untracking the volatile files (would delete published evidence the reports cite) and over restoring with `git restore` after each run (manual, easy to forget, and it also discarded intended edits under `reports/`) (AUD-018).
- **D-30** 2026-12-01 · E2E tests that fake a failure of the app's own requests with `page.route()` run with service workers blocked (`test.use({ serviceWorkers: 'block' })`) and assert that no worker controls the page: the app's worker answers font and data requests itself (cache-first, or its own fetch), out of the route's sight, so whether the fake failure applied depended on whether the worker had taken control yet (deploy run 46598673436). Offline behaviour keeps being tested with the worker active and `context.setOffline()`, which also applies to the worker (`offline.spec.ts`, `robustness.spec.ts`). Chosen over re-running failed jobs (hides the race) and over `context.route()` (Playwright documents the same limitation for it).
- **D-31** 2026-12-01 · Determinant equations write out the expansion with x before the linear form (owner approved the rebuild, R-008). 2×2: the evaluation steps `det2.formula` → `det2.substitute` → `det2.products` with the entries containing x; 3×3 (one unknown entry): the cofactor expansion along the row or column through x — the one with more zeros, the row on a tie — so every minor is numeric, the line stored in `data.line` as for evaluations. The existing step kinds are reused (labels already in both languages); `verify_steps.py` checks them on entries as linear forms in x and requires the expansion before `\det = ax + b`. The engines' versions (2.1.0) and the dataset version (2.1.0) are bumped as the procedure requires, which changes `generatorVersion` in all 10,000 C01 records: batch exports with C01 exercises made before the release are refused on import (R-011), accepted. `handwritingIntensity` keeps following the step count (moderate → heavy for the 2,996 equations). Chosen over new deteq-specific step kinds (more translations and checkers for the same mathematics) and over expanding 3×3 equations along the line with most zeros regardless of x (minors would contain x).
- **D-32** 2026-12-01 · The licence check fails (exit 1) when any installed package — runtime or development only — has a licence expression outside the allow-list, or none; it names each one. A license is accepted by reviewing it and adding its expression to the allow-list (script and `docs/OPEN_SOURCE_POLICY.md`), not by per-package exceptions, so the policy stays one list. Development-only packages are included because the policy covers all tooling and "unreviewed" is the condition, not "shipped". `Check-Licenses.ps1` still writes the SBOM before failing, so the inventory is available for the review (R-012).
- **D-33** 2026-12-01 · The unit suite has a hang guard besides `testTimeout` (AUD-031). Vitest's timeout is a timer on the test worker's event loop, so code that never yields (an endless loop, an exhaustive search) blocks it: the run never ends and its processes stay behind — on 2026-11-25 a run spent 23.6 CPU-hours in the Sudoku solver proving that a grid with two 5s in one row has no solution, before its early contradiction check existed. A setup file starts one watchdog thread per test worker; the worker records what it is running (loading a test file, a test, the hooks after it) in shared memory, and once that has run longer than the hang limit (testTimeout + 30 s = 150 s) the thread prints its name and ends the worker, so Vitest fails that file and the run finishes. Chosen over a reporter in the main process (measured: a blocked worker never sends the update that names the running test, not even the results of the tests before it) and over a wrapper with a deadline for the whole run (waits for the whole budget, cannot name the test, and every caller must use it). The limit is never raised to get a run green; the named code is fixed. Vitest's own watchdog already ends the workers when the main process is stopped. `Rng.nonzero` over [0, 0] and `Rng.int` over more than 2³² values throw instead of drawing forever; no generator called them that way (the corpus rebuilds byte-identically).
- **D-34** 2026-12-01 · Practice-page state lives in memory for the open tab (AUD-013): each practice page (Mathematics, Mixed Practice) restores its batch, shown answers and solutions, mode, filters, page, single-exercise position, selection and form when the user comes back. Not in LocalStorage (reserved for small settings; a 5,000-exercise batch is megabytes) and no database; a reload starts afresh, and saved batches remain the JSON export files — an in-app list of them waits for the owner. "Generate new exercise" in single mode inserts after the current exercise and shows it; when the new exercise does not match the active filter the filter is cleared rather than hiding it (AUD-019). The theme icon and toggle derive dark mode from the settings and the computer's setting (followed while the app is open), never from the page's classes during render (AUD-010).
- **D-35** 2026-12-01 · A batch file refused on import because records differ from their trusted copy (R-011) offers the current version of those exercises when every refused record has one: the published record with the same id, or the exercise regenerated from the same seed with the current generator (its id re-derived from the fingerprint). The file's content is never used: the trusted copies replace the refused records in file order, an exercise held twice is kept once, nothing loads until the user accepts, and the replaced records are marked "current version" (`provenance.importCheck: "current"`, never exported). The offer does not try to tell an older export from an edit — both name an exercise by its id or seed, and the trusted copy is correct either way; the notice says "exported before the exercises were updated, or edited". A refused record without a counterpart (unknown id, an id naming another category or level than the record, offline verifier failure) still refuses the whole file. Chosen over accepting older versions as they are (would show text that is no longer checked, D-27) and over comparing `generatorVersion` to decide (the file can claim any version).
- **D-36** 2026-12-01 · Code quality checks in CI (AUD-017). ESLint with `@eslint/js` and `typescript-eslint` recommended rules (not the type-aware set: it would double the lint time for little gain while `tsc` runs anyway) and `eslint-plugin-react-hooks` recommended rules on the source; errors fail, and the existing 35 findings were fixed rather than disabled. Prettier with single quotes and 120 columns (the width the comments already wrap at); the one-time reformat is its own commit, proven layout-only by comparing the production build, and listed in `.git-blame-ignore-revs`. Published data is validated against JSON Schemas (draft 2020-12, Ajv in strict mode) kept in `app/frontend/schemas/`: structure only, strict (`additionalProperties: false`, per-category `data` and `answer.value`, integer answers except the Gauss-Seidel approximation, step kinds limited to those with labels, `verification.passed` true, no in-app `importCheck` marker, the SymPy stamp required in every category manifest), and every JSON file in the data folder must be reached through a manifest. Chosen over checking the schemas in the browser importer (would ship Ajv to every user; the importer keeps its own checks and the AUD-012 comparison with the trusted copy) and over extending the inventory script (one independent tool per question: the inventory checks counts and checksums, the schemas check shape). Scope: `app/frontend` only; the Python tools and the root `.mjs` scripts are not linted. Tool versions are pinned exactly and at least two weeks old.
- **D-37** 2026-12-01 · A category manifest's `subcategories` describes the published records: the subcategories they carry, legacy imports included, in order of first appearance (level 1 → 5), written by the corpus builder from the records and required by `validate-data.ts` to match them exactly (R-006). An engine's own `subcategories` lists what it can generate (C13/C14: every form × 2x2/3x3, as their exercises are named). The 10 wrong published manifests were corrected in place — the `subcategories` field only, the file format and every other byte kept — instead of a full rebuild with a new SymPy `--stamp`: no record changed, so the existing stamps stay true, and a scratch rebuild with the new builder shows the same lists. `DATASET_VERSION` stays 2.1.0: it versions the records (chunk URLs and download status follow the chunk checksums), and none changed.
- **D-38** 2026-12-02 · Font loading is one shared operation per face (AUD-023): `loadFont` returns the in-flight promise to every caller while a face loads (the app shell and the typography page both ask for the chosen font) and forgets it once settled, so a failed face can be tried again. Components read a face's status with `useSyncExternalStore(onFontStatus, …)` rather than a render-time read plus a later subscription, which missed a load that finished in between. Chosen over keeping two loads and ignoring a "failed" that a later "loaded" replaces (the flash is the defect, and a real failure must still show) and over loading fonts only from the app shell (the page also loads a font the user is previewing).
- **D-39** 2026-12-02 · Interface polish (AUD-022, AUD-024, AUD-025, AUD-026). Form controls and bordered buttons get their own border colour `--control` (≥ 3:1 against surface and background in both themes, WCAG 1.4.11); card and table borders keep `--line`, because decorative borders carry no information. Touch targets grow to 44 px only under `(pointer: coarse)`, so desktop density is unchanged. The skip link moves the focus with script: the hash router owns `#…` URLs. Every interface text comes from `strings.ts` and a unit test scans the components for literal text; names that read the same in both interfaces stay as they are (the endonym "English" in language menus, Markdown, LaTeX, JSON, PDF, px, the English typography sample). Messages that outlive a render are kept as keys and translated when shown; import errors carry a code. "Reset to defaults" asks with the browser's own confirmation dialog (accessible, translated text, no new component) and keeps the interface language: resetting it would leave a user who does not read Arabic in an interface they cannot read. The dashboard's offline card follows `controllerchange` instead of reading the controller once.
- **D-40** 2026-12-02 · Large practice pages are laid out lazily by the browser (R-013): every exercise row has `content-visibility: auto` and an estimated height (`contain-intrinsic-size: auto <estimate>`, `src/ui/rowEstimate.ts`), so with every solution open a 250-row page lays out only the rows near the viewport; the rest keep their place, stay in find-in-page and the accessibility tree, and print in full (`content-visibility: visible` in print). The estimate is a linear fit on 2,880 measured rows (question lines, answer lines, worked steps and their matrix lines; separate coefficients below 768 px; scaled with the interface scale); without it the page grew by ~20,000 px while scrolling and a jump to the end missed the last row. Profiling showed the cost was the browser's layout of ~4,500 formulas (4.4 of 5.4 s), not KaTeX (< 0.5 s) or React (0.6 s), so the formula cache and the rendering were left as they are. Chosen over rendering solutions in batches over several frames (the same total work, a longer wait for the last rows) and over a virtualised list (rows removed from the DOM leave find-in-page and printing, and need far more code). If the row layout changes, the coefficients should be fitted again (method in `docs/PROGRESS.md`, R-013).
- **D-41** 2026-12-02 · PDF workbooks (AUD-020). An appended answer key is drawn into the same pdf-lib document as the puzzles instead of being merged from a second file: page numbers run 1..n and the Producer/Creator metadata is the same in the combined and the separate PDFs (a separate key file numbers its own pages from 1). Crosswords offer 1 or 2 per page; with 2, a crossword takes a half page when its grid (cell ≥ 14 pt) and wrapped clues fit there, otherwise it gets a page of its own and the next one starts a new page (`placeCrosswords`, `src/pdf/layout.ts`); the answer key uses the same layout. When fewer unique puzzles than requested are produced, the PDF holds what was produced and the Workbook page says so; an empty PDF is never built.
- **D-42** 2026-12-02 · PDF text direction is resolved per word (R-014): `visualRuns` (`src/pdf/bidi.ts`) applies UAX #9 to one word of a right-to-left line — Arabic letters drawn by the Arabic font (which orders them), ASCII digits and Latin letters as left-to-right runs, neutrals taking the line direction unless between two Latin runs, right-to-left brackets mirrored; everything but Arabic letters is drawn with the Latin font, because the Arabic font files are Arabic-only subsets. Words are still placed right to left by the caller; no Arabic clue has two Latin words in a row, so no run crosses a space (a full bidi pass was not needed). Visible change: Arabic clue numbers now read "1." from the right, as in a browser. fontkit's NULL mark-anchor crash (R-015) is guarded at run time on fontkit's own GPOS processor (`src/pdf/fontkitFix.ts`) instead of patching `node_modules`; behaviour matches HarfBuzz (the subtable does not apply).
- **D-43** 2026-12-02 · Owner decision (R-016): in PDFs Aref Ruqaa Ink is drawn with the outlines of Aref Ruqaa — the same letterforms, in black. Aref Ruqaa Ink is a colour font (COLR/CPAL, the only one of the 15 PDF Arabic fonts); fontkit returns empty outlines for it, so its Arabic text was invisible. Chosen over removing it from the PDF list and over drawing colour layers (not supported by fontkit; new work). The choice stays in the menus; the Workbook and Typography pages state that PDFs print it in black; the interface keeps the colour font (O-04 unchanged).
- **D-44** 2026-12-02 · Narrow screens (R-010). (1) `MathTex` renders a formula's top-level `\qquad`/`\quad` pieces as separate KaTeX renders joined by a real space whose width (word-spacing, in KaTeX_Main at the formula size) equals the separator, so the pieces wrap like words and the space vanishes at a line break; a formula that fits looks as before, the data is unchanged, copying and export still use the original LaTeX. Chosen over KaTeX `\allowbreak` (the `\qquad` would stay at the end of the first line and add a scrollbar) and over shrinking formulas to fit (smaller digits for the owner reading off a phone). (2) Systems of equations (`\left\{\begin{array}{rc…l}`) are wrapped in `\htmlClass{math-sys}`; KaTeX `trust` changes from `false` to a function that allows only `\htmlClass` with exactly that class — `\href`, `\htmlStyle`, `\htmlId`, `\htmlData`, `\includegraphics` and any other class stay refused, so imported data can at most add that class. Below 768 px its column gaps are 0.15em (about TeX's own space around + and −) instead of the global 0.45em; matrices keep 0.45em.
- **D-45** 2026-12-02 · Owner decision (AUD-030, option "rows only"): in compact density, a batch page whose exercises all share an instruction shows it once above the table (linked with `aria-describedby`), and the id/level/favourite line is one text line high; comfortable and expanded densities, the detailed-solutions view and pages with different instructions are unchanged. Reorganising the controls above the list (needed for ≥ 8 one-line rows on first load) was offered and not chosen. The R-013 row estimate subtracts the measured heights (wide 20 + 25 px, narrow 15 + 20 px) instead of being refitted.
- **D-46** 2026-12-04 · Owner decision (R-017, "fold + shrink to fit"): below 768 px the batch row has no number column — number and selection box are placed at the start of the id line by CSS (DOM and cell order unchanged for screen readers) — and a formula still wider than its space is drawn smaller to fit, never below 81 % of its size; a wider one is drawn at 81 % and scrolls in its own box. Formulas that fit keep their size; wide screens are unchanged and nothing is observed there (observing every formula on a wide screen changed nothing visible but disturbed the ink-clipping probe's timing, 3–4 false "cuts" per run). Implementation: one IntersectionObserver (margin 25 %, inside the content-visibility layout margin, so skipped rows are never forced into layout), one ResizeObserver, a refit on font load and on content change, a media-query listener for crossing 768 px. Alternatives measured and not chosen: folding only (half the questions still scrolled, up to 73 px), tighter matrix columns (little effect). The R-013 row estimate was checked, not refitted.
- **D-47** 2026-12-04 · Brand assets (AUD-028) are derived from the existing mark `public/icon.svg` — no new logo, colour or wordmark: PNG icons 192/512 ("any", transparent corners), maskable 192/512 (full-bleed, mark scaled to 88 % so the "+" stays inside the 40 % safe radius), Apple touch icon 180 (opaque), link-preview image 1200 × 630 (mark, both names, both taglines; Inter and Baloo Bhaijaan 2, self-hosted). They are generated by `scripts/build-brand-assets.ts` in the test browser and committed; the build copies them, CI does not regenerate. The public-artifact audit allows PNG only for these six names. Link previews need absolute URLs: the Pages workflow passes `ALGEVIA_SITE_URL` (the `base_url` of `actions/configure-pages`), validated as https by the build; other builds use relative URLs. Not precached by the service worker (only the install prompt and link previews use them). The preview image is a composition the owner may want to change; it is regenerated by editing the script.
- **D-48** 2026-12-09 · Cloud architecture for O-09 (CL-001, `docs/cloud/ARCHITECTURE.md`): a separate Worker package `cloud/worker` (TypeScript, `/v1`, no framework or ORM) and one D1 database for private learning records; the frontend cloud module `app/frontend/src/cloud/` is loaded lazily and only when the build sets `ALGEVIA_API_ORIGIN` (repository variable, validated https origin, added to CSP `connect-src` only then) **and** the owner switches it on. Default builds keep today's CSP, create no IndexedDB database and make no external request. The corpus never enters D1. *Design; implementation from CL-002.*
- **D-49** 2026-12-09 · Owner sign-in (`docs/cloud/AUTHENTICATION.md`): GitHub OAuth App web flow with PKCE (S256) and `state`, code exchanged by the Worker, owner = GitHub numeric id held as a Worker secret, then a Worker-issued opaque bearer token (SHA-256 stored in D1; idle 30 days, absolute 90 days, revocable per device). No cookies on API calls, because `github.io` and `workers.dev` are separate sites (Public Suffix List) and Safari/Firefox block third-party cookies by default. Rejected: Cloudflare Access (needs a zone in the account, cookie-based, preflight 403), shared secrets, magic links; Google OIDC is the fallback; passkeys deferred. No unauthenticated D1 writes. *Design; implementation CL-003.*
- **D-50** 2026-12-09 · D1 schema and sync (`docs/cloud/DATABASE_DESIGN.md`, `docs/cloud/OFFLINE_SYNC.md`): no users table; exercises referenced by `(exercise_id, fingerprint, generator_version)` + dataset version or seed; attempts append-only; mistake bank, review schedule and exam results derived, not stored; collections and saved batches merged; tombstones as `deleted_at` (180 days); a global `rev` change feed; client mutations with ULIDs, idempotency log (30 days), last-writer-wins on `(changed_at, device_id)` except notes (conflict copies). Tables are created by the phase that needs them. Existing favourites/settings migrate only on explicit opt-in, LocalStorage is never cleared, and only an allow-list of settings syncs. *Design.*
- **D-51** 2026-12-09 · Skills for the cloud track: new `algevia-cloud` (Worker, sign-in, CORS/CSP, secrets, operations, free tier, backups), `algevia-d1` (schema, migrations, SQL) and `algevia-sync` (IndexedDB, outbox, local migration); `offline-architecture` keeps guarding the static app and corpus and now names the O-09 exception; `regression-gate` maps `app/frontend/src/cloud/` to typecheck/unit/build/audit/E2E and leaves `cloud/worker` for manual review until CL-002 adds Worker checks. Separate skills for auth and operations were merged into `algevia-cloud` (one small single-owner surface); a learning-analytics skill is deferred to CL-006, when there is code to guard. *Active.*
- **D-52** 2026-12-09 · CL-001 final review (independent reviewer, 20 findings; `docs/cloud/CL-001_READINESS_REPORT.md` §3) revises D-49 and D-50. **Sign-in:** every Pages site of the account shares the origin `hussamaltalhi.github.io`, so browser storage is not private to Algevia; the single long-lived bearer token is replaced by a 15-minute in-memory access token (HMAC, carries the epoch) and a rotating refresh token whose use must be signed by a non-extractable WebCrypto key; reuse of an old refresh token revokes the session. Residual in-browser risk accepted as an owner condition (no third-party scripts on the account's other Pages sites). **Sync:** push until the outbox is empty before any pull; `superseded`/`conflict` return the server row; last-writer-wins compares the tuple `(changed_at, device_id)`; coalescing keeps the earliest outbox position; missing parents, mutations older than the tombstone horizon and future timestamps are per-mutation `rejected`; `since=0` is a snapshot that never returns `410`; `meta.epoch` changes on every restore and devices re-push and re-snapshot. **Simpler schema:** no `mutations` log (idempotency from insert-by-id, guarded upserts and a stored `mutation_id`), no `devices` table or endpoints (a signed-in browser is a `sessions` row), no indexes without a server query (`attempts_ref_time`, `attempts_session`, `notes_ref` dropped), no `meta.schema`; 13 tables. **Change feed:** one statement per table in a read `batch()` (D1 allows at most 5 `SELECT` terms per compound statement, so no 9-way `UNION ALL`). Estimates now ≈ 6 rows written per attempt (was 13). The IndexedDB default-off E2E guard does not exist yet and is added in CL-002. *Design.*
- **D-53** 2026-12-09 · CL-002 local Worker and D1 foundation (`cloud/worker/`, local only, nothing deployed or provisioned). Separate package and lockfile; development tools only, pinned: `wrangler` 4.172.1, `miniflare` 5.20261207.1, `esbuild` 0.28.2, `vitest` 4.1.12, `typescript` 5.8.3, `@cloudflare/workers-types` 5.20261207.1, `@types/node` 22.15.30, `prettier` 3.10.1 — the deployed Worker would have no runtime dependency. D-02 no longer blocks: the native `workerd` and `esbuild` packages downloaded on 2026-12-09. Tests drive Miniflare directly (its v4-options converter) with an in-memory local D1 instead of `@cloudflare/vitest-pool-workers` 0.23.0, which pins an older Wrangler (4.124.0) and an alpha Miniflare, i.e. a second `workerd`; migrations are also applied through the real Wrangler CLI (`--local --persist-to` a temporary folder). `wrangler.jsonc` is local-only (no `account_id`, no routes, `workers_dev: false`, all-zero D1 id, `CLOUD_MODE` "off"), enforced by `scripts/check-hygiene.mjs`; `npm run deploy` refuses to run. Request order: configuration (invalid → 503, fail closed) → route (404) → preflight → method (405) → cloud mode (503) → owner (401) → validation → handler; until CL-003 the owner check denies every request, so private routes answer 401 before any body is read or D1 is touched, and their handlers (501 `not_implemented`) are unreachable; sign-in routes are not registered (404). Validation is strict (unknown fields rejected, field path in messages, never values) and no sync entity is enabled yet. Logs: route name, method, status, error code, duration only. New errors `500 internal_error` and `501 not_implemented`. Migration 0001 creates `meta` with an integer, non-negative `CHECK`. Measured on local D1 (synthetic): 6 rows written / 5 read per attempt mutation with a new exercise reference, 4 / 5 with an existing one; 174 bytes per attempt, ≈ 135 per reference; 300-statement batch succeeds (local median 14 ms); empty change-feed probe 9 rows read; validation of a 100-mutation body 0.38 ms median. Gate checks `wtypecheck`, `wformat`, `wtest`, `whygiene`, `wlicenses`; CI job `worker` (no Cloudflare credentials) — it also runs in the Pages deploy's validation, since that reuses `ci.yml`. Reviewed licence exception: `@img/sharp-*` (libvips, LGPL-3.0-or-later) pulled in by Miniflare for local image bindings, never bundled or deployed. Default-off E2E guard added to `app.spec.ts` (unchanged CSP, no IndexedDB database, no cross-origin request). *Active (local).*
- **D-54** 2026-12-09 · Owner sign-in implemented locally (CL-003; owner chose **GitHub OAuth**, revising D-49/D-52 only where stated). **Flow:** OAuth App web flow, no scope, `allow_signup=false`, PKCE S256 between Worker and GitHub, `state` + nonce + the browser's S256 challenge sealed in a 10-minute `__Host-` cookie (AES-GCM, `STATE_KEY`, cleared after one use); the Worker exchanges the code, reads `/user`, **revokes GitHub's token at once** (never stored, logged or sent to the browser) and compares the numeric id with the secret `OWNER_GITHUB_ID`; only the owner gets a 120-second one-time code in the URL fragment, redeemed by the same tab with its PKCE verifier and a new non-extractable ECDSA P-256 public key; `login_handoffs.state_hash` is UNIQUE (one hand-off per sign-in attempt). Errors return as `#/settings?cloud_error=not_owner|denied|state|provider` (the API's 403 `not_owner` row becomes this redirect). **Sessions:** access token `a1.<session>.<expiry>.<epoch>.<HMAC>` (15 min, memory only); **every private request also reads the session row and `meta.epoch` (one D1 batch, ≈ 2 rows) after the HMAC check**, so sign-out, revocation and restore take effect immediately instead of within 15 minutes — affordable for one owner; refresh token rotates on every use, needs a signature from the session key over method, path, session, timestamp (±5 min) and token; reuse or a lost race ends the session, an invalid signature changes nothing; 30 days idle, 90 days absolute. **Browser:** `src/cloud/` is compiled in only with `ALGEVIA_API_ORIGIN` (validated https origin, added as the single extra CSP `connect-src`; the default/Pages build contains none of it, checked by the audit) and loaded only after the owner turns it on in Settings; refreshes are serialised across tabs with Web Locks; API calls use `credentials: 'omit'`. **Tests:** fake GitHub (Miniflare outbound service) and a strict mock Worker in the browser; synthetic ids and keys only. Nothing registered, provisioned or deployed; the owner's later steps are in `docs/cloud/GITHUB_OAUTH_SETUP.md`.
- **D-55** 2026-12-09 · Offline-first sync of favourites and settings implemented locally (CL-004, authorised by the owner 2026-12-09; refines `docs/cloud/OFFLINE_SYNC.md`, see its §13). **Device:** IndexedDB `algevia-personal` version 2 adds `records` (one store keyed `<entity>:<key>`, not one per entity), `outbox` (ULID `seq` in creation order, ULID `mutation_id`; coalescing keeps the position but gives the entry a new mutation id), `attention` and `meta`; upgrades only add stores (the CL-003 `auth` store is kept); writes use strict durability; LocalStorage stays the source the UI reads and is mirrored by a diff (written before the IndexedDB commit, so a crash loses nothing). **Server:** migration 0003 exactly as designed; push decides in memory from one read batch and writes in **one** batch, then one read batch reports `applied`/`superseded`; last-writer-wins on `(changed_at, device_id)` with tombstones (a favourite tombstone keeps its reference); `epoch: 0` = first contact; `snapshot=1` continues a `since=0` snapshot so a long snapshot never meets `410`; 14 top-level setting keys with the same value rules as `sanitizeSettings` (`invalid_value` is a per-mutation rejection); `pdf` is one key. **Owner binding** = the build's API origin (one single-owner Worker per origin); data bound to another origin is shown as blocked, exportable, never merged. **Consent and migration:** nothing is sent before the signed-in owner sees the preview (counts, unresolved favourites, settings list) and ticks consent; "Export a copy first" uses the existing settings export; favourites merge as a union; display and font settings sync only on devices that opt in; "keep the account's settings" (default) holds this device's settings until the first complete pull and then sends only keys the account lacks (found by the two-browser E2E: sending them with `changed_at = 1` let the second device win ties by device id); removals of more than 20 favourites in one change wait for confirmation. **Local data:** sign-out pauses sync and keeps everything; session expiry keeps queueing; turning the cloud off keeps the database when it holds personal data (credentials removed) and deletes it only when empty; "Delete this device's sync data" is explicit and confirmed. Status `synced` only after a cycle completed against the server. **Tests:** the real Worker on an in-memory local D1 inside Playwright (`tests/cloud/real-worker.ts`), a fake GitHub (any request to the real one fails the test), synthetic data only. **Open for the owner:** (1) the CL-004 brief says no authentication token or credential in IndexedDB, while the approved CL-003 design keeps the rotating refresh token, session id and a non-extractable signing key in the `auth` store — CL-004 left this unchanged and keeps every credential out of the personal stores and exports; alternatives are memory-only sessions (sign in on every visit) or a weaker store; (2) rate limiting is still not implemented (CL-005 checklist).
- **D-56** 2026-12-09 · CL-004 security closure: **no credential in browser storage** (owner answer "Move them out" to the open point (1) of D-55; brief "CL-004 Security Closure and CL-005"). Assessment (`docs/cloud/AUTHENTICATION.md` §8): the CL-003 refresh token was Algevia-issued, rotated, 30/90-day, sender-constrained by a **custom** ECDSA scheme (not DPoP) with a device-specific non-extractable Web Crypto key — not a server secret — and both lived in IndexedDB `auth`, where script on the shared origin could use them and a copied profile carried them. **Decision:** the session (id, refresh token, access token) lives only in the memory of the tab that signed in; other tabs borrow 15-minute access tokens over `BroadcastChannel('algevia-cloud-session')` and only the holder refreshes; refresh rotation stays server-side with `prev_refresh_hash` (presenting the previous token revokes; any other wrong token is refused without effect); limits 4 h idle / 12 h absolute; reload, restart or closing the tab means signing in again; the custom signature, `public_key` and `key_jwk` are removed (migration `0004_memory_sessions.sql` drops CL-003 sessions — the only reviewed `DROP TABLE`); IndexedDB v3 deletes the `auth` store and `purgeLegacyCredentials()` runs on load; the outbox, records and attention items are kept and sync after the next sign-in. **Rejected:** HttpOnly-cookie BFF (preferred by RFC 10017, but `github.io`/`workers.dev` are public suffixes, so the cookie is third-party and Safari/Firefox block it; a custom domain is outside the approved free architecture), DPoP (RFC 9449: still a persisted key plus a replay cache writing to D1), keeping the custom scheme (custom protocols are disallowed). No non-exportable key remains, so no storage exception is needed. A sign-in during a running sync cycle now schedules one more cycle. **Tests:** Worker (rotation, replay, thief-first, race, guesses, limits, old fields refused) and E2E (every browser store dumped after sign-in/refresh/sign-out/expiry; reload, restart, copied profile; legacy purge; cross-origin; two tabs, one refresh; offline queue kept through re-sign-in).
- **D-57** 2026-12-09 · CL-005 operations and release readiness, **prepared locally only** (the brief authorises preparation and forbids provisioning, deployment, real credentials and merging). **Configuration:** `wrangler.jsonc` stays local-only; a tracked template `cloud/worker/deploy/wrangler.deploy.example.jsonc` (placeholders only, hygiene-checked) is copied to the git-ignored `wrangler.deploy.jsonc` with Wrangler environments `staging` (own D1 `algevia-personal-staging`, own OAuth App, app origin = a local build on `http://127.0.0.1:4174`; the Worker now accepts a loopback app origin, which the preflight refuses for production) and `production` (`algevia-personal`, Pages origin); both start with `CLOUD_MODE` off, use `workers_dev` only, `preview_urls` off and stored Workers Logs off. `scripts/preflight.mjs` checks a filled config offline and prints, never runs, the next commands; `scripts/new-key.mjs` pipes 32 random bytes into `wrangler secret put`; `scripts/verify-worker.mjs` is a read-only smoke test of a deployed Worker. **Credentials:** least-privilege API token (Edit Workers + D1 Edit, one account, no zones, short TTL) only in the owner's release shell; **no automated Worker deploys**, so no CI holds a Cloudflare token. **Frontend switch:** the Pages workflow passes the repository variable `ALGEVIA_API_ORIGIN` (unset = no cloud code, unchanged CSP) to the build and the public audit. **Costs:** limits re-verified 2026-12-09 (the Workers daily request limit is per account); D1 daily-limit errors become `503` with `Retry-After` until 00:00 UTC; no in-Worker rate limiter (it cannot protect the request quota and unauthenticated traffic never reaches D1); weekly manual monitoring thresholds; the preflight refuses paid or extra-product keys. **Backups:** `scripts/backup.mjs` (SHA-256 manifest, verify, restore into an isolated local D1 with `quick_check` — D1 refuses `integrity_check`); a real local drill with synthetic data passed (identical restore, accidental deletion recovered, corrupted/truncated/tampered/newer-schema backups refused); RPO minutes (Time Travel) / ≤ 7 days (weekly export), RTO ≤ 1 h. Owner steps: `docs/cloud/CL-005_RELEASE_GUIDE.md`.

- **D-58** 2026-12-09 · CL-005 **staging activated** (owner briefs "Staging Activation", "Cloudflare Authentication and Staging Deployment", "Complete Staging OAuth Integration"). **Accepted:** the owner's Cloudflare account (no payment method, Free behaviour) with a scoped Wrangler OAuth sign-in (`account:read user:read workers_scripts:write d1:write`) instead of an API token; `workers.dev` subdomain `algevia`; staging D1 `algevia-personal-staging` and Worker `algevia-personal-api-staging`; GitHub OAuth App "Algevia Staging" (no scopes, one exact callback, wildcard and Device Flow off) registered after the first deploy; `OWNER_GITHUB_ID` taken from GitHub's public API and piped; the client secret entered by the owner at a hidden prompt only. **Accepted behaviour:** GitHub asks for consent at every sign-in because the Worker revokes GitHub's token after the id check; a reload leaves the server session active until its 4 h idle limit. **Incidents:** a client secret exposed by an echoing prompt was revoked and replaced; Wrangler's sign-in made inside the packaged desktop app is invisible to other terminals (helper outside Git). **Fixes:** preflight checks placeholders only in the deployed environment and accepts a pending client id while `CLOUD_MODE` is off (`b554c70`); `verify-worker.mjs` reports an unreachable Worker instead of crashing; `dist-staging/` git-ignored. **Result:** PASS WITH CONDITIONS (`docs/cloud/CL-005_STAGING_REPORT.md`): deployed CPU p99 11.5 ms / max 15.1 ms against the 10 ms Free limit (0 errors) must be attributed and reduced before production; `not_owner` with a second GitHub account and the installed iPhone/iPad web app are unverified. Staging ends at `CLOUD_MODE` off. Production, merges, the repository variable and CL-006 stay unapproved.
- **D-59** 2026-12-10 · CL-005 Worker CPU optimisation (owner brief "CL-005 Worker CPU Optimization and Free-Tier Readiness"). **Cause (measured on Cloudflare):** D1 round trips and statements dominate Worker CPU (≈1.5–2.5 ms per round trip; a 100-mutation push ran ~500 statements in 4 round trips, 11.2–16.9 ms, 5/5 over the 10 ms Free limit); the per-request `readConfig` decoded the keys into new arrays, so the `CryptoKey` caches never hit; cold isolates add 3–6 ms in the runtime (a warm-up of our code at isolate start was measured and had no effect, discarded). **Accepted:** (1) configuration decoded once per isolate (key material only; no authorisation decision is cached; the session and epoch are re-read on every private request); (2) on the sync routes the owner's session/epoch statements lead the route's own first batch and are checked before anything else in it is used — the HMAC and expiry still come first without D1, and a revoked or old-epoch token still gets 401 before any validation error; (3) set-based push: one SELECT per table, one `meta.rev += n` with `rev − n + i` per planned mutation (the same numbers), one guarded `INSERT … SELECT` per table over one bound JSON array (`json_each`, mutation order), re-read inside the write transaction — 2 D1 queries per push; (4) session creation via `UPDATE … RETURNING` and the epoch inside the insert batch; refresh as one batch (rotate only when current and live; replay still revokes); (5) **push cap 100 → 50** (server `MAX_MUTATIONS`, app `PUSH_LIMIT`), the fallback named in the CL-001 readiness review, because 100-mutation pushes still reached 8.6–12.3 ms. **Result:** like-for-like benchmark p50/p95/p99/max 2.1/5.3/8.4/10.6 ms → 1.3/3.8/6.5/6.9 and 1.7/4.5/6.0/6.2 ms (two runs), cold isolates ≤ 8.3 ms, real staging callback 3.2–5.4 ms (was 6.9–15.1); 0 errors, 0 `exceededCpu`; staging acceptance repeated (real owner sign-in, sync, offline, sign-out revocation, 26/26 protocol checks, backup with isolated restore), staging back to `CLOUD_MODE` off. Report: `docs/cloud/CL-005_CPU_OPTIMIZATION_REPORT.md` (PASS WITH CONDITIONS: thin cold-start margin, run-to-run variance, bounded samples). The temporary benchmark Workers and synthetic rows were removed under D-60. Production, merges, the repository variable and CL-006 stay unapproved.
- **D-60** 2026-12-10 · Cleanup of the D-59 benchmark resources (owner-authorised the same day, with 13 conditions). **Done:**
  - **Inventory and backup.** The temporary Workers were inventoried through the Cloudflare API: neither had a D1
    binding or secrets. A staging D1 export was made, verified by SHA-256 and restored in isolation (PASSED). The
    deletion SQL was rehearsed on that copy first.
  - **Deleted.** Only rows matched by two independent synthetic markers (the benchmark device-id prefix and the
    synthetic fingerprint prefixes): 5,122 favourites and their 5,122 exercise references. Also the 9 benchmark-label
    sessions and the 16 hand-off rows whose code hashes are in the benchmark seed files.
  - **Restored.** The two genuine owner settings the benchmark had overwritten (`language`, `answersVisible`)
    were restored to their D-58 values under new revs.
  - **Pruning point.** `meta.horizon_rev` was set to the current rev (5597), as `OFFLINE_SYNC.md` §6 prescribes, so
    devices re-snapshot instead of keeping copies of the removed records. `horizon_time` and `epoch` are
    unchanged, so no genuine queued change is rejected and no session is invalidated.
  - **Workers.** `algevia-cpu-bench-staging` and `algevia-cpu-probe-staging` were deleted.
  - **Untouched:** the database itself (not dropped or recreated), the primary staging Worker and its secrets, the
    OAuth App and production. Staging stays `CLOUD_MODE` off (smoke test 18/18).
  - **Evidence:** the benchmark evidence is kept in the git-ignored `reports/local/cl005-cpu-d59/`. The steps and
    results are in `CL-005_CPU_OPTIMIZATION_REPORT.md` §10.
- **D-61** 2026-12-10 · Owner scope decision: Algevia is a **personal-use** application, not a commercial SaaS or an enterprise system; avoid operational complexity, extra test cycles and over-engineering.
  - **Accepted as complete:** CL-001 (architecture), CL-002 (Worker and D1 foundation), CL-003 (GitHub owner sign-in),
    CL-004 (offline-first sync), CL-005 (the existing deployment foundation), D-59 (CPU optimisation) and D-60
    (staging cleanup).
  - **Owner-waived or deferred, so not reported as passed:**
    - the `not_owner` rejection test with a second GitHub account;
    - physical iPhone/iPad acceptance;
    - further CL-005 operational and backup work beyond what exists (Time Travel drill, scheduled backups, copying
      backups off the machine);
    - mandatory weekly CPU monitoring;
    - further CPU benchmarking or stress testing without an observed functional problem;
    - extra operational infrastructure or automation.

    The existing controls stay: owner-only authorisation, every security control, `backup.mjs`, the deployment
    tooling and the D-59 optimisations.
  - **Authorised:** final integration and production deployment on the approved architecture (GitHub Pages,
    Cloudflare Workers Free, D1 Free, GitHub OAuth, zero recurring cost). This means merging the cloud PR stack
    (#1, #2, #3, #5, #6) into `main` in dependency order, provisioning the production Worker and D1, a separate
    production OAuth App and secrets, strict staging/production separation, and a production Worker started with the
    cloud off and turned on after verification. PR #4 (R-019) is already on `main` and contained in the stack.
  - **Outcome (same day):**
    - PRs #1, #2, #3, #5 and #6 were merged into `main` in order (`c905be6`; its tree is identical to the tested stack).
    - Production was provisioned on the Free plan and deployed with the cloud off, verified, then turned on.
    - Owner sign-in, favourite and settings sync, the offline queue and logout were verified on production.
    - Recurring cost: USD 0.
  - **Afterwards:** feedback-driven development. The owner uses Algevia and reports issues. A feedback module is only
    recorded as a possible future enhancement. CL-006–CL-010 are not started automatically.

- **D-62** 2026-12-10 · Owner feedback implementation (FB-01 … FB-09), authorised by the owner: branches, PRs,
  merging, an additive migration and production deployment.
  - **Assessment.** Answers are checked by exact rational comparison of parsed fields, with no expression evaluation.
    Gauss–Seidel iterates are accepted within ±0.0001 because they are stored rounded. Unknown shapes are
    *unassessable* and never scored.
  - **Scoring.** One point per question. Unanswered and unassessable questions are counted apart. First-attempt,
    final and assisted outcomes are kept separately. Puzzles report completion, not scores. A completed session is
    final (docs/ASSESSMENT.md).
  - **Results storage.** Results live in their own IndexedDB database `algevia-results`, which is local first and
    created only by practice, a test or play.
  - **Sync.** Results sync only on the owner's separate opt-in, through the existing outbox. A device without the
    opt-in neither uploads nor downloads results.
  - **Server schema: one session document per row.** Migration `0005_learning_results.sql` adds the table
    `learning_sessions`. Each row holds the session document as JSON (≤ 60 KiB) plus the columns the server needs:
    activity, mode, status, start time and the sync columns. The finality rule is enforced in the decision step and
    the SQL guard. The feed returns at most 20 sessions per page. `SCHEMA_VERSION` is 5.
  - **CL-006 proposal kept.** The per-attempt CL-006 proposal (`practice_sessions`/`attempts`) stays a
    not-started proposal, renumbered 0006.
  - **Word Search** is added as a third printable puzzle type; PDF scope otherwise unchanged (no mathematics PDF).
  - **Not started:** a general Feedback module.

- **D-63** 2026-12-18 · **Algevia 3.0 approved by the owner** ("Personal Learning & Cognitive Development Platform"):
  an incremental evolution of the existing app, delivered as releases A–H (`docs/ROADMAP.md`, "Algevia 3.0"). The
  owner authorised branches, PRs, merging, additive migrations, verified datasets and deployment through the existing
  process, release by release.
  - **Supersedes for this programme:**
    - D-61's "feedback-driven only" scope: CL-006–CL-010 and the 3.0 releases may now be implemented without a
      separate request. The personal-use scope, USD 0 cost and the owner-waived operational items stay.
    - the 51,000 target as the only corpus: new verified mathematics may be published as **separate versioned
      datasets** towards about 100,000 in total. Dataset 2.1.0 and its 220 chunks stay byte-identical, with their ids
      and fingerprints. Quotas of the 15 existing categories are unchanged.
    - D-62's PDF scope: new *printable puzzle types* may get PDFs; mathematics exercise PDFs remain out of scope.
    - D-62's "no Feedback module": a small local feedback notebook is approved (Release H).
  - **Roadmap reconciliation:** CL-006 is delivered by the D-62 session documents (no per-attempt table); CL-007 by
    FB-08 plus Release B; CL-008 and the adaptive part of CL-009 by Release A; the exam part of CL-009 and CL-010 by
    Release B; AUD-014 → Release C; AUD-015 (CS part) → Release D; AUD-029 → Release G. AUD-011, AUD-016 (book
    acquisition), R-002, R-005 and R-007 still need owner decisions.
  - **Release A design:**
    - The mistake bank, review schedule, mastery and daily status are **derived** from the learning sessions, not
      stored (no duplicate metrics; the same on every device; history never rewritten).
    - Only the owner's own choices are new data — review marks, goals and Smart Practice settings. They are stored as
      personal items in a new store `items` of `algevia-results` (IndexedDB version 2, non-destructive upgrade).
    - They stay on the device in Release A. Release B adds one generic synced entity for personal items (migration
      0006), shared with collections, notes and templates, rather than a table per feature.
    - Sessions may carry an optional `origin` (`smart`, `review`, `daily`, with per-exercise reasons). It is
      backward-compatible: same session schema 1, and the Worker validates only the indexed columns.
    - Release A therefore changes only the website: no Worker or D1 change.
- **D-64** 2026-12-19 · **Release B design** (Algevia 3.0, under D-63; the owner asked on 2026-12-19 to continue through
  releases B–H without pausing between them, stopping only for manual authentication, destructive actions, paid
  services or a significant scope change).
  - **One generic synced entity** `personal_item` (migration 0006, additive) for review marks, preferences, collections,
    notes and test templates, instead of a table per feature. Each item is one JSON document ≤ 32 KiB; larger items
    are rejected per mutation (`too_large`) and stay local. New kinds need a migration (`CHECK`).
  - **Separate opt-in** ("Also sync my workspace"): enabling favourites/settings or learning results never uploads
    personal items. **No resurrection:** a tombstoned item is uploaded again only if it changed after the deletion.
  - **Time limits use the wall clock** from the start (the active clock pauses when idle). A test reopened after its
    deadline is submitted with `endedAt` = the deadline, `endReason: "timeUp"`.
  - **Confidence and marks never affect scores** (`scoring.ts` unchanged). Practice records confidence with the first
    check only, so calibration measures the moment the confidence was stated.
  - **Diagnostic placement** uses levels 2 and 4 (two questions per category); the rule is in `ASSESSMENT.md` §15.
  - **Collections hold references only** (≤ 150), never exercise text; notes ≤ 8,000 characters; templates never keep
    a seed.
  - The proposed CL-006/CL-008/CL-010 tables in `DATABASE_DESIGN.md` are marked "not planned".
- **D-65** 2026-12-19 · **Release C design** (Algevia 3.0, under D-63; continued without pausing per the owner's
  2026-12-19 instruction).
  - **Separate extension dataset.** New verified mathematics is dataset `algevia-math-ext` **3.0.0** in
    `public/data/mathematics-ext/` with its own root manifest (`kind: "extension"`, `baseline: "2.1.0"`). Dataset
    2.1.0 is not rebuilt: its root manifest and 220 chunks are byte-identical. `CATEGORIES` stays the 15 baseline
    targets (51,000); `EXT_CATEGORIES` holds C15–C20, and `ALL_CATEGORIES` is what the app offers.
  - **Six categories, chosen for exact integer answers with checkable steps:** C15 number bases, C16 modular
    arithmetic, C17 GCD/LCM by Euclid, C18 combinatorics, C19 eigenvalues (integer spectra; ascending, with
    multiplicity), C20 inclusion–exclusion. Probability and statistics were left for later: their natural answers
    are fractions or decimals, which the exact-integer rule excludes.
  - **Quotas are what the engines can fill with distinct verified exercises:** 2,000 each (20 % per level), except
    C18 at 500 (level 1 has only about 100 distinct n!/m! problems). Total 10,500; 61,500 with the baseline. The
    ~100,000 of D-63 is a direction, not a quota: nothing was padded to approach it.
  - **Independent verification per category:** a TypeScript verifier using another method (parseInt, brute-force
    search, divisor scans, Pascal's triangle, det(A − λI) = 0 with trace, determinant and principal minors, explicit
    sets); SymPy by another route again; and a standard-library step checker (`steps_ext.py`) that re-derives every
    displayed number and asserts each step's validity. CI and the gate run both datasets.
  - **Answer schema extended backward-compatibly:** `{value}` (one integer) and `{values}` (ascending integers), new
    step kinds, category enums, id and generator-version patterns, and optional root-manifest fields; every
    published 2.1.0 record still validates unchanged.
  - **Dataset version per record:** a learning record or cloud reference of an extension exercise carries 3.0.0, a
    baseline exercise 2.1.0 (the Worker already accepts any semver and category id, so no migration).
  - **The Daily Challenge keeps the 15 baseline categories**, so the plan of every date already played stays the
    same; Practice, tests, Smart Practice, mastery, Mistake Bank, History, Performance and Settings use all 21.
  - **Generation options (AUD-014) filter, never steer:** options decide which verified exercises a batch accepts
    and are never passed to an engine, so every accepted exercise regenerates from its seed alone (favourites,
    results and sync references stay reproducible). Too narrow a choice stops short and says so; nothing is relaxed.
    The panel offers only the subcategories, sizes and unknown counts the chosen category and level produce (measured
    on a 60-exercise sample), for generated batches of one category.
- **D-66** 2026-12-19 · **Release D design: the Computer Science domain** (Algevia 3.0, under D-63; continued
  without pausing per the owner's 2026-12-19 instruction).
  - **A domain of its own, never mathematics.** Dataset `algevia-cs` **1.0.0** in `public/data/cs/`, root
    `cs/manifest.json` (`kind: "domain"`, `domain: "cs"`). It is not added to the mathematics count: the Dashboard
    still reports 61,500 verified mathematics exercises and shows Computer Science (9,000) on its own card. Datasets
    2.1.0 and 3.0.0 are not rebuilt and stay byte-identical. `MATH_CATEGORIES` (21) feeds the Mathematics and Mixed
    Practice pages; `CS_CATEGORIES` (9) feeds the new Computer Science page; `ALL_CATEGORIES` (30) feeds what tracks
    learning across subjects (mastery, Mistake Bank, Smart Practice, History, Performance, Settings downloads).
  - **Nine categories, 1,000 each (200 per level), 9,000 in total:** CS01 binary arithmetic, CS02 logic circuits,
    CS03 SQL queries, CS04 sorting and searching, CS05 data structures, CS06 CPU scheduling, CS07 IP subnetting, CS08
    finite automata, CS09 code tracing. Every answer is an exact integer or an ordered list of integers
    (`{value}` or the new `{sequence}`: an array, a traversal, a truth-table column, the four octets of an address).
  - **Rendering without new code paths:** questions are TeX only; code and SQL are `\texttt` lines (escaped), tables
    are LaTeX arrays, pseudocode uses bold keywords with `\leftarrow`, `\operatorname{div}` and `\bmod`. Every CS
    program ends with a `print` line naming what is asked.
  - **No code or SQL runs in the app.** Code tracing uses a closed AST interpreted by the generator with a fixed
    step budget; nothing is evaluated from text. SQL answers are checked offline only, by Python's `sqlite3` on a
    throw-away in-memory database built from the record, after a read-only check (one SELECT; no `;`, INSERT,
    UPDATE, DELETE, DROP, ATTACH or PRAGMA). Nothing touches D1 or any personal data.
  - **Independent verification:** a TypeScript verifier per category by another method (per-bit loops, truth-table
    enumeration, block arithmetic on octets, filter/aggregate re-evaluation, invariant checks, a unit-time scheduler
    against the event-driven generator, string enumeration, a closed-form count for nested loops); the Python step
    checker `steps_cs.py` (standard library) re-derives the question, the answer and every step's TeX; and
    `verify_corpus_sympy.py` cross-checks with SymPy where SymPy applies (Boolean algebra for CS02, permutation
    inversions for insertion-sort shifts, transition-matrix powers for automaton counts) and `sqlite3` for CS03.
  - **Dataset version per record:** learning records and cloud references of a CS exercise carry 1.0.0 (the Worker
    already accepts these category ids and any semver, so no migration). The Daily Challenge keeps the 15 baseline
    mathematics categories.
- **D-67** 2026-12-19 · **Release E design: Graphing & Visualisation** (Algevia 3.0, under D-63; continued without
  pausing per the owner's 2026-12-19 instruction).
  - **One page, five tools**, route `#/viz` (lazy-loaded): functions, calculus, linear algebra, probability, discrete
    mathematics (truth tables, graphs, finite automata). No dataset, scoring, learning-record or cloud change; no new
    dependency: plots are hand-written SVG (`src/ui/viz/Plot.tsx`), formulas are KaTeX as elsewhere.
  - **No code is ever run from text.** `src/viz/expr.ts` is a whitelist tokenizer and recursive-descent parser into a
    small AST evaluated by a switch: numbers, x and declared parameters, + − × ÷ ^, implicit products, |x|, pi, e and
    14 named functions; anything else is refused with a coded, positioned message. Bounds: 160 characters, 200 nodes,
    40 levels. Boolean expressions, edge lists and automaton words have their own bounded parsers (≤ 120 characters
    and depth 30; ≤ 12 nodes and 40 edges; ≤ 24 letters of a/b).
  - **Exact where possible, documented where numerical.** Derivatives are symbolic (sum, product, quotient, power,
    chain rules). Roots and intersections: sign changes over 4,000 steps refined by bisection, poles discarded; a
    touching root (x² at 0) is kept when a local minimum of |f| on the scan, refined by golden-section
    search, is below 10⁻⁹. Integrals: the drawn rectangles or
    trapezoids are exactly the summed terms; the reference is adaptive Simpson (tolerance 10⁻¹⁰, bounded depth and
    work, reported as unavailable otherwise). Limits are tables from both sides, stated as evidence, not proof.
    Probability distributions are exact integer counts (convolution, Pascal) shown as reduced fractions; the
    simulation is the project's seeded `Rng`, so a seed reproduces a sample; sample variance divides by n.
  - **Accessible charts:** three series colours from CSS variables `--viz-1..3` (separate light and dark values),
    each also with its own dash pattern and a legend, so identity is never colour alone; one y-axis; the plane and
    tables stay left-to-right inside the Arabic interface.
- **D-68** 2026-12-19 · **Release F design: logic puzzles, group A** (Algevia 3.0, under D-63; continued without
  pausing per the owner's 2026-12-19 instruction).
  - **Scope, incremental as the brief asks:** group A — Kakuro-style sums, nonograms, arithmetic cages, Futoshiki,
    magic squares, cryptarithms. Groups B and C (number paths, number search, logic grids, patterns; mine logic,
    sliding puzzle, memory game) remain V3-F2/V3-F3. All generators and puzzle designs are original; no puzzle
    collection, asset or level design is copied. The names shown are descriptive ("Sum grid", "Picture logic",
    "Arithmetic cages", "Inequality grid", "Magic square", "Letter sums").
  - **Engines** (`src/engines/logic/`): each kind has `generate(level, seed)` (the project's seeded `Rng`, so a seed
    reproduces the puzzle; ids `KAK|NON|CAG|FUT|MAG|CRY-L<level>-<8 hex>` from an FNV-1a fingerprint of the puzzle),
    an independent rule checker (`check*`, used for completion) and a solver that counts solutions up to two. A
    puzzle is published only when the solver finds exactly one solution, and the generator's own solution must equal
    it. Kakuro's solver has a deterministic node budget (20,000), so every seed gives the same answer on every
    device; a fill whose uniqueness is not proven within it is discarded, and givens are added only where uniqueness
    needs them (hence "Kakuro-style"). A nonogram is kept only when line logic alone (an exact O(n·k) line solver)
    solves it, so no guessing is ever needed. Cryptarithm letters are indices into 20-letter Arabic and English
    alphabets, so the same puzzle shows in either language; no number starts with 0.
  - **Levels** are grid size and clue density (Kakuro 4×4–8×8, nonogram 5×5–15×15, cages 4×4–6×6 with + and − only
    at level 1, Futoshiki 4×4–7×7, magic squares 3×3–4×4 with an arithmetic sequence at level 5, cryptarithms 2+2
    to three addends and a subtraction). Worst generation time measured: 141 ms (Kakuro level 5, 40 seeds).
  - **Independent verification:** unit tests prove uniqueness by brute force where it is feasible (all 4×4 Latin
    squares for Futoshiki and cages, all 9! arrangements of a 3×3 magic square, every digit assignment for small
    cryptarithms, a separate backtracking counter for small Kakuro, every row pattern of a 5×5 nonogram), check the
    line solver against enumeration with fast-check, and show every checker rejects a mutated solution.
  - **Play:** one game model for all kinds; pointer, touch (nonograms paint the straight line under a drag) and
    keyboard (arrows, digits incl. Arabic-Indic, Backspace, Space/X for nonograms); check marks wrong cells, a hint
    fixes the selected or first wrong cell, reveal fills the solution; completion is the rule checker, not a
    comparison with the stored answer. Boards stay left-to-right in Arabic. The address `#/logic?k=&l=&s=` is the
    identity; the last choice and up to 20 saved puzzles are small LocalStorage settings on the device.
  - **Results:** recorded as puzzle sessions (completion rate, hints, reveal, active time), never as grades;
    History replays them by regenerating from kind, level and seed and comparing the fingerprint. With learning-
    results sync on, they sync like Sudoku results (same opt-in, no new category of data): migration
    `0007_puzzle_sessions.sql` adds an additive table `puzzle_sessions` (same columns and finality guard as
    `learning_sessions`; `activity` limited by `CHECK` to lowercase names other than the four original activities,
    `mode` to `play`). The Worker routes a session by activity, reads both tables in one `UNION ALL`, and the change
    feed reads the new table as a fifth source; the client protocol is unchanged. Schema 7.

- **D-69** 2026-12-19 · **Release G design: Workbook Builder and dictionaries** (Algevia 3.0, under D-63; continued
  without pausing per the owner's 2026-12-19 instruction).
  - **Logic puzzles in PDF workbooks** (the "new printable puzzle types" D-62/D-63 allow; mathematics is still never
    exported): a workbook section of type *Logic puzzles* takes a kind (the six of D-68), a level or *mixed* (levels
    1–5 in turn), a quantity and boards per page (1, 2, 4 or 6, offered only when the hardest board of that level
    stays legible: cell ≥ 14 pt). `src/pdf/logic.ts` draws every kind as vector lines and glyph outlines in "units"
    (one cell = one unit); `logicDims(p)` is its contract — everything a board draws stays inside that box (unit test
    for every kind and level, puzzle and key) — so `logicArrangement` places boards without overlap. Answer keys
    follow the workbook's key layout (compact/standard pack small solved boards; full repeats the puzzle layout);
    givens print bold. Puzzles come from the same seeded generators as the Logic Puzzles page (seed
    `<workbook seed>/<section>/<n>`, duplicates dropped by fingerprint).
  - **Builder options:** *ink saving* prints Kakuro blocks, nonogram shading and crossword blocks in light grey with
    black text and outlines; *spacing* (compact 8 pt, standard 14 pt, wide 24 pt) sets the gap between Sudoku and
    logic boards. The existing mixed sections, reordering, cover with table of contents, preview, orientation,
    margins and key layouts are unchanged.
  - **Templates and build history** are small LocalStorage settings on this device (no new category of synced data):
    up to 20 named templates (sections and print options) and the last 10 builds (time, seed, settings, dictionary
    version, puzzles made/requested). *Rebuild* applies the stored settings and builds again with the stored seed, so
    the same puzzles come back (measured: identical size, only the PDF dates differ). Stored entries are accepted only
    in the shape this version writes.
  - **Dictionaries (AUD-029):** version 2.0 (`ar.json` 817, `en.json` 175) is frozen byte for byte, because a stored
    crossword or word search is rebuilt from the entries it was made from. Version 3.0 (`ar-3.json` 930, `en-3.json`
    437) is 2.0 with reviewed corrections plus new original entries, built by `scripts/data/build_dictionaries.py`
    from versioned sources in `data/source/dictionaries/` (`corrections-3.json` lists every change by id with its
    reason; `ar-3.additions…`, `en-3.additions…` hold the new entries with source and licence). The review covered all
    992 entries (model-assisted, every finding checked by hand): 76 corrections — 60 clues that gave away their answer
    or its root (two of them also fix a fact or spelling: the Friday prayer replaces Dhuhr; «عباد الشمس»), 7 ambiguous
    synonym clues (lion and sword names now carry a first-letter hint), 6 missing initial hamzas in the displayed word
    (grid form unchanged), 1 incomplete definition (identity matrix), 1 clue too terse to identify its answer
    (percent), 1 exact duplicate dropped; rejected: re-filing honey, milk, cheese, salt and butter (their
    theme is "Plants and food") and dropping repeated answers with different clues (a puzzle never repeats an
    answer). New: English geography, animals, nature, history, education, technology, vocabulary and more general
    knowledge and science (262 entries); Arabic computer science, education, nature and vocabulary (113). The build
    fails if any 3.0 clue contains its own answer, keeps 2.0 untouched, and English entries now carry theme labels in
    both languages. New crosswords and word searches use 3.0 and record `dict: "3.0"` in their puzzle reference;
    History rebuilds with the recorded version (none recorded = 2.0).
  - **Defect found and fixed — crossword reproducibility across browsers:** the crossword generator (2.0.0) ordered
    candidates with a random sort comparator, so the number of random draws, and the puzzle, depended on the
    JavaScript engine's sort implementation (Node 24 and Chrome 156 already differ for the same seed): a stored
    crossword could fail to rebuild after a browser update or on another device. Generator 2.1.0 draws one jitter per
    word before sorting with a total order, so the result no longer depends on the engine (unit test with a different
    sort implementation). 2.0.0 stays available for crosswords recorded with it, which rebuild as before in the
    browser that made them.
  - No cloud, schema or corpus change; the 220 baseline chunks and all mathematics and CS datasets are untouched.

- **D-70** 2026-12-19 · **Release H design: feedback notebook, navigation and documentation** (Algevia 3.0, under
  D-63; continued without pausing per the owner's 2026-12-19 instruction). Completes the 3.0 programme; app version
  **3.0.0**.
  - **Feedback notebook** (`#/feedback`, `src/learning/feedback.ts`), the small local notebook D-63 approved in place of
    D-62's "no Feedback module": a note has a type (problem, idea, content, other), the page it is about (or the whole
    app), up to 4,000 characters of text and a status (open/done). Notes are personal items of kind `feedback` in the
    device's results database. That kind is **not** one of the server's item kinds, so synchronisation never sends a
    note, even with sync on — no new category of private data is uploaded (D-63). Nothing creates an issue or
    contacts a service; the owner exports JSON (`algevia-feedback`, version 1) or Markdown (open notes first, every
    text line quoted so a note cannot change the document's structure). Delete asks once more (the Workspace's
    two-step button, now shared in `kit.tsx`). The sync preview counts only items that can be sent.
  - **Navigation:** the 18 earlier routes keep their hashes (links, bookmarks and stored launches unchanged); the menu
    is grouped — Home; Learn (Mathematics, Mixed Practice, Computer Science, Graphing & Visualisation); Practise
    smarter (Smart Practice, Mistake Bank); Puzzles (Sudoku, Crosswords, Word Search, Logic Puzzles, Workbook
    Builder); Your progress (Performance, Results History, My Workspace, Favorites); App (Feedback notebook,
    Typography, Settings). Group headings are text with each group a labelled list (no collapsing: nothing extra to
    operate). The route table lives in `src/ui/nav.ts`. **Home** (the Dashboard) gains a *Sections* block listing
    every page under its group with a one-line description; the footer also names the Computer Science dataset version.
  - **Documentation reconciliation:** README, user guide, testing guide, skills and CLAUDE.md checked against the app
    (results in `docs/PROGRESS.md`).
  - No Worker, schema, migration or dataset change.

- **D-71** 2026-12-19 · **Algevia 3.1 — capability completion; Release I: reconciliation and offline fixes.** The
  owner accepted Releases A–H and approved Algevia 3.1 (2026-12-19). Completing the release labels did not complete
  every requirement of the 3.0 brief: D-70's "completes the 3.0 programme" meant that the planned releases were
  delivered, not that every requirement was met. The reconciliation (`docs/REQUIREMENTS_RECONCILIATION_3.md`, 442 rows)
  classifies each requirement against the code: 322 fully implemented, 37 partially, 10 deferred by a decision, 52 not
  implemented, 19 implemented differently, 2 not applicable. The open rows are planned in `docs/ROADMAP.md`
  ("Algevia 3.1").
  - **Release sequence (adjusted):**
    - **I:** reconciliation and the offline defects found while verifying, shipped first because they affect every
      installed device.
    - **J:** the extended answer architecture together with the mathematics expansion. The new domains depend on it,
      so the architecture is delivered with its first domains rather than alone.
    - **K:** Computer Science. **L:** puzzle groups B and C. **M:** workbook integration and functional refinements.
  - **Offline verification (real Microsoft Edge 159, live site, fresh profile, synthetic data):**
    - Working: service-worker registration and control, the app shell, every route offline, downloaded baseline,
      extension and Computer Science datasets, Sudoku and logic puzzles, Smart Practice, learning records, History and
      the Mistake Bank.
    - The built-in browser pane of the desktop app refuses service workers for every site (also squoosh.app, same
      error). That is a limit of the pane, not an Algevia defect.
  - **Defects found and fixed:**
    1. A new release never reached an installed device. Browsers install a new service worker only when `sw.js`
       changes byte for byte, and `sw.js` had not changed since 2026-12-01. A device kept the shell it first
       installed, ran that version offline, and never saw the update prompt. Proven in Edge with a local build; online
       use was not affected (navigation is network-first). The build now stamps the shell version on `sw.js`'s first
       line, and `audit-public.ts` refuses a build without it. A waiting update is also offered again after a reload.
    2. Crosswords and word search failed offline once the browser's HTTP cache had expired: dictionaries were fetched
       on demand and never stored. The current dictionaries (3.0) now belong to the shell; an older version is stored
       by the service worker when a replay uses it (cache `algevia-dictionaries`, frozen files). A failed dictionary
       load is no longer remembered until a reload. The crossword page reports a failure instead of silently doing
       nothing.
    3. A network failure on a connected device (Wi-Fi without internet access) showed "TypeError: Failed to fetch".
       `isNetworkFailure` now recognises the fetch failures of Chromium, Firefox and Safari, so the page shows the
       offline message.
  - App version **3.0.1**. No Worker, schema, migration or dataset change.
- **D-72** 2026-12-19 · **Release J: answer forms and dataset 3.1.0 (C21–C23).** The 3.1 brief (owner, 2026-12-19)
  asks for backward-compatible answers beyond integers: rationals, radicals, complex numbers, symbolic expressions,
  sets, multiple roots, structured answers and documented approximations, read by safe parsers and verified
  independently. The hard rule "final answers are exact integers" therefore now reads: **exact** answers, never
  obtained by rounding. Integers remain the rule for datasets 2.1.0, 3.0.0 and CS 1.0.0, which are unchanged. New
  datasets may publish answer forms (`docs/ANSWER_FORMS.md`).
  - **Answer forms:**
    - `answer.value = {form}` with `num` (exact a + b√d + (c + e√d)i), `approx`, `set`, `multiset`, `tuple` and
      `expr`;
    - a safe recursive-descent parser (no eval, bounded input);
    - exact comparison in Q(i, √d), and an exact identity test for rational functions of one variable;
    - a stated numeric rule only where exactness is impossible.
    - Existing answer shapes, stored results and historical scores are untouched; a record without `form` takes the
      unchanged code path.
  - **Dataset `algevia-math-31` 3.1.0** (`public/data/mathematics-31/`, root `kind: extension`, `answerForms: true`).
    It holds C21 quadratic equations, C22 complex numbers and C23 probability, 2,000 each in 5 levels of 400: 6,000
    verified records with unique fingerprints. Datasets 2.1.0 (220 chunks) and 3.0.0 are byte-identical. Mathematics:
    **67,500** published, verified exercises; Computer Science stays 9,000 and apart.
  - **Verification:**
    - TypeScript verifiers check by another route: substitution into the equation, inverse operations, and
      enumeration of the sample space.
    - SymPy re-derives every answer (`sp.roots`, complex arithmetic, `sympy.stats`), and the stored form is built as a
      SymPy number without parsing text.
    - Every step (21,492) is re-derived with integer and Fraction arithmetic (`steps_ext.py`). A mutation test
      changed a step, an answer and a question; all three were rejected.
  - **Not yet covered** (later releases, `docs/ROADMAP.md`): statistics, logic, graph theory, Boolean algebra,
    extended linear algebra, eigenvectors, exponents and logarithms, sequences, numerical methods, calculus,
    optimisation, linear programming and trigonometry. The `approx`, `tuple` and `expr` forms are implemented and
    tested but no dataset uses them yet. The total stays well short of ~100,000; the count reported is the verified
    count only.

- **D-73** 2026-12-19 · **Release K: Computer Science dataset 1.1.0 (CS10–CS16), multiple choice, local SQL sandbox,
  CS apart from mathematics in Performance.** The 3.1 brief (§6) keeps the nine CS categories and asks for complexity,
  database design and normalisation, memory management, cryptographic mathematics, software engineering, debugging,
  networking and advanced SQL, in structured and multiple-choice formats, with a local SQL sandbox on synthetic data
  that never touches D1, and CS counts kept apart.
  - **Dataset `algevia-cs-11` 1.1.0** (`public/data/cs-11/`, root `kind:'domain', domain:'cs', answerForms:true`):
    7 categories × 5 levels × 200 = 7,000 records. CS 1.0.0 (9,000) and every mathematics dataset are byte-identical.
    Computer Science now has 16 categories and 16,000 exercises; none of them counts as mathematics.
    - CS10 advanced SQL (JOIN, LEFT JOIN, GROUP BY … HAVING, ORDER BY … LIMIT, CTE, RANK() and running SUM() windows).
    - CS11 complexity (statement counts of single, nested, logarithmic, geometric and harmonic loops; Big-O class of a
      loop nest or of two blocks in sequence, multiple choice).
    - CS12 normalisation and keys (attribute closure, candidate keys, prime attributes, highest normal form among
      1NF/2NF/3NF/BCNF).
    - CS13 memory management (page/offset split, page-table translation, FIFO/LRU/OPT page faults).
    - CS14 cryptographic mathematics with small numbers (modular exponentiation by squaring, inverses by the extended
      Euclidean algorithm, RSA keys, encryption and decryption, Diffie–Hellman, Chinese remainder theorem). Educational
      only: the numbers are far too small to protect anything, and the release notes say so.
    - CS15 networking and error detection (Hamming distance, Hamming(7,4)/(12,8) encoding and single-error location,
      CRC remainders, Go-Back-N transmission counts).
    - CS16 software engineering and debugging (cyclomatic complexity, independent paths, output of a buggy function,
      which test case exposes the bug).
  - **Answer form `choice`** (`docs/ANSWER_FORMS.md`): `{t:'choice', options:[{tex,text}], k}`. The typed value is the
    option's index; anything else is malformed. The question also lists the options, so a printed or exported question
    stays complete. A record that repeats the same code with other options is a duplicate (the canonical form excludes
    the options).
  - **Verification:** each engine has its own TypeScript verifier that takes another route: SQL evaluated row by row,
    loops run and growth measured, subsets enumerated, page queues and a DP optimum simulated, repeated multiplication,
    parity-check matrices over GF(2), the control-flow graph and the specification replayed. `steps_cs11.py` re-derives
    every question, answer and step (SQL in `sqlite3 :memory:` only); `verify_corpus_sympy.py` adds SymPy where it has a
    route (number theory for CS14, GF(2) polynomial division for CRC, closed-form sums for loop counts). For a Big-O
    choice the analysed class and the class measured from growth must agree; drafts where they disagree are rejected.
  - **SQL sandbox (V31-K3):** sql.js 1.17.0 (MIT, SQLite as WebAssembly) runs in a dedicated Web Worker. Each run
    builds a fresh in-memory database from the exercise's synthetic tables, then sets `PRAGMA query_only = ON`. It
    accepts exactly one statement starting with SELECT or WITH (checked before running and again by the SQLite parser),
    returns at most 100 rows, and the worker is terminated after 3 s. The worker has no access to IndexedDB results,
    cloud sync or the network beyond loading its own WebAssembly file (precached, so it works offline); there is no
    connection to D1 to reach. It is a tool to explore, not an answer check: only the answer field is assessed.
    Shown under CS03 and CS10 exercises in the single-exercise view.
  - **Performance (V31-K4):** an optional `domain` filter in `computeMetrics`; the Performance page shows a Mathematics
    card and a separate Computer Science card. A completed test counts as a test for a domain only when all of its
    questions belong to it.
  - **Not in K:** multiple selection and matching formats; relational design beyond keys and normal forms (no
    ER diagrams or decomposition); networking beyond error detection and Go-Back-N (no routing); comparing an owner's
    query with the expected result in the sandbox.
  - App version **3.2.0**.

- **D-74** 2026-12-19 · **Release L: puzzle groups B and C (eight original logic puzzles).** The 3.1 brief (§7)
  asks for group B (Hidato-style and Numbrix-style number paths, number search, logic grid, pattern recognition) and
  group C (mine detection, sliding puzzle, memory game). It requires original content, no copied assets or levels,
  verified solutions, uniqueness, hints, restart, offline play and the Workbook.
  - **Engines** (`src/engines/logic/`, the Release F contract): `generate(level, seed)` is deterministic; a rule checker
    that reads only the rules; a solver that counts solutions up to two; ids `<3 letters>-L<level>-<8 hex>`.
    - `numberpath.ts`: `numberpath` (eight neighbours) and `consecutive` (four neighbours). A random Hamiltonian path,
      then givens removed while the solver still finds exactly one solution (1 and n² always given). A path search
      that runs out of steps restarts from another cell (up to 20 times): repeated E2E runs with random seeds found
      about 1 in 60 sides-only 7×7 seeds without a puzzle before this; 8,000 random generations of the eight kinds
      now give a puzzle every time.
    - `numsearch.ts`: digits grid; every target occurs exactly once in all eight directions, none is a palindrome or
      inside another; from level 4 the list shows calculations whose exact value is the target (`calcValue`, a fixed
      grammar of integers with ×, +, −, powers; nothing is evaluated as code).
    - `logicgrid.ts`: seats 1..m, 2–4 categories of item ids; clue pool (same, different, seat, not seat, next to,
      directly before, somewhere before) reduced while the domain-propagation solver finds exactly one solution.
      Clue sentences are built from ids by the i18n strings, so the puzzle is identical in Arabic and English.
    - `pattern.ts`: sequences from five declared families (arithmetic, geometric, quadratic, Fibonacci-like,
      interleaved). A row is published only when every family that fits the shown terms predicts the same missing
      value (exact rationals). Uniqueness is therefore **within the declared families**, which the rules text states.
    - `mines.ts`: mines with clue counts and the total; clues removed while the solver (unit propagation on the clue
      sums and the total, then branching) still finds one placement, so no guessing is needed.
    - `sliding.ts`: a random walk from the solved board, so every board is solvable; the stored solution is replayed by
      the checker. 3×3 levels state the exact fewest moves (breadth-first search over all 181,440 boards) and hints
      follow a shortest path; 4×4 hints use a bounded IDA* search and say so when it finds nothing.
    - `memory.ts`: pairs of an expression and its value, checked with exact rationals; no two pairs share a value.
  - **Solver budgets:** while removing clues, a uniqueness test that exceeds its step budget keeps the clue, so a
    published puzzle is always proven unique by a finished search; the unit tests re-check every level without a
    budget and, at small sizes, by brute force that shares no code with the solvers.
  - **Play:** path, mine, logic-grid and pattern puzzles use the Release F game model (check, hint, reveal, restart,
    completion by the rule checker); number search, sliding tiles and memory pairs have their own players with the same
    controls. Results are puzzle sessions (completion rates, never grades), shown in History and Performance.
  - **Worker:** `PUZZLE_ACTIVITIES` gains the eight kinds. Migration 0007's CHECK already allows them, so there is no
    migration. Because the Worker refuses a whole push that names an unknown activity, the Worker is deployed
    **before** the Pages release; it still accepts every older kind.
  - **Not in L:** printable versions in the Workbook Builder (Release M; `PRINTABLE_KINDS` keeps the Workbook to the six
    Release F kinds until then). App version 3.3.0.
- **D-75** 2026-12-19 · **Release M: printable new puzzles and the §8 refinements.** The 3.1 brief (§8) asks for
  genuine fixes from the documented limitations of Releases A–H, without silently changing older verified datasets and
  without redesign or enterprise operational work. Each item was first checked against the released code: what was
  a defect is fixed with a regression test; what is a limitation is documented as such.
  - **Newer synchronised puzzle results (M2a).** Checked: released versions do not crash on an unknown puzzle kind
    (sync stores it, metrics skip it), but History showed a raw key and a generic rebuild failure. From 3.4.0 an
    unknown kind is labelled "Puzzle from a newer version (kind)" with an explanation and no rebuild button; a
    rebuild that fails because the generator changed names both generator versions. Versions already installed
    cannot be changed after the fact; they keep the old, harmless behaviour until they update.
  - **Roots that touch zero (M2b, defect).** `viz/numeric.ts` `roots` decided a touching root by a fixed tolerance:
    a random sweep of 3,000 scaled double roots and near misses gave 355 wrong answers (missed roots of expanded
    polynomials, false roots of x² + 10⁻¹²). `touchesZero` now compares |f(m)| with the function's own rounding noise
    around m plus the curvature term, so the test scales with the function. Same sweep: 0 wrong; 13 named cases in a
    unit test.
  - **Generation-option discovery (M2c, defect).** Options came from 60 sampled exercises per category and level, so
    rare subcategories could be missing (C13 level 3: `fractional_2x2` 73 in 12,000 draws, `fractional_3x3` 1 in
    12,000, neither in the sample). `scripts/build-option-table.ts` draws up to 12,000 exercises per category and level
    (deterministic seeds) and writes `src/engines/math/option-table.ts`; the app uses it while the table's engine
    version matches the engine, otherwise the old sample. Subcategories under 2 % of draws are marked "rare". Every
    subcategory an engine declares is in the table and nothing undeclared is; the other sample gaps were legacy corpus
    names the generators never produce. The table must be rebuilt after an engine change (a unit test fails otherwise).
    The draws use fixed seeds; the one machine-dependent limit is a 20 s budget per level, which stopped only CS11
    level 4 (about 60 s per 1,000 generated exercises) after 1,000 draws; that level has a single subcategory, so its
    entry does not depend on the budget.
  - **Feedback notes (M2d).** Notes can be edited (an `editedAt` date is shown when the content changed) and gain a
    title and a priority (high, normal, low), the brief's categories (problem, usability, mathematics, puzzle,
    performance, printing, feature request, plus the earlier content and other) and statuses (open, in progress,
    resolved, deferred), text search and filters by type and page. Existing notes keep their ids, text, type and
    status (`done` is shown as "Resolved"); export version 2 adds the new fields; notes still never leave the device.
  - **Code and SQL typography (M2e, defect in rendering).** The published data has straight quotes; KaTeX turns `'`
    and `` ` `` into curly quotes even inside `\texttt`, so 513 published CS03 and CS10 questions showed SQL strings
    such as ’ops’ that no database accepts. The renderer (`straightenCode` in `ui/kit.tsx`) restores the straight
    characters inside KaTeX's monospace spans only. No dataset changed, so no new dataset was needed; a unit test
    renders all 513 questions.
  - **Historical puzzle reproducibility (M2f).** `tests/fixtures/puzzle-fingerprints.json` records the ids of 78
    golden puzzles (14 logic kinds × 5 levels, crosswords with dictionaries 2.0 and 3.0 in both languages, word
    searches for the four dictionary files) plus an id released in 3.0; a unit test fails if any generator changes a
    seed's puzzle. Any change must bump the generator version and the fixture on purpose.
  - **Printable new puzzles (M1).** `PRINTABLE_KINDS` gains number paths (both), number search, logic grid, number
    patterns and mine detection, with answer keys (`pdf/logic.ts`). Logic-grid clues are the same sentences as on
    screen (`engines/logic/logicgrid-text.ts`, shared), wrapped right to left in Arabic and shrunk to fit their box. A
    number-search key strikes each number; the list shows the calculations with raised exponents. Sliding tiles and
    memory pairs are played by moving and turning tiles and stay screen-only.
  - **Not done in M:** the reconciliation's open Dashboard, Workspace, test-builder and Smart Practice rows (they are
    new features rather than refinements; they stay open, listed in `docs/REQUIREMENTS_RECONCILIATION_3.md`). No
    Worker or database change. App version 3.4.0.

- **D-76** 2026-12-19 · **Algevia 3.5 (owner brief "Completion and Consolidation Program", Releases N–Q); Release N:
  personal learning experience.** The owner authorised Releases N, O, P and Q end to end under the existing release
  process, with the §2 rules (51,000 baseline and its 220 chunks byte-identical, ids and fingerprints, credentials in
  memory only, usable without signing in, offline-first, both languages and themes, free plans only, no corpus in
  D1, no mathematics PDF, no new sync categories without consent). Release N:
  - **Performance Dashboard 3.0 (N1)** on the existing page (`learning/progress.ts`, `ui/pages/Progress.tsx`): first-
    attempt, final, independent and assisted accuracy; trends by day/week/month (answered, accuracy, time per answer,
    mean level, study time); a 26-week calendar; study time by subject and mode; coverage; personal records; test
    history; a subject filter. Every metric's calculation and denominator is in `docs/ASSESSMENT.md` §18; a rate needs
    at least 5 answers; incomplete tests, unanswered questions, assisted answers, synced copies and puzzle scores of
    different kinds are handled as the brief requires.
  - **Session continuity (N4)** (`learning/continuity.ts`, ASSESSMENT §19): practice keeps its batch (≤ 50) and is
    paused, not completed, when left unfinished; logic boards likewise; Home and My Workspace list tests, paused
    practice and paused boards; continuing reuses the same session; "End" completes it as it is. Sudoku, crosswords,
    word search, number search, sliding tiles and memory pairs are not resumable (completed on leaving, as before).
  - **Smart Practice (N4):** subject (mathematics, CS or both) and an optional planned length (a guide that never ends
    the session) join count, categories, level range, review share and adaptive on/off.
  - **Tests page (N3)** `#/tests`: kinds, one level / mixed / custom distribution (exact counts or percentages adding
    up to 100, largest remainder), saved templates and repeated tests side by side. Scoring is unchanged.
  - **My Workspace hub (N2):** overview of every store, Continue learning, recent activity; notes can refer to a
    category, a result or a saved puzzle configuration (inside the note document; synced only under the existing
    workspace opt-in).
  - Form controls are capped to their container's width (a long category list no longer widens a phone page).
  - No Worker, database or dataset change. App version 3.5.0.

- **D-77** 2026-12-19 · **Algevia 3.5 Release O: mathematics extension dataset 3.2.0 (100,000) and generation options.**
  Under D-76. New dataset `algevia-math-32` 3.2.0 in `public/data/mathematics-32/` (own root manifest, answer forms):
  thirteen categories C24–C36, 2,500 each (500 per level), 32,500 in total, bringing mathematics to exactly 100,000.
  Datasets 2.1.0, 3.0.0 and 3.1.0 are not touched (their chunks, ids and fingerprints are byte-identical).
  - **Subjects:** descriptive statistics (C24), exponents and logarithms (C25), sequences and series (C26),
    differential calculus (C27), integral calculus (C28), trigonometry (C29), optimisation and linear programming
    (C30), numerical methods (C31), propositional logic (C32), Boolean algebra (C33), set operations (C34), graph
    theory (C35), linear algebra II with eigenvectors (C36). Purpose, levels, prerequisites, answer forms and the
    independent checks of each are in `docs/MATH_DATASET_32.md`.
  - **Answers** are exact answer forms (D-72): rationals, a + b√d, sets, tuples, one choice. No text is evaluated;
    proofs are never auto-verified, so no category asks for one.
  - **Verification:** every record is verified by a second TypeScript algorithm before it is written, then re-derived
    step by step in Python (`scripts/verify/m32/cNN.py` `expect`, standard library) and its answer checked once more
    by SymPy, Python's `statistics` module or brute force (`chk`); duplicates by fingerprint are never written.
  - **Sizes kept hand-workable:** the matrix-tree theorem stops at 5 vertices (determinants at most 4×4); the
    double-angle triples have hypotenuses ≤ 100.
  - **Duplicate-question rule** of the inventory now keys on the instruction and the question TeX together: the same
    function under "maximum" and "minimum", or a wall and a field, is a different question.
  - **Generation options (O6):** input constraints (the question) and answer filters (the answer) are separate groups
    in the Practice panel. Answer filters read the real numbers of an answer form (a rational, a + b√d, items of a set
    or tuple) — they used to read the form's internals (the surd index or the choice index), which made the range
    filters of C21–C23 wrong. A choice, complex or expression answer has nothing to filter: filters are not offered
    and never accept it. Options that cannot hold together are named before generation (`optionProblem`), and
    `generateBatch` refuses contradictory filters with 0 attempts. The option table was re-measured.
  - **Arabic inline formulas** (17 strings, new and older) are wrapped in Unicode isolates (LRI … PDI) so a formula
    such as 0° ≤ x < 360° keeps its left-to-right order inside right-to-left text.
  - No Worker, database or UI-layout change beyond the options panel. The app version stays 3.5.0 (the Algevia 3.5
    programme); the new data carries its own dataset version, 3.2.0.

- **D-78** 2026-12-19 · **Algevia 3.5 Release P: Computer Science dataset 1.2.0, six answer formats, diagrams and
  the SQL lab.** Under D-76. New dataset `algevia-cs-12` 1.2.0 in `public/data/cs-12/` (own root manifest, answer
  forms): thirteen categories CS17–CS29, 1,000 each (200 per level), 13,000 in total, bringing Computer Science to
  29,000. Datasets 1.0.0 and 1.1.0 and every mathematics dataset are not touched.
  - **Subjects:** ER modelling (CS17), functional dependencies and decomposition (CS18), writing SQL (CS19), graph
    algorithms (CS20), processes and threads (CS21), synchronisation and deadlock (CS22), routing (CS23), network
    protocols (CS24), NFAs, pushdown automata and Turing machines (CS25), formal languages (CS26), programming
    fundamentals (CS27), design principles (CS28), software testing (CS29). Levels, conventions and the independent
    checks of each are in `docs/CS_DATASET_12.md`.
  - **Answer formats** (`docs/ANSWER_FORMS.md` §6): multiple selection (`multi`: exactly the right set), matching
    (`match`: every pair), ordering (`order`), short tokens (`tok`: case, spaces and quotes normalised), tables
    (`table`: only the asked cells) and query results (`rows`). Each has a widget in both languages; fields are
    marked one by one, but an exercise is correct only when every field is (no partial credit).
  - **Graph and state-machine questions** carry `data.diagram` (a graph or an automaton), drawn as SVG under the
    question with the same labels as the text; the text still lists every vertex, edge and transition, so the
    diagram is an aid, never the only source.
  - **SQL lab:** CS19 asks the owner to write a SELECT; it runs only in the existing in-memory sql.js worker (never
    D1, never the results database; one statement, 2,000 characters, 100 rows, 3 s) and is assessed by comparing its
    result with the expected rows: columns by position (names ignored), rows as a multiset, order only when the task
    sorts, NULL equals only NULL, numbers by value (1e-9 relative), text exactly, a truncated result never accepted.
    The sandbox of CS03/CS10 gains "Compare with the question's query" under the same rules.
  - **Sandbox column types (latent defect fixed):** the worker typed each column from the first row, so a NULL there
    made a number column TEXT and its numbers came back as text (number ≠ text, so a right query was marked wrong).
    No CS03/CS10 record has a NULL, so it never showed; CS19 has NULLs and an E2E run found it. A column now takes
    its type from its first non-NULL value (`src/sandbox/run.ts`, shared by the worker and a unit test that runs all
    1,000 CS19 reference queries in sql.js and compares them).
  - **Sandbox time limit (defect from Release K, found live after the Release P deploy):** the 3 s limit started
    before the worker had loaded sql.js's WebAssembly (0.7 MB; 3.1 s uncached on the owner's line), so a first run
    without the service-worker cache was always stopped mid-download, and the download never completed. The worker
    now reports when the engine is ready; the 3 s limit counts the query only, and loading has its own 30 s limit
    (`LOAD_LIMIT_MS`, then "the SQL engine could not start"). An E2E test delays the WebAssembly file by 4.5 s.
  - **Verification:** every record is checked by a second TypeScript algorithm before it is written; Python (standard
    library, `scripts/verify/cs12/csNN.py`) rebuilds the question, the whole answer and every step from the data and
    checks the answer by a third route. Mutation tests during development: every wrong option, swap, toggle and
    changed cell was rejected.
  - **Design choices:** BCNF and minimal-cover questions are generated only when the stated procedure gives a unique
    answer; regular expressions with a redundant alternative are not generated; conceptual categories (CS28) use
    reviewed templates with an exhaustive check that no other option also fits.
  - No Worker, database or cloud change. The app version stays 3.5.0; the new data carries its own version, 1.2.0.

- **D-79** 2026-12-19 · **Algevia 3.5 Release Q: visualisation completion, UI review, puzzle and print regression,
  final consolidated matrix.** Under D-76; the last release of the 3.5 programme (after it, no new expansion: wait
  for the owner's practical feedback).
  - **Q1 visualisation** (Graphing & Visualisation page, no new dependency, nothing typed is executed):
    - *Domain and range:* the Functions tool shows each function's domain over the view in interval notation. Runs of
      defined samples have their ends located by bisection and marked included or excluded (`sqrt(x−2)` → [2, …],
      `ln x` → (0, …]); vertical asymptotes (|f| beyond 1e8 next to the break, or an isolated excluded point) and
      finite jumps are listed (`numeric.ts` `domainOver`). It is a sampling method (801 samples) and says so.
    - *3D vectors:* a new tab with u + v, u − v, u · v, u × v (determinant layout and expansion), |u × v| as an exact
      surd, parallelogram and triangle areas, exact cos θ (θ in degrees marked approximate), perpendicular/parallel
      tests, the triple product, volume and coplanarity, drawn in a rotatable orthographic view (`viz/vec3.ts`).
    - *Distributions:* binomial, geometric and discrete uniform with exact fractions for P(a ≤ X ≤ b), mean and
      variance (standard deviation as an exact surd); Poisson and normal as decimals marked "≈" (erf to about
      1e−14, method stated); a shaded chart, keyboard-readable bars and a value table (`viz/distributions.ts`).
    - *Logic circuits:* the truth-table expression is drawn as a gate circuit (chains of one operator are one gate;
      an XOR chain is one parity gate), with input toggles and wires coloured by value (`viz/circuit.ts`).
    - *Equations* stay as intersections of f and g with their coordinates (no separate equation tool); *matrix
      transforms* (2×2 on the grid), *graphs* and *state machines* were already present, and the Release P question
      diagrams (`DiagramView`) are unchanged.
  - **Q2 UI review:** a permanent E2E sweep opens all 20 pages on a 375 px phone in Arabic and English, light and
    dark, and fails on page overflow, a KaTeX error or a console error. One defect found and fixed while reviewing:
    the standard deviation and its decimal were reordered by the right-to-left layout.
  - **Q3 puzzle and print regression:** 17 types (Sudoku, crosswords, word search and 14 logic kinds), 15 printable
    (sliding tiles and memory pairs screen-only). One E2E workbook prints all 15 types at a 30 mm margin with a
    compact key (A4, every page rendered by pdf.js). Sudoku offers 1–9 per page at margins 0–22 mm in both
    orientations; at larger margins in landscape 9 per page is withheld because a 9×9 grid would fall below the
    legibility minimum (A4 up to 27 mm, Letter up to 22 mm) — existing behaviour, now tested and documented.
  - **Q4:** the final consolidated matrix is in `docs/REQUIREMENTS_RECONCILIATION_3.md` ("Final consolidated matrix").
  - No dataset, Worker, D1 or sync change; app version stays 3.5.0. Tests: unit 892 → 939, E2E 105 → 115.

- **D-80** 2026-12-20 · **Algevia 3.5.1: Hidden Password word search and resumable puzzles** (owner brief
  "Algevia 3.5.1 — Word Search Hidden Password and Puzzle Persistence"; requirements FB-10 … FB-17, no ID conflict).
  - *FB-10:* a second word-search game, Hidden Password, default for new puzzles and new Workbook sections; classic
    unchanged and kept for every saved configuration without a mode. Separate generator
    `wordsearch-password@1.0.0` (ids `WSP-…`), independent verifier with 8 checks, measured support table; only
    supported combinations are offered. Scoring: total = words + 1 (the password). Details: `docs/ASSESSMENT.md` §7.1.
  - *FB-11 … FB-16:* Sudoku (with new pencil marks), crosswords, word search (both games), number search, sliding
    tiles and memory pairs resume exactly. The session keeps its shape; a new local-only `play` store (IndexedDB
    `algevia-results` version 3, additive) holds the puzzle snapshot and play state per session. It is never passed
    to synchronisation: no new data category leaves the device, no D1 migration, no Worker change.
  - *FB-17:* "Unfinished puzzles" in My Workspace (filter, sort, resume, restart and discard with confirmation), puzzles
    in Home "Continue learning", and a resume offer on each puzzle page. Discard = status `abandoned` (kept, never
    counted); restart = the existing new-attempt semantics.
  - Corrupted or unsupported saved state is explained and kept until discarded; it is never repaired or regenerated.
  - App version 3.5.1. Datasets, exercise engines and the cloud are unchanged. Model: `docs/ASSESSMENT.md` §22.
- **D-81** 2026-12-27 · **Algevia 4.0 "Personal Learning Academy" and Engineering Skills 2.0** (owner brief of
  2026-12-27: 87 functional and 12 design requirements; Releases R to AA; then stop and wait for feedback).
  - *Traceability:* `docs/ALGEVIA_4_REQUIREMENTS.md`, one row per requirement; `check-requirements.mjs` refuses a
    missing or doubled id, an unknown status and "Fully implemented" without evidence.
  - *Skills:* all 11 kept and brought to one standard form; five added (`algevia-curriculum`,
    `algevia-lesson-authoring`, `algevia-content-verification`, `algevia-puzzle-integrity`, `algevia-visualization`);
    three candidates merged. Audit and reasons: `docs/SKILLS.md`. `pages-release` stays owner-only, now enforced by lint.
  - *Educational content* is authored as YAML in `data/source/learn/` and compiled to static JSON packs; prerequisites
    exist only between concepts; identifiers do not depend on the place in the curriculum
    (`docs/EDUCATIONAL_CONTENT_SPEC.md`). Alternatives: Markdown/MDX (would need HTML or executable content and could
    not be checked field by field), hand-written JSON (unreadable for long bilingual text).
  - *"Verified" means executed:* claims, scripts and programs are run by `verify_lessons.py`, which refuses a check that
    also passes with a wrong answer; everything else is counted as editorial review.
  - *Budgets:* `app/frontend/budgets.json` limits first load (230 KB gzip; 196 KB in 3.5.1), largest script (760 KB;
    721), shell precache (6,200 KB; 5,150) and the precached learning index (64 KB). Raised only by a decision.
  - *Gate:* independent checks run at the same time; each check and its pass condition are unchanged.
  - *Dependency:* `yaml` 2.9.1 (ISC) becomes a direct development dependency; it was already installed transitively
    and is not part of the app.
- **D-82** 2026-12-27 · **Design System 2.0** (Algevia 4.0 Release S, H01–H12).
  - *Look:* academic blue for actions, a navy bar, emerald kept for the mark and for success. All colours are tokens with a
    computed contrast in both themes.
  - *Menu:* the groups of the brief, collapsible, with an icon rail on wide screens and a drawer on phones. A group appears
    only with content. No route changed. The arrangement of menu and Home stays on the device and is not synchronised.
  - *Dialogs* use the browser's `<dialog>` and add no dependency.
  - *Search* covers names the application already holds; the index of lessons and personal items stays in Release Z (G01).
  - *Printed pages:* a second page design with the geometry of the first, default for new workbooks and offered beside the
    classic one. A stored workbook without a design rebuilds with the classic one; its page contents equal those of 3.5.1.
  - *Tests changed on purpose:* the wide-formula test reads each formula while it is on screen. With slow fonts it also
    reported off-screen formulas, in 3.5.1 as well; with fitting switched off it still fails.
  - No dataset, engine, Worker, D1 or synchronisation change; no new dependency.
- **D-83** 2026-12-28 · **Learning Center** (Algevia 4.0 Release T, A01–A12).
  - *One group "Learn" in the menu* with seven pages (`learn`, `paths`, `tutor`, `cards`, `formulas`, `glossary`,
    `concepts`). Exercise and puzzle pages link to the lesson of their topic; earlier routes are unchanged.
  - *Published as single files with an index*, not as one pack per domain: opening a lesson costs one small file. Only the
    index is precached. Lessons are kept once read; a domain is stored on request.
  - *Reading and flashcards are not evidence of mastery.* They are personal items that write no session and are not
    synchronised; the rules are in `docs/ASSESSMENT.md` §23.
  - *The tutor decides or says that it cannot.* Five kinds of problems with an exact decision; no text comparison, no guess.
  - *First lessons:* nine lessons with 45 worked examples prove the format end to end (linear algebra, logic, number bases,
    binary arithmetic, SQL). The lessons for all categories and puzzle types are Release U.
  - *Terms* follow the wording the application already uses (for example "جدول الصواب", "المتمم الثنائي").
  - No dataset, engine, Worker, D1 or synchronisation change; no new dependency.
- **D-84** 2026-12-28 · **Mathematics, Computer Science and Puzzle Academy** (Algevia 4.0 Release U, brief §15–19, F01).
  - *One lesson per exercise category and one tutorial per puzzle type.* A category that belongs to an earlier lesson shares
    it; no category is left without one (`validate-content.ts --coverage`).
  - *Every batch was written and then reviewed by a second reader* that had not seen the author's reasoning and recomputed
    the results by its own route. Both were AI agents; no person other than the owner has read the lessons.
  - *The exercises' word wins.* A lesson uses the Arabic term of the exercises it leads to and names a widespread other
    term once. Where interface texts contradicted each other, one word was chosen (`strings.ts`; no published data changed).
    Decided terms: `bilingual-terminology.md` of `algevia-lesson-authoring`.
  - *Puzzle boards are data, not pictures* (block `board`): the script that checks an example solves the board the reader
    sees, and compares every board of the steps with the solutions.
  - *The verifier reads more:* matrices, vectors and aligned lines are recomputed as well as numbers.
  - *Terms, formulas, cards and the concept map are filtered by subject*, because the whole lists became long.
  - *Diagrams* (also those of the exercises) place labels and loops where no arrow or other label is in the way. The data
    of the exercises is unchanged.
  - No dataset, engine, Worker, D1 or synchronisation change; no new dependency.
- **D-85** 2026-12-28 · **Data, AI, research and professional domains** (Algevia 4.0 Release V, brief §20–24, C01–C18).
  - *Curriculum first.* Subjects, objectives, prerequisites and assessment of the four domains passed the validator before
    a lesson was written. Every lesson has one place; joins, probability, algorithms and tests stay in the lessons of
    Release U and are linked, not repeated.
  - *No separate exercises for these domains.* Exercise datasets are unchanged; a lesson links to categories that train the
    same skill, and each subject says how it is assessed.
  - *Made-up data only.* All studies, companies and figures in examples are invented and marked as such; no lesson presents a
    simulation as a measured result. No external AI model is used; every program is small and gives the same output each time.
  - *Standards and laws were opened, not remembered.* `references.yaml` records version or date, address and day of access.
    A law is described, never applied to a real case; no lesson gives legal advice or suggests certification.
  - *Terms of the Saudi data protection law* for controller and processor (جهة التحكم، جهة المعالجة). One Arabic word for cost
    (تكلفة) in all lessons, also in six of Release U.
  - *Security lessons are defensive*: how to protect, detect and recover; no attack instructions.
  - *Scenarios close to common textbooks were replaced* in the pattern lessons.
  - *Limit of the precached learning index raised from 64 to 90 KB* (`budgets.json`); measured 77.9 KB for 156 lessons. The
    shell precache keeps its limit (5,381 of 6,200 KB). Lessons themselves are still loaded on demand.
  - *Learning paths are grouped by domain*, because 27 in one list were hard to scan.
  - *Overlapping session checks* (`CloudSection.tsx`): an older check never replaces a newer result. The fault was there
    before 4.0 and only affected the displayed status. Sign-in, tokens and requests are unchanged.
  - No dataset, engine, Worker, D1 or synchronisation change; no new dependency.

- **D-86** 2026-12-28 · **Laboratories and tools** (Algevia 4.0 Release W, brief §25–27, B01–B15, E01–E12;
  `docs/LABORATORIES.md`).
  - *One frame, one registry.* Two menu entries (`#/labs`, `#/tools`) share one page. An entry names its lessons and exercise
    categories, and lessons and exercise pages find their laboratories there; published lessons are unchanged.
  - *Extended, not copied.* The tools of Graphing & Visualisation became components that the laboratories show as views. `#/viz`
    and all its addresses stay (since D-90 it opens the entry "Functions and graphs", and earlier addresses lead to the view that shows the drawing). Exercise engines are called for their algorithms; they only gained `export` keywords, so every
    dataset stays byte-identical.
  - *Exactness is part of the result:* `=` exact, `≈` rounded, `~` simulated. The calculus tool in `#/viz` now also marks its
    rounded values.
  - *Rounded results carry an error bound.* The scientific calculator, root finding and integration show only the digits their
    bound supports, and say so when no digit is certain. Bisection claims a bound only where interval arithmetic proves the
    signs; reaching a small step is not called a zero.
  - *Own matcher for regular expressions.* It simulates the automaton, so its work grows with pattern × text and never explodes.
  - *Query plan in the SQL sandbox (extends D-73).* The page can ask how SQLite would answer a query. The text passes the same check
    as before, and only then the application itself puts `EXPLAIN QUERY PLAN` in front; the query is not run. Worker, fresh
    in-memory database, one statement, row and time limits are unchanged; typing `EXPLAIN` is still refused; D1 is not involved.
  - *The check of the SQL sandbox reads comments and quotes in one pass, as SQLite does.* Before, nested comment marks could hide a
    statement such as `ATTACH ':memory:'` from the check (since 3.1). It could only reach the throw-away in-memory database.
    Seventeen hostile texts are now tests.
  - *Formulas never define macros.* A macro bomb of 988 characters within KaTeX's own limits took about 12 s, and an imported
    exercise file could have carried one. The one function that renders formulas (`renderTex`) now shows a formula that
    defines macros as plain text; only the row spacing used by the published formulas is allowed. KaTeX's options are
    unchanged. The LaTeX editor also limits nesting and the size of the preview.
  - *The complexity analyser covers declared loops, recurrences and known algorithms* and otherwise says "not covered". It never
    analyses a program.
  - *Corrected on the way:* the end points of steep lines in plots were moved towards the drawing, which gave the lines a wrong slope
    (`Plot.tsx`, since 3.0); arrow labels of the automaton were dark on dark.
  - No dataset, Worker, D1 or synchronisation change; no new dependency.

- **D-87** 2026-12-28 · **Personal learning** (Algevia 4.0 Release X, brief §28–31, D01–D10; rules in `docs/ASSESSMENT.md`
  §24–§32).
  - *Concept mastery needs exact links.* Concepts now name the exercise types that test them, not only the category. A category
    such as C35 trains four different concepts; one number for all was not evidence for any of them. On the way three wrong
    links were removed: joins were linked to a category without joins, the dot product and Boolean simplification to
    categories that never ask for them. An independent review then compared every link with the published exercises: 19 types that
    fit no concept are listed as `UNTIED` with their reason instead of being tied to a near one, and four concepts (base
    conversion, binary addition, SQL `WITH`, window functions) keep only their knowledge questions as evidence. Lesson content
    1.3.0; no exercise changed.
  - *Two scales, one status.* Exercise answers and knowledge questions are never added. The later answer to a knowledge
    question can repair a wrong one, but only on another day.
  - *The diagnostic is the existing test.* It gained a path and knowledge questions for lessons without exercises. Its report of
    §15 is unchanged. Placement is a suggestion.
  - *A plan without pressure.* Schedule and dates are derived on every visit from choices and records. There is no overdue state, no
    reminder and no penalty for a missed day.
  - *Exam = standard test with sections.* The kind stays `standard`, new fields are optional, so older versions and the server
    read these sessions. No second runner or scoring. Tests now store what is typed at once, and two tabs with one test are
    joined question by question instead of the last save winning; this also holds for ordinary tests.
  - *A page only reads the hand-over while it renders.* "Continue" was used up by a render that React may discard, so a test or
    puzzle now and then opened as an empty page (since 3.0). It is now cleared when the page stands (`learning/launch.ts`).
  - *Revision keeps five results apart* instead of one invented total.
  - *Report and Performance share their functions,* so they cannot disagree. Three views were added to Performance; its first view
    is unchanged.
  - *Achievements are replayed, not stored,* and none is given for opening pages or reading.
  - *Three new pages* (plan, diagnostic, revision). Home gained one link; it does not load the lesson references.
  - *Storage:* choices use the synchronised kind `pref`; diagnostics and revision sessions are new kinds that stay on the device until
    Release Z. No Worker, D1 or dataset change; no new dependency.

- **D-88** 2026-12-29 · **Puzzles** (Algevia 4.0 Release Y, brief §32–36, F02–F10; rules in `docs/PUZZLE_POLICY.md` and
  `docs/ASSESSMENT.md` §33–§36). The puzzle types grow from 17 to 22, the printable ones from 15 to 19.
  - *The 17 existing types are untouched:* generators, versions, seeds and fingerprints; the stored samples of
    `puzzle-reproducibility.test.ts` were only extended.
  - *Chess: a small own rule engine, no engine from elsewhere.* 300 positions made for Algevia (60 per level: mate in one, mate in
    two with a check, winning material by a named tactic, mate in two with a quiet move, mate in three). The level names the task, not a
    rating. A move is judged by search, never by comparing it with the stored line; it runs in a worker. A second program with
    another board model repeats the proofs before every release. The review found four level-3 positions whose tactic no longer held one or
    two half-moves deeper; they were replaced before publication, and all 60 are now also proved at 5 and 6 half-moves.
  - *Cryptograms: "one reading" means within the word list.* Whether another sentence of the language fits cannot be proved, and
    the page says so. In Arabic the forms أ إ آ ا are one letter, as in the crosswords. The review found frequent Arabic words
    missing from the list that proves the reading, which had allowed second readings; the list was completed before publication.
  - *Anagrams accept every listed word.* Right letters without a listed word get "not in the word list", not "wrong", because the app
    cannot judge every word of a language.
  - *Mental arithmetic is a puzzle, not mathematics evidence,* and is never printed (D-62). Accuracy and active time are two
    figures. Best times are compared only within the same options, and only when every answer was right.
  - *Hints in stages: where, why, value.* Each stage counts as help. The reasons are derived from the rules and the board; where there
    is no short argument, the hint says so. The value alone is no longer the first thing shown, so hint counts before and after this
    release are not comparable one to one. Stored results are not changed.
  - *Sudoku strategies are a module of their own* (`sudoku-strategies@1.0.0`, 14 strategies up to colouring and assume-and-refute).
    The grader `sudoku@2.0.0` and all levels stay as they are, so no existing puzzle changes its level.
  - *A finished board is finished.* Solved or revealed boards take no more input; "Restart" begins an attempt of its own that is marked as a
    repetition and is no record. This also corrects the older types, where changing one cell of a solved board produced another quick result.
  - *The daily pack is a function of the date and the choices.* Five groups of types, one type per group; a group moves
    on each time it is taken, so every type comes within five days in packs of five and nine in packs of three. It
    reuses the ordinary puzzles and sessions, makes no request, and is separate from the Daily Challenge. The choices of
    a day are fixed once its first puzzle is started, otherwise a change would leave results that belong to no pack.
  - *Editors only where the app can check the result* (8 of 22 types). A board with several solutions can be kept as a draft but never
    played. Custom puzzles stay on the device and count in no statistic, because the player knows the solution.
  - *Room in the offline storage without raising the limit.* The app now loads compact copies of the two dictionaries
    (`public/data/dictionaries/app/`, built and compared by `scripts/build-app-dictionaries.ts`). The full files with source, licence and review
    status stay published and unchanged. The limit of the shell precache stays 6,200 KB.
  - *Lessons:* a tutorial for each new type and a second Sudoku lesson with the advanced strategies; a new path for word puzzles.
    The existing path for number puzzles was left alone, so that finished paths stay finished. Lessons can now show chess boards.
    Lesson content 1.4.0.
  - *The Worker must accept the five new kinds before the site offers them* (`PUZZLE_ACTIVITIES`); no migration, no new table.
  - *CI runs two browser tests at a time* instead of one, so that the longer suite stays within the time limit of the job.
  - No dataset change; no new dependency.

- **D-89** 2026-12-29 · **Workspace, search, offline content and synchronisation** (Algevia 4.0 Release Z, brief §37–43, G01–G10;
  rules in `docs/ASSESSMENT.md` §17, §23 and §37, `docs/OFFLINE_OPERATION.md`, `docs/cloud/OFFLINE_SYNC.md` §17–§19).
  - *The search runs in the tab, over lists that are on the device* (`ui/search.ts` matches and ranks, `ui/searchIndex.ts` collects).
    A query is not sent, not stored and not written into the address. Letter case, Arabic vowel marks, forms of alif, the article and
    the digits of either script do not matter. A whole name comes first; one typing error is forgiven only when nothing else
    matches, and the page says so. The names of concepts, terms and formulas are a file of 67 KB (`names.json`) that is
    loaded with the first search and not precached.
  - *The notebook is the old note with optional fields.* Tags, several links, pinning and formatting are stored only when used, so a note
    written before stays byte for byte what it was. Formatted text is a small part of Markdown that is read into data and drawn as
    elements: never HTML, a link leads only to a page of the app or an https address, a formula passes the limits of the LaTeX editor.
    Known limit: an older app version that edits a note drops the new fields.
  - *An import shows first what it will do.* It adds and updates, deletes nothing, and refuses what its reader does not understand.
  - *Bookmarks and favourite exercises stay two things.* Favourites were not touched. A bookmark keeps the title in both languages, so a list needs
    none of the content.
  - *A reading place is a part of a lesson,* not a position in pixels, so it survives another width, language or edition. "I finished
    reading" is a separate mark that can be taken back. Neither is evidence of mastery.
  - *Focus mode lives in the memory of the tab,* so a reload always starts with the whole application; Escape or its button leaves it.
  - *Unfinished puzzles travel as whole snapshots, never as moves* (G06). No clock decides which one is right: each state names the revision
    it continues, and only when both devices progressed differently is the owner asked. The version not chosen is kept for 30 days. A
    finished puzzle is final and has one result. Active time is kept per device and added once. A snapshot is queued on leaving and otherwise
    at most every two minutes, which costs 4.3 % of the free rows written per day in heavy use (measured on local D1,
    `docs/cloud/COST_AND_CAPACITY.md`).
  - *Two new consents, both off.* "Unfinished puzzles" and "lesson progress and bookmarks" are choices of their own. Until now the twelve logic
    boards without a play record travelled with the learning results; since Release Z the results choice carries only finished puzzles, so
    there is one way and one consent. Rows of unfinished boards that older versions sent stay in the account and are ignored.
  - *Records of two devices are joined, not overwritten* (`learning/itemmerge.ts`): answers, tries, card reviews, the later place. The function
    gives the same result in any order and when repeated. The server decides by the revision that a change continues, not by the clocks, so a
    device that has not seen the other one's answers gets them back and joins them before it sends.
  - *A better end of a puzzle wins,* whatever the clocks say: solved, then solution shown, then ended without a result. Of two equal ends the
    account's stands, so all devices show the same time.
  - *What arrives is marked until it is stored.* Results live in one database, the synchronisation in another. A row of the account keeps a mark
    until it is written among the results; a closed page or a full storage delays it and cannot lose it (`algevia-personal` version 4).
  - *A deletion is remembered before it is carried out,* because the page can close while a synchronisation is running. It is then done everywhere
    or nowhere. What had never been sent is forgotten with its waiting change when it is deleted while its choice is off.
  - *Consent is read at the moment of sending,* not at the start of a cycle.
  - *Storage that refuses is said, not hidden.* The records concerned stay in the tab, the app names their number on every page and tries again.
    Before, one failed write switched the whole tab to memory without a word.
  - *A write is ended explicitly* (`commit`), in both databases. Without it the browser ends a write a turn later, and a page that is closed
    in that turn loses it: when a tab was closed at once after a write, 6 of 15 were lost without `commit` and 1 of 15 with it (Edge).
  - *Migration `0008` only adds* two tables. The list of kinds in `personal_items` is a `CHECK` that SQLite cannot change without rebuilding the
    table; that table was left alone. The Worker is updated before the site.
  - *Downloads have a page of their own* (`#/offline`) with domains, subjects, exercise categories and the print fonts. A pack that was wanted
    is marked in the cache, so that new lessons of a downloaded subject are offered as an update, and "partly downloaded" is a state of
    its own. Removing a pack touches caches only. The list in Settings became a link.
  - *A version is installed whole or not at all.* The update was rehearsed with the published and the new version in one browser profile, and
    afterwards the app did not open without a connection: the start page in the new shell came from the browser's cache and named scripts of the
    version before. GitHub Pages lets every copy live ten minutes, and its servers ignore a query string and `no-cache` (measured on the live site), so
    an older file cannot be avoided, only recognised. The service worker therefore carries the list of its files, stores nothing that is not on it,
    and asks no network when it takes over. The start page says when it was built; an older one never replaces the stored one. That time is not in
    `sw.js`, so that a deployment without changes offers no update. Rules: `docs/OFFLINE_OPERATION.md`, "How a new version arrives".
  - *One Home, not two.* G09 and H03 are one feature. The one part "today" became seven parts that can be hidden and moved, new
    parts show recommended lessons, concepts and the last diagnostic, and four ready-made arrangements exist. An arrangement made before
    keeps its order and its hidden parts; whoever never arranged anything gets the new standard. Every number comes from the function
    of the page behind it. The concept graph without texts (`graph.json`, 36 KB) lets Home calculate without the reference files.
  - *Related topics are calculated* from the concept graph and the published lessons, so a link cannot lead nowhere. Nothing is written by hand.
  - *Shortcuts stand in one list* (`ui/shortcuts.ts`) that the listener, the help and the tests read. Single keys do nothing in fields, on boards
    and under dialogs; all can be turned off.
  - *Three reviews with the task to break it* read the synchronisation, the downloads with Home, and the search with the notebook. Every defect got a test that failed
    before the correction. Several whole devices now run in one test process against the Worker's own code (`tests/unit/support/sync-lab.ts`).
  - *Requests are as large as the computing time allows.* The measurement on Cloudflare (staging, synthetic data) showed what a proxy in Node had not: a
    request filled to the limits took up to 13.8 ms (sending) and 12.5 ms (receiving) of the 10 ms that the free plan allows. All were answered, but
    nothing promises that. A push now takes at most 64 KB instead of 200, a page 8 unfinished puzzles and 8 sessions instead of 20 each.
    Ordinary use needs 1–4 ms and does not notice it; a device that fetches a long history asks more often. The limits for pushes and for
    sessions date from D-62, so results were concerned as well. Numbers: `docs/cloud/COST_AND_CAPACITY.md` §8.
  - *Older defects, in the published app until this release:*
    - A category of an extension dataset (for example CS01) that was downloaded alone could not be opened offline, because the loader insisted
      on the baseline manifest (since 3.0).
    - Published Computer Science exercises were never found by their identifier, so their favourites, history reviews and imports were skipped
      or refused (since Computer Science was added).
    - A new version that was installed within ten minutes of the last visit could store the start page of the version before, and one that took
      over without a connection deleted every stored app shell. After either, the app no longer opened offline (since D-71).
    - Synchronisation of results and workspace: a row could be counted as received although the page closed or the storage refused before it was
      written; results deleted on another device came back when the choice was switched on; changes of a device whose clock was behind
      could be ignored for ever; a solved puzzle could give way to an attempt that was only ended on another device; a deletion of a note was
      lost when the page was closed while a synchronisation was running; switching a choice off did not stop an upload that was running.
    - When the server had ended a session, "Your session has expired or was ended" gave way to "Not signed in." after 0.4 s. The reason now stays, in every
      tab, until the next sign-in.
    - "Try again" on the error page could not help when a file of the app had not arrived. It loads the app again now, unless something is still only
      in this tab.
    - In the tutor the caret went to its place behind an inserted symbol only with the next drawn frame (since Release T). What was typed before that stood
      at the end of the line.
    - What a puzzle board did only after it was drawn could come after the first tap on a busy device. The first tap was then lost (number and
      word boards, chess), and a first tap on a paused puzzle that had just come back began a second unfinished attempt beside it (since
      3.5; boards that count a press at once, such as Minesweeper). Both are done together with the drawing now.
  - *Known limits.* A note edited on two devices while both were offline keeps the later edit. A puzzle opened in two tabs of one device keeps the later save.
  - No dataset change; no new dependency; no limit of `budgets.json` raised.

- **D-90** 2026-12-30 · **Integration and completion** (Algevia 4.0 Release AA, brief §44–§50; version 4.0.0). The brief was read again line by line against
  the finished app, by two AI agents with the task to find what is missing and by measurements on every page. What follows was decided while correcting
  what they found; rules of numbers stand in `docs/ASSESSMENT.md`.
  - *One rule for a number, wherever it appears.* Strong and weak categories count answers **without help** only, at least five, with the limit of
    *proficient* (70 %); before, a category practised with hints could be called strong. Under a filter the study time is the share of the matching questions. Study
    days are the same days in the streak, the records and the plan. (§4, §14, §18, §28)
  - *A puzzle shows how much is filled in, not how much is right.* With every digit one could read off whether it was right, while "Check" counts as help for
    the same answer. The recorded result is unchanged. (§22)
  - *Whatever ends an attempt asks once:* "Show solution", "End" on Home, "Restart". One tap used to be enough to lose a game.
  - *One name for a result,* and an address that opens it alone (`#/history?s=`). A puzzle says how it ended; only "solved without help" counts as solved alone.
  - *Plans say only what they can know.* No date without a study day, none for a goal of a category. Date and level of a goal can be changed. The diagnostic asks
    another question of a lesson each time, because the first is known to whoever read the lesson. In Smart Practice all categories are ticked at
    first; none ticked still means all, as in stored settings.
  - *Print design 3.* The rules stand above a logic puzzle (paper has no help page), small answer keys share pages, and a clue too small to read is
    left out of a small key. Designs 1 and 2 stay for stored workbooks; hashes of their pages are tests.
  - *`#/viz` is the laboratory "Functions and graphs".* Its other drawings had become views of laboratories in D-86, so the page showed them a second time;
    the brief wants no two pages for one function. The address and every earlier link to a drawing stay valid and lead to the one view.
  - *The groups of the menu are the domains of the Learning Center.* Data & AI Academy, Research and Professional open their domain there; no page exists twice.
  - *A page opens at its top, with its title in the tab and the focus on its heading;* "Back" returns to the place that was left (`ui/arrive.ts`). Before, a new
    page kept the scroll position of the last one, and a screen reader was not told about the change.
  - *The first tap counts.* The app listens for a new address and for keys from the moment its first picture stands (layout effects in `App.tsx`). Before, at least since
    3.5.1, a tap on the menu in the first milliseconds changed the address and not the page, and the same link did nothing afterwards.
  - *Formulas have a readable form* (MathML) for screen readers. It is added when the browser is idle, because writing it with the formula made large
    pages about 45 % slower.
  - *Language, direction and theme are set before the first picture* by a file of its own (`first.js`), since the content policy allows no script in the page.
  - *A page loads what it uses.* The names of the categories stand in a catalogue (`engines/catalog.ts`); the generators (170 KB compressed) load when an exercise is
    made or checked, and KaTeX only where a formula is drawn. What Home needs beyond the main script is one file (`divide()` in `vite.config.ts`); the build
    tool alone had made 26 of it and filled a third of them with drawing code and puzzle generators. Home needs 532 KB in 91 requests instead of 802 KB (3.5.1:
    718 KB, 103 requests), and its main script, style sheet and `first.js` load side by side. The registry exports what it did before; `catalog.test.ts` keeps
    generators and KaTeX away from Home.
  - *Identifiers of published content are permanent, and a tool guards them:* `build-learn.ts` refuses to publish when one that was published is missing;
    `--drop` names the exceptions. Every lesson belongs to a learning path. Every formula states its variables, conditions and an example.
  - *Content 1.6.0:* the lesson on evaluation methods, which the brief names and nobody had written; a further part of theory in ten lessons; 25 terms; the assumptions of
    29 formulas; seven pages of the SQLite documentation as references.
  - *One Arabic word for one thing* in the whole app: «علوم الحاسوب», «تصنيف», «لغز» and others (list in `bilingual-terminology.md` of the skill
    `algevia-lesson-authoring`). The app writes British English. The published name of category CS20 stays in its manifest (`publishedAr`), because datasets are not
    rewritten for a word.
  - *The code was read once more by three AI agents,* each a part of it: pages and boards; rules of learning, synchronisation and shared parts; laboratories, drawings
    and Learning Center. They reported 29 faults. All are corrected, each with a test that fails without the correction. What was decided on the way:
    - *A solution that was on the screen is known.* The puzzle counts as solved after its solution was shown, on whichever page it is opened, until the app is loaded
      again. (§33)
    - *A test that is running says nothing about its answers:* pages, search, notes and export name only how many are answered. (§4, §6)
    - *What is typed stays.* The gravest fault of the review was as old as the answer forms (3.1, D-72): a text answer could be typed only one key at a time, because
      its field was a component made anew at every drawing and lost the focus. The browser tests had put whole answers into the fields. They type key by key now, and a unit
      test refuses a component that is defined inside another one (`components.test.ts`; the lint rule for it did not see the case). A query that was typed but not
      run stays with its question.
    - *A part of the app that does not arrive is asked for once more* by itself (`ui/later.ts`), and only then the page offers "Try again". Under heavy load Edge breaks off
      the reading of a stored script about once in 300 to 600 openings, with 3.5.1 as well.
    - *A press that loads something opens its page only when the reader is still there* (`stillHere` in `ui/arrive.ts`).
    - *An index of an earlier edition,* still held by an open page or a device without a connection, may lack a name: the page shows what it knows instead of failing.
    - *Signs and numbers in an Arabic text.* A browser draws `2×3`, `−7`, `(1, 10)` and `f′` the other way round among Arabic words. The validator refuses such parts in
      lessons and a unit test in the texts of the interface (`turned`, content specification §5). In the worked steps of the 129,000 exercises one text of 360 was concerned.
    - *A study guide holds every term and formula its lessons use,* also those that belong to another domain.
  - *The check of stated numbers* (`project-facts.mjs --check`) now also reads lessons, paths, terms, formulas, examples, laboratories, tools and routes, in more documents.
  - *A development tool was updated* (`minimatch` 11.0.31, used by the lint programs only) because of an advisory of moderate severity. The app contains nothing of it.
  - *Unchanged:* all seven datasets, the generators and their versions, the chess bank, the sentences, the Worker, D1 and what is synchronised. No limit of
    `budgets.json` was raised, one was added (start page 320 KB, measured 298), and no check was weakened.

## Open — require owner approval
1. ~~Public deployment to GitHub Pages~~ — approved 2026-11-30 (O-06).
2. Deleting `archive/legacy-9999/18_Temporary/browser_profile` (Edge profile; may contain cookies), `00_Runtime/npm-cache`, `00_Runtime/venv`, `temp/dl-*`.
3. Confirming the five batch-quantity values (D-15).
4. Whether to adopt legacy-only categories (inverse matrices, matrix add/sub/scalar/transpose, multiplication, vector operations, polynomial algebra) — 5,000 legacy records exist for them. Word search and Arabic cryptograms exist since D-62 and D-88.
5. ~~Crossword language priorities, quantity targets, English dictionary growth~~ — settled by dictionary 3.0 (D-69).
6. ~~Priorities among candidate categories (programming tracing, SQL output, digital logic, KenKen/Kakuro, …)~~ — settled by D-63 (Computer Science D-66, D-73, D-78; cages and Kakuro D-68).
7. Resuming legal book acquisition toward the 600-title bibliography target and storage budget.
