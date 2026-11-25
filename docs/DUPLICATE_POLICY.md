# Duplicate Policy

Same final answer ≠ duplicate. A duplicate is the same underlying problem.

| Category | Canonical form (hashed with FNV-1a 64 together with the category id) |
|---|---|
| C01 | matrix entries (and rhs for equations); a transpose is a different exercise |
| C02, C03, C07, C08 | rows of [A | b] each divided by its gcd, sign-normalized (first nonzero positive), rows sorted — invariant to row scaling/order. Also used as a **cross-category key**: one system appears in at most one of these four categories |
| C04–C06 | plain rendering of both sides, sides ordered lexicographically (swapping sides = duplicate) |
| C09 | A + coefficient list |
| C10 | A + adjugate flag |
| C11 | a, b, c + form |
| C12 | A, b, iteration limit |
| C13 | form, scalars, known matrices |
| C14 | full structured data |
| Sudoku | digits relabeled by first appearance (row-major) + size (digit permutations = duplicate) |
| Crossword | solution grid string |

Enforcement: batch generator and corpus builder keep a set of seen keys; SymPy verifier re-checks the published corpus (0 duplicates found).
