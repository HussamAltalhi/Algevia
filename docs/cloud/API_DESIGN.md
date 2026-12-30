# Worker API design (`/v1`)

Status: **CL-002 implemented the foundation locally (2026-12-09)**: `cloud/worker/` with routing, configuration,
CORS, security headers, the error format, `/v1/health`, strict validation and default-deny for every private route
(401 until CL-003). **CL-003 implemented owner sign-in locally (2026-12-09)**: the `/v1/auth/*` and `/v1/sessions`
routes below, tested with a fake GitHub and synthetic credentials only. **CL-004 implemented sync locally
(2026-12-09)**: `POST /v1/sync/push` and `GET /v1/sync/changes` for the entities `favorite` and `preference` (§4–5;
any other entity is a `400`), schema version 3. Nothing is deployed and no OAuth App exists. TypeScript on Cloudflare Workers, no framework, no ORM: a small router (method
+ path patterns), one validator module, prepared D1 statements. No runtime dependency; development tools only.

## 1. Conventions

- Base URL `https://<worker>.<account>.workers.dev/v1/`. A breaking change gets `/v2`.
- JSON only (`Content-Type: application/json` required on bodies — `415` otherwise). UTF-8. Times are integers (ms UTC).
- Every response: `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src
  'none'; frame-ancestors 'none'`, `Referrer-Policy: no-referrer`.
- CORS (`SECURITY_AND_PRIVACY.md` §4): `Access-Control-Allow-Origin` is the exact `APP_ORIGIN` or absent;
  `Vary: Origin`; preflight allows `GET, POST, DELETE` and headers `Authorization, Content-Type`; `Max-Age: 600`; no
  `Allow-Credentials`.
- Auth: routes marked 🔒 need `Authorization: Bearer <access token>` (15 min). The HMAC and expiry are checked before
  any database access; then two statements confirm the session is live and the token's epoch current, so sign-out,
  revocation and a restore take effect at once (CL-003, D-54; `AUTHENTICATION.md` §5). On the sync routes they are
  the first statements of the route's own first read `batch()` and are checked before anything else in it is used
  (D-59, one D1 round trip fewer); on the other routes they are a batch of their own. A revoked or old-epoch token
  gets `401` even when its body or query is malformed. Nothing is cached between requests. No other header,
  parameter or body field identifies the caller.
- Request body ≤ 256 KB (from `Content-Length` and while reading); larger → `413`. Sign-in routes
  (`/v1/auth/session`, `/v1/auth/refresh`): ≤ 4 KB (CL-003).
- Change-feed pagination: cursor = server `rev`; `limit` 1–500, default 200.

## 2. Errors

```json
{ "error": { "code": "invalid_request", "message": "mutations[3].outcome: unknown value" } }
```

| Status | `code` | When |
|---|---|---|
| 400 | `invalid_request` | Malformed request: JSON, shape, types, sizes (field path in `message`, never the value). Nothing is written |
| 401 | `unauthenticated` | Missing, malformed, expired or wrongly signed access token, one from an older epoch or of a revoked/expired session (`WWW-Authenticate: Bearer`); hand-off code unknown, used, expired or with a wrong verifier; refresh with a revoked/expired/idle session, a timestamp outside ±5 min, a missing or wrong signature, or a reused refresh token |
| — | (no 403) | A GitHub account that is not the owner gets no status code: the callback redirects to the app with `cloud_error=not_owner` and writes nothing (CL-003; §3.1) |
| 404 | `not_found` | Unknown route, or `DELETE /v1/sessions/{id}` for an unknown session |
| 405 | `method_not_allowed` | Known route, wrong method |
| 410 | `checkpoint_expired` | `since` > 0 but below `meta.horizon_rev`: the browser must take a snapshot (`since=0`) |
| 413 | `payload_too_large` | Body > 256 KB (sign-in routes: > 4 KB) or > 50 mutations (100 before D-59) |
| 415 | `unsupported_media_type` | Body not JSON |
| 429 | `rate_limited` | Reserved; not used (CL-005 decision: no in-Worker rate limiter, `SECURITY_AND_PRIVACY.md` §2). The client still honours a 429 with `Retry-After` |
| 500 | `internal_error` | Unexpected Worker error (logged by code only) |
| 501 | `not_implemented` | A route whose phase has not landed; reachable only after the owner check, so not at all in CL-002 |
| 503 | `unavailable` | `CLOUD_MODE=off` (or a write in `read-only`), invalid server configuration (fails closed), D1 error (`Retry-After: 60`), or **a D1 Free-plan daily limit reached** (CL-005: message `daily database limit reached`, `Retry-After` = seconds until the next 00:00 UTC reset, at least 60; `index.ts` `unexpected()`); the app stays usable offline, keeps its queue and retries (the client caps one wait at 1 h). Over the Workers daily request limit Cloudflare itself answers (Error 1027) before the Worker runs |

