// Algevia 4.0 Release Y (D-88): the compact copies of the current crossword dictionaries that the app loads and keeps
// for offline use (public/data/dictionaries/app/). The full files stay published and unchanged: they are the record of
// every entry with its source, licence and review status, which the app itself never reads. Deterministic.
// Usage: node scripts/build-app-dictionaries.ts [--check]   (after scripts/data/build_dictionaries.py)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { DictEntry } from '../src/engines/puzzles/crossword.ts';

const DIR = fileURLToPath(new URL('../public/data/dictionaries/', import.meta.url));
type Full = DictEntry & { categoryAr: string; categoryEn: string };

/** The compact text of a full dictionary file: one row per entry, category labels once. */
export function compactDictionary(text: string, version: string): string {
  const d = JSON.parse(text) as { language: string; entries: Full[] };
  const categories: Record<string, [string, string]> = {};
  const rows = d.entries.map((e) => {
    categories[e.category] ??= [e.categoryAr, e.categoryEn];
    const row: (string | number)[] = [e.id, e.word, e.clue, e.category, e.difficulty];
    return e.normalized === e.word ? row : [...row, e.normalized];
  });
  return `{"language":"${d.language}","version":"${version}","categories":${JSON.stringify(categories)},"entries":[\n${rows
    .map((r) => JSON.stringify(r))
    .join(',\n')}\n]}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  let failed = false;
  mkdirSync(`${DIR}app`, { recursive: true });
  for (const f of ['ar-3.json', 'en-3.json']) {
    const text = compactDictionary(readFileSync(DIR + f, 'utf8'), '3.0');
    if (check) {
      const same = readFileSync(`${DIR}app/${f}`, 'utf8') === text;
      failed ||= !same;
      console.log(`${same ? 'same' : 'DIFFERENT'}  app/${f}`);
    } else {
      writeFileSync(`${DIR}app/${f}`, text);
      console.log(`wrote app/${f} (${Math.round(Buffer.byteLength(text) / 1024)} KB)`);
    }
  }
  process.exit(failed ? 1 : 0);
}
