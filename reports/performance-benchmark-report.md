# Performance Benchmark Report (measured)

Machine: Intel Core i7-8700T @ 2.40 GHz, Windows 10, Node 22.23.5, Microsoft Edge headless. Date: 2026-11-25.
Raw data: `reports/data/benchmark-node.json`, `reports/data/benchmark-browser.json`.

## Generation + validation (Node, single thread)
| Workload | 50 | 100 | 500 | 1,000 | 5,000 |
|---|---:|---:|---:|---:|---:|
| C04 linear equations: generate (incl. inline independent validation + dedup) | 28 ms | 28 ms | 95 ms | 170 ms | 802 ms |
| C04 re-validation only | 5 ms | 7 ms | 39 ms | 59 ms | 292 ms |
| C13 matrix equations: generate | 52 ms | 68 ms | 207 ms | 412 ms | 2,044 ms |
| C13 re-validation only | 19 ms | 19 ms | 77 ms | 158 ms | 812 ms |
| Sudoku 9×9 L2 (two-solver uniqueness) | 1,260 ms | 2,722 ms | 12,228 ms | not measured | not measured |
Heap stayed ≤ 44 MB. Full 51,000-record corpus build: 17 s; full SymPy verification: 39.9 s (multiprocess).

## Browser (production build)
Corpus batches (mixed levels), first page of 50 rendered with KaTeX; pagination bounds DOM size.
| Category / quantity | Load + first render | Show all answers | Expand all solutions (page) | Next page | 20 scroll frames | JS heap |
|---|---:|---:|---:|---:|---:|---:|
| C04 · 50 | 515 ms* | 168 ms | 291 ms | – | 328 ms | 13 MB |
| C04 · 100 | 181 ms | 89 ms | 155 ms | 220 ms | 349 ms | 21 MB |
| C04 · 500 | 300 ms | 90 ms | 220 ms | 377 ms | 342 ms | 18 MB |
| C04 · 1,000 | 302 ms | 100 ms | 126 ms | 254 ms | 350 ms | 45 MB |
| C04 · 5,000 | 926 ms | 76 ms | 119 ms | 148 ms | 343 ms | 43 MB |
| C13 · 50 | 300 ms | 223 ms | 352 ms | – | 333 ms | 50 MB |
| C13 · 100 | 323 ms | 164 ms | 565 ms | 832 ms | 339 ms | 63 MB |
| C13 · 500 | 411 ms | 139 ms | 477 ms | 864 ms | 336 ms | 90 MB |
| C13 · 1,000 | 531 ms | 152 ms | 393 ms | 766 ms | 337 ms | 87 MB |
| C13 · 5,000 | 1,087 ms | 160 ms | 450 ms | 820 ms | 337 ms | 119 MB |
*first measurement includes cold start of the page chunk and KaTeX.
20 scroll frames ≈ 335 ms ≈ 16.8 ms/frame (≈ 60 fps).
On-demand generation in a Web Worker (C13, generate + validate + render first page): 50 → 474 ms, 1,000 → 903 ms, 5,000 → 2,059 ms; UI remains interactive (Cancel button works by terminating the worker).
Font switching (Arabic): first Aref Ruqaa 422 ms; subsequent fonts 61–80 ms.

## Design choices that produced these numbers
Pagination (25/50/100/250 per page) instead of virtualization; KaTeX render cache; solutions rendered only when expanded; dataset chunks of 250 records (≈ 0.3–0.6 MB each) loaded on demand; pdf-lib/fontkit (1.1 MB) loaded only when a PDF is built; Web Worker generation.

Not measured: programming exercises (category not implemented), Sudoku batches ≥ 1,000.
