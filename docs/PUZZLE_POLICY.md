# Puzzle generation and validation policy

What Algevia promises about a puzzle, how it is proved, and what each type can do. Decisions: D-68, D-74, D-80, D-88, D-90.
Results, timers and resuming are in `docs/ASSESSMENT.md`, Sudoku and crosswords in detail in `docs/SUDOKU_SPECIFICATION.md`
and `docs/CROSSWORD_SPECIFICATION.md`, printing in `docs/PDF_GENERATION_POLICY.md`.

## 1. Rules for every type

1. **Identity.** Kind, level, seed, language and `generatorVersion` give the same puzzle forever, with the same id and
   fingerprint. A change of the output needs a new generator version, and the old path stays for stored puzzles and workbooks.
   `tests/unit/puzzle-reproducibility.test.ts` compares samples of every type and level with stored fingerprints.
2. **The rule check never reads the stored solution.** It gets the clues and the entries and applies the rules.
3. **Uniqueness is proved where it is promised,** by a search that stops at the second solution. A puzzle whose proof does
   not finish within its limit is not published.
4. **Where several answers are right, each one is accepted:** other listed words in an anagram, other moves that keep a forced
   mate, every way to order the sliding tiles.
5. **Seeded and bounded.** No clock and no unseeded random numbers. Long work runs in a worker, so the page stays usable.
6. **A level is measurable:** the size, the technique needed, the number of givens or the task. It is not a rating of
   how hard people find a puzzle. The page says beside the number what it is: the size of the board, or what the number counts
   (`src/ui/logicLevel.ts`).
7. **Original content.** Boards are generated, words and clues come from Algevia's own dictionaries, sentences and chess
   positions were made for Algevia. Nothing is taken from newspapers, books, apps or game databases.
8. **The sentences and positions of a bank are final.** They are found by their place in the list, so none is changed, removed or
   moved. New ones need a new generator version.

## 2. The types of Release Y (D-88)

| Type | What is right | Proof |
|---|---|---|
| Chess | The first move that forces the stated mate against every reply, or wins the material by the named tactic. Any move that keeps the forced mate in the stated number of moves is accepted. | Own move generator, compared with published perft counts; full search over every reply; exactly one first move works. A second program with another board model (`scripts/verify/chess_puzzles.py`) repeats the proof for all 300 positions. A named tactic (level 3) was also searched one and two half-moves deeper than the app looks, so that it does not rest on where the search stops (`build-chess-bank.ts deeper`). For the "win material" level the second program confirms the gain of the key; that no other move wins as much is proved by the app's own search in the unit tests. |
| Cryptogram | The original sentence. | The printed letters with the given ones allow exactly one reading among the words of Algevia's list. That no other sentence of the language fits cannot be proved, and the app says so. |
| Anagram | Every word of the list with exactly the letters shown. | The check compares letters after the same normalisation as in the other word puzzles. Right letters without a listed word are answered as "not in the list", not as wrong. |
| Arithmetic crossword | Every equation true, crossings agree, each number of the list used once. | Complete search over the numbers of the list; exactly one filling. One operation per equation, so the order of operations never matters; divisions are exact. |
| Mental arithmetic | The exact whole number. | Each answer is recomputed from the printed question. Bounded operands per level and operation, no question twice in a round. |

## 3. Hints

A hint is a claim about the player's board, so it must be true there. It comes in stages: **where** to look, **why**, then the
**value**; every stage counts as help. A wrong entry is pointed out before anything else, because every argument would build
on it. When no short argument exists, the hint says so and gives a value without a reason. The arguments read the rules
and the board only; the tests compare each of them with the solution on boards reached in random order
(`src/engines/logic/hints.ts`, `src/engines/logic/arithcross-hint.ts`, `src/engines/puzzles/sudoku-steps.ts`). In arithmetic crosswords
at levels 4 and 5 a step sometimes needs numbers struck out elsewhere first; the reason then names the equations and says so.

Types without stages keep their hint from before: a move for sliding tiles, a partner for memory pairs, the first cell of
a target in the two search puzzles. Mental arithmetic has no hint, because for a single calculation the hint would be the
answer; the wrong answers of a round are listed with the right ones at its end.

## 4. Puzzles made by the player

The editor (`#/editor`) uses the same rule checks and solvers as the generator. Five verdicts are possible: exactly one solution
(proved), accepted by the rule of the type, several solutions (with a cell that can hold two values), no solution,
incomplete input. **Only the first two can be played.** Everything else can be kept as a draft, which is marked as such.

