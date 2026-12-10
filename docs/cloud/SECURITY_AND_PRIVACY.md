# Security and privacy (cloud track)

Status: **design (CL-001, revised after the CL-001 review on 2026-12-09); the CL-002 and CL-003 controls are
implemented and tested locally (2026-12-09) — nothing is provisioned or deployed.** Proportionate to a private,
single-owner learning log behind a public static frontend.
The existing static-site controls (`docs/SECURITY.md`) stay in force.

## 1. Assets and threats

| Asset | Sensitivity | Main threats |
|---|---|---|
| Learning records (attempts, notes, favourites, goals) | Personal, low–moderate (no payment, health or third-party data) | Disclosure via a broken auth check; loss via a bad migration or deletion |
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
| XSS (the token lives in the browser) | Existing CSP `script-src 'self'` and no third-party scripts; React escaping; KaTeX `trust` limited to `\htmlClass{math-sys}`; notes rendered as plain text (never as HTML, Markdown-to-HTML or KaTeX with user macros); access token in memory only; refresh token in IndexedDB, which **every page of the shared origin can read** (`AUTHENTICATION.md` §2), so refresh also needs a signature from a non-extractable WebCrypto key and a reused refresh token revokes the session; residual risk: a script on any page of the origin can act inside the owner's browser while it runs — the account's other Pages sites must carry no third-party scripts (owner condition) | CL-003, CL-010 |
| CSRF | API calls use a bearer header, never cookies (`credentials: 'omit'`); the only cookie (sign-in, `__Host-`, `HttpOnly`, `SameSite=Lax`, 10 min, AES-GCM sealed) is bound to `state` and cleared on use; a forged `#/settings?login=…` link fails without the tab's PKCE verifier | CL-003 (implemented) |
| CORS | Exact `APP_ORIGIN`, no wildcard, no credentials mode, `Vary: Origin`; CORS is not relied on for security | CL-002 |
| CSP | `connect-src 'self' blob: <API origin>` only in builds with `ALGEVIA_API_ORIGIN` (validated https origin, no path, no wildcard — `app/frontend/vite.config.ts`); otherwise unchanged and the build contains no sign-in code. API responses carry their own `default-src 'none'` | CL-003 (implemented) |
| Secrets | Worker secrets via `wrangler secret put`; local `.dev.vars` git-ignored; tests use fakes; the public artifact audit and a repository scan fail on tracked `.dev.vars*`, `.env*`, `*.sql` exports, `.wrangler/` state | CL-002 |
| Least-privilege deploy credentials | A dedicated Cloudflare API token from the "Edit Cloudflare Workers" template scoped to the one account, plus D1 edit only if migrations run from CI (Cloudflare GitHub Actions docs, verified 2026-12-09). Stored as a GitHub **environment** secret on a protected environment that only runs on `main` after approval. **Pull-request CI never receives it** | CL-005 |
| Request size and shape | 256 KB body, 100 mutations, per-field bounds (`DATABASE_DESIGN.md` §7) | CL-002 |
| Rate limiting / exhaustion | No unauthenticated writes; soft per-session throttle; Free-plan hard caps stop at errors, never charges (`API_DESIGN.md` §6) | CL-002/003 |
| Sensitive logging | No request bodies, tokens, codes, `Authorization` headers or GitHub responses in logs; log lines = route, status, duration, error code. Workers Logs/observability stays off until CL-005 reviews retention | CL-002 |
| Dependency security | Worker: Wrangler + test tools only (dev), no runtime dependencies planned; separate lockfile and licence report; `npm audit` in CI; Dependabot-style review before upgrades | CL-002 |
| Public artifact safety | `audit-public.ts` checks that `connect-src` is exactly `'self' blob:` plus the configured API origin (none by default), that a default build contains no sign-in code, and that no Worker file is published | CL-003 (implemented) |
| GitHub token | Exchanged server-side with the client secret and the Worker's own PKCE verifier; used once for `GET /user`, then revoked; never stored, logged or sent to the browser | CL-003 (implemented) |
| Credentials in the browser | Access token in memory only; refresh token, session id and a **non-extractable** ECDSA P-256 key in IndexedDB `algevia-personal`; PKCE verifier in `sessionStorage` until redeemed; nothing in LocalStorage or URLs (the one-time code leaves the address bar via `history.replaceState`); refreshes serialised across tabs with Web Locks | CL-003 (implemented) |
| Privacy | No analytics, no third-party sharing; data lives in the owner's Cloudflare account (region chosen by Cloudflare); export and deletion are the owner's (`BACKUP_AND_RESTORE.md`) | all |

### 2.1 Where the CL-003 controls are tested (synthetic data, local only)

| Threat | Test |
|---|---|
| Non-owner account, missing/invalid/expired state, foreign key, replayed callback, cancelled sign-in, GitHub failures (500, no token, not JSON, no id, network) | `cloud/worker/test/auth.test.ts` (fake GitHub via Miniflare `outboundService`) |
| Hand-off code reuse, wrong verifier, expiry, race, strict input, 413/415 | `cloud/worker/test/auth.test.ts` |
| Forged, expired, malformed and old-epoch access tokens; revoked sessions; spoofed identity headers; direct unauthenticated calls | `cloud/worker/test/auth.test.ts`, `api.test.ts` |
| Refresh reuse (revokes), race, missing/wrong signature (no effect), idle and absolute expiry | `cloud/worker/test/auth.test.ts` |
| CORS / CSRF, secrets absent from logs and error bodies, GitHub token revoked | `cloud/worker/test/auth.test.ts` |
| PKCE and signatures from the real browser code, tokens absent from storage and URLs, non-extractable key, forged return link, expiry, offline, two tabs, sign-out, Arabic RTL at 360 px | `app/frontend/tests/cloud/cloud-auth.spec.ts` (mocked Worker) |
| Default build: no sign-in code, CSP unchanged | `app/frontend/scripts/audit-public.ts` |

Not tested yet: a real GitHub OAuth App (none is registered), a deployed Worker, the installed iOS web app redirect.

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
