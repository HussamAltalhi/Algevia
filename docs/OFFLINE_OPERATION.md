# Offline Operation

- First visit to the production site installs the app shell (all JS/CSS chunks and compact copies of the current crossword/word-search dictionaries, D-88) — the app, all 22 puzzle types, the daily puzzle pack and the puzzle editor then work offline.
- Each release reaches an installed device as a service-worker update (the build stamps the shell version into `sw.js`, D-71); the app offers "New version available" and reloads into it. When the new version takes over, older stored shells are deleted, but never the one in use: the published shell when it is stored, otherwise the newest complete one (Release Z; before, a version that took over without a connection deleted all of them). Older dictionary versions are kept on the device once a replay has used them.
- Fonts are cached when first used (Typography status shows "Available offline").
- Print fonts are separate files. They are fetched and kept when the PDF Workbook page or an own puzzle is opened online; printing then works
  offline too. On the very first visit that happens as soon as the service worker is installed. Without them the page says that a font is missing and a connection is needed once. They are not part of the shell (Release Y, D-88). All of them can be downloaded under *Offline content* (Release Z).
- **Offline content** (`#/offline`, Release Z, G07, D-89) is the one place for downloads: lessons by domain or subject, exercises by category, and the print fonts,
  each with its size and state. Nothing is downloaded without a click. Corpus loading of a non-downloaded category offline shows a clear
  message; **in-browser generation works fully offline**.
  - *States:* not downloaded · partly downloaded (an interrupted download, or single lessons that were read) · available offline (every file is
    stored at its published edition) · update available (a download whose published files changed). Only the missing files are fetched.
  - *Marks:* the Cache API does not tell whether somebody wanted a domain or only read three lessons of it. A finished download therefore leaves an
    empty entry `kept/<id>` beside its files; with it a newly published lesson is an update, without it nobody asked.
  - *A download belongs to the app,* not to the page: it goes on while other pages are open, can be stopped, and keeps what is complete. A full
    storage, a lost connection and any other failure are named separately.
  - *Removing* deletes entries of the caches only. Notes, results, puzzles and settings are in IndexedDB and LocalStorage, which this code cannot reach
    (`src/data/packs.ts`, test G07 in `tests/e2e/offline.spec.ts`). A file that another download needs stays.
- **Search, Home and related topics offline:** the index of lessons belongs to the shell. The names of concepts, terms and formulas (67 KB) and the concept graph
  (36 KB) are stored when they are first used or with the first download of lessons; without them the search says that it is incomplete.
- Updates: a banner offers "Reload" when a new version is installed; old shell caches are deleted; font/data caches are kept.
- Dataset updates (R-004): online, the published manifests are always used, so a corpus update reaches a downloaded category at once; its stored copy keeps working offline. *Offline content* (and the dataset table on Home) shows "Update available" when the stored copy is from another dataset version; "Update" fetches only the changed files and removes the old ones. Every data file is checked against the SHA-256 in its manifest before it is used or stored, so files from different versions are never mixed.
- Storage used: Cache API (shell, fonts, downloaded datasets and lessons), LocalStorage (settings, favourites, workbook templates
  and history) and the IndexedDB database `algevia-results` (learning sessions and personal items, including the
  local-only feedback notebook; D-62/D-63). The opt-in O-09 sync adds `algevia-personal` (outbox and checkpoints,
  `docs/cloud/OFFLINE_SYNC.md`); with sync off nothing is sent. Browsers may evict caches under storage pressure; exported JSON files are never touched by cache cleanup.
Validation: `reports/offline-validation-report.md`.
