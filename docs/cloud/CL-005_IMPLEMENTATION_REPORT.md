# CL-004 security closure (D-56) and CL-005 local preparation (D-57) — report

Date: 2026-12-09. Brief: "Algevia — CL-004 Security Closure and CL-005". Scope authorised: security corrections and
CL-005 local implementation and preparation. **Not done, by instruction:** no Cloudflare resource, Worker deployment,
remote D1, GitHub OAuth App, real credential, paid service, upload of private or personal data, corpus change,
merge into `main` or CL-006.

## 1. Executive verdict

- **CL-003/CL-004 credential storage: closed.** No credential is stored in the browser any more. Sessions live in the
  signing-in tab's memory, refresh rotation and reuse detection stay on the server, and the custom proof-of-possession
  scheme is gone. Offline practice, personal records and the sync queue are unaffected.
- **CL-005: ready for the owner's remote steps.** Configuration, preflight, smoke test, backup tooling, a real local
  backup-and-restore drill, verified limits and the release guide are done. Production readiness now depends only on
  the staging and production checklists in `CL-005_RELEASE_GUIDE.md`, which need real resources and the owner.

## 2. Original credential-storage assessment

Details: `AUTHENTICATION.md` §8. Summary:
- The refresh token was **Algevia-issued** (not GitHub's), 32 random bytes, hashed in D1, rotated, 30 days idle and
  90 days absolute.
- It was sender-constrained by a **custom** ECDSA P-256 signature, **not DPoP**, using a **device-specific,
  non-extractable Web Crypto key**, which is not a server secret.
- The token and the key were both in IndexedDB `auth`. Script on the shared `hussamaltalhi.github.io` origin could
  use them in place, and a copied profile carried both.
- Server secrets and the GitHub token never reached the browser.

## 3. Implemented security corrections

- **Memory-only session:** `src/cloud/session.ts` keeps the session only in the memory of the tab that signed in.
  Other tabs borrow access tokens over a same-origin BroadcastChannel, and only the holder refreshes.
- **Old storage removed:** IndexedDB v3 deletes the `auth` store, and `purgeLegacyCredentials()` runs on load.
- **Worker migration 0004:** `sessions` loses `key_jwk` and gains `prev_refresh_hash`. Reusing the previous token
  revokes the session; any other wrong token has no effect.
- **Limits:** 4 h idle and 12 h absolute, with strict request bodies.
- **Custom scheme removed:** the custom signature and `public_key` are gone.
- **Sync:** a cycle is re-run when a sign-in arrives during a running cycle.
- **UI:** one new bilingual note says the sign-in lasts only while the tab is open.

## 4. Final token and key storage locations

| Item | Where |
|---|---|
| GitHub client secret, `STATE_KEY`, `ACCESS_KEY`, `OWNER_GITHUB_ID` | Worker secrets (Cloudflare) only; locally the git-ignored `.dev.vars` |
| GitHub user token | Worker memory during the callback, then revoked; never stored |
| Refresh token, session id | Memory of the signing-in tab; D1 stores only SHA-256 hashes (current and previous) |
| Access token (15 min) | Memory of the signing-in tab, lent to same-origin tabs on request |
| PKCE verifier | `sessionStorage` during sign-in only (≤ 10 min), removed when redeemed |
| Device keys | None |
| IndexedDB, LocalStorage, Cache API | No credential (asserted by E2E after sign-in, refresh, sign-out and expiry) |
| Cloudflare deploy token | Owner's release shell only (`$env:CLOUDFLARE_API_TOKEN`), short TTL; no CI |

## 5. Remaining trade-offs

- **Sign-in is needed more often:** after every reload, restart or closed tab, and every 12 hours.
- **Shared origin:** a script on the shared Pages origin can still read personal records. While the signed-in tab is
  open, it can also borrow 15-minute access tokens.
- **Single holder:** if the holding tab closes, the other tabs need a new sign-in.
- **No rate limiter in the Worker** (D-57).
- **Not tested on a real device:** the installed iOS web-app redirect.

## 6. CL-003/CL-004 closure

CL-003 condition (g) (live sign-in on Pages and from the iOS web app) moved to the CL-005 remote checklists. The
CL-004 open decision (D-55 point 1) is closed by D-56. Every CL-004 behaviour is kept and re-tested:
- offline practice;
- settings and favourites;
- IndexedDB records;
- pending mutations through expiry and re-sign-in;
- retry and conflict handling;
- two devices;
- Arabic and English;
- the R-019 layout.

## 7. CL-005 status

Done locally:
- **Deployment configuration:** a deployment template with separate local, staging and production configurations, and
  `preflight.mjs` (offline, refuses unsafe or paid configurations).
- **Release scripts:** `new-key.mjs`, the read-only `verify-worker.mjs`, and `backup.mjs` (manifest, verify,
  restore-local).
- **Quota handling:** 503 with Retry-After until the 00:00 UTC reset.
- **Configuration and checks:** the loopback staging origin, the Pages workflow variable switch, hygiene checks for
  the template, and stored logs off.
- **Documentation:** the release guide and the updated cost, backup and OAuth guides.

Open, owner only: every remote step in the guide.

## 8. Actual backup/restore results

See `BACKUP_AND_RESTORE.md` §8.
- **Synthetic database:** 30 references, 25 favourites (5 tombstones), 6 settings, 1 session.
- **Round trip:** exported → SHA-256 manifest → verified → restored into an isolated database, with identical content
  digests for all five tables.
- **Accidental deletion:** 25 favourites recovered from the backup.
- **Refused backups:** a bit flip, truncation, a missing manifest, a tampered manifest and a newer schema.
- **Run time:** the drill takes about 80 s.

## 9. Regression and CI results

Full gate `node .claude/skills/regression-gate/scripts/affected-checks.mjs --run --full` on the finished tree
(Windows, Edge for E2E):

| Check | Result |
|---|---|
| Frontend typecheck, ESLint, Prettier | PASS |
| Unit / property / integrity (Vitest) | 319/319 |
| Data schemas | 240 files, 51,000 records, 0 violations |
| Corpus inventory | 15 categories, 51,000/51,000, 0 duplicates, 0 non-integer answers |
| SymPy verification | 51,000 checked, 0 failures |
| Worked steps (`verify_steps.py`) | 406,094 steps, 0 failures |
| pytest | 20/20 |
| Production build, public artifact audit, licences | PASS |
| Default E2E (cloud off) | 52/52 |
| Cloud E2E (configured build) | **31/31**: 15 sign-in (mock Worker), 16 sync (real Worker, local D1) |
| Worker typecheck, format, hygiene, licences | PASS |
| Worker tests (local workerd + D1, real Wrangler CLI for the drill) | **100/100 in 9 files**: api 12, auth 28, backup 4, db 8, design-schema 6, migrations 4, release 5, sync 19, validate 14 |
| Skills and workflow lint | first run FAIL: two skill paths were not repository-relative. Fixed; rerun PASS (10 skills) |
| Clean tree | first run FAIL: four docs were edited by hand while the gate ran (no check wrote a tracked file); clean after commit |

The `cl-004-offline-sync` head was also checked **on its own** in a separate worktree. Results: Worker `npm run check`
89/89 tests in 7 files with typecheck, format, hygiene and licences; frontend typecheck and ESLint; skills lint.
Earlier in the same work, the seven cloud E2E tests that failed after the session rewrite were fixed and rerun (7/7)
before the full gate.

**CI (GitHub Actions):** all green, read through the public API on 2026-12-09. `cl-004-offline-sync` `c1f694f`: push run 48380468555 and pull-request run 48380481122. `cl-005-operations` `dc8e22b`: push run 48380478099 and pull-request run 48380675276. Each run passed the Web, Worker and Mathematics jobs. The Worker job in CI ran the backup drill with the real Wrangler CLI. This report commit (docs only) triggers one more run on `cl-005-operations`.

## 10. Corpus and checksums

`app/frontend/public/data` tree `9558ff9` on both `main` and both heads, and `git diff --name-only main --
app/frontend/public/data` is empty. Inventory: 51,000/51,000 exercises in 220 chunks, 0 checksum mismatches, 0
duplicate ids or fingerprints. No engine, core module or corpus script changed; the corpus was not regenerated.

## 11. Branches, hashes and draft PRs

| Branch | Commits (this work) | Draft PR |
|---|---|---|
| `cl-004-offline-sync` | `9fb0ed1` security closure code and tests, `c1f694f` its docs | [#5](https://github.com/HussamAltalhi/Algevia/pull/5) → `cl-003-owner-signin` |
| `cl-005-operations` (new, stacked on `c1f694f`) | `cd51c32` tooling and tests, `dc8e22b` docs, then this report | [#6](https://github.com/HussamAltalhi/Algevia/pull/6) → `cl-004-offline-sync` |

The stack is unchanged: #1 → `main`, #2 → CL-001, #3 → CL-002, #5 → CL-003, #6 → CL-004. Pushes were fast-forward
(no force); nothing was merged.

## 12. Production readiness

**Locally ready.** Production remains unprovisioned. It needs the following, each with explicit approval:
1. the staging checklist;
2. the production checklist;
3. the Pages variable;
4. the merge into `main`.

## 13. Production untouched

- **Cloudflare:** no account was used, and no database, Worker, secret or token was created.
- **GitHub:** no OAuth App was registered and no repository variable was set.
- **Live site:** nothing was merged into `main`, and no Pages deployment ran from this work.
- **Data:** the corpus was not regenerated. Only synthetic data was used.
