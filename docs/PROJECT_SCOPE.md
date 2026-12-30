# Project scope

State: 2026-12-30, app version 4.0.0. When and why something was decided: `docs/DECISION_LOG.md`.

## In scope and implemented

- **Learning Center:** 163 lessons in seven domains, both languages, with formulas, glossary, flashcards, paths, a tutor and a concept map
  (`docs/CURRICULUM.md`, `docs/EDUCATIONAL_CONTENT_SPEC.md`).
- **Exercises:** 129,000 published and verified (100,000 mathematics, 29,000 Computer Science) in seven versioned datasets, and generation in the
  browser with options.
- **Laboratories and tools:** 16 laboratories and 12 tools (`docs/LABORATORIES.md`).
- **Learning from own results:** practice, tests, exam simulator, diagnostic, plan, Mistake Bank, Smart Practice, revision, performance, reports
  (`docs/ASSESSMENT.md`).
- **Puzzles:** 22 puzzle types, an editor for eight of them, a daily pack, and PDF workbooks of 19 printable types (`docs/PUZZLE_POLICY.md`).
- **Workspace, search, offline downloads** and an optional private synchronisation for one owner (`docs/cloud/`).

## Out of scope by decision of the owner

| Not done | Decision |
|---|---|
| PDF of exercises or lessons: PDF exists for puzzles only | D-62, D-63 |
| Exercises or lessons in a database; a server that computes what the browser can | O-01, O-09 |
| Registration of other people, several users, advertising, subscriptions, paid services | O-09, D-61, brief of 4.0 §3 |
| Artificial intelligence services at run time | brief of 4.0 §3 |
| Running code that somebody typed (the SQL sandbox reads synthetic tables only) | D-73 |
| Copied books, examination banks, newspaper puzzles or certification questions | brief of 4.0 §3, §23 |

## Needs a decision first

New exercises or categories (quotas), a new subject, higher size limits (`app/frontend/budgets.json`), and everything in
`docs/NEXT_STEPS.md`. No programme after 4.0 has been approved.
