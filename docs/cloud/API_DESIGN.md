# Worker API design (`/v1`)

Status: **CL-002 implemented the foundation locally (2026-12-09)**: `cloud/worker/` with routing, configuration,
CORS, security headers, the error format, `/v1/health`, strict validation and default-deny for every private route
(401 until CL-003). Nothing is deployed. TypeScript on Cloudflare Workers, no framework, no ORM: a small router (method
+ path patterns), one validator module, prepared D1 statements. No runtime dependency; development tools only.

## 1. Conventions

- Base URL `https://<worker>.<account>.workers.dev/v1/`. A breaking change gets `/v2`.
- JSON only (`Content-Type: application/json` required on bodies — `415` otherwise). UTF-8. Times are integers (ms UTC).
- Every response: `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src
  'none'; frame-ancestors 'none'`, `Referrer-Policy: no-referrer`.
- CORS (`SECURITY_AND_PRIVACY.md` §4): `Access-Control-Allow-Origin` is the exact `APP_ORIGIN` or absent;
  `Vary: Origin`; preflight allows `GET, POST, DELETE` and headers `Authorization, Content-Type`; `Max-Age: 600`; no
  `Allow-Credentials`.
- Auth: routes marked 🔒 need `Authorization: Bearer <access token>` (15 min, stateless, checked before any database
  access — `AUTHENTICATION.md` §5).
- Request body ≤ 256 KB (from `Content-Length` and while reading); larger → `413`.
- Change-feed pagination: cursor = server `rev`; `limit` 1–500, default 200.

## 2. Errors

```json
{ "error": { "code": "invalid_request", "message": "mutations[3].outcome: unknown value" } }
```

| Status | `code` | When |
|---|---|---|
| 400 | `invalid_request` | Malformed request: JSON, shape, types, sizes (field path in `message`, never the value). Nothing is written |
| 401 | `unauthenticated` | Missing, malformed, expired or wrongly signed access token, or one from an older epoch; refresh with a revoked/expired session or a reused refresh token |
| 403 | `not_owner` | Sign-in callback by a GitHub account that is not the owner (redirect with this code) |
| 404 | `not_found` | Unknown route or session |
| 405 | `method_not_allowed` | Known route, wrong method |
| 410 | `checkpoint_expired` | `since` > 0 but below `meta.horizon_rev`: the browser must take a snapshot (`since=0`) |
| 413 | `payload_too_large` | Body > 256 KB or > 100 mutations |
| 415 | `unsupported_media_type` | Body not JSON |
| 429 | `rate_limited` | Soft per-session throttle exceeded (`Retry-After`) |
| 500 | `internal_error` | Unexpected Worker error (logged by code only) |
| 501 | `not_implemented` | A route whose phase has not landed; reachable only after the owner check, so not at all in CL-002 |
| 503 | `unavailable` | `CLOUD_MODE=off` (or a write in `read-only`), invalid server configuration (fails closed), D1 daily limit reached or D1 error (`Retry-After`); the app stays usable offline |

Error bodies never echo request data, tokens, SQL or stack traces.

Order of checks for every request (CL-002, `cloud/worker/src/index.ts`): configuration (503) → route (404) →
preflight (`OPTIONS`) → method (405) → cloud mode (503) → owner (401) → body/query validation (400/413/415) → handler.
No body is read and D1 is not touched before the owner check.

## 3. Endpoints

| Method and path | Auth | Purpose | Phase |
|---|---|---|---|
| `GET /v1/health` | — | `{ "ok": true, "api": 1, "schema": <build constant>, "mode": "on" }` — no D1 query | CL-002 (implemented) |
| `GET /v1/auth/github/start?c=<challenge>` | — | Top-level navigation; sets the sign-in cookie, redirects to GitHub (`AUTHENTICATION.md` §4) | CL-003 |
| `GET /v1/auth/github/callback?code&state` | sign-in cookie | Verifies the owner; only then writes the hand-off code; redirects to the app | CL-003 |
| `POST /v1/auth/session` | hand-off code + verifier | `{code, verifier, label, public_key}` → `{session_id, access_token, access_expires_at, refresh_token, refresh_expires_at}` | CL-003 |
| `POST /v1/auth/refresh` | refresh token + signature | Rotates the refresh token, returns a new access token | CL-003 |
| `POST /v1/auth/logout` | 🔒 | Revokes the current session → `204` | CL-003 |
| `GET /v1/sessions` | 🔒 | `{sessions:[{id,label,created_at,last_used_at,expires_at,revoked_at,current}]}` | CL-003 |
| `DELETE /v1/sessions/{id}` | 🔒 | Revokes that session → `204` | CL-003 |
| `POST /v1/sync/push` | 🔒 | Applies up to 100 mutations (§4) | CL-004 |
| `GET /v1/sync/changes?since=<rev>&limit=<n>` | 🔒 | Change feed; `since=0` is a full snapshot and also the export path (§5) | CL-004 |

