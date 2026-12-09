# CL-001 readiness report — architecture, readiness and engineering skills

Date: 2026-12-09 · Branch: `cl-001-architecture-readiness` (based on the head `438eabb` of draft PR #1,
`docs/cloud-personal-learning-roadmap`) · Scope: documentation and project skills only.

## 1. Result

**PASS WITH CONDITIONS.** The architecture, schema, sign-in, sync, security, backup and capacity designs are complete
and consistent with O-09 and every preserved requirement; the skills and the regression gate are reconciled; nothing
in the application, data or infrastructure changed. CL-002 can start without any Cloudflare access. The conditions are
owner decisions needed **before CL-003/CL-005** (§6), not blockers for CL-002.

## 2. Baseline inspected

| Item | Finding |
|---|---|
| Repository | `main` = `b952ca2` (AUD-028 merge, released 2026-12-04, live smoke 15/15); working tree clean; one older stash and unrelated local branches left untouched |
| PR #1 | Draft, open, base `main` @ `b952ca2`, head `438eabb`, 4 commits, 4 files, mergeable (`clean`), no comments; CI on `438eabb`: push run 48260461249 and pull-request run 48260514292 both **success** (Web and Mathematics jobs), checked through the public GitHub API |
| Settings and favourites | `app/frontend/src/settings/store.ts`: LocalStorage `algevia:v2:settings`, `:favorites` (≤ 2,000 `{id, category, seed?, difficulty?}`, no fingerprint), `:recent`; quota errors ignored silently |
| Service worker | `app/frontend/public/sw.js`: returns early for non-GET and cross-origin requests — API traffic would never be cached |
| CSP | `app/frontend/vite.config.ts`: `connect-src 'self' blob:`, production builds only |
| Public artifact audit | `app/frontend/scripts/audit-public.ts`: extension allow-list, private-path, secret-like and CDN patterns |
| Exercise identity | `id` (`C01-A-L1-000001`), `fingerprint` (16 hex), `seed`, `generatorVersion` (`C01-A@2.1.0`), `schemaVersion`; dataset `2.1.0` in `public/data/manifest.json`; on-demand ids `<prefix><cat>-L<n>-<fingerprint>` |
| Verification and gates | SymPy corpus verification, `verify_steps.py`, Vitest, Playwright, schema validation, `affected-checks.mjs`, `lint-skills.mjs`, CI `ci.yml` (validation only) and `deploy-pages.yml` (main only) |
| Skills | 7 before (`algevia-audit`, `algevia-pdf`, `algevia-ux`, `math-integrity`, `offline-architecture`, `pages-release`, `regression-gate`) |

Conflicts with O-09 found and how they are resolved: `docs/cloud/ARCHITECTURE.md` §5 (10 items).
Not inspected, by instruction: legacy browser profiles, credentials, unrelated personal files.

## 3. Official documentation checked (2026-12-09)

