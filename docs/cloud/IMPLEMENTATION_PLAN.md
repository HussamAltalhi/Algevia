# Cloud track implementation plan (CL-002 … CL-010)

Status: **plan (CL-001).** The task list and acceptance criteria of record are in `docs/ROADMAP.md` (O-09 section);
this file adds dependencies, subtasks and gates. One branch and one release per task, the usual release flow, and
every cloud feature defaults to **off** until its security, sync, recovery and regression tests pass.

## 1. Dependency graph

```mermaid
flowchart LR
  CL001["CL-001 architecture + skills"] --> CL002["CL-002 local Worker + D1"]
  CL002 --> CL003["CL-003 owner sign-in"]
  CL003 --> CL004["CL-004 sync + local migration"]
  CL004 --> CL005["CL-005 operations + release readiness"]
  CL005 --> CL006["CL-006 practice history"]
  CL006 --> CL007["CL-007 dashboard"]
  CL006 --> CL008["CL-008 mistake bank + review"]
  CL007 --> CL009["CL-009 adaptive practice + exams"]
  CL008 --> CL009
  CL005 --> CL010["CL-010 notes, collections, saved batches, goals"]
```

CL-005 is the first point at which anything is provisioned in Cloudflare, and only with the owner's approval. CL-006
and CL-010 can run in either order after CL-005.

## 2. Tasks and subtasks

