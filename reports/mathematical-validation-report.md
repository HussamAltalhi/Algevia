# Mathematical Validation Report

Date: 2026-11-25.

## Two independent verification layers
1. **TypeScript independent verifier per category** (runs for every record before it can be written; failing records are rejected, never published). It uses different code paths from the generator, e.g. Leibniz permutation determinants instead of cofactor/elimination, direct tree evaluation instead of linear-form collection, Horner evaluation for matrix polynomials, the A·Cᵀ = det(A)·I identity for cofactors, the BAC–CAB identity for triple products, operator-rank of the vectorized matrix equation, and full re-run of Gauss-Seidel iterations. Check names are stored per record (`verification.checks`).
2. **Python / SymPy 1.14.0** (`scripts/verify/verify_corpus_sympy.py`) re-derives every answer from structured `data` only (never from steps): `Matrix.det`, `linsolve`, `solve`, `cofactor_matrix`, `adjugate`, `cross`, `LUsolve`, symbolic X solving, exact `Fraction` Gauss-Seidel re-run; plus checksum, count and duplicate checks.

## Result (full run, every record)
| Metric | Value |
|---|---|
| Records | 51,000 |
| Checked by SymPy | 51,000 |
| Failures | **0** |
| Duplicate IDs / fingerprints / cross-category systems | 0 / 0 / 0 |
| Manifest checksum mismatches | 0 |
| Runtime | 39.9 s (multiprocessing) |
Source: `reports/data/sympy-verification.json`; every category manifest is stamped `validation.sympy = passed (…)`.

## Rules enforced
- Final answers are exact integers (determinants, unknowns, solution vectors, matrix entries). Intermediate fractions appear only in steps (e.g. Gauss-Jordan normalization, inverse matrices, LCM steps). No rounding is used anywhere to produce answers (`Rat.toInt` throws on non-integers).
- Linear systems: det ≠ 0 (Leibniz), rank(A) = rank([A|b]) = n, substitution.
- Linear equations: substitution by direct evaluation; nonzero slope (uniqueness); every worked step re-derived and checked equivalent to the previous one (proportional linear forms).
- Gaussian elimination ends at upper-triangular form + back substitution (never labeled RREF); Gauss-Jordan ends at RREF = [I | x].
- Gauss-Seidel: strict diagonal dominance (sufficient convergence condition) verified; integer exact reference solution; convergence is claimed only if max|Δ| < tolerance actually occurred within the iteration limit (otherwise the step says it has not yet converged).
- Matrix equations: residual F(X) is affine in X (checked), operator rank n² (unique), substitution F(X) = 0; no unknown products/powers.
- Matrix equality: all entries satisfied, full column rank, consistency (overdetermined systems allowed).

## Tests (actually executed)
- `npx vitest run`: 132 tests passed (property tests with fast-check for field laws, det(AB) = det A·det B, inverse, rank; 75 category×level generator tests; determinism; duplicate keys; Gauss-Seidel honesty; shortfall reporting).
- `pytest tests/python`: 6 passed (incl. Hypothesis property test of the cofactor check).
