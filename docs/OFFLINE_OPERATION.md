# Offline Operation

- First visit to the production site installs the app shell (all JS/CSS chunks and compact copies of the current crossword/word-search dictionaries, D-88) — the app, all 22 puzzle types, the daily puzzle pack and the puzzle editor then work offline.
- Each release reaches an installed device as a service-worker update, see *How a new version arrives* below. Older dictionary versions are kept on the device once a replay has used them.
- Fonts are cached when first used (Typography status shows "Available offline").
- Print fonts are separate files. They are fetched and kept when the PDF Workbook page or an own puzzle is opened online; printing then works
  offline too. On the very first visit that happens as soon as the service worker is installed. Without them the page says that a font is missing and a connection is needed once. They are not part of the shell (Release Y, D-88). All of them can be downloaded under *Offline content* (Release Z).
- **Offline content** (`#/offline`, Release Z, G07, D-89) is the one place for downloads: lessons by domain or subject, exercises by category, and the print fonts,
  each with its size and state. Nothing is downloaded without a click. Corpus loading of a non-downloaded category offline shows a clear
  message that leads to the downloads; **in-browser generation works fully offline**.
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
- **How a new version arrives** (D-71, D-89): the build writes the version, the names of its files and the SHA-256 of the files whose name never changes
  into `sw.js`, so every release is a new service worker. Three kinds of files keep their name: the compact dictionaries, the index of lessons and
  `first.js`, which sets the language, direction and theme before the first picture (Release AA, D-90). The build puts it behind the main script and the
  style sheet, so that all three load side by side.
  - *Installing:* all files are stored before the version is offered. For ten minutes after a release GitHub Pages and the browser may still answer
    with files of the release before (`max-age=600`, whatever a request says). A file that does not belong to the version ends the installation:
    nothing is changed, the version in use stays, and the browser tries again at the next start.
  - *Taking over:* with "Reload" in the notice "New version available", or at the next start after all pages of the app were closed. The shells
    stored before it are deleted; fonts, downloads and dictionaries are kept. This needs no connection.
  - *The moment of taking over:* the browser stops the version before. When the app is opened again in that very moment, browsers based on
    Chromium can stop it although it still has to answer; the page then stays empty, or says that something went wrong. Loading it again helps. In trials on
    an overloaded computer this happened to 2 of 300 updates with less than 0.04 s between closing and opening, and to 1 of 238 with 0.1 to 0.5 s. It is a
    fault of the browser (Chromium issue 589233823 describes it for the time a debugger is attached) and does not touch what is stored.
  - *A file that did not arrive:* "Try again" on the error page loads the app again, because the failure of a file is kept until then (Release Z).
  - *Opening:* the start page comes from the network. The stored one opens without a connection, when no answer comes within four seconds, and
    when the answer is older than the stored one (`<meta name="built">` in `index.html`).
  - *Going back to an earlier release* is a new deployment and arrives in the same way. A release from before Release Z does not say when it was built and
    counts as older: devices change with the notice or at the next start, not at once.
- Dataset updates (R-004): online, the published manifests are always used, so a corpus update reaches a downloaded category at once; its stored copy keeps working offline. *Offline content* (and the dataset table on Home) shows "Update available" when the stored copy is from another dataset version; "Update" fetches only the changed files and removes the old ones. Every data file is checked against the SHA-256 in its manifest before it is used or stored, so files from different versions are never mixed.
- Storage used: Cache API (shell, fonts, downloaded datasets and lessons), LocalStorage (settings, favourites, workbook templates
  and history) and the IndexedDB database `algevia-results` (learning sessions and personal items, including the
  local-only feedback notebook; D-62/D-63). The opt-in O-09 sync adds `algevia-personal` (outbox and checkpoints,
  `docs/cloud/OFFLINE_SYNC.md`); with sync off nothing is sent. Browsers may evict caches under storage pressure; exported JSON files are never touched by cache cleanup.
Validation: `reports/offline-validation-report.md`.
