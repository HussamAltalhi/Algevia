// Algevia 4.0 Release T (D-83): publishes the validated educational content as static JSON under public/data/learn/:
//   manifest.json            the index: domains, subjects, topics, lesson titles, paths (part of the offline shell)
//   names.json               names of concepts, terms and formulas for the search
//   graph.json               the concept graph without texts, for the calculations on Home
//   <domain>/reference.json  concepts, terms, formulas and subject objectives
//   <domain>/<lesson>.json   one lesson
// and docs/CURRICULUM.md, the same structure for readers of the project.
// What only the checks need (given, claims, values) stays in the source. Deterministic: the same source gives the same
// bytes, so the check below proves that the published files belong to the source.
// An identifier that was published before never disappears: personal records name it, and so they need no migration.
// Usage: node scripts/build-learn.ts [--check]     --check writes nothing and fails when the published files differ
//        node scripts/build-learn.ts --drop <id,id>  for an identifier that never left this computer
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO_ROOT } from './evidence.ts';
import { checkEvidence, readExerciseTypes } from './learn/exercise-types.ts';
import { loadContent, validateContent } from './learn/model.ts';
import { identifiers, publish } from './learn/publish.ts';
import { curriculumRegister } from './learn/register.ts';

const args = process.argv.slice(2);
const opt = (k: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined);
const SOURCE = resolve(opt('--source') ?? join(REPO_ROOT, 'data/source/learn'));
const OUT = resolve(opt('--out') ?? fileURLToPath(new URL('../public/data/learn', import.meta.url)));

const { content, errors } = loadContent(SOURCE);
const types = readExerciseTypes(fileURLToPath(new URL('../public/data', import.meta.url)));
errors.push(...validateContent(content).errors, ...checkEvidence(content.concepts, types));
if (errors.length) {
  for (const e of errors.slice(0, 40)) console.error(`FAIL ${e}`);
  console.error(`FAILED: ${errors.length} problem(s) in the source; nothing was published`);
  process.exit(1);
}
const files = publish(content, types, (s) => createHash('sha256').update(s, 'utf8').digest('hex'));
const walk = (d: string, at = ''): string[] =>
  existsSync(join(d, at))
    ? readdirSync(join(d, at), { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(d, `${at}${e.name}/`) : [`${at}${e.name}`],
      )
    : [];
const present = walk(OUT);
const now = identifiers(files.values());
const dropped = opt('--drop')?.split(',') ?? [];
const gone = [...identifiers(present.map((f) => readFileSync(join(OUT, f), 'utf8')))].filter(
  (id) => !now.has(id) && !dropped.includes(id),
);
if (gone.length) {
  console.error(`FAILED: published before and missing now, so nothing was written: ${gone.slice(0, 20).join(', ')}`);
  process.exit(1);
}
const stale = present.filter((f) => !files.has(f));
const changed = [...files].filter(([f, s]) => !present.includes(f) || readFileSync(join(OUT, f), 'utf8') !== s);
// only for the real content: a trial with its own folders leaves the documents alone
const REGISTER = join(REPO_ROOT, 'docs/CURRICULUM.md');
const register = opt('--source') || opt('--out') ? null : curriculumRegister(content);
const registerBehind =
  register !== null && (!existsSync(REGISTER) || readFileSync(REGISTER, 'utf8').replaceAll('\r\n', '\n') !== register);
const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;
const bytes = [...files.values()].reduce((n, s) => n + Buffer.byteLength(s), 0);
const size = `${files.size} files, ${kb(bytes)}, index ${kb(Buffer.byteLength(files.get('manifest.json')!))}`;
if (args.includes('--check')) {
  for (const [f] of changed.slice(0, 20)) console.error(`FAIL ${f} differs from the source`);
  for (const f of stale.slice(0, 20)) console.error(`FAIL ${f} is published but not in the source`);
  if (registerBehind) console.error('FAIL docs/CURRICULUM.md differs from the source');
  const ok = !changed.length && !stale.length && !registerBehind;
  console.log(`${ok ? 'PASSED' : 'FAILED: run node scripts/build-learn.ts'}: ${size}`);
  process.exit(ok ? 0 : 1);
}
for (const [f, s] of changed) {
  mkdirSync(dirname(join(OUT, f)), { recursive: true });
  writeFileSync(join(OUT, f), s);
}
for (const f of stale) rmSync(join(OUT, f));
if (register !== null && registerBehind) writeFileSync(REGISTER, register);
console.log(`Published ${size}; ${changed.length} written, ${stale.length} removed`);
