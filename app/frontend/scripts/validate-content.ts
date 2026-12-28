// Algevia 4.0 (D-81): validates the authored educational content — structure, identifiers, references, curriculum,
// prerequisite cycles, path order, terminology, Arabic/English parity, TeX, knowledge-check answers and the exercise types
// that count as evidence for a concept.
// Usage: node scripts/validate-content.ts [--source <folder>] [--coverage] [--compile <file.json>]
//   --source    content folder (default ../../data/source/learn)
//   --coverage  also list the exercise categories and puzzle types that no published lesson explains
//   --compile   write the content as one JSON file (input of scripts/verify/verify_lessons.py)
// Exit code 0 = valid (also when there is no content yet, which it says); 1 = at least one error.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { REPO_ROOT } from './evidence.ts';
import { checkEvidence, readExerciseTypes } from './learn/exercise-types.ts';
import { loadContent, validateContent } from './learn/model.ts';

const args = process.argv.slice(2);
const opt = (k: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined);
const dir = resolve(opt('--source') ?? join(REPO_ROOT, 'data/source/learn'));
const t0 = performance.now();
const { content, errors: structure } = loadContent(dir);
const report = validateContent(content);
// the exercise types that concepts name exist only for the app's own content, not for a trial folder
const evidence = opt('--source')
  ? []
  : checkEvidence(content.concepts, readExerciseTypes(join(REPO_ROOT, 'app/frontend/public/data')));
const errors = [...structure, ...report.errors, ...evidence];
for (const e of errors.slice(0, 60)) console.error(`FAIL ${e}`);
if (errors.length > 60) console.error(`… and ${errors.length - 60} more`);
if (args.includes('--coverage'))
  console.log(`Without a published lesson (${report.uncovered.length}): ${report.uncovered.join(', ') || 'none'}`);
const out = opt('--compile');
if (out && !errors.length) {
  mkdirSync(dirname(resolve(out)), { recursive: true });
  writeFileSync(resolve(out), JSON.stringify(content));
}
if (!content.lessons.length && !errors.length) console.log('No educational content yet: nothing to validate.');
console.log(
  Object.entries(report.counts)
    .map(([k, v]) => `${k} ${v}`)
    .join(', '),
);
console.log(
  `${errors.length ? 'FAILED' : 'PASSED'}: ${errors.length} problem(s), ${Math.round(performance.now() - t0)} ms`,
);
process.exit(errors.length ? 1 : 0);
