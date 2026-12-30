# Educational content specification (Algevia 4.0, D-81)

How lessons, concepts, terms, formulas, references and learning paths are written, named, checked and published. The
rules marked **[checked]** are enforced by a script; the others need a reader. Skills: `algevia-curriculum` (structure),
`algevia-lesson-authoring` (text), `algevia-content-verification` (correctness).

Status: the format, the validator and the verifier exist since Release R; the published files, their loader and the
Learning Center since Release T (D-83). Counts: `node scripts/validate-content.ts`.

## 1. Files

```
data/source/learn/
  meta.yaml                         format, schemaVersion 1, contentVersion (x.y.z)
  curriculum/<domain>.yaml          one domain: subjects → topics → lessons (planned or published)
  concepts/<domain>.yaml            concepts with their prerequisites and evidence
  glossary/<domain>.yaml            terms and definitions
  formulas/<domain>.yaml            formula entries, each with a checked example
                                    (concepts, glossary and formulas may be split: <domain>.<part>.yaml)
  references.yaml                   everything the content cites
  paths.yaml                        learning paths
  lessons/<domain>/<lesson id>.yaml one lesson per file, named after its id
```

A file anywhere else is reported, because nothing would read it **[checked]**. Structure: JSON Schema
`app/frontend/schemas/learn/source.schema.json` **[checked]**. A complete small example:
`app/frontend/tests/fixtures/learn/`.

Files and lesson folders are named after a domain id **[checked]**.

YAML is the authored form because long bilingual text, formulas and programs stay readable without escapes. It is
compiled to JSON (`node scripts/build-learn.ts`, §8); the app never reads YAML.

Quote every text that holds a comma, a colon, `#`, `$`, `` ` `` or a backslash, with single quotes: `en: 'Precision, recall'`.
Inside `{ en: …, ar: … }` an unquoted comma ends the text.

## 2. Identifiers

| Prefix | Item | Prefix | Item |
|---|---|---|---|
| `dom-` | domain | `chk-` | knowledge check |
| `sub-` | subject | `trm-` | glossary term |
| `top-` | topic | `fml-` | formula |
| `les-` | lesson | `ref-` | reference |
| `con-` | concept | `pth-` | learning path |
| `ex-` | worked example | | |

Lower-case letters, digits and hyphens; unique over the whole content **[checked]**; independent of the place in the
curriculum, so moving a lesson changes no identifier. Bookmarks, notes, progress and synchronised records refer to
them: a published identifier is never changed, reused or removed. `build-learn.ts` compares the new content with the published one and
writes nothing when an identifier is missing **[checked]**. Personal records therefore never need a migration when the
content changes. (`--drop <id,id>` is for an identifier that was published on this computer only and never released.)

## 3. Curriculum and prerequisites

- Every subject has objectives and says how they are assessed. Every lesson has exactly one place **[checked]**.
- `planned` lessons have no file, `published` lessons have one **[checked]**. Only published lessons count as content.
- `covers` names exercise categories (`C07`, `CS03`) or puzzle kinds; the validator lists those without a published
  lesson (`--coverage`).
- Prerequisites are stated once, between concepts (`requires`). A concept is taught by exactly one lesson, or marked
  `assumed: true` (school knowledge no lesson teaches) **[checked]**. A lesson's prerequisites are the lessons that teach
  what its concepts require; they are derived, never written.
- Neither concepts nor lessons may form a cycle, and a path never lists a lesson before its prerequisite **[checked]**.
- `evidence` names what tests the concept: an exercise category (`C04`, all its types) or single exercise types
  (`C35/walks`). A type counts when the learner needs the concept to reach the answer. Each type must be published, and each
  type of a used category must belong to a concept or be excused with a reason in `scripts/learn/exercise-types.ts`
  **[checked]**.

## 4. A lesson

The 18 parts of the owner's brief and where they come from:

| Part | Source | Required |
|---|---|---|
| 1 Title and subject | `title`, curriculum place | yes |
| 2 Introduction | `intro` | yes |
| 3 Learning objectives | `objectives` | yes |
| 4 Prerequisites | derived from `teaches` | automatic |
| 5 Definitions | `definitions` (term ids) | when terms are introduced |
| 6 Core theory | `theory` sections | yes |
| 7 Formulas or rules | `formulas` (formula ids) | when there are any |
| 8 Worked examples | `examples` | yes |
| 9 Interactive example | a `tool` block | where it helps |
| 10 Applications | `applications` | where real ones exist |
| 11 Common mistakes | `mistakes` (`wrong`, `right`) | where typical ones exist |
| 12 Summary | `summary` | yes |
| 13 Knowledge check | `checks` | yes |
| 14–16 Exercises, laboratory, test | `practice`; laboratories come from their own registry | where they exist |
| 17 Related lessons | `related` | where useful |
| 18 References and provenance | `references`, `provenance` | provenance always |

An optional part with nothing to say is left out. Target for a major subject or classification: at least five worked
examples with different purposes, where that is educationally meaningful; the number is never reached with near copies.
`version` rises when the meaning of a lesson changes, not for a corrected typing error. A new section goes to the end of `theory`: the place where a
reader stopped is stored as the number of its section.

The titles of domains, subjects, topics, lessons and paths and the names of concepts are plain words, without `$…$` and `` `…` ``: menus, lists and
Home show them without loading KaTeX (D-90; `app/frontend/tests/unit/catalog.test.ts`).

**Blocks** (used by introduction, theory, problems, questions, applications): `p`, `list` (`ordered`), `math`, `code`
(`lang`, `src`, `out`, for SQL `setup`), `table`, `note` (`tone`), `diagram` with `alt` (shapes: `app/frontend/src/core/diagram.ts`), `board`, `tool` with `preset`.

**Tools** in a lesson, read strictly by `app/frontend/src/learn/tools.ts`; a preset it cannot read is refused **[checked]**:

| `tool` | `preset` | Shows |
|---|---|---|
| `matrix2` | `2, 1, 1, 3` (rows; whole or decimal, at most 9 in size) | the rows as arrows, their parallelogram, the determinant |
| `plot` | `a*x^2 + c; a=1 -3:3; c=0 -5:5; x -5:5; y -6:6` | a graph with up to three sliders a, b, c |
| `truth` | `!(A & B); !A \| !B` (one to four formulas over A–D) | one truth table with switches |

**Boards** (block `board`, with an optional `caption`, or `board` in a step), read strictly by
`app/frontend/src/learn/board.ts` **[checked]**. Cells are named `r2c5`: row from the top, column from the start of the
row, from 1.

| Key | Meaning |
|---|---|
| `rows` | one text per row: one character per cell, or one word per cell when the rows hold spaces. `.` empty, `#` blocked, `:125` pencil marks 1, 2, 5, `16\9` a clue cell (16 down, 9 across; `16\` or `\9` alone) |
| `boxes` | `3x3`: thick lines around boxes of 3 rows and 3 columns |
| `regions` | rows of letters like `rows`; thick lines between different letters (cages) |
| `corner` | `{ r1c1: '12+' }`: small text in the corner of a cell |
| `signs` | `r1c1<r1c2 r1c1>r2c1`: signs between neighbours, the first cell before or above the second |
| `mark` | `r1c1 r2c1-r2c4`: highlighted cells and straight ranges |
| `top`, `left` | clues above the columns and beside the rows (`'3 1'`) |
| `axes` | `true`: row and column numbers |
| `dir` | `rtl` for an Arabic word puzzle: column 1 is on the right |
| `chess` | `true`: a chess position. Eight rows from rank 8 down, white pieces `KQRBNP`, black `kqrbnp`; `mark` then names squares (`e4 d1-d8`), and no other key is allowed |

