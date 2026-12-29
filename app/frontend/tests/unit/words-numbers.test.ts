// Release Y (F03–F06, D-88): cryptograms, anagrams, arithmetic crosswords and mental arithmetic. Every generated puzzle
// passes its rule check; uniqueness is counted by a second procedure where the rules promise it; mutations are refused.
import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../../src/core/types.ts';
import {
  acceptedFor,
  wordIndex,
  ANAGRAM_ROUND,
  anagramLength,
  checkAnagram,
  lettersIn,
  type AnagramPuzzle,
} from '../../src/engines/logic/anagram.ts';
import {
  arithCrossLevel,
  calc,
  checkArithCross,
  numberCells,
  solveArithCross,
  type ArithCrossPuzzle,
} from '../../src/engines/logic/arithcross.ts';
import { COMMON_WORDS, SENTENCES } from '../../src/engines/logic/cryptogram-texts.ts';
import {
  ALPHABET,
  checkCryptogram,
  encodeText,
  lexicon,
  readings,
  wordsOf,
  type CryptogramPuzzle,
} from '../../src/engines/logic/cryptogram.ts';
import {
  answerOf,
  checkMental,
  DEFAULT_MENTAL,
  generateMental,
  MENTAL_COUNTS,
  MENTAL_OPS,
  mentalRange,
  mentalText,
  parseMental,
} from '../../src/engines/logic/mental.ts';
import { generateLogic } from '../../src/engines/logic/index.ts';
import { dictionaryFile, make } from './support/logic-context.ts';

const LEVELS: Difficulty[] = [1, 2, 3, 4, 5];
const LANGS = ['ar', 'en'] as const;
const seeds = (n: number, name = 't') => Array.from({ length: n }, (_, i) => `${name}${i}`);

describe('cryptograms (F03)', () => {
  it('60 different sentences per language, 12 per level, longer at higher levels', () => {
    for (const lang of LANGS) {
      const all = SENTENCES[lang].flat();
      expect(SENTENCES[lang].map((x) => x.length)).toEqual([12, 12, 12, 12, 12]);
      expect(new Set(all).size).toBe(60);
      // every word of the sentences is in the list that decides about second readings
      const words = new Set([...lexicon(lang).values()].flat());
      for (const s of all) for (const w of wordsOf(s, lang)) expect(words.has(w), `${s}: ${w}`).toBe(true);
    }
  });
  it('every frequent word is in that list, also those at the ends of its lines (they were glued together)', () => {
    const listed = { ar: [] as string[], en: [] as string[] };
    for (const lang of LANGS) {
      listed[lang] = COMMON_WORDS[lang].match(/\S+/g)!.map((w) => wordsOf(w, lang).join(''));
      expect(listed[lang].length).toBeGreaterThan(600);
      const words = new Set([...lexicon(lang).values()].flat());
      expect(listed[lang].filter((w) => !words.has(w))).toEqual([]);
    }
    // "good questions" could also be read as "food questions", and two Arabic sentences had a second verb or noun
    for (const [level, seed, lang] of [
      [1, 'z33', 'en'],
      [2, 'z285', 'ar'],
      [4, 'z100', 'ar'],
    ] as const) {
      const p = make('cryptogram', level, seed, lang) as CryptogramPuzzle;
      expect(readings(p, 2, listed[lang]), p.text).toEqual([p.solution]);
    }
  });
  it.each(LANGS)('%s: the letters given leave one reading, no letter stands for itself (50 seeds a level)', (lang) => {
    for (const level of LEVELS)
      for (const seed of seeds(50)) {
        const p = make('cryptogram', level, seed, lang) as CryptogramPuzzle;
        expect(checkCryptogram(p, p.solution), p.id).toBe(true);
        expect(readings(p, 2), p.id).toEqual([p.solution]);
        p.cipher.forEach((c, id) => expect(c).not.toBe(p.solution[id] - 1));
        expect(new Set(p.cipher).size).toBe(p.cipher.length);
        expect(p.givens.some((g) => !g)).toBe(true);
      }
  });
  it('one letter changed, two letters exchanged or a given changed is refused', () => {
    for (const lang of LANGS) {
      const p = make('cryptogram', 3, 'mutate', lang) as CryptogramPuzzle;
      const free = p.givens.flatMap((g, i) => (g ? [] : [i]));
      const given = p.givens.findIndex((g) => g > 0);
      const change = (f: (v: number[]) => void) => {
        const v = p.solution.slice();
        f(v);
        return checkCryptogram(p, v);
      };
      const unused = [...ALPHABET[lang]].findIndex((_, k) => !p.solution.includes(k + 1)) + 1;
      expect(change((v) => (v[free[0]] = unused))).toBe(false);
      expect(change((v) => ([v[free[0]], v[free[1]]] = [v[free[1]], v[free[0]]]))).toBe(false);
      expect(change((v) => (v[given] = unused))).toBe(false);
      expect(change((v) => (v[free[0]] = 0))).toBe(false);
    }
  });
  it('Arabic letters are compared after normalisation: forms of alef, ta marbuta and marks do not matter', () => {
    expect(wordsOf('الأُسْرَةُ إلى آخِرِها', 'ar')).toEqual(wordsOf('الاسرة الى اخرها', 'ar'));
    expect(wordsOf('Don’t stop, now!', 'en')).toEqual(['DONT', 'STOP', 'NOW']);
    expect(wordsOf('123 – !', 'en')).toEqual([]);
  });
  it('a text with two readings gets more letters until one is left (also a text of one’s own)', () => {
    // without any given letter "the cat" could be many words; the generator must add letters by itself
    const p = encodeText('the cat', 'en', 5, 'own', 0);
    expect(p.givens.filter(Boolean).length).toBeGreaterThan(0);
    expect(readings(p, 2)).toEqual([p.solution]);
  });
});

