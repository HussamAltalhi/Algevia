# Algevia private Worker API (`cloud/worker`)

Optional, single-owner API for private learning records (owner decision O-09). **Local development and tests only:**
nothing here is deployed, no Cloudflare account is configured, and the D1 database exists only on this machine.
Design of record: `docs/cloud/` (start with `ARCHITECTURE.md` and `API_DESIGN.md`); rules: the `algevia-cloud` and
`algevia-d1` skills.

## Status (CL-002)

- `GET /v1/health` answers `{ ok, api, schema, mode }` without a database query.
- Every private route (`/v1/sync/*`, `/v1/sessions*`, `/v1/auth/logout`) answers **401** whatever the request
  carries: owner sign-in arrives with CL-003. Sign-in routes are not registered yet (404).
- `CLOUD_MODE` defaults to `off` in `wrangler.jsonc` (every route except health answers 503).
- Migration `0001_foundation.sql` creates `meta` (`rev`, `epoch`, `horizon_rev`, `horizon_time`).

## Commands (from `cloud/worker`)

```
npm ci                 # once, and after any lockfile change
npm run check          # everything below, in order
npm run typecheck      # src (Workers types) + tests and scripts (Node types)
npm run format         # Prettier check
npm test               # Vitest: the Worker in local workerd (Miniflare) with an in-memory local D1
npm run hygiene        # no secrets/state/exports tracked; wrangler.jsonc stays local-only
npm run licenses       # licence allow-list of every installed (development-only) package
npm run db:reset       # delete cloud/worker/.wrangler/state and apply all migrations locally
npm run dev            # wrangler dev --local with CLOUD_MODE=on, http://localhost:8787/v1/health
```

`npm run deploy` refuses to run: deployment, secrets and remote databases belong to CL-005 and need the owner's
explicit approval. Never add `--remote`, `account_id`, routes or real secrets here.

## Layout

| Path              | Contents                                                                                                               |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`    | Router: configuration → route (404) → preflight → method (405) → cloud mode (503) → owner (401) → validation → handler |
| `src/auth.ts`     | Default-deny owner check (CL-003 replaces the verifier)                                                                |
| `src/http.ts`     | Security headers, exact-origin CORS, error format, bounded JSON body reader                                            |
| `src/validate.ts` | Strict push / change-feed / exercise-reference validation                                                              |
| `src/db.ts`       | Prepared statements for the server counters                                                                            |
| `migrations/`     | Forward-only numbered D1 migrations (never edit an applied file)                                                       |
| `test/`           | API, validation, D1 constraint/transaction/injection, Wrangler migration and design-schema tests                       |
| `test/probe/`     | Test-only measurement Worker (never deployed)                                                                          |
| `scripts/`        | Hygiene, licence report, local database reset                                                                          |

Test and measurement results go to the git-ignored `reports/local/latest/` (for example
`data/worker-measurements.json`).
