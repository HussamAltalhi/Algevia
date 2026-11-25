# Reports free space on D: and the size of the main project folders.
. "$PSScriptRoot\_common.ps1"
Get-PSDrive -Name D | Select-Object Name, @{n='FreeGB';e={[math]::Round($_.Free/1GB,1)}}, @{n='UsedGB';e={[math]::Round($_.Used/1GB,1)}}
foreach ($d in 'app\frontend\public\data','app\frontend\node_modules','archive','backups','runtime','cache','library','reports') {
  $p = Join-Path $Root $d
  if (Test-Path $p) { $s = (Get-ChildItem $p -Recurse -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum; '{0,-30} {1,10:N1} MB' -f $d, ($s/1MB) }
}
