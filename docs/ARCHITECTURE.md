# Architecture — V2.0

```
Browser (static files only)
 ├─ index.html + Vite bundle (React 19, TS)          — hash router, pages lazy-loaded
 ├─ engines (TS, exact BigInt rationals)             — generators + independent verifiers (also run in a Web Worker)
 ├─ data access (fetch)                              — manifests → only the needed 250-record chunks
 ├─ KaTeX (trust: math-sys)                          — math rendering, LTR-isolated
 ├─ typography                                       — lazy Fontsource CSS per face
 ├─ pdf (lazy chunk: pdf-lib + fontkit)              — Sudoku/crossword PDFs, glyph-outline text
 ├─ LocalStorage (settings, favorite ids)            — namespaced, versioned, sanitized
 └─ Service worker (Cache API)                       — shell, fonts, explicitly downloaded datasets
Offline developer tooling (never deployed)
 ├─ Node: scripts/build-corpus.ts, benchmark, audit-public, license-report
 ├─ Python/SymPy: verify_corpus_sympy.py; migrate/export_sqlite.py; library catalog tools
 └─ PowerShell wrappers: scripts/windows/*.ps1
```
Principles (current release): no backend, no database, no CDN, no telemetry — owner decision O-09 adds an optional, default-off private Worker + D1 for personal learning records, designed in `docs/cloud/ARCHITECTURE.md` (not implemented); deterministic seeded generation; two independent verification layers; private material outside `app/frontend` and git-ignored; allowlist audit of the build.
Security: strict CSP in production (`script-src 'self'`), KaTeX `trust` limited to `\htmlClass{math-sys}` (D-44) + size/expand limits, JSON import size limit + schema validation + prototype-pollution guard, no `eval`, controlled ASTs instead of expression parsing of user text, bounded generation attempts, cancellable workers.