describe('anagrams (F04)', () => {
  it.each(LANGS)('%s: letters of the word, never the word itself, clue without the word (30 seeds a level)', (lang) => {
    for (const level of LEVELS)
      for (const seed of seeds(30)) {
        const p = make('anagram', level, seed, lang) as AnagramPuzzle;
        expect(p.words.length).toBe(ANAGRAM_ROUND);
        const [lo, hi] = anagramLength(level);
        for (const w of p.words) {
          expect(w.answer.length).toBeGreaterThanOrEqual(lo);
          expect(w.answer.length).toBeLessThanOrEqual(hi);
          expect([...w.letters].sort()).toEqual([...w.answer].sort());
          expect(w.accepted).not.toContain(w.letters);
          for (const a of w.accepted) expect(checkAnagram(w, a, lang)).toBe('right');
          expect(w.accepted.map((a) => lettersIn(a, lang))).not.toContain(w.letters);
          expect(checkAnagram(w, w.word, lang)).toBe('right'); // as written in the dictionary, with its marks
        }
      }
  });
  it('every other word of the list with the same letters is accepted', () => {
    // counted by a second way: letters of all words compared pairwise
    for (const lang of LANGS) {
      const listed = dictionaryFile(lang)
        .entries.filter((e) => !/[\s-]/.test(e.word.trim()))
        .map((e) => e.word);
      const all = listed.map((w) => lettersIn(w, lang));
      const index = wordIndex(listed, lang);
      const key = (s: string) => [...s].sort().join('');
      const groups = new Map<string, Set<string>>();
      for (const w of all) groups.set(key(w), (groups.get(key(w)) ?? new Set()).add(w));
      let pairs = 0;
      for (const g of groups.values()) {
        if (g.size < 2) continue;
        for (const w of g) {
          pairs++;
          const accepted = acceptedFor(w, index, lang).map((x) => lettersIn(x, lang));
          expect(new Set(accepted).size, w).toBe(accepted.length);
          for (const other of g) expect(accepted, `${w} ${other}`).toContain(other);
        }
      }
      expect(pairs).toBeGreaterThan(0);
    }
  });
  it('LISTEN and SILENT are both right; the right letters without a listed word are "unlisted"; others are wrong', () => {
    const w = { letters: 'TINSEL', accepted: acceptedFor('LISTEN', wordIndex(['LISTEN', 'SILENT'], 'en'), 'en') };
    expect(checkAnagram(w, 'silent', 'en')).toBe('right');
    expect(checkAnagram(w, 'Listen', 'en')).toBe('right');
    expect(checkAnagram(w, 'NILEST', 'en')).toBe('unlisted');
    expect(checkAnagram(w, 'LISTENS', 'en')).toBe('wrong');
    expect(checkAnagram(w, 'LISTED', 'en')).toBe('wrong');
    expect(checkAnagram(w, '', 'en')).toBe('wrong');
  });
  it('accepted Arabic words are shown as they are spelled, with their hamza and without vowel marks', () => {
    const index = wordIndex(['أَحمر', 'خيار'], 'ar');
    expect(acceptedFor('أَحمر', index, 'ar')).toEqual(['أحمر']);
    // أخير is one of the further words; the typed form of the hamza does not matter
    const w = { letters: 'رايخ', accepted: acceptedFor('خيار', index, 'ar') };
    expect(w.accepted).toEqual(['خيار', 'أخير']);
    for (const typed of ['أخير', 'اخير', 'إخير']) expect(checkAnagram(w, typed, 'ar'), typed).toBe('right');
    // no accepted word of any round is spelled with a bare alef where the word list has a hamza
    const known = new Set(
      dictionaryFile('ar').entries.map((e) =>
        e.word
          .normalize('NFC')
          .replace(/[\u064b-\u0652\u0640]/g, '')
          .trim(),
      ),
    );
    const bare = new Set([...known].filter((x) => /[أإآ]/.test(x)).map((x) => lettersIn(x, 'ar')));
    for (const level of LEVELS)
      for (const seed of seeds(20))
        for (const x of (make('anagram', level, seed, 'ar') as AnagramPuzzle).words)
          for (const a of x.accepted) expect(bare.has(a) && !known.has(a), a).toBe(false);
  });
  it('without the word list there is no puzzle', () => {
    expect(generateLogic('anagram', 2, 'x', { language: 'en' })).toBeNull();
  });
});

