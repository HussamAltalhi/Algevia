# Cloud architecture (O-09) — system boundaries

Status: **design (CL-001, 2026-12-09); CL-002 (Worker foundation) and CL-003 (owner sign-in, Worker and browser) are
implemented and tested locally. Since D-61 (2026-12-10) the Worker and D1 are in production for the owner's
personal use (`docs/DECISION_LOG.md`); the sections below keep the design as approved.** Owner decision O-09
(`docs/DECISION_LOG.md`) allows a private, optional, single-owner cloud layer; everything else in Algevia keeps its
existing rules. Companion documents: `DATABASE_DESIGN.md` (D1 schema), `AUTHENTICATION.md`, `API_DESIGN.md`,
`OFFLINE_SYNC.md`, `SECURITY_AND_PRIVACY.md`, `BACKUP_AND_RESTORE.md`, `COST_AND_CAPACITY.md`,
`IMPLEMENTATION_PLAN.md`, `CL-001_READINESS_REPORT.md`.

## 1. What changes and what does not

| Area | Today (stays) | Added by the cloud track (optional, default off) |
|---|---|---|
| Hosting | GitHub Pages, `https://hussamaltalhi.github.io/Algevia/`, static files | A separate Cloudflare Worker on `workers.dev` (API only, serves no UI) |
| Exercise corpus | 61,500 verified mathematics exercises (2.1.0 + 3.0.0) and 9,000 Computer Science exercises as JSON chunks + SHA-256 manifests in `app/frontend/public/data` | Nothing. The corpus is **never** copied into D1; learning records reference it by id + fingerprint + version |
| Generation and verification | Deterministic seeded engines, exact BigInt rationals, independent verifiers, SymPy and step checks | Nothing |
| Practice without an account | Works online and offline, no sign-in | Unchanged; cloud features are never required |
| Browser storage | LocalStorage (`algevia:v2:*`, small settings + ≤ 2,000 favourites), Cache API (shell, fonts, downloaded datasets), IndexedDB `algevia-results` (results and personal items on the device, no account needed; D-62/D-63) | IndexedDB database `algevia-personal` for private learning records and a durable sync outbox — only after the owner enables personal history |
| Server storage | None | Cloudflare D1 (one database, private learning records only) |
| Network | CSP `connect-src 'self' blob:`; no external requests | Exactly one extra origin (the Worker) in `connect-src`, and only in builds configured with it |
| PDF | Puzzles only: Sudoku, crosswords, word search, six logic puzzles (D-62, D-69) | Unchanged |
| Import/export | `algevia-batch` JSON files, re-verified on import | Unchanged; plus a portable `algevia-personal` export of private records |

## 2. Components

```mermaid
flowchart LR
  subgraph Browser["Browser (PWA, origin hussamaltalhi.github.io)"]
    UI["React app (unchanged pages)"]
    ENG["Engines + verifiers (unchanged)"]
    LS["LocalStorage: settings, favourites (unchanged)"]
    CA["Cache API via sw.js: shell, fonts, datasets (unchanged)"]
    IDB["IndexedDB algevia-personal: records + outbox (new, opt-in)"]
    SYNC["src/cloud: sync client + sign-in (new, lazy, default off)"]
  end
  subgraph Pages["GitHub Pages (public)"]
    STATIC["index.html, JS, CSS, fonts, JSON corpus"]
  end
  subgraph CF["Cloudflare (owner account, Free plan)"]
    W["Worker algevia-api (TypeScript, /v1)"]
    D1[("D1: private learning records")]
  end
  GH["GitHub OAuth (owner sign-in only)"]
  UI --> ENG
  UI --> LS
  UI --> CA
  STATIC --> CA
  UI --> SYNC --> IDB
  SYNC -- "HTTPS, Authorization: Bearer" --> W --> D1
  W -- "code exchange, GET /user" --> GH
```

