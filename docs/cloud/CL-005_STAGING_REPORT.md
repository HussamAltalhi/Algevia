# CL-005 — Staging activation and acceptance report

Date: 2026-12-09 · Decision: D-58 · Branch: `cl-005-operations` · Owner briefs: "CL-005 Staging Activation and Cloud
Integration Readiness", "CL-005 Cloudflare Authentication and Staging Deployment", "Complete Staging OAuth Integration
and Acceptance Testing".

**Verdict: PASS WITH CONDITIONS.** Staging is provisioned on the Cloudflare Free plan and passed every acceptance test
that could be run for real. Production is untouched. Conditions are listed in §9.

Legend: **REAL** = run against the deployed staging Worker and remote staging D1 with a real GitHub sign-in;
**SIMULATED** = the outage was injected in the page, everything else real; **NOT RUN** = could not be executed, with
the reason. No physical phone or tablet was used.

## 1. What exists

| Resource | Value | Notes |
|---|---|---|
| Cloudflare account | the owner's own account, Free plan behaviour, no payment method requested | was empty before staging (no Workers, no D1) |
| Wrangler sign-in | OAuth, scopes `account:read user:read workers_scripts:write d1:write offline_access` only | no API token; no billing, DNS, KV, R2, AI or Pages scope |
| `workers.dev` subdomain | `algevia` | chosen instead of the e-mail-derived default |
| D1 | `algevia-personal-staging` (region EEUR), migrations 0001–0004 | id only in the git-ignored `wrangler.deploy.jsonc` |
| Worker | `algevia-personal-api-staging` → `https://algevia-personal-api-staging.algevia.workers.dev` | ends the session at `CLOUD_MODE` `off` (guide §5.2) |
| Secrets | `STATE_KEY`, `ACCESS_KEY` (random, piped), `OWNER_GITHUB_ID` (numeric id from GitHub's public API, piped), `GITHUB_CLIENT_SECRET` (owner, hidden input) | names verified with `wrangler secret list`; no value displayed |
| GitHub OAuth App | "Algevia Staging", owned by the owner's account; homepage `http://127.0.0.1:4174/`; one callback `https://algevia-personal-api-staging.algevia.workers.dev/v1/auth/github/callback`; wildcard matching off; Device Flow off; no scopes | one active client secret (see §8) |
| Staging frontend | local build with `ALGEVIA_API_ORIGIN` = the staging Worker, served by `vite preview` at `http://127.0.0.1:4174` | `dist-staging/` is now git-ignored |
| Production | **nothing created**: no production Worker, D1, OAuth App or repository variable | Pages unchanged (§7) |

## 2. Deployment checks (REAL)

| Check | Result |
|---|---|
| Preflight staging (cloud off, then on) | PASSED; production still refused (placeholders) |
| Migrations | 0001–0004 applied; 7 tables, 2 indexes, `meta` epoch 1 / rev 0, `foreign_keys` 1, `quick_check` ok |
| `verify-worker.mjs --mode off` | 18/18 (first run failed on TLS: a new `workers.dev` subdomain needed ~2 minutes for its certificate) |
| `verify-worker.mjs --mode on --client-id …` | 23/23 (first run 17/23 while the new version propagated; passed 20 s later) |
| Back to `--mode off` at the end | 18/18 |

## 3. Authentication (REAL unless marked)

| # | Test | Result |
|---|---|---|
| A1 | Owner sign-in (in-app browser, Arabic) | PASS — GitHub consent "Public data only", `allow_signup=false`, PKCE S256; back in the app "Signed in as the owner"; URL left clean; session 12 h absolute; handoff code one-use (marked used) |
| A2 | Second independent context (owner's Chrome, separate storage, English) | PASS — signed in, "Active sessions: 2" |
| A3 | Re-authentication after a real reload | PASS — "Not signed in. Sign in to sync. 2 changes saved…"; signed in again, queue drained |
| A4 | Sign-out | PASS — exactly that session `revoked` in D1, local favourites kept |
| A5 | Expiry | PASS — the session's expiry was moved into the past in staging D1; the next request with a still-valid 15-minute access token was refused, the app returned to "Sign in to sync" with the change kept, D1 unchanged |
| A6 | Unauthenticated / forged token | PASS — 401 on changes and push, with or without the app origin |
| A7 | Forged OAuth state at the callback | PASS — redirect to the app with `cloud_error=state`, OAuth cookie cleared, no session |
| A8 | Unauthorised GitHub identity (`not_owner`) | **NOT RUN** — no second GitHub account; covered by Worker unit tests only |
| A9 | Credential persistence | PASS — after sign-in, reload and sign-out, in both contexts: no token-like value in IndexedDB, localStorage, sessionStorage or cookies; sessionStorage empty |

GitHub shows the consent screen on **every** sign-in: the Worker revokes GitHub's token right after reading the id, so
no standing authorisation remains on the account. GitHub only accepts a human click there (automation is refused), so
each sign-in is an owner action. Accepted as intended.

## 4. Sync (REAL unless marked)

| # | Test | Result |
|---|---|---|
| S1 | Preview and consent before the first upload | PASS — "Favourites on this device: 3 — 3 will be added", settings listed, "nothing is deleted", datasets never uploaded |
| S2 | What D1 stores | PASS — exercise references only (id + dataset `2.1.0`), 7 syncable preferences; no corpus content |
| S3 | Second context receives | PASS — 3 favourites, batch size 20, language (account settings kept by default) |
| S4 | Changes on both sides converge | PASS — B removed a favourite (tombstone, not resurrected by A), A added one; both identical afterwards |
| S5 | Same-key conflict | PASS — B set default difficulty L4, A (not yet pulled) set L2; the later write won on both devices (last-writer-wins) |
| S6 | Duplicate prevention | PASS — 4 exercise references, 4 distinct; replayed queue raised the server revision by exactly the number of changes |
| S7 | Offline edits | **SIMULATED outage** — Worker requests failed inside the page and `offline` fired: 2 changes queued in the durable outbox, no network attempt, practice unaffected |
| S8 | Pending changes across reload and re-sign-in | PASS — outbox kept (2), replayed once after sign-in (rev 14 → 16) |
| S9 | Cache exclusion | PASS — no Worker response in any Cache Storage cache (service worker active) |
| S10 | Arabic and English | PASS — cloud card RTL in Arabic, LTR in English, both texts complete |
| S11 | Cloud-disabled fallback | PASS — Worker at `off` answers 503 except health; the public Pages build has no cloud code |
| S12 | Installed iPhone/iPad web app | **NOT RUN** — no physical device; needs the production origin (guide §7) |

## 5. CORS and request limits (REAL)

Preflight from the staging app origin: allowed, never with credentials. From `https://evil.example` and from the
production Pages origin: no `Access-Control-Allow-Origin`. `DELETE /v1/health` → 405, unknown route → 404. A 2 MB
push without a valid token → 401 before the body is read. The 256 KiB body cap and the 100-mutation batch cap for
authenticated requests are covered by Worker tests, not repeated here (the access token lives only in page memory).

## 6. Backup and restore (REAL export, isolated restore)

`wrangler d1 export --remote` (~5 s, 9,126 bytes) → `backup.mjs manifest` (favourites 4, preferences 7, sessions 3) →
`verify` (SHA-256 recorded in the git-ignored manifest) → `restore-local` into an isolated local database: migrations
0001–0004, `meta` rev 16 / epoch 1 identical → **RESTORE CHECK PASSED**. The remote staging database was not
modified. `d1 time-travel info` returned the current bookmark (read only; no restore, by instruction). The export
lives in the git-ignored `backups/`. Wrangler prints a one-hour pre-signed download URL during an export: treat that
output as sensitive. R-002 (the legacy archive backup) is unchanged and separate.

## 7. Production and corpus (REAL)

`verify-deployment.mjs https://hussamaltalhi.github.io/Algevia/` passed (123 shell files, 15 categories, 51,000,
manifest checksums, both crossword dictionaries); the live CSP is `connect-src 'self' blob:`. Corpus inventory: 51,000,
no failures; `app/frontend/public/data` tree `9558ff9` identical to `main`. No PR merged, nothing pushed to `main`.

## 8. Incidents during the session

1. **Wrangler and the desktop app's file virtualisation.** Wrangler's sign-in, made from a process inside the Claude
   desktop app (an MSIX package), was written to the package's private copy of `AppData\Roaming`. The owner's
   terminal could not see it: interactively Wrangler started a new sign-in requesting **every** scope including
   billing (stopped before approval), and with piped input it asked for an API token. Fixed without a token: a
   git-ignored helper sets `XDG_CONFIG_HOME` to that copy, checks the account, reads the secret with hidden input and
   pipes it to the pinned Wrangler. Owners running Wrangler in their own terminal are not affected.
2. **Client secret exposed and revoked.** The first helper's "press Enter" prompt echoed what was pasted; the client
   secret appeared in the terminal and in the assistant's context. It was never used, and was deleted on GitHub
   (verified by its last eight characters); the secret in Cloudflare is a different, newly generated one. A second
   attempt pasted unrelated text into the hidden prompt and was refused by the format check (nothing uploaded).
3. **Preflight placeholder scope** (fixed in `b554c70`): staging could not pass while production was unfilled.

## 9. Usage, cost and conditions

Measured today (Cloudflare analytics, whole account): Workers 104 requests, 0 errors; D1 167 read queries / 555 rows
read, 63 write queries / 139 rows written; database 94.2 kB. Free limits: 100,000 requests/day, 5 M rows read/day,
100,000 rows written/day, 5 GB storage. Expected cost: **USD 0 / SAR 0** per month and per year; nothing billable was
enabled.

**Conditions before production:**
1. **CPU time — resolved by D-59 (2026-12-10, `CL-005_CPU_OPTIMIZATION_REPORT.md`):** like-for-like p99 6.0–6.5 ms,
   max 6.2–6.9 ms, cold isolates ≤ 8.3 ms, real callback 3.2–5.4 ms, push cap 50. Original finding: deployed CPU per request: p50 1.7 ms, but p99 11.5 ms and a maximum of 15.1 ms in the minutes with
   sign-ins and first syncs (Free limit 10 ms; 0 errors observed — Cloudflare did not reject them). Attribute it per
   route (`wrangler tail` needs the `workers_tail:read` scope, deliberately not granted) and reduce it if the sign-in
   path is the cause.
2. `not_owner` with a real second GitHub account, and the installed iPhone/iPad web app, remain unverified.
3. Production provisioning, its OAuth App, the repository variable and the merges each need separate owner approval.
