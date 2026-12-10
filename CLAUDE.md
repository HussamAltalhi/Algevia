# CLAUDE.md — working notes for AI assistants on Algevia

Algevia is a bilingual (Arabic/English), offline-first mathematics and puzzle practice library: a static React +
TypeScript + Vite app with 51,000 pre-verified exercises in JSON, in-browser generation, Sudoku/crosswords with PDF
workbooks. Public repo `HussamAltalhi/Algevia`, deployed to https://hussamaltalhi.github.io/Algevia/.
Specification: V2.0 (`Prompt1.md`); requirement status `docs/REQUIREMENTS_TRACEABILITY.md`; plan `docs/ROADMAP.md`.
Communicate progress to the owner in **Arabic**; keep code/identifiers in English.

## Hard rules (owner decisions)
- **Offline-first, JSON corpus remains database-free.** O-09 allows a separate Cloudflare Workers API + D1 for private single-owner learning records and optional IndexedDB for offline personal records/sync only. Existing LocalStorage settings and Cache API asset/dataset behavior remain supported. No CDN, no paid services, no public registration. Design of record: `docs/cloud/` (CL-001); cloud features default off, the corpus never enters D1, no secrets in Git; production deployed 2026-12-10 (D-61: Worker `algevia-personal-api-production`, D1 `algevia-personal`, Pages variable `ALGEVIA_API_ORIGIN`); any production change needs owner approval. Scope is personal use (D-61): after deployment, development is feedback-driven; do not start CL-006–CL-010 or add operational complexity unasked.
- **PDF only for Sudoku, crosswords and word search (D-62).** All other exercises are shown on screen.
- Approved corpus target **51,000** (15 targets, `app/frontend/src/engines/math/registry.ts`). Never inflate counts; never change quotas without approval.
- Final math answers are **exact integers** (never by rounding); worked steps must be valid, not just the answer.
- Required Arabic fonts: Aref Ruqaa, Aref Ruqaa Ink, Baloo Bhaijaan 2 — self-hosted (Fontsource), no CDN.
- Ask before: deletion, **any push to `main` (it deploys publicly)**, force-push or history rewrite (never without explicit approval), paid services, quota changes, scope expansion, system-wide installs.
- Never modify or delete `archive/legacy-9999` (only copy of previous work). Never commit private folders (`library/`, `catalog/`, `research/`, `archive/`, `backups/`, `runtime/`, `data/private/`, local audit evidence) or personal identifiers; commits use the GitHub no-reply identity.

## Skills (`.claude/skills/`, catalogue in `docs/SKILLS.md`)
`math-integrity` (engines, verifiers, corpus, quotas) · `regression-gate` (run before every commit) · `algevia-ux` (RTL, fonts, views) · `offline-architecture` (static app + database-free corpus; names the O-09 exception) · `algevia-cloud` (Worker, owner sign-in, secrets, operations) · `algevia-d1` (schema, migrations, SQL) · `algevia-sync` (IndexedDB, outbox, local migration) · `algevia-pdf` (puzzle PDFs) · `algevia-audit` (read-only assessment) · `/pages-release` (owner-only release).

