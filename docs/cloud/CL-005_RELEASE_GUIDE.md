# CL-005 release guide — staging and production (owner procedures)

Status: **followed for staging (D-58) and production (D-61) on 2026-12-09 and 2026-12-10.** It stays the guide for a rebuild and for later versions of the
Worker; what was done for each of them is in `docs/PROGRESS.md`. Every step that creates, deploys or changes something remote needs the owner's
approval at the time. Commands run from `cloud/worker` in
PowerShell unless noted. Background: `AUTHENTICATION.md`, `BACKUP_AND_RESTORE.md`, `COST_AND_CAPACITY.md`,
`GITHUB_OAUTH_SETUP.md`, `SECURITY_AND_PRIVACY.md`.

## 0. The short version

1. Cloudflare: a Free account just for Algevia, no payment method, 2FA on (§2).
2. Copy the deployment template, create two D1 databases, fill in their ids (§3–4).
3. Staging: migrate, deploy with the cloud **off**, smoke test; register the staging OAuth App; set secrets; turn the
   cloud **on**; test from a local build; back up and restore once (§5).
4. Production: the same, ending with the cloud **on** at the Worker (§6).
5. Frontend: set the repository variable `ALGEVIA_API_ORIGIN`, then (separate approval) merge the cloud PRs into
   `main`, which deploys Pages (§6.4).
6. Smoke check production (§7). Rollback and emergency disable are in §8.

## 1. Three configurations

| Environment | File | Tracked? | Database | Worker | Cloud mode |
|---|---|---|---|---|---|
| Local (development, tests) | `wrangler.jsonc` | yes — local only, checked by `npm run hygiene` (no account, `workers_dev` false, all-zero D1 id, `CLOUD_MODE` off) | `algevia-personal-local` in `.wrangler/` (git-ignored) | `npm run dev` on `http://127.0.0.1:8787` | off by default; `npm run dev` turns it on locally |
| Staging | `wrangler.deploy.jsonc`, `env.staging` | **no** — git-ignored copy of `deploy/wrangler.deploy.example.jsonc` | `algevia-personal-staging` | `algevia-personal-api-staging.<subdomain>.workers.dev` | on while testing |
| Production | `wrangler.deploy.jsonc`, `env.production` | **no** | `algevia-personal` | `algevia-personal-api-production.<subdomain>.workers.dev` | starts `off`; `on` after the smoke test |

Wrangler environments do not inherit bindings or vars, so each environment lists its own; secrets are set per
environment (`--env`). The template keeps only `<PLACEHOLDER>` values (hygiene check). Staging talks to a **local
build** served at `http://127.0.0.1:4174` (the Worker accepts a loopback app origin only if it is configured), so it
never touches the public site. Production accepts only `https://hussamaltalhi.github.io` and returns to
`https://hussamaltalhi.github.io/Algevia/`; the preflight refuses anything else.

**Checks before any remote step** (offline, read-only):

```powershell
npm ci
npm run check
node scripts/preflight.mjs --env staging
```

`npm run check` = typecheck, format, all Worker tests (including the backup drill and the release tooling), hygiene,
licences. The preflight refuses placeholders, a secret written as a var, unknown vars, a production origin other than
the Pages site, a shared database or OAuth App between environments, the all-zero local id, `limits`/`usage_model`/
routes or any other product binding, a different compatibility date, `preview_urls`, and a newest migration that does
not match `SCHEMA_VERSION`. It then **prints** (never runs) the exact commands for that environment.

## 2. Cloudflare account guide

1. Create a **separate Free Cloudflare account for Algevia** (dash.cloudflare.com → Sign up). The Workers request
   quota (100,000/day) is per account, so a separate account keeps other projects (Siravio is out of scope) from
   sharing it or being affected. Turn on two-factor authentication (My Profile → Authentication).
2. **Do not add a payment method** and do not open Workers Paid, R2, KV or any other product. The Free plan stops at its
   limits instead of charging.
3. Workers & Pages → choose the `workers.dev` subdomain once (for example `algevia-<something>`; it becomes part of
   both API addresses and is public).
