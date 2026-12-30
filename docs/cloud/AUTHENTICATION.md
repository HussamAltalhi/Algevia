# Single-owner authentication

Status: **in production since 2026-12-10 (D-61).** Built in CL-003 (2026-12-09; owner chose GitHub OAuth, D-54); browser credentials moved to
memory only in the CL-004 security closure (2026-12-09, owner: "Move them out", D-56). Worker: `cloud/worker/src/signin.ts`,
`auth.ts`, `github.ts`, migrations `0002_auth.sql` and `0004_memory_sessions.sql`; browser: `app/frontend/src/cloud/session.ts`
and the Settings card. Tested with a fake GitHub, a mocked Worker and the real Worker on local D1. Two OAuth
Apps are registered, one for staging and one for production; the owner's manual steps are in `GITHUB_OAUTH_SETUP.md` and
`CL-005_RELEASE_GUIDE.md`. Differences from the CL-001 design are marked "CL-003"; from CL-003, "D-56". The assessment
that led to D-56 is §8.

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
  A->>A: verifier v (random 32 B) in sessionStorage (removed once redeemed); c = base64url(SHA-256(v))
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
    A->>W: POST /v1/auth/session {code: k, verifier: v, label}
    W->>W: SHA-256(v) == c, unused, unexpired → session row (id, SHA-256 of the refresh token, 12 h absolute)
    W-->>A: {session_id, access_token (15 min), refresh_token, expiries} — kept in this tab's memory only (D-56)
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
  message in Arabic or English. A forged `#/settings?login=…` link fails without this tab's verifier.
- **Installed iOS/iPadOS web app:** the redirect may finish in Safari instead of the installed window. Testing this
  needs a registered OAuth App and a deployed Worker, so it moved from CL-003 to CL-005 (real device). If it fails, a
  possible fallback is showing the hand-off code for copy-paste (it would still require the matching verifier);
  not implemented. Not yet verified.

## 5. Tokens and sessions

| Item | Rule |
|---|---|
| Access token | 15 minutes; `a1.<session id>.<expiry>.<epoch>.<HMAC-SHA-256>` (key `ACCESS_KEY`); kept **in memory only** (never written to storage); sent as `Authorization: Bearer`. **CL-003:** the HMAC and expiry are checked first without D1 (a forged token never reaches the database), then two statements confirm the session is live and the epoch current — so sign-out, revocation and a restore take effect at once (D-54; ≈ 2 rows read per private request). **D-59:** on the sync routes these two statements lead the route's own first read batch and are checked before anything else from it is used (one D1 round trip fewer); a revoked or old-epoch token still gets 401 before any validation error; nothing is cached between requests |
| Refresh token | 32 random bytes; D1 stores only its SHA-256 (and the previous one, for reuse detection); **D-56: held in the memory of the tab that signed in, never written to IndexedDB, Web Storage or the Cache API**; **rotated on every use** (RFC 9700 §4.14.2); presenting the previous, already rotated token revokes the session (theft signal); any other wrong token is refused **without** revoking, so guessing cannot sign the owner out |
| Proof of possession | **None since D-56.** The CL-003 custom ECDSA signature over the refresh request and its non-extractable P-256 key in IndexedDB were removed (`0004_memory_sessions.sql` drops `key_jwk`): it was a custom protocol (not DPoP), and a persisted key is copied with the browser profile. Holding the token only in memory, with a 12-hour ceiling, rotation and reuse detection, replaces it (§8) |
| Several tabs (D-56) | The signed-in tab holds the session. Other tabs of the same origin ask it for a short-lived access token over the `BroadcastChannel` `algevia-cloud-session` (`ask` → `here` → `grant`/`nogrant`); only the holder refreshes, so a refresh token is never presented twice. If the holder tab closes, the other tabs show "Sign in to sync". Sign-in and sign-out are announced (`signed_in`, `ended`). When the server ended the session, `ended` says so, and every tab keeps saying "expired" until the next sign-in (before Release Z of 4.0 the reason disappeared after 0.4 s) |
| Lifetime | Access 15 minutes; refresh **4 hours idle, 12 hours absolute** (D-56; was 30 / 90 days), and never beyond the tab: a reload, a browser restart or closing the tab means signing in again (owner: reauthentication is preferred to persistent credentials) |
| Revocation | Sign out, or revoke a listed session (`GET/DELETE /v1/sessions`): refresh **and** access tokens stop at once (CL-003 session check). Emergency "revoke everything now": rotate the `ACCESS_KEY` secret (`wrangler secret put` redeploys the Worker) and revoke all sessions |
| Offline expiry | Practice and local history continue; the outbox keeps growing; sync resumes after a new sign-in (`OFFLINE_SYNC.md` §6). **CL-004:** the sync card then says "Sign in to sync" with the number of saved changes; nothing local is deleted |
| Sign out (CL-004, D-56) | Revokes the session on the server and forgets it in every tab; nothing about the session was stored on the device. Favourites, settings and the sync queue stay on the device and sync is **paused** (nothing is queued or sent). Resuming after the next sign-in shows the preview again and needs consent. Full table: `OFFLINE_SYNC.md` §13 |
| Recovery | Lost device: revoke its session from another signed-in browser or via `wrangler d1 execute` on the owner's machine. Lost GitHub access: GitHub account recovery; as a last resort update `OWNER_GITHUB_ID` with `wrangler secret put` |

