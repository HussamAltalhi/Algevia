// Puts a piece of text at the cursor of a field. HOLE marks the places that are to be filled: the selected text goes into
// the first one, and the cursor moves to the next.
export const HOLE = '▢';
export interface Edit {
  text: string;
  at: number;
}
export function insertAt(text: string, from: number, to: number, piece: string): Edit {
  const [a, b] = [Math.min(from, to, text.length), Math.min(Math.max(from, to), text.length)];
  const chosen = text.slice(a, b);
  const filled = chosen && piece.includes(HOLE) ? piece.replace(HOLE, () => chosen) : piece;
  const hole = filled.indexOf(HOLE);
  const done = filled.replaceAll(HOLE, '');
  return { text: text.slice(0, a) + done + text.slice(b), at: a + (hole < 0 ? done.length : hole) };
}