4. **Deploy credential, least privilege.** My Profile → API Tokens → Create Token → template **"Edit Cloudflare
   Workers"**; under *Account Resources* include only this account, under *Zone Resources* none; add the permission
   **Account · D1 · Edit**. Set a short TTL (for example the release day). Copy it once.
5. Use it only in the PowerShell window of the release, never in a file, the repository, CI or chat:

   ```powershell
   $env:CLOUDFLARE_API_TOKEN = Read-Host -MaskInput 'Cloudflare API token'
   $env:CLOUDFLARE_ACCOUNT_ID = '<account id from the dashboard>'
   npx wrangler whoami
   ```

   Close the window afterwards; delete or let the token expire after the release. CI never receives a Cloudflare
   token (no automated Worker deploys are planned; `SECURITY_AND_PRIVACY.md`).

   **Used for staging instead (D-58):** a scoped Wrangler OAuth sign-in in the owner's session, no API token:
   `npx wrangler login --scopes account:read user:read workers_scripts:write d1:write`. Wrangler 4.172 then warns
   about "missing" scopes; that is expected. Run every later Wrangler command **with input piped or in the same
   kind of shell**: an interactive command in another terminal may start a new sign-in requesting every scope
   (billing included) — cancel it. On Windows, a sign-in made from inside a packaged app (for example the Claude
   desktop app) is stored in that app's private copy of `AppDataRoaming`; another terminal does not see it.

## 3. Deployment configuration

```powershell
Copy-Item deploy/wrangler.deploy.example.jsonc wrangler.deploy.jsonc
git check-ignore wrangler.deploy.jsonc   # must print the path: the file is ignored
```

Fill `<STAGING_D1_DATABASE_ID>` and `<PRODUCTION_D1_DATABASE_ID>` (§4) and the two `GITHUB_CLIENT_ID`s
(`GITHUB_OAUTH_SETUP.md` §1). Leave production `CLOUD_MODE` at `off` until §6.3. Do not add `account_id` (use the
environment variable) or any key the template does not have.

## 4. D1 creation guide

```powershell
npx wrangler d1 create algevia-personal-staging
npx wrangler d1 create algevia-personal
```

Each prints a `database_id` (a UUID): paste it into the matching `env.<name>.d1_databases[0].database_id`. Answer
**no** if Wrangler offers to edit a configuration file for you. Time Travel is always on (7 days on Free). Then:

```powershell
node scripts/preflight.mjs --env staging
npx wrangler d1 migrations list algevia-personal-staging --remote --config wrangler.deploy.jsonc --env staging
npx wrangler d1 migrations apply algevia-personal-staging --remote --config wrangler.deploy.jsonc --env staging
```

Migrations are forward-only and versioned (`migrations/0001`…`0008`); `SCHEMA_VERSION` in `src/config.ts` must equal
the newest. Before any later migration on production: export and manifest first (§8, level 5).

## 5. Staging

### 5.1 Secrets (names and locations only — never values in files)

| Name | Kind | Where it lives | How it is set | Rotation |
|---|---|---|---|---|
| `GITHUB_CLIENT_SECRET` | Worker secret, per environment | Cloudflare (encrypted; hidden in Wrangler and the dashboard) | `npx wrangler secret put GITHUB_CLIENT_SECRET --config wrangler.deploy.jsonc --env <env>` (prompt) | new secret on GitHub, put, delete the old one |
| `OWNER_GITHUB_ID` | Worker secret, per environment | Cloudflare | same, value = numeric id from `https://api.github.com/users/<login>` | only if the owner changes GitHub account |
| `STATE_KEY` | Worker secret, per environment | Cloudflare | `node scripts/new-key.mjs \| npx wrangler secret put STATE_KEY --config wrangler.deploy.jsonc --env <env>` | yearly or if exposed |
| `ACCESS_KEY` | Worker secret, per environment, ≠ `STATE_KEY` | Cloudflare | `node scripts/new-key.mjs \| npx wrangler secret put ACCESS_KEY --config wrangler.deploy.jsonc --env <env>` | yearly or if exposed (ends all access tokens) |
| `GITHUB_CLIENT_ID` | public var | `wrangler.deploy.jsonc` (git-ignored) | edit the file | with the OAuth App |
| `APP_ORIGIN`, `APP_URL`, `CLOUD_MODE` | public vars | `wrangler.deploy.jsonc` | edit the file | — |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | owner's shell only | the release PowerShell window | §2 | per release |
| `ALGEVIA_API_ORIGIN` | GitHub repository **variable** (public value) | GitHub → Settings → Secrets and variables → Actions → Variables | §6.4 | delete to disable |
| Local development | `cloud/worker/.dev.vars` (git-ignored, synthetic) | owner's machine | `npm run dev` creates it | `npm run db:reset` |