A board is written once: the verifier gives a check the boards of the problem as `given.board` (the first), `given.boards`,
and those of the steps as `given.stepBoards`; `rows` and `regions` are lists of cells there. A puzzle example is checked by a
script that solves the shown board completely and compares every step board with the solutions.

`practice` names exercise `categories`, a `tutor` kind (`arithmetic`, `equation`, `system`, `boolean`, `table`) and a `puzzle` kind, with the
`level` (1 to 5) to open when the lesson is about one; names that do not exist are refused **[checked]**. Laboratories are not named
here: `app/frontend/src/labs/registry.ts` lists the lessons of each laboratory and the view a lesson opens (`eigenvalues@plane`).

**A formula** has a name, the expression, its variables, the conditions of use and a checked example **[checked]**, and assumptions
where it has any. Assumptions are what it takes for granted about the situation; conditions are what the quantities must satisfy, and
are never empty. A pure identity has no assumptions. Every symbol except the named quantity itself is explained.
**A term** has the English word, its Arabic equivalent, a definition, the context in which it is used and related terms; the lessons that
define it are derived.

Inline markup is `$formula$` and `` `code` `` only; `\$` is a dollar sign. No HTML and no web address in text **[checked]**.

## 5. Two languages

In an Arabic line the browser draws numbers with a sign between them from the right: `2×3` would stand as "3×2", `-7` as "7-", `f′` as "′f" and `(1, 10)` as
"(10, 1)". Such parts are formulas (`$2\times 3$`) or code in **both** languages. Plain numbers, fractions and dates without spaces (3/4) and everything after a Latin
letter are drawn as written **[checked]** (D-90; the same check reads the Arabic texts of the interface, where the marks U+2066 and U+2069 hold such a part together).

Every text has `en` and `ar`. **[checked]**: both present; balanced markup; the same formulas (words inside `\text{}` may
differ), code and numbers in both; no Arabic letters in English plain text; digits 0–9 only; TeX renders with the app's
own settings; one Arabic equivalent per English term unless `variantOf` explains the exception; no long sentence used
twice. Meaning, naturalness and level need a reader. Terminology rules:
`.claude/skills/algevia-lesson-authoring/references/bilingual-terminology.md`.

