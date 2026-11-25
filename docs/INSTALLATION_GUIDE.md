# Installation Guide (Windows, D: drive)

Prerequisites already present on this machine: Node.js 22, Git, Microsoft Edge, project-local Python `D:\Algevia\runtime\python312`.

```powershell
D:\Algevia\scripts\windows\Setup-Algevia.ps1     # npm ci (cache D:\Algevia\cache\npm) + Python packages (pure-Python)
D:\Algevia\scripts\windows\Run-Tests.ps1         # verify the installation
D:\Algevia\scripts\windows\Start-Algevia.cmd     # run
```
No administrator rights; no global settings changed; no execution-policy change (the .cmd uses `-ExecutionPolicy Bypass` for that process only).

## Corporate proxy constraints (observed)
The package proxy returns HTTP 403 for packages containing native binaries and for Playwright browser downloads; the TLS chain is re-signed. The project is configured to avoid them:
- `package.json` `overrides`: `esbuild` → `esbuild-wasm`, `rollup` → `@rollup/wasm-node`.
- Tailwind CSS 3 (pure JS) instead of v4.
- Playwright uses the installed Edge (`channel: 'msedge'`); CI uses Chromium.
- Python: `hypothesis<6.140` (pure wheel); PyMuPDF unavailable → PDF rendering checks use pdf.js in the browser.
On an unrestricted machine the same lockfile installs normally.
