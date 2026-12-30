---
name: algevia-cloud
description: >-
  Guards the optional single-owner Cloudflare layer (O-09): the Worker API in cloud/worker, its trust
  boundaries, GitHub OAuth owner sign-in with memory-only sessions, CORS and CSP for the GitHub Pages origin,
  secrets, Free-plan limits, Worker staging and production releases, backups and cloud-disable. Use for any
  change under cloud/worker or the sign-in and API client in app/frontend/src/cloud, for sign-in, session,
  API-origin or CSP connect-src changes, for Cloudflare, Wrangler, Worker deployment or cloud cost questions,
  and whenever someone proposes a new endpoint or cloud resource. Publishing the site is pages-release.
---

# Algevia cloud (Worker API, owner sign-in, operations)

## Purpose

Keep the cloud track private, optional, free and reversible. The design of record is `docs/cloud/ARCHITECTURE.md`,
`docs/cloud/AUTHENTICATION.md`, `docs/cloud/API_DESIGN.md`, `docs/cloud/SECURITY_AND_PRIVACY.md`,
`docs/cloud/BACKUP_AND_RESTORE.md` and `docs/cloud/COST_AND_CAPACITY.md`; task order and gates are in
`docs/cloud/IMPLEMENTATION_PLAN.md` and the O-09 section of `docs/ROADMAP.md`. The owner's manual OAuth App, secret,
rotation and revocation steps are in `docs/cloud/GITHUB_OAUTH_SETUP.md`; staging/production release, secrets table,
smoke checks, rollback and emergency disable in `docs/cloud/CL-005_RELEASE_GUIDE.md`.

Deployed to production 2026-12-10 (D-61): the Worker `algevia-personal-api-production` (`CLOUD_MODE` on), D1 `algevia-personal`, the OAuth App "Algevia personal" and the Pages variable `ALGEVIA_API_ORIGIN`. Staging (`-staging`) is kept separate with `CLOUD_MODE` off. Any change to production (deploy, secret, migration, `CLOUD_MODE`) needs the owner's approval. What is implemented and where:
[references/implementation.md](references/implementation.md).

## When to use

Changes to the Worker package (`cloud/worker`), the frontend cloud module (`app/frontend/src/cloud/`), the
`ALGEVIA_API_ORIGIN` build variable or CSP in `app/frontend/vite.config.ts`, deploy workflows for the Worker, or any
request involving Cloudflare, sign-in, sessions, quotas, backups of personal data or "add a server endpoint".
Schema/SQL work also uses `algevia-d1`; IndexedDB and sync work also uses `algevia-sync`.

Works with: `algevia-d1` (schema, migrations, SQL), `algevia-sync` (browser side), `offline-architecture` (the static app stays
offline-first), `regression-gate` (before every commit), `algevia-ux` (any UI string or settings screen), `pages-release`
(owner-only Pages release).

## Inputs

The CL task id and its acceptance criteria (`docs/ROADMAP.md`); the current `docs/cloud/*.md` sections it touches;
for operations, explicit owner approval in chat for each provisioning, secret or deployment step.
- [references/implementation.md](references/implementation.md) for the current modules and tests.

## Constraints

1. **Optional and default off.** No build without `ALGEVIA_API_ORIGIN` may reach the network beyond its own origin;
   anonymous offline practice never loads the cloud module. Existing E2E must pass with the API unreachable.
2. **Single owner, no registration.** Owner = GitHub numeric id held in the Worker secret `OWNER_GITHUB_ID`; every
   private route verifies the 15-minute access token (HMAC, then the session row and `meta.epoch` in one read batch —
   D-54) before any other work; refresh needs the rotating refresh token; presenting the previous token revokes the
   session, any other wrong token changes nothing (D-56); sessions last 4 h idle / 12 h at most; no route bypasses this;
   no admin/debug route.
3. **No cookies for API calls.** Bearer header only; the sign-in cookie exists only on the Worker's own site during
   top-level navigation (`docs/cloud/AUTHENTICATION.md` §4). **No credential in any browser storage** (IndexedDB, LocalStorage,
   sessionStorage, Cache API) — access token, refresh token and session id live in the signing-in tab's memory; the
   only stored value is the one-time PKCE verifier in sessionStorage during sign-in (D-56, `AUTHENTICATION.md` §8).
   No device keys or custom cryptographic protocols; a persisted proof-of-possession key would need a standards-based
   design (RFC 9449) and a documented exception. Tokens never in URLs or logs. Every Pages site of the account shares the origin `hussamaltalhi.github.io`, so nothing stored
   in the browser is assumed private to Algevia (`docs/cloud/AUTHENTICATION.md` §2).
4. **Exact CORS origin**, `Vary: Origin`, no credentials mode; CORS is not access control.
5. **CSP** gains exactly one origin in `connect-src`, validated as https, only when configured.
6. **Secrets** only through `wrangler secret put` or the git-ignored `.dev.vars`; never in Git, the frontend bundle,
   CI logs or PR CI. Deploy token is least-privilege ("Edit Cloudflare Workers" + D1 Edit, one account, no zones,
   short TTL) and lives only in the owner's release shell; no CI holds it. The filled `wrangler.deploy.jsonc` is
   git-ignored; the tracked template keeps `<PLACEHOLDER>`s (hygiene).