`new-key.mjs` prints 32 random bytes in base64 straight into Wrangler, so a key is never shown or saved. Enter
`GITHUB_CLIENT_SECRET` only at a **hidden** prompt (Wrangler's own, or PowerShell `Read-Host -AsSecureString` piped
to `wrangler secret put`); never at a prompt that echoes, never as an argument. A secret that was ever shown on screen
or in a log is deleted on GitHub and replaced (D-58). The OAuth App can be registered after the first deploy: the
Worker URL is `https://algevia-personal-api-<env>.<subdomain>.workers.dev`. Every
environment gets its own keys and its own OAuth App.

### 5.2 Staging checklist

Completed on 2026-12-09 with the results in `CL-005_STAGING_REPORT.md` (D-58); kept as the procedure for repeats. Here and
below, `<n>` after `--schema` is the number of the newest file in `cloud/worker/migrations`.

- [ ] `npm run check` passes; `node scripts/preflight.mjs --env staging` passes (with `CLOUD_MODE` `off` for now).
- [ ] Migrations applied to `algevia-personal-staging` (§4).
- [ ] `node scripts/new-key.mjs | npx wrangler secret put STATE_KEY …` and `… ACCESS_KEY …` (§5.1).
- [ ] `npx wrangler deploy --config wrangler.deploy.jsonc --env staging` → note the address it prints.
- [ ] `node scripts/verify-worker.mjs https://<staging host> --app-origin http://127.0.0.1:4174 --mode off --schema <n>` → PASSED.
- [ ] Register the staging OAuth App with callback `https://<staging host>/v1/auth/github/callback`
      (`GITHUB_OAUTH_SETUP.md` §1), fill its client id, set `GITHUB_CLIENT_SECRET` and `OWNER_GITHUB_ID`.
- [ ] Set staging `CLOUD_MODE` to `on`, preflight, deploy again.
- [ ] `node scripts/verify-worker.mjs https://<staging host> --app-origin http://127.0.0.1:4174 --client-id <staging id> --mode on --schema <n>` → PASSED.
- [ ] Local build against staging (from `app/frontend`, new window):

      ```powershell
      $env:ALGEVIA_API_ORIGIN = 'https://<staging host>'
      npx vite build --outDir dist-staging --emptyOutDir
      npx vite preview --outDir dist-staging --port 4174 --strictPort --host 127.0.0.1
      ```

      Open `http://127.0.0.1:4174/` (exactly this address).
- [ ] Settings → turn the cloud on → sign in with GitHub → back in the app, "Signed in"; a second GitHub account is refused (`not_owner`).
- [ ] Add favourites and change a setting → preview → consent → "Synced".
- [ ] A second browser (or profile): sign in, the favourites arrive; change on each, both converge.
- [ ] Offline (DevTools → Network → Offline): edits queue; back online they sync.
- [ ] Reload the tab → "Sign in to sync" with the queue kept → sign in → synced. DevTools → Application: no token in
      IndexedDB, Local/Session Storage or Cache Storage.
