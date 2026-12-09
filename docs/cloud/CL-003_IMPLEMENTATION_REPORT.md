# CL-003 implementation report — single-owner authentication (GitHub OAuth)

Date: 2026-12-09 · Branch `cl-003-owner-signin` (stacked on CL-002 `6208e45`, CL-001 `fca51c6`) · Decision D-54 ·
Results: `docs/PROGRESS.md` (CL-003 entry). **Local implementation only: no OAuth App registered, nothing provisioned
or deployed, no real credential exists.**

## 1. Verdict

CL-003 is implemented and tested locally against a fake GitHub (Worker tests) and a strict mock Worker (browser
E2E). It is ready for owner review. It is **not** production-ready until the CL-005 conditions in §6 are met.

CL-002 closure (before this work): the Edge 158 failure of the R-017 E2E test was classified as an intermittent
test-environment failure, not a regression (identical `dist/` to `main`, CI green, 51/51 locally afterwards). During
the CL-003 gate the same test timed out again while Windows was in Modern Standby (15:29–17:17); with the machine
kept awake the suite passed 51/51. Sleep or heavy load during the run is the most likely cause of both failures.

## 2. Architecture

| Step | Where | What |
|---|---|---|
| 1 | browser | new non-extractable ECDSA P-256 key pair (IndexedDB `pending`), PKCE verifier (sessionStorage), navigate to `GET /v1/auth/github/start?c=S256(verifier)` |
| 2 | Worker | seal `{state, nonce, c, exp}` in a 10-minute `__Host-oauth` cookie (AES-GCM, `STATE_KEY`); 302 to GitHub with its own PKCE, no scope, `allow_signup=false` |
| 3 | Worker callback | open + clear the cookie; constant-time state check; exchange code server-side; `GET /user`; **revoke GitHub's token**; compare numeric id with `OWNER_GITHUB_ID` |
| 4 | Worker | owner only: one-time code (120 s, hashed, `state_hash` UNIQUE) → `APP_URL#/settings?login=k`; otherwise `#/settings?cloud_error=not_owner\|denied\|state\|provider`, nothing written |
| 5 | browser | same tab only (verifier present, cloud on): `POST /v1/auth/session {code, verifier, label, public_key}` → session id, refresh token (IndexedDB), access token (memory) |

## 3. Sessions

Access token `a1.<session>.<expiry>.<epoch>.<HMAC-SHA-256>`, 15 minutes, memory only, sent as a bearer header with
`credentials: 'omit'`. Every private request: HMAC and expiry first (no D1), then one batch reading the session row
and `meta.epoch` — sign-out, revocation and restore act immediately. Refresh: rotating 256-bit token plus an ECDSA
signature over `POST\n/v1/auth/refresh\n<session>\n<timestamp>\n<token>` (±5 min); reuse or a lost race ends the
session; an invalid signature changes nothing; 30 days idle, 90 days absolute. Tabs serialise refreshes with Web
Locks. Logout and `DELETE /v1/sessions/{id}` revoke at once. Turning cloud off deletes the IndexedDB database.

## 4. Security controls

Default deny on every private route; client identity claims (headers such as `X-GitHub-Id`, `X-Forwarded-User`)
ignored; exact-origin CORS without credentials; CSRF: no cookie authenticates an API call, the only cookie is
`__Host-`, `HttpOnly`, `SameSite=Lax`, one use, path-bound to the Worker; no token in URLs except the one-time code in
the fragment (removed from the address bar and history at once); GitHub tokens never stored, logged or sent to the
browser; secrets only from Worker secrets (`.dev.vars` locally, git-ignored, synthetic); configuration fails closed
(503); bodies ≤ 4 KB; no registration, user table, password or admin route. Default Pages build: no cloud code, CSP
unchanged (enforced by `scripts/audit-public.ts`).

## 5. Tests that ran

Worker 69/69 (auth 27); cloud E2E 12/12 ×3; unit 310/310; full gate PASS apart from the standby-interrupted E2E,
re-run 51/51. Corpus: `public/data` tree `9558ff9` = `main`; SymPy 51,000/51,000; steps 406,094/0. Details:
`docs/PROGRESS.md`. Dependencies: none added (WebCrypto, IndexedDB, Web Locks are platform APIs).

## 6. Remaining conditions and risks

1. **Real GitHub and Worker (CL-005):** no OAuth App exists; the flow is verified only against fakes that follow
   GitHub's documented contract. First real sign-in must be tested on a deployed Worker before enabling anything.
2. **iPhone/iPad installed web app:** the redirect may complete in Safari instead of the installed app, so the code
   would reach a tab without the verifier and fail safely ("state"). Needs a real-device check; fallback not built.
3. **Third-party cookie rules:** the sign-in cookie is first-party to the Worker during top-level navigation, which
   current browsers allow; to be confirmed in CL-005 with the real hosts.
4. **Rate limiting** of sign-in and refresh is designed but not implemented (the Free plan's request quota caps
   abuse; a per-session throttle is planned).
5. **Shared origin:** every Pages site of the account shares `hussamaltalhi.github.io`, so script on another of the
   owner's Pages sites runs in the same origin and could use the stored session (the key is non-extractable, so it
   cannot be copied to another device, but it can be used from that origin). Mitigation: publish no untrusted code on
   that account; a custom domain for Algevia would remove the risk (AUTHENTICATION.md §2, D-52).
6. **Pre-existing, unrelated:** Settings offline-datasets list overflows 25 px in Arabic at 360 px.

## 7. Owner's manual steps later

All in `docs/cloud/GITHUB_OAUTH_SETUP.md`, each with explicit approval in CL-005: find the numeric GitHub id;
register the OAuth App (callback `https://<worker>/v1/auth/github/callback`, wildcard matching off, no scope);
`wrangler secret put` `GITHUB_CLIENT_SECRET`, `OWNER_GITHUB_ID`, `STATE_KEY`, `ACCESS_KEY`; set the public vars; build
Pages with `ALGEVIA_API_ORIGIN`; real-device check. Rotation and emergency revocation are in §3–§4 of that file.

## 8. Not done (restrictions)

No pull request merged, no push to `main`, no deployment, no Cloudflare resource, no OAuth App, no real credential,
no paid service, no corpus change, CL-004 not started.