Error bodies never echo request data, tokens, SQL or stack traces.

Order of checks for every request (CL-002, `cloud/worker/src/index.ts`): configuration (503) → route (404) →
preflight (`OPTIONS`) → method (405) → cloud mode (503) → owner (401) → body/query validation (400/413/415) → handler.
No body is read and D1 is not touched before the owner check.

## 3. Endpoints

| Method and path | Auth | Purpose | Phase |
|---|---|---|---|
| `GET /v1/health` | — | `{ "ok": true, "api": 1, "schema": <build constant>, "mode": "on" }` — no D1 query | CL-002 (implemented) |
| `GET /v1/auth/github/start?c=<challenge>` | — | Top-level navigation; sets the sign-in cookie, `302` to GitHub (§3.1) | CL-003 (implemented) |
| `GET /v1/auth/github/callback?code&state` | sign-in cookie | Verifies the owner; only then writes the hand-off code; `302` to the app (§3.1) | CL-003 (implemented) |
| `POST /v1/auth/session` | hand-off code + verifier | `{code, verifier, label}` → `201` `{session_id, refresh_token, access_token, access_expires_at, refresh_expires_at}` | CL-003 (implemented) |
| `POST /v1/auth/refresh` | refresh token (memory only, D-56) | `{session_id, refresh_token}` → `200` `{refresh_token, access_token, access_expires_at, refresh_expires_at}` (§3.1) | CL-003 (implemented) |
| `POST /v1/auth/logout` | 🔒 | Revokes the current session → `204` | CL-003 (implemented) |
| `GET /v1/sessions` | 🔒 | `{sessions:[{id,label,created_at,last_used_at,expires_at,revoked_at,current}]}`, newest first, at most 50 | CL-003 (implemented) |
| `DELETE /v1/sessions/{id}` | 🔒 | Revokes that session → `204` (`404` if unknown) | CL-003 (implemented) |
| `POST /v1/sync/push` | 🔒 | Applies up to 50 mutations (§4; 100 before D-59) | CL-004 |
| `GET /v1/sync/changes?since=<rev>&limit=<n>` | 🔒 | Change feed; `since=0` is a full snapshot and also the export path (§5) | CL-004 |

In `CLOUD_MODE=read-only` every route above except `/v1/sync/push` keeps working, so the owner can still sign in, read
and end sessions; in `off` everything except `/v1/health` answers `503`. Unknown paths (`/v1/users`,
`/v1/register`, `/v1/debug`, …) are `404`: there is no registration and no user management.

No generic CRUD, no search, no admin route. Dashboards, mistake bank, schedules and exam results are computed in the
browser from synced records (CL-007–CL-009); a server endpoint is added only if measurement shows the browser cannot.

### 3.1 Sign-in details (CL-003, `cloud/worker/src/signin.ts`)

