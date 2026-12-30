---
name: algevia-learning
description: >-
  Guards Algevia's learning logic on recorded evidence: answer assessment and scoring, dashboard metrics,
  Mistake Bank and spaced repetition, mastery, Smart Practice, tests and exam simulation, diagnostic, study
  planner, goals, flashcard evidence, reading progress, reports, puzzle results and sessions resumed on the same
  device, the feedback notebook and My Workspace. Use for any change to app/frontend/src/learning, the Practice,
  Test, History, Performance, Review, Smart Practice, Workspace or Home learning views, and whenever someone
  asks how a score, due date, mastery level or personal recommendation is computed. The general order of lessons
  belongs to algevia-curriculum.
---

# Algevia learning logic

## Purpose

Every number the owner sees about their learning must be reproducible from genuine evidence, explainable in one
sentence, and identical on every device with the same synced results. Rules of record: `docs/ASSESSMENT.md` (§1–§6
assessment, scoring, metrics, storage; §11 Mistake Bank and schedule; §12 mastery; §13 Smart Practice; §14 daily
learning; §15 advanced tests and confidence; §16 Dashboard 2.0; §17 My Workspace; §23 lessons, flashcards, tutor; §24–§32 concept mastery, weak areas, diagnostic, next steps, plan and goals,
revision, exam, report, achievements; §33–§36 the puzzles of Release Y, daily pack, staged hints, custom puzzles). Decisions: D-62 (results), D-63 (Algevia 3.0), D-64 (Release B), D-87 (personal
learning).

## When to use

- A change under `app/frontend/src/learning` or to a runner or page that records or shows results.
- A question or bug report about a score, an accuracy, a due date, a mastery level, a streak or a recommendation.
- A new evidence kind, activity, goal, report figure or achievement.

Not for: whether an exercise or its answer is right (`math-integrity`), whether a puzzle is valid or unique
(`algevia-puzzle-integrity`), what a lesson says (`algevia-lesson-authoring`), or how results travel (`algevia-sync`).

## Inputs

- The section of `docs/ASSESSMENT.md` that states the current rule, and the decision-log entry it cites.
- The session shape in `app/frontend/src/learning/types.ts` and the module that computes the number.
- For 4.0 work, the row of `docs/ALGEVIA_4_REQUIREMENTS.md` (group D, or A06, A08, A10, G02–G04).
- One worked case on paper: the evidence, the rule, the expected number.

## Constraints

1. **Sessions are the only evidence.** `LearningSession` documents (`src/learning/types.ts`) are written by the runners
   and never rewritten once completed (`saveSession` ignores a later save; the Worker refuses it). Derived views —
   bank, schedule, mastery, daily status, dashboard — are recomputed from them; do not store copies of derivable
   numbers. New owner choices go into personal items (`algevia-results` store `items`, `src/learning/store.ts`).
2. **Assisted ≠ independent.** A hint or the shown solution before the scored answer makes it *assisted*: never
   mastery evidence, never a Leitner promotion, always counted apart. Viewing alone is no evidence at all.
3. **The first practice check is the scored outcome** (dashboard, bank, mastery agree). Later checks are retries.
4. **Tests count only after submission.** An active test is never graded or used as evidence.
5. **Count each session once** (dedupe by id); identity of an exercise = `id|fingerprint` (`exerciseKey`).
6. **Deterministic and explained.** Selection and scheduling depend only on history, settings, seed and the local
   calendar day; every Smart Practice question carries a `Reason` that is shown. No randomness without a seed; no
   external AI; no hidden scores.
7. **Valid denominators.** Accuracy = correct / answered (unanswered and unassessable excluded); puzzle completion is
   never mixed with mathematics scores.
8. **Calendar arithmetic** uses `addDays`/`dayOf` (local midnight), never `+ n * 86 400 000` on a due date.
9. **Backward compatibility.** New session fields are optional (`origin`); `SESSION_SCHEMA` changes only when the
   meaning of a recorded field changes. Old sessions must still render and count.
