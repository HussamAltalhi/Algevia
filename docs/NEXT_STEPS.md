# Next Steps

## Needs owner decision first
1. Approve/deny public deployment (see `docs/GITHUB_PAGES_DEPLOYMENT.md`).
2. Approve cleanup of the legacy Edge browser profile, npm cache, venv and `temp/dl-*` (≈ 330 MB; profile may hold credentials/cookies).
3. Confirm batch quantity presets; choose next category family (programming tracing recommended: deterministic, easy to verify, handwriting-friendly).
4. Decide on legacy-only categories (inverse matrices, matrix operations, vectors, polynomials, word search, cryptograms).

## Recommended engineering work (no approval needed)
1. Continue V2-P8: re-verify the 685 unique researched titles (licenses, URLs), mark legally downloadable open textbooks, download within an agreed storage budget into `library/books/<family>`, run `Rebuild-Index.ps1`.
2. Grow the English crossword dictionary (175 → 500+) and add themed Arabic sets; semantic clue review.
3. PDF: continuous page numbering across appended answer keys; optional 2-per-page small crosswords.
4. Add a static keyword index (MiniSearch-style, per category) only if full-text search across the whole corpus is wanted.
5. Run CI on GitHub once a repository exists (workflows prepared, untested on GitHub runners).
6. Copy `backups/` zips to a second physical device.
