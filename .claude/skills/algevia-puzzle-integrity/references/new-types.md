# Rules for the puzzle types and tools of Algevia 4.0 (F02–F10)

Requirements for Release Y; none of these exists yet. Update a paragraph when the type is built.

- **Chess (F02).** Own small move generator (all rules that matter in the position, including promotion, en passant,
  castling, check and stalemate), checked against published perft counts of standard test positions. A mate-in-n is
  accepted only if a full search proves it, the key move is unique, and every defence is answered. Tactics other than
  mate state the material result and the search depth that proves it. Positions are original, or licensed with a record.
- **Cryptograms (F03).** Text is original. The substitution never maps a letter to itself. The checker compares decoded
  text; the given letters and the text length must determine the answer for a human solver, so short texts get more
  givens. Arabic: decide once which letters are merged (alef forms, taa marbuta, hamza) and use the same normalisation as
  the word puzzles (`engines/puzzles/arabic.ts`).
- **Anagrams (F04).** Every entry of the dictionary that uses exactly the letters is a right answer. Rounds whose letters
  are the answer already, or whose only difference is an inflection, are not offered. Arabic uses the same normalisation.
- **Arithmetic crosswords (F05).** Each line is a true equation with a stated evaluation order; crossings agree; the
  solution is unique under the digit rules shown; division is exact.
- **Mental arithmetic (F06).** Bounded operands per level, exact answers, no repeated question in a round. Accuracy and
  active time are separate results; no speed score is mixed into mastery.
- **Daily pack (F07).** A pure function of the calendar day and the pack version. Each puzzle is a normal session with
  its own identity, so that opening it twice gives one result.
- **Editor (F08).** Capability per type: can create, structural check, rule check, uniqueness check, print. Only what the
  engine really proves is claimed. Bounded search: "uniqueness not confirmed" is an allowed answer, a silent pass is not.
- **Sudoku strategies (F09).** A technique reports the cells it uses, the eliminations and the reason. Property test:
  no elimination ever removes the solution's digit. New techniques must not change the level of existing puzzles
  (`GENERATOR_VERSION`).
- **Progressive hints (F10).** Stages: region → reason → value. Types whose solver cannot give a reason have two stages.
