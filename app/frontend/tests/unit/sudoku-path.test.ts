// Release Y (D-88): the solving path of an own Sudoku can need more than the explained strategies. Such boards are very
// rare, so the solver is stopped early here: the page must say that the path ends before the puzzle is solved.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import * as steps from '../../src/engines/puzzles/sudoku-steps.ts';
import { generateSudoku } from '../../src/engines/puzzles/sudoku.ts';
import { SudokuPath } from '../../src/ui/logic/SudokuSteps.tsx';

vi.mock('../../src/engines/puzzles/sudoku-steps.ts', async (original) => {
  const real = await original<typeof steps>();
  return { ...real, solvePath: vi.fn(real.solvePath) };
});
// the settings of a page exist only in a browser
vi.mock('../../src/ui/i18n.ts', async (original) => {
  const { translate } = await import('../../src/i18n/strings.ts');
  const t = (key: string, p?: Record<string, string | number>) => translate('en', key, p);
  return { ...(await original<object>()), useT: () => Object.assign(t, { lang: 'en' }) };
});

it('a path that stops says how many cells are open; a complete one says nothing', () => {
  const p = generateSudoku(6, 2, 'path')!;
  const page = () => renderToStaticMarkup(createElement(SudokuPath, { p, cell: 2 }));
  expect(page()).not.toContain('sudoku-path-end');
  vi.mocked(steps.solvePath).mockReturnValueOnce({ steps: [], solved: false });
  const end = /data-testid="sudoku-path-end">([^<]*)</.exec(page())?.[1];
  expect(end).toContain(String(p.puzzle.filter((v) => !v).length));
});
