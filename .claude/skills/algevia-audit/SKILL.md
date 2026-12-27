---
name: algevia-audit
description: >-
  Read-only, evidence-based audit of Algevia: architecture drift, requirements traceability against the briefs
  and owner decisions, debt, dependencies, test coverage, security, privacy, accessibility, offline and Pages
  readiness, with prioritised findings (P0–P3), scores and a recommended next task. Use when asked to audit,
  assess or review the state of the project, to check how far a programme such as Algevia 4.0 is, to compare
  the implementation with its requirements, or to prepare a readiness report. Not for one diff (use code
  review) and not for fixing things.
argument-hint: "[full | requirements | architecture | security | <area>]"
---

# Algevia audit (read-only)

## Purpose

Tell the owner what is true about the project today, with evidence that anyone can repeat.

## When to use

- "Audit", "assess", "how far along", "is it ready", "compare with the requirements", a final or status report.
- Before a programme starts or ends, to separate what exists from what is claimed.

Not for: reviewing one change (built-in code review), running the pre-commit checks (`regression-gate`), or repairing
what is found (the domain skill, after the owner agrees).

## Inputs

- Scope from the argument (default `full`).
- Requirements baseline: `docs/REQUIREMENTS_TRACEABILITY.md` (current matrix) · V2.0 specification `Prompt1.md` ·
  owner decisions in `docs/DECISION_LOG.md` · hard rules in `CLAUDE.md`.
- Previous findings: the risk register in `docs/ROADMAP.md` (AUD-xxx ids). Re-test old findings rather than copying them.
- Current numbers: `node .claude/skills/regression-gate/scripts/project-facts.mjs`; 4.0 status:
  `docs/ALGEVIA_4_REQUIREMENTS.md`.

## Constraints

An audit produces findings, not changes. Do not modify source, data, dependencies, Git history or settings; do not
"fix while auditing". Tests and tools write their results to the git-ignored `reports/local/latest/`; never set
`ALGEVIA_EVIDENCE=1`, never run `verify_corpus_sympy.py --stamp` or a corpus build during an audit (they replace tracked
evidence or data). Confirm with `git status` at the end that the audit changed nothing, and say so.

Every statement is marked as *verified now*, *historical* (with its date) or *assumed*. A page, a component, a document
or a test placeholder is not evidence that a requirement works. No invented scores, percentages or confidence values.

## Workflow

1. **Baseline:** commit, branch, `git status` (beware: this working copy has had files corrupted with unchanged size —
   compare `git hash-object <file>` with `git rev-parse :<file>` when a tracked file behaves oddly), tool versions.
2. **Architecture:** confirm the facts in `docs/ARCHITECTURE.md` still hold (static React/TS/Vite app, BigInt
   rational core, engines with independent verifiers for every category, puzzle engines with rule checkers — current
   numbers from `node .claude/skills/regression-gate/scripts/project-facts.mjs` — JSON chunks + manifests, IndexedDB `algevia-results` on the device, hand-written service worker,
   pdf-lib for puzzles only, no backend except the optional O-09 cloud layer
   in `docs/cloud/ARCHITECTURE.md`). Look for drift: new dependencies, network calls, storage APIs, routes.
3. **Requirements traceability:** for each row of the matrix, find the implementing files and the test that proves it;
   classify Complete / Partial / Missing / Unknown with evidence. Trace against the **original brief**, not against
   release labels or the project's own status notes: a merged release can leave requirements open (D-71). The Algevia
   3.0 brief's reconciliation is `docs/REQUIREMENTS_RECONCILIATION_3.md` (Fully / Partially / Deferred / Not
   implemented / Implemented differently / Not applicable); re-check its open rows rather than copying them. Distinguish *verified now* (you ran or read it) from
   *historical* (a previous report) and *assumed*.
   The Algevia 4.0 programme is traced in `docs/ALGEVIA_4_REQUIREMENTS.md` (99 ids; statuses only with evidence).
4. **Quality checks** — run what exists and record exact numbers (see regression-gate for commands): typecheck,
   vitest, corpus inventory (`node .claude/skills/math-integrity/scripts/corpus-inventory.mjs`), SymPy, pytest, build,
   artifact audit, licences, E2E. Never claim a pass that did not run.
5. **Security/privacy:** secrets and personal identifiers in tracked files *and history* (`git grep -I -E <pattern> $(git rev-list --all)`),
   `.gitignore` coverage of private folders, workflow permissions, CSP, import validation.
6. **Score** each dimension (correctness, maintainability, testability, dependency health, accessibility, RTL,
   performance, security, deployment) 1–5 with the evidence that justifies the score.

## Validation

- `git status` before and after is identical.
- `node .claude/skills/regression-gate/scripts/check-requirements.mjs` and `project-facts.mjs --check` were run, and
  their findings are in the report.
- Each finding names a file and line, a command with its output, or a page and the steps to see it.
- Re-check a sample of rows marked complete by using the feature, not by reading its commit message.

## Output

Write the full report to `reports/local/` (git-ignored — audit evidence often contains machine details) and give the
owner a summary in the language they use: executive summary, traceability table (Requirement | Status | Evidence | Gap | Priority),
findings register (ID, P0–P3, component, evidence, recommended fix, acceptance criteria), scores, and the single
recommended next task. Only move a scrubbed summary into `docs/` if the owner asks.

## Failure conditions

- The audit changed a tracked file, or wrote evidence outside `reports/local/`.
- A check is reported as passed that did not run, or an old result is given without its date.
- A row is called complete because a release was merged.
- The report contains a secret, a personal identifier or machine details meant for the private folder.

## Examples

- **Right:** "How far is Algevia 4.0?" → count statuses from the matrix, open five finished rows in the app, report the two
  whose evidence does not hold.
- **Right:** "Is the site ready?" → run the checks, list what was not run, one recommended next task.
- **Wrong:** fixing a typo found on the way, or copying last month's test numbers as current.
- **Wrong:** "Accessibility: 87 %" with no method behind the number.
