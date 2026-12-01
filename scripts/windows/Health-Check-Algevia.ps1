# Quick health check: tools, disk, git state, dataset manifest and last verification result.
. "$PSScriptRoot\_common.ps1"
"node: $(node -v)"; "python: $(& $Py --version)"; "git: $(git --version)"
& "$PSScriptRoot\Check-Storage.ps1" | Select-Object -First 1
git -C $Root status --short | Select-Object -First 10
$m = Get-Content (Join-Path $Front 'public\data\manifest.json') -Raw | ConvertFrom-Json
"corpus: $($m.totals.count) / $($m.totals.target) records, dataset $($m.datasetVersion)"
$v = Get-Content (Join-Path $Root 'reports\data\sympy-verification.json') -Raw | ConvertFrom-Json
"recorded SymPy verification (--stamp): passed=$($v.passed) checked=$($v.totals.checked) date=$($v.date)"
