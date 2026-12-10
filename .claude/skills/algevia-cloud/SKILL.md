---
name: algevia-cloud
description: >-
  Guards the optional, single-owner Cloudflare layer approved by owner decision O-09: the Worker API (cloud/worker,
  TypeScript, /v1), its trust boundaries, GitHub-OAuth owner sign-in and bearer sessions, CORS/CSP for the GitHub Pages
  origin, secrets, free-tier limits, monitoring, backups, restore and cloud-disable. Use for any change under
  cloud/worker or app/frontend/src/cloud, for sign-in, session, API-origin or CSP connect-src changes, for Cloudflare
  account, Wrangler, deployment or cost questions, and whenever someone proposes a backend feature, a new endpoint,
  storing data in the cloud, or provisioning anything.
---

# Algevia cloud (Worker API, owner sign-in, operations)

## Purpose

Keep the cloud track private, optional, free and reversible. The design of record is `docs/cloud/ARCHITECTURE.md`,
`docs/cloud/AUTHENTICATION.md`, `docs/cloud/API_DESIGN.md`, `docs/cloud/SECURITY_AND_PRIVACY.md`,
`docs/cloud/BACKUP_AND_RESTORE.md` and `docs/cloud/COST_AND_CAPACITY.md`; task order and gates are in
`docs/cloud/IMPLEMENTATION_PLAN.md` and the O-09 section of `docs/ROADMAP.md`. The owner's manual OAuth App, secret,
rotation and revocation steps are in `docs/cloud/GITHUB_OAUTH_SETUP.md`.

Implemented (local only, nothing provisioned): CL-002 foundation, CL-003 sign-in and CL-004 sync (`src/sync.ts`,
`src/entities.ts`, migration `0003_personal_core.sql`, `test/sync.test.ts`; browser side under `algevia-sync`). Worker: `cloud/worker/src/signin.ts`
(start, callback, hand-off → session, refresh, logout, sessions), `auth.ts` (access tokens, `requireOwner`),
`github.ts` (OAuth calls, token revocation), `crypto.ts`, `config.ts` (fails closed), migration `0002_auth.sql`;
tests `test/auth.test.ts` with `test/fake-github.ts`. Browser: `app/frontend/src/cloud/config.ts` and `session.ts`,
Settings card `app/frontend/src/ui/pages/CloudSection.tsx`, CSP in `app/frontend/vite.config.ts` (`apiOrigin()`), audit checks in
`app/frontend/scripts/audit-public.ts`, E2E `app/frontend/tests/cloud/` (gate check `ecloud`: sign-in against a mocked Worker, sync against the real Worker on
an in-memory local D1 — `app/frontend/tests/cloud/real-worker.ts` — both on the reserved `https://api.algevia.test`; GitHub is
faked and any request to the real one fails the test).

## Activation

Changes to the Worker package (`cloud/worker`), the frontend cloud module (`app/frontend/src/cloud/`), the
`ALGEVIA_API_ORIGIN` build variable or CSP in `app/frontend/vite.config.ts`, deploy workflows for the Worker, or any
request involving Cloudflare, sign-in, sessions, quotas, backups of personal data or "add a server endpoint".
Schema/SQL work also uses `algevia-d1`; IndexedDB and sync work also uses `algevia-sync`.

## Required inputs

The CL task id and its acceptance criteria (`docs/ROADMAP.md`); the current `docs/cloud/*.md` sections it touches;
for operations, explicit owner approval in chat for each provisioning, secret or deployment step.

## Mandatory constraints

1. **Optional and default off.** No build without `ALGEVIA_API_ORIGIN` may reach the network beyond its own origin;
   anonymous offline practice never loads the cloud module. Existing E2E must pass with the API unreachable.
2. **Single owner, no registration.** Owner = GitHub numeric id held in the Worker secret `OWNER_GITHUB_ID`; every
   private route verifies the 15-minute access token (HMAC, then the session row and `meta.epoch` in one read batch —
   D-54) before any other work; refresh needs the
   rotating refresh token **and** a signature from the session's non-extractable key; a reused refresh token revokes
   the session; no route bypasses this; no admin/debug route.