| Topic | URL | Page modified |
|---|---|---|
| Workers limits | https://developers.cloudflare.com/workers/platform/limits/ | 2026-11-25 |
| Workers pricing | https://developers.cloudflare.com/workers/platform/pricing/ | 2026-12-08 |
| Worker secrets | https://developers.cloudflare.com/workers/configuration/secrets/ | 2026-11-30 |
| GitHub Actions + Wrangler | https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/ | 2026-10-18 |
| workers.dev | https://developers.cloudflare.com/workers/configuration/routing/workers-dev/ | 2026-11-06 |
| Rate Limiting binding | https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ | 2026-11-12 |
| CORS example | https://developers.cloudflare.com/workers/examples/cors-header-proxy/ | 2026-10-08 |
| D1 limits | https://developers.cloudflare.com/d1/platform/limits/ | 2026-11-30 |
| D1 pricing | https://developers.cloudflare.com/d1/platform/pricing/ | 2026-10-30 |
| D1 Time Travel | https://developers.cloudflare.com/d1/reference/time-travel/ | 2026-12-08 |
| D1 migrations | https://developers.cloudflare.com/d1/reference/migrations/ | 2026-12-08 |
| D1 local development | https://developers.cloudflare.com/d1/best-practices/local-development/ | 2026-12-08 |
| D1 import/export | https://developers.cloudflare.com/d1/best-practices/import-export-data/ | 2026-12-08 |
| D1 Worker API | https://developers.cloudflare.com/d1/worker-api/d1-database/ | 2026-12-08 |
| Access, self-hosted apps | https://developers.cloudflare.com/cloudflare-one/applications/configure-apps/self-hosted-public-app/ | 2026-12-08 |
| Access and CORS | https://developers.cloudflare.com/cloudflare-one/identity/authorization-cookie/cors/ | 2026-11-17 |
| Zero Trust plans | https://www.cloudflare.com/plans/zero-trust-services/ | — |
| GitHub OAuth web flow | https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps | — |
| GitHub `GET /user` | https://docs.github.com/en/rest/users/users#get-the-authenticated-user | — |
| GitHub OAuth scopes | https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps | — |
| Google OpenID Connect | https://developers.google.com/identity/openid-connect/openid-connect | — |
| Third-party cookies | https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/Third-party_cookies | 2026-06-15 |
| WebAuthn L3 RP ID | https://www.w3.org/TR/webauthn-3/#relying-party-identifier | Recommendation 2026-08-25 |
| Public Suffix List | https://publicsuffix.org/list/public_suffix_list.dat | version 2026-12-07 |

Figures used: `docs/cloud/COST_AND_CAPACITY.md` §1. Not stated in the documentation and therefore not relied on: the
Rate Limiting binding's availability on the Free plan; whether the daily request quota is account-wide (treated as
shared until CL-005 confirms).

## 4. Deliverables

