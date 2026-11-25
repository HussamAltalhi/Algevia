# Registers files dropped into library\incoming into the private JSON catalog (no download, no database).
. "$PSScriptRoot\_common.ps1"
& $Py -I (Join-Path $Root 'scripts\library\catalog.py') import
