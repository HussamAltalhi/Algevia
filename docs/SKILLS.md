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
| `offline-architecture` | No database, no server, no CDN; JSON + manifests; service worker/caches; sub-path compatibility | automatic for sw/data/storage/dependency changes or database/backend proposals; `/offline-architecture` | uses `app/frontend/scripts/verify-deployment.mjs` |
| `algevia-pdf` | Sudoku and crossword PDF workbooks only: layout, pagination, answer keys, Arabic shaping | automatic for PDF/puzzle changes or export requests; `/algevia-pdf` | — |
| `pages-release` | Release gate, push, Actions monitoring, live verification, rollback | **owner only**: `/pages-release [check\|release\|verify\|rollback]` (`disable-model-invocation: true` because it publishes) | uses `app/frontend/scripts/verify-deployment.mjs` |

## Design choices

- **Merged:** the proposed `exercise-catalog` skill is part of `math-integrity` — targets, quotas, uniqueness and
  coverage are checked by the same corpus pipeline and the same inventory script.
- **Not duplicated:** diff-level code review and security review use Claude Code's built-in `/code-review` and
  `/security-review`; `algevia-audit` covers project-level assessment only.
- **Owner-only:** `pages-release` deploys publicly, so Claude never starts it on its own.
- **Scripts over prose:** checks that must give the same answer every time (corpus invariants, check selection,
  skill/workflow lint, live-site smoke test) are scripts; skills describe judgement and procedure.

## Examples

- "I changed the cofactor generator — is everything still correct?" → `math-integrity`, then `regression-gate`.
- "The Arabic batch view cuts off the augmented matrix on my tablet" → `algevia-ux`.
- "Can we store practice history in IndexedDB?" → `offline-architecture` (explains the no-database rule and options).
- "Add PDF export for determinants" → `algevia-pdf` (out of scope without a new owner requirement).
- `/pages-release check` → readiness table; `/pages-release release` → push after the owner confirms.
- `/algevia-audit requirements` → refreshed traceability matrix.
