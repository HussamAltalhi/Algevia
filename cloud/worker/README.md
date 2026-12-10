# Algevia private Worker API (`cloud/worker`)

Optional, single-owner API for private learning records (owner decision O-09). **Local development and tests only:**
nothing here is deployed, no Cloudflare account is configured, and the D1 database exists only on this machine.
Design of record: `docs/cloud/` (start with `ARCHITECTURE.md` and `API_DESIGN.md`); rules: the `algevia-cloud` and
`algevia-d1` skills.

## Status (CL-002, CL-003)

- `GET /v1/health` answers `{ ok, api, schema, mode }` without a database query.
- Owner sign-in with a GitHub OAuth App (CL-003; `docs/cloud/AUTHENTICATION.md`, `API_DESIGN.md` §3.1):
  `GET /v1/auth/github/start`, `GET /v1/auth/github/callback`, `POST /v1/auth/session`, `POST /v1/auth/refresh`,
  `POST /v1/auth/logout`, `GET /v1/sessions`, `DELETE /v1/sessions/{id}`. Only the GitHub account whose numeric id
  is `OWNER_GITHUB_ID` can sign in; there is no registration.
- Every private route needs a valid 15-minute access token of a live session (HMAC, then session row and epoch).
  `/v1/sync/*` answer 501 after that check until CL-004.
- `CLOUD_MODE` defaults to `off` in `wrangler.jsonc` (every route except health answers 503). With `on` or
  `read-only`, a missing or malformed sign-in setting makes every route answer 503 (fails closed).
- Migrations: `0001_foundation.sql` (`meta`), `0002_auth.sql` (`sessions`, `login_handoffs`).
- **No GitHub OAuth App is registered and no real credential exists.** Tests use a fake GitHub (`test/fake-github.ts`,
  routed through Miniflare's `outboundService`) and random keys per run. The owner's later steps:
  `docs/cloud/GITHUB_OAUTH_SETUP.md`.

## Local settings (`.dev.vars`, git-ignored)

`npm run dev` first runs `scripts/dev-vars.mjs` (`predev`), which creates `.dev.vars` once — never overwriting it —
with fresh random `STATE_KEY` and `ACCESS_KEY`, `GITHUB_CLIENT_ID=local-unregistered-app`, a random local client
secret and `OWNER_GITHUB_ID=1`. These are synthetic: the start route redirects to GitHub, but the callback cannot
succeed until the owner registers a local OAuth App and puts its values in `.dev.vars` (`.dev.vars.example` documents
the format). Never commit `.dev.vars`; `npm run hygiene` fails if it is tracked.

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
npm run dev            # creates .dev.vars if missing, then wrangler dev --local with CLOUD_MODE=on, http://localhost:8787/v1/health
```

`npm run deploy` refuses to run: deployment, secrets and remote databases belong to CL-005 and need the owner's
explicit approval. Never add `--remote`, `account_id`, routes or real secrets here.

## Layout

| Path              | Contents                                                                                                                                                 |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`    | Router: configuration → route (404) → preflight → method (405) → cloud mode (503) → owner (401) → validation → handler                                   |
| `src/auth.ts`     | Access tokens (issue, verify) and the owner check of every private route                                                                                 |
| `src/signin.ts`   | GitHub sign-in (start, callback), hand-off → session, refresh with rotation, logout, session list/revoke                                                 |
| `src/github.ts`   | GitHub OAuth calls: authorize URL, code exchange, `GET /user`, token revocation (8 s timeout)                                                            |
| `src/crypto.ts`   | WebCrypto helpers: random tokens, SHA-256/S256, HMAC, AES-GCM sealing, ULIDs, ECDSA P-256 verification                                                   |
| `src/http.ts`     | Security headers, exact-origin CORS, error format, bounded JSON body reader                                                                              |
| `src/validate.ts` | Strict push / change-feed / exercise-reference validation                                                                                                |
| `src/db.ts`       | Prepared statements for the server counters                                                                                                              |
| `migrations/`     | Forward-only numbered D1 migrations (never edit an applied file)                                                                                         |
| `test/`           | API, sign-in/session (`auth.test.ts` with `fake-github.ts`), validation, D1 constraint/transaction/injection, Wrangler migration and design-schema tests |
| `test/probe/`     | Test-only measurement Worker (never deployed)                                                                                                            |
| `scripts/`        | Hygiene, licence report, local database reset, local `.dev.vars` generator                                                                               |

Test and measurement results go to the git-ignored `reports/local/latest/` (for example
`data/worker-measurements.json`).
