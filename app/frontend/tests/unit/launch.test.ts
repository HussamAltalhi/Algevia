// The hand-over between two pages ("continue test", "resume puzzle"): React may throw away a page it is still building and
// start again, so nothing may be used up while a page renders. A server render is such a render: it never reaches the screen.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import {
  clearLaunch,
  clearPuzzleResume,
  peekLaunch,
  peekPuzzleResume,
  setLaunch,
  setPuzzleResume,
  setRestarted,
  takeRestarted,
  useLaunch,
  usePuzzleResume,
} from '../../src/learning/launch.ts';

it('a page that is built twice gets the test to continue both times; then it is cleared once', () => {
  const l = { activity: 'test' as const, exercises: [], resume: 'S1' };
  setLaunch(l);
  const Page = () => useLaunch()?.resume ?? 'nothing';
  expect([1, 2].map(() => renderToStaticMarkup(createElement(Page)))).toEqual(['S1', 'S1']);
  const next = { ...l, resume: 'S2' };
  setLaunch(next);
  clearLaunch(l); // the page of the earlier hand-over arrives late
  expect(peekLaunch()).toBe(next);
  clearLaunch(next);
  expect(peekLaunch()).toBeNull();
});

it('a paused puzzle waits for the page of its kind', () => {
  const h = { kind: 'sudoku' };
  setPuzzleResume(h);
  const Page = ({ kinds }: { kinds: string[] }) => usePuzzleResume(kinds)?.kind ?? 'nothing';
  const page = (...kinds: string[]) => renderToStaticMarkup(createElement(Page, { kinds }));
  expect([page('crossword'), page('sudoku'), page('sudoku')]).toEqual(['nothing', 'sudoku', 'sudoku']);
  clearPuzzleResume(peekPuzzleResume(['crossword']));
  expect(peekPuzzleResume(['sudoku'])).toBe(h);
  clearPuzzleResume(h);
  expect(peekPuzzleResume(['sudoku'])).toBeNull();
});

it('a restarted puzzle of a daily pack belongs to that pack again, once and only this puzzle', () => {
  const origin = { kind: 'pack' as const, date: '2026-12-29', pack: '1/5/medium/ar' };
  setRestarted({ id: 'KAK-L2-1', origin });
  expect(takeRestarted('KAK-L2-1')).toEqual({ id: 'KAK-L2-1', origin });
  expect(takeRestarted('KAK-L2-1')).toBeNull();
  setRestarted({ id: 'KAK-L2-1', origin });
  expect(takeRestarted('SDK9-L1-2')).toBeNull(); // another puzzle was opened instead
  expect(takeRestarted('KAK-L2-1')).toBeNull();
});
