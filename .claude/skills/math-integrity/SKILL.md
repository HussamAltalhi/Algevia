---
name: math-integrity
description: >-
  Verifies the correctness of Algevia's published exercises, mathematics and Computer Science: generators,
  independent verifiers, worked steps, exact final answers and answer forms, uniqueness, quotas, and the seven
  versioned datasets with their manifests, chunks and checksums. Use whenever a change touches
  app/frontend/src/engines/math, app/frontend/src/engines/cs, app/frontend/src/core, the corpus builders,
  scripts/verify or app/frontend/public/data; when an exercise, answer or solution step looks wrong; and for
  questions about exercise counts, coverage, duplicates, difficulty distribution or adding a category. Lesson
  examples belong to algevia-content-verification.
---

# Math integrity (generators, verifiers, corpus, catalogue)

## Purpose

Algevia's value rests on every exercise being correct. A correct final answer is **not enough**: the worked
solution must also be valid step by step, and the final answer must be exact, obtained without rounding: an integer
in datasets 2.1.0, 3.0.0 and CS 1.0.0 (intermediate fractions are fine); an answer form (`docs/ANSWER_FORMS.md`,
D-72), meaning an exact number in Q(i, √d) or a set of them, in new datasets such as 3.1.0 (C21–C23) and 3.2.0 (C24–C36, also tuples and one choice; each category has its own
engine in `src/engines/math/m32/` and its own checker module in `scripts/verify/m32/` (`c24.py` … `c36.py`) with `expect` for the steps
and `chk` for the answer, documented in `docs/MATH_DATASET_32.md`). A form is
verified by SymPy from a programmatically built number (`scripts/verify/forms.py`, never `sympify`). This skill also covers the exercise catalogue — targets, quotas, uniqueness and
coverage — because those invariants are checked by the same pipeline.

## When to use

- Engine, core arithmetic, corpus, manifest or verifier changes; a new category or dataset version.
- "This exercise is wrong", "how many exercises are there", "why did this seed give another exercise".
- Exact computation reused elsewhere: a laboratory, calculator or tutor that relies on an engine or on `core/`.

Not for: worked examples inside lessons (`algevia-content-verification`), puzzles (`algevia-puzzle-integrity`),
scoring of typed answers (`algevia-learning`).

## Inputs

Read before changing anything:

| What | Where |
|---|---|
| Catalogue: 15 targets, total 51,000, level distributions; `EXT_CATEGORIES` (3.0.0), `M31_CATEGORIES` (3.1.0), `M32_CATEGORIES` (3.2.0), `CS_CATEGORIES` | `app/frontend/src/engines/catalog.ts` |
| Registry: the catalogue with the generator of each category (3.2.0 in `m32/index.ts`), `generateBatch`, `regenerate`; a page loads it through `engines/load.ts` when an exercise is made or checked (D-90) | `app/frontend/src/engines/math/registry.ts` |
| Answer forms: exact Q(i, √d), safe parser, comparison (D-72) | `app/frontend/src/core/qfield.ts`, `app/frontend/src/core/expr.ts`, `app/frontend/src/learning/forms.ts`, `docs/ANSWER_FORMS.md` |
| Engine contract (`generate`, independent `verify`, `version`) | `app/frontend/src/engines/math/common.ts` |
| Exact arithmetic (BigInt rationals — no floats), matrices, seeded RNG | `app/frontend/src/core/rational.ts`, `app/frontend/src/core/matrix.ts`, `app/frontend/src/core/rng.ts` |
| Exercise record schema 2.0 | `docs/EXERCISE_SCHEMA.md` |
| Validation, duplicate policy, category specs | `docs/VALIDATION_PROTOCOL.md`, `docs/DUPLICATE_POLICY.md`, `docs/MATHEMATICAL_CATEGORY_REGISTRY.md`, `docs/MATH_ENGINE_SPECIFICATION.md` |
| Corpus builder (deterministic) / SymPy verifier | `app/frontend/scripts/build-corpus.ts` / `scripts/verify/verify_corpus_sympy.py` |
| Property tests for all 15 engines | `app/frontend/tests/unit/math.test.ts` |
| Extension dataset 3.0.0 (Release C, D-65): C15–C20 in `EXT_CATEGORIES`, engines `numbers.ts` / `discrete.ts`, builder, step checker, tests | `app/frontend/scripts/build-ext.ts`, `scripts/verify/steps_ext.py`, `app/frontend/tests/unit/math-ext.test.ts`, `tests/python/test_ext_verifiers.py` |
| Computer Science dataset 1.0.0 (Release D, D-66): CS01–CS09 in `CS_CATEGORIES`, never counted as mathematics; engines, step checker (SQL only in `sqlite3 :memory:`), tests | `app/frontend/src/engines/cs/`, `scripts/verify/steps_cs.py`, `app/frontend/tests/unit/cs.test.ts`, `tests/python/test_cs_verifiers.py` |
| Computer Science dataset 1.1.0 (Release K, D-73): CS10–CS16 in `CS11_CATEGORIES` (`CS_DOMAIN_CATEGORIES` = all 16), `choice` answer form; step checker; tests | `app/frontend/src/engines/cs/{advsql,complexity,dbdesign,memory,crypto,network,software}.ts`, `scripts/verify/steps_cs11.py`, `app/frontend/tests/unit/cs-11.test.ts` |
| Computer Science dataset 1.2.0 (Release P, D-78): CS17–CS29 in `CS12_CATEGORIES` from `src/engines/cs/p/index.ts`; the forms multi, match, order, tok, table, rows (`docs/ANSWER_FORMS.md` §6); `data.diagram`; one Python module per category | `app/frontend/src/engines/cs/p/*.ts`, `app/frontend/src/engines/cs/forms.ts`, `scripts/verify/cs12/`, `scripts/verify/steps_cs12.py`, `scripts/verify/cs12_checks.py`, `app/frontend/tests/unit/cs-12.test.ts`, `docs/CS_DATASET_12.md` |
| Generation options (AUD-014): accept-only filters, never passed to engines; offered from the measured table (D-75), rebuilt with `node scripts/build-option-table.ts` after any engine version bump (a test fails while the table is stale) | `app/frontend/src/engines/math/options.ts`, `app/frontend/src/engines/math/option-table.ts`, `app/frontend/tests/unit/gen-options.test.ts` |