- **start**: exactly one query parameter `c` (43 base64url characters, S256 of the browser's verifier), else `400`.
  Sets `__Host-oauth` (AES-GCM sealed `{PKCE verifier for GitHub, state, c, expiry}`; `Path=/; Secure; HttpOnly;
  SameSite=Lax; Max-Age=600`) and redirects to `https://github.com/login/oauth/authorize` with `client_id`,
  `redirect_uri`, `state`, `code_challenge` (S256), `allow_signup=false` and **no scope**. No D1 access.
- **callback**: always clears the cookie and answers `302` to `APP_URL#/settings?…`:

  | Fragment | When |
  |---|---|
  | `login=<43-char one-time code>` | GitHub's numeric id equals `OWNER_GITHUB_ID`; the code (stored as SHA-256 with `c` and SHA-256 of the state, `state_hash` UNIQUE) is valid 120 s, once |
  | `cloud_error=state` | Cookie missing, unreadable, expired or of another key; `state` missing or different; a replayed callback (`state_hash` already used) |
  | `cloud_error=denied` | GitHub returned `error` (e.g. the owner pressed Cancel) |
  | `cloud_error=provider` | No/malformed `code`; token exchange or `GET /user` failed, timed out (8 s) or returned no token/id |
  | `cloud_error=not_owner` | Any other GitHub account; nothing is written |

  GitHub's token is used once for `GET /user` and then revoked (`DELETE /applications/{client_id}/token`, best
  effort); it is never stored, logged or returned.
- **session**: strict body (unknown fields → `400`): `code` and `verifier` (43 base64url each), `label` (1–60
  printable characters); any other field, including the CL-003 `public_key`, is refused (`400`). The code is consumed by a
  conditional `UPDATE` before the verifier is compared, so a wrong verifier also burns it and two concurrent requests
  cannot both succeed. Refresh lifetime (D-56): 4 hours idle, 12 hours absolute.
- **refresh** (D-56): strict body `{session_id, refresh_token}` (the CL-003 `timestamp` and `signature` are refused,
  `400`). The presented token is compared with the stored hash. The current token is rotated by a conditional `UPDATE`
  that also stores the previous hash; presenting that **previous** token again (a replay, a stolen copy, or a lost race
  between two requests with one token) **revokes the session** (`401`); any other token is refused (`401`) without
  changing anything, so guesses cannot sign the owner out. A revoked, idle (4 h) or expired (12 h) session answers `401`.

## 4. `POST /v1/sync/push`

Request (one attempt and one favourite deletion):

```json
{
  "device_id": "01JF0000000000000000000000",
  "epoch": 1,
  "mutations": [
    {
      "id": "01JF5N7M3H8Q2R4T6V8X0Z2B4D",
      "entity": "attempt",
      "op": "upsert",
      "changed_at": 1765270000000,
      "data": {
        "id": "01JF5N7M3H8Q2R4T6V8X0Z2B4C",
        "exercise": { "kind": "corpus", "exercise_id": "C01-A-L1-000001", "fingerprint": "75b1d7f0ff806e78",
                      "generator_version": "C01-A@2.1.0", "dataset_version": "2.1.0", "category": "C01-A", "difficulty": 1 },
        "session_id": null, "outcome": "incorrect", "duration_ms": 95000, "answered_at": 1765269990000
      }
    },
    { "id": "01JF5N7M3H8Q2R4T6V8X0Z2B4E", "entity": "favorite", "op": "delete", "changed_at": 1765270001000,
      "data": { "exercise": { "kind": "corpus", "exercise_id": "C02-L3-000017", "fingerprint": "…", "generator_version": "…",
                "dataset_version": "2.1.0", "category": "C02", "difficulty": 3 } } }
  ]
}
```

Entities: `attempt`, `practice_session`, `favorite`, `preference`, `review_flag`, `note`, `collection`,
`collection_item`, `goal` (each enabled by its phase). `op` is `upsert` or `delete` (tombstone). A `note` mutation
also carries `base_rev` (the server `rev` it was edited from). `device_id` is the browser's own random id (tie-break and
label only). `epoch` is the server epoch the browser last synced with; if it differs from `meta.epoch` the response is
`{"epoch": <current>, "epoch_changed": true, "results": []}` with nothing applied, and the browser follows
`OFFLINE_SYNC.md` §7 (server restored). A browser that has never synced sends `epoch: 0` (first contact) and gets the
same answer, then pushes with the epoch it learned.

