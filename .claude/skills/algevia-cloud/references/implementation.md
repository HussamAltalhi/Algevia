# Cloud layer: what is implemented and where

Implemented: CL-002 foundation, CL-003 sign-in, CL-004 sync with the D-56 security
closure (memory-only sessions, migration `0004_memory_sessions.sql`) and the CL-005 release tooling (`cloud/worker/scripts/preflight.mjs`,
`verify-worker.mjs`, `backup.mjs`, `new-key.mjs`, template `deploy/wrangler.deploy.example.jsonc`; tests
`test/release.test.ts`, `test/backup.test.ts`). CL-004 sync (`src/sync.ts`,
`src/entities.ts`, migration `0003_personal_core.sql`, `test/sync.test.ts`; browser side under `algevia-sync`). Worker: `cloud/worker/src/signin.ts`
(start, callback, hand-off → session, refresh, logout, sessions), `auth.ts` (access tokens, `requireOwner`),
`github.ts` (OAuth calls, token revocation), `crypto.ts`, `config.ts` (fails closed), migration `0002_auth.sql`;
tests `test/auth.test.ts` with `test/fake-github.ts`. Browser: `app/frontend/src/cloud/config.ts` and `session.ts`,
Settings card `app/frontend/src/ui/pages/CloudSection.tsx`, CSP in `app/frontend/vite.config.ts` (`apiOrigin()`), audit checks in
`app/frontend/scripts/audit-public.ts`, E2E `app/frontend/tests/cloud/` (gate check `ecloud`: sign-in against a mocked Worker, sync against the real Worker on
an in-memory local D1 — `app/frontend/tests/cloud/real-worker.ts` — both on the reserved `https://api.algevia.test`; GitHub is
faked and any request to the real one fails the test).
