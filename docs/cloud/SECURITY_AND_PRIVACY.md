# Security and privacy (cloud track)

Status: **Deployed to production 2026-12-10 (D-61):** cloud PRs #1, #2, #3, #5 and #6 are merged into `main` (`c905be6`). Pages is live with the cloud card. The production Worker `algevia-personal-api-production.algevia.workers.dev` is `CLOUD_MODE` on, backed by D1 `algevia-personal` and the OAuth App "Algevia personal". Staging stays separate, with `CLOUD_MODE` off. Original status: **design (CL-001, revised after the CL-001 review on 2026-12-09); the CL-002, CL-003 and CL-004 controls
are implemented and tested locally (2026-12-09) — nothing is provisioned or deployed.** Proportionate to a private,
single-owner learning log behind a public static frontend.
The existing static-site controls (`docs/SECURITY.md`) stay in force.

## 1. Assets and threats

| Asset | Sensitivity | Main threats |
|---|---|---|
| Learning records (attempts, notes, favourites, goals, bookmarks, lesson progress, unfinished puzzles) | Personal, low–moderate (no payment, health or third-party data) | Disclosure via a broken auth check; loss via a bad migration or deletion |
| Session credentials (15-minute access token, rotating refresh token, signing key) | High (they grant the records) | XSS in the app or in another page of the shared `hussamaltalhi.github.io` origin, leakage in URLs/logs, theft from a device |
| GitHub client secret, `STATE_KEY`, `ACCESS_KEY`, `OWNER_GITHUB_ID` | High (the owner id is not secret on GitHub, but is kept out of the repository) | Commit to the public repo, CI logs |
| Cloudflare API token (deploy) | High (controls the Worker and D1) | Leaked CI secret, over-broad permissions |
| Free-tier quota | Availability only | Request floods (no bill on the Free plan) |
| The public corpus and app | Integrity | Unchanged threats; the cloud track must not weaken the existing audit |

## 2. Controls

