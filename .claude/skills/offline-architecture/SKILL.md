---
name: offline-architecture
description: >-
  Guards Algevia's offline-first, static, database-free architecture: JSON datasets with checksummed manifests,
  on-demand loading and in-browser generation (Web Worker), hand-written service worker and cache versioning,
  LocalStorage only for small settings, Cache API only for assets/datasets, relative asset paths that work under the
  GitHub Pages /Algevia/ sub-path, no server, no CDN, no paid services. Use for changes to public/sw.js,
  vite.config.ts, src/data, src/workers, settings storage or dependencies, and whenever someone proposes a database,
  IndexedDB, SQLite, a backend, an API call, analytics or an external service.
---

# Offline-first static architecture

## Hard rules (owner decisions — not negotiable inside a task)

- **No database of any kind** in the app: no SQLite/sql.js, IndexedDB/Dexie/idb/localForage, PouchDB, ORM, Firebase,
  Supabase or server. Data lives in JSON files with manifests.
- **LocalStorage** only for small preferences (keys `algevia:v2:*` in `app/frontend/src/settings/store.ts`).
  **Cache API** only for the app shell, fonts and datasets the owner explicitly downloads.
- **Static hosting:** everything must work as files served from `/Algevia/` (GitHub Pages) or `./`. Hash routing only.
- **No external requests at runtime:** no CDN fonts/scripts, analytics or APIs. The CSP in `app/frontend/vite.config.ts`
  (`default-src 'self'`) and `app/frontend/scripts/audit-public.ts` enforce this.
- **No mandatory paid service**; open-source dependencies only (licence check: `node scripts/license-report.mjs`).

Authoritative sources: decision O-01 in `docs/DECISION_LOG.md` and `docs/FILE_STORAGE_ARCHITECTURE.md`; only the owner
can supersede them. If a request needs any of the above, stop and present options instead of implementing it.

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
3. Anything needing IndexedDB or a server requires a new owner decision replacing O-01.

## How it works today

| Piece | Where | Notes |
|---|---|---|
| Base path | `app/frontend/vite.config.ts` (`ALGEVIA_BASE`, default `./`) | Pages build uses `/<repo>/` from `actions/configure-pages` |
| Precache list | `algevia-precache-manifest` plugin in `vite.config.ts` → `dist/precache-manifest.json` | shell version = hash of file list |
| Service worker | `app/frontend/public/sw.js` | shell cache `algevia-shell-<version>` (old ones deleted on activate); fonts cache-first; `/data/` manifests network-first (stored copy only offline), chunks cache-first by versioned URL (`?v=` + SHA-256 prefix), offline fallback to an unversioned entry (downloads made before R-004); data stored **only** by an explicit download; navigations network-first |
| Data loading | `app/frontend/src/data/corpus.ts` (`dataUrl`, `loadFromCorpus`, `cacheCategory`, `categoryCacheStatus`) | chunks of 250 records, SHA-256 per file in manifests; a chunk is used only if its SHA-256 equals the manifest's; downloads are `none` / `current` / `outdated` (Settings offers "Update") |
| Import/export | `app/frontend/src/data/io.ts` | JSON files; size limits and prototype-pollution guard; `validateExercise` requires **every field a view reads** — when a view starts reading a new field, require it there and add a case to `app/frontend/tests/unit/import-validation.test.ts` (AUD-008). Well-formed is not trusted: `app/frontend/src/data/importCheck.ts` compares every record with the published record or its regeneration and refuses the file on any difference; offline it falls back to the verifier and flags the record (AUD-012, `app/frontend/tests/unit/import-reverify.test.ts`) |
| Generation | `app/frontend/src/workers/gen.worker.ts` | seeded, deterministic, off the main thread |

**Dataset updates (R-004, fixed 2026-12-01).** Chunk paths repeat across dataset versions, so never serve `/data/`
by path from a cache. The rules that keep a corpus update safe: manifests are revalidated (`cache: 'no-cache'`,
network-first in the worker); chunk URLs carry their version; the app hashes every chunk against its manifest
(`fetchVerified`) and refuses a mismatch; a download stores manifests last and deletes entries of other versions. The
cache name `algevia-data-v2` stays (renaming would orphan users' downloads). Changing any of this needs both
`app/frontend/tests/unit/dataset-cache.test.ts` and the R-004 test in `offline.spec.ts` — and keep the unversioned
fallback while downloads made before R-004 may exist; an old worker still in control during an update relies on it.

## Checklist for a change

1. From the repository root, grep the diff and the lockfile for forbidden technologies:
   `git diff | grep -iE "indexeddb|sqlite|sql\.js|dexie|localforage|firebase|supabase|fetch\(\s*['\"]https?:"` and
   `grep -iE "\"(sql\.js|dexie|idb|localforage|pouchdb|better-sqlite3|firebase)\"" app/frontend/package-lock.json`.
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
