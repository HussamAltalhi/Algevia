# Math Engine Specification

## Core (`src/core`)
- `rational.ts` — `Rat` (BigInt numerator/denominator, always normalized). `toInt()` throws for non-integers (no rounding anywhere).
- `matrix.ts` — exact det (cofactor ≤ 3, elimination otherwise), minors/cofactors, RREF, rank, inverse, solve, Kronecker/vec for operator analysis.
- `rng.ts` — sfc32 seeded by cyrb128 (identical on every JS engine); `fnv1a64` fingerprints.
- `tex.ts` — KaTeX-safe LaTeX builders (systems, augmented matrices, linear forms).

## Engine contract (`engines/math/common.ts`)
`generate(rng, {difficulty, …}) → Draft | null` (null = rejected attempt) and `verify(exercise) → Verification` (independent code path). `finalize` adds id, fingerprint, handwriting estimate and runs `verify`. `generateBatch` (registry) is deterministic: request seed → per-attempt seeds; bounded attempts (`quantity × 40 + 200`); rejects duplicates (fingerprint + cross-category key) and invalid drafts; reports `produced`, `exhausted` — never relaxes constraints or emits duplicates.

## Construction methods (constructive generation)
- Systems: choose integer x*, random A with det ≠ 0, b = A·x*.
- Linear equations: build AST template for the level, choose x*, set the right-hand constant so x* satisfies the equation (reject if the constant would be non-integer), require nonzero slope.
- Determinant equations: linear in x verified by three evaluations; rhs from chosen integer x.
- Matrix equations: choose integer X and the known matrices; compute the remaining known matrix from the residual; require operator rank n²; AX/AXB use unimodular or random invertible A/B (inverse may be fractional in steps).
- Matrix equality: choose integer unknowns; build expression matrices; set constants; require full rank and consistency.
- Gauss-Seidel: strictly diagonally dominant integer A, integer x*, b = A·x*; iterations in exact rationals, displayed as rounded decimals (display only).

## Solution steps
Generated from the problem data by deterministic step builders (Sarrus, cofactor expansion, fraction-free Gaussian elimination with back substitution, Gauss-Jordan to RREF, Cramer, LCM elimination, innermost-first expansion, collect/move/divide, matrix inverse/adjugate, etc.). Linear-equation steps are asserted equivalent at generation time and re-derived during verification.