**Since Algevia 4.0 Release Z (D-89, schema 8):** two more entities. `learning_item` has the shape and size limit of `personal_item`
for the kinds `lesson`, `card`, `bookmark`, `diagnostic`, `revision`, but not its rule: a change is applied when its `base_rev` is the
row's `rev`, whatever the clocks say; one that continues an older revision is `superseded`, and the device joins the two records and sends the
result (`OFFLINE_SYNC.md` §19). For or against a deletion `(changed_at, device_id)` decides. `puzzle_snapshot` carries an unfinished puzzle, `{snapshot: {id,
activity, format, session, play, times}}` (≤ 48 KiB, else `rejected` with `too_large`; a puzzle of the owner's own `invalid_value`), or its
end, `{snapshot: {id, activity, ended}}` with `ended` = `completed`, `abandoned` or `deleted`. The Worker checks that the session is
active, in mode `play` and names exactly one puzzle of that kind, that `play` belongs to it, and that `times` gives whole milliseconds
for 1 to 32 devices. It never looks at the board: whether that is legal, and whether the times add up, is checked by the device that takes
the puzzle over. One change per puzzle and request. Both entities must carry `base_rev` (no other may);
results `applied`, `duplicate`, `superseded`, `conflict` and `rejected` (`unknown_base`) as in `OFFLINE_SYNC.md` §18.

**Since Release F (D-68, schema 7):** `learning_session` also carries the six logic-puzzle activities (`kakuro`,
`nonogram`, `cages`, `futoshiki`, `magic`, `cryptarithm`, mode `play` only); the Worker stores them in
`puzzle_sessions` and the feed returns them as `practice_session` changes like any other. Nothing changes for clients.
Since Release Z a completed session gives way to a better end of the same session, whatever the clocks say (`endRank`: completed < solution
shown < solved), and an end always replaces an unfinished state.

**Since Release B (D-63, schema 6):** the entities are `favorite`, `preference`, `learning_session` (D-62) and
`personal_item`. A `personal_item` upsert is `{item: {id, kind, updatedAt, data}}` (≤ 32 KiB, else `rejected` with
`too_large`), a delete `{item: {id, kind}}`; the change feed returns `{item_json}` (`OFFLINE_SYNC.md` §16).

**As implemented (CL-004):** `favorite` data is `{exercise}` only (a full reference, `DATABASE_DESIGN.md` §3); a
`preference` upsert is `{key, value}` and a delete `{key}`, where `key` is one of 14 top-level settings
(`cloud/worker/src/entities.ts`) and `value` at most 4,096 bytes of JSON that must satisfy the same range and type rules
as the app's `sanitizeSettings` — otherwise that mutation is `rejected` with reason `invalid_value` (the rest of the push
is still applied). Rejection reasons: `future`, `too_old`, `invalid_value`.

Response (`200` even when some mutations are superseded, in conflict or rejected):

```json
{
  "epoch": 1,
  "results": [
    { "id": "01JF5N7M3H8Q2R4T6V8X0Z2B4D", "status": "applied", "rev": 1042 },
    { "id": "01JF5N7M3H8Q2R4T6V8X0Z2B4E", "status": "superseded", "rev": 1045, "current": { "deleted": false, "changed_at": 1765270009000 } }
  ]
}
```

| `status` | Meaning | Client action |
|---|---|---|
| `applied` | Stored; `rev` assigned | Drop from outbox; store `rev` |
| `duplicate` | The row already carries this `mutation_id` (a replay) or the attempt id exists | Drop; store `rev` |
| `superseded` | Valid, but the server holds a newer `(changed_at, device_id)`; `current` is the server row | Drop; **apply `current` locally** |
| `conflict` | An unfinished puzzle that continues another revision than the server's; `current` is the server row, nothing was written (`OFFLINE_SYNC.md` §18) | Keep both; continue alone, take over or ask the owner |
| `rejected` | Well-formed but not applicable: missing parent, `changed_at` before `meta.horizon_time`, future `changed_at`; `reason` given | Move to the local "needs attention" list; never silently delete |

