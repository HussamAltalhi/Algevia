# Decision Log

Format: ID · date · decision · reason · status. Superseded decisions are kept and marked.

## Owner decisions (V2.0 specification)
- **O-01** 2026-11-25 · Database-free architecture; JSON storage. *Active.* Supersedes the previous phase's SQLite research/lexicon databases (**superseded**, data exported).
- **O-02** · PDF only for Sudoku and crosswords. *Active.* Supersedes general workbook PDFs (**superseded**; historical PDFs preserved in archive).
- **O-03** · 51,000-exercise approved corpus (C01-A…C14). *Active.*
- **O-04** · Required Arabic fonts Aref Ruqaa, Aref Ruqaa Ink, Baloo Bhaijaan 2. *Active.*
- **O-05** · Static GitHub Pages target, zero cost; no deployment without approval. *Active.*

## Engineering decisions
- **D-01** Stack: React 19 + TypeScript 5.8 + Vite 6.4 (not 7/8: newer Vite requires esbuild/rolldown native versions blocked by the proxy). Tailwind **3.4** (v4 needs native oxide/lightningcss).
- **D-02** Native-binary npm packages are blocked (403) → `esbuild-wasm` and `@rollup/wasm-node` through npm `overrides`. Build ~17 s; acceptable.
- **D-03** Exact arithmetic with BigInt rationals (`src/core/rational.ts`) instead of math.js (smaller, exact, no float paths).
- **D-04** Legacy linear-equation AST adopted unchanged → legacy volumes importable; 5,852 legacy exercises preserved.
- **D-05** Corpus chunk size 250 records (0.25–0.7 MB per file): measured load + first render ≤ 1.1 s for 5,000-item batches; IDs encode category/level/index so a single chunk is located from manifest id ranges.
- **D-06** Pagination (25–250/page) instead of row virtualization: rows have highly variable height (matrices, expanded solutions); measured interaction times are well within targets.
- **D-07** No shadcn/ui: requires CLI/registry + Radix; equivalent accessible primitives written with Tailwind + Lucide.
- **D-08** PDF via pdf-lib + fontkit with **glyph outlines** (fontkit shaping + GPOS positions) because pdf-lib text embedding drops GPOS offsets (measured; breaks dots in Aref Ruqaa/Noto Naskh). Trade-off: non-selectable PDF text.
- **D-09** Hash-based routing for Pages (no 404 fallback needed).
- **D-10** Service worker hand-written (no Workbox/vite-plugin-pwa) to keep dependencies minimal; `ignoreVary` required (found in testing).
- **D-11** Difficulty for categories without an approved distribution: 20 % per level. C13/C14: 5/15/30/35/15 (approved).
- **D-12** Sudoku 4×4 offers only L1–L2: all unique 4×4 puzzles are solvable by naked singles, so higher levels cannot be honestly labeled.
- **D-13** Generated (non-corpus) exercises get content-derived IDs `G-<cat>-L<n>-<fingerprint>`; favorites of such items store seed + level for exact regeneration.
- **D-14** Crossword difficulty = grid size, word count and max length (L1 9×9/6–8 words … L5 15×15/16–22 words); dictionary entry difficulty is a documented length heuristic.
- **D-15** Batch quantities offered: 10, 20, 50, 100, 500, 1,000, 5,000 + custom (spec list partially lost) — *pending owner confirmation*.
- **D-16** Dataset committed to git as a separate commit (`d9e1616`) so it can be dropped before pushing if the owner prefers regenerating in CI.
- **D-17** Programming, digital-logic, SQL and additional puzzle categories are **not** implemented (candidate categories only; no approved quotas). Navigation shows only implemented modules.

## Open — require owner approval
1. Public deployment to GitHub Pages (and creating/pushing a repository).
2. Deleting `archive/legacy-9999/18_Temporary/browser_profile` (Edge profile; may contain cookies), `00_Runtime/npm-cache`, `00_Runtime/venv`, `temp/dl-*`.
3. Confirming the five batch-quantity values (D-15).
4. Whether to adopt legacy-only categories (inverse matrices, matrix add/sub/scalar/transpose, multiplication, vector operations, polynomial algebra, word search, Arabic cryptograms) — 5,000 legacy records exist for them.
5. Crossword language priorities, quantity targets, English dictionary growth.
6. Priorities among candidate categories (programming tracing, SQL output, digital logic, KenKen/Kakuro, …).
7. Resuming legal book acquisition toward the 600-title bibliography target and storage budget.
