# Single-owner authentication

Status: **implemented locally in CL-003 (2026-12-09; owner chose GitHub OAuth, D-54).** Worker: `cloud/worker/src/signin.ts`,
`auth.ts`, `github.ts`, migration `0002_auth.sql`; browser: `app/frontend/src/cloud/` and the Settings card. Tested
with a fake GitHub and a mocked Worker only. **No OAuth App is registered and no real credential exists**; the owner's
manual steps are in `GITHUB_OAUTH_SETUP.md`. Differences from the CL-001 design are marked "CL-003".

## 1. Requirements (from O-09 and the CL-001 brief)

Only the owner can read or write private data; no registration; no bypass by calling the API directly; identity is
verified on the server; no personal e-mail address, owner id or credential in the public repository; no long-lived
token in frontend code; short-lived credentials that expire, can be revoked and recovered (roadmap CL-003); anonymous
offline practice stays separate from signed-in features.

## 2. Two facts that decide the design

**Two different sites.** The frontend is on `hussamaltalhi.github.io`, the API on `<worker>.<account>.workers.dev`.
Both `github.io` and `workers.dev` are entries in the Public Suffix List (version 2026-12-07, verified 2026-12-09), so
each owner subdomain is its own *site*:
- A cookie set by the Worker is a **third-party cookie** when the GitHub Pages page calls the API. Safari and Firefox
  block or partition such cookies by default; Chrome currently does not by default but does in Incognito (MDN,
  "Third-party cookies", modified 2026-06-15). Cookie sessions would fail on iPhone/iPad and in Firefox.
- **Consequence:** API calls carry a bearer token in the `Authorization` header, never cookies. Browsers send it only
  when the app adds it, so cross-site request forgery does not apply to the API.

**One shared origin for all of the owner's Pages sites.** Every GitHub Pages project of the account is served from
the same origin `https://hussamaltalhi.github.io` (paths differ, the origin does not). On 2026-12-09 the account had
two public repositories with Pages: `Algevia` and `first`. Any page on that origin can read Algevia's IndexedDB,
LocalStorage and sessionStorage. A design that says "only the cloud module can read the token" would be false. The
design below therefore assumes another same-origin page may read stored data, and keeps stolen data from being useful
elsewhere (§5).

## 3. Options compared