**Residual risk (accepted, D-56):** a script running on any page of `hussamaltalhi.github.io` while the owner
visits it can read the local personal records (favourites, settings, queue) and, *while the owner's signed-in Algevia tab
is open*, ask that tab for a 15-minute access token over the BroadcastChannel and call the API with it. It cannot obtain
the refresh token (never posted to other tabs, never stored), so it cannot keep access after the tab closes or beyond 15
minutes per token, and a copied browser profile holds no credential at all. Keep the account's other Pages sites free
of third-party scripts. Moving Algevia to its own origin would remove this risk but changes the public URL, which the
brief keeps.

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

## 8. Credential-storage assessment and policy (D-56, 2026-12-09)

**What CL-003 stored (assessment).**

| Question | CL-003 answer |
|---|---|
| Refresh token: GitHub or Algevia? | **Algevia-issued**: 32 random bytes from the Worker; D1 keeps only its SHA-256. GitHub's own token is used once on the Worker, then revoked; it never reached the browser |
| Bearer or sender-constrained? | Sender-constrained in intent: each refresh had to carry an ECDSA P-256 signature over method, path, session, timestamp (±5 min) and token |
| Signing key: server secret or device key? | A **device-specific proof-of-possession key** generated by Web Crypto with `extractable: false`; only its public JWK went to D1 (`sessions.key_jwk`). Not a server secret. The server secrets (`ACCESS_KEY`, `STATE_KEY`, `GITHUB_CLIENT_SECRET`) never left the Worker |
| DPoP or custom? | **Custom** (not RFC 9449: no DPoP proof JWT, no `jti`, no `ath`, no nonce) |
| Lifetime / rotation / replay | 30 days idle, 90 days absolute; rotated on every use; reuse of a rotated token revoked the session; the ±5 min timestamp limited replay of a captured request, with no per-request nonce |
| Revocation / device binding | Server-side (`DELETE /v1/sessions`), immediate thanks to the per-request session check; bound to the browser profile that held the key |
| Where stored | Refresh token, session id and the `CryptoKeyPair` in IndexedDB `algevia-personal`, store `auth`; access token in memory |
| XSS exposure | Script on the shared origin `hussamaltalhi.github.io` could use the key and token **inside** the browser for up to 90 days of use (non-extractable stops copying the key, not using it — OWASP HTML5 Security Cheat Sheet: one XSS can read all browser storage, and storage is not a place for session identifiers) |
| Profile-compromise exposure | A copied or synced browser profile carries IndexedDB, including the non-extractable key (it is stored as a structured clone, not exported), so the copy could keep refreshing |

**Policy since D-56 (owner: "Move them out"; brief: reauthentication is preferred to persistent credentials).**
- No GitHub client secret or server signing secret in any browser storage (they were never there; tests keep it so).
- No refresh token, session id, access token or key in IndexedDB, LocalStorage, sessionStorage or the Cache API: the
  session lives in the signing-in tab's memory. The only value in sessionStorage is the one-time PKCE verifier during
  the 10-minute sign-in round trip, removed when redeemed; it is useless without the matching 120-second hand-off code.
- Provider credentials stay on the Worker (GitHub token revoked at once).
- Short-lived access tokens (15 min) in memory; refresh rotation with reuse detection stays server-side.
- The previous `auth` store is deleted by the IndexedDB version-3 upgrade (`idb.ts`); `purgeLegacyCredentials()` runs
  when the session module loads, so even a CL-003/CL-004 build's leftovers are removed on the first visit.
  `0004_memory_sessions.sql` drops every CL-003 session on the server (they were bound to the stored keys).
- Default-deny is unchanged: every private route needs a valid access token for a live session; the Worker answers
  `401`, never data, when in doubt.

**Alternatives considered and rejected.**
- *HttpOnly cookie / backend-for-frontend* (RFC 10017, "OAuth 2.0 for Browser-Based Applications", August 2026,
  prefers it): `github.io` and `workers.dev` are both on the Public Suffix List, so the Worker's cookie is a
  third-party cookie on the Pages site; Safari (ITP) and Firefox block or partition it by default. It would fail on the
  owner's iPhone and needs a custom domain in front of both sites, which the approved architecture (free, Pages URL
  kept, no purchased domain) excludes.
- *DPoP (RFC 9449)*: standard, but still a persisted key in IndexedDB (the same profile-copy exposure), plus a `jti`
  replay cache that would write to D1 on every request. Disproportionate for one owner.
- *Keeping the custom ECDSA scheme*: the brief forbids custom cryptographic protocols.

**Consequences accepted by the owner.** Signing in again after a reload, a browser restart, closing the tab, 4 idle
hours or 12 hours in total. Offline practice and personal records never need sign-in; pending changes stay queued
(and survive restarts) until the next sign-in, then sync (`OFFLINE_SYNC.md` §6, §13). No non-exportable device key
remains, so no §-level exception to the storage policy is needed.

**Tests** (`cloud/worker/test/auth.test.ts`, `app/frontend/tests/cloud/cloud-auth.spec.ts`, `sync.spec.ts`): nothing
in IndexedDB, Web Storage or the Cache API after sign-in, refresh, sign-out, refusal or expiry (every store dumped,
CryptoKey count 0); reload, restart and a copied profile (`storageState` with IndexedDB) need a new sign-in; the
v2→v3 upgrade deletes a stored token and key and keeps the queue; a stolen token after sign-out is refused; rotated-token
replay revokes; thief-first replay revokes; a race between two refreshes leaves at most one; wrong tokens change
nothing; 4 h / 12 h limits; old `signature`/`public_key` fields are refused (`400`); other origins cannot call the API
(CORS) or join the BroadcastChannel; two tabs share one session with exactly one refresh; offline edits survive and
sync after sign-in.