/** Every way of putting the bank into the empty cells, without any of the solver's ideas. */
function bruteForce(p: ArithCrossPuzzle): number {
  const cells = [...new Set(p.eqs.flatMap((e) => numberCells(e, p.cols)))].filter((i) => !p.givens[i]);
  const vals = p.givens.slice();
  const left = p.bank.slice();
  let n = 0;
  const rec = (k: number) => {
    if (k === cells.length) {
      if (checkArithCross(p, vals)) n++;
      return;
    }
    for (let j = 0; j < left.length; j++) {
      if (j && left[j] === left[j - 1]) continue; // equal numbers give the same board
      const [v] = left.splice(j, 1);
      vals[cells[k]] = v;
      rec(k + 1);
      vals[cells[k]] = 0;
      left.splice(j, 0, v);
    }
  };
  rec(0);
  return n;
}
describe('arithmetic crosswords (F05)', () => {
  it('the board is connected, every equation is true and crossings agree; exactly one solution (50 seeds a level)', () => {
    for (const level of LEVELS)
      for (const seed of seeds(50)) {
        const p = make('arithcross', level, seed) as ArithCrossPuzzle;
        expect(p.eqs.length).toBe(arithCrossLevel(level).eqs);
        expect(checkArithCross(p, p.solution), p.id).toBe(true);
        for (const e of p.eqs) {
          const [a, b, c] = numberCells(e, p.cols).map((i) => p.solution[i]);
          expect(calc(a, e.op, b), p.id).toBe(c);
          expect(Math.max(a, b, c)).toBeLessThanOrEqual(arithCrossLevel(level).max);
        }
        const joined = new Set(numberCells(p.eqs[0], p.cols));
        for (let k = 0; k < p.eqs.length; k++)
          for (const e of p.eqs) {
            const cells = numberCells(e, p.cols);
            if (cells.some((i) => joined.has(i))) cells.forEach((i) => joined.add(i));
          }
        expect(joined.size, p.id).toBe(new Set(p.eqs.flatMap((e) => numberCells(e, p.cols))).size);
        const r = solveArithCross(p, 2);
        expect(r.count, p.id).toBe(1);
        expect(r.solutions[0]).toEqual(p.solution);
      }
  });
  it('levels 1 and 2: trying every arrangement of the numbers finds exactly one solution', () => {
    for (const level of [1, 2] as const)
      for (const seed of seeds(12, 'bf')) {
        const p = make('arithcross', level, seed) as ArithCrossPuzzle;
        if (p.bank.length <= 8) expect(bruteForce(p), p.id).toBe(1);
      }
  });
  it('one number changed, two exchanged or a number used twice is refused; a missing given is noticed', () => {
    const p = make('arithcross', 3, 'mutate') as ArithCrossPuzzle;
    const open = p.solution.flatMap((v, i) => (v && !p.givens[i] ? [i] : []));
    const other = open.find((i) => p.solution[i] !== p.solution[open[0]])!;
    const v = p.solution.slice();
    v[open[0]]++;
    expect(checkArithCross(p, v)).toBe(false);
    const w = p.solution.slice();
    [w[open[0]], w[other]] = [w[other], w[open[0]]];
    expect(checkArithCross(p, w)).toBe(false);
    // with every number to be filled the solver finds more than one solution, or gives up and says so
    const empty = { ...p, givens: p.givens.map(() => 0), bank: p.solution.filter(Boolean).sort((a, b) => a - b) };
    expect(solveArithCross(empty, 2).count).not.toBe(1);
  });
});