| Option | Works with Pages + workers.dev? | Complexity | Security | Recovery | Verdict |
|---|---|---|---|---|---|
| **GitHub OAuth App** (web flow with PKCE, code exchanged by the Worker) | Yes — sign-in is top-level navigation; API calls use bearer tokens | Low: a few endpoints, `fetch` + WebCrypto, no dependency | Owner's GitHub account (2FA) + server-side id check; PKCE "Must be `S256`", `state` "Strongly recommended" (GitHub docs, verified 2026-12-09) | GitHub's own account recovery | **Recommended** |
| Google OpenID Connect (code flow, ID token checked against Google's keys) | Yes, same shape | Low–medium: key fetch + RS256 check, Google Cloud project and consent screen | Strong (`sub` "unique among all Google Accounts and never reused") | Google account recovery | Fallback if the owner prefers Google |
| Cloudflare Zero Trust Access | **No, not in this layout.** Self-hosted Access apps need a domain that belongs to "an active zone in your Cloudflare account" (no domain is purchased); Access sessions are `CF_Authorization` cookies, so cross-site `fetch` needs third-party cookies; preflighted CORS requests to an Access-protected host "will return a `403`" unless OPTIONS is bypassed (Cloudflare docs, verified 2026-12-09) | Medium | Strong at the edge | Access identity provider | Rejected; reconsider only if the frontend moves to a Cloudflare-hosted domain |
| Passkeys / WebAuthn | Yes — ceremony on the frontend origin, verification on the Worker | Medium–high: CBOR/COSE parsing, enrolment bootstrap | Phishing-resistant | ≥ 2 passkeys + recovery code; RP ID `hussamaltalhi.github.io` is shared with every Pages site of the account | Deferred: possible later second factor |
| Static shared secret typed into the app | Yes | Lowest | Weak; long-lived | Manual | Rejected (brief forbids long-lived tokens in the frontend) |
| Magic link by e-mail | Yes | Needs an e-mail sending service | Medium | E-mail | Rejected (extra service) |

**Why GitHub:** the owner already relies on GitHub; an OAuth App is free and needs no consent-screen review. Its user
id is an integer (`GET /user` returns `id`, "integer, format: int64"), which GitHub's Users API calls the "durable user
ID", unlike the login, "which can change over time". No scope is requested: the public profile, which contains the id,
needs none (GitHub "Scopes for OAuth apps", verified 2026-12-09).

## 4. Sign-in flow

```mermaid
sequenceDiagram
  autonumber
  participant A as App (github.io)
  participant W as Worker (workers.dev)
  participant G as GitHub
  A->>A: verifier v (random 32 B) in sessionStorage; c = base64url(SHA-256(v)); ECDSA P-256 key pair (private key non-extractable)
  A->>W: top-level navigation GET /v1/auth/github/start?c=<c>
  W->>W: PKCE verifier p, nonce n; cookie __Host-oauth = AES-GCM(p, n, c, exp 10 min) (HttpOnly, Secure, SameSite=Lax)
  W->>G: 302 authorize?client_id&redirect_uri&state=n&code_challenge=S256(p) (no scope)
  G->>W: GET /v1/auth/github/callback?code&state (top-level; cookie sent: first-party, Lax)
  W->>W: decrypt cookie, state == n, not expired; clear cookie
  W->>G: POST access_token (client_secret, code, code_verifier=p); GET /user → id; discard GitHub token
  alt id != OWNER_GITHUB_ID
    W-->>A: 302 to app #/settings?cloud_error=not_owner (nothing written)
  else owner
    W->>W: one-time code k (120 s); store SHA-256(k), c and SHA-256(n) (UNIQUE) in login_handoffs
    W-->>A: 302 to app #/settings?login=k (fragment: not sent to servers or in Referer; the app removes it at once)
    A->>W: POST /v1/auth/session {code: k, verifier: v, label, public_key}
    W->>W: SHA-256(v) == c, unused, unexpired → session row (id, refresh hash, public key)
    W-->>A: {session_id, access_token (15 min), refresh_token, expiries}
  end
```

Properties:
- **No database write before the owner is proven.** `start` writes only a cookie on the Worker's own site; a
  non-owner callback writes nothing; `login_handoffs` is written only after the GitHub id matched. Garbage traffic
  cannot consume D1's 100,000 daily row writes.
- **Login CSRF / code injection:** GitHub's `state` is bound to the Worker cookie; the hand-off code is bound to the
  browser that started sign-in (`c` vs `v`), lives 120 s and works once.
- **The only cookie** is the short-lived `__Host-oauth` cookie during top-level navigation to `workers.dev`, a
  first-party context, so third-party-cookie blocking does not affect it.
- **GitHub's token** is used once for `/user` and then **revoked** with `DELETE /applications/{client_id}/token`
  (CL-003; never stored, logged or sent to the browser). Unaffected by GitHub requiring expiring user tokens for apps
  registered from 2027-01-05: a refresh token GitHub may add is discarded and needs the client secret anyway.
- **State replay (CL-003):** the sealed cookie is cleared after one use, GitHub's code is single-use, and
  `login_handoffs.state_hash` is UNIQUE, so even a second code for the same state cannot create a second hand-off.
- **Errors return to the app** as `#/settings?cloud_error=<not_owner|denied|state|provider>`; the Settings card shows a
  message in Arabic or English. A forged `#/settings?login=…` link fails without this tab's verifier and key.
- **Installed iOS/iPadOS web app:** the redirect may finish in Safari instead of the installed window. Testing this
  needs a registered OAuth App and a deployed Worker, so it moved from CL-003 to CL-005 (real device). If it fails, a
  possible fallback is showing the hand-off code for copy-paste (it would still require the matching verifier and key);
  not implemented. Not yet verified.

## 5. Tokens and sessions

| Item | Rule |
|---|---|
| Access token | 15 minutes; `a1.<session id>.<expiry>.<epoch>.<HMAC-SHA-256>` (key `ACCESS_KEY`); kept **in memory only** (never written to storage); sent as `Authorization: Bearer`. **CL-003:** the HMAC and expiry are checked first without D1 (a forged token never reaches the database), then one read batch confirms the session is live and the epoch current — so sign-out, revocation and a restore take effect at once (D-54; ≈ 2 rows read per private request) |
| Refresh token | 32 random bytes; D1 stores only its SHA-256; kept in IndexedDB; **rotated on every use**; presenting an old (already rotated) token revokes the session (theft signal) |
| Proof of possession | `POST /v1/auth/refresh` must be signed with the session's private key (ECDSA P-256, generated non-extractable by WebCrypto; the public key is stored in `sessions.key_jwk`), over `POST
/v1/auth/refresh
<session id>
<timestamp>
<refresh token>` with the timestamp within ±5 min. A copied refresh token is useless on another computer; a request without a valid signature changes nothing (not even a revocation) |
| Several tabs (CL-003) | Refreshes are serialised with the Web Locks API (`algevia-cloud-refresh`); inside the lock the tab re-reads the stored token, so a token is never presented twice. Two requests with one token are treated as theft by the server (one succeeds, then the session ends) |
| Lifetime | Refresh: idle 30 days, absolute 90 days, then sign in again |
| Revocation | Sign out, or revoke a listed session (`GET/DELETE /v1/sessions`): refresh **and** access tokens stop at once (CL-003 session check). Emergency "revoke everything now": rotate the `ACCESS_KEY` secret (`wrangler secret put` redeploys the Worker) and revoke all sessions |
| Offline expiry | Practice and local history continue; the outbox keeps growing; sync resumes after refresh or a new sign-in (`OFFLINE_SYNC.md` §6). **CL-004:** the sync card then says "Sign in to sync" with the number of saved changes; nothing local is deleted |
| Sign out (CL-004) | Revokes the session on the server and deletes this device's `auth` entries; favourites, settings and the sync queue stay on the device and sync is **paused** (nothing is queued or sent). Resuming after the next sign-in shows the preview again and needs consent. Full table: `OFFLINE_SYNC.md` §13 |
| Recovery | Lost device: revoke its session from another signed-in browser or via `wrangler d1 execute` on the owner's machine. Lost GitHub access: GitHub account recovery; as a last resort update `OWNER_GITHUB_ID` with `wrangler secret put` |

**Residual risk (accepted, owner condition):** a script running on any page of `hussamaltalhi.github.io` while the owner
visits it could read local records and use the stored key *inside that browser*; it cannot take a working credential
elsewhere, and a reused refresh token revokes the session. Keep the account's other Pages sites free of third-party
scripts. Moving Algevia to its own origin would remove this risk but changes the public URL, which the brief keeps.

## 6. Worker configuration

| Name | Kind | Value source |
|---|---|---|
| `APP_ORIGIN` | var (public) | `https://hussamaltalhi.github.io` |
| `APP_URL` | var (public) | `https://hussamaltalhi.github.io/Algevia/` |
| `GITHUB_CLIENT_ID` | var (public) | GitHub OAuth App |
| `GITHUB_CLIENT_SECRET` | **secret** | GitHub OAuth App |
| `OWNER_GITHUB_ID` | **secret** (not sensitive, kept out of the public repository as the brief requires) | owner's numeric GitHub id |
| `STATE_KEY` | **secret** | 32 random bytes for the AES-GCM sign-in cookie |
| `ACCESS_KEY` | **secret** | 32 random bytes for access-token HMAC |

Secrets are set with `npx wrangler secret put <KEY>` (values are "hidden in Wrangler and the dashboard") and for local
development in `cloud/worker/.dev.vars`, which "should not be committed" — `.dev.vars*` and `.env*` are added to
`.gitignore` in CL-002 (Cloudflare "Secrets", verified 2026-12-09). Tests use a fake GitHub, never real credentials.
With `CLOUD_MODE` `on` or `read-only`, a missing or malformed value (wrong format, keys not 32 bytes or equal,
`APP_URL` not under `APP_ORIGIN`) makes every route answer `503` (CL-003, `cloud/worker/src/config.ts`). Setup,
rotation and revocation procedures: `GITHUB_OAUTH_SETUP.md`.

## 7. Separation from anonymous use

Anonymous practice: no cloud module, no IndexedDB, no request to the Worker. Local history without sign-in: IndexedDB
only, no network. **CL-004:** nothing anonymous enters the account by itself: favourites and settings are queued only
after the signed-in owner reviews the preview and ticks the consent box, and sync stays bound to the build's API origin. Signed-in sync: the only path that sends data. Every private route returns `401` without a valid
access token (unknown, expired, wrong signature, old epoch, revoked or expired session); sign-in by another GitHub
account redirects to the app with `cloud_error=not_owner` and writes nothing.
There is no admin or debug route that skips the check.
