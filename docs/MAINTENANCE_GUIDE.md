# Maintenance Guide

| Task | Command |
|---|---|
| Health check | `scripts\windows\Health-Check-Algevia.ps1` |
| Full tests | `scripts\windows\Run-Tests.ps1` |
| Rebuild corpus (after engine changes) | `scripts\windows\Generate-Exercises.ps1` (runs SymPy verification after) |
| Verify corpus only | `scripts\windows\Validate-Exercises.ps1` |
| Rebuild dictionaries | `runtime\python312\python.exe -I scripts\data\build_dictionaries.py`, then `node scripts/build-app-dictionaries.ts` in `app\frontend` (compact copies for the app; `--check` compares only) |
| Check and publish lessons | in `app\frontend`: `node scripts/validate-content.ts --coverage`, then `runtime\python312\python.exe -I -B scripts\verify\verify_lessons.py` from the repository root, then `node scripts/build-learn.ts` (also writes `docs/CURRICULUM.md`; `--check` compares only) |
| Checks that a change needs | `node .claude/skills/regression-gate/scripts/affected-checks.mjs --run` (`--full` = everything, about 25 minutes) |
| Verify the chess puzzles | `runtime\python312\python.exe -I -B scripts\verify\chess_puzzles.py --jobs 4` (about a minute) |
| Licenses + SBOM | `scripts\windows\Check-Licenses.ps1` (writes to `reports\local\latest\`; to refresh the tracked report and SBOM: `$env:ALGEVIA_EVIDENCE = '1'` first, then `Remove-Item env:ALGEVIA_EVIDENCE`) |
| Storage | `scripts\windows\Check-Storage.ps1` |
| Backup | `scripts\windows\Backup-Algevia.ps1` |
| Library catalog | `scripts\windows\Rebuild-Index.ps1` |

Engine change checklist: bump engine `version` → rebuild corpus → SymPy `--stamp` → vitest → build → E2E → update `docs/PROGRESS.md` and `docs/DECISION_LOG.md` → commit.
Test and tool results go to the git-ignored `reports\local\latest\`; a run never changes tracked files. The full rebuild and the `--stamp` run above are the steps that refresh the tracked corpus evidence (build log, SymPy report); anything else is refreshed only with `ALGEVIA_EVIDENCE=1` (`docs/TESTING_GUIDE.md`, AUD-018).
A unit run that stops with `[hang-guard] <test>: still running after N s` names code that never yielded to the event loop: `testTimeout` cannot interrupt it, so the hang guard ended that test worker after 150 s and the run finished (AUD-031, `docs/TESTING_GUIDE.md`). Fix the loop or search in the named test; do not raise the limit.
Before committing code in `app/frontend`: `npx prettier --write .` and `npx eslint .` (CI runs both, plus `node scripts/validate-data.ts` on the published data; AUD-017).
Dependency updates: `npm outdated` → update within the wasm-compatible range (Vite 6 / esbuild 0.25) → `npm audit` here and in `cloud\worker` (0 on 2026-12-30) → full tests. Do not run `npm ci` while a preview server runs: Windows keeps its files open.
