---
name: offline-architecture
description: >-
  Guards Algevia's offline-first static app: database-free JSON corpus and educational content, checksummed
  manifests, on-demand loading, selective downloads, the hand-written service worker and cache versions,
  storage choices (LocalStorage, Cache API, the two approved IndexedDB databases, the in-memory SQL sandbox),
  sub-path hosting, and size and offline budgets. Use for changes to public/sw.js, vite.config.ts, src/data,
  src/workers, settings storage, dependencies, search indexes or downloadable content packs, and whenever
  someone proposes a database, a backend, an API call, analytics, a CDN or an external service.
---

# Offline-first static architecture

## Purpose

Every page must work as a static file, without an account and without a network once it has been loaded or
downloaded, at no cost, and must stay small enough for an ordinary phone.

## When to use

- Changes to the service worker, the Vite configuration, data loading, workers, storage or a dependency.
- A new kind of published data: a content pack, a search index, a dictionary, a preset library.
- Any proposal of a database, server, API, analytics, CDN or cloud feature (the cloud layer itself: `algevia-cloud`).
- "Does it work offline?", "why is the old version still shown?", "how large may this be?"

## Inputs

- Decisions O-01 and O-09 in `docs/DECISION_LOG.md`, `docs/FILE_STORAGE_ARCHITECTURE.md`, `docs/OFFLINE_OPERATION.md`.
- `app/frontend/budgets.json` and the last `node scripts/check-budgets.ts` output.

How it works today:

| Piece | Where | Notes |
|---|---|---|
| Base path | `app/frontend/vite.config.ts` (`ALGEVIA_BASE`, default `./`) | Pages build uses `/<repo>/` from `actions/configure-pages` |
| Precache list | `algevia-precache-manifest` plugin in `vite.config.ts` → `dist/precache-manifest.json` | shell version = hash of the file names and of the checksums of the files whose name never changes; includes the **current** crossword/word-search dictionaries (`data/dictionaries/*-3.json`, D-71); `stampWorker` writes version, names and checksums into `dist/sw.js`, whose first line is `// shell <version>` |
| Service worker | `app/frontend/public/sw.js` | shell cache `algevia-shell-<version>`, installed whole or not at all; on activate the shells made before it are deleted, without a request (D-89); fonts cache-first; `/data/` manifests network-first (stored copy only offline), chunks cache-first by versioned URL (`?v=` + SHA-256 prefix), offline fallback to an unversioned entry (downloads made before R-004); data stored **only** by an explicit download, except older dictionary versions (`algevia-dictionaries`, stored when a replay uses them; files are frozen per version); navigations network-first, the stored start page without a connection, after 4 s, or when the answer is older |
| Data loading | `app/frontend/src/data/corpus.ts` (`dataUrl`, `loadFromCorpus`, `cacheCategory`, `categoryStates`) | chunks of 250 records, SHA-256 per file in manifests; a chunk is used only if its SHA-256 equals the manifest's; downloads are `none` / `part` / `current` / `outdated` (the page `#/offline` offers "Update") |
| Downloads (4.0 Z, G07, D-89) | `app/frontend/src/data/packs.ts` (states, running downloads), `src/ui/pages/OfflinePage.tsx`; lessons `src/learn/content.ts` (`storeLessons`, `removeLessons`, `learnStates`), exercises `corpus.ts`, print fonts `src/pdf/font-files.ts` | the one place that downloads or removes; a finished download of lessons leaves a mark `kept/<id>` so that new lessons count as an update; `names.json` and `graph.json` are stored on first use or with a download |
| Import/export | `app/frontend/src/data/io.ts` | JSON files; size limits and prototype-pollution guard; `validateExercise` requires **every field a view reads** — when a view starts reading a new field, require it there and add a case to `app/frontend/tests/unit/import-validation.test.ts` (AUD-008). Well-formed is not trusted: `app/frontend/src/data/importCheck.ts` compares every record with the published record or its regeneration and refuses the file on any difference; offline it falls back to the verifier and flags the record (AUD-012, `app/frontend/tests/unit/import-reverify.test.ts`) |
| Scripts | `app/frontend/vite.config.ts`, `app/frontend/src/engines/load.ts` | one lazy script per page; what Home needs beyond the main script is one file (`divide()`), the other small ones join another (`experimentalMinChunkSize`); the exercise generators and KaTeX load only where they are used (`app/frontend/tests/unit/catalog.test.ts`); `first.js` stands behind the main script and the style sheet, because the content policy in the page stops a browser from loading ahead while it waits for a script (D-90) |
| Generation | `app/frontend/src/workers/gen.worker.ts` | seeded, deterministic, off the main thread (incl. the Hidden Password word search, job `wspassword`) |
| Puzzle play state | `app/frontend/src/learning/store.ts` (`algevia-results` version 3, store `play`; additive upgrade) | exact puzzle snapshot + play state of unfinished puzzles (3.5.1, D-80); leaves the device only under the owner's separate choice (G06, `algevia-sync`); what the browser does not store stays in the tab, one record at a time, and the app says so |

