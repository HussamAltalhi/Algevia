# Exercise Schema 2.0

TypeScript definition: `app/frontend/src/core/types.ts`. Import validation: `src/data/io.ts` (`validateExercise`).
JSON Schema: `app/frontend/schemas/exercise.schema.json` (with per-category `data` and `answer.value`), with schemas for
chunks, manifests and dictionaries beside it; `node scripts/validate-data.ts` checks every published file (AUD-017).

```jsonc
{
  "id": "C04-L3-000123",            // corpus: <category>-L<level>-<6-digit index>; on-demand: G-<category>-L<level>-<10 hex of fingerprint>
  "schemaVersion": "2.0",
  "category": "C04",                 // registry id (C01-A … C14)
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

Batch export format: `{ "format": "algevia-batch", "schemaVersion": "2.0", "exported": ISO, "exercises": [...] }` (≤ 5,000 items, ≤ 25 MB).
