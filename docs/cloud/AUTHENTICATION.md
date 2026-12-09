# Single-owner authentication

Status: **design (CL-001). No identity provider has been registered and no sign-in code exists.** Implementation is
CL-003.

## 1. Requirements (from O-09 and the CL-001 brief)

Only the owner can read or write private data; no registration; no bypass by calling the API directly; identity is
verified on the server; no personal e-mail address, owner id or credential in the public repository; no long-lived
token in frontend code; sessions expire, can be revoked and recovered; anonymous offline practice stays separate from
signed-in features.

## 2. The constraint that decides the design: two different sites

The frontend is on `hussamaltalhi.github.io`, the API on `<worker>.<account>.workers.dev`. Both `github.io` and
`workers.dev` are entries in the Public Suffix List (PSL, version 2026-12-07, verified 2026-12-09), so each owner
subdomain is its **own site**:

- A cookie set by the Worker is a **third-party cookie** whenever the GitHub Pages page calls the API. Safari and Firefox
  block or partition such cookies by default; Chrome currently does not by default, but blocks them in Incognito
  (MDN, "Third-party cookies", last modified 2026-06-15). A cookie session would therefore fail on iPhone/iPad and
  in Firefox.
- A passkey registered on the frontend has RP ID `hussamaltalhi.github.io` (WebAuthn L3: the RP ID defaults to the
  caller's effective domain; it may not be a public suffix like `github.io`).
- **Consequence:** the API uses a **bearer token in the `Authorization` header**, not cookies. Browsers send it only
  when the app's code adds it, so cross-site request forgery does not apply to the API, and no third-party cookie is
  needed anywhere in normal use.

## 3. Options compared

| Option | Works with Pages + workers.dev? | Complexity | Security | Recovery | Verdict |
|---|---|---|---|---|---|
| **GitHub OAuth App** (web flow with PKCE, code exchanged by the Worker) | Yes — sign-in is top-level navigation; the session is a bearer token | Low: ~2 endpoints, `fetch` + WebCrypto only, no dependency | Owner's GitHub account (2FA) + server-side id check; PKCE `S256` supported, `state` "strongly recommended" (GitHub docs, verified 2026-12-09) | Through GitHub's own account recovery | **Recommended** |
| Google OpenID Connect (code flow, ID token verified with Google's JWKS) | Yes, same shape | Low–medium: JWKS fetch + RS256 verify, Google Cloud project and consent screen | Strong (`sub` "unique … and never reused", Google docs) | Google account recovery | Good fallback if the owner prefers Google |
| Cloudflare Zero Trust Access | **No, not in this layout.** Self-hosted Access apps need "an active zone in your Cloudflare account" (no domain is purchased); Access sessions are `CF_Authorization` cookies, so cross-site `fetch` needs third-party cookies; preflighted CORS requests to an Access-protected host get `403` unless OPTIONS is bypassed (Cloudflare docs, verified 2026-12-09) | Medium | Strong at the edge | Access identity provider | Rejected; reconsider only if the frontend moves to a Cloudflare-hosted domain |
| Passkeys / WebAuthn (Worker verifies assertions) | Yes — ceremony runs on the frontend origin, verification on the Worker | Medium–high: CBOR/COSE parsing (a library such as SimpleWebAuthn, or custom code), enrolment bootstrap, more tests | Phishing-resistant | Needs ≥ 2 passkeys + a recovery code; RP ID ties passkeys to `hussamaltalhi.github.io` (a renamed GitHub account would orphan them) | Deferred: possible later second factor, not the first sign-in |
| Static shared secret / API key typed into the app | Yes | Lowest | Weak (no expiry unless built, phishing, stays in storage) | Manual | Rejected (brief forbids long-lived tokens in the frontend) |
| Magic link by e-mail | Yes | Needs an e-mail sending service (paid or third-party account) | Medium | E-mail | Rejected (extra service) |

**Why GitHub:** the owner already relies on GitHub for the repository and deployments; an OAuth App is free, takes
minutes to register, needs no consent-screen review, and its user id is an integer (`GET /user` returns `id`, "integer, format:
int64"), which GitHub's Users API calls the "durable user ID", unlike the login, "which can change over time". No scope is requested — the public profile, which
contains the id, needs none (GitHub "Scopes for OAuth apps", verified 2026-12-09).

## 4. Recommended flow

```mermaid
sequenceDiagram
  autonumber
  participant A as App (github.io)
  participant W as Worker (workers.dev)
  participant G as GitHub
  A->>A: create verifier v (random 32 B), keep in sessionStorage; c = base64url(SHA-256(v))
  A->>W: top-level navigation GET /v1/auth/github/start?c=<c>
  W->>W: PKCE verifier p, nonce n; set cookie __Host-oauth = AES-GCM(p, n, c, exp 10 min) (HttpOnly, Secure, SameSite=Lax)
  W->>G: 302 authorize?client_id&redirect_uri&state=n&code_challenge=S256(p) (no scope)
  G->>W: GET /v1/auth/github/callback?code&state (top-level, cookie sent: first-party, Lax)
  W->>W: decrypt cookie, state == n, not expired; clear cookie
  W->>G: POST access_token (client_secret, code, code_verifier=p)
  W->>G: GET /user → id
  alt id != OWNER_GITHUB_ID
    W-->>A: 302 to app #/cloud?error=not_owner (nothing written)
  else owner
    W->>W: one-time code k (120 s), store SHA-256(k) with challenge c in login_handoffs; discard GitHub token
    W-->>A: 302 to app #/cloud?login=k (fragment: never sent to a server or in Referer)
    A->>W: POST /v1/auth/session {code: k, verifier: v, device}
    W->>W: SHA-256(v) == c, unused, unexpired → session token t (32 B random); store SHA-256(t)
    W-->>A: {token: t, expires_at}
  end
  A->>A: keep t in IndexedDB (cloud module only); send Authorization: Bearer t
```

Properties:
- **No unauthenticated database writes.** `start` writes only an encrypted cookie on the Worker's own site; a non-owner
  callback writes nothing. Garbage traffic cannot consume D1's 100,000 daily row writes.
- **Code injection / login CSRF:** the GitHub `state` is bound to the Worker cookie; the hand-off code is bound to the
  browser that started sign-in (`c` vs. `v`), expires in 120 s and works once.
- **The only cookie** is the short-lived `__Host-oauth` cookie during top-level navigation to `workers.dev`, which is a
  first-party context, so third-party-cookie blocking does not affect it.
- **GitHub's access token** is used once to read `/user` and then discarded; it is never stored or sent to the app.
  (GitHub requires expiring user tokens for apps registered from 2027-01-05; this flow is unaffected.)
- **PWA note:** an installed iOS/iPadOS web app may finish the redirect in Safari instead of the installed window. The
  hand-off code is then usable in Safari only; CL-003 tests this on a real device and, if needed, shows the code for
  copy-paste into the installed app (it still requires the matching verifier). Not yet verified.

## 5. Sessions

| Property | Rule |
|---|---|
| Token | 32 random bytes (base64url); D1 stores only its SHA-256 |
| Lifetime | Idle 30 days, absolute 90 days; `last_used_at` written at most hourly (saves D1 writes) |
| Storage in the browser | IndexedDB `algevia-personal`, readable only by the cloud module; never in LocalStorage, URL or logs |
| Revocation | Sign out (this device), revoke a device (all its sessions), "sign out everywhere"; revocation is immediate because every request looks the token up |
| Rotating the owner | Change the `OWNER_GITHUB_ID` secret; all sessions can be cleared with one `UPDATE sessions SET revoked_at = …` |
| Offline expiry | Practice and local history continue; the outbox keeps growing; sync resumes after the next sign-in (`OFFLINE_SYNC.md` §9) |
| Recovery | Lost device: revoke it from another signed-in device or via `wrangler d1 execute` (owner's machine). Lost GitHub access: GitHub account recovery; as a last resort the owner updates `OWNER_GITHUB_ID` to a new account with `wrangler secret put` |

## 6. Worker configuration

| Name | Kind | Value source |
|---|---|---|
| `APP_ORIGIN` | var (public) | `https://hussamaltalhi.github.io` |
| `APP_URL` | var (public) | `https://hussamaltalhi.github.io/Algevia/` |
| `GITHUB_CLIENT_ID` | var (public) | GitHub OAuth App |
| `GITHUB_CLIENT_SECRET` | **secret** | GitHub OAuth App |
| `OWNER_GITHUB_ID` | **secret** (not sensitive, but kept out of the public repository as the brief requires) | owner's numeric GitHub id |
| `STATE_KEY` | **secret** | 32 random bytes for the AES-GCM sign-in cookie |

Secrets are set with `npx wrangler secret put <KEY>` ("hidden in Wrangler and the dashboard" after definition) and
for local development in `cloud/worker/.dev.vars`, which "should not be committed" — `.dev.vars*` and `.env*` are
added to `.gitignore` in CL-002 (Cloudflare "Secrets", verified 2026-12-09). Local and CI tests use a fake GitHub
endpoint, never real credentials.

## 7. Separation from anonymous use

Anonymous practice: no cloud module, no IndexedDB, no request to the Worker. Local history without sign-in: IndexedDB
only, no network. Signed-in sync: the only path that sends data. Every private route returns `401` without a valid
session and `403` when the session's device is revoked; there is no "admin" or debug route that skips the check.