7. **Free plan only.** No payment method, no plan change, no paid add-on; quotas stop service, they never bill. The
   preflight refuses `limits`, `usage_model`, routes and product bindings; D1 quota errors become `503` with
   `Retry-After` until the 00:00 UTC reset.
8. **Corpus untouched.** The Worker never stores or serves exercises; it stores references (`algevia-d1`).
9. **Bounded requests**: 256 KB body (sign-in routes 4 KB), 50 mutations (D-59: each D1 statement and round trip costs Worker CPU — keep pushes set-based and the owner check inside the first batch), 64 KB per push and 8 large documents per page (D-89: each KB costs CPU; measure on staging, never in Node), prepared statements, no unauthenticated
   database writes (the callback writes only after GitHub confirmed the owner's id).
10. **R-002 stays separate**: D1 is never a backup destination for the legacy archive or private folders.
11. **GitHub tokens are never kept**: exchanged server-side, used once for `GET /user`, then revoked; no scope is
    requested; nothing from GitHub reaches the browser, logs or D1.
12. **No processing that the browser can do.** Search, recommendations, grading, puzzle generation and lesson content
    stay in the app; the Worker stores and returns the owner's records and nothing else. No external AI service.

### Prohibited

Creating Cloudflare resources, setting real secrets, deploying a Worker, enabling a Pages variable, buying a domain,
enabling paid features, adding analytics/telemetry, storing tokens in LocalStorage, logging request bodies, sharing
the deploy token with pull-request CI, uploading private folders or books, touching Siravio or any other project's
infrastructure, merging to `main` without the owner.

## Workflow

1. Read the CL task, the `docs/cloud` sections it changes and the decision log entries D-48…D-57.
2. Design the smallest change; if it needs a new endpoint, table, dependency, secret or origin, write it into the
   relevant `docs/cloud/*.md` first and note open owner decisions.
3. Implement with synthetic fixtures and a fake GitHub in tests; local D1 only (`wrangler dev`, Miniflare). Never use
   `--remote` or `"remote": true` without owner approval.
4. Add negative tests for every private route: no token, malformed token, expired, old epoch, revoked session,
   reused refresh token, wrong refresh token (no effect), non-owner, forged `Origin`, replayed hand-off code, oversized body.
5. Run the checks below, then `regression-gate`, then update docs (PROGRESS, DECISION_LOG, ROADMAP, docs/cloud).

## Validation

- `npm run check` in `cloud/worker` (typecheck, format, Vitest on local D1, hygiene, licences) and the full existing
  gate (`wtypecheck`, `wformat`, `wtest`, `whygiene`, `wlicenses` run for any `cloud/worker` change); `git status`
  clean afterwards.
- Default Pages-style build: CSP unchanged, `indexedDB.databases()` empty after a session, audit passes.
- Configured build: `connect-src` lists exactly the API origin; service worker does not cache API responses
  (`npx playwright test --config tests/cloud/cloud.config.ts`, then `AUDIT_DIST=dist-cloud
  ALGEVIA_API_ORIGIN=https://api.algevia.test node scripts/audit-public.ts`; gate check `ecloud`).
- Secret scan of the branch diff (`git diff main...HEAD`) for tokens, client secrets, owner ids, `.dev.vars`.
- Operations tasks (from `cloud/worker`): `node scripts/preflight.mjs --env <env>` on the filled deploy config; `npx vitest run
  test/backup.test.ts` (backup drill on isolated local databases); `node scripts/verify-worker.mjs <url>` after a
  deployment (read-only). Record commands and results.

## Output

Acceptance criteria of the CL task met and verified by tests that ran; negative auth tests present; docs updated with
facts labelled measured vs. estimated; no secret or personal identifier in the diff; nothing provisioned, deployed or changed in production
without the owner's explicit approval; owner told what changed, what was verified and what was not.

## Failure conditions

- A private route that answers without a verified owner token, or an error that reveals why sign-in failed.
- A credential in any browser storage, log, URL, test output or commit.
- A default build that differs because the cloud code exists (CSP, IndexedDB, network).
- A remote command, deployment, secret or `CLOUD_MODE` change without the owner's approval in this conversation.
- A feature that needs a paid plan, a card, or more than the measured daily budget.
- Simulated or local results reported as staging or production results.

## Examples

- **Right:** "Add an endpoint that lists my weak categories" → compute it in the browser from local results; no endpoint.
- **Right:** "Release the Worker change" → local checks, ask, staging with synthetic data, ask, production, smoke test
  with `verify-worker.mjs`, then the Pages release that needs it.
- **Wrong:** keeping a refresh token in IndexedDB so that a reload stays signed in (rejected in D-56).
- **Wrong:** `wrangler deploy` "to see whether it works".
