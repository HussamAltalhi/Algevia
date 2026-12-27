---
name: algevia-content-verification
description: >-
  Independently verifies Algevia's educational content: recomputes worked examples, displayed calculations,
  formula examples and knowledge-check answers with exact arithmetic, SymPy or a second method, runs program and
  SQL examples and compares their output, checks references and provenance, and separates mechanically verified
  facts from editorial review. Use after writing or changing any lesson, formula, glossary entry, puzzle
  tutorial or laboratory preset, before publishing content, when someone doubts an example, a definition or a
  source, and for questions about how many examples are verified and how. Wording, level and translation belong
  to algevia-lesson-authoring.
---

# Algevia content verification (examples, answers, sources)

## Purpose

Make "verified" mean something: another method reached the same result, and a wrong answer would have been noticed.
Whoever or whatever wrote the example is not its verification.

## When to use

- After any change under `data/source/learn/` or `scripts/verify/learn/`.
- A report that an example, a definition, a program output or a reference is wrong.
- Counting examples for a report: total, executed checks, review only.

Not for: published exercises (`math-integrity`), generated puzzles (`algevia-puzzle-integrity`), style and level
(`algevia-lesson-authoring`).

## Inputs

- The content source and `docs/EDUCATIONAL_CONTENT_SPEC.md` (kinds of check).
- `scripts/verify/verify_lessons.py`, the check modules in `scripts/verify/learn/`, and their tests in
  `tests/python/test_verify_lessons.py`.
- For sources: the references file and the opened original, not a search result or a memory of it.

## Constraints

1. **Independence.** The check recomputes from `given` by another route than the text (SymPy, brute force, a library,
   an identity). Repeating the shown steps in code is not a check.
2. **A check must be able to fail.** The verifier repeats each one with a wrong answer and refuses it if it still
   passes; do not defeat this with a claim that ignores `answer`.
3. **The learner must see what was checked.** The verifier compares `given` with the shown problem and `answer` with the
   shown result; a key in `stated` is one it could not compare, so read it.
4. **Executed and reviewed are different words.** `review` items are counted apart and never called verified. No
   confidence percentage is ever given.
5. **Development-time only.** Programs run here, in an empty temporary folder with a time limit, from text of this
   repository. Nothing of this runs in the app or the Worker, and no example needs a network, a file or a secret.
6. **Definitions, history, law and research** cannot be computed: check them against an authoritative source that was
   opened, record version or date, and keep them `review`.
7. Simulated numbers are labelled as illustrative, with their seed; they are not experimental results.

## Workflow

1. Run both tools. Read the counts: does the number of executed checks match the examples that contain a computation?
2. For each failure, solve the example by hand first. Decide whether the text, the data or the check is wrong, and fix
   that one.
3. For `review` items, ask whether a computation is possible after all. If not, read the source and note what was
   compared.
4. Write a `script` check when a claim would be longer than one line: `CHECKS = {"ex-id": function}` in
   `scripts/verify/learn/`, returning `True` or a message.
5. Extending the verifier: first a test with wrong content that it must report, then the code.
6. Read what no tool sees: run the verifier with `--unread` for the formulas it could not read, then every plain
   statement ("TP = 3"), number word, symbolic formula and definition, in both languages.
7. Sample at least one example per lesson and recompute it without looking at its check.

## Validation

- `runtime\python312\python.exe -I -B scripts/verify/verify_lessons.py` (root; needs Node for the source)
- `runtime\python312\python.exe -I -B -m pytest -q tests/python/test_verify_lessons.py -p no:cacheprovider`
- `cd app/frontend && node scripts/validate-content.ts`

Pass means exit code 0 of all three, no missing interpreter, and the review-only list read by someone.

## Output

Lessons and items checked, executed checks by kind (claims, script, code), calculations and programs, review-only items
with what they were compared with, failures with the exact wrong place, and what remains unverified.

## Failure conditions

- A wrong answer, a wrong displayed calculation, or an output that differs from the program's.
- A check that accepts a wrong answer, ignores the data, or copies the solution's own steps.
- An interpreter that is not installed: the example is not verified; do not skip it.
- A reference that cannot be found or does not say what the text claims: remove the claim.
- "All examples verified" while the review-only count is not zero.

## Examples

- **Right:** an integral example → claim `diff(F, x) == f` on the shown antiderivative instead of integrating again.
- **Right:** a confusion-matrix example → precision and recall recomputed as fractions from the listed predictions.
- **Wrong:** claim `answer == 10` for an example whose answer is 10.
- **Wrong:** changing a wrong expected output to whatever the program printed without asking why they differ.