`docs/cloud/ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `AUTHENTICATION.md`, `API_DESIGN.md`, `OFFLINE_SYNC.md`,
`SECURITY_AND_PRIVACY.md`, `BACKUP_AND_RESTORE.md`, `COST_AND_CAPACITY.md`, `IMPLEMENTATION_PLAN.md`, this report.
Skills: new `algevia-cloud`, `algevia-d1`, `algevia-sync`; updated `offline-architecture`, `regression-gate` (+ rule for
`app/frontend/src/cloud/`), `algevia-ux`, `algevia-audit`. Docs: `CLAUDE.md`, `docs/ROADMAP.md`, `docs/DECISION_LOG.md`
(D-48…D-51), `docs/REQUIREMENTS_TRACEABILITY.md`, `docs/SKILLS.md`, `docs/NEXT_STEPS.md`, `docs/PROGRESS.md`,
`docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/FILE_STORAGE_ARCHITECTURE.md`, `docs/OFFLINE_OPERATION.md`.

## 5. Validation (actually run)

Full regression gate, `node .claude/skills/regression-gate/scripts/affected-checks.mjs --full --run`, on the
working tree of this branch (before the readiness report and the progress entry were added — both are
documentation), 2026-12-09, Windows, Node 24, Edge for E2E:

| Check | Result | Evidence |
|---|---|---|
| typecheck | PASS | exit 0, 6.3 s |
| lint | PASS | exit 0, 10.3 s |
| format | PASS | exit 0, 2.9 s |
| unit / property / integrity | PASS | 21 files, 298/298 tests |
| corpus inventory | PASS | 240 files, 51,000 records, 0 violations (counts, quotas, duplicates, integer answers, SHA-256) |
| data schemas | PASS | exit 0 |
| SymPy verification | PASS | 51,000 of 51,000 checked, 0 failed (SymPy 1.14.0) |
| worked steps | PASS | 51,000 records, 406,094 steps, 0 failures |
| pytest (tooling) | PASS | 20 passed |
| build | PASS | exit 0 |
| public artifact audit | PASS | exit 0 |
| licences | PASS | exit 0 |
| E2E (Arabic/English, offline, layout, robustness, mixed practice) | PASS | 50/50 |
| skill + workflow lint | PASS | 10 skills, 0 warnings; `ci.yml`, `deploy-pages.yml` |
| clean tree | PASS | the checks changed no file |

Additional checks:
- `git diff origin/main -- app/` is empty: no application code, test, script, schema or published data file changed,
  so published checksums are unchanged by construction (and re-verified by the inventory row above).
- Secret and identifier scan of every added line (GitHub/AWS/OpenAI token shapes, private keys, e-mail addresses,
  the legacy Windows user name, local Windows paths, `api_key`/`password`/`client_secret` assignments): no match.
- `git status`: no private folder, `.dev.vars`, `.env`, database file or export staged.
- Every repository path referenced in backticks in `docs/cloud/*.md` exists (script check).
- New gate rule: `affected-checks.mjs --files app/frontend/src/cloud/x.ts,cloud/worker/src/index.ts` plans typecheck,
  lint, format, unit, build, audit and E2E for the first and lists the second for manual review.

Not run / not verifiable in CL-001: Mermaid diagrams were not rendered by a tool (syntax reviewed by reading); no Worker,
D1, OAuth or sync code exists to test; real-device iOS behaviour; Cloudflare account state. After the gate, only
documentation changed (this report and `docs/PROGRESS.md`); the skill lint and clean-tree checks were re-run on the final
tree before committing.

## 6. Owner decisions needed (none blocks CL-002)

| # | Decision | Needed before | Recommendation |
|---|---|---|---|
| 1 | Which Cloudflare account (does it host Siravio or anything else?) | CL-005 | A separate Free account for Algevia |
| 2 | Sign-in provider | CL-003 | GitHub OAuth App (Google OIDC as fallback) |
| 3 | Register the GitHub OAuth App (owner action; callback URL known after CL-005 naming) | CL-003 live test / CL-005 | — |
| 4 | Synced-settings allow-list | CL-004 | `docs/cloud/OFFLINE_SYNC.md` §8 |
| 5 | Attempt outcomes and whether "revealed" may ever count as correct | CL-006 | Never |
| 6 | Archival rule when the database passes 300 MB | before 60 % use | Second archive database after export |
| 7 | Language of progress reports: `CLAUDE.md` still says Arabic; the CL-001 brief asks for English only | now | Owner to confirm which rule `CLAUDE.md` should state |
| 8 | R-002 off-device backup (separate, still open) | independent | One copy of the verified 168 MB zip |

## 7. Risks

| Risk | Mitigation |
|---|---|
| iOS installed web app may finish OAuth in Safari | Real-device test in CL-003; copy-code fallback |
| Safari evicts site storage after inactivity | Sync + `persist()` + export prompts; outbox warnings |
| Shared Cloudflare account quotas | Separate account (decision 1) |
| 500 MB per-database cap at heavy use (≈ 3.3 years at 1,000 attempts/day, estimate) | Monitoring thresholds and archival plan |
| workers.dev is not the production setup Cloudflare recommends | Accepted (no domain purchase); cookies isolated by the PSL; revisit if a domain is ever approved |
| Design estimates may be wrong | CL-002 measures row sizes and CPU time; CL-006 measures real use |
| Token in browser storage exposed by an XSS | Strict CSP, no third-party scripts, notes as plain text, revocation |

## 8. Production

Untouched: no Cloudflare resource, Worker, D1 database, secret, OAuth App, domain or paid service was created; no push
to `main`; no deployment triggered; GitHub Pages still serves `b952ca2`.

## 9. Next implementation task

**CL-002 — local Worker and D1 foundation** (`docs/cloud/IMPLEMENTATION_PLAN.md` §2): `cloud/worker/` package,
migration 0001, router + validation + CORS + security headers + `/v1/health`, Vitest on local D1 with synthetic
fixtures, CI job without Cloudflare credentials, `.gitignore` additions, measured row sizes and CPU time.
