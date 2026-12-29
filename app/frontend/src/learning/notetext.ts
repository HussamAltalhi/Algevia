// The formatting of notes (Algevia 4.0 Release Z, G02, D-89): a small part of Markdown, read into plain data that the page
// draws as elements. Nothing is ever read as HTML, a formula passes the limits of the equation editor, and a link leads
// only to a page of this application or to an https address. What is not understood stays as it was typed.
//   # ## ### heading · - item · 1. item · > quotation (with a space) · ``` code ``` · $$ formula $$
//   **bold** · *italic* · `code` · $formula$ · [text](https://… or #/…) · \* the character itself
import { readTex } from '../labs/latex.ts';

export type Span =
  | { k: 'text' | 'math' | 'code'; s: string }
  | { k: 'bold' | 'italic'; in: Span[] }
  | { k: 'link'; href: string; in: Span[] };
export type NoteBlock =
  | { k: 'p' | 'quote'; in: Span[] }
  | { k: 'heading'; level: 1 | 2 | 3; in: Span[] }
  /** `start`: the number of the first item, null for a list with points */
  | { k: 'list'; start: number | null; items: Span[][] }
  | { k: 'math'; s: string }
  /** `lang`: the word after the opening marks, e.g. python */
  | { k: 'code'; s: string; lang?: string };

/** Formulas drawn in one note; further ones are shown as they were typed, so that a page stays quick. */
export const MAX_FORMULAS = 100;

const ADDRESS = /^(?:https:\/\/[^\s<>"'\\^`{|}]{1,500}|#\/[a-z]{1,20}(?:\?[^\s<>"'\\^`{|}]{1,300})?)$/;
export function safeHref(s: string): string | null {
  if (!ADDRESS.test(s)) return null;
  if (s.startsWith('#')) return s;
  try {
    const u = new URL(s);
    // a name before @ makes an address look like another one
    return u.protocol === 'https:' && !u.username && !u.password ? s : null;
  } catch {
    return null;
  }
}

interface Context {
  bold: boolean;
  italic: boolean;
  link: boolean;
  budget: { formulas: number };
}
const ESCAPED = '\\`*$[]()#>-_';
const SPACE = /\s/;
// Between letters, digits or brackets the mark is a sign of arithmetic (2*3*4, A*B, 2**n): formatting never opens right
// after one of them and never closes right before one. Arabic joins short words to the next one: و**كلمة** is bold.
const BEFORE = /[\p{L}\p{M}\p{N})\]}$`|]/u;
const AFTER = /[\p{L}\p{N}([{$`|]/u;
const ARABIC = /[\u0621-\u065f\u0670-\u06d3]/;
const joined = (mark: string, before = '', after = '') => mark === '**' && ARABIC.test(before) && ARABIC.test(after);