## 6. Verification policy

Every worked example, formula example and knowledge check carries `check`:

| `by` | Meaning | Executed |
|---|---|---|
| `claims` | exact SymPy statements over `given` and `answer`, by another route than the text | yes |
| `script` | a function in `scripts/verify/learn/` that recomputes the answer from `given` | yes |
| `code` | the shown program is run and its output compared with the shown output | yes |
| `review` | cannot be computed; `why` says so | **no** — counted apart, never called verified |

`scripts/verify/verify_lessons.py` also repeats each check with a wrong answer (one that still passes is refused),
requires the shown problem to hold the numbers of `given`, requires the result to state the checked answer in the same
order and with its sign, recomputes every chain of equalities it can read (displayed or inline; numbers, matrices, vectors and the lines of an
aligned block; a letter that `given` defines as a matrix is read as that matrix), and runs every
program that shows an output. A missing interpreter is a failure, not a skip. Programs run only at
development time.

Writing a check:

- `given` is the data of the shown problem, in any structure. A key the problem states in words or by position is listed
  in `stated`; the verifier cannot compare it, so a reader does. `answer` is the result: a number, `'3/4'`, `'0.25'`
  (both exact), a word, or a list whose order is the order in the result text.
- A knowledge check has no `answer`: with `options` it is the position of the correct option (from 0; a list if there are
  several), with `form` the value of the answer form (`docs/ANSWER_FORMS.md`). For options with data, put one entry per
  option into `given.options`.
- **Claims** are single Python expressions that must be true. Available: `given` (`given.A`, `given.options[1]`), `answer`,
  `eq(a, b)` for exact equality, ordinary arithmetic, comparisons and comprehensions, `abs all any dict enumerate len list
  max min range round set sorted str sum tuple zip int`, and the SymPy names in `SYMPY_NAMES` of `verify_lessons.py`
  (`Matrix`, `Rational`, `symbols`, `diff`, `integrate`, `solve`, `binomial`, …). No `lambda`, import or private name. At least
  one claim uses `given`; the position in `answer` for options is written `int(answer)`.
- **`values`** (optional, wanted wherever steps name intermediate results): `{ FP: 'expression over given' }`. Every
  statement `FP = … = number` in the steps or the result is compared with it.
- **`code`:** the program stands in the example's problem or steps with `out`. The numbers in the result must be printed
  by it or stated in the problem; `given` and `answer` are optional.

What no tool sees, and a reader must check: plain statements (`TP = 3`) without an entry in `values`, numbers written as words, symbolic formulas,
definitions, and whether the sentence around a right number is true. `--unread` lists the formulas that were not read.

## 7. Provenance

Text and examples are original (`provenance.text: original`). `data` is `none`, `synthetic` (labelled as such in the text)
or `referenced` (needs a reference **[checked]**). A reference is added only after it was opened; online sources carry
the date of access, standards and laws their version or date. Nothing is quoted from books, courses, examinations or
certification material.

## 8. Publication

- `node scripts/build-learn.ts` writes `app/frontend/public/data/learn/`: `manifest.json` (the index: places, titles, paths,
  size and SHA-256 prefix of every file), `<domain>/reference.json` (concepts, terms, formulas) and one file per lesson. Since
  Release Z also `names.json` (the names of all concepts, terms and formulas, for the search), `graph.json` (the concepts without their
  texts: prerequisites, lesson and evidence, for Home) and, in the index, `needs`: the lessons that the concepts of a lesson
  require. All three are derived; nobody writes them by hand. The same run writes `docs/CURRICULUM.md`, the register of domains, subjects,
  lessons and paths for readers.
  `given`, claims and values stay in the source. The same source gives the same bytes; `--check` (gate, CI) fails when the
  published files and the source differ. Published content is static files; it never enters D1.
- Only the index is part of the offline shell (`learnPrecache` in `app/frontend/budgets.json`). A lesson or reference is
  fetched when it is opened (a lesson with the reference file of its own domain, no other), compared with its digest and kept in the cache `algevia-learn-v1`, so it can be read again
  offline; the page *Offline content* stores a whole domain or one subject. When only an earlier edition is stored, it is shown and marked as such.
- Change a published lesson: raise `version` if its meaning changes, `contentVersion` in every release of content.
- Lessons, examples and knowledge checks are never counted as published exercises.

## 9. Commands

```
cd app/frontend
node scripts/validate-content.ts --coverage                 # structure, links, languages, coverage
node scripts/build-learn.ts                                 # publish; --check compares only
npx vitest run tests/unit/learn-content.test.ts             # the validator against broken content
# repository root:
runtime\python312\python.exe -I -B scripts/verify/verify_lessons.py
runtime\python312\python.exe -I -B -m pytest -q tests/python/test_verify_lessons.py -p no:cacheprovider
```

Both tools accept `--source <folder>`; add `--unread` to the verifier for the review list.
