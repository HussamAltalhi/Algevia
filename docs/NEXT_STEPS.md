# Next steps

**2026-12-30 (D-90): Algevia 4.0 is complete.** All 99 requirements of the brief are implemented; what was checked, what was not, and the known limits are in
`docs/ALGEVIA_4_FINAL_REPORT.md`. No new programme starts by itself: development waits for the owner's feedback from daily use. The feedback notebook in the app
exports notes as Markdown or JSON, which is the easiest way to hand them over.

Finished tasks with their acceptance criteria are in `docs/ROADMAP.md`, decisions in `docs/DECISION_LOG.md`, results of every run in `docs/PROGRESS.md`.

## Decisions that only the owner can make

| Topic | Question |
|---|---|
| AUD-011 | What should "Hide all answers" do in the view *Detailed solutions*? Today it changes nothing there. |
| R-005 | Which licence for code and content? Options are in `README.md`. |
| R-007 | Clearer notation in worked steps (for example `234` for 2·3·4 in the rule of Sarrus). It is correct as it is; a change needs a new dataset version. |
| AUD-027 | Deleting an unused font package and empty folders; the old browser profile and caches in `archive/` and `temp/`. |
| D-15 | The five batch sizes offered are a choice of the first version and were never confirmed. |
| AUD-004, AUD-016 | The library tools and the acquisition of legal books are paused. |

Not reopened, because the owner waived them: tests on physical devices, a second account, the backup programme (R-002) and monitoring.

## Ideas, not requirements

- Pages of the change feed limited by bytes instead of numbers.
- Both versions of a note that was edited on two devices while both were offline.
- A hint in the start page when the scripts do not arrive.
- An update that copies unchanged files from the version before, instead of loading them again.
- A laboratory for the eight exercise categories that have none (C16, C17, CS09, CS14, CS16, CS27, CS28, CS29).

## Things to know before changing something

- The files that a browser stores at the first visit stand at 6,198 of 6,200 KB in the published build, which also holds the sign-in. An addition needs a saving first, or a decision on the limit.
  Check it with `AUDIT_DIST=dist-cloud node scripts/check-budgets.ts` after the cloud browser tests.
- The table of combinations that Hidden Password offers belongs to dictionary 3.0: run `scripts/sweep-wordsearch-password.ts` after a change of the dictionary.
- A new kind of puzzle or personal record reaches the Worker before the site (`docs/cloud/OFFLINE_SYNC.md`).
- A changed rule of a number needs an entry in the decision log and a new text in `docs/ASSESSMENT.md` in the same change.
