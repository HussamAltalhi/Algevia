# Answer forms (Algevia 3.1, Release J, D-72)

Answer representations for **new** mathematics datasets. Every existing answer shape keeps its exact meaning and its
code path in `app/frontend/src/learning/assess.ts`: named unknowns, `det`, matrices, vectors, the Gauss–Seidel
iterate, `{value}`, `{values}` and `{sequence}`. Stored results and historical scores are unchanged. A record uses the
new forms only through one new key, `answer.value.form`, which no record of datasets 2.1.0, 3.0.0 or CS 1.0.0 has. A
record with a form has nothing else in its answer value. A malformed form makes the exercise "unassessable"; it is
never scored.

## 1. The forms

`answer.value = { "form": F }`, where `F` is one of these:

| `t` | Meaning | Stored (JSON) | Typed by the learner |
|---|---|---|---|
| `num` | an exact number in Q(i, √d): a + b√d + (c + e√d)i, d squarefree ≥ 1 | `{"t":"num","d":5,"c":["3","-2","0","0"]}`: rationals as `"p/q"` strings in lowest terms; d = 1 exactly when there is no surd part | one field, as an expression: `3-2√5`, `3 - 2sqrt(5)`, `(6-4√5)/2`, `1/2 + 3i`, `√7 i/2`, `٣/٤`, `0.75` |
| `approx` | a real number to a stated tolerance (for numerical methods) | `{"t":"approx","v":"1.41421","tol":"0.00005"}` | one field, any real expression |
| `set` | a set of values, order free | `{"t":"set","items":[F,…]}` (distinct items) | one field: `2, -3` or `{2, -3}`; `;` `،` `؛` also separate |
| `multiset` | values with multiplicity, order free | `{"t":"multiset","items":[F,…]}` | one field: `1, 1, -2` |
| `tuple` | ordered values of known length | `{"t":"tuple","items":[F,…]}` | one field per item |
| `expr` | a symbolic expression in declared variables | `{"t":"expr","v":"3x^2 - 2x","vars":["x"]}` | one field, an expression in those variables |
| `choice` | one option of 2–6 (Release K, D-73; CS 1.1.0) | `{"t":"choice","options":[{"tex":"O(n)","text":"O(n)"},…],"k":1}`: options in a fixed order, `k` the index of the right one | a radio group; the typed value is the option's index (`"1"`), anything else is malformed |

Release J publishes `num` (C22, C23) and `set` of `num` (C21). The comparison rules for `approx`, `multiset`, `tuple`
and `expr` are implemented and unit-tested, but no published dataset uses them yet.

## 2. Reading typed answers safely

The answer parser is `app/frontend/src/core/expr.ts`: a tokenizer and a recursive-descent parser into a small tree. It
never uses `eval`, `Function` or dynamic code. It accepts:

- numbers: integers and decimals, with Arabic-Indic and Persian digits and `٫` as the decimal separator;
- the operators `+ - * / ^` and also `− × · ÷`, `²` and `³`;
- parentheses, unary minus, and implicit multiplication (`2x`, `3√5`, `2i`, `(x+1)(x-1)`);
- `√` and `sqrt()`, `i`, `π`/`pi` and `e`;
- the functions `abs`, `ln`, `log`, `exp`, `sin`, `cos` and `tan` (`log(x, b)` is log base b of x), and `|x|`;
- the variables the exercise declares.

The parser's limits:

- input: at most 200 characters, nesting depth 40, and numbers of at most 40 digits;
- exact powers: integer exponents up to |k| ≤ 64;
- refused input: scientific notation (`1e5` would otherwise read as 1·e·5), names it does not know, and anything
  outside the grammar.

A refused input is "malformed": the learner is told, and it is never scored as wrong. While the learner types, the
field shows how their answer was read, as LaTeX generated from the parsed tree.

## 3. Comparison

- **`num`.** The typed tree is evaluated exactly in Q(i, √d) (`app/frontend/src/core/qfield.ts`, class `QN`): integer
  powers, division by the conjugate, and `√q` for rational q. When the typed value is in the same field, equality is
  exact. When it leaves the field (`√3 − √3 + 2`, `π`), it is evaluated in complex floating point and compared with a
  relative tolerance of 1e-12. An answer that equals the expected value only through cancellation is therefore
  accepted, and a different value is not.
- **`approx`.** |typed − v| ≤ tol, with exact rationals when the typed value is rational and floating point otherwise.
  The tolerance belongs to the exercise.
- **`set`.** This is set equality: every typed value must be a solution and every solution must be typed. Writing a
  value twice changes nothing ({1, 1} = {1}). A missing or extra solution is incorrect.
- **`multiset`.** The counts must match, so a double root is typed twice.
- **`tuple`.** Item by item, in order.
- **`expr`.** For one variable with rational-function expressions, the comparison is exact. With degree bounds n₁/m₁
  and n₂/m₂, f₁ − f₂ = (P₁Q₂ − P₂Q₁)/(Q₁Q₂) has a numerator of degree at most n = max(n₁ + m₂, n₂ + m₁). Agreement at
  n + 1 rational points where both are defined therefore proves equality (points where a denominator vanishes are
  skipped). Otherwise, for several variables or for sin, ln and similar, the expressions are compared at 9 fixed
  points of the declared domain (default 0.3–2.7) with a relative tolerance of 1e-9, and at least 5 points must be
  defined. This rule is probabilistic and is never used for `num`.

## 4. Independent verification

The checks run at three levels:

- **TypeScript.** Each engine verifies its own output by another route. C21 substitutes every root into ax² + bx + c
  exactly and derives the root count from Δ. C22 inverts the operation: w·(z/w) = z, powers by repeated
  multiplication, and |z/w|² = |z|²/|w|². C23 enumerates the whole sample space.
- **SymPy.** `scripts/verify/forms.py` builds the stored form as a SymPy number programmatically: `sp.Rational`,
  `sp.sqrt(d)` and `sp.I`, never `sympify`. It also checks the canonical form. `verify_corpus_sympy.py` then derives
  each answer independently:
  - `chk_quad`: `sp.roots`, with each root matched exactly once;
  - `chk_cx`: complex arithmetic and `sp.Abs`;
  - `chk_prob`: `sympy.stats` (`Binomial`, `Bernoulli`), or `itertools` enumeration for dice and draws.
- **Steps.** `scripts/verify/steps_ext.py` (C21–C23) rebuilds every step's TeX and parameters from `data`, using
  integer and `Fraction` arithmetic and its own TeX writer for Q(i, √d). It also asserts each step's mathematics,
  for example a·x² + b·x + c = 0 for both parts of every root.

Unit tests (`tests/unit/answer-forms.test.ts` and `tests/unit/math-31.test.ts`) check several properties:

- field arithmetic against floating point;
- text round trips through the parser;
- refusal of non-grammar input (`alert(1)`, `__proto__`, `1;2` and others);
- exact identity of rational functions, including a polynomial that agrees with x at four points but is refused;
- set and multiset semantics;
- that every published answer's display text is assessed as correct and that a changed answer fails verification.

## 5. Display

A `choice` is shown as "(B) O(n)": the letter of its position and the option text. The question repeats the
lettered options, so a printed or exported question is complete without the answer field.

`formText` gives plain text that the parser reads back to an equal value; it is shown as "the expected answer" after
checking. `formTex` and `QN.tex()` give LaTeX:

- `\frac{1 + 3\sqrt{5}}{2}`;
- `-3 + 2i`;
- `\frac{\sqrt{7}}{2}\,i`.
