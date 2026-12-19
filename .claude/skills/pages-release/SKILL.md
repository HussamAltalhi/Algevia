---
name: pages-release
description: >-
  Owner-triggered release of the Algevia static site to GitHub Pages: release-readiness gate, sub-path build and
  smoke test, push to main (which runs CI then deploys), monitoring the Actions run, live-site verification in a
  browser, and rollback guidance. Never bypasses failing quality gates.
disable-model-invocation: true
argument-hint: "[check | release | verify | rollback]"
---

# GitHub Pages release

Invoked by the owner as `/pages-release [check|release|verify|rollback]` (default `check`). Pushing to `main` deploys
publicly, so every push needs the owner's go-ahead in the conversation — a passing check is not that approval.

Repository: `HussamAltalhi/Algevia` (public) · Site: `https://hussamaltalhi.github.io/Algevia/` ·
Workflows: `.github/workflows/deploy-pages.yml` (push to `main` or manual → reuses `.github/workflows/ci.yml` as a gate
→ build with `actions/configure-pages` base path → audit → upload → deploy → smoke) and `.github/workflows/ci.yml`
(pull requests and other branches; never deploys). Pages source must be **GitHub Actions**.

## check — release readiness (no side effects)

1. `git status` clean except intended changes; on `main`; up to date with `origin/main` (`git fetch` then compare).
2. Full gate: `node .claude/skills/regression-gate/scripts/affected-checks.mjs --full --run`
   (typecheck, unit, corpus inventory, SymPy, pytest, build, artifact audit, licences, E2E, skill/workflow lint).
   Its `clean-tree` row must be PASS: checks write to the git-ignored `reports/local/latest/`, never to tracked files.
3. Sub-path build and smoke test (Git Bash needs `MSYS_NO_PATHCONV=1`):
   `cd app/frontend && ALGEVIA_BASE=/Algevia/ npx vite build && node scripts/audit-public.ts`, start
   `ALGEVIA_BASE=/Algevia/ npx vite preview --port 4181 --strictPort` in the background, run
   `node scripts/verify-deployment.mjs http://127.0.0.1:4181/Algevia/ --all-chunks`, stop the server, rebuild with
   the default base (`npx vite build`) so local E2E keeps working.
4. Publication hygiene: no secrets, `.env`, private folders (`library/`, `catalog/`, `archive/`, `backups/`,
   `runtime/`, `reports/current-state-audit/`), personal e-mail addresses or organisational identifiers in the diff
   (`git diff origin/main --stat` and a grep); commits authored with the GitHub no-reply identity.
5. Report a table of PASS / FAIL / NOT RUN. Any FAIL or NOT RUN on a required item → not ready.

## release

Only after `check` is fully green **and** the owner says to release: `git push origin main` (never `--force`).
Then follow the run: `https://github.com/HussamAltalhi/Algevia/actions` or, without the GitHub CLI,
`curl -s https://api.github.com/repos/HussamAltalhi/Algevia/actions/runs?per_page=3` (public repo, no token) — wait
for `status: completed` and report each job's `conclusion` (validate → build → deploy → smoke). If a job fails, read
its log, fix the cause on a branch, and do not re-run hoping for a different result.

## verify — live site

1. `node app/frontend/scripts/verify-deployment.mjs https://hussamaltalhi.github.io/Algevia/ --all-chunks`.
2. In a real browser (built-in browser pane): dashboard shows 61,500 verified exercises (51,000 in 2.1.0 + 10,500 in 3.0.0) and Computer Science 9,000 on its own card; open the Computer Science page; switch Arabic ↔ English
   (RTL/LTR, fonts); open a category, generate a batch, answers beside questions, show/hide answers and solutions,
   single-exercise mode; reload on a deep link (`#/math`); Sudoku, crossword, word-search and logic-puzzle PDF; the
   grouped menu, Home sections and the feedback notebook page (enter nothing on the live site); console has no errors;
   phone width (375 px). Report what was and was not checked.

## rollback

Pages serves the last successful deployment, so a failed run leaves the previous site online. To undo a bad release:
`git revert <sha>` on `main` and push (a normal commit — no history rewrite), or re-run the last good
"Deploy to GitHub Pages" run from the Actions page (it rebuilds that commit). The service worker activates the new
shell on the next visit; users may need one reload. Never delete the `github-pages` environment or force-push.