/** Where the mark that closes `mark` begins, or -1. Marks inside code, formulas and after a backslash do not count. */
function closing(s: string, mark: '*' | '**', from: number): number {
  for (let i = from; i < s.length;) {
    const ch = s[i]!;
    if (ch === '\\') i += 2;
    else if (ch === '`' || ch === '$') {
      const j = s.indexOf(ch, i + 1);
      i = j < 0 ? i + 1 : j + 1;
    } else if (ch !== '*') i++;
    else {
      let run = 1;
      while (s[i + run] === '*') run++;
      const at = mark === '**' ? (run >= 2 ? i + run - 2 : -1) : run % 2 ? i + run - 1 : -1;
      const [before, after] = [s[i - 1]!, s[i + run]];
      if (at > from && !SPACE.test(before) && (!AFTER.test(after ?? '') || joined(mark, before, after))) return at;
      i += run;
    }
  }
  return -1;
}
function spans(s: string, x: Context): Span[] {
  const out: Span[] = [];
  const dead = new Set<string>(); // marks that nothing closes any more: not searched for again
  let text = '';
  const add = (y: Span, next: number) => {
    if (text) out.push({ k: 'text', s: text });
    text = '';
    out.push(y);
    return next;
  };
  for (let i = 0; i < s.length;) {
    const ch = s[i]!;
    if (ch === '\\' && i + 1 < s.length && ESCAPED.includes(s[i + 1]!)) {
      text += s[i + 1];
      i += 2;
      continue;
    }
    if (ch === '`' && !dead.has(ch)) {
      const j = s.indexOf(ch, i + 1);
      if (j < 0) dead.add(ch);
      else if (j > i + 1) {
        i = add({ k: 'code', s: s.slice(i + 1, j) }, j + 1);
        continue;
      }
    } else if (ch === '$' && !dead.has(ch)) {
      // "$5 and $6" is no formula: it begins and ends without a space, and no digit follows it
      const j = s.indexOf(ch, i + 1);
      if (j < 0) dead.add(ch);
      else if (j > i + 1 && !SPACE.test(s[i + 1]!) && !SPACE.test(s[j - 1]!) && !/\d/.test(s[j + 1] ?? '')) {
        const tex = s.slice(i + 1, j);
        const math = readTex(tex).ok && x.budget.formulas-- > 0;
        i = add({ k: math ? 'math' : 'code', s: tex }, j + 1);
        continue;
      }
    } else if (ch === '*') {
      const mark = s[i + 1] === '*' ? '**' : '*';
      const kind = mark === '**' ? 'bold' : 'italic';
      const from = i + mark.length;
      const opens = !SPACE.test(s[from] ?? ' ') && (!BEFORE.test(s[i - 1] ?? '') || joined(mark, s[i - 1], s[from]));
      if (opens && !x[kind] && !dead.has(mark)) {
        const j = closing(s, mark, from);
        if (j < 0) dead.add(mark);
        else {
          i = add({ k: kind, in: spans(s.slice(from, j), { ...x, [kind]: true }) }, j + mark.length);
          continue;
        }
      }
      text += mark;
      i = from;
      continue;
    } else if (ch === '[' && !x.link) {
      // an address may hold brackets in pairs: …/Matrix_(mathematics)
      const m = /^\[((?:\\.|[^[\]\\\n]){1,200})\]\(((?:[^()\s]|\([^()\s]*\)){1,560})\)/.exec(s.slice(i, i + 800));
      const href = m && safeHref(m[2]!);
      if (href) {
        i = add({ k: 'link', href, in: spans(m[1]!, { ...x, link: true }) }, i + m[0].length);
        continue;
      }
    } else if (ch === 'h' && !x.link && s.startsWith('https://', i) && (i === 0 || /[\s(]/.test(s[i - 1]!))) {
      const typed = /^https:\/\/(?:[^\s<>"'\\^`{|}()]|\([^\s<>"'\\^`{|}()]*\)){1,500}/
        .exec(s.slice(i, i + 510))?.[0]
        .replace(/[.,;:!?،؛؟*]+$/, '');
      const href = typed && safeHref(typed);
      if (href) {
        i = add({ k: 'link', href, in: [{ k: 'text', s: href }] }, i + typed.length);
        continue;
      }
    }
    text += ch;
    i++;
  }
  if (text) out.push({ k: 'text', s: text });
  return out;
}

const HEADING = /^ {0,3}(#{1,3})\s+(\S.*)$/;
const ITEM = /^ {0,3}(?:[-*•]|([0-9٠-٩]{1,3})[.)])\s+(\S.*)$/;
const QUOTE = /^ {0,3}>(?:\s(.*))?$/; // ">= 3" and ">5" are no quotations
const FENCE = /^ {0,3}```([\w+#.-]{0,20})\s*$/;
const FORMULA = /^\s*\$\$(.+)\$\$\s*$/;
const number = (s: string) => Number(s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) & 15)));

export function noteBlocks(source: string): NoteBlock[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const x: Context = { bold: false, italic: false, link: false, budget: { formulas: MAX_FORMULAS } };
  const out: NoteBlock[] = [];
  const formula = (s: string): NoteBlock => ({
    k: readTex(s).ok && x.budget.formulas-- > 0 ? 'math' : 'code',
    s: s.trim(),
  });
  let i = 0;
  /** The lines from here on that `fits` accepts; at least the first one was already looked at. */
  const take = (fits: (l: string) => boolean) => {
    const from = i;
    while (i < lines.length && fits(lines[i]!)) i++;
    return lines.slice(from, i);
  };
  const starts = (l: string) =>
    !l.trim() || [HEADING, ITEM, QUOTE, FENCE, FORMULA].some((r) => r.test(l)) || l.trim() === '$$';
  while (i < lines.length) {
    const l = lines[i]!;
    let m: RegExpExecArray | null;
    if (!l.trim()) i++;
    else if ((m = FENCE.exec(l))) {
      const lang = m[1];
      i++;
      const inside = take((k) => FENCE.exec(k)?.[1] !== '');
      i++; // the closing line, or the end
      if (lang || inside.some((k) => k.trim()))
        out.push({ k: 'code', s: inside.join('\n'), ...(lang ? { lang } : {}) });
    } else if (l.trim() === '$$' && lines.indexOf('$$', i + 1) > 0) {
      i++;
      const inside = take((k) => k !== '$$').join('\n');
      i++;
      if (inside.trim()) out.push(formula(inside));
    } else if ((m = FORMULA.exec(l))) {
      i++;
      out.push(formula(m[1]!));
    } else if ((m = HEADING.exec(l))) {
      i++;
      out.push({ k: 'heading', level: m[1]!.length as 1 | 2 | 3, in: spans(m[2]!, x) });
    } else if ((m = ITEM.exec(l))) {
      const first = m[1];
      const items = take((k) => {
        const n = ITEM.exec(k);
        // a line that is moved in belongs to the item above it
        return n ? !n[1] === !first : /^ {2,}\S/.test(k) && !starts(k);
      }).reduce<string[]>((all, k) => {
        const n = ITEM.exec(k);
        return n ? [...all, n[2]!] : [...all.slice(0, -1), `${all.at(-1)!}\n${k.trim()}`];
      }, []);
      out.push({ k: 'list', start: first ? number(first) : null, items: items.map((s) => spans(s, x)) });
    } else if (QUOTE.test(l)) {
      out.push({ k: 'quote', in: spans(take((k) => QUOTE.test(k)).map((k) => QUOTE.exec(k)![1] ?? '').join('\n'), x) }); // prettier-ignore
    } else {
      i++;
      out.push({ k: 'p', in: spans([l, ...take((k) => !starts(k))].join('\n'), x) });
    }
  }
  return out;
}
