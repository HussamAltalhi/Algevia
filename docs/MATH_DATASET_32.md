# Mathematics extension dataset 3.2.0 (Algevia 3.5 Release O, D-77)

Dataset `algevia-math-32`, version **3.2.0**, published under `public/data/mathematics-32/` with its own root manifest
(`kind: "extension"`, `baseline: "2.1.0"`, `answerForms: true`). Thirteen categories, **C24–C36**, 2,500 exercises each
(500 per level), **32,500** in total. With the baseline 2.1.0 (51,000), 3.0.0 (10,500) and 3.1.0 (6,000) the library
holds **100,000** verified mathematics exercises. Datasets 2.1.0, 3.0.0 and 3.1.0 are not read or written by the build;
their chunks, ids and fingerprints are unchanged.

## How every category is built and checked

- **Engine** `app/frontend/src/engines/math/m32/<file>.ts` (registered in `m32/index.ts`): draws structured `data`,
  writes the question TeX, the exact answer as an answer form (`docs/ANSWER_FORMS.md`) and every worked step. No text
  is ever parsed or evaluated.
- **Independent TypeScript verification** (`verify`, run for every record before it is written): the answer is
  re-derived by a different algorithm (named per category below); records that fail are never written.
- **Python step re-derivation** `scripts/verify/m32/cNN.py` `expect`: question TeX, answer form and every step (kind,
  parameters, TeX) are re-derived from `data` with the Python standard library only and must match exactly
  (`verify_steps.py --root mathematics-32/manifest.json`).
- **Python answer check** `cNN.py` `chk`: the answer is checked once more by another route — SymPy, Python's
  `statistics` module or brute force (`verify_corpus_sympy.py --root mathematics-32/manifest.json --stamp`).
- **Build** `node scripts/build-ext.ts --dataset m32` (seed `corpus-32|<category>|L<level>`, deterministic; duplicates by
  fingerprint are never written). Answers are exact: rationals, numbers in Q(√d), sets, tuples, or one choice.
- Proofs are never verified automatically, so no category asks for one.

## Categories

