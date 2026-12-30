# Mathematical Category Registry (approved corpus)

Source of truth: `app/frontend/src/engines/catalog.ts` (names, targets, levels, datasets); `app/frontend/src/engines/math/registry.ts`
adds the generator of each category.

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

## Extension dataset 3.0.0 (Algevia 3.0 Release C, D-65)

Published apart from dataset 2.1.0 (`public/data/mathematics-ext/`, own root manifest
`mathematics-ext/manifest.json`); the 15 targets and 51,000 above are unchanged. Every answer is one exact integer
(`{value}`) or, for eigenvalues, integers in ascending order (`{values}`). Source: `EXT_CATEGORIES` in `catalog.ts`,
engines `numbers.ts` (C15–C17) and `discrete.ts` (C18–C20).

| ID | Category | Target | L1 | L2 | L3 | L4 | L5 |
|---|---|---:|---|---|---|---|---|
| C15 | Number Bases (→ base 10) | 2,000 | binary, 8–10 digits | octal, 3–4 digits | hexadecimal, 2–3 digits | base 3–7, 4–6 digits | base 9/11/12/13, 4–5 digits |
| C16 | Modular Arithmetic | 2,000 | a mod n | (a·b) mod n | aᵏ mod n by repeated squaring | inverse (Euclid + Bézout) | ax ≡ b (mod n) |
| C17 | GCD and LCM (Euclid) | 2,000 | gcd, two-digit | gcd, three-digit | lcm of two (via gcd) | gcd of three | lcm of three |
| C18 | Combinatorics | 500 | n!/m! | P(n, r) | C(n, r) | arrangements of letters with repeats | committees with at least one woman (complement) |
| C19 | Eigenvalues | 2,000 | triangular 2×2 | 2×2, small | 2×2 | 2×2, larger entries | 3×3 block upper-triangular |
| C20 | Inclusion–Exclusion | 2,000 | \|A ∪ B\| | \|A ∩ B\| from the union | \|A ∪ B ∪ C\| | neither A nor B (universe) | integers ≤ N divisible by p, q or r |

20 % per level everywhere. C18 has 500 (100 per level) because level 1 (n!/m!, 26 × 4 forms) has only about 100
distinct problems; quotas are set to what the engines can fill with distinct verified exercises, never padded.
Total 10,500; with the baseline, 61,500 published verified exercises.

## Computer Science dataset 1.0.0 (Algevia 3.0 Release D, D-66) — not mathematics

Published in `public/data/cs/` (root `cs/manifest.json`, `kind: "domain"`), shown on its own page and never added to
the mathematics totals above. 1,000 per category, 200 per level, 9,000 in all. Answers are one exact integer
(`{value}`) or integers in the order asked (`{sequence}`). Source: `CS_CATEGORIES` in `catalog.ts`, engines in
`src/engines/cs/`.

| ID | Category | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|---|
| CS01 | Binary Arithmetic | binary addition → decimal | AND / OR / XOR | logical shifts | two's-complement value (8/12/16 bits) | 8-bit two's-complement subtraction |
| CS02 | Logic Circuits | evaluate, 2 inputs | evaluate, 3 inputs | truth table, 2 inputs | truth table, 3 inputs | count of rows with F = 1, 4 inputs |
| CS03 | SQL Queries | COUNT, one condition | SUM | COUNT, AND/OR | MAX/MIN with AND | GROUP BY … MAX or a subquery on AVG |
| CS04 | Sorting and Searching | binary-search probes | one bubble-sort pass | selection sort, k passes | insertion-sort shifts | Lomuto partition |
| CS05 | Data Structures | stack | queue | BST preorder | BST postorder | min-heap array |
| CS06 | CPU Scheduling (total waiting time) | FCFS, all at 0 | FCFS with arrivals | SJF | SRTF | round robin |
| CS07 | IP Subnetting | network at /8, /16, /24 | network address | broadcast address | last usable host | broadcast of the m-th equal subnet |
| CS08 | Finite Automata | final state, 3 states | final state, 4 states | accepted prefixes | accepted strings, length 3–5 | accepted strings, length 6–8 |
| CS09 | Code Tracing | assignments | for loop | while loop | loop with if | nested loops |

## Later datasets

| Dataset | Categories | Described in |
|---|---|---|
| mathematics 3.1.0 (6,000) | C21 quadratic equations, C22 complex numbers, C23 probability | `docs/ANSWER_FORMS.md`, D-72 |
| mathematics 3.2.0 (32,500) | C24–C36: statistics to linear algebra | `docs/MATH_DATASET_32.md` |
| Computer Science 1.1.0 (7,000) | CS10–CS16: advanced SQL to software testing, with algorithm complexity as multiple choice | D-73 |
| Computer Science 1.2.0 (13,000) | CS17–CS29 | `docs/CS_DATASET_12.md` |

Further categories need an owner decision (`docs/PROJECT_SCOPE.md`).
