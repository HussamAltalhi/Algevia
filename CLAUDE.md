# CLAUDE.md — working notes for AI assistants on Algevia

Active specification: **V2.0** (`Prompt1.md`, reconciled in `reports/requirements-reconciliation-v2.md`). Communicate progress to the owner in **Arabic**; keep code/identifiers in English.

## Hard rules (owner decisions)
- **No database** in the app (no SQLite/IndexedDB/Dexie/ORM/servers). JSON files + manifests; LocalStorage only for small settings; Cache API only for offline assets/datasets.
- **PDF only for Sudoku and crosswords.** All other exercises are shown on screen.
- Approved corpus target **51,000** (15 targets, see `src/engines/math/registry.ts`). Never inflate counts; never change quotas without approval.
- Final math answers are **exact integers** (never by rounding). Intermediate fractions are fine.
- Required Arabic fonts: Aref Ruqaa, Aref Ruqaa Ink, Baloo Bhaijaan 2. Fonts are self-hosted (no CDN).
- Ask before: deletion, public deployment, pushing to any remote, paid services, quota changes, scope expansion, system-wide installs.
- Never modify or delete `archive/legacy-9999` (only copy of previous work; Desktop original is gone).

## Environment quirks (this machine)
- npm/PyPI proxy blocks native-binary packages and Playwright browser downloads (HTTP 403). Use: `esbuild-wasm` + `@rollup/wasm-node` (npm `overrides`), Tailwind 3, Playwright `channel: 'msedge'`, Hypothesis < 6.140.
- Set `npm_config_cache=D:\Algevia\cache\npm`; Python is `D:\Algevia\runtime\python312\python.exe` (run tooling with `-I`).
- Node 22 runs `.ts` scripts directly (type stripping): imports must use `.ts` extensions; no enums/namespaces/parameter properties (`erasableSyntaxOnly`).

## Common commands (from `app/frontend`)
```
npx tsc --noEmit -p .            # typecheck
npx vitest run                   # 132 unit/property/integrity tests
npx vite build                   # production build (ALGEVIA_BASE=/repo/ for Pages)
npx playwright test app.spec.ts offline.spec.ts   # E2E (needs a build; uses vite preview on :4173)
node scripts/build-corpus.ts     # rebuild corpus (deterministic) → then run SymPy verifier
node scripts/audit-public.ts     # public artifact allowlist audit
..\..\runtime\python312\python.exe -I ..\..\scripts\verify\verify_corpus_sympy.py --stamp
```
After changing any engine: rebuild corpus → SymPy verify (`--stamp`) → vitest → E2E. Changing an engine changes fingerprints/IDs of regenerated items; bump `version` in the engine and `DATASET_VERSION`.

## Where things are
Exercise schema `docs/EXERCISE_SCHEMA.md` · storage `docs/FILE_STORAGE_ARCHITECTURE.md` · decisions `docs/DECISION_LOG.md` · progress `docs/PROGRESS.md` · next steps `docs/NEXT_STEPS.md`.

## Current state (2026-11-25)
V2-P0…P7, P9 implemented and tested; P8 (library) partially (catalogs built, no books acquired); P10 reports produced. Git: local `main`, no remote.