Input that can have no fair solution is refused with its reason: in a cryptarithm two letters given the same digit or a 0 at the start
of a number, in a word search a word that reads the same backwards or stands inside another one, letters outside the chosen alphabet. Text copied from a
PDF often holds joined letter forms; they are read as ordinary letters. The solving path of an own Sudoku can need more than the
explained strategies; it then says after which step it stops and how many cells are open.

A custom puzzle is stored on this device only, is marked as custom, never belongs to the published or generated puzzles, and its results do
not count in any statistic (`docs/ASSESSMENT.md` §36).

## 5. What each type can do

This table is compared with the code by `tests/unit/puzzle-policy.test.ts`.

| Type | Id | Solutions | Staged hints | Editor | Print |
|---|---|---|---|---|---|
| Sudoku | `sudoku` | one, two independent solvers | where, why, value | yes: solver | yes |
| Crossword | `crossword` | one by construction, the clues decide | where, letter | yes: layout | yes |
| Word search | `wordsearch` | every word once in the grid | – | yes: placed | yes |
| Kakuro | `kakuro` | one, complete search | where, why, value | no: shape | yes |
| Nonogram | `nonogram` | one, line logic alone | where, why, value | yes: solver | yes |
| Arithmetic cages | `cages` | one, complete search | where, why, value | no: shape | yes |
| Futoshiki | `futoshiki` | one, complete search | where, why, value | yes: solver | yes |
| Magic square | `magic` | one, complete search | where, why, value | no: nothing | yes |
| Cryptarithm | `cryptarithm` | one, complete search | where, why, value | yes: solver | yes |
| Number path | `numberpath` | one, complete search | where, why, value | no: search | yes |
| Consecutive path | `consecutive` | one, complete search | where, why, value | no: search | yes |
| Number search | `numsearch` | every target once in the grid | – | no: nothing | yes |
| Logic grid | `logicgrid` | one, complete search | where, why, value | no: shape | yes |
| Pattern recognition | `pattern` | one within the declared rules | where, why, value | no: rule | yes |
| Mine detection | `mines` | one, complete search | where, why, value | no: search | yes |
| Sliding tiles | `sliding` | any way to the ordered board | – | no: nothing | no |
| Memory pairs | `memory` | one partner per card | – | no: nothing | no |
| Chess | `chess` | one first move, complete search | piece, idea, move | no: search | yes |
| Cryptogram | `cryptogram` | one within the word list | count, letter | yes: reading | yes |
| Anagram | `anagram` | every listed word | clue, letters | yes: letters | yes |
| Arithmetic crossword | `arithcross` | one, complete search | where, why, value | no: shape | yes |
| Mental arithmetic | `mental` | the exact number | – | no: nothing | no |

**Why some types have no editor**

- *shape*: the shape of the board itself has to be drawn (runs, cages, equations, clues in words); this release has no tool for it.
- *search*: whether a hand-made board has exactly one solution cannot be decided reliably in a short time.
- *rule*: a sequence allows more than one rule; which one was meant cannot be checked.
- *nothing*: there is nothing to design that the generator does not already do.

**How the editors differ.** *Solver*: every solution is searched for, and only a board with exactly one is accepted.
*Reading*: letters are given until the word list and the text's own words allow one reading. *Layout*: the
grid is built and its structure checked; whether a clue fits its word is the author's responsibility. *Placed*: every word
stands in the grid exactly once. *Letters*: other listed words with the same letters are accepted too.

**Rules of a type** stand once, in `logic.rules.<kind>`: above the board on the screen and, in the present page design, above the printed
puzzle. What concerns only the screen (how to choose, mark or type) is a second text, `logic.play.<kind>`, and is not printed.

**Screen-only types.** Sliding tiles and memory pairs are moves, not a board to fill. Mental arithmetic is a mathematics
exercise, and those are never exported as PDF (D-62).

## 6. Adding a type

Order of work: rules in one paragraph → rule check → solver → generator → identity → tests over at least 50 seeds a level →
registration (`LogicKind`, `PUZZLE_KINDS`, the Worker's `PUZZLE_ACTIVITIES`, a group of the daily pack under a new
`PACK_VERSION`) → play state with `checkPlay` → hints → tutorial (`covers`) → this table. The Worker that accepts the new kind is deployed **before** the
site that offers it. Details: `.claude/skills/algevia-puzzle-integrity/SKILL.md`.
