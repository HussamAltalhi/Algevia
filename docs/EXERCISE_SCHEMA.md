# Exercise Schema 2.0

TypeScript definition: `app/frontend/src/core/types.ts`. Import validation: `src/data/io.ts` (`validateExercise`).
JSON Schema: `app/frontend/schemas/exercise.schema.json` (with per-category `data` and `answer.value`), with schemas for
chunks, manifests and dictionaries beside it; `node scripts/validate-data.ts` checks every published file (AUD-017).

```jsonc
{
  "id": "C04-L3-000123",            // corpus: <category>-L<level>-<6-digit index>; on-demand: G-<category>-L<level>-<10 hex of fingerprint>
  "schemaVersion": "2.0",
  "category": "C04",                 // registry id (C01-A … C14; extension dataset 3.0.0: C15 … C20)
  "subcategory": "variables_both_sides",   // engine-defined; legacy imports use legacy_* names
  "difficulty": 3,                   // 1 Beginner … 5 Expert
  "handwritingIntensity": "moderate",// light | moderate | heavy | very_heavy (estimated from step count + matrix cells)
  "question": { "latex": "7x + 3 = 4x + 24", "plainText": "7x + 3 = 4x + 24", "instructionKey": "q.lin.solve" },
  "data": { … },                     // structured problem (see below) — the ONLY input used by verifiers
  "answer": { "latex": "x = 7", "plainText": "x = 7", "value": { "x": 7 } },
  "solutionSteps": [ { "k": "lin.collect", "p": {…}, "tex": "3x = 21" } ],   // k = i18n key "step.<k>"
  "verification": { "checks": ["integer_answer", "substitution_direct_evaluation", …], "passed": true, "verifier": "lineq-eval@1" },
  "seed": "corpus-v2|C04|L3|C04|3#57",   // regeneration seed (legacy: "legacy:<id>")
  "generatorVersion": "C04@2.0.0",
  "fingerprint": "a1b2c3d4e5f60718",     // FNV-1a 64 of the category canonical form
  "crossFingerprint": "…",               // linear-system categories only (C02/C03/C07/C08)
  "provenance": { "source": "generated" } // or { "source": "legacy-import", "legacyId": "V04-0001", "legacyHash": "…" }
}
```

In the app only, an exercise read from an imported batch file also carries `provenance.importCheck`: `"corpus"`
(identical to the published record), `"regenerated"` (identical to the exercise regenerated from its seed) or
`"verifier"` (offline: answer recomputed by the independent verifier, displayed text not compared) or `"current"` (the
file held a different version — older or edited — and the trusted current version is shown instead, R-011). It is never stored
in the published data and is removed on export (AUD-012, `app/frontend/src/data/importCheck.ts`).

## `data` per category
| Category | data |
|---|---|
| C01-A/B | `{ n, A, kind: "evaluate" | "equation", rhs?, method, line? }`; equation entries `[a,b]` mean a·x+b |
| C02 | `{ A, b, vars, D, Ds }` · C03/C07/C08: `{ A, b, vars, moved? }` (`moved` = terms written on the right side) |
| C04–C06 | `{ eq }` AST: `term{c,x}`, `group{k,in}`, `frac{k,den,in}`, `sum{items}`, `eq{L,R}` (rational strings) |
| C09 | `{ A, coefs }` p(A) = Σ coefs[k]·A^k |
| C10 | `{ A, withAdjugate }` |
| C11 | `{ a, b, c, form: left | right | both }` |
| C12 | `{ A, b, x0, iterations, tolerance, digits }`; answer.value `{ exact, iterationsPerformed, converged, approximation }` |
| C13 | `{ form, n, k[], mats{A,B,C} }` forms: basic, scalar, both_sides, transpose, parentheses, nested, fractional, multiple_known, AX, XA, AXB, combined |
| C14 | `{ n, vars, lhs:[{s,M}], rhs:[{s,M}] }`, entries `{c:[coef per var], k}` |
| C15 | `{ base, digits }` (digits 0–9, A–J); answer.value `{ value }` |
| C16 | `{ kind: reduce \| product \| power \| inverse \| congruence, n, a, b?, k? }`; `{ value }` in 0 … n − 1 |
| C17 | `{ kind: gcd \| lcm, nums[2..3] }`; `{ value }` |
| C18 | `{ kind: factorialQuotient \| permutations \| combinations \| arrangements \| atLeastOne, n, m?, r?, w?, counts?, word? }`; `{ value }` |
| C19 | `{ A, kind: triangular \| general \| block }`; answer.value `{ values }` ascending, with multiplicity |
| C20 | `{ kind: union2 \| intersection2 \| union3 \| neither \| divisible, given }`; `{ value }` |

Extension step kinds (`base.*`, `mod.*`, `euclid.*`, `lcm.*`, `comb.*`, `eig.*`, `sets.*`) carry their numbers in `p`
and are re-derived by `scripts/verify/steps_ext.py` (Release C, D-65).

Computer Science records (CS01–CS09, dataset 1.0.0, Release D, D-66) use the same envelope. `answer.value` is
`{ value }` or `{ sequence }` (integers in the order asked). Data: CS01 `{ kind, a, b?, k?, width? }`; CS02
`{ kind, vars, expr, inputs? }` (expression tree); CS03 `{ kind, rows, sql }` (display lines of one SELECT);
CS04 `{ kind, a, … }`; CS05 `{ kind, ops | keys }`; CS06 `{ kind, procs, q? }`; CS07 `{ kind, ip, prefix, … }`;
CS08 `{ kind, delta, accept, w | len }`; CS09 `{ kind, prog, out }` (statement tree). Step kinds `bits.*`, `logic.*`,
`sql.*`, `algo.*`, `ds.*`, `sched.*`, `net.*`, `dfa.*`, `trace.*` are re-derived by `scripts/verify/steps_cs.py`.

Later datasets use the same envelope. Mathematics 3.1.0 and 3.2.0 (C21–C36) and Computer Science 1.1.0 and 1.2.0 (CS10–CS29) may carry an
answer form in `answer.value`; the forms, how they are typed and how they are compared: `docs/ANSWER_FORMS.md`. Data and steps of each category:
`docs/MATH_DATASET_32.md`, `docs/CS_DATASET_12.md` and the JSON Schemas in `app/frontend/schemas/`.

Batch export format: `{ "format": "algevia-batch", "schemaVersion": "2.0", "exported": ISO, "exercises": [...] }` (≤ 5,000 items, ≤ 25 MB).
