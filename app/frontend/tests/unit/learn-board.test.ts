// Algevia 4.0 Release U (F01, D-84): puzzle boards in lessons are read strictly, so that a lesson never shows half a board.
import { describe, expect, it } from 'vitest';
import { cellsOf, readBoard } from '../../src/learn/board.ts';

describe('boards of puzzle lessons', () => {
  it('one character or one word per cell; a dot is an empty cell', () => {
    expect(cellsOf(['1.3', '#2.'])).toEqual([
      ['1', '', '3'],
      ['#', '2', ''],
    ]);
    expect(cellsOf(['1 . 13', '16\\9 :25 #'])).toEqual([
      ['1', '', '13'],
      ['16\\9', ':25', '#'],
    ]);
  });

  it('thick lines follow the boxes or the regions, never the outer edge', () => {
    const boxes = readBoard({ rows: ['1234', '3412', '2143', '4321'], boxes: '2x2' })!;
    expect(boxes.thickEnd[0]).toEqual([false, true, false, false]);
    expect(boxes.thickBelow.map((r) => r[0])).toEqual([false, true, false, false]);
    const regions = readBoard({ rows: ['..', '..'], regions: ['aa', 'ab'] })!;
    expect(regions.thickEnd).toEqual([
      [false, false],
      [true, false],
    ]);
    expect(regions.thickBelow).toEqual([
      [false, true],
      [false, false],
    ]);
  });

  it('marks single cells and straight ranges in all directions', () => {
    const b = readBoard({ rows: ['abc', 'def', 'ghi'], mark: 'r3c3-r1c1, r1c3' })!;
    expect([...b.mark].sort()).toEqual(['r1c1', 'r1c3', 'r2c2', 'r3c3']);
  });

  it('signs stand between neighbours, the first one before or above the second', () => {
    const b = readBoard({ rows: ['..', '..'], signs: 'r1c1<r1c2 r1c2>r2c2 r1c1<r2c1' })!;
    expect([...b.signEnd]).toEqual([['r1c1', '<']]);
    expect([...b.signBelow]).toEqual([
      ['r1c2', 'v'],
      ['r1c1', '^'],
    ]);
  });

  const mate = ['..R...k.', '.b...ppp', 'p.......', '........', '........', 'P.......', '.r...PPP', '......K.'];
  it('a chess position has its squares named as in chess, rank 8 above and file a on the left', () => {
    const b = readBoard({ chess: true, rows: mate, mark: 'c1-c8 g8' })!;
    expect(b.chess).toBe(true);
    expect([b.cells[0][2], b.cells[0][6], b.cells[7][6], b.cells[3][3]]).toEqual(['R', 'k', 'K', '']);
    expect([...b.mark]).toEqual(['r8c3', 'r7c3', 'r6c3', 'r5c3', 'r4c3', 'r3c3', 'r2c3', 'r1c3', 'r1c7']);
    expect(readBoard({ rows: ['12'] })!.chess).toBe(false);
  });

  it.each<[string, unknown]>([
    ['no rows', { rows: [] }],
    ['a chess board of seven rows', { chess: true, rows: mate.slice(1) }],
    ['a piece that does not exist', { chess: true, rows: ['x.......', ...mate.slice(1)] }],
    ['a cell name on a chess board', { chess: true, rows: mate, mark: 'r1c1' }],
    ['a square name on another board', { rows: ['12', '12'], mark: 'a1' }],
    ['a square outside the board', { chess: true, rows: mate, mark: 'i1' }],
    ['numbers around a chess board', { chess: true, rows: mate, axes: true }],
    ['a chess board that is none', { chess: false, rows: mate }],
    ['rows of different length', { rows: ['12', '1'] }],
    ['boxes that do not fit', { rows: ['123', '123', '123'], boxes: '2x2' }],
    ['regions of another size', { rows: ['12', '12'], regions: ['aa'] }],
    ['a mark outside', { rows: ['12'], mark: 'r2c1' }],
    ['a bent range', { rows: ['123', '123'], mark: 'r1c1-r2c3' }],
    ['a sign between distant cells', { rows: ['123'], signs: 'r1c1<r1c3' }],
    ['a sign written backwards', { rows: ['12'], signs: 'r1c2>r1c1' }],
    ['too few clues', { rows: ['12'], top: ['1'] }],
    ['a corner outside', { rows: ['12'], corner: { r1c3: '1' } }],
    ['a direction it does not know', { rows: ['12'], dir: 'up' }],
  ])('refuses %s', (_, b) => expect(readBoard(b)).toBeNull());
});