Processing:
1. Verify the access token; validate the whole request (any malformed part → `400`, nothing written).
2. One read `batch()`: the owner's session check (above), `meta` (`rev`, `epoch`, `horizon_rev`, `horizon_time`)
   and the current `rev`, `changed_at`, `device_id`, `mutation_id`, `deleted_at` of every target row — one
   statement per table for all targets (D-59). Decide each mutation's status in the Worker.
3. One write `batch()` (one SQLite transaction, all-or-nothing) for the planned mutations: `UPDATE meta SET value =
   value + n WHERE key = 'rev'` once, then the inserts/upserts, the i-th planned mutation stamped with `rev = (SELECT
   value FROM meta WHERE key = 'rev') - n + i` (the numbers n separate increments gave), each guarded with `WHERE
   (excluded.changed_at, excluded.device_id) > (changed_at, device_id)` so a write that raced in between still
   cannot overwrite a newer value. Favourites and their exercise references are written with one statement each for
   the whole push (`INSERT … SELECT … FROM json_each(?1) ORDER BY key`: the values arrive as one bound JSON array, in
   mutation order); preferences, at most a handful, with one statement each. The same transaction then re-reads the
   written rows: a row carrying the mutation id is `applied`, any other is `superseded`. A push therefore costs two
   D1 queries, owner check included (three before D-59, plus one for the owner check).
4. Return results, each with the row's `rev` and, for `superseded`/`conflict`, the `current` row.

A `batch()` counts as one query against the Free plan's 50 per invocation (D1 limits, verified 2026-12-09); the
documentation states no cap on statements per batch. **Measured in CL-002 (local D1, synthetic data):** 40 write
batches of 100 attempt mutations (300 statements each) all succeeded, local median 14 ms and maximum 26 ms per batch;
parsing and validating a 41 KB, 100-mutation body took 0.38 ms median, 2.2 ms at the 99th percentile (Node V8, a
proxy for the isolate; the Free CPU limit is 10 ms). The cap was then kept at 100 mutations.

**Measured on Cloudflare (staging, D-59):** each D1 statement and each D1 round trip costs Worker CPU. Before D-59
a 100-mutation push ran ~500 statements in 4 round trips and used 11–17 ms of CPU, so it exceeded the 10 ms Free
limit. The set-based push runs ~10 statements in 2 round trips, yet a 100-mutation push still measured up to
8.6–12.3 ms, while 50 mutations stayed at or below 6.7 ms. The cap is therefore **50** (the fallback named in the
CL-001 readiness review); the app pushes at most 50 per request. Measurements: `COST_AND_CAPACITY.md` §4.
Size counts as well (D-89): requests of 147 KB used up to 13.8 ms. The app therefore fills a push to at most 64 KB (200 before Release Z; one
larger change would still go alone). Measurements: `COST_AND_CAPACITY.md` §8.

## 5. `GET /v1/sync/changes`

```json
{
  "epoch": 1,
  "rev": 1042,
  "changes": [
    { "rev": 1041, "entity": "favorite", "key": "C02-L3-000017|…|…", "deleted": true, "changed_at": 1765270001000 },
    { "rev": 1042, "entity": "attempt", "key": "01JF5N7M3H8Q2R4T6V8X0Z2B4C", "deleted": false, "data": { "…": "…" } }
  ],
  "next": 1042,
  "more": false
}
```

- One read `batch()` with one statement per synced table (`SELECT … FROM <table> WHERE rev > ?1 ORDER BY rev LIMIT ?2`
  on its `*_rev` index, joined to `exercise_refs` for the natural key). Not a `UNION ALL`: D1 allows at most 5 `SELECT`
  terms in a compound statement (D1 limits, verified 2026-12-09) and there are up to 9 synced tables.
