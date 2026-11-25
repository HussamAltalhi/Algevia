# Starts the local development server (http://localhost:5173). Use -Preview to serve the production build.
param([switch]$Preview)
. "$PSScriptRoot\_common.ps1"
Push-Location $Front
try {
  if ($Preview) { npx vite build; npx vite preview --port 4173 --open } else { npx vite --open }
} finally { Pop-Location }
