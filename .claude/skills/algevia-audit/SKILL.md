---
name: algevia-audit
description: >-
  Read-only, evidence-based audit of the Algevia project: architecture and architectural drift, requirements
  traceability against the approved V2.0 specification and owner decisions, technical debt, dependency health,
  test coverage, security/privacy, offline and GitHub Pages readiness, with prioritised findings (P0–P3) and a
  roadmap. Use when asked to audit, assess, review the project state, check "how far along" Algevia is, compare
  implementation to requirements, or prepare a status/readiness report — not for reviewing a single diff (use
  code review) or for fixing things.
argument-hint: "[full | requirements | architecture | security | <area>]"
---

# Algevia audit (read-only)

An audit produces findings, not changes. Do not modify source, data, dependencies, Git history or settings; do not
"fix while auditing". Tests and tools write their results to the git-ignored `reports/local/latest/`; never set
`ALGEVIA_EVIDENCE=1`, never run `verify_corpus_sympy.py --stamp` or a corpus build during an audit (they replace tracked
evidence or data). Confirm with `git status` at the end that the audit changed nothing, and say so.

## Inputs

- Scope from the argument (default `full`).
- Requirements baseline: `docs/REQUIREMENTS_TRACEABILITY.md` (current matrix) · V2.0 specification `Prompt1.md` ·
  owner decisions in `docs/DECISION_LOG.md` · hard rules in `CLAUDE.md`.
- Previous findings: the risk register in `docs/ROADMAP.md` (AUD-xxx ids). Re-test old findings rather than copying them.

## Procedure

1. **Baseline:** commit, branch, `git status` (beware: this working copy has had files corrupted with unchanged size —
   compare `git hash-object <file>` with `git rev-parse :<file>` when a tracked file behaves oddly), tool versions.
2. **Architecture:** confirm the facts in `docs/ARCHITECTURE.md` still hold (static React/TS/Vite app, BigInt
   rational core, 21 mathematics and 9 Computer Science engines + independent verifiers, six logic-puzzle engines with
   rule checkers, JSON chunks + manifests, IndexedDB `algevia-results` on the device, hand-written service worker,
   pdf-lib for puzzles only, no backend except the optional O-09 cloud layer
   in `docs/cloud/ARCHITECTURE.md`). Look for drift: new dependencies, network calls, storage APIs, routes.
3. **Requirements traceability:** for each row of the matrix, find the implementing files and the test that proves it;
   classify Complete / Partial / Missing / Unknown with evidence. Trace against the **original brief**, not against
   release labels or the project's own status notes: a merged release can leave requirements open (D-71). The Algevia
   3.0 brief's reconciliation is `docs/REQUIREMENTS_RECONCILIATION_3.md` (Fully / Partially / Deferred / Not
   implemented / Implemented differently / Not applicable); re-check its open rows rather than copying them. Distinguish *verified now* (you ran or read it) from
   *historical* (a previous report) and *assumed*.
4. **Quality checks** — run what exists and record exact numbers (see regression-gate for commands): typecheck,
   vitest, corpus inventory (`node .claude/skills/math-integrity/scripts/corpus-inventory.mjs`), SymPy, pytest, build,
   artifact audit, licences, E2E. Never claim a pass that did not run.
5. **Security/privacy:** secrets and personal identifiers in tracked files *and history* (`git grep -I -E <pattern> $(git rev-list --all)`),
   `.gitignore` coverage of private folders, workflow permissions, CSP, import validation.
6. **Score** each dimension (correctness, maintainability, testability, dependency health, accessibility, RTL,
   performance, security, deployment) 1–5 with the evidence that justifies the score.

## Output

Write the full report to `reports/local/` (git-ignored — audit evidence often contains machine details) and give the
owner a summary in the language they use: executive summary, traceability table (Requirement | Status | Evidence | Gap | Priority),
findings register (ID, P0–P3, component, evidence, recommended fix, acceptance criteria), scores, and the single
recommended next task. Only move a scrubbed summary into `docs/` if the owner asks.
