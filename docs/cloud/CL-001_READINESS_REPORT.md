# CL-001 readiness report — architecture, readiness and engineering skills

Date: 2026-12-09 (final review the same day) · Branch: `cl-001-architecture-readiness`, pushed to the branch of draft
PR #1, `docs/cloud-personal-learning-roadmap` · Scope: documentation and project skills only.

## 1. Result

**PASS WITH CONDITIONS.** The architecture, schema, sign-in, sync, security, backup and capacity designs are complete,
were reviewed independently, and the 20 defects found were fixed (§3). Nothing in the application, data or
infrastructure changed. **No condition blocks CL-002**, which needs no Cloudflare access; the conditions are owner
decisions and verifications that block later tasks or production (§7).

## 2. Baseline inspected

| Item | Finding |
|---|---|
| Repository | `main` = `b952ca2` (AUD-028 merge, released 2026-12-04, live smoke 15/15); one older stash and unrelated local branches left untouched |
| PR #1 at the start | Draft, open, base `main` @ `b952ca2`, head `438eabb`, 4 commits, 4 files, mergeable (`clean`); CI on `438eabb`: push run 48260461249 and pull-request run 48260514292 both **success** |
| Settings and favourites | `app/frontend/src/settings/store.ts`: LocalStorage `algevia:v2:settings`, `:favorites` (≤ 2,000 `{id, category, seed?, difficulty?}`, no fingerprint), `:recent`; quota errors ignored silently. Settings export/import: `SettingsPage.tsx` (`algevia-settings.json`; import replaces all favourites) |
| Service worker | `app/frontend/public/sw.js`: returns early for non-GET and cross-origin requests — API traffic would never be cached |
| CSP | `app/frontend/vite.config.ts`: `connect-src 'self' blob:`, production builds only |
| IndexedDB guard | None in tracked tests: no file under `app/frontend/tests` mentions IndexedDB (the traceability matrix cites a one-off audit probe) |
| Shared origin | Every Pages site of the account is served from `https://hussamaltalhi.github.io`; on 2026-12-09 two public repositories had Pages (`Algevia`, `first`) |
| Exercise identity | `id` (`C01-A-L1-000001`), `fingerprint` (16 hex), `seed`, `generatorVersion` (`C01-A@2.1.0`), `schemaVersion`; dataset `2.1.0`; on-demand ids `<prefix><cat>-L<n>-<fingerprint>` |
| Skills | 7 before (`algevia-audit`, `algevia-pdf`, `algevia-ux`, `math-integrity`, `offline-architecture`, `pages-release`, `regression-gate`) |

Conflicts with O-09 and how they are resolved: `docs/cloud/ARCHITECTURE.md` §5 (12 items).
Not inspected, by instruction: legacy browser profiles, credentials, unrelated personal files.

## 3. Final review and corrections (2026-12-09)

A reviewer that had not seen the design reasoning read the whole diff against the existing code. All 20 findings
were checked and resolved in the documents (decision D-52):

