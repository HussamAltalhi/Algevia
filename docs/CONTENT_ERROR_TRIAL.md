# Planted-error trial of the content checkers (Release R, D-81)

A fresh agent wrote one bilingual lesson ("Precision and recall") with the project skills, then broke it in 29 ways, one at
a time. Both tools ran on each version: the **validator** (`app/frontend/scripts/validate-content.ts`) and the **verifier**
(`scripts/verify/verify_lessons.py`). The trial is now a test, `tests/python/test_planted_errors.py`, on the lesson in
`app/frontend/tests/fixtures/learn-trial/` (test material, never published).

**Result (rerun 2026-12-27 on the released checkers): 24 of 29 reported, 5 need a reader.**

| | First run | After the fixes of Release R |
|---|---|---|
| Reported by a tool | 15 | 24 |
| Not reported | 14 | 5 |

## The 29 mistakes

| No. | Mistake | Reported in the first run | Reported now by |
|---|---|---|---|
| P01 | A count in a worked step is wrong, the chain no longer adds up | yes | verifier |
| P02 | A stated count is wrong, no calculation around it (FP = 2) | no | verifier |
| P03 | A worked step is consistent in itself but gives another value | no | verifier |
| P04 | A subtraction is wrong (10 - 2 = 7) | yes | verifier |
| P05 | A numerator is wrong in a chain of fractions | yes | verifier |
| P06 | The stored answer is wrong, the texts are right | yes | verifier |
| P07 | The result sentence is wrong in both languages | yes | verifier |
| P08 | Two results are swapped in the result sentence | no | verifier |
| P09 | The second value of a list answer is wrong | yes | verifier |
| P10 | The shown program output is wrong | yes | verifier |
| P11 | The conclusion contradicts the program output | no | verifier |
| P12 | A number between $ signs differs in Arabic | yes | validator |
| P13 | A number written as an Arabic word differs | no | **reader** |
| P14 | A digit was added to the Arabic text only | yes | validator |
| P15 | An answer option differs in Arabic | yes | validator |
| P16 | The shown table differs from the checked data | no | verifier |
| P17 | The shown problem states another number than the checked data | no | verifier |
| P18 | An option shows other numbers than the checked options | no | verifier |
| P19 | The wrong option is marked correct | yes | verifier |
| P20 | The accepted answer form is wrong | yes | verifier |
| P21 | A calculation inside an explanation is wrong | no | verifier |
| P22 | A single value inside a sentence is wrong (18/20 for 19/20) | no | **reader** |
| P23 | The formula entry shows FN where FP belongs | no | **reader** |
| P24 | The theory section shows FN where FP belongs | no | **reader** |
| P25 | A step of the formula example is wrong | yes | verifier |
| P26 | An Arabic definition has the opposite meaning | no | **reader** |
| P27 | The check never looks at the answer | yes | verifier |
| P28 | The check compares the answer with a constant only | no | verifier |
| P29 | Two fields break the schema in one file | yes | validator |

P02 and P03 are reported only because the lesson declares its intermediate results in `values`. Without that field they
pass both tools, so **22 mistakes are reported whatever the author does and 2 more when `values` is filled in**. The
lesson-authoring rule is therefore: declare every intermediate result that a step states.

## Why five need a reader

| No. | Why the tools pass it | What the reader does |
|---|---|---|
| P13 | "Ten" and "تسع" are words. The tools compare digits and formulas between the languages, not number words, which in Arabic change with gender, case and compounds | Compare every number word in both languages |
| P22 | `19/20` stands alone in a sentence: no equality to recompute and no name that says which value it is | Recompute each value stated in a sentence |
| P23 | The formula is symbolic. It renders, its own example uses the right numbers, and nothing links the letters to the definition | Compare the formula with its definition and reference |
| P24 | The same mistake in the theory section, which has no example of its own | The same comparison, for every formula in the text |
| P26 | Both definitions are correct sentences; only their meanings are opposite | Read the two definitions side by side |

These are limits of the present tools, not proofs of impossibility: P23 and P24 could become checkable if a formula declared
its variables in terms of the example data. No such check exists today, so they count as reader work.

## The figure "26 machine-detectable errors"

No record of Release R supports it. The commits, the documents, pull request 33, the trial agent's report and the
conversation of that release give 15 (first run) and 24 (after the fixes). The only 26 in those records is the number of
unit tests of the validator (`app/frontend/tests/unit/learn-content.test.ts`), which is not a count of planted mistakes. The
figure to use is **24 reported, 5 for a reader**. If the 26 comes from another list, that list is needed to compare it.
