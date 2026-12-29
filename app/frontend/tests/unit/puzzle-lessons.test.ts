// Release Y (F01–F06, D-88): the puzzle tutorials state numbers that come from the engines (level tables, letter counts).
// They are compared here, so that a changed level cannot leave a wrong table behind. Also: what counts as the same puzzle.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../../src/core/types.ts';
import { ANAGRAM_ROUND, anagramLength, CLUE_LEVEL } from '../../src/engines/logic/anagram.ts';
import { arithCrossLevel } from '../../src/engines/logic/arithcross.ts';
import type { ChessPuzzle } from '../../src/engines/logic/chess.ts';
import { SENTENCES } from '../../src/engines/logic/cryptogram-texts.ts';
import { wordsOf } from '../../src/engines/logic/cryptogram.ts';
import { generateLogic, sameAs } from '../../src/engines/logic/index.ts';
import { mentalRange } from '../../src/engines/logic/mental.ts';

type Text = { en: string; ar: string };
type Block = { p?: Text; table?: { rows: (string | number | Text)[][] }; list?: Text[] };
const LEVELS: Difficulty[] = [1, 2, 3, 4, 5];
const theory = (kind: string): Block[] =>
  JSON.parse(readFileSync(`public/data/learn/dom-puzzles/les-puzzle-${kind}.json`, 'utf8')).theory.flatMap(
    (s: { body: Block[] }) => s.body,
  );
const tables = (kind: string) => theory(kind).flatMap((b) => (b.table ? [b.table.rows] : []));
const texts = (kind: string) =>
  theory(kind).flatMap((b) => [...(b.p ? [b.p.en] : []), ...(b.list ?? []).map((x) => x.en)]);
const numbers = (cell: string | number | Text) =>
  [...String(typeof cell === 'object' ? cell.en : cell).matchAll(/\d+/g)].map((m) => Number(m[0]));

describe('numbers in the puzzle tutorials', () => {
  it('arithmetic crossword: equations, operations and largest number of each level', () => {
    const sign = { '+': '+', '-': '−', '*': '×', '/': '÷' };
    expect(tables('arithcross')[0]).toEqual(
      LEVELS.map((l) => {
        const { eqs, ops, max } = arithCrossLevel(l);
        return [l, eqs, ops.map((x) => sign[x]).join(' '), max];
      }),
    );
  });
  it('mental arithmetic: the ranges of sums and products', () => {
    const shown = tables('mental')[0].map((r) => r.map(numbers));
    expect(shown).toEqual(LEVELS.map((l) => [[l], mentalRange(l, '+').flat(), mentalRange(l, '*').flat()]));
  });
  it('anagrams: letters per level, words per round, and from which level the clue is a hint', () => {
    expect(tables('anagram')[0].map((r) => r.map((c) => numbers(c)[0]))).toEqual(
      LEVELS.map((l) => [l, anagramLength(l)[0]]),
    );
    const all = texts('anagram').join('\n');
    expect(ANAGRAM_ROUND).toBe(6);
    expect(all).toContain('A round has six words.');
    expect(all).toContain(`Up to level $${CLUE_LEVEL}$ you see a clue. From level $${CLUE_LEVEL + 1}$`);
  });
  it('cryptograms: the most frequent letters of the sentences, and in how many sentences the first one is not on top', () => {
    const count = (words: string[]) => {
      const n = new Map<string, number>();
      for (const c of words.join('')) n.set(c, (n.get(c) ?? 0) + 1);
      return [...n].sort((a, b) => b[1] - a[1]);
    };
    const all = texts('cryptogram').join('\n');
    const of = (lang: 'en' | 'ar') => {
      const words = SENTENCES[lang].flat().map((s) => wordsOf(s, lang));
      const top = count(words.flat())
        .slice(0, 3)
        .map(([c]) => c);
      const other = words.filter((w) => {
        const n = count(w);
        return n[0][1] > (n.find(([c]) => c === top[0])?.[1] ?? 0);
      }).length;
      return { sentences: words.length, top, other };
    };
    const en = of('en');
    const ar = of('ar');
    expect(all).toContain(
      `In the $${en.sentences}$ English sentences of this puzzle \`${en.top[0]}\` is the most frequent letter, followed by \`${en.top[1]}\` and \`${en.top[2]}\`.`,
    );
    expect(all).toContain(
      `In the $${ar.sentences}$ Arabic ones it is \`${ar.top[0]}\`, followed by \`${ar.top[1]}\` and \`${ar.top[2]}\`.`,
    );
    expect(all).toContain(`In $${en.other}$ of the English sentences another letter is more frequent than \`E\``);
    expect(all).toContain(`in $${ar.other}$ of the Arabic ones another letter than \`ا\``);
  });
});

describe('the same puzzle in another form (workbook and daily pack never repeat it)', () => {
  const many = Array.from({ length: 400 }, (_, i) => `same-${i}`);
  it('a chess position, its mirror image and its colour-exchanged form are one puzzle', () => {
    const all = many.map((s) => generateLogic('chess', 2, s) as ChessPuzzle);
    expect(new Set(all.map(sameAs)).size).toBeLessThanOrEqual(60);
    expect(new Set(all.map((p) => p.fingerprint)).size).toBeGreaterThan(120);
    // forms with one key have the same pieces, whatever their colours
    const pieces = (p: ChessPuzzle) =>
      [
        ...p.fen
          .split(' ')[0]
          .toLowerCase()
          .replace(/[^a-z]/g, ''),
      ]
        .sort()
        .join('');
    const byKey = new Map<string, Set<string>>();
    for (const p of all) byKey.set(sameAs(p), (byKey.get(sameAs(p)) ?? new Set()).add(pieces(p)));
    for (const [key, forms] of byKey) expect([...forms], key).toHaveLength(1);
  });
  it('a sentence with another code is the same cryptogram; other puzzles go by their fingerprint', () => {
    const all = many.map((s) => generateLogic('cryptogram', 1, s, { language: 'ar' })!);
    expect(new Set(all.map(sameAs)).size).toBe(12);
    expect(new Set(all.map((p) => p.fingerprint)).size).toBeGreaterThan(300);
    const k = generateLogic('kakuro', 1, 'same')!;
    expect(sameAs(k)).toBe(k.fingerprint);
  });
});
