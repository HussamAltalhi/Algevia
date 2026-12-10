# Offline Operation

- First visit to the production site installs the app shell (all JS/CSS chunks) — the app then opens offline.
- Fonts are cached when first used (Typography status shows "Available offline").
- Datasets are **not** downloaded automatically. Settings → *Offline datasets* → "Make available offline" per category (progress shown, Remove button, storage estimate). Corpus loading of a non-downloaded category offline shows a clear message; **in-browser generation works fully offline**.
- Updates: a banner offers "Reload" when a new version is installed; old shell caches are deleted; font/data caches are kept.
- Dataset updates (R-004): online, the published manifests are always used, so a corpus update reaches a downloaded category at once; its stored copy keeps working offline. Settings (and ↻ on the Dashboard) show "Update available" when the stored copy is from another dataset version; "Update" fetches only the changed files and removes the old ones. Every data file is checked against the SHA-256 in its manifest before it is used or stored, so files from different versions are never mixed.
- Storage used: browser Cache API only (no IndexedDB). The optional O-09 personal history will add an opt-in
  IndexedDB database (`docs/cloud/OFFLINE_SYNC.md`); with it switched off nothing changes. Browsers may evict caches under storage pressure; exported JSON files are never touched by cache cleanup.
Validation: `reports/offline-validation-report.md`.