| # | Severity | Finding | Resolution |
|---|---|---|---|
| 1 | High | Pull skipped records with pending outbox entries but moved the checkpoint past them; a later `superseded` dropped the change and the newer server value never arrived | Push until the outbox is empty before pulling; `superseded`/`conflict` return the server row, applied locally (`OFFLINE_SYNC.md` §5, `API_DESIGN.md` §4) |
| 2 | High | `410` loop: the cure "pull from `since=0`" also returned `410` once tombstones were pruned | `since=0` is a snapshot without tombstones that never returns `410` (`API_DESIGN.md` §5) |
| 3 | High | A D1 restore rolled back `meta.rev`; devices ahead of it would miss new writes and the server would lose data synced after the restore point | `meta.epoch` bumped on restore, `meta.rev` raised; devices re-push and re-snapshot (`OFFLINE_SYNC.md` §7, `BACKUP_AND_RESTORE.md` §3) |
| 4 | High | "Token readable only by the cloud module" was false: all Pages sites of the account share one origin | Stated as a fact; 15-minute in-memory access token, rotating refresh token signed by a non-extractable key, reuse revokes; residual risk is an owner condition (`AUTHENTICATION.md` §2, §5) |
| 5 | Medium | Roadmap CL-003 asks for short-lived credentials; the design had 30/90-day bearer tokens | Access tokens now last 15 minutes |
| 6 | Medium | Coalescing could move a parent after its children; a foreign-key failure would abort the whole batch forever | Coalesce into the earliest entry; parents checked before the batch, missing ones `rejected` per mutation |
| 7 | Medium | `mutations.status` lacked `superseded`; `rejected` contradicted "malformed → 400" | Mutation log removed; `400` for malformed requests, `rejected` for well-formed but inapplicable mutations (`DATABASE_DESIGN.md` §7) |
| 8 | Medium | After 180-day pruning a long-offline device could resurrect deleted records | Mutations older than `meta.horizon_time` are `rejected` → `needs_attention` |
| 9 | Low | Last-writer-wins SQL compared only `changed_at` | Tuple `(changed_at, device_id)` |
| 10 | Medium | Claimed an existing E2E IndexedDB guard; none exists | Reworded everywhere; CL-002 adds it to `app.spec.ts` |
| 11 | Low | Wrong export named for favourites | `algevia-settings.json`; import mass-removal is confirmed, never silent |
| 12 | Medium | Read estimate (8/attempt) disagreed with its table; 1,000 attempts × 1.5 min > 24 h | Recomputed (§5 of `COST_AND_CAPACITY.md`); 1,000/day labelled a stress bound |
| 13 | — | Change feed used a 9-way `UNION ALL`; D1 allows at most 5 `SELECT` terms per compound statement (re-read on the D1 limits page, modified 2026-11-30) | One statement per table in a read `batch()` (one query against the 50-per-invocation limit — same page: "a `db.batch()` call counts as a single query") |
| 14 | Low | `/health` claimed a schema number without a D1 query | Build constant; `meta.schema` removed |
| 15 | Low | Wrong cross-reference; roadmap wording on environments, "saved results", favourites in CL-010 | Fixed or clarified in `IMPLEMENTATION_PLAN.md` |
| 16 | Medium | Indexes with no server query | `attempts_ref_time`, `attempts_session`, `notes_ref` dropped |
| 17 | Medium | `mutations` idempotency log unnecessary (≈ half the writes per attempt) | Removed; idempotency by construction + stored `mutation_id` |
| 18 | Low | `devices` table and endpoints for one owner | Removed; a signed-in browser is a `sessions` row with a label |
| 19 | Low | Client-chosen device id could claim a revoked device; `403 device revoked` unreachable; unauthenticated-write wording | Session ids issued by the Worker; `403 device revoked` removed; wording fixed |
| 20 | Low | Storage-library rule differed between `offline-architecture` and `algevia-sync` | One rule: no library; changing it needs an owner decision that updates both skills |

Proportionality after the review: 13 tables (each created by the phase that needs it), 10 endpoints, no device
registry, no mutation log, one index per synced table plus two unique keys for lookups; derived views stay in the browser.
Remaining non-trivial mechanisms (refresh rotation with a signing key, epoch) each close a concrete data-loss or
credential-theft path named above.

## 4. Official documentation checked (2026-12-09)

