# Architecture — Algevia

```
Browser (static files only)
 ├─ index.html + Vite bundle (React 19, TS)          — hash router, pages lazy-loaded
 ├─ engines (TS, exact BigInt rationals)             — generators + independent verifiers (also run in a Web Worker);
 │    names, targets and datasets in engines/catalog.ts, the generators load when an exercise is made or checked (D-90):
 │    math (C01–C36), cs (CS01–CS29), puzzles (Sudoku, crossword, word search), logic (nineteen kinds),
 │    custom puzzles (4.0, D-88: the editor's checks, docs/PUZZLE_POLICY.md); chess is judged in a worker of its own
 ├─ labs                                             — calculations, registry and view names of the laboratories and tools (docs/LABORATORIES.md)
 ├─ viz                                              — bounded expression parser (no eval), numerics, models; drawings in ui/viz
 ├─ learning                                         — sessions, scoring, Mistake Bank, Smart Practice, tests, workspace, feedback notebook;
 │    personal learning (4.0, D-87): concept mastery, weak areas, diagnostic, next steps, plan, revision, exam, report, achievements; daily puzzle pack (D-88)
 ├─ learn (4.0, D-83)                                — Learning Center: index in the shell, lessons on demand, step tutor, flashcards;
 │    reading place, bookmarks, related topics (D-89)
 ├─ ui/search, ui/home, ui/shortcuts, ui/focus       — search over local lists, the parts of Home, one list of shortcuts, focus mode (D-89)
 ├─ ui/arrive, ui/place, ui/mathRead, public/first.js — how a page opens and is left, where it stands in the menu, formulas for screen readers (D-90)
 ├─ data/packs + #/offline                           — downloads of lessons, exercises and print fonts, the only place that stores or removes them (D-89)
 ├─ data access (fetch)                              — manifests → only the needed 250-record chunks
 ├─ KaTeX (trust: math-sys)                          — math rendering (ui/math.tsx, loaded by pages with formulas), LTR-isolated; MathML beside it when the browser is idle (D-90)
 ├─ typography                                       — lazy Fontsource CSS per face
 ├─ pdf (lazy chunk: pdf-lib + fontkit)              — puzzle PDFs only (19 printable types), glyph-outline text
 ├─ ui/nav.ts                                        — routes and the grouped menu (Release H)
 ├─ LocalStorage (settings, favorite ids, workbook templates/history) — namespaced, versioned, sanitized
 ├─ IndexedDB algevia-results                        — learning sessions and personal items, incl. local-only feedback notes (D-62/D-63)
 ├─ IndexedDB algevia-personal + cloud (opt-in)      — sync outbox and checkpoints for the private Worker + D1 (O-09, D-61); unfinished puzzles
 │    as snapshots with a base revision (cloud/puzzle-rules.ts, D-89)
 └─ Service worker (Cache API)                       — shell, fonts, explicitly downloaded datasets, lessons that were read
Offline developer tooling (never deployed)
 ├─ Node: build-corpus.ts, build-ext.ts (the seven datasets), build-learn.ts (YAML lessons → JSON and docs/CURRICULUM.md), validate-content, benchmark,
 │    audit-public, check-budgets, license-report
 ├─ Python: verify_corpus_sympy.py, verify_steps.py, verify_lessons.py, chess_puzzles.py; migrate/export_sqlite.py; library catalog tools
 └─ PowerShell wrappers: scripts/windows/*.ps1
```
Principles (current release): no backend, no database, no CDN, no telemetry — owner decision O-09 adds an optional, default-off private Worker + D1 for personal learning records (`docs/cloud/ARCHITECTURE.md`; in production since D-61); learning results are kept on the device in IndexedDB whether or not sync is on; deterministic seeded generation; two independent verification layers; private material outside `app/frontend` and git-ignored; allowlist audit of the build.
Security: strict CSP in production (`script-src 'self'`), KaTeX `trust` limited to `\htmlClass{math-sys}` (D-44) + size/expand limits, JSON import size limit + schema validation + prototype-pollution guard, no `eval`; user expressions (Graphing) are read only by the bounded whitelist parser `src/viz/expr.ts` (≤ 160 characters, 200 nodes, depth 40) and never run as code; typed answers are read by `src/core/expr.ts` (no eval, D-72); the SQL sandbox (D-73) runs one read-only SELECT in a fresh in-memory SQLite (sql.js, WebAssembly) inside a dedicated worker with no storage or network access, terminated after 3 s; bounded generation attempts, cancellable workers.
