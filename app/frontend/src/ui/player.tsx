// Algevia 4.0 Release Y (D-88): one player for any puzzle, for the pages that show puzzles of every type (daily pack,
// puzzle editor), and the generation of a puzzle by kind, level and seed. It uses the players of the puzzle pages; their
// results, hints and resume rules are the same everywhere.
import type { Difficulty } from '../core/types.ts';
import { DICT_VERSION, loadDictionary } from '../data/dictionaries.ts';
import type { LogicKind, LogicPuzzle } from '../engines/logic/index.ts';
import { generateCrossword, isStructurallyValid, type Crossword } from '../engines/puzzles/crossword.ts';
import type { SudokuPuzzle } from '../engines/puzzles/sudoku.ts';
import { passwordLengths, type WsPasswordResult } from '../engines/puzzles/wordsearch-password.ts';
import { generateWordSearch, WS_LEVEL, type WordSearch } from '../engines/puzzles/wordsearch.ts';
import type { PuzzleHandover } from '../learning/launch.ts';
import type { PuzzleItem } from '../learning/types.ts';
import { runInWorker } from '../workers/client.ts';
import { LogicPlay } from './logic/LogicPlay.tsx';
import { openLogic } from './logic/open.ts';
import { CrosswordPlay, SudokuPlay, WordSearchPlay } from './play.tsx';
import { CrosswordView } from './puzzles.tsx';

export type Kind = PuzzleItem['kind'];
export type AnyPuzzle = SudokuPuzzle | Crossword | WordSearch | LogicPuzzle;

/** A puzzle by kind, level and seed; the same arguments give the same puzzle. Null when none was found. */
export async function makePuzzle(
  kind: Kind,
  level: Difficulty,
  seed: string,
  language: 'ar' | 'en',
): Promise<AnyPuzzle | null> {
  if (kind === 'sudoku') {
    const { result } = await runInWorker<{ puzzles: SudokuPuzzle[] }>({
      type: 'sudoku',
      size: 9,
      difficulty: level,
      quantity: 1,
      seed,
    }).promise;
    return result.puzzles[0] ?? null;
  }
  if (kind === 'crossword') {
    const c = generateCrossword(await loadDictionary(language), language, level, seed);
    return c && isStructurallyValid(c.validation) ? { ...c, dict: DICT_VERSION } : null;
  }
  if (kind === 'wordsearch') {
    const entries = await loadDictionary(language);
    const [size, difficulty] = WS_LEVEL[level];
    const base = { language, size, difficulty, theme: null, seed };
    if (passwordLengths(language, size, difficulty, null).length) {
      const { result } = await runInWorker<WsPasswordResult>({
        type: 'wspassword',
        entries,
        options: { ...base, length: null },
      }).promise;
      if (result.puzzle) return { ...result.puzzle, dict: DICT_VERSION };
    }
    const w = generateWordSearch(entries, base);
    return w && { ...w, dict: DICT_VERSION };
  }
  return (await openLogic(kind as LogicKind, level, seed, { language })).result;
}

export function PuzzlePlayer({
  kind,
  puzzle,
  resume,
}: {
  kind: Kind;
  puzzle: AnyPuzzle;
  resume?: PuzzleHandover | null;
}) {
  // the hand-over was checked by resumeOf (ui/resume.tsx) before it came here
  const h = (resume?.session ? resume : null) as never;
  const key = `${puzzle.id}|${resume?.session?.id ?? ''}`;
  if (kind === 'sudoku') return <SudokuPlay key={key} p={puzzle as SudokuPuzzle} resume={h} />;
  if (kind === 'crossword')
    return (
      <div className="flex flex-col gap-4">
        <CrosswordPlay key={key} cw={puzzle as Crossword} resume={h} />
        <CrosswordView cw={puzzle as Crossword} showSolution={false} gridHidden />
      </div>
    );
  if (kind === 'wordsearch') return <WordSearchPlay key={key} ws={puzzle as WordSearch} resume={h} />;
  return <LogicPlay key={key} p={puzzle as LogicPuzzle} resume={resume?.session ? resume : null} />;
}
