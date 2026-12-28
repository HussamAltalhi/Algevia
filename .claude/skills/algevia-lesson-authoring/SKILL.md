---
name: algevia-lesson-authoring
description: >-
  Writes and edits Algevia's educational content in Arabic and English: lessons, worked examples, knowledge
  checks, glossary terms, formula entries, flashcard sources, study-guide summaries, puzzle tutorials and
  laboratory instructions, with sound instructional design, consistent scientific terminology and recorded
  provenance. Use for any text a learner reads to learn, for translating or correcting terms, for code examples
  in lessons (Python, C#, JavaScript, TypeScript, SQL, pseudocode), and for reports that an explanation is
  unclear, badly translated, repetitive or too hard. A wrong result, output or source belongs to
  algevia-content-verification. Not for interface labels or exercise generators.
---

# Algevia lesson authoring (bilingual educational content)

## Purpose

Produce short, correct, original explanations that lead from a question to a skill the learner can test, with the same
meaning in both languages.

## When to use

- Writing, correcting, shortening or translating a lesson, example, check, definition, formula entry or tutorial.
- Choosing the Arabic equivalent of a scientific term, or resolving two equivalents of one term.
- Educational text inside a laboratory or a puzzle tutorial.

Not for: order and prerequisites (`algevia-curriculum`), proof that an example is right
(`algevia-content-verification`), buttons and labels (`algevia-ux`), exercise statements (`math-integrity`).

## Inputs

- The lesson's place, concepts and objectives in the validated curriculum; without them, stop and plan first.
- `docs/EDUCATIONAL_CONTENT_SPEC.md` for the file format, the 18-part structure and the inline markup.
- The glossary: search it before writing a definition or translating a term.
- [references/bilingual-terminology.md](references/bilingual-terminology.md) for language and terminology rules.
- For exercises, laboratories or puzzles the lesson links to: open them, so that notation and method agree.

## Constraints

1. **Original text and examples only.** No sentence, exercise, figure or data set from a book, course, exam,
   certification or website. Named research, standards and law only with a real reference that was opened, with its
   version or date. When a source cannot be verified, leave the statement out.
2. **Synthetic data** is labelled as such; no real person, organisation or measurement is implied.
3. **No filler.** Leave out a section that has nothing to say. No sentence that announces the next one, no praise, no
   repeated summary; the validator reports long sentences used twice.
4. **Explain before naming.** Problem or question, then idea, then term, then formula. State assumptions, domain and
   exceptional cases where they matter.
5. **Same meaning in both languages,** not the same word order. Formulas, code and numbers are identical in both.
6. **Safe content model:** YAML blocks and the markup `$…$` and `` `…` `` only; no HTML, no links inside text.
7. **Every example is checkable** and says how (`claims`, `script`, `code`, or `review` with a reason). Do not choose
   `review` for something that can be computed.
8. Cybersecurity and privacy content is defensive and educational; it gives no working attack against real systems and
   no legal advice.
9. Program text is short, runs as shown and prints the shown output. Pick the language that shows the idea best.

## Workflow

1. Write the knowledge checks first, from the objectives. A check asks for a decision or a result, not for a sentence
   from the lesson; each wrong option comes from a real misconception.
2. Write the worked examples: at least five for a classification or subject where that is meaningful, each with a different purpose (basic, variation,
   exceptional case, application, common error), ordered from easy to hard. One idea per step, the reason before the
   calculation.
3. Write the theory the examples need, and nothing else. Match the depth to the lesson's level.
4. Add definitions through glossary ids, formulas through formula ids, common mistakes with their correction, a summary
   of three to five lines, and links to exercises, laboratory and test.
5. Write the second language from the meaning. Read it alone, as if the other did not exist.
6. Add `given` (the data of the shown problem), `check`, and to examples also `answer` (a knowledge check has `options`
   and `correct`, or `form`), and `values` for every intermediate result the steps name; run the validator, then the verifier. The spec, §6, lists what claims may use.
7. Read the page as rendered, in both languages, on a phone width.

## Validation

- `cd app/frontend && node scripts/validate-content.ts` — structure, links, TeX, language parity, terminology, repeats.
- `runtime\python312\python.exe -I -B scripts/verify/verify_lessons.py` (root) — examples, calculations, programs.
- `node scripts/build-learn.ts` (from `app/frontend`) — publishes; then read the lesson in the app at `#/learn?l=<lesson id>`.
- By reading, once per language, and stated as an editorial review: correct meaning, natural Arabic, no literal
  translation, level fits, nothing copied.

## Output

The content files, both tools' results (counts by kind of check, review-only items listed), the new or changed terms,
the references with the date they were opened, and what still needs a subject-matter reader.

## Failure conditions

- An invented reference, statistic, quotation, study or exam figure. Remove it; never soften it into "studies show".
- One language says more, or something else, than the other.
- An example whose answer cannot be recomputed and is not marked `review` with a reason.
- A definition that contradicts the glossary, or a second Arabic term for the same concept without `variantOf`.
- Text that could only have come from a source that was not named.

## Examples

- **Right:** "Write the lesson on Bayes' theorem" → check first ("the test is positive: how likely is the illness?"),
  five examples with exact fractions and `claims`, terms from the glossary, link to category C23.
- **Right:** `ROC curve` → Arabic term with the English one in brackets at first use, kept the same everywhere.
- **Wrong:** "According to a 2021 study, 73 % of data projects fail" with no reference opened.
- **Wrong:** five examples that differ only in their numbers, to reach the target.
