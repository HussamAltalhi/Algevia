# Validation Protocol

1. **Generation-time verification (TypeScript, independent code paths)** — every record; records failing any check are discarded (never published). Check names stored in `verification.checks`.
2. **Corpus verification (Python/SymPy)** — `scripts/verify/verify_corpus_sympy.py`: re-derives answers from `data`, checks uniqueness, integer answers, manifest checksums/counts, duplicate IDs/fingerprints/cross keys. `--stamp` writes the result into each category manifest. Must report `passed: true` before publishing.
3. **Tests** — `vitest` (property tests, all category×level combinations, determinism, duplicates, integrity, i18n, import safety), `pytest` (verifier + migration tooling), Playwright (UI behavior, fonts, PDFs, offline).
4. **Puzzles** — Sudoku: two independent solvers must both report exactly one solution; solution grid validity; clue consistency. Crosswords: independent structural validator (all runs are words, intersections, connectivity, numbering recomputed, no duplicate answers). Semantic clue uniqueness is **not** machine-verified and is labeled as such.
5. **Release gate** — typecheck, vitest, SymPy pass, build, public audit, license check, E2E.

A record is "verified" only when step 1 passed; the corpus is "validated" in the dashboard only when both step 1 and step 2 passed for its category.
