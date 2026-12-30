// What a page says about a kind of logic puzzle (Algevia 4.0 Release AA): how it is entered on the screen, and what the number of
// a level means: the size of the board, or for some kinds another quantity, which is named with the choice.
import '../i18n/puzzles.strings.ts';
import type { Difficulty } from '../core/types.ts';
import { levelSize, type LogicKind } from '../engines/logic/index.ts';
import type { T } from './sessionname.ts';

/** After the rules (`logic.rules.<kind>`, also printed above the puzzles of a workbook): only for the screen. */
export const HOW: Partial<Record<LogicKind, string>> = {
  magic: 'logic.play.magic',
  numberpath: 'logic.play.digits',
  consecutive: 'logic.play.digits',
  numsearch: 'logic.play.numsearch',
  logicgrid: 'logic.play.logicgrid',
  mines: 'logic.play.mines',
  chess: 'logic.play.chess',
  cryptogram: 'logic.play.cryptogram',
};

/** Isolated left to right: in Arabic text a sign such as ≤ would otherwise be mirrored. */
export const levelMeaning = (t: T, kind: LogicKind, level: Difficulty): string =>
  kind === 'chess' ? t(`chess.level.${level}`) : `\u2066${levelSize(kind, level)}\u2069`;

/** Kinds whose numbers are not the size of a board. */
const COUNTED: readonly LogicKind[] = [
  'cryptarithm',
  'numsearch',
  'logicgrid',
  'pattern',
  'memory',
  'cryptogram',
  'anagram',
  'arithcross',
  'mental',
];
/** What the numbers of a kind count; empty for the size of a board and for chess, whose levels are words. */
export const levelUnit = (t: T, kind: LogicKind): string => (COUNTED.includes(kind) ? t(`logic.size.${kind}`) : '');