| Topic | URL | Page modified |
|---|---|---|
| Workers limits | https://developers.cloudflare.com/workers/platform/limits/ | 2026-11-25 |
| Workers pricing | https://developers.cloudflare.com/workers/platform/pricing/ | 2026-12-08 |
| Worker secrets | https://developers.cloudflare.com/workers/configuration/secrets/ | 2026-11-30 |
| GitHub Actions + Wrangler | https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/ | 2026-10-18 |
| workers.dev | https://developers.cloudflare.com/workers/configuration/routing/workers-dev/ | 2026-11-06 |
| Rate Limiting binding | https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ | 2026-11-12 |
| CORS example | https://developers.cloudflare.com/workers/examples/cors-header-proxy/ | 2026-10-08 |
| D1 limits (re-read in the final review) | https://developers.cloudflare.com/d1/platform/limits/ | 2026-11-30 |
| D1 pricing | https://developers.cloudflare.com/d1/platform/pricing/ | 2026-10-30 |
| D1 Time Travel | https://developers.cloudflare.com/d1/reference/time-travel/ | 2026-12-08 |
| D1 migrations | https://developers.cloudflare.com/d1/reference/migrations/ | 2026-12-08 |
| D1 local development | https://developers.cloudflare.com/d1/best-practices/local-development/ | 2026-12-08 |
| D1 import/export | https://developers.cloudflare.com/d1/best-practices/import-export-data/ | 2026-12-08 |
| D1 Worker API (re-read in the final review) | https://developers.cloudflare.com/d1/worker-api/d1-database/ | 2026-12-08 |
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

Not stated in the documentation and therefore not relied on: the Rate Limiting binding's availability on the Free
plan; whether the daily request quota is account-wide (treated as shared until CL-005 confirms); a cap on statements
per `batch()` (CL-002 measures a ~250-statement batch).

## 5. Deliverables

