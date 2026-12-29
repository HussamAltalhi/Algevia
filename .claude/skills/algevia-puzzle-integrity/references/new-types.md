# Rules for the puzzle types and tools of Algevia 4.0 (F02–F10)

Built in Release Y (D-88). Rules of record: `docs/PUZZLE_POLICY.md`; results: `docs/ASSESSMENT.md` §33–§36. This page
says what must stay true when one of them is changed.

- **Chess (F02).** `chess-board.ts` holds the rules and is checked with published perft counts. `chess-solve.ts` proves a task by full
  search, `chess-judge.ts` judges a move by search and never by the stored line. The bank (`chess-bank.ts`) is final: 60 positions per
  level, never changed, removed or reordered, because an id names a place in it. After any change under `chess*.ts` run
  `tests/unit/chess*.test.ts` and `scripts/verify/chess_puzzles.py`, the second program with another board model. A
  tactic states what is won; the second program confirms the gain, the search of the app proves that no other move wins as much.
- **Cryptograms (F03).** Original sentences (`cryptogram-texts.ts`, final like the chess bank). No letter stands for itself. "One reading" is proved
  within the word list plus the words of the sentence, never claimed for the whole language. Arabic: أ إ آ ا are one letter, as in
  `engines/puzzles/arabic.ts`; ة ى ء ؤ ئ stay apart.
- **Anagrams (F04).** Every word of the dictionary and of `FURTHER_WORDS` with exactly the letters is right. Right letters
  without a listed word are "not in the list", never "wrong". New words may be added to `FURTHER_WORDS`; the round itself does not change.
- **Arithmetic crosswords (F05).** One operation per equation, exact divisions, numbers from 1 to the level's limit, each number of the
  list used once, exactly one filling. The check reads the equations and the list only.
- **Mental arithmetic (F06).** Bounded operands per level and operation, no question twice in a round, one try per question. Accuracy
  and active time stay two figures. Options belong to the identity and to every comparison of times.
- **Daily pack (F07).** `src/learning/pack.ts`: a pure function of the date and the choices. Groups and their order are fixed under
  `PACK_VERSION`; a new puzzle type joins under a new version, and the old plan stays for past days.
- **Editor (F08).** `src/engines/custom.ts`: a verdict claims only what the check proves. `several` and `input` can be saved as a draft and never
  played. The check runs again on opening. `CUSTOM_PROOF` and `NO_EDITOR` must name every type.
- **Sudoku strategies (F09).** `src/engines/puzzles/sudoku-steps.ts` is a module of its own. It never changes the grader or the
  level of a puzzle. Each strategy keeps a hand-made board, and no step may remove the solution's digit.
- **Progressive hints (F10).** `src/engines/logic/hints.ts`: where, why, value; each stage counts. An argument reads rules and board only, a
  wrong entry comes first, and "no short argument" is an allowed answer. A new kind of argument is added to `tests/unit/hints.test.ts`.
