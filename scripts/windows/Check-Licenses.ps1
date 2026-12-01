. "$PSScriptRoot\_common.ps1"
Push-Location $Front
try {
  node scripts/license-report.mjs
  $licenceCheck = $LASTEXITCODE
  New-Item -ItemType Directory -Force $Out | Out-Null
  npm sbom --sbom-format cyclonedx --omit dev | Out-File -Encoding utf8 (Join-Path $Out 'sbom.cyclonedx.json')
  "Results in $Out"
  if ($licenceCheck) { throw 'Licence check failed: the packages listed above have a licence outside the allow-list (R-012).' }
} finally { Pop-Location }
