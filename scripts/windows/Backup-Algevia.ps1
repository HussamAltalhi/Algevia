# Creates a dated zip of source, docs, reports and the verified dataset under backups\ (same disk: also copy it elsewhere!).
. "$PSScriptRoot\_common.ps1"
$stamp = Get-Date -Format 'yyyy-MM-dd_HHmm'
$dest = Join-Path $Root "backups\algevia-$stamp.zip"
$items = 'app\frontend\src','app\frontend\scripts','app\frontend\tests','app\frontend\public','app\frontend\package.json','app\frontend\package-lock.json','docs','reports','scripts','data\source','tests','README.md','CLAUDE.md','THIRD_PARTY_NOTICES.md' | ForEach-Object { Join-Path $Root $_ } | Where-Object { Test-Path $_ }
Compress-Archive -Path $items -DestinationPath $dest -CompressionLevel Optimal
(Get-FileHash $dest -Algorithm SHA256).Hash | Out-File "$dest.sha256"
Write-Host "Backup: $dest"
