# Exercise Corpus Audit

Date: 2026-11-25 · Dataset version 2.0.0 · Schema 2.0 · Build: `node scripts/build-corpus.ts` (deterministic seeds `corpus-v2|<category>|L<n>`), log `reports/data/corpus-build-log.json`.

## Target vs actual (unique, verified, published)
| ID | Category | Target | Published | From legacy | Newly generated | L1 / L2 / L3 / L4 / L5 | Size |
|---|---|---:|---:|---:|---:|---|---:|
| C01-A | 2×2 Determinants | 5,000 | 5,000 | 0 | 5,000 | 1000/1000/1000/1000/1000 | 5.0 MB |
| C01-B | 3×3 Determinants | 5,000 | 5,000 | 804 | 4,196 | 1000 each | 6.2 MB |
| C02 | Cramer's Rule | 5,000 | 5,000 | 600 | 4,400 | 1000 each | 9.9 MB |
| C03 | Systems of Linear Equations | 5,000 | 5,000 | 540 | 4,460 | 1000 each | 11.2 MB |
| C04 | First-Degree Equations | 5,000 | 5,000 | 1,432 | 3,568 | 1000 each | 6.4 MB |
| C05 | Linear Equations with Fractions | 2,000 | 2,000 | 899 | 1,101 | 400 each | 3.4 MB |
| C06 | Nested Parentheses Equations | 2,000 | 2,000 | 317 | 1,683 | 400 each | 3.5 MB |
| C07 | Gauss-Jordan Elimination | 2,000 | 2,000 | 540 | 1,460 | 400 each | 6.0 MB |
| C08 | Gaussian Elimination | 2,000 | 2,000 | 720 | 1,280 | 400 each | 5.4 MB |
| C09 | Matrix Polynomials | 2,000 | 2,000 | 0 | 2,000 | 400 each | 3.0 MB |
| C10 | Cofactor Matrix | 2,000 | 2,000 | 0 | 2,000 | 400 each | 4.5 MB |
| C11 | Vector Triple Product | 2,000 | 2,000 | 0 | 2,000 | 400 each | 3.5 MB |
| C12 | Gauss-Seidel Method | 2,000 | 2,000 | 0 | 2,000 | 400 each | 4.9 MB |
| C13 | Matrix Equations | 5,000 | 5,000 | 0 | 5,000 | 250/750/1500/1750/750 | 8.5 MB |
| C14 | Matrix Equality | 5,000 | 5,000 | 0 | 5,000 | 250/750/1500/1750/750 | 13.2 MB |
| **Total** | 14 categories / 15 targets | **51,000** | **51,000** | **5,852** | **45,148** | | 94.6 MB |

C13/C14 dimension mix (measured): C13 3,498 × 3×3 (70.0 %) / 1,502 × 2×2; C14 3,523 × 3×3 (70.5 %) / 1,477 × 2×2 — target 70/30 (per-item draw with p = 0.7).
Difficulty distribution for categories without a previously approved distribution: 20 % per level (no prior owner distribution existed; documented assumption).

## Legacy import accounting (14,000 legacy records)
| Volume | Imported | Excluded and why |
|---|---:|---|
| V01 3×3 determinants | 804 candidates, 800 + 4 placed | 196: fractional matrix entries (level E) |
| V02 3×3 systems | 540 | 460: rational solutions (D), non-standard-form section E not mapped, inconsistent/dependent specials |
| V03 Cramer | 600 | 400: rational solutions |
| V04 first-degree | 672 → C04, 4 → C05 | 324: rational answers, identities/contradictions |
| V05 parentheses | 570 → C04, 317 → C06 | 113 |
| V06 fractions | 571 → C05 | 429 |
| V07 long equations | 190 → C04, 328 → C05 | 482 |
| V12 Gaussian | 720 | 280 |
| V13 Gauss-Jordan | 540 | 460 (rational solutions, inverse-by-GJ section, specials) |
| V08, V09, V10, V11, V14 | 0 | not V2 categories (owner decision) |

Each imported record was re-solved by the V2 engine (new detailed steps), independently verified, deduplicated, and keeps `provenance.legacyId` + `legacyHash`. Some candidates were not placed because the level quota was full or a duplicate existed (counted in the build log).

## Duplicate detection results
- Within-category fingerprint (FNV-1a 64 of a documented canonical form): 0 duplicates in 51,000.
- Cross-category key for linear systems (C02/C03/C07/C08 share an underlying system): 0 duplicates.
- Exercise IDs: 0 duplicates. See `docs/DUPLICATE_POLICY.md`.

## What is NOT counted
Test fixtures, on-demand generated exercises, legacy records failing V2 rules, and the Sudoku/crossword generators (no approved quota).
