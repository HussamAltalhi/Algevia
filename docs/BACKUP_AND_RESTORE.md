# Backup and Restore

Existing backups (2026-11-25):
- `backups/baseline-2026-11-25/legacy-9999-critical.zip` (167 MB, zip integrity tested) + `.sha256` — legacy catalogs, PDFs, keys, generator code, research, reports, both SQLite DBs, logs, checkpoints, fonts.
- `backups/baseline-2026-11-25/legacy-9999.sha256` — SHA-256 of 698 legacy files (detect any later change).
- Local git history (`main`).

Create a new backup: `scripts\windows\Backup-Algevia.ps1` (source, docs, reports, dataset, scripts → dated zip + SHA-256).

**Important:** these backups are on the same physical disk (D:). Copy the zips to another device or cloud storage the owner controls; same-disk backups do not protect against disk failure.

Restore: verify hash (`Get-FileHash`), extract into `D:\Algevia` (or a new folder), run `Setup-Algevia.ps1`, then `Run-Tests.ps1`. The corpus can also be regenerated deterministically (`Generate-Exercises.ps1`); legacy imports require `archive/legacy-9999/14_Databases/exercises`.
Restoration of representative exported records was tested: batch JSON export → import round-trip (unit test) and SQLite export round-trip (pytest).