- [ ] Sign out → sync paused, local data kept.
- [ ] Arabic interface, phone width: the cloud card reads correctly (RTL).
- [ ] Backup drill on staging: `npx wrangler d1 export algevia-personal-staging --remote --output ../../backups/staging-<date>.sql --config wrangler.deploy.jsonc --env staging`,
      then `node scripts/backup.mjs manifest …`, `verify …`, `restore-local …` → RESTORE CHECK PASSED. The export
      prints a one-hour pre-signed download URL: do not paste that output anywhere.
- [ ] Time Travel once: `npx wrangler d1 time-travel info algevia-personal-staging --config wrangler.deploy.jsonc --env staging`
      (note the bookmark), make a harmless change in the app, restore to the noted bookmark, then raise the epoch
      (`BACKUP_AND_RESTORE.md` §3) and check both browsers resync.
- [ ] Installed iPhone/iPad web app: sign-in redirect works or the limitation is recorded (it needs the production
      origin to be fully realistic; repeat in §7).
- [ ] Record results in `docs/PROGRESS.md`; keep staging at `CLOUD_MODE` `off` when not testing.

## 6. Production

**Done 2026-12-10 (D-61).** Steps run in this order:
1. D1 `algevia-personal` was created (id in the git-ignored config) and migrations 0001–0004 were applied.
2. The Worker was deployed with `CLOUD_MODE` off; smoke test `--mode off` 18/18.
3. The OAuth App "Algevia personal" was registered.
4. The secrets were set: `STATE_KEY` and `ACCESS_KEY` piped from `new-key.mjs`, `OWNER_GITHUB_ID` piped from
   GitHub's public API, and `GITHUB_CLIENT_SECRET` typed by the owner at a hidden prompt.
5. The cloud PRs were merged into `main` (Pages redeployed without cloud code; smoke test 15/15).
6. `CLOUD_MODE` was turned on; smoke test `--mode on` 23/23.
7. The repository variable `ALGEVIA_API_ORIGIN` was set and Pages redeployed; smoke test 15/15, and the CSP
   `connect-src` lists only the production Worker.
8. On production: owner sign-in, sync of favourites and settings, the offline queue and its replay, and logout.


**Scope note (D-61, 2026-12-10):** Algevia is for personal use. The owner waived or deferred:
- the second-account `not_owner` test;
- the installed iPhone/iPad check;
- the Time Travel drill;
- copying backups off the machine;
- weekly dashboard checks.

The corresponding boxes below are optional and are not reported as passed. Everything else in this section is the
procedure that was used.

### 6.1 Worker with the cloud off