10. **Answer forms (D-72).** An exercise whose `answer.value` is `{form}` is assessed by `src/learning/forms.ts`
    through the safe parser `src/core/expr.ts` (never eval). Unreadable input is `malformed`, never `incorrect`. Every
    other answer shape keeps its code path in `assess.ts`, so historical outcomes keep their meaning. A new form needs
    its comparison rule in `docs/ANSWER_FORMS.md`, unit tests (an accepted equivalent and a rejected perturbation)
    and an independent SymPy reader in `scripts/verify/forms.py`.
11. **Multiple choice and domains (D-73).** A `choice` form is assessed by the option index typed by the radio group
    (anything else is malformed) and displayed as "(B) text". Performance counts Computer Science apart from
    mathematics through the optional `domain` filter of `computeMetrics` (`/^CS\d/`); a completed test counts as a
    test for a domain only when all its questions belong to it.
12. **New puzzle kinds (D-74).** A puzzle kind is a `LogicKind` (`src/engines/logic/common.ts`), a `PUZZLE_KINDS`
    entry (`src/learning/types.ts`) and a Worker `PUZZLE_ACTIVITIES` entry (`cloud/worker/src/entities.ts`). The Worker
    refuses a whole push that names an unknown activity, so the Worker is deployed **before** the Pages release that adds
    a kind. Metrics skip kinds they do not know (a newer device's results), never fail on them; History labels them
    "Puzzle from a newer version" (D-75). A generator change that alters a seed's puzzle fails
    `app/frontend/tests/unit/puzzle-reproducibility.test.ts`: bump the generator version and rewrite the fixture on purpose
    (`node tests/unit/support/puzzle-golden.ts --write` in `app/frontend`), never to make a test pass.
13. **Feedback notes (D-75).** `updateFeedback` sets `editedAt` only when content changes; new fields need defaults in
    `normalize` so older notes load unchanged; ids, `createdAt` and the stored status values never change (`done` is
    shown as "Resolved"). Notes stay local (kind `feedback` is not a sync kind).
14. **Performance 3.0 and continuity (D-76).** Every metric in `src/learning/progress.ts` has its calculation and
    denominator in `docs/ASSESSMENT.md` §18 and a hand-counted case in `app/frontend/tests/unit/progress.test.ts`; a
    rate is null below `MIN_RATE`; puzzle times compare only within kind and level. A practice or logic board left
    unfinished stays `active` (`continuity.ts` `leaveStatus`, §19) and is continued as the **same** session (id,
    items, `activeMs`); never complete a session silently, never start a second one for a resume, never mark
    untried questions correct. A test distribution (`TestConfig.distribution`) must sum to the question count or it
    is ignored; scoring stays in `scoring.ts`.
15. **Resumable puzzles (3.5.1, D-80).** Sudoku, crosswords, word search, number search, sliding, memory and the five types of
    Release Y keep a play record on the device (written by `store.ts` `saveSession` in one transaction with the session, IndexedDB `algevia-results` v3 store `play`, keyed by the session
    id; shapes and `checkPlay` in `src/learning/puzzleplay.ts`, `PLAY_SCHEMA`). Never pass play records to the
    results sync hook: they leave the device only as snapshots under the separate choice "unfinished puzzles" (G06, D-89, `algevia-sync`); never repair or regenerate a record that fails `checkPlay` (explain, keep, offer discard); bump
    `PLAY_SCHEMA` and keep old shapes readable when a state shape changes. A paused puzzle is listed only when its
    play record exists; discard = `abandoned`, restart = end the attempt and open a new one; completion keeps the
    session id (one result). Hidden Password scoring: total = words + 1, the password counts once; a shown password
    is a hint. Rules in `docs/ASSESSMENT.md` §7.1 and §22.
16. **Reading is not evidence (4.0).** Opening, reading or completing a lesson, revealing an answer, following a tutor
    to the end or finishing a path is progress, never mastery. Reading progress, flashcard reviews, knowledge checks
    and exercises are separate evidence kinds with separate numbers; a figure that mixes them is a defect.
17. **Flashcards reuse the schedule, not the history.** They may use the spaced-repetition rule of `review.ts` with
    their own records; a card review never changes accuracy, the Mistake Bank or exercise mastery.
18. **Recommendations carry their reason.** Diagnostic, study plan, adaptive path, weakness and revision suggestions
    are pure functions of recorded evidence, the concept graph (`algevia-curriculum`), settings and the day; each one
    shows the rule that produced it, and says "not enough evidence" below the documented minimum.
19. **Achievements are recomputable** from history and reflect demonstrated understanding, never page views.
20. **Personal learning (D-87).** Concept status (`concepts.ts`) keeps exercise answers and knowledge questions apart and is the
    only source for weak areas, next steps, paths and the report. The plan has no overdue state and stores choices only. An
    exam is a `standard` test with optional `config.exam` and `session.exam`; `examPhase` alone decides which section is open,
    and the runner submits once. A revision shows one result per part, never a total. Kinds `diagnostic` and `revision` leave the
    device only with the consent for lesson progress (Release Z, D-89).
21. **Puzzles of 4.0 (D-88).** Results of custom puzzles (`isCustom`) stand in History only: every new figure over puzzle
    sessions leaves them out. A chess task or a mental round can be completed with wrong answers, so records and
    achievements use `solvedAlone` (`progress.ts`), never `completed` alone. Mental arithmetic keeps accuracy and time apart and
    compares times only within the same options. A daily-pack puzzle is an ordinary session with the origin `pack`.

## Workflow

1. Read the relevant `docs/ASSESSMENT.md` section; decide whether the rule itself changes. A rule change needs a
   decision-log entry and an update of that section in the same change.
2. Keep pure logic in `src/learning/*.ts` (no React, no IndexedDB in rule functions) so it is unit-testable with
   synthetic sessions; UI in `src/ui/pages/*` and `src/ui/learning.tsx`.
3. Tests: extend `app/frontend/tests/unit/learning.test.ts` (assessment, scoring, metrics) or
   `app/frontend/tests/unit/learning-review.test.ts` (bank, schedule, mastery, selection, daily) with fixed timestamps; add an E2E
   case in `app/frontend/tests/e2e/app.spec.ts` for any new page flow. A defect fix gets a test that fails before the fix.
4. Every new UI string in both languages (`src/i18n/strings.ts`); phrase counts as "label: n" to avoid plural
   agreement problems in Arabic and English.
5. Run `regression-gate`. For sync-related changes also follow `algevia-sync` (opt-in, never upload a new category of
   personal data because another sync is on).

## Validation

```
cd app/frontend
npx vitest run tests/unit/learning.test.ts tests/unit/learning-review.test.ts tests/unit/learning-workspace.test.ts tests/unit/progress.test.ts tests/unit/puzzle-sessions.test.ts
npx vitest run tests/unit/personal-learning.test.ts tests/unit/exam.test.ts   # D-87, synthetic sessions in tests/unit/support
npx playwright test app.spec.ts -g "learning"     # needs `npx vite build`
npx playwright test personal.spec.ts              # plan, diagnostic, revision, exam, report
```

Acceptance checklist:

- [ ] Same history + settings + seed + day → same output (unit test).
- [ ] Insufficient evidence is reported as such, never as a level.
- [ ] Assisted answers excluded from evidence and promotions.
- [ ] Duplicated sessions do not change any number.
- [ ] Input sessions are not mutated (freeze them in a test).
- [ ] Arabic and English, RTL/LTR, 360 px without sideways scroll (E2E).
- [ ] `docs/ASSESSMENT.md` matches the code.

## Output

The rule in one sentence, the section of `docs/ASSESSMENT.md` that states it, the hand-counted case with its result,
the tests added and run, and whether any stored shape changed (with proof that older records still read).

## Failure conditions

Stop and fix, or ask the owner, when:
- the same history gives two numbers on two pages, or a number changes when a session is stored twice;
- the change would alter a score, status or summary already recorded;
- a rate has no stated denominator, or a level is shown below the minimum evidence;
- a result can only be produced by reading as evidence, by randomness without a seed, or by a network call;
- a new activity or item kind reaches a release before the Worker that accepts it.

## Examples

- **Right:** "Show accuracy per concept." → map concept to categories through the curriculum, count first checks and
  submitted tests only, null below `MIN_RATE`, state the denominator in `docs/ASSESSMENT.md`, hand-counted unit case.
- **Right:** "Why is this exercise due today?" → read the bank entry's events, name the interval rule, show the dates.
- **Wrong:** marking a concept "proficient" because its lesson was read, or averaging card recall with test scores.
- **Wrong:** rewriting completed sessions to add a new field; the field must be optional and derived when absent.
