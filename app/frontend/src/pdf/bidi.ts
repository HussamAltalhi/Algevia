// Drawing order for one word of a PDF line (R-014). The PDF text is drawn glyph by glyph, so the bidirectional
// algorithm a browser applies has to be done here. This is UAX #9 reduced to what one word of a crossword clue needs:
// Arabic letters are right-to-left (drawn with the Arabic font, which shapes and orders them itself); ASCII digits and
// Latin letters are left-to-right runs; everything else (brackets, punctuation, dashes) is neutral and takes the
// direction of the strong characters around it — digits count as right-to-left there (rule N1) and the word's edges as
// the line direction — and a right-to-left bracket is mirrored. Neutrals, digits and Latin letters are drawn with the
// Latin font: some Arabic fonts (Aref Ruqaa) have no brackets. Words are placed on the line by the caller; Arabic
// clues never hold two Latin words in a row, so no run crosses a space.

const ARABIC = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const LATIN = /[A-Za-z\u00C0-\u024F]/;
const DIGIT = /[0-9]/;
const MIRROR: Record<string, string> = {
  '(': ')',
  ')': '(',
  '[': ']',
  ']': '[',
  '{': '}',
  '}': '{',
  '<': '>',
  '>': '<',
  '«': '»',
  '»': '«',
};

export type Run = { text: string; arabic: boolean };
type Cls = 'R' | 'L' | 'D' | 'N';
const cls = (ch: string): Cls => (ARABIC.test(ch) ? 'R' : LATIN.test(ch) ? 'L' : DIGIT.test(ch) ? 'D' : 'N');

/** The pieces of `word`, left to right as they are drawn, each with the font that draws it. `rtl` is the line's
 * direction; on a left-to-right line the word is one run, as before. */
export function visualRuns(word: string, rtl: boolean): Run[] {
  if (!rtl) return [{ text: word, arabic: ARABIC.test(word) }];
  // logical runs of one class
  const runs: { cls: Cls; text: string }[] = [];
  for (const ch of word) {
    const c = cls(ch);
    const last = runs[runs.length - 1];
    if (last?.cls === c) last.text += ch;
    else runs.push({ cls: c, text: ch });
  }
  // resolve neutrals: left-to-right only between two Latin runs; otherwise the line direction
  const strong = (i: number, step: number) => {
    for (let j = i + step; j >= 0 && j < runs.length; j += step) if (runs[j].cls !== 'N') return runs[j].cls;
    return 'R'; // the edges of the word take the line direction
  };
  const items = runs.map((r, i) => {
    const ltr = r.cls === 'L' || r.cls === 'D' || (r.cls === 'N' && strong(i, -1) === 'L' && strong(i, 1) === 'L');
    return { ...r, ltr };
  });
  // reorder (rule L2): consecutive left-to-right runs keep their order, then the whole word is reversed
  const groups: { ltr: boolean; parts: typeof items }[] = [];
  for (const it of items) {
    const g = groups[groups.length - 1];
    if (it.ltr && g?.ltr) g.parts.push(it);
    else groups.push({ ltr: it.ltr, parts: [it] });
  }
  const out: Run[] = [];
  for (const g of groups.reverse()) {
    if (g.ltr) out.push({ text: g.parts.map((p) => p.text).join(''), arabic: false });
    else {
      const p = g.parts[0];
      if (p.cls === 'R')
        out.push({ text: p.text, arabic: true }); // the shaper orders Arabic letters itself
      else
        out.push({
          text: [...p.text]
            .reverse()
            .map((ch) => MIRROR[ch] ?? ch)
            .join(''),
          arabic: false,
        });
    }
  }
  // adjacent pieces in the same font are drawn as one
  return out.reduce<Run[]>((acc, r) => {
    const last = acc[acc.length - 1];
    if (last && !last.arabic && !r.arabic) last.text += r.text;
    else acc.push({ ...r });
    return acc;
  }, []);
}