- **Frontend module `app/frontend/src/cloud/`** (CL-003/CL-004): sign-in hand-off, IndexedDB store, outbox, sync
  loop, personal-data export. Loaded with a dynamic `import()` only when the build has an API origin *and* the owner
  switched cloud features on in Settings. Existing pages keep working if the module never loads. **CL-003
  (implemented):** `config.ts` (build constant `__ALGEVIA_API_ORIGIN__`, LocalStorage switch `algevia:v2:cloud`),
  `session.ts` (sign-in, refresh, sign-out, status; IndexedDB `algevia-personal` store `auth`) and the Settings card
  `src/ui/pages/CloudSection.tsx`. In a default build the constant is `""`, so the card and the module are removed
  by the bundler (`audit-public.ts` checks this).
- **Worker package `cloud/worker/`** at the repository root (created in CL-002, local only): its own `package.json`
  and lockfile, `wrangler.jsonc` (local-only, `CLOUD_MODE` off), `src/`, `migrations/`, `test/`, `scripts/`. Separate from `app/frontend` so the app's runtime dependency tree, licence report and
  public build stay database-free.
- **D1 database** `algevia-personal` (one database, ≤ 500 MB on the Free plan — `COST_AND_CAPACITY.md`).
- **GitHub OAuth App** used only to prove "this is the owner" (`AUTHENTICATION.md`); not registered yet — the
  owner's steps are in `GITHUB_OAUTH_SETUP.md`. CL-003 Worker code: `src/signin.ts`, `auth.ts`, `github.ts`,
  `crypto.ts`, migration `0002_auth.sql`.

## 3. Trust boundaries

```mermaid
flowchart TB
  P["Public, untrusted: anyone on the Internet"] -->|"static files only"| GP["GitHub Pages"]
  P -->|"any HTTP request"| W["Worker: every /v1 route except health and sign-in requires a valid owner session"]
  B["Owner's browser (trusted only after sign-in)"] -->|"Bearer session token"| W
  W -->|"prepared statements"| D["D1 (private)"]
  S["Secrets: Cloudflare secret store only"] --> W
  R["Public GitHub repository"] -. "never contains secrets, owner id, database exports" .-> W
```

1. **Public frontend.** Everything on GitHub Pages is public, including the Worker URL once configured. Security never
   depends on hiding it.
2. **Worker edge.** The Worker trusts nothing in a request: CORS is a browser courtesy, not access control. Every
   private route verifies the access token's HMAC and then its session row and epoch in D1 (CL-003, D-54), and every
   payload is validated server-side.
3. **D1.** Reached only through the Worker binding with prepared statements. No public D1 access path.
4. **Secrets.** The GitHub client secret, the owner's GitHub user id, the state key and the access-token key are
   Worker secrets (`wrangler secret put`; locally the git-ignored `.dev.vars`), never in Git, never in the frontend
   bundle (`GITHUB_OAUTH_SETUP.md` §2).
5. **Anonymous vs. signed-in.** Anonymous offline practice never touches the cloud module; a signed-in session can
   read and write only private learning records, never the corpus.

## 4. Configuration and "default off"

| Layer | Default | How it turns on |
|---|---|---|
| Build | No `ALGEVIA_API_ORIGIN` → the cloud module is not reachable, CSP is unchanged, the public site behaves exactly as today | CL-005: owner sets a repository *variable* (not a secret — the URL is public) that the Pages workflow passes to `vite build`; `vite.config.ts` validates it as an `https` origin and appends it to `connect-src` |
| Runtime | Settings → "Personal history and sync": **off** | Owner opts in; local history (IndexedDB) can be used without signing in; sync additionally needs sign-in |
| Worker | `CLOUD_MODE=off` until CL-005 sign-off | `read-only` (pull/export only) or `on`; also the emergency switch (`BACKUP_AND_RESTORE.md` §6) |

## 5. Architectural assumptions that conflict with O-09 (found in CL-001)

Each item lists the source and how CL-001 resolves it; the code-level items are tasks in `IMPLEMENTATION_PLAN.md`.

