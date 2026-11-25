# Installs project-local dependencies from lockfiles (npm cache and Python packages stay on D:).
. "$PSScriptRoot\_common.ps1"
Assert-Tool node
Push-Location $Front; try { npm ci } finally { Pop-Location }
& $Py -m pip install --no-warn-script-location sympy pytest "hypothesis<6.140" pypdf
Write-Host "Algevia setup complete."
