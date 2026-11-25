. "$PSScriptRoot\_common.ps1"
Push-Location $Front
try { node scripts/license-report.mjs; npm sbom --sbom-format cyclonedx --omit dev | Out-File -Encoding utf8 (Join-Path $Root 'reports\sbom.cyclonedx.json') } finally { Pop-Location }
