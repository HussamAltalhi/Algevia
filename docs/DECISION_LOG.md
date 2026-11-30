# Decision Log

Format: ID · date · decision · reason · status. Superseded decisions are kept and marked.

## Owner decisions (V2.0 specification)
- **O-01** 2026-11-25 · Database-free architecture; JSON storage. *Active.* Supersedes the previous phase's SQLite research/lexicon databases (**superseded**, data exported).
- **O-02** · PDF only for Sudoku and crosswords. *Active.* Supersedes general workbook PDFs (**superseded**; historical PDFs preserved in archive).
- **O-03** · 51,000-exercise approved corpus (C01-A…C14). *Active.*
- **O-04** · Required Arabic fonts Aref Ruqaa, Aref Ruqaa Ink, Baloo Bhaijaan 2. *Active.*
- **O-05** · Static GitHub Pages target, zero cost; no deployment without approval. *Superseded by O-06.*
- **O-06** 2026-11-30 · Public repository `HussamAltalhi/Algevia` (personal account); every push to `main` deploys to GitHub Pages through GitHub Actions after the full CI gate; pull requests are validated, never deployed. Replaces the manual confirmation-phrase workflow. *Active.*
- **O-07** 2026-11-30 · Before the first public push, one line in `app/frontend/scripts/audit-public.ts` that contained an organisational e-mail-domain pattern was replaced in the three local commits that contained it (messages, dates and authors unchanged). The original history is kept only locally (`backups/git-history/*.bundle` and branch `local-backup/original-history`, never pushed). *Done.*
- **O-08** · Licence for own code and content not chosen yet (options in `README.md`). *Open.*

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

## Open — require owner approval
1. ~~Public deployment to GitHub Pages~~ — approved 2026-11-30 (O-06).
2. Deleting `archive/legacy-9999/18_Temporary/browser_profile` (Edge profile; may contain cookies), `00_Runtime/npm-cache`, `00_Runtime/venv`, `temp/dl-*`.
3. Confirming the five batch-quantity values (D-15).
4. Whether to adopt legacy-only categories (inverse matrices, matrix add/sub/scalar/transpose, multiplication, vector operations, polynomial algebra, word search, Arabic cryptograms) — 5,000 legacy records exist for them.
5. Crossword language priorities, quantity targets, English dictionary growth.
6. Priorities among candidate categories (programming tracing, SQL output, digital logic, KenKen/Kakuro, …).
7. Resuming legal book acquisition toward the 600-title bibliography target and storage budget.