| ID | Subtasks | Gate to finish | Owner approval needed for |
|---|---|---|---|
| **CL-002** Local Worker and D1 foundation — **done 2026-12-09** (branch `cl-002-local-worker`, D-53) | a) `cloud/worker/` package (TypeScript, Wrangler as dev dependency, `wrangler.jsonc` with local D1 only); b) migration 0001 (`DATABASE_DESIGN.md` §6); c) router, validation, error format, CORS, security headers, `/v1/health`; d) Vitest against local D1 (Miniflare) with synthetic fixtures; e) CI job `worker` (typecheck, lint, test, licence report) — no Cloudflare credentials; f) `.gitignore`: `.dev.vars*`, `.env*`, `.wrangler/`, `cloud/**/*.sql` exports; g) repository secret scan + public-audit additions; h) measure row sizes, push CPU time and a ~250-statement write `batch()`, update `COST_AND_CAPACITY.md`; i) default-off guard in `app/frontend/tests/e2e/app.spec.ts`: no IndexedDB database and no cross-origin request after a session | Worker tests + existing gate green; no change to frontend runtime code; `git status` clean after tests | New dev dependencies (Wrangler, Workers types) — licence-checked |
| **CL-003** Owner sign-in — **implemented locally 2026-12-09** (branch `cl-003-owner-signin`, D-54; a–f done; g needs the registered OAuth App and a deployed Worker, so it moves to CL-005; nothing provisioned) | a) migration 0002; b) GitHub OAuth endpoints with a fake GitHub in tests; c) 15-minute access tokens (HMAC, epoch), rotating refresh tokens with reuse detection, refresh signed by a non-extractable ECDSA key, session list/revoke; d) frontend `src/cloud/` sign-in hand-off (lazy), Settings section in both languages, RTL; e) `ALGEVIA_API_ORIGIN` build variable + CSP `connect-src` addition + audit check; f) negative tests (no token, expired, old epoch, revoked, reused refresh token, unsigned refresh, non-owner, forged Origin, replayed code, two tabs refreshing at once); g) real-device check of the iOS installed-app redirect | All private routes reject unauthenticated calls (automated); default build byte-identical in behaviour (E2E + `indexedDB.databases()` empty) | Registering the GitHub OAuth App (owner does it) |
| **CL-004** Sync and local migration | a) IndexedDB store + outbox (transactional, `durability: 'strict'`); b) push/pull endpoints, migration 0003; c) rules of `OFFLINE_SYNC.md` §4; d) Web Locks + BroadcastChannel; e) push-until-empty before pull, backoff, `401`/`410`/epoch handling; f) favourites/settings migration preview, export-first, allow-list; g) personal JSON export/import; h) tests listed in `OFFLINE_SYNC.md` §12, including SW never caching the API | Two-device and failure tests green; existing E2E green with the API unreachable | Synced-settings allow-list (proposed in `OFFLINE_SYNC.md` §9) |
| **CL-005** Operations and release readiness — **prepared locally 2026-12-09** (D-57); staging 2026-12-09 (D-58); CPU optimisation (D-59); cleanup (D-60); **deployed to production 2026-12-10 (D-61; extra operational items owner-waived)** | a) account: separate Free account, no payment method (guide §2, owner); b) least-privilege token in the owner's release shell only — **no CI deploy workflow** (D-57 replaces the protected-environment plan); c) deployment config template + `preflight.mjs` (done); d) backup tooling and local drill (done, `BACKUP_AND_RESTORE.md` §8); e) read-only smoke test `verify-worker.mjs` (done, tested against the local Worker); f) security checklist (`SECURITY_AND_PRIVACY.md`, updated); f2) tombstone pruning (`meta.horizon_*`) — **deferred**: no tombstones accumulate meaningfully before CL-006/CL-010, revisit then; f3) environments: local + **staging** (own D1 and OAuth App, local build on 127.0.0.1:4174) + production (done as config); g) set secrets; h) set the Pages variable `ALGEVIA_API_ORIGIN` (workflow wired, variable unset); i) live verification (staging and production checklists) | Local: tooling tests, drill and gate passed. Remote: the guide's staging and production checklists | **Provisioning, secrets, deployment, enabling the Pages variable, merging** — each explicitly (owner) |
| **CL-006** Practice history | a) migration 0005; b) record outcome UI (self-assessed: correct / partial / incorrect / skipped; "answer shown before marking" recorded as `revealed`); c) exercise references with dataset/engine versions, `dataset-<version>` Git tags; d) history list per exercise and per session | History survives corpus/engine version changes (fixture with a changed fingerprint) | Outcome categories and whether "revealed" can ever count as correct (proposal: never) |
| **CL-007** Dashboard | Computed in the browser from local records: attempts, time, completion, per category/level trends, "not enough data" states; both languages, RTL, accessible charts | Numbers match a hand-computed fixture | — |
| **CL-008** Mistake bank and review | Migration 0006; mistake list derived from attempts + flags; deterministic, explainable schedule (e.g. Leitner boxes or SM-2 variant) computed locally | Same history → same schedule on every device (property test) | Choice of scheduling rule |
| **CL-009** Adaptive practice and exams | Selection from observed performance with user override; timed exam sessions (`practice_sessions.kind = 'exam'`), reproducible scoring from attempts; exact verification and answer-visibility rules unchanged | Re-scoring an exam from its saved session and attempts gives the same result on every device ("saved results" in the roadmap = the saved session and attempts; the score is recomputed, not stored) | Exam rules |
| **CL-010** Notes, favourites, collections, saved batches, goals | Migration 0007; favourites already sync from CL-004 (this task adds organising them in collections); notes as plain text with conflict copies; collections/saved batches (spec = generation parameters, not exercise copies); goals; "Recently deleted" (180-day tombstones); no book uploads, AUD-015/016 stays open | Conflict-copy and restore tests green | — |

## 3. Rules for every task

- Run `regression-gate` (`--full` when `app/frontend` or `cloud/worker` dependencies change) and the cloud skills'
  checklists; report only checks that ran.
- Never touch `app/frontend/public/data`, the engines or the corpus builder in a cloud task.
- Never commit secrets, `.dev.vars`, database exports or real personal records; fixtures are synthetic.
- Update `docs/PROGRESS.md`, `docs/DECISION_LOG.md`, `docs/ROADMAP.md` and the affected `docs/cloud/*.md` in the same
  task. Keep historical evidence separate from new results.
- A task is complete only after implementation **and** verification; design text in `docs/cloud/` is not evidence.

## 4. Next task

**CL-005 remote steps (owner only):** follow `CL-005_RELEASE_GUIDE.md` — account, two D1 databases, staging
checklist, production checklist, Pages variable, then the merge of the stacked cloud PRs into `main` (separate
approval). CL-006 starts only after that and its own authorisation. Locally done so far: CL-002 foundation, CL-003
sign-in, CL-004 sync with the D-56 security closure (memory-only sessions, migration 0004), CL-005 tooling, drill and
documentation (D-57).
