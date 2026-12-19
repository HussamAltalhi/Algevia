---
name: regression-gate
description: >-
  Pre-commit regression gate for Algevia: maps the changed files to the checks they require (typecheck, lint, format,
  unit/property tests, corpus invariants, JSON Schema validation of the data, SymPy verification, build, public artifact audit, licences, E2E in Arabic/English, skill
  and workflow lint), runs them and reports verifiable PASS/FAIL. Use before every commit or pull request, after any
  code, data, dependency, workflow or skill change, and whenever someone asks "did I break anything?", "is this safe
  to commit/merge?" or "run the tests".
---

# Regression gate

The goal is a trustworthy yes/no before work is committed: run every check the change can affect, and report only
what actually ran. A check that did not run is **NOT RUN**, never "passed".

## Procedure

1. **Plan from the diff** (repository root):
   `node ${CLAUDE_SKILL_DIR}/scripts/affected-checks.mjs`
   - `--base main` to include all commits on the current branch; `--files a,b` for an explicit list;
     `--full` for every check (use before a release, after dependency changes, or when unsure).
   - Read the "Notes" it prints — they point to the domain skill to apply (math-integrity, algevia-ux, algevia-pdf,
     offline-architecture) and to manual review for unmapped paths.
2. **Prerequisites.** `app/frontend/node_modules` must match the lockfile (`npm ci` after dependency changes or if a
   tool reports "file appears to be binary"/syntax errors inside `node_modules` — this machine has had silently
   corrupted files before). E2E uses system Microsoft Edge locally (`channel: 'msedge'`) and Chromium in CI. The
   Worker checks (`wtypecheck`, `wformat`, `wtest`, `whygiene`, `wlicenses`; any `cloud/worker` change and `--full`)
   need `npm ci` in `cloud/worker` once; they run the Worker in local workerd with local D1 and never reach Cloudflare.
3. **Run:** same command with `--run`. It executes the planned checks in a fixed order and prints a PASS/FAIL table
   with exit codes and durations. Fix failures at their root cause; do not weaken, skip or delete tests to get green.
   A unit run that prints `[hang-guard] <test or file>: still running after N s` was stopped because that code never
   yielded to the event loop — `testTimeout` cannot interrupt it (AUD-031). Look for an endless loop or search in the
   named test and the code it calls; never raise the hang limit to get green.
4. **Domain invariants the scripts cannot see** — confirm by reading the diff:
   - no database, server, paid service, CDN or IndexedDB introduced outside the O-09 cloud paths
     (`app/frontend/src/cloud/`, `cloud/worker`) and the device's results database `algevia-results`
     (`app/frontend/src/learning/store.ts`, D-62/D-63), and none there without the algevia-cloud / algevia-sync /
     algevia-d1 checklists (offline-architecture);
   - cloud features still default off: a build without `ALGEVIA_API_ORIGIN` keeps today's CSP and creates no
     IndexedDB database; no secret, `.dev.vars`, database export or real personal record in the diff (algevia-cloud);
   - PDF export still limited to puzzles: Sudoku, crosswords, word search and the six logic puzzles (algevia-pdf, D-62, D-69);
   - local-only personal items (the feedback notebook, D-70) never become a synchronised kind (algevia-sync);
   - corpus counts/quotas unchanged unless the owner approved (math-integrity);
   - strings added to both Arabic and English, RTL preserved, KaTeX isolated from UI fonts (algevia-ux).
5. **Clean tree (AUD-018).** Checks write their results (JSON, screenshots, sample PDFs) to the git-ignored
   `reports/local/latest/`. The runner hashes every modified and untracked path before and after the run and adds a
   `clean-tree` row: FAIL lists each file a check wrote into the repository — a regression to fix at its source, not
   to restore and ignore. Do not edit files while the gate runs (your edits would be listed too). The runner ignores
   `ALGEVIA_EVIDENCE`: refreshing the tracked evidence under `reports/` is a separate, deliberate step
   (`ALGEVIA_EVIDENCE=1 <tool or test>`), committed on its own.
6. **Skill and workflow edits:** `node ${CLAUDE_SKILL_DIR}/scripts/lint-skills.mjs` (strict YAML, known keys,
   name = folder, description length, referenced paths exist, workflow `permissions` present).

## Report format

```
Regression gate — <branch or "working tree"> @ <short sha>
Changed: <n> files (<areas>)
| Check | Result | Evidence |
| typecheck | PASS | exit 0, 22 s |
| unit | PASS | 132/132 |
| sympy | NOT RUN | not affected |
Domain review: <bullets>
Verdict: SAFE TO COMMIT | NOT SAFE — <blocking items>
```

Verdict is SAFE only if every required check ran and passed and no domain invariant is violated.
