---
name: regression-gate
description: >-
  Pre-commit regression gate for Algevia: maps the changed files to the checks they require (types, lint,
  format, unit and property tests, corpus, schemas, SymPy and step verification, educational content, build,
  artifact audit, size budgets, licences, browser and cloud tests, skills and project facts), runs them in
  parallel lanes and reports verifiable PASS or FAIL. Use before every commit or pull request, after any code,
  data, content, dependency, workflow or skill change, and whenever someone asks "did I break anything?", "is
  this safe to commit?" or "run the tests".
---

# Regression gate

## Purpose

The goal is a trustworthy yes/no before work is committed: run every check the change can affect, and report only
what actually ran. A check that did not run is **NOT RUN**, never "passed".

## When to use

- Before every commit and pull request, and before a release (`--full`).
- After changing code, data, content, a dependency, a workflow, a skill or `CLAUDE.md`.
- When asked whether something still works.

It runs checks; the domain skills say what is right. It never commits, pushes or deploys.

## Inputs

- The working tree or branch to check, and `main` for comparison (`--base main`).
- `app/frontend/node_modules` and `cloud/worker/node_modules` as locked; `runtime/python312` with SymPy.
- For a judgement on the diff: the domain skills named in the notes the plan prints.

## Constraints

- Report only what ran. A check that did not run is **NOT RUN**; a filtered run is reported with its filter.
- Never weaken, skip or delete a check to get green, and never raise a limit (hang guard, budget, timeout) for that.
- The runner changes no tracked file; `ALGEVIA_EVIDENCE` is ignored.

Domain invariants to confirm by reading the diff:

- no database, server, paid service, CDN or IndexedDB introduced outside the O-09 cloud paths
  (`app/frontend/src/cloud/`, `cloud/worker`) and the device's results database `algevia-results`
  (`app/frontend/src/learning/store.ts`, D-62/D-63), and none there without the algevia-cloud / algevia-sync /
  algevia-d1 checklists (offline-architecture);
- cloud features still default off: a build without `ALGEVIA_API_ORIGIN` keeps today's CSP and creates no
  IndexedDB database; no secret, `.dev.vars`, database export or real personal record in the diff (algevia-cloud);
- PDF export still limited to puzzles (algevia-pdf);
- local-only personal items (the feedback notebook, D-70) never become a synchronised kind (algevia-sync);
- corpus counts/quotas unchanged unless the owner approved (math-integrity);
- strings added to both Arabic and English, RTL preserved, KaTeX isolated from UI fonts (algevia-ux).
- published datasets untouched: no diff under `public/data` unless a new dataset version is the task (math-integrity);
- lesson examples neither counted as exercises nor marked verified without an executed check
  (algevia-content-verification);
- reading, flashcards and exercises still separate evidence (algevia-learning); a puzzle engine change that alters
  output carries a new generator version (algevia-puzzle-integrity).

## Workflow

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
3. **Run:** same command with `--run`. Independent checks run at the same time, a browser run
   alone with light ones; each log is kept in `reports/local/latest/gate/`. It ends with a PASS/FAIL table with exit
   codes and durations. `--jobs 1` runs one check at a time (use it to confirm a failure that looks like timing). Fix failures at their root cause; do not weaken, skip or delete tests to get green.
   A unit run that prints `[hang-guard] <test or file>: still running after N s` was stopped because that code never
   yielded to the event loop — `testTimeout` cannot interrupt it (AUD-031). Look for an endless loop or search in the
   named test and the code it calls; never raise the hang limit to get green.
4. **Read the diff** against the domain invariants under Constraints; the scripts cannot see them.
5. **Clean tree (AUD-018).** Checks write their results (JSON, screenshots, sample PDFs) to the git-ignored
   `reports/local/latest/`. The runner hashes every modified and untracked path before and after the run and adds a
   `clean-tree` row: FAIL lists each file a check wrote into the repository — a regression to fix at its source, not
   to restore and ignore. Do not edit files while the gate runs (your edits would be listed too). The runner ignores
   `ALGEVIA_EVIDENCE`: refreshing the tracked evidence under `reports/` is a separate, deliberate step
   (`ALGEVIA_EVIDENCE=1 <tool or test>`), committed on its own.
6. **Skills, facts and matrix:** any change under `.claude/skills`, `CLAUDE.md`, `README.md`, `docs/SKILLS.md` or the 4.0
   matrix runs `lint-skills.mjs`, `test-skills.mjs`, `project-facts.mjs --check` and `check-requirements.mjs` (all in
   `${CLAUDE_SKILL_DIR}/scripts/`). Fix the text or the source; never delete a rule from a checker to pass.

## Validation

- `node ${CLAUDE_SKILL_DIR}/scripts/test-skills.mjs` checks this gate itself: file-to-check mapping, and that the skill,
  facts and matrix checkers reject seeded defects.
- After editing the plan, compare the printed plan for one file per area with the table in `docs/TESTING_GUIDE.md`.

## Output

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

## Failure conditions

The verdict is NOT SAFE when:
- a required check failed, was not run, or passed only when repeated without an explanation;
- `clean-tree` lists a file: a check wrote into the repository;
- `[hang-guard]` stopped a test: some code never yields;
- a changed path has no mapped check and nobody reviewed it;
- a domain invariant is violated although every check is green.

## Examples

- **Right:** a string was changed → plan, `--run`, table with exit codes, both languages confirmed in the diff, SAFE.
- **Right:** a browser test fails under load and passes alone → find the race, fix the test or the code, run again.
- **Wrong:** "All tests pass" after running only the unit tests.
- **Wrong:** adding a file to `.gitignore` because `clean-tree` reported it.