**Dataset updates (R-004, fixed 2026-12-01).** Chunk paths repeat across dataset versions, so never serve `/data/`
by path from a cache. The rules that keep a corpus update safe: manifests are revalidated (`cache: 'no-cache'`,
network-first in the worker); chunk URLs carry their version; the app hashes every chunk against its manifest
(`fetchVerified`) and refuses a mismatch; a download stores manifests last and deletes entries of other versions. The
cache name `algevia-data-v2` stays (renaming would orphan users' downloads). Changing any of this needs both
`app/frontend/tests/unit/dataset-cache.test.ts` and the R-004 test in `offline.spec.ts` — and keep the unversioned
fallback while downloads made before R-004 may exist; an old worker still in control during an update relies on it.

**Service-worker updates (D-71, fixed 2026-12-19).** A browser installs a new worker only when `sw.js` differs byte
for byte; the shell version in `precache-manifest.json` alone changes nothing. Until 3.0.1 `sw.js` was identical in
every release, so devices kept their first shell forever (offline they ran it, and the update prompt never showed).
Rules: never remove the build stamp; `app/frontend/scripts/audit-public.ts` refuses a `dist/sw.js` without `// shell <version>`;
`App.tsx` also offers a worker already waiting when the page loads. **Verification:** the desktop app's built-in
browser pane refuses every service worker (any site) — check offline behaviour in real Edge or Chrome (Playwright
`channel: 'msedge'`, or the live script described in `docs/PROGRESS.md` 2026-12-19), never conclude from the pane.
A network failure is detected with `isNetworkFailure` (`src/data/io.ts`), not `navigator.onLine` alone.

**Old files after a release (D-89, fixed 2026-12-29).** For ten minutes GitHub Pages and the browser may answer with a file
of the release before, whatever the request says. Rules: store no shell file without comparing it (`part` in `sw.js`); an
older start page never replaces the stored one (`<meta name="built">`); no request on activate; the build time stays out of
`sw.js`. A test of an update renames the scripts, answers 404 for the old names and still delivers old copies
(`twoReleases` in `offline.spec.ts`); a server that only knows the new files hid this defect from D-71 to Release Z.

## Constraints

- **The corpus and the static app stay database-free**: exercises, dictionaries and manifests are JSON files; no
  SQLite/sql.js, Dexie/idb/localForage, PouchDB, ORM, Firebase or Supabase anywhere in `app/frontend`.
- **D-73 exception (2026-12-19, the owner's 3.1 brief §6 "a local SQL sandbox on synthetic data"), and only this:**
  sql.js (SQLite as WebAssembly) may run in the dedicated worker `src/workers/sql.worker.ts`, building a fresh
  in-memory database from one exercise's synthetic tables for each run, `PRAGMA query_only = ON`, one SELECT/WITH
  statement, 100 rows, terminated 3 s after the engine is ready (30 s to load it, D-78). It is never persisted (no IndexedDB, no OPFS, no Cache API writes), never
  holds corpus or personal data, has no network access beyond loading its own precached WebAssembly file, and is never
  connected to D1. The corpus stays JSON.
- **O-09 exception (2026-12-09), and only this:** private learning records may live in an opt-in IndexedDB database
  `algevia-personal` written only by the cloud module (`app/frontend/src/cloud/`, loaded lazily), and in Cloudflare D1
  behind the owner's Worker (`cloud/worker`). Off by default; practice without sign-in never touches either. Apply
  the `algevia-cloud`, `algevia-sync` and `algevia-d1` skills there; this skill still guards everything else.
- **Results database (D-62, D-63):** learning and puzzle sessions and personal items (marks, goals, collections, notes,
  templates, local-only feedback notes) live on the device in the IndexedDB database `algevia-results`, written only
  by `app/frontend/src/learning/store.ts`. What the browser refuses to store stays in the memory of that tab, one record at a time;
  the app says so and tries again (`docs/ASSESSMENT.md` §5). No account or network is needed; nothing in it leaves the device unless the owner turns on sync, and local-only kinds never do.
- **LocalStorage** only for small preferences (keys `algevia:v2:*` in `app/frontend/src/settings/store.ts`).
  **Cache API** only for the app shell, fonts and datasets the owner explicitly downloads.
- **Static hosting:** everything must work as files served from `/Algevia/` (GitHub Pages) or `./`. Hash routing only.
- **No external requests at runtime** except, under O-09, the one configured Worker origin in builds that set
  `ALGEVIA_API_ORIGIN` (added to `connect-src` only then). No CDN fonts/scripts, analytics or other APIs. The CSP in
  `app/frontend/vite.config.ts` (`default-src 'self'`) and `app/frontend/scripts/audit-public.ts` enforce this.
- **No mandatory paid service**; open-source dependencies only (licence check: `node scripts/license-report.mjs`).

Authoritative sources: decisions O-01 and O-09 in `docs/DECISION_LOG.md`, `docs/FILE_STORAGE_ARCHITECTURE.md` and
`docs/cloud/ARCHITECTURE.md`; only the owner can widen them. If a request needs anything outside the O-09 exception,
stop and present options instead of implementing it.

### Budgets and content packs (4.0, D-81)

- `app/frontend/budgets.json` limits the first load, the start page, the largest script, the shell precache and the
  precached part of the educational content. A limit is raised only by a decision with its reason, never to make a check pass.
- Educational content lives in its own versioned folder with its own manifest and checksums, like a dataset. Only its
  small index may be precached; lessons load on demand and are stored only by an explicit download of a pack.
- A new page or laboratory is a lazy chunk, loaded with `later()` of `app/frontend/src/ui/later.ts` (it asks once more for a file
  that did not arrive); a heavy library is imported by the one page that needs it.
- Removing a download deletes cached content only. Notes, results, puzzle progress and settings are never in a
  cache that a download or its removal touches.
- Search runs in the browser over local indexes; a query is never sent anywhere or written to a URL that leaves it.

### Growing user data (history, progress, saved batches)

LocalStorage is for small, bounded data: settings plus capped lists (favourites are capped at 2,000 by
`sanitizeFavs` in `app/frontend/src/settings/store.ts`). Its `safeSet` silently ignores quota errors, and every project
site of the same GitHub user shares one `<user>.github.io` origin and its ~5 MB quota — so an unbounded log there can
vanish without warning. Options that fit the rules, in order of preference:
1. **JSON file export/import** using `download`, `readFileText` and `safeParse` in `app/frontend/src/data/io.ts` (new
   `format` + `schemaVersion`, validator, entry cap). The user saves/loads the file explicitly. (The File System Access
   API cannot remember a file handle across sessions without IndexedDB, so it does not remove that step.)
2. **Capped LocalStorage summary** (fixed-size aggregates + the most recent N entries) with visible quota errors —
   needs owner approval because it stretches "small settings"; record it in the decision log.
3. **O-09 personal history** (opt-in IndexedDB + optional sync, `docs/cloud/OFFLINE_SYNC.md`): the approved path for
   unbounded personal records, implemented (CL-004 onward; results in `algevia-results` since D-62).

## Workflow

1. From the repository root, grep the diff and the lockfile for forbidden technologies:
   `git diff -- . ':!app/frontend/src/cloud' ':!cloud' ':!app/frontend/src/workers/sql.worker.ts' ':!app/frontend/src/sandbox' ':!app/frontend/src/types/sql-js.d.ts' | grep -iE "indexeddb|sqlite|sql\.js|dexie|localforage|firebase|supabase|fetch\(\s*['\"]https?:"` and
   `grep -iE "\"(dexie|idb|localforage|pouchdb|better-sqlite3|firebase)\"" app/frontend/package-lock.json` (sql.js is
   allowed only for the D-73 sandbox worker; `grep -rn "sql.js" app/frontend/src` must list only that worker, its
   type declaration and `src/sandbox/run.ts` — the query code the worker runs, shared with the unit tests since
   Release P (D-78), with a type-only import; nothing but the worker imports `run.ts`).
   Inside the cloud module IndexedDB is allowed (plain API, no library — the lockfile check above applies to the cloud
   module too); everything else stays forbidden. With cloud features off, no IndexedDB database may exist after a
   session (E2E `app.spec.ts` "cloud features are off by default", which also checks the CSP and cross-origin requests).
2. Asset/data URLs are built from `import.meta.env.BASE_URL`/`dataUrl`, never absolute `/…` paths.
3. Any change to shell files must change the precache version (automatic via the file-name hash); never cache
   `index.html` cache-first.
4. Verify offline: `cd app/frontend && npx vite build && npx playwright test offline.spec.ts`.
5. Verify the sub-path build: `ALGEVIA_BASE=/Algevia/ npx vite build` (in Git Bash prefix `MSYS_NO_PATHCONV=1`, or
   the path is rewritten to `/Program Files/Git/...`), then `npx vite preview --port 4181` with the same variable and
   `node scripts/verify-deployment.mjs http://127.0.0.1:4181/Algevia/ --all-chunks`.
6. Run the regression-gate skill before committing.

## Validation

- `cd app/frontend && npx vite build && node scripts/audit-public.ts && node scripts/check-budgets.ts`
- `npx playwright test offline.spec.ts` (service worker, downloads, updates; needs the build)
- `npx vitest run tests/unit/dataset-cache.test.ts tests/unit/offline-loading.test.ts`
- Sub-path smoke test (step 5 above). A live site is checked with `node scripts/live-offline-check.mjs . <site url>`.

## Output

- **Code change:** which rules were checked and how (commands + results), any violation found, offline/sub-path test
  results.
- **Proposal that conflicts with the rules:** verdict (allowed / needs owner decision), the rule and its source, 2–3
  options that fit, what each would change, and the questions the owner must answer.

Reply to the owner in the language they use (identifiers in English).

## Failure conditions

- A request to another origin, a new IndexedDB database or store outside the approved ones, or a storage library.
- `/data/` served by path without its version, or a chunk used without its checksum.
- `dist/sw.js` without its `// shell <version>` line: devices would never update.
- Content that downloads itself without being asked, or a removal that touches personal records.
- A budget exceeded: split or load on demand first; ask before raising the limit.
- "Works offline" concluded from the built-in browser pane, which refuses service workers.

## Examples

- **Right:** "Publish a new set of lessons" → packs per subject with checksums, index precached, lessons on demand, a download
  button per pack, `check-budgets.ts` and `offline.spec.ts` green.
- **Right:** "Can we store practice history in IndexedDB?" → name the approved database that already holds it.
- **Wrong:** adding all lessons to the precache list "so that they work offline".
- **Wrong:** bumping `shellPrecache` in `budgets.json` in the same commit that exceeded it, without a decision.
