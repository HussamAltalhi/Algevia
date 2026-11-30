# Installation Guide

Paths below are relative to the repository root, wherever it is cloned.

## Prerequisites

- Node.js 22 or newer (CI uses 22) and npm
- Git
- For local E2E: Microsoft Edge (Windows default, `channel: 'msedge'`) or Playwright's Chromium
  (`npx playwright install chromium`, then set `PLAYWRIGHT_CHANNEL=chromium`)
- For the independent SymPy verification: Python 3.12 with `sympy==1.14.0` (and `pytest`, `hypothesis<6.140`,
  `pypdf` for the tooling tests). On the owner's machine a project-local interpreter lives in `runtime\python312`
  (git-ignored).

## Windows (scripts)

```powershell
.\scripts\windows\Setup-Algevia.ps1      # npm ci (npm cache under .\cache\npm) + Python packages
.\scripts\windows\Run-Tests.ps1          # type check, unit, Python, build, E2E
.\scripts\windows\Start-Algevia.cmd      # development server, opens the browser
```
No administrator rights; no global settings changed.

## Any platform (manual)

```bash
cd app/frontend
npm ci
npx vite            # development server on http://localhost:5173/
npx vite build      # production build into dist/ (relative base; ALGEVIA_BASE=/Algevia/ for Pages)
npx vite preview    # serve dist/ on http://localhost:4173/
```

## Restricted networks

On a network whose package proxy blocks native binaries, the project already avoids them: `esbuild` →
`esbuild-wasm` and `rollup` → `@rollup/wasm-node` through npm `overrides`, Tailwind CSS 3, and Playwright using the
installed Edge. On an unrestricted machine the same lockfile installs normally.

## If tools fail with "file appears to be binary" or syntax errors inside `node_modules`

The working copy has suffered silent file corruption before. Compare tracked files with Git
(`git hash-object <file>` vs `git rev-parse :<file>`; `git restore <file>` if they differ) and reinstall
dependencies with `npm ci`.
