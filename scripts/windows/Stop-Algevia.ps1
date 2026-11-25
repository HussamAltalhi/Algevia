# Stops Vite dev/preview servers started from this project (matches the project path only).
. "$PSScriptRoot\_common.ps1"
Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object { $_.CommandLine -match 'vite' -and $_.CommandLine -match [regex]::Escape($Front) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Confirm:$false; Write-Host "Stopped $($_.ProcessId)" }
