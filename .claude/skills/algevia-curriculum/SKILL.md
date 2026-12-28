---
name: algevia-curriculum
description: >-
  Designs and checks the structure of Algevia's learning content: domains, subjects, topics, planned and
  published lessons, measurable objectives, the concept graph with prerequisites, learning paths, coverage of
  exercise categories and puzzle types, and stable content identifiers. Use before writing lessons for a new
  domain or subject, when adding, moving, splitting or renaming a lesson, concept or path, when a prerequisite,
  next lesson, related topic or concept-to-exercise link is needed, and for questions about what the Learning
  Center covers or in which order to study.
---

# Algevia curriculum (structure, prerequisites, paths)

## Purpose

Decide what is taught, in which order and how it is assessed, before any lesson is written, so that prerequisites,
recommendations, concept maps and mastery all rest on one validated graph.

## When to use

- A new domain or subject (every domain gets its curriculum before its first lesson).
- Adding, moving, splitting, merging or retiring a lesson, concept or learning path.
- "What should I study before X?", "what is not covered yet?", "which exercises are evidence for this concept?"

Not for: the wording of a lesson (`algevia-lesson-authoring`), whether an example is right
(`algevia-content-verification`), or how evidence becomes a recommendation (`algevia-learning`).

## Inputs

- `docs/EDUCATIONAL_CONTENT_SPEC.md` (files, identifiers, rules) and `app/frontend/schemas/learn/source.schema.json`.
- The current structure in `data/source/learn/` (`curriculum/`, `concepts/`, `paths.yaml`) once content exists; the
  example course in `app/frontend/tests/fixtures/learn/`.
- The exercise registry (`app/frontend/src/engines/math/registry.ts`) and puzzle kinds
  (`app/frontend/src/learning/types.ts`): read them, never a remembered count.
- For 4.0 work, rows A03, A07, A08, C01–C18, D01, D03, G10 of `docs/ALGEVIA_4_REQUIREMENTS.md`
  (there C01–C18 are requirements; everywhere else C01 … C36 are exercise categories).

## Constraints

1. **One prerequisite graph, over concepts.** Lessons do not list their prerequisites; they follow from the concepts a
   lesson teaches. One concept is taught by exactly one lesson. Neither graph may contain a cycle.
2. **Identifiers are permanent.** Notes, bookmarks, progress and synced records refer to them. A title may change; an
   id never does, and the id of a retired lesson is never reused.
3. **Objectives are observable:** compute, compare, decide, explain, trace, design. "Understand" and "know" are not
   objectives. Each one is met by an example and tested by a knowledge check or by linked exercises.
4. **No duplicate teaching.** A domain that needs existing material links to its lesson (Applied Statistics to the
   statistics and probability lessons, Advanced SQL to the SQL categories) and adds only what is new.
5. **Nothing is locked.** Prerequisites advise; every lesson opens directly.
6. **Planned is not published.** A planned lesson is visible as a plan only, and never counted as content.
7. **A concept's evidence** names the published exercise types that really test it (D-87): `C35/walks` is one type, `C35` every
   type of the category. It becomes the concept's mastery, so a type that can be answered without the concept is false
   evidence; none is better than a loose one. A type no concept describes stands in `UNTIED`
   (`app/frontend/scripts/learn/exercise-types.ts`) with its reason.
8. No certification syllabus, course outline or book table of contents is copied; the structure is original.

## Workflow

1. List what the domain must enable the learner to do, then its subjects, and per subject 2–6 observable objectives and
   the way each is assessed.
2. Break subjects into topics and lessons of 5–25 minutes. Write the concepts each lesson teaches; if a lesson teaches
   more than four, split it.
3. Connect concepts with `requires`, only to what is needed directly. Mark school knowledge as `assumed`.
4. Map `covers` to exercise categories and puzzle kinds, and `evidence` to the exercise types that test a concept (read
   real exercises of each type first; the validator checks only that the type exists).
5. Add lessons as `planned`; run the validator; change to `published` in the commit that adds the lesson file.
6. Build paths from published lessons, prerequisites first; give each path a level and a one-sentence purpose.
7. Review the order as a beginner: at every lesson, is each concept it uses already taught, assumed or linked?

## Validation

- `cd app/frontend && node scripts/validate-content.ts --coverage` — identifiers, links, places, cycles, path order; it
  also lists categories and puzzle types without a published lesson.
- `npx vitest run tests/unit/learn-content.test.ts` — the validator itself, with one broken course per rule.
- `node scripts/build-learn.ts` — publishes the content; the gate and CI refuse published files that differ from the source.
- By reading: objectives observable, no concept hidden inside another, no subject that repeats an existing one. The
  script cannot judge this; say who reviewed it.

## Output

The curriculum and concept files, the validator's counts and its coverage list, the prerequisite order of the new
lessons in one line each, and the open questions about scope.

## Failure conditions

- A cycle, a broken link, a lesson in two places, a concept taught twice, a path that puts a lesson before its
  prerequisite, a changed or reused identifier.
- A domain whose lessons are written before its curriculum passes.
- An objective nobody can test, or a concept that exists only to connect two others.
- "Complete coverage" claimed while the coverage list is not empty.

## Examples

- **Right:** Machine Learning: `con-gradient-descent` requires `con-partial-derivative` (taught in Differential Calculus)
  and links there instead of teaching derivatives again.
- **Right:** a cycle "matrix inverse ↔ determinant" is reported → split the lesson into the 2×2 formula and the general
  criterion, so that each concept has one place.
- **Wrong:** adding `prerequisites: [les-…]` to a lesson to force an order the concept graph does not support.
- **Wrong:** renaming `les-det-2x2` to match a new title; change the title only.
