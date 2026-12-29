// Algevia 4.0 Release Y (F04, D-88): anagrams. A round shows the letters of six words of Algevia's own dictionary in a
// mixed order; the task is to put each word together again. Up to level 3 the clue of the word is shown, from level 4
// on only its theme (the clue is then a hint).
//   Every valid answer counts, not only the word that was meant: each dictionary word with exactly these letters, and
//     the words of FURTHER_WORDS. Any other arrangement with the right letters is answered as "right letters, but not in
//     the word list": the app cannot judge every word of a language and says so.
//   Letters are compared as in the other word puzzles (engines/puzzles/arabic.ts): without vowel marks and case, أ إ آ as ا.
// Levels: 4, 5, 6, 7 and at least 8 letters. Three-letter words are left out, because in Arabic most arrangements of three
// letters are words.
import { Rng } from '../../core/rng.ts';
import type { Difficulty } from '../../core/types.ts';
import { normalizeArabic, normalizeEnglish, stripDiacritics } from '../puzzles/arabic.ts';
import type { DictEntry } from '../puzzles/crossword.ts';
import { FURTHER_WORDS } from './anagram-words.ts';
import { identity, type LogicBase } from './common.ts';

export const ANAGRAM_VERSION = 'anagram@1.0.0';
export const ANAGRAM_ROUND = 6;
type Lang = 'ar' | 'en';
export interface AnagramWord {
  /** the letters in the order shown */
  letters: string;
  /** the word that was meant, in its letters */
  answer: string;
  /** the word as written in the dictionary */
  word: string;
  clue: string;
  category: string;
  /** the name of the category in the language of the puzzle */
  theme: string;
  /** every accepted word as it is spelled (Arabic with its hamza, English in capitals), the meant word first */
  accepted: string[];
}
export interface AnagramPuzzle extends LogicBase {
  kind: 'anagram';
  language: Lang;
  /** version of the word list */
  dictionary: string;
  words: AnagramWord[];
}
export const anagramLength = (level: Difficulty): [number, number] => (level === 5 ? [8, 12] : [level + 3, level + 3]);
/** Up to this level the clue is shown from the start. */
export const CLUE_LEVEL = 3;

export const lettersIn = (text: string, lang: Lang) => (lang === 'ar' ? normalizeArabic(text) : normalizeEnglish(text));
const sorted = (letters: string) => [...letters].sort().join('');
const spelled = (word: string, lang: Lang) =>
  lang === 'ar' ? stripDiacritics(word.normalize('NFC')).trim() : normalizeEnglish(word);

export type AnagramVerdict = 'right' | 'unlisted' | 'wrong';
/** Independent check of an answer: the letters must be the ones shown; then the word list decides. */
export function checkAnagram(w: Pick<AnagramWord, 'letters' | 'accepted'>, answer: string, lang: Lang): AnagramVerdict {
  const a = lettersIn(answer, lang);
  if (sorted(a) !== sorted(w.letters)) return 'wrong';
  return w.accepted.some((x) => lettersIn(x, lang) === a) ? 'right' : 'unlisted';
}

type Entry = Pick<DictEntry, 'id' | 'word' | 'clue' | 'category'> & { categoryAr?: string; categoryEn?: string };
/** Mixes the letters so that no accepted word stands there already; null when that is impossible. */
export function mixLetters(answer: string, accepted: readonly string[], lang: Lang, rng: Rng): string | null {
  const words = accepted.map((x) => lettersIn(x, lang));
  for (let t = 0; t < 50; t++) {
    const s = rng.shuffle([...answer]).join('');
    // at most half of the letters may stay in place, so that the word is not visible at once
    const same = [...s].filter((c, i) => c === answer[i]).length;
    if (!words.includes(s) && same * 2 <= answer.length) return s;
  }
  return null;
}
/** The given words and FURTHER_WORDS, each as it is spelled, by their letters in alphabetical order. */
export type WordIndex = ReadonlyMap<string, readonly string[]>;
export function wordIndex(words: readonly string[], lang: Lang): WordIndex {
  const index = new Map<string, Map<string, string>>();
  for (const w of [...words, ...FURTHER_WORDS[lang].split(/\s+/)]) {
    const letters = lettersIn(w, lang);
    const key = sorted(letters);
    if (!index.has(key)) index.set(key, new Map());
    const group = index.get(key)!;
    if (!group.has(letters)) group.set(letters, spelled(w, lang));
  }
  return new Map([...index].map(([key, group]) => [key, [...group.values()]]));
}
/** Every accepted word with the letters of `word`, that word first. */
export function acceptedFor(word: string, index: WordIndex, lang: Lang): string[] {
  const letters = lettersIn(word, lang);
  const others = (index.get(sorted(letters)) ?? []).filter((x) => lettersIn(x, lang) !== letters);
  return [spelled(word, lang), ...others];
}

export function generateAnagram(
  level: Difficulty,
  seed: string,
  lang: Lang,
  entries: readonly Entry[],
  dictionary: string,
): AnagramPuzzle | null {
  const rng = new Rng(`anagram|${lang}|${dictionary}|${level}|${seed}`);
  const [lo, hi] = anagramLength(level);
  const single = entries.filter((e) => !/[\s-]/.test(e.word.trim()));
  const index = wordIndex(
    single.map((e) => e.word),
    lang,
  );
  const pool = rng.shuffle(
    single
      .map((e) => ({ e, answer: lettersIn(e.word, lang) }))
      .filter((x) => x.answer.length >= lo && x.answer.length <= hi),
  );
  const words: AnagramWord[] = [];
  const used = new Set<string>();
  for (const { e, answer } of pool) {
    if (words.length === ANAGRAM_ROUND) break;
    // no two words of a round share their letters, and one theme gives at most three words
    if (used.has(sorted(answer)) || words.filter((w) => w.category === e.category).length >= 3) continue;
    const accepted = acceptedFor(e.word, index, lang);
    const letters = mixLetters(answer, accepted, lang, rng);
    if (!letters) continue;
    used.add(sorted(answer));
    words.push({
      letters,
      answer,
      word: e.word,
      clue: e.clue,
      category: e.category,
      theme: (lang === 'ar' ? e.categoryAr : e.categoryEn) ?? e.category,
      accepted,
    });
  }
  if (words.length < ANAGRAM_ROUND) return null;
  const body = `${lang}|${dictionary}|${words.map((w) => `${w.answer}:${w.letters}`).join(',')}`;
  return {
    kind: 'anagram',
    level,
    seed,
    generatorVersion: ANAGRAM_VERSION,
    ...identity('ANA', level, body),
    language: lang,
    dictionary,
    words,
  };
}
