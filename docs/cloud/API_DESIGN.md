# Worker API design (`/v1`)

Status: **design (CL-001). No Worker exists.** TypeScript on Cloudflare Workers, no framework, no ORM: a small router
(`switch` on method + path), one validator module, prepared D1 statements. Dependencies are limited to Wrangler and the
test tooling in `cloud/worker/` (CL-002).

## 1. Conventions

- Base URL `https://<worker>.<account>.workers.dev/v1/`. A breaking change gets `/v2`; `/v1` keeps working until the
  frontend no longer uses it.
- JSON only (`Content-Type: application/json` required on bodies — `415` otherwise). UTF-8. Times are integers (ms UTC).
- Every response: `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src
  'none'; frame-ancestors 'none'`, `Referrer-Policy: no-referrer`.
- CORS (`SECURITY_AND_PRIVACY.md` §4): `Access-Control-Allow-Origin` is the exact `APP_ORIGIN` or absent;
  `Vary: Origin`; preflight allows `GET, POST, DELETE` and headers `Authorization, Content-Type`; `Max-Age: 600`; no
  `Allow-Credentials` (no cookies are used by API calls).
- Auth: `Authorization: Bearer <token>` on every route marked 🔒. The token is checked against `sessions` before any
  other database access.
- Request body ≤ 256 KB (checked from `Content-Length` and while reading); larger → `413`.
- Pagination: cursor = server `rev`; `limit` 1–500, default 200; responses carry `next` and `more`.

## 2. Errors

```json
{ "error": { "code": "invalid_request", "message": "mutations[3].outcome: unknown value" } }
```

| Status | `code` | When |
|---|---|---|
| 400 | `invalid_request` | Malformed JSON, failed validation (field path in `message`, never the offending value) |
| 401 | `unauthenticated` | Missing, unknown, expired or revoked session |
| 403 | `forbidden` | Device revoked; sign-in by an account that is not the owner |
| 404 | `not_found` | Unknown route or record |
| 405 | `method_not_allowed` | Known route, wrong method |
| 409 | `conflict` | Only for whole-request conflicts (e.g. a migration in progress); per-record conflicts are in the push result |
| 410 | `checkpoint_expired` | `since` is older than the tombstone horizon: the device must do a full resync |
| 413 | `payload_too_large` | Body > 256 KB or > 100 mutations |
| 415 | `unsupported_media_type` | Body not JSON |
| 429 | `rate_limited` | Per-session throttle exceeded (`Retry-After`) |
| 503 | `unavailable` | `CLOUD_MODE=off`, D1 daily limit reached or D1 error (`Retry-After`); the app stays usable offline |

Error bodies never echo request data, tokens, SQL or stack traces.

## 3. Endpoints

| Method and path | Auth | Purpose | Phase |
|---|---|---|---|
| `GET /v1/health` | — | `{ "ok": true, "api": 1, "schema": 1, "mode": "on" }` — no D1 query | CL-002 |
| `GET /v1/auth/github/start?c=<challenge>` | — | Top-level navigation; sets the sign-in cookie, redirects to GitHub (`AUTHENTICATION.md` §4) | CL-003 |
| `GET /v1/auth/github/callback?code&state` | cookie | Verifies owner, creates hand-off code, redirects to the app | CL-003 |
| `POST /v1/auth/session` | hand-off code | `{code, verifier, device:{id?, label}}` → `{token, expires_at, device_id}` | CL-003 |
| `POST /v1/auth/logout` | 🔒 | Revokes the current session → `204` | CL-003 |
| `GET /v1/devices` | 🔒 | `{devices:[{id,label,created_at,last_seen_at,revoked_at,current}]}` | CL-003 |
| `DELETE /v1/devices/{id}` | 🔒 | Revokes the device and its sessions → `204` | CL-003 |
| `POST /v1/sync/push` | 🔒 | Applies up to 100 mutations idempotently (§4) | CL-004 |
| `GET /v1/sync/changes?since=<rev>&limit=<n>` | 🔒 | Change feed, also used for full export from `since=0` (§5) | CL-004 |

