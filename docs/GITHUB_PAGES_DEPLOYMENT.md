# GitHub Pages Deployment

Repository: `https://github.com/HussamAltalhi/Algevia` (public, default branch `main`)
Site: `https://hussamaltalhi.github.io/Algevia/`
Public deployment approved by the owner on 2026-11-30 (`docs/DECISION_LOG.md`, O-06).

Every release with its commit, run and live checks: `docs/ROADMAP.md` and `docs/PROGRESS.md`.

## Pipeline

| Workflow | Trigger | What it does |
|---|---|---|
| `.github/workflows/ci.yml` | pull requests, pushes to non-`main` branches, manual, and reused by the deploy workflow | **web:** lint, format, types, unit tests, data schemas, educational content, skills and stated facts, build, artifact audit, size budgets, licences, browser tests in Chromium · **cloud-e2e:** sign-in and synchronisation against the real Worker code on a local database · **worker:** types, tests, hygiene, licences · **math:** the lessons' examples, the chess problems, SymPy and step verification of every exercise in all seven datasets, tooling tests. Never deploys. |
| `.github/workflows/deploy-pages.yml` | push to `main`, manual | `validate` (calls `ci.yml`) → `build` (`actions/configure-pages` base path → `vite build` with `ALGEVIA_BASE=/<repo>/` and `ALGEVIA_SITE_URL=<site URL>/` (absolute link-preview URLs, AUD-028) → artifact audit → `actions/upload-pages-artifact`) → `deploy` (`actions/deploy-pages`, environment `github-pages`) → `smoke` (`app/frontend/scripts/verify-deployment.mjs` against the live URL) |

Permissions are minimal per job: `contents: read` everywhere; `pages: read` only for `configure-pages`;
`pages: write` + `id-token: write` only in `deploy`. No secrets are used. Concurrency group `pages` never cancels a
running deployment. Pull requests can never deploy.

## One-time repository settings

Settings → Pages → Build and deployment → Source: **GitHub Actions**. The `github-pages` environment is created by the
first deployment and only accepts deployments from `main`. (Optional: add yourself as a required reviewer on that
environment to approve each deployment.)

## Releasing

Use the owner-only skill `/pages-release` (check → release → verify). Manually:

1. Run the full local gate: `node .claude/skills/regression-gate/scripts/affected-checks.mjs --full --run`.
2. `git push origin main` (never force-push). Follow the run under *Actions*.
3. Verify: `node app/frontend/scripts/verify-deployment.mjs https://hussamaltalhi.github.io/Algevia/ --all-chunks`
   and open the site (Arabic/English, batch, solutions, Sudoku/crossword PDF, reload on `#/math`).

## Local sub-path check

```powershell
cd app/frontend
$env:ALGEVIA_BASE = '/Algevia/'; npx vite build; npx vite preview --port 4181 --strictPort
# second terminal
node scripts/verify-deployment.mjs http://127.0.0.1:4181/Algevia/ --all-chunks
Remove-Item Env:ALGEVIA_BASE; npx vite build   # restore the relative-base build used by local E2E
```
In Git Bash prefix the commands with `MSYS_NO_PATHCONV=1`, otherwise `/Algevia/` is rewritten to a Windows path.

## Rollback

A failed run leaves the previous deployment online. To undo a bad release, `git revert <sha>` and push, or re-run
the last good *Deploy to GitHub Pages* run. Devices get it like any release (`docs/OFFLINE_OPERATION.md`, "How a new version arrives").

## Limits and notes

Site ≈ 232 MB (GitHub Pages limit 1 GB; soft bandwidth limit 100 GB/month). The site is public: all exercises,
answers and solutions are readable by anyone — accepted by design. Private folders (`library/`, `catalog/`,
`archive/`, `backups/`, `research/`, `runtime/`, `data/private/`, local audit evidence) are git-ignored and are
never part of the build; `scripts/audit-public.ts` fails the build if private paths, secrets, local paths,
organisational e-mail addresses or CDN references appear in `dist/`.