Rules of the step verifier, of imported files and of corpus loading:
[references/step-verifier-rules.md](references/step-verifier-rules.md).

## Constraints

Approved quotas and the 51,000 total are owner decisions. Never change a target, quota or level distribution, and
never pad counts, without explicit owner approval. New mathematics goes only into a separate versioned dataset
(D-63, D-65): `node scripts/build-ext.ts` writes `public/data/mathematics-ext/` and never touches 2.1.0; verify it with
`--root mathematics-ext/manifest.json` (SymPy with `--stamp`, then `verify_steps.py`). The extension totals 10,500
(C18 500, the others 2,000); its quotas are what the engines fill with distinct verified exercises. Computer
Science (D-66) is built with `node scripts/build-ext.ts --dataset cs` into `public/data/cs/` (9,000, 1,000 per
category) and verified with `--root cs/manifest.json`; it is a separate domain and never part of a mathematics count.
CS 1.1.0 (D-73) is built with `--dataset cs11` into `public/data/cs-11/` (7,000) and verified with `--root cs-11/manifest.json`.
CS 1.2.0 (D-78) is built with `--dataset cs12` into `public/data/cs-12/` (13,000) and verified with `--root cs-12/manifest.json`;
its checkers are one module per category in `scripts/verify/cs12/` (`cs17.py` … `cs29.py`, standard library only), found automatically.

**Frozen (4.0, D-81):** all published datasets keep their ids, fingerprints and chunk bytes. Educational examples,
knowledge checks and laboratory presets are never added to, or counted as, published exercises. An exact result
shown by a tool comes from `core/` or an engine, not from a second implementation.

## Workflow

1. **Locate the scope.** Name the categories (C01-A … C14) and files involved. For a reported bad exercise, get its
   id (`C13-L4-000123`) and load the record: the root manifest `app/frontend/public/data/manifest.json` maps each
   category id to its folder (`categories[].manifest`, e.g. C07 → `mathematics/gauss-jordan/manifest.json`); in that
   category manifest, `files[].firstId/lastId` locate the chunk and `files[].path` is relative to the category folder;
   a chunk is `{ "exercises": [ … ] }`. Solution steps are `{ k: <step kind>, p?: {…}, tex: <LaTeX> }`; row operations
   inside one step apply in sequence to already-updated rows.
2. **Reason about the mathematics yourself first.** Recompute the answer independently (by hand or with SymPy), then
   check each solution step: every step must follow from the previous one by a valid operation, notation must match
   the category (determinant expansion, row operations, Cramer ratios, Gauss-Seidel iterations …), and the last step
   must equal `answer.value`. Watch for: division by zero / singular matrices, sign errors in cofactor expansion,
   row operations applied to only part of an augmented row, non-integer answers reached by rounding, and C12
   (Gauss-Seidel) where `answer.value.approximation` is decimal by design but `answer.value.exact` must be exact.
3. **For engine changes**, keep generator and verifier independent: the verifier must recompute from
   `data`, not trust fields the generator wrote. Add or extend a fast-check property in
   `app/frontend/tests/unit/math.test.ts` for any new rule or edge case you fixed.
4. **Run the checks** listed under Validation; name the ones you did not run.
5. **If generator output changes** (any engine edit that alters generated records), the corpus must be rebuilt on
   purpose — it is never rebuilt silently:
   1. bump the engine's `version` and `DATASET_VERSION` in `app/frontend/scripts/build-corpus.ts`;
   2. `cd app/frontend && node scripts/build-corpus.ts` (deterministic; `--only C04` to limit);
   3. re-run the corpus inventory, then SymPy **with `--stamp`** to record the verification in the manifests;
   4. run vitest and E2E (regression-gate skill). Expect changed ids/fingerprints for regenerated items; say so.
   Ask the owner before regenerating published data — it changes what is deployed. Also say that batch files exported
   before the change will be refused on import (they no longer match the trusted copy); the app then offers the current
   version of those exercises (R-011).

