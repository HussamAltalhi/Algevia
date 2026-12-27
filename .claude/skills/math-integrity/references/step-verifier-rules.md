# Step-verifier, import and loading rules worth knowing

## Step-verifier rules

- Equation steps must keep L − R **exactly** (expand, collect, move terms), scale it exactly (divide by the x
  coefficient, multiply by the LCM) or equal the matrix-entry equation exactly — "same solution" is not enough, because
  with x = 0 a wrong coefficient keeps the solution.
- Determinant equations (C01-A L4/L5, C01-B L5) must write out the expansion before the linear form `\det = ax + b`:
  ad − bc with the entries containing x substituted (`det2.*` steps), or the cofactor expansion along a row/column that
  contains x, so every minor is numeric (`det3.*` steps, line stored in `data.line`). The 2×2/3×3 checkers work on
  entries as linear forms in x, so the same checkers verify evaluation and equation records (R-008).
- Where values cannot tell formulas apart (A = A⁻¹ in AXB exercises, nilpotent A in polynomials, |−1| vs |1|), the
  formula's *shape* is checked as text: `X = A^{-1}CB^{-1}`, polynomial exponents/coefficients, signed entries.
- Notes (not failures) count ambiguous-but-correct presentation: Sarrus factors written side by side (`234` = 2·3·4),
  1×1 minors written `|−1| = −1`, negative denominators in Gauss-Seidel formulas, `+ 0` constant terms, `0X` in
  questions. Roadmap R-007.

## Imported exercises (AUD-012)

Engine verifiers recompute `answer.value` from `data`; they never read `answer.latex`, the question text or the steps,
so they cannot vouch for an imported record. `app/frontend/src/data/importCheck.ts` compares each imported record with
a trusted copy instead — the published record (`loadById`) or, for `G-` ids, `regenerate(category, seed, difficulty)`
— and only falls back to the verifier (flagged `importCheck: "verifier"`) when the published data is unreachable.
A refused record's trusted copy is returned as `current` (R-011); when every refused record has one, the page offers
to load those copies (flagged `importCheck: "current"`) — the file's own content is never shown.
Generation from the UI passes no `GenOptions`; if generation options become user-settable (AUD-014) they must be
stored in the exercise, or `G-` exercises made with them will no longer regenerate and will be refused on import.

## Corpus loading (difficulty)

`loadFromCorpus` in `app/frontend/src/data/corpus.ts`: a fixed level keeps its original seeded algorithm (existing
seeds reproduce the same exercises — pinned by a snapshot test); "mixed" splits the quantity over the levels in
proportion to what each level publishes (`mixedAllocation`, largest remainders, capped by availability) and
interleaves them (AUD-007). Chunks hold a single level, so never fill a mixed batch chunk by chunk.
