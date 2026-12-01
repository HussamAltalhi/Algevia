. "$PSScriptRoot\_common.ps1"
Push-Location $Front
try {
  node scripts/license-report.mjs
  New-Item -ItemType Directory -Force $Out | Out-Null
  npm sbom --sbom-format cyclonedx --omit dev | Out-File -Encoding utf8 (Join-Path $Out 'sbom.cyclonedx.json')
  "Results in $Out"
} finally { Pop-Location }
