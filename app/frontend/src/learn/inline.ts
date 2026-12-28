// Inline markup of the educational content: $formula$, `code`, and \$ for a dollar sign. Nothing else is special, and no
// text is ever read as HTML. The validator and the lesson page use this one reader, so what passes is what is shown.
export interface Segment {
  k: 'text' | 'math' | 'code';
  s: string;
}
/** The parts of a text in order, or null when a marker is not closed or holds nothing. */
export function segments(src: string): Segment[] | null {
  const out: Segment[] = [];
  let text = '';
  const flush = () => {
    if (text) out.push({ k: 'text', s: text });
    text = '';
  };
  for (let i = 0; i < src.length;) {
    const ch = src[i];
    if (ch === '\\' && src[i + 1] === '$') {
      text += '$';
      i += 2;
    } else if (ch === '$' || ch === '`') {
      const j = src.indexOf(ch, i + 1);
      if (j < 0 || j === i + 1) return null;
      flush();
      out.push({ k: ch === '$' ? 'math' : 'code', s: src.slice(i + 1, j) });
      i = j + 1;
    } else {
      text += ch;
      i++;
    }
  }
  flush();
  return out;
}
/** The text without its markup, for labels, search and screen readers. */
export const plainText = (src: string): string => (segments(src) ?? [{ k: 'text', s: src }]).map((x) => x.s).join('');