3. **No cookies for API calls.** Bearer header only; the sign-in cookie exists only on the Worker's own site during
   top-level navigation (`docs/cloud/AUTHENTICATION.md` §4). Tokens never in URLs, LocalStorage or logs; the access
   token only in memory. Every Pages site of the account shares the origin `hussamaltalhi.github.io`, so nothing stored
   in the browser is assumed private to Algevia (`docs/cloud/AUTHENTICATION.md` §2).
4. **Exact CORS origin**, `Vary: Origin`, no credentials mode; CORS is not access control.
5. **CSP** gains exactly one origin in `connect-src`, validated as https, only when configured.
6. **Secrets** only through `wrangler secret put` or the git-ignored `.dev.vars`; never in Git, the frontend bundle,
   CI logs or PR CI. Deploy token is least-privilege and lives in a protected GitHub environment.
7. **Free plan only.** No payment method, no plan change, no paid add-on; quotas stop service, they never bill.
8. **Corpus untouched.** The Worker never stores or serves exercises; it stores references (`algevia-d1`).
9. **Bounded requests**: 256 KB body (sign-in routes 4 KB), 100 mutations, prepared statements, no unauthenticated
   database writes (the callback writes only after GitHub confirmed the owner's id).
11. **GitHub tokens are never kept**: exchanged server-side, used once for `GET /user`, then revoked; no scope is
    requested; nothing from GitHub reaches the browser, logs or D1.
10. **R-002 stays separate**: D1 is never a backup destination for the legacy archive or private folders.

## Workflow

1. Read the CL task, the `docs/cloud` sections it changes and the decision log entries D-48…D-54.
2. Design the smallest change; if it needs a new endpoint, table, dependency, secret or origin, write it into the
   relevant `docs/cloud/*.md` first and note open owner decisions.
3. Implement with synthetic fixtures and a fake GitHub in tests; local D1 only (`wrangler dev`, Miniflare). Never use
   `--remote` or `"remote": true` without owner approval.
4. Add negative tests for every private route: no token, malformed token, expired, old epoch, revoked session,
   reused refresh token, unsigned refresh, non-owner, forged `Origin`, replayed hand-off code, oversized body.
5. Run the checks below, then `regression-gate`, then update docs (PROGRESS, DECISION_LOG, ROADMAP, docs/cloud).

## Verification

- `npm run check` in `cloud/worker` (typecheck, format, Vitest on local D1, hygiene, licences) and the full existing
  gate (`wtypecheck`, `wformat`, `wtest`, `whygiene`, `wlicenses` run for any `cloud/worker` change); `git status`
  clean afterwards.
- Default Pages-style build: CSP unchanged, `indexedDB.databases()` empty after a session, audit passes.
- Configured build: `connect-src` lists exactly the API origin; service worker does not cache API responses
  (`npx playwright test --config tests/cloud/cloud.config.ts`, then `AUDIT_DIST=dist-cloud
  ALGEVIA_API_ORIGIN=https://api.algevia.test node scripts/audit-public.ts`; gate check `ecloud`).
- Secret scan of the branch diff (`git diff main...HEAD`) for tokens, client secrets, owner ids, `.dev.vars`.
- Operations tasks: export/restore/disable drills on a local database, recorded with commands and results.

## Definition of Done

Acceptance criteria of the CL task met and verified by tests that ran; negative auth tests present; docs updated with
facts labelled measured vs. estimated; no secret or personal identifier in the diff; nothing provisioned or deployed
without the owner's explicit approval; owner told what changed, what was verified and what was not.

## Prohibited

Creating Cloudflare resources, setting real secrets, deploying a Worker, enabling a Pages variable, buying a domain,
enabling paid features, adding analytics/telemetry, storing tokens in LocalStorage, logging request bodies, sharing
the deploy token with pull-request CI, uploading private folders or books, touching Siravio or any other project's
infrastructure, merging to `main` without the owner.

## Depends on

`algevia-d1` (schema, migrations, SQL), `algevia-sync` (browser side), `offline-architecture` (the static app stays
offline-first), `regression-gate` (before every commit), `algevia-ux` (any UI string or settings screen), `pages-release`
(owner-only Pages release).