## Validation

Repository root unless noted:

- Corpus invariants (independent, read-only, ~1 s):
  `node ${CLAUDE_SKILL_DIR}/scripts/corpus-inventory.mjs` (add `--only C02,C13` to narrow, `--json out.json` to save)
- Unit + property tests: `cd app/frontend && npx vitest run --reporter=default`
- Independent SymPy check of every published record (~45 s):
  `<python> -I -B scripts/verify/verify_corpus_sympy.py [--only C07,C08] [--sample N]` — `<python>` is
  `runtime\python312\python.exe` on the owner's Windows machine (git-ignored, project-local) or any Python 3.12 with
  `sympy==1.14.0`. An ordinary run writes its report to the git-ignored `reports/local/latest/`; only a full
  run with `--stamp` (or `ALGEVIA_EVIDENCE=1`) replaces the tracked `reports/data/sympy-verification.json`, together
  with the manifest stamps. `--only`/`--sample` runs never replace it. Cross-category duplicate checks need runs
  without `--only`. A full corpus build (`cd app/frontend && node scripts/build-corpus.ts`) likewise records its
  log in the tracked `reports/data/corpus-build-log.json`; `--only`/`--out` builds log to the run folder.
- Independent check of **every worked-solution step** (~20–35 s, writes nothing unless `--json <file>`):
  `<python> -I -B scripts/verify/verify_steps.py [--only C07] [--sample N] [--json out.json]` — standard
  library only, so any Python 3.12 works. It re-derives every number, matrix, row operation and intermediate
  equation from `data`; an unknown step kind is a failure. **A new step kind needs a checker in
  `scripts/verify/verify_steps.py` before it can ship**, plus a case in `tests/python/test_verify_steps.py`
  (which mutation-tests the checker so it cannot pass vacuously), a label in both languages and its name in
  `app/frontend/schemas/exercise.schema.json` (`app/frontend/tests/unit/data-schema.test.ts` compares the two lists).
- Structure of every published file (JSON Schema, AUD-017): `cd app/frontend && node scripts/validate-data.ts`;
  it also requires each manifest's `subcategories` to be exactly those its records use (R-006). An engine's own
  `subcategories` must name everything it generates (unit test per category).

**What "pass" means.** All of: corpus inventory exits 0 (stored = manifest = target per category, per-level counts = quotas, SHA-256 and
record counts match, schema 2.0, `verification.passed` with checks, ≥ 1 solution step, every answer leaf an integer
except the C12 approximation and the answer forms of 3.1.0 (whose canonical shape is checked instead), 0 duplicate ids / fingerprints / structured data / question LaTeX / cross-fingerprints);
vitest green; SymPy reports 51,000 checked, 0 failed; `verify_steps.py` reports 51,000 records / every step verified,
0 failures; the same with `--root mathematics-ext/manifest.json` reports 10,500 / 58,555 steps, with `--root mathematics-31/manifest.json` 6,000 / 21,492 steps, with `--root mathematics-32/manifest.json` 32,500 / 128,627 steps, with `--root cs/manifest.json` 9,000 / 44,824 steps, with `--root cs-11/manifest.json` 7,000 / 22,106 steps, and with `--root cs-12/manifest.json` 13,000 / 77,761 steps. Report the actual numbers — never infer a pass from a partial run.

## Output

A short report: scope, what was checked (command + numbers), failures with exercise ids and the exact wrong step,
fixes made, and whether the corpus/manifests changed (and therefore needs owner approval before deployment).
Report to the owner in the language they use (currently English), with English identifiers.

## Failure conditions

Not SAFE, and not to be explained away:
- any verifier failure, an unknown step kind, or a verifier that reads what the generator wrote instead of recomputing;
- a chunk, id or fingerprint of a published dataset that changed (`git diff --stat` on `public/data` is not empty);
- a count, quota or level distribution that differs from the approved one, in either direction;
- a rounded value presented as exact, or an equal final answer reached by an invalid step;
- a partial run (`--only`, `--sample`) reported as a full one.

## Examples

- **Right:** "C13-L4-000123 looks wrong" → load the record, recompute by hand and with SymPy, check every step, then
  fix the engine, bump its version, and ask before rebuilding published data.
- **Right:** "Add a category on conic sections" → new dataset version and folder, engine with independent verifier,
  SymPy and step checkers, option table, counts reported separately; the older datasets stay byte-identical.
- **Wrong:** editing one record in a chunk by hand, or loosening a verifier until a generated exercise passes.
- **Wrong:** reaching a round total by lowering the uniqueness rule.
