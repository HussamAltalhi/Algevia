// Algevia 4.0 Release T (D-83): publishes the validated educational content as static JSON under public/data/learn/:
//   manifest.json            the index: domains, subjects, topics, lesson titles, paths (part of the offline shell)
//   names.json               names of concepts, terms and formulas for the search
//   graph.json               the concept graph without texts, for the calculations on Home
//   <domain>/reference.json  concepts, terms, formulas and subject objectives
//   <domain>/<lesson>.json   one lesson
// What only the checks need (given, claims, values) stays in the source. Deterministic: the same source gives the same
// bytes, so the check below proves that the published files belong to the source.
// Usage: node scripts/build-learn.ts [--check]     --check writes nothing and fails when the published files differ
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO_ROOT } from './evidence.ts';
import { checkEvidence, readExerciseTypes } from './learn/exercise-types.ts';
import { loadContent, validateContent } from './learn/model.ts';
import { publish } from './learn/publish.ts';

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
const stale = present.filter((f) => !files.has(f));
const changed = [...files].filter(([f, s]) => !present.includes(f) || readFileSync(join(OUT, f), 'utf8') !== s);
const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;
const bytes = [...files.values()].reduce((n, s) => n + Buffer.byteLength(s), 0);
const size = `${files.size} files, ${kb(bytes)}, index ${kb(Buffer.byteLength(files.get('manifest.json')!))}`;
if (args.includes('--check')) {
  for (const [f] of changed.slice(0, 20)) console.error(`FAIL ${f} differs from the source`);
  for (const f of stale.slice(0, 20)) console.error(`FAIL ${f} is published but not in the source`);
  const ok = !changed.length && !stale.length;
  console.log(`${ok ? 'PASSED' : 'FAILED: run node scripts/build-learn.ts'}: ${size}`);
  process.exit(ok ? 0 : 1);
}
for (const [f, s] of changed) {
  mkdirSync(dirname(join(OUT, f)), { recursive: true });
  writeFileSync(join(OUT, f), s);
}
for (const f of stale) rmSync(join(OUT, f));
console.log(`Published ${size}; ${changed.length} written, ${stale.length} removed`);