describe('mental arithmetic (F06)', () => {
  it('every round: whole answers inside the range, no question twice, the operations share the round', () => {
    for (const level of LEVELS)
      for (const seed of seeds(20))
        for (const count of MENTAL_COUNTS) {
          const p = generateMental(level, seed, { ...DEFAULT_MENTAL, count })!;
          expect(p.questions.length).toBe(count);
          expect(checkMental(p)).toBe(true);
          for (const op of MENTAL_OPS) {
            const n = p.questions.filter((q) => q.op === op).length;
            expect(Math.abs(n - count / 4)).toBeLessThanOrEqual(1);
          }
          for (const q of p.questions) {
            const [[lo, hi], [lo2, hi2]] = mentalRange(level, q.op);
            // read back from the printed question: divisor and quotient, number taken away and difference
            const x = q.op === '+' || q.op === '*' ? q.a : q.b;
            const y = q.op === '+' || q.op === '*' ? q.b : answerOf(q)!;
            const inside = (u: number, v: number) => u >= lo && u <= hi && v >= lo2 && v <= hi2;
            expect(inside(x, y) || ('+*'.includes(q.op) && inside(y, x)), `${q.a}${q.op}${q.b}`).toBe(true);
          }
        }
  });
  it('every choice of operations and number of questions can be generated at every level', () => {
    for (const level of LEVELS)
      for (let m = 1; m < 16; m++)
        for (const count of MENTAL_COUNTS) {
          const ops = MENTAL_OPS.filter((_, i) => m & (1 << i));
          const p = generateMental(level, 'all', { ops, count, limit: 0 });
          expect(p, `L${level} ${ops.join('')} ${count}`).not.toBeNull();
          expect(new Set(p!.questions.map((q) => q.op))).toEqual(new Set(ops));
        }
  });
  it('the time limit does not change the questions; the options read back from the address', () => {
    const a = generateMental(2, 'same', { ...DEFAULT_MENTAL, limit: 0 })!;
    const b = generateMental(2, 'same', { ...DEFAULT_MENTAL, limit: 3 })!;
    expect(b.fingerprint).toBe(a.fingerprint);
    for (const o of [DEFAULT_MENTAL, { ops: ['*' as const], count: 30, limit: 5 }])
      expect(parseMental(mentalText(o))).toEqual(o);
    for (const bad of [null, '', 'xyz', 'a-7-9', 'asmd-20-0; drop'])
      expect(parseMental(bad)).toMatchObject({ limit: 0, count: 20 });
  });
  it('answers are exact: no answer for an inexact division, a negative difference or a division by zero', () => {
    expect(answerOf({ a: 7, op: '/', b: 2 })).toBeNull();
    expect(answerOf({ a: 7, op: '/', b: 0 })).toBeNull();
    expect(answerOf({ a: 3, op: '-', b: 5 })).toBeNull();
    expect(answerOf({ a: 84, op: '/', b: 7 })).toBe(12);
  });
});