- [ ] `node scripts/preflight.mjs --env production` passes (`CLOUD_MODE` `off`).
- [ ] `npx wrangler d1 migrations apply algevia-personal --remote --config wrangler.deploy.jsonc --env production`.
- [ ] `STATE_KEY` and `ACCESS_KEY` with `new-key.mjs` (new values, not staging's).
- [ ] `npx wrangler deploy --config wrangler.deploy.jsonc --env production`.
- [ ] `node scripts/verify-worker.mjs https://<production host> --mode off --schema <n>` → PASSED.

### 6.2 OAuth App and secrets

- [ ] Register the production OAuth App (`GITHUB_OAUTH_SETUP.md` §1, step 4); client id into the file; set
      `GITHUB_CLIENT_SECRET` and `OWNER_GITHUB_ID` with `--env production`.

### 6.3 Cloud on at the Worker

- [ ] Production `CLOUD_MODE` → `on`; preflight; deploy.
- [ ] `node scripts/verify-worker.mjs https://<production host> --client-id <production id> --mode on --schema <n>` → PASSED
      (it only reads; it starts but never completes a sign-in and writes nothing).

### 6.4 Frontend (two separate approvals)

- [ ] GitHub → repository Settings → Secrets and variables → Actions → **Variables** → New repository variable
      `ALGEVIA_API_ORIGIN` = `https://<production host>`. The Pages workflow passes it to the build and to the public
      audit (which checks the CSP lists exactly that origin). Unset, the build has no cloud code.
- [ ] **Separate owner approval:** merge the stacked cloud PRs into `main` in order (CL-002 → CL-003 → CL-004 →
      CL-005). The push to `main` runs CI and deploys Pages.

## 7. Production smoke checklist

- [ ] `node scripts/verify-deployment.mjs https://hussamaltalhi.github.io/Algevia/` (from `app/frontend`) passes.
- [ ] Practice works signed out and offline, exactly as before (the cloud is opt-in per device).
- [ ] Settings → cloud on → sign in → favourites/settings preview → consent → "Synced".
- [ ] Second device (phone) signs in and receives them; the installed iPhone web app redirect is checked.
- [ ] Reload → "Sign in to sync", queue kept; nothing stored in browser storage (DevTools).
- [ ] `node scripts/verify-worker.mjs https://<production host> --mode on --schema <n>` passes again.
- [ ] First backup: export, manifest, verify, restore-local, copy off the machine (`BACKUP_AND_RESTORE.md` §2).
- [ ] Dashboard metrics checked once (`COST_AND_CAPACITY.md` §5). Weekly from then on.

## 8. Rollback and emergency cloud-disable

Fastest first. None of them deletes anything on a device; queued changes wait.

| Level | When | Do | Undo |
|---|---|---|---|
| 1. Device | One device misbehaves | Settings → Pause sync / Sign out / Turn off on this device | Turn on, sign in |
| 2. **Emergency stop (Worker)** | Anything suspicious; quota trouble; a bad release | Set `CLOUD_MODE` to `off` (everything but `/v1/health` answers `503`) or `read-only` (no pushes) in `wrangler.deploy.jsonc`, then `npx wrangler deploy --config wrangler.deploy.jsonc --env production`; check with `verify-worker.mjs --mode off` | set back to `on`, deploy |
| 2b. Revoke every session | Suspected credential misuse | `node scripts/new-key.mjs \| npx wrangler secret put ACCESS_KEY --config wrangler.deploy.jsonc --env production` and `npx wrangler d1 execute algevia-personal --remote --config wrangler.deploy.jsonc --env production --command "UPDATE sessions SET revoked_at = unixepoch()*1000 WHERE revoked_at IS NULL"` | sign in again |
| 3. Code rollback | A new Worker version is wrong | `npx wrangler versions list --config wrangler.deploy.jsonc --env production` (the 10 most recent versions), then `npx wrangler rollback <version-id> --config wrangler.deploy.jsonc --env production` (code only; never undoes a migration or data) | deploy the fixed version |
| 3b. Site rollback | A new site version is wrong (its tag or commit is deployed again) | Roll back the site first, the Worker only afterwards: the site of Release Z sends entities that an older Worker refuses with `400`. A browser that has already opened the newer site keeps `algevia-personal` version 4, which an older site cannot open: the app works, synchronisation says "saved by a newer version" and waits | publish the newer site again |
| 4. Frontend off | The cloud should disappear from the site | Delete the repository variable `ALGEVIA_API_ORIGIN` and re-run "Deploy to GitHub Pages" (or the next push to `main`): the build has no cloud code and the original CSP | set the variable again |
| 5. Data | Wrong data on the server | Time Travel (≤ 7 days) or re-import the last verified export, then raise the epoch (`BACKUP_AND_RESTORE.md` §3). Before any production migration: `d1 export --remote` + `backup.mjs manifest` + `restore-local` | Time Travel to the bookmark printed before the restore |
| 6. Remove | Stop using the cloud | Export + verify, then (separate decision) delete the Worker and the D1 database in the dashboard | irreversible after 7 days |

## 9. What this guide cannot verify locally

Real GitHub sign-in and consent screen; `workers.dev` TLS and latency; remote D1 export timing and its blocking effect
("A running export will block other database requests"); Time Travel; CPU time on Cloudflare (local proxy: 2.2 ms at
p99 against the 10 ms limit; measured on staging in D-59: p99 6.0–6.5 ms, cold ≤ 8.3 ms — `CL-005_CPU_OPTIMIZATION_REPORT.md`); the installed iOS web app redirect; dashboard metrics. All are on the checklists above.
