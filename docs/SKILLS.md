# Claude Code Skills — catalogue

Project skills live in `.claude/skills/<name>/SKILL.md` and are loaded automatically by Claude Code in this
repository. Each one holds a repeatable procedure so that `CLAUDE.md` can stay short.
Validate them after any edit: `node .claude/skills/regression-gate/scripts/lint-skills.mjs`.

| Skill | Purpose | Invocation | Supporting files |
|---|---|---|---|
| `algevia-audit` | Read-only audit: architecture drift, requirements traceability, debt, security, scores, roadmap | automatic for audit/assessment requests, or `/algevia-audit [full\|requirements\|architecture\|security\|<area>]` | — (uses `docs/REQUIREMENTS_TRACEABILITY.md`, `docs/ROADMAP.md`) |
| `math-integrity` | Correctness of generators, verifiers, worked steps, exact integer answers; corpus catalogue (targets, quotas, uniqueness, coverage) | automatic when math engines, core arithmetic, corpus or verifier change; `/math-integrity` | `scripts/corpus-inventory.mjs` (independent read-only invariants check) |
| `regression-gate` | Maps changed files to required checks, runs them, PASS/FAIL report before commit; fails if the checks changed any file in the working tree (`clean-tree`, AUD-018); explains `[hang-guard]` stops in unit runs (AUD-031); lint, format and data-schema rows (AUD-017) | automatic before commits/PRs; `/regression-gate` | `scripts/affected-checks.mjs`, `scripts/lint-skills.mjs` |
| `algevia-ux` | Arabic RTL / English LTR, independent fonts, KaTeX readability, batch/single views, visibility controls, accessibility | automatic for UI/typography/i18n changes; `/algevia-ux` | — |
| `offline-architecture` | Static app and database-free corpus: JSON + manifests; service worker/caches; sub-path compatibility; names the narrow O-09 exception | automatic for sw/data/storage/dependency changes or database/backend proposals; `/offline-architecture` | uses `app/frontend/scripts/verify-deployment.mjs` |
| `algevia-cloud` | O-09 cloud layer: Worker `/v1` API, owner sign-in (GitHub OAuth + bearer sessions), CORS/CSP, secrets, free-tier limits, monitoring, backups, cloud-disable | automatic for `cloud/worker`, `src/cloud`, sign-in, Cloudflare or provisioning requests; `/algevia-cloud` | — (uses `docs/cloud/*.md`) |
| `algevia-d1` | Private D1 schema, forward-only migrations, prepared SQL, indexes vs. row budgets, exercise references, restore integrity | automatic for migrations, SQL and "store X in D1"; `/algevia-d1` | — (uses `docs/cloud/DATABASE_DESIGN.md`) |
| `algevia-sync` | Opt-in IndexedDB store, durable outbox, idempotent sync, conflicts and tombstones, storage eviction, explicit migration of favourites/settings | automatic for `src/cloud` and favourites/settings storage changes; `/algevia-sync` | — (uses `docs/cloud/OFFLINE_SYNC.md`) |
| `algevia-learning` | Learning logic on recorded sessions: assessment, scoring, metrics, Mistake Bank, spaced repetition, mastery, Smart Practice, daily learning, advanced tests, confidence, insights, workspace, logic-puzzle results, the local-only feedback notebook (D-62–D-64, D-68, D-70) | automatic for `src/learning`, the Practice/Test runners and learning pages; `/algevia-learning` | — (uses `docs/ASSESSMENT.md`) |
| `algevia-pdf` | Puzzle-only PDF workbooks — Sudoku, crosswords, word search and the six logic puzzles (D-69): layout, pagination, answer keys, Arabic shaping, templates and rebuild, dictionaries 2.0 (frozen) and 3.0 | automatic for PDF/puzzle changes or export requests; `/algevia-pdf` | — |
| `pages-release` | Release gate, push, Actions monitoring, live verification, rollback | **owner only**: `/pages-release [check\|release\|verify\|rollback]` (`disable-model-invocation: true` because it publishes) | uses `app/frontend/scripts/verify-deployment.mjs` |

## Design choices

- **Merged:** the proposed `exercise-catalog` skill is part of `math-integrity` — targets, quotas, uniqueness and
  coverage are checked by the same corpus pipeline and the same inventory script.
- **Not duplicated:** diff-level code review and security review use Claude Code's built-in `/code-review` and
  `/security-review`; `algevia-audit` covers project-level assessment only.
- **Owner-only:** `pages-release` deploys publicly, so Claude never starts it on its own.
- **Cloud track (O-09, CL-001):** the six proposed cloud skills became three. Authentication and operations are part
  of `algevia-cloud` (one small single-owner surface, same files and reviewers); `algevia-d1` is separate because
  schema and migration mistakes are the hardest to undo; `algevia-sync` is separate because it runs in the browser
  next to the offline guarantees. A learning-analytics skill was deferred until there was code to guard; it exists
  since Algevia 3.0 Release A as `algevia-learning` (D-63).
- **Algevia 3.0 (D-63):** no new skill was needed for Releases D–H. Computer Science exercises follow the same
  corpus pipeline and verifiers as mathematics (`math-integrity`: `src/engines/cs`, `build-ext.ts --dataset cs`,
  `steps_cs.py`); Graphing & Visualisation and the grouped navigation are UI work under `algevia-ux` (the parser's
  no-eval rule is restated in `docs/ARCHITECTURE.md`); the logic puzzles' play and results sit under
  `algevia-learning` and their PDFs under `algevia-pdf`.
- **Algevia 3.5 (D-76):** no new skill. CS 1.2.0 (Release P, D-78) sits under `math-integrity` (`src/engines/cs/p`,
  `build-ext.ts --dataset cs12`, one checker module per category in `scripts/verify/cs12/`); the SQL lab under
  `offline-architecture` (the D-73 sandbox, now with `src/sandbox/run.ts`) and `algevia-learning` (assessment of the
  new answer formats); the answer widgets and diagrams under `algevia-ux`.
- **Scripts over prose:** checks that must give the same answer every time (corpus invariants, check selection,
  skill/workflow lint, live-site smoke test) are scripts; skills describe judgement and procedure.

## Examples

- "I changed the cofactor generator — is everything still correct?" → `math-integrity`, then `regression-gate`.
- "The Arabic batch view cuts off the augmented matrix on my tablet" → `algevia-ux`.
- "Can we store practice history in IndexedDB?" → `offline-architecture` + `algevia-sync` (O-09 allows it only in
  the opt-in cloud module, `docs/cloud/OFFLINE_SYNC.md`).
- "Add an endpoint that lists my weak categories" → `algevia-cloud` (prefer computing it in the browser) and
  `algevia-d1` if a query or index is really needed.
- "Add PDF export for determinants" → `algevia-pdf` (out of scope without a new owner requirement).
- `/pages-release check` → readiness table; `/pages-release release` → push after the owner confirms.
- `/algevia-audit requirements` → refreshed traceability matrix.