There is deliberately no generic CRUD per table, no search endpoint and no admin route. Dashboards, mistake bank,
schedules and exam results are computed in the browser from the synced records (CL-007–CL-009); a server endpoint is
added only if measurement shows the browser cannot do it.

## 4. `POST /v1/sync/push`

Request:

```json
{
  "device_id": "01JF0000000000000000000000",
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
also carries `base_rev` (the server `rev` it was edited from) for conflict detection (`OFFLINE_SYNC.md` §4).

Response (`200` even when some mutations conflict or are rejected):

```json
{
  "results": [
    { "id": "01JF5N7M3H8Q2R4T6V8X0Z2B4D", "status": "applied", "rev": 1042 },
    { "id": "01JF5N7M3H8Q2R4T6V8X0Z2B4E", "status": "duplicate", "rev": 1038 }
  ],
  "server_time": 1765270002000
}
```

| `status` | Meaning | Client action |
|---|---|---|
| `applied` | Stored; `rev` assigned | Drop from outbox |
| `duplicate` | This mutation id was already processed; first result returned | Drop from outbox |
| `superseded` | Valid, but a newer change already exists (last-writer-wins lost) | Drop; the newer value arrives by pull |
| `conflict` | A content edit (note text) based on an older version; `current` holds the server row | Keep both (conflict copy), never discard |
| `rejected` | Failed validation; `reason` given | Move to the local "needs attention" list; never silently delete |

Processing: validate everything first (any malformed mutation → `400` for the whole request, nothing written); then
one D1 `batch()` (one SQLite transaction, all-or-nothing) per push. Conditional SQL (`INSERT … ON CONFLICT … DO
UPDATE … WHERE excluded.changed_at > …`) applies last-writer-wins inside the statement, and a per-statement
`meta.changes` of 0 is reported as `superseded`. A Free-plan Worker may run 50 queries per invocation (a `batch()` counts
as one) and has 10 ms of CPU time (Cloudflare limits, verified 2026-12-09): the 100-mutation cap and the absence of
heavy parsing keep a push inside both; CL-002 measures it.

## 5. `GET /v1/sync/changes`

```json
{
  "changes": [
    { "rev": 1041, "entity": "favorite", "key": "C02-L3-000017|…|…", "deleted": true, "changed_at": 1765270001000 },
    { "rev": 1042, "entity": "attempt", "key": "01JF5N7M3H8Q2R4T6V8X0Z2B4C", "deleted": false, "data": { "…": "…" } }
  ],
  "next": 1042,
  "more": false,
  "horizon": 0
}
```

One SQL statement: `UNION ALL` of the synced tables, each `WHERE rev > ?1 ORDER BY rev LIMIT ?2` on its `*_rev`
index, ordered by `rev` and limited again — rows read stay close to rows returned. Tombstones are returned as
`deleted: true` without data. `since` below `meta.tombstone_horizon` → `410 checkpoint_expired`.

## 6. Rate limiting and abuse

- Unauthenticated routes do no database work except `POST /v1/auth/session`, which reads one row by hash.
- Per-session throttle (e.g. 120 requests/minute) kept in Worker memory as a soft limit; Cloudflare's Rate Limiting
  binding is "approximate" and "eventually consistent", and its Free-plan availability is not stated in its
  documentation (verified 2026-12-09) — the design does not depend on it.
- The hard ceiling is the Free plan itself: over 100,000 requests a day Cloudflare answers Error 1027 until 00:00 UTC
  (Workers limits, verified 2026-12-09). An attacker can therefore make sync unavailable for a day but cannot read
  data, cannot write data, and cannot create a bill. Offline practice is unaffected.

## 7. Testing contract (CL-002+)

Each route gets: happy path, every `4xx` above, a request with a forged `Origin`, no token, an expired token, a
revoked device, a replayed mutation, an out-of-order batch, a body at 256 KB + 1 byte, and SQL-shaped strings in every
text field stored verbatim (no injection, prepared statements only). Tests run against local D1 (`wrangler dev`/
Miniflare) with synthetic data only.