- The Worker merges the per-table results by `rev`, keeps the first `limit`, and returns `next` = the last `rev`
  returned. Correct because each table contributed its own lowest revs. Rows read are at most `limit` × tables.
  Of learning sessions, puzzle results and unfinished puzzles a page takes at most 8 each (20 sessions before Release Z, D-89), because their
  documents are large; a table that filled its number ends the page like one that filled `limit`.
- `since=0` is a **snapshot**: it skips the horizon check and returns live rows only (no tombstones). `0 < since <
  meta.horizon_rev` → `410 checkpoint_expired`.
- `rev` is the newest revision of the account at the moment of the answer (Release Z). A snapshot returns live rows only,
  so a row that is deleted while a device reads the pages can be on the first page and in no later one; the device therefore
  asks once more, incrementally, from the `rev` of the first page (`OFFLINE_SYNC.md` §7).
- Tombstones are returned as `deleted: true` while they exist (180 days). A favourite tombstone keeps `data.exercise`
  (the browser maps it back to its exercise id); a preference tombstone has no data.
- **As implemented (CL-004):** `snapshot=1` (with `since > 0`) continues a snapshot started with `since=0`: live rows
  only, no horizon check, so a snapshot longer than one page never meets `410`. Parameters are strict: `since`
  (integer ≥ 0), `limit` (1–200, default 200), `snapshot` (`1` only) and, since schema 8, `with` (a comma-separated list of
  `puzzle_snapshot` and `learning_item`: rows of these entities are returned only when they are named, so a device without the
  consent, or with an older app, never receives them); anything else is `400`. Each change is
  `{rev, entity, key, deleted, changed_at, device_id, data?}`; `more` is true when any table filled its page, so the
  browser asks again from `next`.

## 6. Rate limiting and abuse

- Before the owner is proven, the only database work is, in `POST /v1/auth/session`, one conditional update that
  consumes the hand-off row (`… RETURNING challenge`; it changes nothing for an unknown, used or expired code), and,
  in the callback, one write batch after the GitHub id matched. `POST /v1/auth/refresh` runs one batch: a conditional
  update that rotates only when the presented token is the session's current one and the session is live, a read of
  that session and of the epoch; a replayed previous token then revokes the session (one more statement). A forged access token is
  rejected by its HMAC before any read (CL-003, measured by the tests in `cloud/worker/test/auth.test.ts`).
- Soft per-session throttle (e.g. 120 requests/minute) in Worker memory; isolates are per location and short-lived, so
  this is best effort. Cloudflare's Rate Limiting binding is "approximate" and "eventually consistent" and its Free-plan
  availability is not stated (verified 2026-12-09) — the design does not depend on it.
- Hard ceiling: over 100,000 requests a day Cloudflare answers Error 1027 until 00:00 UTC (Workers limits, verified
  2026-12-09). An attacker can make sync unavailable for a day but cannot read or write data and cannot create a bill.

## 7. Testing contract (CL-002+; CL-002 covers health, CORS, preflight, 404/405, modes, configuration, default deny, logs; CL-003 covers every sign-in, refresh, logout and session case below with a fake GitHub — `cloud/worker/test/auth.test.ts` — and the browser side with a mocked Worker — `app/frontend/tests/cloud/cloud-auth.spec.ts`; CL-004 covers both sync routes on local D1 — `cloud/worker/test/sync.test.ts` — and the browser against the real Worker on local D1 — `app/frontend/tests/cloud/sync.spec.ts`)

Per route: happy path; every `4xx` above; forged `Origin`; no token; expired token; token from an old epoch; revoked
session; reused refresh token (session revoked); refresh without or with a wrong signature; replayed hand-off code;
replayed mutation (`duplicate`); out-of-order mutations; equal `changed_at` from two devices; body at 256 KB + 1 byte;
missing parent (`rejected`); SQL-shaped strings stored verbatim (prepared statements only). Local D1 (Miniflare) with
synthetic data only.
