# GitHub OAuth App: setup, configuration, rotation and revocation (owner procedures)

Status: **Done 2026-12-10.** Two OAuth Apps are registered, both owned by the owner: "Algevia Staging" (D-58), and "Algevia personal" for production (D-61). The production app has homepage `https://hussamaltalhi.github.io/Algevia/` and the single callback `https://algevia-personal-api-production.algevia.workers.dev/v1/auth/github/callback`, with wildcard matching off, Device Flow off and no scopes. Its client secret was entered by the owner at a hidden prompt and never displayed. Original status: **CL-003 (2026-12-09), revised for CL-005 (two apps) and D-56 (memory-only sessions). Nothing below has been
done yet.** No OAuth App is registered, no Cloudflare resource
exists and no real credential is configured. These are the owner's manual steps for later phases; each provisioning or
deployment step needs explicit owner approval (CL-005). GitHub facts checked on 2026-12-09 against GitHub Docs
"Authorizing OAuth apps" and REST "OAuth authorizations" (API version 2026-03-10).

## 1. What the owner will need to do (in order)

CL-005 (2026-12-09) splits this into **two OAuth Apps**, one per environment, because GitHub allows one callback URL per
OAuth App and staging must never be able to sign in to production (the preflight refuses a shared client id). The full
release order is `CL-005_RELEASE_GUIDE.md`; this section is only the GitHub part.

| # | Step | Where |
|---|---|---|
| 1 | Find the owner's numeric GitHub id: open `https://api.github.com/users/<login>` → `"id"` (an integer that never changes; the login can). It becomes the secret `OWNER_GITHUB_ID` of both environments | browser |
| 2 | Deploy the staging Worker once with `CLOUD_MODE` `off` (release guide §5) to learn its address `https://algevia-personal-api-staging.<subdomain>.workers.dev`; production likewise gives `https://algevia-personal-api-production.<subdomain>.workers.dev` | owner's machine |
| 3 | Register **"Algevia personal (staging)"**: github.com → Settings → Developer settings → OAuth Apps → New OAuth App. Homepage `http://127.0.0.1:4174/` (staging serves a local build; GitHub accepts loopback URLs); **Authorization callback URL `https://<staging worker host>/v1/auth/github/callback`**; leave "Enable Device Flow" **off** | github.com |
| 4 | Register **"Algevia personal"** for production: homepage `https://hussamaltalhi.github.io/Algevia/`, callback `https://<production worker host>/v1/auth/github/callback`, Device Flow off | github.com |
| 5 | For each app, make sure **wildcard matching is off** for the callback URL (GitHub: apps created before 2026-08-03 have it on; "we recommend that you disable it") | github.com |
| 6 | For each app, "Generate a new client secret" and pipe it straight into its environment (step 7) — never into a file in the repository, an issue, a chat or CI logs. Copy the **Client ID** (public) into `wrangler.deploy.jsonc` → `env.<name>.vars.GITHUB_CLIENT_ID` | github.com |
| 7 | `npx wrangler secret put GITHUB_CLIENT_SECRET --config wrangler.deploy.jsonc --env staging` (Wrangler prompts; paste; nothing is echoed). Same with `--env production` and the production secret | owner's machine |
| 8 | (Optional, local real sign-in) a **third** OAuth App with callback `http://127.0.0.1:8787/v1/auth/github/callback` for `npm run dev`; its values go only into `cloud/worker/.dev.vars` (git-ignored) | github.com |
| 9 | Real-device check after production is on: sign in from the installed iPhone/iPad web app (the redirect may finish in Safari; CL-001 condition) | owner's device |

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
| `ACCESS_KEY` | `node scripts/new-key.mjs | npx wrangler secret put ACCESS_KEY --config wrangler.deploy.jsonc --env <env>` (redeploys) | every access token stops at once; open tabs refresh with their in-memory refresh token and continue |
| `STATE_KEY` | `node scripts/new-key.mjs | npx wrangler secret put STATE_KEY --config wrangler.deploy.jsonc --env <env>` | sign-ins in progress (≤ 10 minutes) fail with "state"; nothing else changes |
| GitHub client secret | GitHub → OAuth App → generate a new secret → `wrangler secret put GITHUB_CLIENT_SECRET` → delete the old secret on GitHub | sign-in keeps working; sessions are unaffected |
| `OWNER_GITHUB_ID` | `wrangler secret put OWNER_GITHUB_ID` (only if the owner moves to another GitHub account) | new sign-ins accept only the new account; revoke old sessions (§4) |

Rotate a secret immediately if it may have been exposed; rotate keys at least once a year.

## 4. Session revocation

- **One device:** Settings → Sign out (ends that session on the server), or from another signed-in device
  `DELETE /v1/sessions/{id}` (a later UI phase lists sessions; CL-003 shows the count).
- **Everything now:** `npx wrangler d1 execute algevia-personal --remote --config wrangler.deploy.jsonc --env production --command "UPDATE sessions SET revoked_at =
  unixepoch()*1000 WHERE revoked_at IS NULL"` (needs owner approval; `--remote` is never used in development) and
  rotate `ACCESS_KEY`.
- **Automatic (D-56):** a reused refresh token ends its session; closing or reloading the tab ends it on the device;
  refresh stops after 4 idle hours or 12 hours in total; a
  restore increments `meta.epoch`, which ends every access token at once.
- **Lost GitHub access:** GitHub account recovery; as a last resort `wrangler secret put OWNER_GITHUB_ID`.
- **Revoke the app's authorisation at GitHub:** github.com → Settings → Applications → Authorized OAuth Apps →
  revoke. Algevia keeps no GitHub token (each one is revoked right after the id check), so this only forces the
  consent page on the next sign-in.
