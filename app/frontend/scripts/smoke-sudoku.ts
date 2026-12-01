import { generateSudoku, type SudokuSize } from '../src/engines/puzzles/sudoku.ts';
import type { Difficulty } from '../src/core/types.ts';
for (const N of [4, 6, 9] as SudokuSize[]) {
  const row: string[] = [];
  for (const L of [1, 2, 3, 4, 5] as Difficulty[]) {
    const t = Date.now();
    let ok = 0,
      clues = 0;
    const tech = new Set<string>();
    for (let i = 0; i < 4; i++) {
      const p = generateSudoku(N, L, 's' + i, 40);
      if (p) {
        ok++;
        clues += p.clues;
        tech.add(p.hardestTechnique);
      }
    }
    row.push(`L${L}:${ok}/4 c${ok ? Math.round(clues / ok) : '-'} ${[...tech].join('+')} ${Date.now() - t}ms`);
  }
  console.log(N, row.join(' | '));
}
