# Runs type checks, unit/property tests, Python tests, production build, and E2E tests (Edge).
param([switch]$SkipE2E)
. "$PSScriptRoot\_common.ps1"
Push-Location $Front
try {
  npx tsc --noEmit -p .; if ($LASTEXITCODE) { throw 'typecheck failed' }
  npx vitest run; if ($LASTEXITCODE) { throw 'unit tests failed' }
  & $Py -m pytest -q (Join-Path $Root 'tests\python') -p no:cacheprovider; if ($LASTEXITCODE) { throw 'python tests failed' }
  if (-not $SkipE2E) { npx vite build; npx playwright test app.spec.ts; if ($LASTEXITCODE) { throw 'e2e failed' } }
} finally { Pop-Location }
