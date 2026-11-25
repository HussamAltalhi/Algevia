# GitHub Pages Readiness Report

Status: **Ready for deployment, not deployed.** No repository was created, nothing was pushed, Pages was not enabled (owner approval required).

## Static-hosting properties (verified locally)
| Requirement | Implementation | Verified by |
|---|---|---|
| No backend / DB / secrets / paid services | static SPA; data = JSON files | dependency report; audit |
| Base path | `ALGEVIA_BASE` env (default `./`; CI uses `/<repo>/`) | build |
| Routing & direct refresh | hash routing (`#/math`) — refresh never hits the server for a sub-route | E2E "direct navigation" |
| Asset/font/data URLs | relative to `import.meta.env.BASE_URL` | E2E on preview server |
| Service-worker scope | registered at `BASE_URL` | offline E2E |
| CSP | strict meta CSP in production build (`script-src 'self'`, `connect-src 'self' blob:`) | E2E on prod build |
| Public artifact allowlist | `scripts/audit-public.ts`: only html/js/css/json/woff/woff2/svg/webmanifest/txt (+ KaTeX ttf); no private paths, no local paths, no e-mail, no CDN | `reports/data/public-artifact-audit.json` — passed |

## Measured artifact
`dist/`: 578 files, **98.8 MB** (≈ 92 MB is the verified dataset), largest file 1.16 MB (`workbook-*.js`). Every dataset chunk < 1 MB. Git repository (local) contains the dataset as one separate commit.

## Platform limits (from GitHub documentation as generally published; **re-check the current official docs before deploying** — not re-verified online in this session)
- Published site size limit: 1 GB; source repository recommended ≤ 1 GB; files > 100 MB are blocked by Git hosting (none here).
- Soft bandwidth limit ≈ 100 GB/month; ~10 builds/hour for branch-based builds (Actions deployments use the workflow).
- A Pages site is publicly reachable on the internet even when its source repository is private (private Pages access control exists only on some paid enterprise plans) — **do not assume a private repo gives a private site**. Never put private library files in the repo (already git-ignored).

## Workflows
- `.github/workflows/ci.yml` — on push/PR: `npm ci`, typecheck, vitest, production build with Pages base, public audit, license check, Playwright E2E (Chromium on CI), SymPy full verification, pytest. **Never deploys.**
- `.github/workflows/deploy-pages.yml` — `workflow_dispatch` only, requires typing `DEPLOY-ALGEVIA`, plus recommended required reviewers on the `github-pages` environment.

## Steps for the owner (when approved)
1. Create a GitHub repository (public or private) and push `main` (decide whether to keep the dataset commit).
2. Settings → Pages → Source: GitHub Actions. Settings → Environments → `github-pages` → add yourself as required reviewer.
3. Actions → "Deploy to GitHub Pages" → Run workflow → type `DEPLOY-ALGEVIA`.
4. License notices are published with the site automatically (`public/THIRD_PARTY_NOTICES.txt`, a copy of `THIRD_PARTY_NOTICES.md`).
