# Rebuilds the private library catalog/index files (JSON + CSV) from library\ (local only, never deployed).
. "$PSScriptRoot\_common.ps1"
& $Py -I (Join-Path $Root 'scripts\library\catalog.py') rebuild
