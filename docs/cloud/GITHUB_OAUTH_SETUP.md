# GitHub OAuth App: setup, configuration, rotation and revocation (owner procedures)

Status: **CL-003 (2026-12-09). Nothing below has been done yet.** No OAuth App is registered, no Cloudflare resource
exists and no real credential is configured. These are the owner's manual steps for later phases; each provisioning or
deployment step needs explicit owner approval (CL-005). GitHub facts checked on 2026-12-09 against GitHub Docs
"Authorizing OAuth apps" and REST "OAuth authorizations" (API version 2026-03-10).

## 1. What the owner will need to do (in order)

| # | Step | Where | When |
|---|---|---|---|
| 1 | Find the owner's numeric GitHub id: `https://api.github.com/users/<login>` → `"id"` (an integer that never changes; the login can) | browser | any time |
| 2 | Decide the Worker's address (`https://algevia-personal-api.<account>.workers.dev`, no custom domain) | Cloudflare account (CL-005) | before step 3 |
| 3 | Register a **GitHub OAuth App** (Settings → Developer settings → OAuth Apps → New): name "Algevia (personal)", homepage `https://hussamaltalhi.github.io/Algevia/`, **callback URL `https://<worker host>/v1/auth/github/callback`**; leave "Enable Device Flow" off | github.com | CL-005 |
| 4 | In the app's settings, make sure **wildcard matching is off** for the callback URL (GitHub: apps created before 2026-08-03 have it on; "If your app does not need wildcard matching, we recommend that you disable it") | github.com | with step 3 |
| 5 | Generate a client secret; copy it once into step 7 — never into a file in the repository, an issue, a chat or CI logs | github.com | with step 3 |
| 6 | (Optional, local real sign-in test) a **second** OAuth App with callback `http://127.0.0.1:8787/v1/auth/github/callback` for `npm run dev`; its values go only into `cloud/worker/.dev.vars` (git-ignored) | github.com | CL-003 follow-up / CL-005 |
| 7 | Set the Worker secrets (each prompts for the value; nothing is echoed): `npx wrangler secret put GITHUB_CLIENT_SECRET`, `… OWNER_GITHUB_ID`, `… STATE_KEY`, `… ACCESS_KEY` (keys: 32 random bytes, base64, different — `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`) | owner's machine | CL-005 |
| 8 | Set the public vars in the deployment configuration: `GITHUB_CLIENT_ID` (public), `APP_ORIGIN`, `APP_URL`, `CLOUD_MODE` | CL-005 configuration | CL-005 |
| 9 | Build the Pages site with `ALGEVIA_API_ORIGIN=https://<worker host>` (adds exactly that origin to the CSP `connect-src`; the audit checks it) | CI (CL-005) | CL-005 |
| 10 | Real-device check: sign in from the installed iPhone/iPad web app (the redirect may finish in Safari; CL-001 condition) | owner's device | after step 9 |

The OAuth App requests **no scope**: the public profile, which contains the numeric id, needs none. GitHub shows the
owner a consent page once. `allow_signup=false` hides GitHub's sign-up offer.

## 2. Configuration reference

| Name | Kind | Example / format | Used for |
|---|---|---|---|
| `APP_ORIGIN` | public var | `https://hussamaltalhi.github.io` | CORS (exact origin) |
| `APP_URL` | public var | `https://hussamaltalhi.github.io/Algevia/` | where sign-in returns (must be under `APP_ORIGIN`, end in `/`) |
| `CLOUD_MODE` | public var | `off` (default) · `read-only` · `on` | `off`: everything but `/v1/health` answers 503 |
| `GITHUB_CLIENT_ID` | public var | from step 3 | authorize URL, token exchange |
| `GITHUB_CLIENT_SECRET` | **secret** | from step 5 | token exchange, token revocation |
| `OWNER_GITHUB_ID` | **secret** | digits from step 1 | the only account allowed |
| `STATE_KEY` | **secret** | 32 random bytes, base64 | AES-GCM sign-in cookie |
| `ACCESS_KEY` | **secret** | 32 random bytes, base64, ≠ `STATE_KEY` | access-token HMAC |
| `ALGEVIA_API_ORIGIN` | build variable (frontend) | `https://<worker host>` | enables the Settings card and the CSP origin |

With `CLOUD_MODE` `on` or `read-only`, a missing or malformed value makes the Worker answer **503 everywhere**
(fails closed). Locally, `npm run dev` creates `cloud/worker/.dev.vars` with fresh random keys and synthetic GitHub
values (`scripts/dev-vars.mjs`); `.dev.vars.example` documents the format.

## 3. Rotation

| What | How | Effect |
|---|---|---|
| `ACCESS_KEY` | `wrangler secret put ACCESS_KEY` (redeploys) | every access token stops at once; browsers refresh with their signed refresh token and continue |
| `STATE_KEY` | `wrangler secret put STATE_KEY` | sign-ins in progress (≤ 10 minutes) fail with "state"; nothing else changes |
| GitHub client secret | GitHub → OAuth App → generate a new secret → `wrangler secret put GITHUB_CLIENT_SECRET` → delete the old secret on GitHub | sign-in keeps working; sessions are unaffected |
| `OWNER_GITHUB_ID` | `wrangler secret put OWNER_GITHUB_ID` (only if the owner moves to another GitHub account) | new sign-ins accept only the new account; revoke old sessions (§4) |

Rotate a secret immediately if it may have been exposed; rotate keys at least once a year.

## 4. Session revocation

- **One device:** Settings → Sign out (ends that session on the server), or from another signed-in device
  `DELETE /v1/sessions/{id}` (a later UI phase lists sessions; CL-003 shows the count).
- **Everything now:** `npx wrangler d1 execute algevia-personal --remote --command "UPDATE sessions SET revoked_at =
  unixepoch()*1000 WHERE revoked_at IS NULL"` (needs owner approval; `--remote` is never used in development) and
  rotate `ACCESS_KEY`.
- **Automatic:** a reused refresh token ends its session; refresh stops after 30 idle days or 90 days in total; a
  restore increments `meta.epoch`, which ends every access token at once.
- **Lost GitHub access:** GitHub account recovery; as a last resort `wrangler secret put OWNER_GITHUB_ID`.
- **Revoke the app's authorisation at GitHub:** github.com → Settings → Applications → Authorized OAuth Apps →
  revoke. Algevia keeps no GitHub token (each one is revoked right after the id check), so this only forces the
  consent page on the next sign-in.
