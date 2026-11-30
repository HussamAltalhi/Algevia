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

If a request needs any of the above, stop and present options to the owner instead of implementing it.

## How it works today

| Piece | Where | Notes |
|---|---|---|
| Base path | `app/frontend/vite.config.ts` (`ALGEVIA_BASE`, default `./`) | Pages build uses `/<repo>/` from `actions/configure-pages` |
| Precache list | `algevia-precache-manifest` plugin in `vite.config.ts` → `dist/precache-manifest.json` | shell version = hash of file list |
| Service worker | `app/frontend/public/sw.js` | shell cache `algevia-shell-<version>` (old ones deleted on activate); fonts cache-first; `/data/` cache-first **only if** downloaded; navigations network-first |
| Data loading | `app/frontend/src/data/corpus.ts` (`dataUrl`, `loadFromCorpus`, `cacheCategory`) | chunks of 250 records, SHA-256 per file in manifests |
| Import/export | `app/frontend/src/data/io.ts` | JSON files; size limits and prototype-pollution guard |
| Generation | `app/frontend/src/workers/gen.worker.ts` | seeded, deterministic, off the main thread |

**Known staleness risk:** the dataset cache name `algevia-data-v2` is fixed and `/data/` is served cache-first, so a
category downloaded before a dataset update would keep serving old manifests/chunks. Before publishing a changed
corpus, version the data cache (e.g. include `datasetVersion`) or invalidate by checksum — and test it.

## Checklist for a change

1. Grep the diff and the lockfile for forbidden technologies:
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

State which rules were checked and how (commands + results), any violation found, and offline/sub-path test results.