No generic CRUD, no search, no admin route. Dashboards, mistake bank, schedules and exam results are computed in the
browser from synced records (CL-007–CL-009); a server endpoint is added only if measurement shows the browser cannot.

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
`OFFLINE_SYNC.md` §7 (server restored).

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
| `conflict` | A note edited from an older `base_rev` while the server text differs; `current` is the server row | Keep both: local text becomes a conflict copy, `current` is applied |
| `rejected` | Well-formed but not applicable: missing parent, `changed_at` before `meta.horizon_time`, future `changed_at`; `reason` given | Move to the local "needs attention" list; never silently delete |

Processing:
1. Verify the access token; validate the whole request (any malformed part → `400`, nothing written).
2. One read `batch()`: current `rev`, `changed_at`, `device_id`, `mutation_id`, `deleted_at` of every target row, the
   existence of referenced parents, and `meta` (`epoch`, `horizon_time`). Decide each mutation's status in the Worker.
3. One write `batch()` (one SQLite transaction, all-or-nothing) for the `applied` mutations: per mutation, `UPDATE meta
   SET value = value + 1 WHERE key = 'rev'`, then the insert/upsert stamping `rev = (SELECT value FROM meta WHERE key =
   'rev')` and guarded with `WHERE (excluded.changed_at, excluded.device_id) > (changed_at, device_id)` so a write that
   raced in between still cannot overwrite a newer value. A guard that matches nothing turns that mutation into
   `superseded` (re-read once).
4. Return results, each with the row's `rev` and, for `superseded`/`conflict`, the `current` row.

A `batch()` counts as one query against the Free plan's 50 per invocation (D1 limits, verified 2026-12-09); the
documentation states no cap on statements per batch. **Measured in CL-002 (local D1, synthetic data):** 40 write
batches of 100 attempt mutations (300 statements each) all succeeded, local median 14 ms and maximum 26 ms per batch;
parsing and validating a 41 KB, 100-mutation body took 0.38 ms median, 2.2 ms at the 99th percentile (Node V8, a
proxy for the isolate; the Free CPU limit is 10 ms). The cap stays at 100 mutations.

## 5. `GET /v1/sync/changes`

```json
{
  "epoch": 1,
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
- `since=0` is a **snapshot**: it skips the horizon check and returns live rows only (no tombstones). `0 < since <
  meta.horizon_rev` → `410 checkpoint_expired`.
- Tombstones are returned as `deleted: true` without data while they exist (180 days).

## 6. Rate limiting and abuse

- Before the owner is proven, the only database work is one read in `POST /v1/auth/session` and, in the callback,
  one write after the GitHub id matched. `POST /v1/auth/refresh` reads one session row.
- Soft per-session throttle (e.g. 120 requests/minute) in Worker memory; isolates are per location and short-lived, so
  this is best effort. Cloudflare's Rate Limiting binding is "approximate" and "eventually consistent" and its Free-plan
  availability is not stated (verified 2026-12-09) — the design does not depend on it.
- Hard ceiling: over 100,000 requests a day Cloudflare answers Error 1027 until 00:00 UTC (Workers limits, verified
  2026-12-09). An attacker can make sync unavailable for a day but cannot read or write data and cannot create a bill.

## 7. Testing contract (CL-002+; CL-002 covers health, CORS, preflight, 404/405, modes, configuration, default deny, logs)

Per route: happy path; every `4xx` above; forged `Origin`; no token; expired token; token from an old epoch; revoked
session; reused refresh token (session revoked); refresh without or with a wrong signature; replayed hand-off code;
replayed mutation (`duplicate`); out-of-order mutations; equal `changed_at` from two devices; body at 256 KB + 1 byte;
missing parent (`rejected`); SQL-shaped strings stored verbatim (prepared statements only). Local D1 (Miniflare) with
synthetic data only.