## Commands (from `app/frontend` unless noted)
```
npm ci                                            # after any lockfile change or odd "binary file" errors
npx tsc --noEmit -p .                             # typecheck
npx eslint .                                      # lint (CI fails on errors)
npx prettier --check .                            # format check; `npx prettier --write .` to fix
npx vitest run                                    # 385 unit/property/integrity tests
node scripts/validate-data.ts                     # JSON Schema check of every published data file
npx vite build                                    # production build (ALGEVIA_BASE=/Algevia/ for Pages)
npx playwright test app.spec.ts offline.spec.ts math-layout.spec.ts robustness.spec.ts practice-mixed.spec.ts   # 57 E2E (needs a build; Edge locally, Chromium in CI)
npx playwright test --config tests/cloud/cloud.config.ts   # 32 cloud E2E on a build with ALGEVIA_API_ORIGIN (15 sign-in with a mock Worker, 17 sync with the real Worker on local D1; builds dist-cloud/)
VISUAL_OUT=../../reports/visual/<label> npx playwright test --config tests/visual/visual.config.ts   # before/after UI evidence
node scripts/build-corpus.ts                      # rebuild corpus (deterministic) — only on purpose
node scripts/build-brand-assets.ts                # regenerate the PNG icons and link-preview image from public/icon.svg — only on purpose
node scripts/audit-public.ts                      # public artifact allowlist audit
node scripts/verify-deployment.mjs <site-url>     # smoke-test a deployed/previewed site
# cloud/worker (O-09, local only): npm ci · npm run check (typecheck, format, 112 tests on local D1 with a fake GitHub incl. the backup drill, hygiene, licences) · npm run db:reset · npm run dev (creates a git-ignored .dev.vars with synthetic values)
# repository root:
node .claude/skills/regression-gate/scripts/affected-checks.mjs [--run|--full]
node .claude/skills/math-integrity/scripts/corpus-inventory.mjs
runtime\python312\python.exe -I scripts\verify\verify_corpus_sympy.py [--stamp]
runtime\python312\python.exe -I scripts\verify\verify_steps.py   # every worked-solution step, exact re-derivation
```
After changing any engine: rebuild corpus → SymPy verify (`--stamp`) → `verify_steps.py` → vitest → E2E; bump the engine `version` and `DATASET_VERSION`. A new step kind needs a checker in `verify_steps.py`, a label in both languages and an entry in `schemas/exercise.schema.json`.

## Conventions
- Node runs `.ts` scripts directly (type stripping): imports use `.ts` extensions; no enums/namespaces/parameter properties (`erasableSyntaxOnly`).
- Code in `app/frontend` is formatted by Prettier and linted by ESLint; CI fails otherwise (AUD-017). The 2026-12-01 reformat is in `.git-blame-ignore-revs`.
- Every UI string in both languages (`src/i18n/strings.ts`); math stays LTR-isolated and rendered by KaTeX with its own fonts.
- Tests/tools write results to the git-ignored `reports/local/latest/` (AUD-018, `app/frontend/scripts/evidence.ts`); a test run must leave `git status` clean (gate `clean-tree` row, CI step). Tracked evidence under `reports/` changes only on purpose: `ALGEVIA_EVIDENCE=1 <command>`, a full `build-corpus.ts`, or a full `verify_corpus_sympy.py --stamp`.
- `[hang-guard] <test>: still running after N s` in a unit run names code that never yields (an endless loop or search; `testTimeout` cannot stop it): fix that code, never raise the limit (AUD-031, `tests/unit/support/hang-guard.ts`).
- Docs: update `docs/PROGRESS.md` (results actually run), `docs/DECISION_LOG.md` (decisions), `docs/ROADMAP.md` (tasks). Never report a check as passed unless it ran.

## Environment quirks (owner's Windows machine)
- Project-local Python 3.12 with SymPy in `runtime\python312` (git-ignored); system Python lacks SymPy. Run tooling with `-I`; scripts that use multiprocessing need an `if __name__ == "__main__"` guard when wrapped.
- Git Bash rewrites `/Algevia/` in env vars to a Windows path: prefix with `MSYS_NO_PATHCONV=1`.
- No GitHub CLI installed; Git Credential Manager handles pushes (account `HussamAltalhi`). Public API (`api.github.com`) works unauthenticated for this public repo.
- A previous disk silently corrupted files with unchanged size/timestamps; if a tracked file behaves oddly compare `git hash-object` with the index.
- Restricted networks: the lockfile already uses `esbuild-wasm`/`@rollup/wasm-node` overrides and Tailwind 3.

## Definition of Done
Change matches the hard rules · `regression-gate` verdict SAFE (all required checks actually ran and passed) · tests added for fixed defects · docs/decision log updated · no private data in the diff · owner told in Arabic what changed, what was verified and what was not.
