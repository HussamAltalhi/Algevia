# Storage policy

- Everything that belongs to the project lies inside the project folder; nothing is installed system-wide. Caches of the package managers are in
  `cache/`, the Python interpreter in `runtime/`, and Playwright uses the installed Edge.
- **In Git:** source, tests, documents, reports, the published data (`app/frontend/public/data`).
- **Never in Git:** `node_modules`, `dist*`, `archive`, `backups`, `runtime`, `temp`, `cache`, `logs`, `library`, `catalog`, `research`,
  `indexes`, `exports`, `imports`, `data/private`, `reports/local`, `*.sqlite`, exports of the private database, secrets and browser profiles.
- **Sizes on 2026-12-30:** published data 219 MB in 834 files (lessons: 5.7 MB in 173 files), the built site 232 MB in 1,359 files, largest single file
  1.1 MB. GitHub Pages allows 1 GB for a site.
- Size limits of what a visitor loads are checked on every build: `app/frontend/budgets.json`, `node scripts/check-budgets.ts`.
- Current sizes of the local folders: `scripts\windows\Check-Storage.ps1`. Deleting anything outside `dist*` and `reports/local` needs the owner's
  approval; `archive/legacy-9999` is the only copy of the earlier work and is never changed.
