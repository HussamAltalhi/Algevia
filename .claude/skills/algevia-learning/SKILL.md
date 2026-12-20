---
name: algevia-learning
description: >-
  Guards Algevia's learning logic built on the recorded learning sessions: answer assessment and scoring (FB-05/06),
  dashboard metrics, the Mistake Bank and its spaced-repetition schedule, the mastery estimate, Smart Practice
  (adaptive, explained selection), the Daily Challenge, goals and streak (Algevia 3.0 Release A, D-63), advanced
  tests, confidence, Dashboard 2.0 insights and My Workspace (Release B, D-64), logic-puzzle results (D-68), the
  local-only feedback notebook (src/learning/feedback.ts, D-70), Performance 3.0, session continuity, the Tests page and
  the Workspace hub (Release N, D-76) and the learning analytics of later releases. Use for any change to app/frontend/src/learning, to the Practice/Test runners,
  History, Performance, Mistake Bank, Smart Practice or Home learning cards, and whenever someone asks how a score,
  a due date, a mastery level or a recommendation is computed.
---

# Algevia learning logic

## Purpose

Every number the owner sees about their learning must be reproducible from genuine evidence, explainable in one
sentence, and identical on every device with the same synced results. Rules of record: `docs/ASSESSMENT.md` (§1–§6
assessment, scoring, metrics, storage; §11 Mistake Bank and schedule; §12 mastery; §13 Smart Practice; §14 daily
learning; §15 advanced tests and confidence; §16 Dashboard 2.0; §17 My Workspace). Decisions: D-62 (results), D-63
(Algevia 3.0), D-64 (Release B).

## Invariants (never break)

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
15. **Resumable puzzles (3.5.1, D-80).** Sudoku, crosswords, word search, number search, sliding and memory keep a
    local-only play record (`store.ts` `savePlay`, IndexedDB `algevia-results` v3 store `play`, keyed by the session
    id; shapes and `checkPlay` in `src/learning/puzzleplay.ts`, `PLAY_SCHEMA`). Never pass play records to the sync
    hook; never repair or regenerate a record that fails `checkPlay` (explain, keep, offer discard); bump
    `PLAY_SCHEMA` and keep old shapes readable when a state shape changes. A paused puzzle is listed only when its
    play record exists; discard = `abandoned`, restart = end the attempt and open a new one; completion keeps the
    session id (one result). Hidden Password scoring: total = words + 1, the password counts once; a shown password
    is a hint. Rules in `docs/ASSESSMENT.md` §7.1 and §22.

## Procedure for a change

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

## Acceptance checklist

- [ ] Same history + settings + seed + day → same output (unit test).
- [ ] Insufficient evidence is reported as such, never as a level.
- [ ] Assisted answers excluded from evidence and promotions.
- [ ] Duplicated sessions do not change any number.
- [ ] Input sessions are not mutated (freeze them in a test).
- [ ] Arabic and English, RTL/LTR, 360 px without sideways scroll (E2E).
- [ ] `docs/ASSESSMENT.md` matches the code.

## Validation

```
cd app/frontend
npx vitest run tests/unit/learning.test.ts tests/unit/learning-review.test.ts
npx playwright test app.spec.ts -g "learning"     # needs `npx vite build`
```
