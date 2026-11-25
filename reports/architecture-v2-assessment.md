# Architecture V2 Assessment

| Criterion | Assessment |
|---|---|
| Database-free | Met. JSON + manifests; LocalStorage for settings; Cache API for offline only. |
| Static hosting | Met. Hash routing, relative base, SW scoped to base, CSP meta. Tested on local preview server; not on GitHub Pages (no deployment). |
| Browser-first | Met. All generators/verifiers run in the browser (Web Worker); Python only for offline verification/tooling. |
| Correctness | Two independent verifiers; 51,000/51,000 SymPy-verified; exact BigInt arithmetic. |
| Performance | Startup bundle 259 KB (80 KB gzip); lazy pages, fonts, PDF chunk; 250-record data chunks; pagination; measured ≤ 1.1 s for 5,000-item corpus batches. |
| Offline | Met (tested). Shell precache, fonts on use, datasets on request. |
| Bilingual / RTL | Met. Logical CSS, `lang`/`dir`, isolated math/code; Arabic crossword grids RTL; Arabic PDFs shaped. |
| Security | CSP, KaTeX trust:false, validated imports, no eval, public-artifact audit. |
| Maintainability | Engine contract (generate/verify), registry, deterministic corpus build, scripts, docs. |
| Toolchain risk | Depends on wasm builds of esbuild/rollup due to proxy policy; pinned to Vite 6.4.6 / esbuild 0.25; upgrading Vite to 7+ requires esbuild 0.27+ wasm (available) — revisit when allowed. |
| Open gaps | Programming/logic/SQL categories (not approved); library acquisition; GitHub-hosted CI never executed; PDF page numbering continuity; static full-text index not built. |
Technology stack actually used: React 19.1, TypeScript 5.8, Vite 6.4.6 (esbuild-wasm 0.25.12, @rollup/wasm-node 4.68.8), Tailwind 3.4, Lucide, KaTeX 0.19.1, pdf-lib 1.17.1 + @pdf-lib/fontkit 1.1.1, Fontsource 5.3, Vitest 5.1 + fast-check 4.1, Playwright 1.65 (Edge), pdfjs-dist 4.10 (tests), Python 3.12 + SymPy 1.14 + pytest 9.2 + Hypothesis 6.139.
