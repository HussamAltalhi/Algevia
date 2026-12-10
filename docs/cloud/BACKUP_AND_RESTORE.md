# Backup, restore and rollback (cloud data)

Status: **design (CL-001); device export and the local migration/rollback paths implemented in CL-004 (2026-12-09);
drills happen in CL-005 on a local database.** This covers private learning records only.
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
| Checksums | `Get-FileHash -Algorithm SHA256` of each export, stored next to it | With each export |

Storage: the owner's own off-device location (the same kind of destination chosen for R-002), optionally encrypted
(e.g. 7-Zip AES-256). **Never** in the public repository, never as a GitHub Actions artifact of the public repository
(artifacts of public repositories are downloadable by others), never in `reports/`. The `.gitignore` gains `*.sql`
exports under `cloud/` and `backups/` stays ignored (CL-002). CL-005 decides whether to automate the weekly export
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

Row counts per table and the maximum `rev` before/after; `PRAGMA integrity_check` and `PRAGMA foreign_key_check` on
the restored database; `meta.epoch` incremented and `meta.rev` above the pre-restore maximum; a sample of attempts
resolved against the public corpus (id + fingerprint); a device snapshot (`since=0`) compared with its local store.

## 5. Drills (CL-005, local only)

1. Fill a local D1 with synthetic fixtures, export, drop, re-create from migrations, import, verify (§4).
2. Simulate an accidental `DELETE`, restore from the export, verify.
3. Time Travel cannot run locally; its commands are documented and tried once on the production database only with
   owner approval after go-live, on a known harmless change.

## 6. Rollback and cloud-disable

| Level | Action | Effect |
|---|---|---|
| 1. Device | Settings → "Pause sync on this device", sign out, or "Turn off on this device" (CL-004) | Stops network sync; LocalStorage, local records and outbox kept; "Delete this device's sync data" (confirmed) removes only the device database |
| 2. Service | Set Worker var `CLOUD_MODE=read-only` (pull/export only) or `off` (`503` everywhere) and redeploy | Devices keep working offline and keep their outbox |
| 3. Frontend | Rebuild Pages without `ALGEVIA_API_ORIGIN` (repository variable removed) | Cloud module unreachable; CSP back to today's; local IndexedDB data stays on devices and can still be exported by a build that has the module (documented limitation) |
| 4. Worker URL | `workers_dev = false` or delete the Worker | API gone; D1 data intact |
| 5. Data | Export, then (owner decision) delete the D1 database | Irreversible after Time Travel's 7 days |

A Worker code rollback uses Cloudflare's version history (`wrangler rollback`) — to be verified in CL-005. A schema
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