`docs/cloud/ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `AUTHENTICATION.md`, `API_DESIGN.md`, `OFFLINE_SYNC.md`,
`SECURITY_AND_PRIVACY.md`, `BACKUP_AND_RESTORE.md`, `COST_AND_CAPACITY.md`, `IMPLEMENTATION_PLAN.md`, this report.
Skills: new `algevia-cloud`, `algevia-d1`, `algevia-sync`; updated `offline-architecture`, `regression-gate` (+ rule for
`app/frontend/src/cloud/`), `algevia-ux`, `algevia-audit`. Docs: `CLAUDE.md`, `docs/ROADMAP.md`, `docs/DECISION_LOG.md`
(D-48…D-52), `docs/REQUIREMENTS_TRACEABILITY.md`, `docs/SKILLS.md`, `docs/NEXT_STEPS.md`, `docs/PROGRESS.md`,
`docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/FILE_STORAGE_ARCHITECTURE.md`, `docs/OFFLINE_OPERATION.md`.

## 6. Validation (actually run)

Full regression gate, `node .claude/skills/regression-gate/scripts/affected-checks.mjs --full --run`, run twice on
2026-12-09 (Windows, Node 24, Edge for E2E): before the review (head `1d28ba8`) and again on the corrected working
tree. In the second run the clean-tree row failed because five documents were still being edited during the run (the
files it listed were exactly those edits); `affected-checks.mjs --run` on the final tree then passed skill lint and
clean tree. Results of both runs:

| Check | Result | Evidence |
|---|---|---|
| typecheck, lint, format | PASS | exit 0 |
| unit / property / integrity | PASS | 21 files, 298/298 tests |
| corpus inventory | PASS | 240 files, 51,000 records, 0 violations (counts, quotas, duplicates, integer answers, SHA-256) |
| data schemas | PASS | exit 0 |
| SymPy verification | PASS | 51,000 of 51,000 checked, 0 failed (SymPy 1.14.0) |
| worked steps | PASS | 51,000 records, 406,094 steps, 0 failures |
| pytest (tooling) | PASS | 20 passed |
| build, public artifact audit, licences | PASS | exit 0 |
| E2E (Arabic/English, offline, layout, robustness, mixed practice) | PASS | 50/50 |
| skill + workflow lint | PASS | 10 skills, 0 warnings |
| clean tree | PASS | the checks changed no file |

Additional checks:
- `git diff origin/main` lists no file under `app/`, `scripts/`, `tests/`, `data/` or `.github/`; the Git tree hashes
  of `app/frontend/public/data` (`9558ff9`) and `app/frontend/src` (`342166b`) are identical on `main` and the PR
  branch, so the 51,000 exercises, their ids, fingerprints, answers and steps, and all runtime code are byte-identical.
- Secret and identifier scan of every added line (token shapes, private keys, e-mail addresses, local paths,
  `api_key`/`password`/`client_secret` assignments): no match.
- Every repository path referenced in backticks in `docs/cloud/*.md` exists (script check).

Not run / not verifiable in CL-001: Mermaid diagrams were not rendered by a tool (syntax reviewed by reading); no Worker,
D1, OAuth or sync code exists to test; real-device iOS behaviour; Cloudflare account state.

## 7. Conditions

| # | Condition | Class | Needed before | Recommendation |
|---|---|---|---|---|
| 1 | Sign-in provider | Blocks CL-003 (not CL-002) | CL-003 | GitHub OAuth App; Google OIDC fallback |
| 2 | Register the GitHub OAuth App (owner action; callback URL known once the Worker name is chosen) | Blocks the live sign-in test and production | CL-003 live test / CL-005 | — |
| 3 | Accept the shared-origin residual risk: any script on a page of `hussamaltalhi.github.io` can act inside the owner's browser while it runs; keep the account's other Pages sites free of third-party scripts | Blocks production only | CL-005 | Accept; or move Algevia to its own origin later |
| 4 | Synced-settings allow-list | Blocks CL-004 | CL-004 | `docs/cloud/OFFLINE_SYNC.md` §9 |
| 5 | Which Cloudflare account (does it host Siravio or anything else?) | Blocks production only | CL-005 | A separate Free account for Algevia |
| 6 | Measurements the docs do not state: `batch()` with ~250 statements, CPU per push, row sizes | Verified in CL-002 (part of its scope, not a precondition) | CL-002 exit | Push cap drops to 50 if needed |
| 7 | Real-device test of sign-in from an installed iOS/iPadOS web app | Blocks production only | CL-003/CL-005 | Copy-code fallback if needed |
| 8 | Attempt outcomes; whether "revealed" may ever count as correct | Non-blocking until CL-006 | CL-006 | Never |
| 9 | Archival rule when the database passes 300 MB | Non-blocking (years away) | before 60 % use | Second archive database after export |
| 10 | Report language: `CLAUDE.md` says Arabic; the CL-001 brief asks for English | Non-blocking | any time | Owner to confirm which rule `CLAUDE.md` should state |
| 11 | R-002 off-device backup of the legacy archive (separate, still open; D1 is not a backup destination for it) | Non-blocking for the cloud track | independent | One copy of the verified 168 MB zip |

## 8. Risks

| Risk | Mitigation |
|---|---|
| Script on another page of the shared origin | Credentials useless elsewhere; reuse revokes; condition 3 |
| iOS installed web app may finish OAuth in Safari | Real-device test; copy-code fallback |
| Safari evicts site storage after inactivity | Sync + `persist()` + export prompts; outbox warnings |
| Shared Cloudflare account quotas | Separate account (condition 5) |
| 500 MB per-database cap at heavy use (≈ 4 years at 1,000 attempts/day, estimate) | Monitoring thresholds and archival plan |
| Restore loses server-only data after the restore point | Epoch protocol re-pushes everything devices hold; regular exports |
| workers.dev is not the production setup Cloudflare recommends | Accepted (no domain purchase); revisit if a domain is ever approved |
| Design estimates may be wrong | CL-002 measures sizes, CPU and batch size; CL-006 measures real use |

## 9. Production

Untouched: no Cloudflare resource, Worker, D1 database, secret, OAuth App, domain or paid service was created; no push
to `main`; no deployment triggered; GitHub Pages still serves `b952ca2`.

## 10. Next implementation task

**CL-002 — local Worker and D1 foundation** (`docs/cloud/IMPLEMENTATION_PLAN.md` §2): `cloud/worker/` package,
migration 0001 (`meta` with `rev`, `epoch`, horizon), router + validation + CORS + security headers + `/v1/health`,
Vitest on local D1 with synthetic fixtures, CI job without Cloudflare credentials, `.gitignore` additions, the
default-off E2E guard (no IndexedDB, no cross-origin request), and measured row sizes, CPU time and batch size.