| Topic | Control | Phase |
|---|---|---|
| Authentication / authorisation | GitHub OAuth (PKCE + state, server-side code exchange, no scope) → numeric owner id check → HMAC access token **and** a session-row + epoch check on every private route; no route skips it, no identity header or parameter is read (`AUTHENTICATION.md`, D-54) | CL-003 (implemented) |
| SQL injection | Prepared statements with `bind()` only; table/column names never come from input; `exec()` used only in migrations (D1 docs: "Only use this method for maintenance and one-shot tasks") | CL-002 |
| XSS (the token lives in the browser) | Existing CSP `script-src 'self'` and no third-party scripts; React escaping; KaTeX `trust` limited to `\htmlClass{math-sys}`; notes rendered as plain text or, when the owner formats them (Release Z), read by an own small parser into data and drawn as elements (never as HTML, no Markdown-to-HTML library, no KaTeX macros, links only to the app or to https addresses); access token in memory only; refresh token in IndexedDB, which **every page of the shared origin can read** (`AUTHENTICATION.md` §2), so refresh also needs a signature from a non-extractable WebCrypto key and a reused refresh token revokes the session; residual risk: a script on any page of the origin can act inside the owner's browser while it runs — the account's other Pages sites must carry no third-party scripts (owner condition) | CL-003, CL-010 |
| CSRF | API calls use a bearer header, never cookies (`credentials: 'omit'`); the only cookie (sign-in, `__Host-`, `HttpOnly`, `SameSite=Lax`, 10 min, AES-GCM sealed) is bound to `state` and cleared on use; a forged `#/settings?login=…` link fails without the tab's PKCE verifier | CL-003 (implemented) |
| CORS | Exact `APP_ORIGIN`, no wildcard, no credentials mode, `Vary: Origin`; CORS is not relied on for security | CL-002 |
| CSP | `connect-src 'self' blob: <API origin>` only in builds with `ALGEVIA_API_ORIGIN` (validated https origin, no path, no wildcard — `app/frontend/vite.config.ts`); otherwise unchanged and the build contains no sign-in code. API responses carry their own `default-src 'none'` | CL-003 (implemented) |
| Secrets | Worker secrets via `wrangler secret put`; local `.dev.vars` git-ignored; tests use fakes; the public artifact audit and a repository scan fail on tracked `.dev.vars*`, `.env*`, `*.sql` exports, `.wrangler/` state | CL-002 |
| Least-privilege deploy credentials | A dedicated Cloudflare API token from the "Edit Cloudflare Workers" template, scoped to the one Algevia account and no zones, plus **D1 · Edit**, with a short TTL; held only in the owner's release PowerShell session (`$env:CLOUDFLARE_API_TOKEN`), never in a file or CI. **CL-005 decision: no automated Worker deploys**, so no GitHub secret holds it and pull-request CI never could (`CL-005_RELEASE_GUIDE.md` §2) | CL-005 (documented) |
| Request size and shape | 256 KB body, 50 mutations (D-59; was 100), per-field bounds (`DATABASE_DESIGN.md` §7) | CL-002 |
| Rate limiting / exhaustion | No unauthenticated D1 access at all (forged tokens fail the HMAC check before D1; nothing is written before GitHub proves the owner), so floods cost Worker requests only — which Cloudflare counts before any Worker code could throttle them. **CL-005 decision:** no in-Worker rate limiter (it would add state and writes without protecting the request quota); D1 quota errors answer `503` + `Retry-After` until the reset; Free-plan caps stop service, never bill | CL-002/003/005 |
| Sensitive logging | No request bodies, tokens, codes, `Authorization` headers or GitHub responses in logs; one line per request = route name, method, status, error code, duration. **CL-005:** stored Workers Logs stay **off** (`observability.enabled: false`, enforced by the preflight); `wrangler tail` shows the redacted lines live when debugging | CL-002 / CL-005 |
| Dependency security | Worker: Wrangler + test tools only (dev), no runtime dependencies planned; separate lockfile and licence report; `npm audit` in CI; Dependabot-style review before upgrades | CL-002 |
| Public artifact safety | `audit-public.ts` checks that `connect-src` is exactly `'self' blob:` plus the configured API origin (none by default), that a default build contains no sign-in code, and that no Worker file is published | CL-003 (implemented) |
| GitHub token | Exchanged server-side with the client secret and the Worker's own PKCE verifier; used once for `GET /user`, then revoked; never stored, logged or sent to the browser | CL-003 (implemented) |
| Credentials in the browser (D-56) | **Nothing persisted.** Access token, refresh token and session id live in the memory of the tab that signed in; no key exists; IndexedDB, LocalStorage, sessionStorage and the Cache API hold no credential (the CL-003 `auth` store is deleted by the version-3 upgrade). The only stored value is the PKCE verifier in `sessionStorage` during the sign-in round trip, removed when redeemed. Other tabs borrow 15-minute access tokens over a same-origin `BroadcastChannel`; only the holder refreshes. Reload, restart, 4 idle hours or 12 hours in total → sign in again. Assessment and rejected alternatives: `AUTHENTICATION.md` §8 | CL-004 security closure (implemented, tested) |
| Sync input (CL-004) | The owner comes only from the verified session (no identity field in a push); every mutation is validated (entity allow-list `favorite`/`preference`, ULID ids, `changed_at` bounds, 14 allowed setting keys with per-key value rules, 4 KB per value, references bounded per field); a malformed push is `400` with nothing written, a single bad value is a per-mutation `rejected`; one prepared write batch per push; SQL-shaped strings are stored verbatim | CL-004 (implemented) |
| Personal data in the browser (CL-004) | Favourites and settings mirror into the `records`/`outbox`/`attention`/`meta` stores of `algevia-personal`, which hold **no credential** (no credential is stored on the device at all since D-56); only exercise references travel (id, fingerprint, versions, seed, category, level — never a question, answer or worked solution); sign-out and turning the cloud off keep local data (`OFFLINE_SYNC.md` §13); "Delete this device's sync data" removes the database after confirmation | CL-004 (implemented) |
| Consent by category (Release B, D-62, Release Z D-89) | Favourites and settings, learning results, workspace items, unfinished puzzles, and lesson progress with bookmarks are five separate choices, all off until chosen; nothing is queued, sent or received without the choice, and the change feed returns puzzle and lesson rows only to a device that asks for them. An unfinished puzzle travels with its grid and entries; a published exercise never does. Feedback notes and the owner's own puzzles never leave the device | Release Z (implemented, tested) |
| Service worker | `public/sw.js` ignores other origins and non-GET requests; the API also sends `Cache-Control: no-store`; an E2E test asserts no API URL is ever in Cache Storage | CL-004 (tested) |
| Privacy | No analytics, no third-party sharing; data lives in the owner's Cloudflare account (region chosen by Cloudflare); export and deletion are the owner's (`BACKUP_AND_RESTORE.md`) | all |

