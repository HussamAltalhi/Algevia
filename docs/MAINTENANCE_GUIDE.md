# Maintenance Guide

| Task | Command |
|---|---|
| Health check | `scripts\windows\Health-Check-Algevia.ps1` |
| Full tests | `scripts\windows\Run-Tests.ps1` |
| Rebuild corpus (after engine changes) | `scripts\windows\Generate-Exercises.ps1` (runs SymPy verification after) |
| Verify corpus only | `scripts\windows\Validate-Exercises.ps1` |
| Rebuild dictionaries | `runtime\python312\python.exe -I scripts\data\build_dictionaries.py` |
| Licenses + SBOM | `scripts\windows\Check-Licenses.ps1` |
| Storage | `scripts\windows\Check-Storage.ps1` |
| Backup | `scripts\windows\Backup-Algevia.ps1` |
| Library catalog | `scripts\windows\Rebuild-Index.ps1` |

Engine change checklist: bump engine `version` → rebuild corpus → SymPy `--stamp` → vitest → build → E2E → update `docs/PROGRESS.md` and `docs/DECISION_LOG.md` → commit.
Dependency updates: `npm outdated` → update within the wasm-compatible range (Vite 6 / esbuild 0.25) → `npm audit` (currently 0) → full tests.