| Id | Category (EN / AR) | Levels 1 → 5 | Answer form | Independent checks (TS · Python) |
|---|---|---|---|---|
| C24 | Descriptive Statistics / الإحصاء الوصفي | mean · median · mean of a frequency table · population variance σ² · sample variance s² | rational | Welford one-pass mean/variance and a counting median · Python `statistics` on Fractions |
| C25 | Exponents and Logarithms / الأسس واللوغاريتمات | rational powers b^(p/q) · exact logarithms log_b x = n/m · exponential equations with a common base · log laws (integer result) · log equations solved by a quadratic, the extraneous root rejected by the domain | rational | substitution back with exact powers (v^q = b^p, b^v = x), perfect-power decomposition, a domain scan and Vieta for the rejected root · SymPy exact powers, `expand_log`, `solveset` on the domain |
| C26 | Sequences and Series / المتتاليات والمتسلسلات | n-th term of an arithmetic sequence · arithmetic partial sum · n-th term of a geometric sequence (rational ratio) · geometric partial sum · infinite geometric sum and repeating decimals as fractions | rational | term-by-term construction and addition (no closed formula), S = a₁ + rS, long division and the shift method · SymPy `summation` (finite and infinite) |
| C27 | Differential Calculus / حساب التفاضل | f′(x₀) of a polynomial · product rule · quotient rule · chain rule · tangent line (m, k) | rational; tuple at L5 | Richardson extrapolation of difference quotients (exact for polynomials), the Möbius difference-quotient identity, tangency as a double root by synthetic division · SymPy `diff`, remainder by (x − x₀)² |
| C28 | Integral Calculus / حساب التكامل | definite integral of a quadratic · of a cubic · area between a parabola and a line · substitution u = x² + c · average value | rational | Simpson and 3/8 rules (exact for degree ≤ 3), term-by-term integration with differentiation back · SymPy `integrate` |
| C29 | Trigonometry / حساب المثلثات | a ratio in a right triangle (Pythagoras, rationalised) · the six functions at special angles in degrees or radians (reduced first) · expressions of special values in Q(√2) or Q(√3) · solutions of f(kx + φ) = c in 0° ≤ x < 360° · sin 2θ, cos 2θ, tan 2θ from a Pythagorean triple and the quadrant | a + b√d; set of angles at L4 | half-angle formulas from a rational cos 2α, exact substitution and a whole-degree scan, (cos θ + i sin θ)² · SymPy exact values at rational multiples of π, `atan2` with `expand_trig`, `solveset` on [0, 2π) |
| C30 | Optimisation and Linear Programming / الأمثلية والبرمجة الخطية | vertex of a quadratic · absolute extremum of a cubic on [p, q] · LP maximum (≤ constraints) · LP minimum (≥ constraints) · fencing and open-box problems | rational | completing the square, integer and 1/8 grid scans, all boundary-line intersections, AM–GM bound, a factorised certificate for the box · SymPy `maximum`/`minimum`, `lpmax`/`lpmin` |
| C31 | Numerical Methods / الطرق العددية | bisection (third midpoint) · Newton (x₂) · secant (x₃) · composite trapezoidal rule · composite Simpson's rule | rational (the value the method produces) | quarter-interval sign test, closed forms and the tangent/chord vanishing at the answer, panel-by-panel recomputation and the exact error identities · SymPy `real_roots`, symbolic iteration, reversed panel sums with the error identities against `integrate` |
| C32 | Propositional Logic / منطق القضايا | truth value under an assignment (1/0) · true rows of a 3-variable table · tautology / contradiction / contingency · rows where φ and ψ differ · satisfying assignments of 4 variables | number; choice at L3 | truth vectors as bitmasks · SymPy `truth_table`, `satisfiable` |
| C33 | Boolean Algebra / الجبر البولياني | minterms of a sum of products · maxterms of a product of sums · ones of a 4-variable function by inclusion–exclusion · maxterms of a 4-variable function · minterms of F ⊕ G, F·G, F̄·G | set of indices; number at L3 | truth-vector bitmasks · SymPy `truth_table` |
| C34 | Set Operations / العمليات على المجموعات | union, intersection · difference, symmetric difference · complements and De Morgan · set-builder sets · three-set expressions | set (increasing, never empty) | element-by-element membership, a complement-free De Morgan rewrite, a prime sieve · SymPy `FiniteSet` operations and `isprime` |
| C35 | Graph Theory / نظرية المخططات | handshake lemma · Dijkstra distance · minimum spanning tree weight (Kruskal) · number of spanning trees (matrix-tree theorem, at most 5 vertices) · walks of length k | integer | Havel–Hakimi, Bellman–Ford, Prim, brute-force spanning subsets with another cofactor, walk enumeration · Erdős–Gallai, every simple path, every spanning subset, SymPy `det` and `A**k` |
| C36 | Linear Algebra II / الجبر الخطي ٢ | rank by row reduction · an entry of A⁻¹ · eigenvector scaled to first nonzero component 1 · vector projection · A^k by repeated squaring | integer, rational, tuple | largest nonzero minor (Leibniz), Gauss–Jordan inverse with A·A⁻¹ = I, Av = λv and the characteristic polynomial, orthogonality of u − proj, plain multiplication and Cayley–Hamilton · SymPy `rank`, `inv`, `eigenvects`, projection matrix, `Matrix ** k` |

## Prerequisites and scope

- C24: fractions and ordering. C25: powers, roots, fractions. C26: linear expressions, powers of fractions.
- C27: polynomials and fractions; C28 builds on C27; C30 builds on C27 and on linear inequalities.
- C29: the unit circle and special angles; degrees and radians.
- C31: evaluating polynomials, derivatives, definite integrals (C27, C28).
- C32–C34: truth values, Boolean operations, sets of small integers; no prior category needed.
- C35: sums, 3×3 and 4×4 determinants, matrix multiplication. C36: matrix products, determinants (C01-A, C01-B), the
  dot product.
- Numbers are kept hand-workable: small integers, modest denominators, at most 4×4 determinants by hand.

## Generation options (O6)

Options are of two kinds and the Practice panel shows them apart: **input constraints** describe the question
(subcategory, matrix size, unknowns); **answer filters** describe the answer (range, negatives, zero) and apply to its
real numbers — a rational, a real a + b√d, or the items of a set or tuple. A choice, a complex number or an expression
has no real number to filter, so answer filters are not offered for such categories and an answer filter never accepts
such an exercise. Options that cannot all hold (an empty range, a range outside every answer the category produces,
excluding the only possible values) are named before anything is generated; `generateBatch` refuses contradictory
filters at once, and its attempt budget stays bounded otherwise.
