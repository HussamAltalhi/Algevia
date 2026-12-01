import { readFileSync } from 'node:fs';
import { generateCrossword, isStructurallyValid, type DictEntry } from '../src/engines/puzzles/crossword.ts';
import type { Difficulty } from '../src/core/types.ts';
for (const lang of ['ar', 'en'] as const) {
  const entries: DictEntry[] = JSON.parse(readFileSync(`public/data/dictionaries/${lang}.json`, 'utf8')).entries;
  for (const L of [1, 2, 3, 4, 5] as Difficulty[]) {
    let ok = 0,
      words = 0,
      valid = 0;
    const t = Date.now();
    for (let i = 0; i < 5; i++) {
      const c = generateCrossword(entries, lang, L, 's' + i);
      if (c) {
        ok++;
        words += c.words.length;
        if (isStructurallyValid(c.validation)) valid++;
      }
    }
    console.log(
      lang,
      'L' + L,
      `${ok}/5 valid=${valid} avgWords=${ok ? (words / ok).toFixed(1) : '-'} ${Date.now() - t}ms`,
    );
  }
}
const entries: DictEntry[] = JSON.parse(readFileSync(`public/data/dictionaries/ar.json`, 'utf8')).entries;
const c = generateCrossword(entries, 'ar', 2, 'demo')!;
console.log(c.grid.map((r) => r.map((x) => x ?? '■').join(' ')).join('\n'));
console.log(c.across.slice(0, 4), c.validation);
