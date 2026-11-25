# Production build. -Base sets the GitHub Pages sub-path, e.g. -Base "/algevia/".
param([string]$Base = './')
. "$PSScriptRoot\_common.ps1"
Push-Location $Front
try { $env:ALGEVIA_BASE = $Base; npx tsc --noEmit -p .; npx vite build; node scripts/audit-public.ts } finally { Pop-Location }
