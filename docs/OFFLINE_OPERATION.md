# Offline Operation

- First visit to the production site installs the app shell (all JS/CSS chunks) — the app then opens offline.
- Fonts are cached when first used (Typography status shows "Available offline").
- Datasets are **not** downloaded automatically. Settings → *Offline datasets* → "Make available offline" per category (progress shown, Remove button, storage estimate). Corpus loading of a non-downloaded category offline shows a clear message; **in-browser generation works fully offline**.
- Updates: a banner offers "Reload" when a new version is installed; old shell caches are deleted; font/data caches are kept.
- Storage used: browser Cache API only (no IndexedDB). Browsers may evict caches under storage pressure; exported JSON files are never touched by cache cleanup.
Validation: `reports/offline-validation-report.md`.
