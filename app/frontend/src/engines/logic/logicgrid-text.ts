// Release L/M (D-74, D-75): the sentences of logic-grid clues, built from item ids in the reader's language. Shared by
// the play screen and the PDF workbook, so a printed clue reads exactly like the one on screen.
import type { Clue, LogicGridPuzzle, Ref } from './logicgrid.ts';

/** A translator: key and parameters to text in one language. */
export type Translate = (key: string, params?: Record<string, string | number>) => string;

export const itemLabel = (t: Translate, p: LogicGridPuzzle, r: Ref) => t(`logic.lg.item.${p.cats[r[0]].items[r[1]]}`);
const isName = (p: LogicGridPuzzle, r: Ref) => p.cats[r[0]].id === 'name';
/** A person named by an item: the name itself, or "the person with the …". */
const who = (t: Translate, p: LogicGridPuzzle, r: Ref) =>
  isName(p, r) ? itemLabel(t, p, r) : t('logic.lg.owner', { item: itemLabel(t, p, r) });
const capital = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

/** The sentence of a clue in the translator's language (built from item ids, so the puzzle is the same in both). */
export function clueText(t: Translate, p: LogicGridPuzzle, cl: Clue): string {
  if ('p' in cl) return capital(t(`logic.lg.clue.${cl.t}`, { a: who(t, p, cl.a), seat: cl.p + 1 }));
  if (cl.t === 'same' || cl.t === 'not') {
    // a name is always the subject; two items are compared through their owners
    const [a, b] = isName(p, cl.b) ? [cl.b, cl.a] : [cl.a, cl.b];
    const key = isName(p, a) ? `logic.lg.clue.${cl.t}Name` : `logic.lg.clue.${cl.t}Items`;
    return capital(t(key, { a: itemLabel(t, p, a), b: itemLabel(t, p, b) }));
  }
  return capital(t(`logic.lg.clue.${cl.t}`, { a: who(t, p, cl.a), b: who(t, p, cl.b) }));
}
