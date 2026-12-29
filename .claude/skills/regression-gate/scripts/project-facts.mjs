#!/usr/bin/env node
// The project's current numbers, read from the source, and a check that the texts Claude Code and the owner rely on
// state the same ones (D-81: hand-written counts in skills had gone stale). Read-only.
// Usage (repository root):
//   node .claude/skills/regression-gate/scripts/project-facts.mjs                 # print the facts
//   node .claude/skills/regression-gate/scripts/project-facts.mjs --check         # compare CLAUDE.md, README, skills
//   ... --check --files a.md,b.md                                                  # compare these files instead
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p) => readFileSync(p, 'utf8');
const json = (p) => JSON.parse(read(p));
const list = (file, name) => {
  const m = new RegExp(`export const ${name}\\b[^=]*= \\[([\\s\\S]*?)\\]`).exec(read(file));
  if (!m) throw new Error(`${name} not found in ${file}`);
  return [...m[1].replace(/\/\/.*$/gm, '').matchAll(/'([\w-]+)'/g)].map((x) => x[1]);
};
const SRC = 'app/frontend/src';
const DATA = 'app/frontend/public/data';
const roots = { '': 'math', 'mathematics-ext': 'math', 'mathematics-31': 'math', 'mathematics-32': 'math', cs: 'cs', 'cs-11': 'cs', 'cs-12': 'cs' };
const datasets = Object.entries(roots).map(([dir, domain]) => {
  const m = json(join(DATA, dir, 'manifest.json'));
  const n = m.categories.reduce((s, c) => s + json(join(DATA, c.manifest)).files.reduce((k, f) => k + (f.count ?? f.records), 0), 0);
  return { dataset: dir || 'mathematics', version: m.datasetVersion, domain, categories: m.categories.length, exercises: n };
});
const sum = (d, k) => datasets.filter((x) => !d || x.domain === d).reduce((s, x) => s + x[k], 0);
const puzzles = list(`${SRC}/learning/types.ts`, 'PUZZLE_KINDS');
const paper = list(`${SRC}/engines/logic/common.ts`, 'PRINTABLE_KINDS');
const facts = {
  appVersion: json('app/frontend/package.json').version,
  exercises: sum(null, 'exercises'),
  mathematics: sum('math', 'exercises'),
  mathematicsCategories: sum('math', 'categories'),
  computerScience: sum('cs', 'exercises'),
  computerScienceCategories: sum('cs', 'categories'),
  datasets,
  puzzleTypes: puzzles.length,
  // Sudoku, crosswords and word search are printed by workbook.ts itself, the others through PRINTABLE_KINDS
  printablePuzzleTypes: paper.length + 3,
  screenOnlyPuzzleTypes: puzzles.filter((k) => !paper.includes(k) && !['sudoku', 'crossword', 'wordsearch'].includes(k)),
  syncedItemKinds: list(`${SRC}/cloud/protocol.ts`, 'ITEM_KINDS'),
  syncedLearningKinds: list(`${SRC}/cloud/protocol.ts`, 'LEARNING_ITEM_KINDS'),
  routes: [...read(`${SRC}/ui/nav.ts`).matchAll(/\{ r: '([\w-]+)'/g)].length,
  skills: readdirSync('.claude/skills').filter((d) => existsSync(join('.claude/skills', d, 'SKILL.md'))),
};
const args = process.argv.slice(2);
if (!args.includes('--check')) {
  console.log(JSON.stringify(facts, null, 1));
  process.exit(0);
}

const errors = [];
// the browser and the Worker must know the same puzzle and item kinds (a push with an unknown one is refused whole)
const same = (a, b) => a.length === b.length && [...a].sort().every((x, i) => x === [...b].sort()[i]);
const worker = 'cloud/worker/src/entities.ts';
const activities = list(worker, 'PUZZLE_ACTIVITIES');
const logic = puzzles.filter((k) => !['sudoku', 'crossword', 'wordsearch'].includes(k));
if (!same(activities, logic)) errors.push(`puzzle kinds differ between the app and the Worker: ${logic.filter((k) => !activities.includes(k)).concat(activities.filter((k) => !logic.includes(k))).join(', ')}`);
if (!same(list(worker, 'ITEM_KINDS'), facts.syncedItemKinds)) errors.push('synchronised item kinds differ between the app and the Worker');
if (!same(list(worker, 'LEARNING_ITEM_KINDS'), facts.syncedLearningKinds)) errors.push('synchronised learning kinds differ between the app and the Worker');
// Home names the version it belongs to
if (!read(`${SRC}/ui/pages/Dashboard.tsx`).includes(`APP_VERSION = '${facts.appVersion}'`)) errors.push('APP_VERSION in Dashboard.tsx is not the version of package.json');

const int = (s) => Number(s.replace(/,/g, ''));
const totals = new Set([facts.exercises, facts.mathematics, facts.computerScience, ...datasets.map((d) => d.exercises)]);
const mathTotals = new Set([facts.mathematics, ...datasets.filter((d) => d.domain === 'math').map((d) => d.exercises)]);
const csTotals = new Set([facts.computerScience, ...datasets.filter((d) => d.domain === 'cs').map((d) => d.exercises)]);
const NUM = '(\\d{1,3}(?:,\\d{3})+)';
const RULES = [
  [new RegExp(`${NUM} (?:pre-verified |verified )?mathematics exercises`, 'g'), (v) => mathTotals.has(int(v)), 'mathematics exercises'],
  [new RegExp(`${NUM} (?:verified )?Computer Science exercises`, 'g'), (v) => csTotals.has(int(v)), 'Computer Science exercises'],
  [new RegExp(`${NUM} (?:verified |published )*exercises`, 'g'), (v) => totals.has(int(v)), 'exercises'],
  [/\b(\d+) puzzle types/g, (v) => int(v) === facts.puzzleTypes, 'puzzle types'],
  [/\ball (\d+) types/g, (v) => int(v) === facts.puzzleTypes, 'puzzle types'],
  [/\b(\d+) printable/g, (v) => int(v) === facts.printablePuzzleTypes, 'printable puzzle types'],
  [/\b(\d+) mathematics categories/g, (v) => int(v) === facts.mathematicsCategories, 'mathematics categories'],
  [/\b(\d+) Computer Science categories/g, (v) => int(v) === facts.computerScienceCategories, 'Computer Science categories'],
  [/[Aa]pp version (\d+\.\d+\.\d+)/g, (v) => v === facts.appVersion, 'app version'],
  [/\b(\d+) project skills/g, (v) => int(v) === facts.skills.length, 'project skills'],
  // a test count is stale after the next test: results belong in docs/PROGRESS.md, with their date
  [/\b(\d+)(?:\+)? (?:unit|property|integrity|E2E|end-to-end|cloud E2E|Worker)\b[^|.]{0,60}?tests\b/g, () => false, 'test count (record results in docs/PROGRESS.md instead)'],
  [/\b(\d+) tests\b/g, () => false, 'test count (record results in docs/PROGRESS.md instead)'],
  [/\b((?:the )?six logic[ -]puzzles?)/gi, () => false, 'outdated wording (see PRINTABLE_KINDS)'],
];
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const files = args.includes('--files') ? args[args.indexOf('--files') + 1].split(',') : ['CLAUDE.md', 'README.md', 'docs/SKILLS.md', ...walk('.claude/skills').filter((f) => f.endsWith('.md'))];
let compared = 0;
for (const f of files)
  read(f).split('\n').forEach((line, i) => {
    for (const [re, ok, what] of RULES)
      for (const m of line.matchAll(re)) {
        compared++;
        if (!ok(m[1])) errors.push(`${f.replace(/\\/g, '/')}:${i + 1}: "${m[0]}" — ${what}`);
      }
  });
for (const e of [...new Set(errors)]) console.log(`ERROR ${e}`);
console.log(errors.length ? `FAILED: ${new Set(errors).size} outdated statement(s)` : `PASSED: ${compared} statements in ${files.length} files agree with the source`);
process.exit(errors.length ? 1 : 0);
