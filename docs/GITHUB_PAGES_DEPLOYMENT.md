# GitHub Pages Deployment

**Not performed.** Requires the owner's explicit approval (creating a repository, pushing, enabling Pages).

1. Local check: `scripts\windows\Build-Algevia.ps1 -Base "/<repo-name>/"` then `npx vite preview` in `app/frontend` and open `http://localhost:4173/<repo-name>/` … (preview serves at root; for a sub-path check use the default `./` build).
2. Create the repository; push `main`. (Optional: drop the dataset commit and regenerate in CI with `node scripts/build-corpus.ts` — deterministic.)
3. Repository Settings → Pages → Source = GitHub Actions; Environments → `github-pages` → required reviewer = owner.
4. Actions → "Deploy to GitHub Pages (manual, owner approval required)" → input `DEPLOY-ALGEVIA`.
5. After deployment: open the site, check Dashboard counts (51,000), Typography (fonts load), Workbook PDF, then offline reload.

Notes: the site is public even if the repository is private; never commit `library/`, `catalog/`, `archive/`, `backups/`, `data/private/` (git-ignored). Size ≈ 99 MB (limit 1 GB). Re-check current GitHub Pages limits before deploying. Details: `reports/github-pages-readiness-report.md`.
