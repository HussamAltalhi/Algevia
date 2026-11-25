# Offline Validation Report

Date: 2026-11-25 · Test: `app/frontend/tests/e2e/offline.spec.ts` (passed) · Raw: `reports/data/offline-validation.json`.

## Implementation
`public/sw.js` (no IndexedDB, Cache API only):
- `algevia-shell-<version>` — app shell from the build-generated `precache-manifest.json`, installed on first visit; old shell versions deleted on activate; update banner ("A new version is available — Reload").
- `algevia-fonts` — font files cached on first use (cache-first).
- `algevia-data-v2` — datasets **only** when the owner presses "Make available offline" for a category (Settings → Offline datasets), with progress, per-category Remove, and storage estimate. Data/font caches survive shell updates; user-exported files are never touched.
- Registered only in production builds; scope = the build base path.

## Measured results
| Check | Result |
|---|---|
| Shell cache after first visit | `algevia-shell-942f027fafee` (200 entries) |
| Dataset entries cached by default | **0** |
| After downloading C04 | 22 entries (root + category manifest + 20 chunks) |
| Reload while offline | App shell renders |
| C04 corpus batch offline | 50 exercises loaded |
| C13 corpus offline (not downloaded) | clear message: "You are offline and this category has not been downloaded…" |
| C13 on-demand generation offline | 50 exercises generated in a Web Worker |
| Fonts available offline | 7 cached font files after use |

## Defect found and fixed during testing
Vite's preview server sends `Vary: Origin`; module-script requests carry `Origin`, so cached assets did not match and the offline shell failed. Fixed with `ignoreVary: true` in all cache lookups. (GitHub Pages behavior should be re-checked after a real deployment.)

## Limitations
Dataset-version change handling: data cache name is versioned (`-v2`); a future schema bump must rename it. Not tested on an actual GitHub Pages host (no deployment performed).
