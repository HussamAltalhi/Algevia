# Rebuilds the verified 51,000-exercise corpus (deterministic seeds) then re-verifies it with SymPy.
param([string]$Only = '')
. "$PSScriptRoot\_common.ps1"
Push-Location $Front
try { if ($Only) { node scripts/build-corpus.ts --only $Only } else { node scripts/build-corpus.ts } } finally { Pop-Location }
& "$PSScriptRoot\Validate-Exercises.ps1"