### 2.1 Where the CL-003 controls are tested (synthetic data, local only)

| Threat | Test |
|---|---|
| Non-owner account, missing/invalid/expired state, foreign key, replayed callback, cancelled sign-in, GitHub failures (500, no token, not JSON, no id, network) | `cloud/worker/test/auth.test.ts` (fake GitHub via Miniflare `outboundService`) |
| Hand-off code reuse, wrong verifier, expiry, race, strict input, 413/415 | `cloud/worker/test/auth.test.ts` |
| Forged, expired, malformed and old-epoch access tokens; revoked sessions; spoofed identity headers; direct unauthenticated calls | `cloud/worker/test/auth.test.ts`, `api.test.ts` |
| Refresh rotation; previous-token reuse revokes (replay, thief first, race); wrong tokens change nothing; old CL-003 fields refused; 4 h idle and 12 h absolute expiry | `cloud/worker/test/auth.test.ts` (D-56) |
| CORS / CSRF, secrets absent from logs and error bodies, GitHub token revoked | `cloud/worker/test/auth.test.ts` |
| PKCE from the real browser code; nothing in IndexedDB, Web Storage or the Cache API (every store dumped, no CryptoKey); reload, restart and a copied profile need sign-in; legacy v2 credentials purged; stolen token refused after sign-out; forged return link; expiry; offline; two tabs (one refresh); other origins blocked (CORS, BroadcastChannel); Arabic RTL at 360 px | `app/frontend/tests/cloud/cloud-auth.spec.ts` (mocked Worker) |
| Default build: no sign-in code, CSP unchanged | `app/frontend/scripts/audit-public.ts` |

CL-004 adds: sync validation, replays, ordering, last-writer-wins, rejections, tokens (missing, forged, expired, old epoch,
revoked) and read-only mode in `cloud/worker/test/sync.test.ts`; consent before any upload, references only, no
credential in the personal stores, revoked session mid-sync, unauthorised calls from the page, no private response in
Cache Storage and no request to the real GitHub in `app/frontend/tests/cloud/sync.spec.ts` (the real Worker on local D1).

Not tested yet: a real GitHub OAuth App (none is registered), a deployed Worker, the installed iOS web app redirect.

**Closed (D-56, 2026-12-09):** the open decision of D-55 (CL-004 brief: no authentication token in IndexedDB vs. the
CL-003 design) was answered by the owner with "Move them out". Sessions are now memory-only (`AUTHENTICATION.md` §8);
the remaining exposure is a script on the shared origin borrowing a 15-minute access token while the owner's
signed-in tab is open.

## 3. workers.dev specifics

- Cloudflare: "It's recommended to run production Workers on a Workers route or custom domain" (workers.dev docs,
  verified 2026-12-09). Buying a domain is excluded by the brief; for a personal API the accepted trade-off is the
  shared `workers.dev` suffix (a PSL entry, so cookies cannot leak between Workers).
- Browser Integrity Check applies to all workers.dev hosts and cannot be turned off; clients with default library
  User-Agents may get error 1010. Browsers are unaffected; CL-005's smoke test sends a descriptive User-Agent.
- `workers_dev = false` disables the URL entirely (part of the cloud-disable procedure).

## 4. CORS headers (normative)

```
Access-Control-Allow-Origin: https://hussamaltalhi.github.io     (only if Origin matches exactly)
Vary: Origin
Access-Control-Allow-Methods: GET, POST, DELETE                  (preflight only)
Access-Control-Allow-Headers: Authorization, Content-Type        (preflight only)
Access-Control-Max-Age: 600
```

A request without a matching `Origin` is still processed by the normal auth rules (tools like curl send none); it just
gets no CORS headers. Spoofing `Origin` gains nothing because the bearer token is required.

## 5. Pre-production security checklist (CL-005 gate)

Unauthenticated, wrong-owner, revoked-session, reused-refresh-token, unsigned-refresh and expired-token requests rejected on every route (automated);
forged-Origin request without token rejected; no secret in `git log -p` of the branch (scan), in the build, or in CI
logs; CSP of the Pages build lists exactly one extra origin; service worker does not cache the API (test); a restore
drill passed (`BACKUP_AND_RESTORE.md` §5); cloud-disable drill passed; `/security-review` of the Worker diff.