| # | Assumption | Source | Resolution |
|---|---|---|---|
| 1 | "No database of any kind, no IndexedDB, no server, no external requests" | `.claude/skills/offline-architecture/SKILL.md`, `docs/FILE_STORAGE_ARCHITECTURE.md`, `docs/OFFLINE_OPERATION.md`, `docs/ARCHITECTURE.md`, `README.md` | Skill rewritten for O-09 (exception scoped to `src/cloud/` + `cloud/worker/`); docs point here. The corpus rule is unchanged |
| 2 | CSP `connect-src 'self' blob:` | `app/frontend/vite.config.ts` | **Done in CL-003:** `ALGEVIA_API_ORIGIN` validated as one https origin and appended to `connect-src`; no wildcard; unchanged when unset (unit test `api-origin.test.ts`, audit check) |
| 3 | "No IndexedDB": the traceability matrix describes an `indexedDB.databases()` check, but no tracked test asserts it (only a one-off audit script did) | `docs/REQUIREMENTS_TRACEABILITY.md` | **Done in CL-002:** `app.spec.ts` "cloud features are off by default" asserts the unchanged CSP, no IndexedDB database and no cross-origin request after practising, generating, settings and a reload |
| 4 | `verify-deployment.mjs` fails on any external reference | `app/frontend/scripts/verify-deployment.mjs` | Remains true for `src`/`href`; CL-005 adds a check that `connect-src` lists at most the configured origin |
| 5 | Favourites store `{id, category, seed?, difficulty?}` without fingerprint or generator version | `app/frontend/src/settings/store.ts` | Migration (CL-004) resolves each favourite against the published record or its regeneration before it is synced; unresolved ones stay local and are listed |
| 6 | Settings mix device-specific values (UI scale, density, font sizes) with personal ones (language) | `app/frontend/src/settings/store.ts` | Only an allow-list of keys syncs (`OFFLINE_SYNC.md` §9) |
| 7 | The app does not grade answers; the learner writes on paper | `README.md` ("designed for solving on paper"), practice views | Attempt outcomes are self-reported, and "answer revealed" is recorded separately — never counted as correct (CL-006) |
| 8 | Licence check claims "no database packages in the runtime tree" | `app/frontend/scripts/license-report.mjs` | Stays true for `app/frontend`; the Worker gets its own licence report (CL-002) |
| 9 | Public artifact audit knows only the static build | `app/frontend/scripts/audit-public.ts` | **Done in CL-002** (`cloud/worker/scripts/check-hygiene.mjs`, CI job `worker`, gate `whygiene`) — repository checks: no `.dev.vars*`, `.env*`, `*.sql` exports, Wrangler state or tokens tracked |
| 10 | `regression-gate` had no rule for a future `src/cloud/` path | `.claude/skills/regression-gate/scripts/affected-checks.mjs` | Rule added in CL-001 (typecheck, unit, build, audit, E2E) |
| 11 | Browser storage is private to the app | GitHub Pages serves every project of the account from one origin, `hussamaltalhi.github.io` (two Pages sites on 2026-12-09) | Stored credentials are made useless elsewhere (15-minute in-memory access token, rotating refresh token signed with a non-extractable key, reuse revokes); residual in-browser risk accepted as an owner condition (`AUTHENTICATION.md` §5) |
| 12 | The settings export is a backup of favourites; import merges | `app/frontend/src/ui/pages/SettingsPage.tsx` (`algevia-settings.json`, import replaces all favourites) | Used as the "export first" copy; the sync mirror treats a mass removal from an import as something to confirm (`OFFLINE_SYNC.md` §9) |

## 6. Non-goals

Multi-user accounts, public registration, roles, sharing, payments, analytics or telemetry, server-side rendering,
moving pages off GitHub Pages, a custom domain (not purchased; Cloudflare recommends routes/custom domains for
production — accepted for a personal API, see `SECURITY_AND_PRIVACY.md` §3), AI services, uploading books, the legacy
archive or any private folder (R-002 remains a separate, open task).
