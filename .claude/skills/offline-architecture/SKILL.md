---
name: offline-architecture
description: >-
  Guards Algevia's offline-first static app and its database-free JSON corpus: checksummed manifests, on-demand
  loading and in-browser generation (Web Worker), hand-written service worker and cache versioning, LocalStorage only
  for small settings, Cache API only for assets/datasets, relative paths under the GitHub Pages /Algevia/ sub-path, no
  CDN, no paid services. Two narrow IndexedDB uses are approved: the device's results database algevia-results
  (learning and puzzle sessions, personal items incl. local-only feedback notes; src/learning/store.ts, D-62/D-63) and,
  under O-09, an optional private Worker + D1 with the opt-in sync store algevia-personal (src/cloud, cloud/worker). One
  in-memory, never-persisted SQLite is approved for the SQL sandbox (sql.js in src/workers/sql.worker.ts, D-73). Use for changes to public/sw.js, vite.config.ts,
  src/data, src/workers, settings storage or dependencies, and whenever someone proposes a database, IndexedDB,
  SQLite, a backend, an API call, analytics or an external service.
---

# Offline-first static architecture

## Hard rules (owner decisions — not negotiable inside a task)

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
  by `app/frontend/src/learning/store.ts` (memory fallback when IndexedDB is unavailable). No account or network is
  needed; nothing in it leaves the device unless the owner turns on sync, and local-only kinds never do.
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

## Growing user data (history, progress, saved batches)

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

## How it works today

| Piece | Where | Notes |
|---|---|---|
| Base path | `app/frontend/vite.config.ts` (`ALGEVIA_BASE`, default `./`) | Pages build uses `/<repo>/` from `actions/configure-pages` |
| Precache list | `algevia-precache-manifest` plugin in `vite.config.ts` → `dist/precache-manifest.json` | shell version = hash of file list; includes the **current** crossword/word-search dictionaries (`data/dictionaries/*-3.json`, D-71); the plugin stamps `// shell <version>` on the first line of `dist/sw.js` |
| Service worker | `app/frontend/public/sw.js` | shell cache `algevia-shell-<version>` (old ones deleted on activate); fonts cache-first; `/data/` manifests network-first (stored copy only offline), chunks cache-first by versioned URL (`?v=` + SHA-256 prefix), offline fallback to an unversioned entry (downloads made before R-004); data stored **only** by an explicit download, except older dictionary versions (`algevia-dictionaries`, stored when a replay uses them; files are frozen per version); navigations network-first |
| Data loading | `app/frontend/src/data/corpus.ts` (`dataUrl`, `loadFromCorpus`, `cacheCategory`, `categoryCacheStatus`) | chunks of 250 records, SHA-256 per file in manifests; a chunk is used only if its SHA-256 equals the manifest's; downloads are `none` / `current` / `outdated` (Settings offers "Update") |
| Import/export | `app/frontend/src/data/io.ts` | JSON files; size limits and prototype-pollution guard; `validateExercise` requires **every field a view reads** — when a view starts reading a new field, require it there and add a case to `app/frontend/tests/unit/import-validation.test.ts` (AUD-008). Well-formed is not trusted: `app/frontend/src/data/importCheck.ts` compares every record with the published record or its regeneration and refuses the file on any difference; offline it falls back to the verifier and flags the record (AUD-012, `app/frontend/tests/unit/import-reverify.test.ts`) |
| Generation | `app/frontend/src/workers/gen.worker.ts` | seeded, deterministic, off the main thread (incl. the Hidden Password word search, job `wspassword`) |
| Puzzle play state | `app/frontend/src/learning/store.ts` (`algevia-results` version 3, store `play`; additive upgrade) | exact puzzle snapshot + play state of unfinished puzzles (3.5.1, D-80); local only, never synced; a failed write falls back to memory and the page says so |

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

## Checklist for a change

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

## Output

- **Code change:** which rules were checked and how (commands + results), any violation found, offline/sub-path test
  results.
- **Proposal that conflicts with the rules:** verdict (allowed / needs owner decision), the rule and its source, 2–3
  options that fit, what each would change, and the questions the owner must answer.

Reply to the owner in the language they use (identifiers in English).
