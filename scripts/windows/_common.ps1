# Shared helpers for Algevia Windows scripts. No admin rights, no global changes.
$ErrorActionPreference = 'Stop'
$Root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$Front = Join-Path $Root 'app\frontend'
$Py = Join-Path $Root 'runtime\python312\python.exe'
# Where tools write their results (AUD-018): reports\local\latest (git-ignored) for an ordinary run; the tracked
# reports\ evidence only when it is refreshed on purpose: $env:ALGEVIA_EVIDENCE = '1'
$Out = if ($env:ALGEVIA_EVIDENCE -eq '1') { Join-Path $Root 'reports' } else { Join-Path $Root 'reports\local\latest' }
$env:npm_config_cache = Join-Path $Root 'cache\npm'
$env:PIP_CACHE_DIR = Join-Path $Root 'cache\pip'
function Assert-Tool($name) { if (-not (Get-Command $name -ErrorAction SilentlyContinue)) { throw "$name not found on PATH" } }
