# Backup, restore and rollback (cloud data)

Status: **design (CL-001); device export and the local migration/rollback paths implemented in CL-004; backup tooling
and the local drill done in CL-005 (2026-12-09, synthetic data, §8).** The production database exists since D-61; every
production migration is preceded by a verified export and an isolated restore (`docs/PROGRESS.md`). This covers private learning records only.
The legacy archive and other git-ignored folders are a separate, still open task (**R-002**, `docs/ROADMAP.md`); D1
is **not** a backup destination for them. The existing `docs/BACKUP_AND_RESTORE.md` keeps covering the project files.

## 1. Three different protections

| Protection | What it covers | What it does not cover |
|---|---|---|
| GitHub repository | Source code, docs, the public corpus, migrations (all public) | Any private learning record — these are never committed |
| D1 Time Travel | Point-in-time restore of the whole database within Cloudflare: "7 days on the Workers Free plan" (verified 2026-12-09) | Anything older than 7 days; loss of the Cloudflare account; restore is "*destructive*, and overwrites the database in place" |
| Independent export (off-provider) | A portable SQL file and the app's JSON export, kept by the owner outside Cloudflare and outside the public repository | Changes after the last export (covered by Time Travel and the devices' local copies) |

Devices also hold a full local copy (IndexedDB) of what they synced, which is a fourth, informal copy.

## 2. Export

| Kind | Command / action | Frequency |
|---|---|---|
| Server SQL dump | `npx wrangler d1 export algevia-personal --remote --output=algevia-personal-YYYY-MM-DD.sql` (schema + data; `--no-data`/`--no-schema`/`--table` also exist). "A running export will block other database requests" — run it when not syncing | Weekly, and before every migration |
| Portable JSON | App → "Export my data" (`OFFLINE_SYNC.md` §10): **CL-004** writes `algevia-personal-<date>.json` with this device's records, queue, "needs attention" list and sync state — never credentials. The settings export (`algevia-settings.json`) remains the way to carry favourites and settings to another device: importing it in Settings is picked up by the mirror (removals of more than 20 favourites ask first) | Monthly, and before disabling cloud features |
| Checksums (CL-005) | `node scripts/backup.mjs manifest <file>.sql --env production` (in `cloud/worker`) writes `<file>.sql.manifest.json`: SHA-256, size, schema version, applied migrations, rows per table. `node scripts/backup.mjs verify <file>.sql` re-checks size, SHA-256, rows per table and that the file ends with a complete statement | With each export, and again before any restore and after copying it off the machine |
| Restore check (CL-005) | `node scripts/backup.mjs restore-local <file>.sql` verifies, refuses a schema newer than the code, imports into a **new isolated local D1** in a temporary folder, then runs `PRAGMA quick_check` and `foreign_key_check` and compares row counts, migrations and `meta` | After each weekly export (proves the backup restores) and before any production restore |

Storage: the owner's own off-device location (the same kind of destination chosen for R-002), optionally encrypted
(e.g. 7-Zip AES-256). **Never** in the public repository, never as a GitHub Actions artifact of the public repository
(artifacts of public repositories are downloadable by others), never in `reports/`. The `.gitignore` gains `*.sql`
exports under `cloud/` (and, CL-005, their `.manifest.json`) and `backups/` stays ignored (CL-002). CL-005 decides whether to automate the weekly export
from the owner's machine (a local script) — not from public CI.

## 3. Restore paths

| Situation | Path |
|---|---|
| Wrong data written in the last 7 days | `npx wrangler d1 time-travel info algevia-personal` → note the current bookmark (undo point) → `npx wrangler d1 time-travel restore algevia-personal --timestamp=<unix>`; then bump the epoch and raise `meta.rev` (`OFFLINE_SYNC.md` §7) so every device re-pushes what the server lost and takes a fresh snapshot; sign in again on each device |
| Older loss, deleted database, or account loss | Create a new database, apply migrations, `npx wrangler d1 execute <db> --remote --file=<export>.sql` (import requires removing `BEGIN TRANSACTION`/`COMMIT` lines and importing tables in foreign-key order — D1 import docs, verified 2026-12-09), then bump the epoch and raise `meta.rev` (`OFFLINE_SYNC.md` §7) so devices re-push what they hold; or import a settings export (`algevia-settings.json`) on a syncing device |
| Single record deleted by mistake | Tombstones keep it restorable for 180 days ("Recently deleted" in the app, CL-010); Time Travel for anything else |
| One device's local data lost | Sign in again and pull; unsynced changes on that device are lost unless exported (the app warns while the outbox is non-empty and storage is not persisted) |

All restores to production need the owner's explicit approval at the time.

## 4. Verification of a restore

Row counts per table and the maximum `rev` before/after; `PRAGMA quick_check` and `PRAGMA foreign_key_check` on
the restored database (D1 refuses `PRAGMA integrity_check` with "not authorized", found in the CL-005 drill); `meta.epoch` incremented and `meta.rev` above the pre-restore maximum; a sample of attempts
resolved against the public corpus (id + fingerprint); a device snapshot (`since=0`) compared with its local store.

## 5. Drills (CL-005, local only)

1. **Done (§8):** synthetic data in an isolated local D1 → export → manifest → verify → restore into a second isolated
   database → identical content per table.
2. **Done (§8):** accidental `DELETE` of every favourite in the live database → restore from the export → epoch raised.
3. **Done (§8):** a bit-flipped, truncated, manifest-less or tampered backup and a backup from a newer schema are
   refused before anything is imported.
