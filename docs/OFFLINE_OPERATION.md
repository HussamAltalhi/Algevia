# Offline Operation

- First visit to the production site installs the app shell (all JS/CSS chunks and the current crossword/word-search dictionaries) — the app, Sudoku, crosswords, word search and the logic puzzles then work offline.
- Each release reaches an installed device as a service-worker update (the build stamps the shell version into `sw.js`, D-71); the app offers "New version available" and reloads into it. Older dictionary versions are kept on the device once a replay has used them.
- Fonts are cached when first used (Typography status shows "Available offline").
- Datasets are **not** downloaded automatically. Settings → *Offline datasets* → "Make available offline" per category (progress shown, Remove button, storage estimate). Corpus loading of a non-downloaded category offline shows a clear message; **in-browser generation works fully offline**.
- Updates: a banner offers "Reload" when a new version is installed; old shell caches are deleted; font/data caches are kept.
- Dataset updates (R-004): online, the published manifests are always used, so a corpus update reaches a downloaded category at once; its stored copy keeps working offline. Settings (and ↻ on the Dashboard) show "Update available" when the stored copy is from another dataset version; "Update" fetches only the changed files and removes the old ones. Every data file is checked against the SHA-256 in its manifest before it is used or stored, so files from different versions are never mixed.
- Storage used: Cache API (shell, fonts, downloaded datasets), LocalStorage (settings, favourites, workbook templates
  and history) and the IndexedDB database `algevia-results` (learning sessions and personal items, including the
  local-only feedback notebook; D-62/D-63). The opt-in O-09 sync adds `algevia-personal` (outbox and checkpoints,
  `docs/cloud/OFFLINE_SYNC.md`); with sync off nothing is sent. Browsers may evict caches under storage pressure; exported JSON files are never touched by cache cleanup.
Validation: `reports/offline-validation-report.md`.
