// Algevia 4.0 Release Y (F03, D-88): cryptograms. A sentence written for Algevia is shown with every letter replaced by
// another letter of the same alphabet: the same letter always by the same one, two letters never by one, and no letter
// by itself. Some letters are given. The task is to find the sentence.
//   Letters: English A–Z without case; Arabic as in the word puzzles (engines/puzzles/arabic.ts): vowel marks are left
//     out and أ إ آ are written ا, while ء ؤ ئ ة ى stay letters of their own.
//   Rule check: checkCryptogram decodes the text with the player's letters and compares it with the sentence.
//   One reading: no program can prove that a natural language allows a single reading. What is proved is stated
//     exactly: among the words of the word list (every word of Algevia's sentences in that language and the frequent
//     words listed with them; in Arabic also each of them with ال and with و before it) the printed letters allow one
//     reading (readings, exhaustive, stops at two). While there are two, the generator gives one of the letters in
//     which they differ.
// Levels: longer sentences and fewer given letters. A longer text shows more of its letter frequencies, which is what
// makes it solvable without given letters.
import { Rng } from '../../core/rng.ts';
import type { Difficulty } from '../../core/types.ts';
import { ARABIC_LETTERS, normalizeArabic, normalizeEnglish } from '../puzzles/arabic.ts';
import { identity, type LogicBase } from './common.ts';
import { COMMON_WORDS, SENTENCES } from './cryptogram-texts.ts';

