# Mathematical Category Registry (approved corpus)

Source of truth: `app/frontend/src/engines/math/registry.ts`.

| ID | Category | Target | L1 | L2 | L3 | L4 | L5 |
|---|---|---:|---|---|---|---|---|
| C01-A | 2×2 Determinants | 5,000 | entries 0–9, direct formula | signed | two-digit signed | equation, x in one entry | x in two entries (linear) |
| C01-B | 3×3 Determinants | 5,000 | Sarrus, small non-negative with zeros | Sarrus signed | cofactor expansion along best line | cofactor, ~25 % singular | equation with unknown entry |
| C02 | Cramer's Rule | 5,000 | 2×2 small | 2×2 signed | 3×3 small | 3×3 missing variables | 3×3 large |
| C03 | Systems of Linear Equations | 5,000 | 2×2 | 3×3 with missing terms | 3×3 signed | 3×3 large | 3×3 rearrange first |
| C04 | First-Degree Equations | 5,000 | one-step | two-step | variables both sides | one level of parentheses | long multi-step |
| C05 | Linear Equations with Fractions | 2,000 | one fraction | fraction each side | different denominators | three fractions + terms | fractions with parentheses |
| C06 | Nested Parentheses | 2,000 | 2 levels one side | 2 levels signed | 2 levels both sides | 3 levels | 3 levels both sides, long |
| C07 | Gauss-Jordan | 2,000 | 2×2 | 3×3 small | 3×3 signed | 3×3 large | 4×4 |
| C08 | Gaussian Elimination | 2,000 | 3×3 small | 3×3 signed | zero pivot (row swap) | 3×3 large | 4×4 |
| C09 | Matrix Polynomials | 2,000 | A² + cI (2×2) | quadratic 2×2 | quadratic 3×3 | cubic 2×2 | cubic 3×3 |
| C10 | Cofactor Matrix | 2,000 | 2×2 | 3×3 non-negative | 3×3 signed | 3×3 large | cofactor + adjugate |
| C11 | Vector Triple Product | 2,000 | a×(b×c) small | a×(b×c) signed | (a×b)×c | either, large | both orders compared |
| C12 | Gauss-Seidel | 2,000 | 2×2, 3 iterations | 2×2 to tolerance 10⁻³ | 3×3, 3 iterations | 3×3, tol 10⁻³ | 3×3 until 10⁻⁴ (≤ 12 it.) |
| C13 | Matrix Equations | 5,000 | X+A=B, kX−A=B | both sides, transpose, multiple known | parentheses, fractional coefficient, AX=B | nested, XA=B, AX=B | AXB=C, AX+kX=B, nested |
| C14 | Matrix Equality | 5,000 | direct entries | linear entries | scalar × matrix + addition | coupled unknowns | fractional scalar, unknowns both sides, coupled |

Distributions: C13/C14 5/15/30/35/15 % (approved); others 20 % per level. C13/C14 70 % 3×3 / 30 % 2×2 (measured 70.0 % / 70.5 %).
Candidate (not approved, not implemented) categories are listed in `docs/PROJECT_SCOPE.md`.
