# Storage Policy

- All project-controlled files on D: (`D:\Algevia`). Free space at last check: 842 GB of 932 GB.
- Caches on D: `cache\npm`, `cache\pip`; Python runtime `runtime\python312`; Playwright uses the installed Edge (no browser binaries downloaded).
- Version-controlled: source, tests, docs, reports, approved dataset (`public/data`, 92 MB, separate commit).
- Never committed: `node_modules`, `dist`, `archive`, `backups`, `runtime`, `temp`, `cache`, `logs`, `library`, `catalog`, `research`, `indexes`, `exports`, `imports`, `data/private`, `*.sqlite`, secrets, browser profiles.
- Current sizes: archive 610 MB, runtime 41 MB, temp 33 MB (download leftovers — deletable with approval), node_modules (not measured — size scan timed out), dataset 92 MB, build 99 MB.
- No file > 50 MB in the repository or build (largest build file 1.16 MB).