export const CRYPTOGRAM_VERSION = 'cryptogram@1.0.0';
type Lang = 'ar' | 'en';
export const ALPHABET: Record<Lang, string> = { en: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', ar: ARABIC_LETTERS };
export interface CryptogramPuzzle extends LogicBase {
  kind: 'cryptogram';
  language: Lang;
  /** the sentence as written, for showing it once solved */
  text: string;
  /** the words as letter ids (a letter id = the order in which the printed letters first appear) */
  words: number[][];
  /** the printed letter of each letter id, as an index into the alphabet */
  cipher: number[];
  /** the true letter of each letter id: index into the alphabet + 1 */
  solution: number[];
  /** the letters given in advance (index + 1), 0 = to be found */
  givens: number[];
}

/** The letters of one word, or '' for a word without letters. */
export const lettersOf = (word: string, lang: Lang) =>
  [...(lang === 'ar' ? normalizeArabic(word) : normalizeEnglish(word))]
    .filter((c) => ALPHABET[lang].includes(c))
    .join('');
export const wordsOf = (text: string, lang: Lang) =>
  text
    .split(/\s+/)
    .map((w) => lettersOf(w, lang))
    .filter(Boolean);

/** Independent check: different letters for different ids, the givens kept, and the decoded text is the sentence. */
export function checkCryptogram(
  p: Pick<CryptogramPuzzle, 'language' | 'text' | 'words' | 'givens'>,
  vals: readonly number[],
): boolean {
  const letters = ALPHABET[p.language];
  if (vals.length !== p.givens.length || vals.some((v) => !Number.isInteger(v) || v < 1 || v > letters.length))
    return false;
  if (new Set(vals).size !== vals.length || p.givens.some((g, i) => g > 0 && vals[i] !== g)) return false;
  return (
    p.words.map((w) => w.map((id) => letters[vals[id] - 1]).join('')).join(' ') ===
    wordsOf(p.text, p.language).join(' ')
  );
}

const lexicons = new Map<Lang, Map<string, string[]>>();
/** The word list by pattern ("ABBA" for noon): every word of the sentences, and the frequent words. */
export function lexicon(lang: Lang): Map<string, string[]> {
  let m = lexicons.get(lang);
  if (!m) {
    m = new Map();
    const all = new Set([
      ...SENTENCES[lang].flat().flatMap((s) => wordsOf(s, lang)),
      ...COMMON_WORDS[lang].split(/\s+/).map((w) => lettersOf(w, lang)),
    ]);
    if (lang === 'ar')
      for (const w of [...all]) {
        const bare = w.startsWith('ال') && w.length > 4 ? w.slice(2) : w;
        // more forms than the language has only make the proof stricter
        for (const x of [bare, 'ال' + bare, 'و' + bare, 'وال' + bare]) all.add(x);
      }
    for (const w of all) {
      const k = patternOf([...w]);
      m.set(k, [...(m.get(k) ?? []), w]);
    }
    lexicons.set(lang, m);
  }
  return m;
}
const patternOf = (w: readonly (string | number)[]) => {
  const seen = new Map<string | number, number>();
  return w
    .map((c) => {
      if (!seen.has(c)) seen.set(c, seen.size);
      return seen.get(c);
    })
    .join('.');
};

/** The readings of the text by words of the word list, up to `limit`, as letters per id; `extra` adds words. */
export function readings(
  p: Pick<CryptogramPuzzle, 'language' | 'words' | 'givens' | 'cipher'>,
  limit = 2,
  extra: readonly string[] = [],
): number[][] {
  const letters = ALPHABET[p.language];
  const list = lexicon(p.language);
  const words = [...new Map(p.words.map((w) => [w.join('.'), w])).values()];
  const vals = p.givens.slice();
  const used = new Set(vals.filter((v) => v > 0));
  const options = words.map((w) => {
    const k = patternOf(w);
    return [...(list.get(k) ?? []), ...extra.filter((x) => patternOf([...x]) === k && !list.get(k)?.includes(x))].map(
      (x) => [...x].map((c) => letters.indexOf(c) + 1),
    );
  });
  const fits = (w: number[], x: number[]) =>
    w.every((id, k) => (vals[id] ? vals[id] === x[k] : !used.has(x[k]) && x[k] !== p.cipher[id] + 1));
  const left = new Set(words.keys());
  const found: number[][] = [];
  const rec = () => {
    if (found.length >= limit) return;
    let best = -1;
    let fit: number[][] = [];
    for (const i of left) {
      const f = options[i].filter((x) => fits(words[i], x));
      if (best < 0 || f.length < fit.length) {
        best = i;
        fit = f;
      }
      if (!fit.length) return;
      if (fit.length === 1) break;
    }
    if (best < 0) {
      found.push(vals.slice());
      return;
    }
    left.delete(best);
    for (const x of fit) {
      const set: number[] = [];
      words[best].forEach((id, k) => {
        if (vals[id]) return;
        vals[id] = x[k];
        used.add(x[k]);
        set.push(id);
      });
      rec();
      for (const id of set) {
        used.delete(vals[id]);
        vals[id] = 0;
      }
      if (found.length >= limit) break;
    }
    left.add(best);
  };
  rec();
  return found;
}

/** The share of different letters given in advance, by level. */
const GIVEN: Record<Difficulty, number> = { 1: 0.45, 2: 0.35, 3: 0.25, 4: 0.12, 5: 0 };

/** Encodes a sentence: a random substitution without fixed letters, then the given letters. */
export function encodeText(
  text: string,
  lang: Lang,
  level: Difficulty,
  seed: string,
  share = GIVEN[level],
): Omit<CryptogramPuzzle, keyof LogicBase> & { kind: 'cryptogram' } {
  const rng = new Rng(`cryptogram|${lang}|${level}|${seed}`);
  const n = ALPHABET[lang].length;
  // a random cyclic order of the alphabet: every letter becomes the next one, so none becomes itself
  const cycle = rng.shuffle(Array.from({ length: n }, (_, i) => i));
  const printed = new Array<number>(n);
  cycle.forEach((x, k) => (printed[x] = cycle[(k + 1) % n]));
  const idOf = new Map<string, number>();
  const words = wordsOf(text, lang).map((w) =>
    [...w].map((c) => {
      if (!idOf.has(c)) idOf.set(c, idOf.size);
      return idOf.get(c)!;
    }),
  );
  const solution = [...idOf.keys()].map((c) => ALPHABET[lang].indexOf(c) + 1);
  const cipher = solution.map((v) => printed[v - 1]);
  const givens = new Array<number>(solution.length).fill(0);
  const order = rng.shuffle(solution.map((_, i) => i));
  const first = Math.round(solution.length * share);
  for (const id of order.slice(0, first)) givens[id] = solution[id];
  const p = { kind: 'cryptogram' as const, language: lang, text, words, cipher, solution, givens };
  const extra = wordsOf(text, lang); // the words of a text that somebody else wrote need not be in the list
  for (;;) {
    const other = readings(p, 2, extra).find((v) => v.some((x, id) => x !== solution[id]));
    if (!other) return p;
    const id = order.find((i) => other[i] !== solution[i])!;
    givens[id] = solution[id];
  }
}

export function generateCryptogram(level: Difficulty, seed: string, lang: Lang): CryptogramPuzzle | null {
  const rng = new Rng(`cryptogram-text|${lang}|${level}|${seed}`);
  const p = encodeText(rng.pick(SENTENCES[lang][level - 1]), lang, level, seed);
  const body = `${lang}|${p.words.map((w) => w.join('.')).join(' ')}|${p.cipher.join(',')}|${p.givens.join(',')}`;
  return { ...p, level, seed, generatorVersion: CRYPTOGRAM_VERSION, ...identity('CRG', level, body) };
}