4. Time Travel cannot run locally (Wrangler has no local Time Travel); its commands are in §3 and are tried once on
   the staging database after it exists (CL-005 staging checklist), never first on production.

Repeat the automated drill any time: `cd cloud/worker; npx vitest run test/backup.test.ts` (≈ 80 s; writes only
temporary folders and `reports/local/latest/data/backup-drill.json`).

**Recovery objectives (proportionate for one owner):** RPO of minutes for a mistake inside Cloudflare noticed within
7 days (Time Travel restores to any minute), and ≤ 7 days if the database or the account itself is lost (weekly
off-provider export); in practice lower, because every syncing device
keeps a full local copy and its unsent queue. RTO ≤ 1 h for a Time Travel restore or a re-import of the last export
(the database is a few MB); the app keeps working offline throughout, so an outage costs sync, never practice.

**Pending local mutations during a rollback or an interrupted restore:** devices never delete their outbox because
the server is unavailable (503 `Retry-After`, offline, `401`); after a restore the raised epoch makes each device
re-send everything it holds (`OFFLINE_SYNC.md` §7), so changes made after the backup point come back from the devices.
Use "Export my data" on each device before a planned restore.

## 6. Rollback and cloud-disable

| Level | Action | Effect |
|---|---|---|
| 1. Device | Settings → "Pause sync on this device", sign out, or "Turn off on this device" (CL-004) | Stops network sync; LocalStorage, local records and outbox kept; "Delete this device's sync data" (confirmed) removes only the device database |
| 2. Service | Set Worker var `CLOUD_MODE=read-only` (pull/export only) or `off` (`503` everywhere) and redeploy | Devices keep working offline and keep their outbox |
| 3. Frontend | Rebuild Pages without `ALGEVIA_API_ORIGIN` (repository variable removed) | Cloud module unreachable; CSP back to today's; local IndexedDB data stays on devices and can still be exported by a build that has the module (documented limitation) |
| 4. Worker URL | `workers_dev = false` or delete the Worker | API gone; D1 data intact |
| 5. Data | Export, then (owner decision) delete the D1 database | Irreversible after Time Travel's 7 days |

A Worker code rollback uses Cloudflare's version history: `npx wrangler rollback [version-id] --config
wrangler.deploy.jsonc --env <env>` (verified in Wrangler 4.172.1 help, 2026-12-09) redeploys an earlier **code**
version; it does not touch D1 data or undo a migration. A schema
rollback is never "down-migration": restore from the pre-migration export or Time Travel.

## 7. Migration of existing favourites and settings (CL-004)

- **Before:** the preview offers "Export a copy first" (`algevia-settings.json`, the existing format). Nothing is sent
  until the owner ticks the consent box.
- **During:** LocalStorage is never cleared or rewritten by the migration; favourites are added to the account (union),
  never removed; with "keep the account's settings" the account's values win for keys it already has.
- **Retry:** adopting again (after a pause or a failure) queues only what differs from what this device already synced,
  so a repeated migration creates no duplicates (each favourite is one row by its natural key).
- **Rollback on the device:** pause sync or turn the cloud off — the app keeps working from LocalStorage exactly as
  before; "Delete this device's sync data" removes the device database only.
- **Rollback in the account:** remove the favourites in the app (tombstones sync to every device), or restore D1 (§3).
  Downloaded public datasets are never part of the migration and never enter D1.

## 8. CL-005 local backup and restore exercise (2026-12-09, synthetic data only)

Run by `cloud/worker/test/backup.test.ts` with the real Wrangler 4.172.1 CLI in `--local` mode, each database in its
own temporary folder (`scripts/backup.mjs` `isolatedProject`), nothing sent to Cloudflare. Evidence:
`reports/local/latest/data/backup-drill.json` (git-ignored).

| Step | Result |
|---|---|
| Seed: migrations 0001–0004, 30 exercise references (corpus + generated), 25 favourites (5 tombstones), 6 settings, 1 session, `meta.rev` 31 | applied |
| `wrangler d1 export --local --output` | SQL dump, schema + data, no transaction wrapper |
| `backup.mjs manifest` | SHA-256 recorded (f55c2629…263b1a for this run; the value changes with every seed time), schema 4, rows per table |
| `backup.mjs verify` | passed |
| `backup.mjs restore-local` into a fresh isolated database | `quick_check` ok, no foreign-key violations, counts equal; **content digest of `exercise_refs`, `favorites`, `preferences`, `sessions`, `meta` identical** to the source; 5 tombstones kept |
| Accidental deletion: `DELETE FROM favorites` on the source (0 left) → restore from the export | 25 favourites back; epoch raised 1 → 2 and `rev` +1000, as §3 prescribes |
| Corrupted backups: one flipped bit; last 120 bytes cut; manifest missing; manifest row count altered | all four refused by `verify`; `restore-local` stops at stage `verify` with nothing imported |
| Backup from a newer schema (migration 0099 appended) | verifies, but `restore-local` refuses it at stage `schema` |

Findings fixed during the drill: D1 refuses `PRAGMA integrity_check` (`SQLITE_AUTH`), so the tool uses
`quick_check`; one Wrangler call per check took ~5 s, so all checks now run in one call.

**Not covered (needs real resources, owner-approved, CL-005 staging):** `--remote` export timing and its blocking
effect, Time Travel restore, import into a remote database, the off-provider copy step. The R-002 legacy-archive
backup is unrelated and still open; D1 is not, and must not become, its backup.

