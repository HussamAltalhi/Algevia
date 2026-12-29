// AUD-017: validates every published data file against its JSON Schema (app/frontend/schemas/*.schema.json) — the root
// and category manifests, all 220 chunks and their 51,000 records, the crossword dictionaries and their manifest, the
// difficulty levels — and checks that each chunk's header agrees with the manifest and with its records, and that no
// JSON file in the data folder escapes validation. Structure only: the mathematics is checked by the engines'
// verifiers, SymPy and verify_steps.py; counts, quotas and checksums by corpus-inventory.mjs.
// Usage: node scripts/validate-data.ts [--data <folder>]   (default public/data; exit 1 on any violation)
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { compactDictionary } from './build-app-dictionaries.ts';
import { fileURLToPath } from 'node:url';
import { Ajv2020, type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import { commonFiles, domainFiles } from '../src/learn/files.ts';
import type { LearnIndex } from '../src/learn/types.ts';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const SCHEMAS = resolve(HERE, '../schemas');
const NAMES = [
  'exercise',
  'chunk',
  'category-manifest',
  'root-manifest',
  'dictionary',
  'dictionary-manifest',
  'difficulty-levels',
] as const;
type SchemaName = (typeof NAMES)[number];

export interface DataReport {
  files: number;
  records: number;
  errors: string[];
}

type Validators = Record<SchemaName | 'chunkHeader', ValidateFunction>;
let compiled: Validators | undefined;
function validators(): Validators {
  if (compiled) return compiled;
  // strict: unknown keywords and formats are schema errors; strictRequired is off because the per-category if/then
  // branches require properties (rhs, crossFingerprint) that are declared at the top level, which is valid JSON Schema
  const ajv = new Ajv2020({ allErrors: false, strict: true, strictRequired: false, allowUnionTypes: true });
  const schemas = Object.fromEntries(
    NAMES.map((n) => [n, JSON.parse(readFileSync(join(SCHEMAS, `${n}.schema.json`), 'utf8'))]),
  );
  for (const n of NAMES) ajv.addSchema(schemas[n]);
  // a chunk's header on its own: its records are validated one by one, so that each violation names its record
  const header = structuredClone(schemas.chunk);
  header.$id = 'urn:algevia:chunk-header';
  header.properties.exercises = { type: 'array' };
  compiled = {
    ...Object.fromEntries(NAMES.map((n) => [n, ajv.getSchema(schemas[n].$id)!])),
    chunkHeader: ajv.compile(header),
  } as Validators;
  return compiled;
}

const describe = (e: ErrorObject) =>
  `${e.instancePath || '/'} ${e.message}${e.params && 'allowedValues' in e.params ? ` (${(e.params.allowedValues as unknown[]).join(', ')})` : ''}`;

/** Validate the data folder; every violation is one line naming the file (and the record id for chunk records). */
export function validateData(dataDir: string): DataReport {
  const v = validators();
  const errors: string[] = [];
  const visited = new Set<string>();
  let records = 0;
  const rel = (p: string) => relative(dataDir, p).split(sep).join('/');
  const read = (p: string): unknown => {
    visited.add(resolve(p));
    try {
      return JSON.parse(readFileSync(p, 'utf8'));
    } catch (e) {
      errors.push(`${rel(p)}: cannot be read as JSON (${(e as Error).message})`);
      return undefined;
    }
  };
  const check = (name: keyof Validators, p: string, doc: unknown): boolean => {
    if (doc === undefined) return false;
    if (v[name](doc)) return true;
    errors.push(
      `${rel(p)}: ${v[name].errors!.map(describe).join('; ')} [${name === 'chunkHeader' ? 'chunk' : name} schema]`,
    );
    return false;
  };

  // the baseline dataset 2.1.0 and, when published, the extension dataset 3.0.0 (Release C, D-65) and the Computer
  // Science dataset 1.0.0 (Release D, D-66), and the mathematics extension 3.1.0 (Algevia 3.1 Release J, D-72)
  const roots = [
    join(dataDir, 'manifest.json'),
    join(dataDir, 'mathematics-ext', 'manifest.json'),
    join(dataDir, 'mathematics-31', 'manifest.json'),
    join(dataDir, 'mathematics-32', 'manifest.json'), // mathematics extension 3.2.0 (Algevia 3.5 Release O, D-77)
    join(dataDir, 'cs', 'manifest.json'),
    join(dataDir, 'cs-11', 'manifest.json'), // Computer Science dataset 1.1.0 (Release K, D-73)
    join(dataDir, 'cs-12', 'manifest.json'), // Computer Science dataset 1.2.0 (Algevia 3.5 Release P, D-78)
  ].filter((p, i) => i === 0 || existsSync(p));
  for (const rootPath of roots) {
    const root = read(rootPath) as { categories?: { id: string; manifest: string }[] } | undefined;
    if (check('root-manifest', rootPath, root))
      for (const c of root!.categories!) {
        const manPath = join(dataDir, c.manifest);
        const man = read(manPath) as
          { categoryId: string; subcategories: string[]; files: { path: string; difficulty: number }[] } | undefined;
        if (!check('category-manifest', manPath, man)) continue;
        if (man!.categoryId !== c.id)
          errors.push(`${rel(manPath)}: categoryId ${man!.categoryId} but the root manifest lists it as ${c.id}`);
        const dir = join(manPath, '..');
        // R-006: the manifest lists exactly the subcategories its records use
        const used = new Map<string, { n: number; first: string }>();
        for (const f of man!.files) {
          const chunkPath = join(dir, f.path);
          const chunk = read(chunkPath) as
            { category: string; difficulty: number; exercises: Record<string, unknown>[] } | undefined;
          if (chunk === undefined) continue;
          // the header first, then the records one by one, so that a violation names its record
          if (!check('chunkHeader', chunkPath, chunk)) continue;
          const { exercises, ...header } = chunk;
          if (header.category !== c.id)
            errors.push(`${rel(chunkPath)}: chunk category ${header.category}, manifest ${c.id}`);
          if (header.difficulty !== f.difficulty)
            errors.push(`${rel(chunkPath)}: chunk difficulty ${header.difficulty}, manifest ${f.difficulty}`);
          exercises.forEach((e, i) => {
            records++;
            const where = `${rel(chunkPath)} #${i + 1} (${String(e?.id)})`;
            if (!v.exercise(e))
              errors.push(`${where}: ${v.exercise.errors!.map(describe).join('; ')} [exercise schema]`);
            else if (e.category !== header.category || e.difficulty !== header.difficulty)
              errors.push(
                `${where}: record ${String(e.category)} L${String(e.difficulty)} in a chunk of ${header.category} L${header.difficulty}`,
              );
            else {
              const s = used.get(e.subcategory as string);
              if (s) s.n++;
              else used.set(e.subcategory as string, { n: 1, first: `${String(e.id)} in ${f.path}` });
            }
          });
        }
        const listed = new Set(man!.subcategories);
        for (const [s, { n, first }] of used)
          if (!listed.has(s))
            errors.push(`${rel(manPath)}: subcategory ${s} is used by ${n} record(s) (first: ${first}) but not listed`);
        for (const s of listed)
          if (!used.has(s)) errors.push(`${rel(manPath)}: subcategory ${s} is listed but no record uses it`);
      }
  }

  const dictManPath = join(dataDir, 'dictionaries', 'manifest.json');
  const dictMan = read(dictManPath) as
    { dictionaries: { language: string; file: string; version: string }[] } | undefined;
  if (check('dictionary-manifest', dictManPath, dictMan))
    for (const d of dictMan!.dictionaries) {
      const p = join(dataDir, 'dictionaries', d.file);
      const doc = read(p) as { language: string } | undefined;
      if (check('dictionary', p, doc) && doc!.language !== d.language)
        errors.push(`${rel(p)}: language ${doc!.language}, manifest ${d.language}`);
      // the compact copy of the current version (D-88) must hold exactly the entries of the full file
      const app = join(dataDir, 'dictionaries', 'app', d.file);
      if (doc && existsSync(app) && read(app) !== undefined)
        if (compactDictionary(readFileSync(p, 'utf8'), d.version) !== readFileSync(app, 'utf8'))
          errors.push(`${rel(app)}: differs from ${d.file} (run scripts/build-app-dictionaries.ts)`);
    }
  const levelsPath = join(dataDir, 'difficulty-levels.json');
  check('difficulty-levels', levelsPath, read(levelsPath));

  // The Learning Center (D-83): its shape is checked in the source (schemas/learn) and `build-learn.ts --check` compares
  // the published files with that source; here every file must be listed in the index with its size and digest.
  const learnDir = join(dataDir, 'learn');
  if (existsSync(learnDir)) {
    const indexPath = join(learnDir, 'manifest.json');
    const x = read(indexPath) as LearnIndex | undefined;
    if (x && (x.format !== 'algevia-learn' || x.schemaVersion !== 1 || !Array.isArray(x.domains)))
      errors.push(`${rel(indexPath)}: not an index of the Learning Center (format, schemaVersion, domains)`);
    else if (x)
      for (const [file, stamp] of [...commonFiles(x), ...x.domains.flatMap(domainFiles)]) {
        const p = join(learnDir, file);
        if (!stamp || read(p) === undefined) continue;
        const buf = readFileSync(p);
        if (buf.length !== stamp.b || !createHash('sha256').update(buf).digest('hex').startsWith(stamp.h))
          errors.push(`${rel(p)}: size or digest differs from the index`);
      }
  }

  // a JSON file nobody lists (a stray chunk, a new data file) would be published without validation
  const walk = (d: string): string[] =>
    readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)],
    );
  for (const p of walk(dataDir))
    if (p.endsWith('.json') && !visited.has(resolve(p)))
      errors.push(`${rel(p)}: not listed by any manifest, so no schema validates it`);

  return { files: visited.size, records, errors };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const dataDir = resolve(args.includes('--data') ? args[args.indexOf('--data') + 1] : join(HERE, '../public/data'));
  const t0 = performance.now();
  const r = validateData(dataDir);
  for (const e of r.errors.slice(0, 50)) console.error(`FAIL ${e}`);
  if (r.errors.length > 50) console.error(`… and ${r.errors.length - 50} more`);
  console.log(
    `${r.errors.length ? 'FAILED' : 'PASSED'}: ${r.files} files, ${r.records} records, ${r.errors.length} violation(s), ${Math.round(performance.now() - t0)} ms`,
  );
  process.exit(r.errors.length ? 1 : 0);
}
