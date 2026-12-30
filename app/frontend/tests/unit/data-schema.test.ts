// AUD-017: every published data file is validated against its JSON Schema (app/frontend/schemas). The published data
// must pass; a small copy of it, mutated one way at a time, must fail with a message naming the file and the record.
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { validateData } from '../../scripts/validate-data.ts';
import { ALL_CATEGORIES } from '../../src/engines/math/registry.ts';

const FRONT = resolve(import.meta.dirname, '../..');
const DATA = join(FRONT, 'public/data');
const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- test mutations reach anywhere

let base: string;
let n = 0;
/** A copy of the data folder holding one C01-A chunk and one C12 chunk (with their manifests) and the dictionaries. */
function smallTree(): string {
  const dir = join(base, `tree-${++n}`);
  mkdirSync(dir);
  const root = readJson(join(DATA, 'manifest.json'));
  root.categories = root.categories.filter((c: Json) => c.id === 'C01-A' || c.id === 'C12');
  for (const c of root.categories) {
    const man = readJson(join(DATA, c.manifest));
    man.files = man.files.slice(0, 1);
    const chunk = readJson(join(DATA, c.manifest, '..', man.files[0].path));
    man.subcategories = [...new Set(chunk.exercises.map((e: Json) => e.subcategory))]; // those of the kept chunk
    const catDir = join(dir, c.manifest, '..');
    mkdirSync(join(catDir, 'level-1'), { recursive: true });
    writeFileSync(join(dir, c.manifest), JSON.stringify(man));
    cpSync(join(DATA, c.manifest, '..', man.files[0].path), join(catDir, man.files[0].path));
  }
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(root));
  cpSync(join(DATA, 'dictionaries'), join(dir, 'dictionaries'), { recursive: true });
  cpSync(join(DATA, 'difficulty-levels.json'), join(dir, 'difficulty-levels.json'));
  return dir;
}
const C01_CHUNK = 'mathematics/determinants-2x2/level-1/part-001.json';
const C12_CHUNK = 'mathematics/gauss-seidel/level-1/part-001.json';
const C01_MANIFEST = 'mathematics/determinants-2x2/manifest.json';
function mutate(dir: string, file: string, edit: (doc: Json) => void) {
  const doc = readJson(join(dir, file));
  edit(doc);
  writeFileSync(join(dir, file), JSON.stringify(doc));
}

// A name may be corrected in the app while published files stay byte-identical; then the app records what they say (D-90)
it('the published names of the categories are those of the app, or the ones it records as published', () => {
  const roots = readdirSync(DATA, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !['mathematics', 'dictionaries', 'learn'].includes(e.name))
    .map((e) => join(DATA, e.name, 'manifest.json'));
  const published = [join(DATA, 'manifest.json'), ...roots].flatMap((f) => readJson(f).categories as Json[]);
  expect(published.map((c) => c.id).sort()).toEqual(ALL_CATEGORIES.map((c) => c.id).sort());
  for (const c of published) {
    const own = ALL_CATEGORIES.find((x) => x.id === c.id)!;
    expect([c.nameEn, c.nameAr], c.id).toEqual([own.nameEn, own.publishedAr ?? own.nameAr]);
  }
  expect(ALL_CATEGORIES.filter((c) => c.publishedAr).map((c) => c.id)).toEqual(['CS20']);
});

beforeAll(() => {
  base = mkdtempSync(join(tmpdir(), 'algevia-schema-'));
});
afterAll(() => rmSync(base, { recursive: true, force: true }));

describe('AUD-017 JSON Schema validation of the published data', () => {
  it('the published data passes: every manifest, chunk, record and dictionary', () => {
    const r = validateData(DATA);
    expect(r.errors).toEqual([]);
    expect(r.records).toBe(51000 + 10500 + 6000 + 32500 + 9000 + 7000 + 13000); // baseline + extensions 3.0.0, 3.1.0 (Release J), 3.2.0 (Release O) + computer science 1.0.0, 1.1.0 (Release K) and 1.2.0 (Release P)
    // baseline: root manifest, 15 category manifests, 220 chunks, dictionary manifest + 4 dictionaries (2.0 frozen and
    // 3.0, D-69), levels; extension: root, 6 category manifests, 55 chunks; computer science: root, 9 manifests, 45 chunks;
    // then 3.1.0, CS 1.1.0, 3.2.0 (Release O: root, 13 manifests, 130 chunks) and CS 1.2.0 (Release P: root, 13
    // manifests, 65 chunks)
    // the Learning Center (D-83): the index, a reference per domain and the lessons; their number grows with the content
    const learn = readdirSync(join(DATA, 'learn'), { recursive: true }).filter((f) => String(f).endsWith('.json'));
    expect(r.files).toBe(
      1 +
        15 +
        220 +
        1 +
        6 + // dictionaries: four full files and two compact copies (D-88)
        1 +
        (1 + 6 + 55) +
        (1 + 9 + 45) +
        (1 + 3 + 30) +
        (1 + 7 + 35) +
        (1 + 13 + 130) +
        (1 + 13 + 65) +
        learn.length,
    );
  });

  it('a small copy of it passes', () => {
    const r = validateData(smallTree());
    expect(r.errors).toEqual([]);
    expect(r.records).toBe(500);
  });

  const cases: [string, string, (d: Json) => void, RegExp][] = [
    [
      'a record carries the in-app import marker',
      C01_CHUNK,
      (d) => (d.exercises[3].provenance.importCheck = 'corpus'),
      /#4 \(C01-A-L1-000004\): \/provenance must NOT have additional properties/,
    ],
    [
      'a level outside 1–5',
      C01_CHUNK,
      (d) => (d.exercises[0].difficulty = 6),
      /#1 \(C01-A-L1-000001\): \/difficulty must be <= 5/,
    ],
    [
      'a non-integer answer',
      C01_CHUNK,
      (d) => (d.exercises[1].answer.value = { det: 2.5, singular: false }),
      /#2 .*\/answer\/value/,
    ],
    [
      'a worked-solution step kind without a label',
      C01_CHUNK,
      (d) => (d.exercises[0].solutionSteps[0].k = 'det2.magic'),
      /\/solutionSteps\/0\/k must be equal to one of the allowed values/,
    ],
    [
      'a failed verification claim',
      C01_CHUNK,
      (d) => (d.exercises[0].verification.passed = false),
      /\/verification\/passed must be equal to constant/,
    ],
    [
      'no worked solution',
      C01_CHUNK,
      (d) => (d.exercises[0].solutionSteps = []),
      /\/solutionSteps must NOT have fewer than 1 items/,
    ],
    [
      'a field the schema does not know',
      C01_CHUNK,
      (d) => (d.exercises[0].hint = 'x'),
      /must NOT have additional properties/,
    ],
    [
      'data of another category',
      C01_CHUNK,
      (d) => (d.exercises[0].data = { A: [[1]], b: [1], vars: ['x', 'y'] }),
      /#1 .*\/data/,
    ],
    [
      'a Gauss-Seidel exact answer that is not an integer',
      C12_CHUNK,
      (d) => (d.exercises[0].answer.value.exact.x = 1.5),
      /gauss-seidel.*#1 .*\/answer\/value\/exact\/x must be integer/,
    ],
    [
      'a record of another level in the chunk',
      C01_CHUNK,
      (d) => (d.exercises[0].difficulty = 2),
      /#1 \(C01-A-L1-000001\): record C01-A L2 in a chunk of C01-A L1/,
    ],
    [
      'a chunk header that disagrees with its manifest',
      C01_CHUNK,
      (d) => (d.difficulty = 3),
      /part-001\.json: chunk difficulty 3, manifest 1/,
    ],
    [
      'a manifest without the SymPy stamp',
      C01_MANIFEST,
      (d) => delete d.validation.sympy,
      /determinants-2x2\/manifest\.json: \/validation must have required property 'sympy'/,
    ],
    // R-006: a manifest lists exactly the subcategories its records use
    [
      'a record whose subcategory its manifest does not list',
      C01_CHUNK,
      (d) => (d.exercises[4].subcategory = 'invented_kind'),
      /determinants-2x2\/manifest\.json: subcategory invented_kind is used by 1 record\(s\) \(first: C01-A-L1-000005 in level-1\/part-001\.json\) but not listed/,
    ],
    [
      'a manifest that lists a subcategory no record uses',
      C01_MANIFEST,
      (d) => d.subcategories.push('never_used'),
      /determinants-2x2\/manifest\.json: subcategory never_used is listed but no record uses it/,
    ],
    [
      'a dictionary entry without a clue',
      'dictionaries/en.json',
      (d) => delete d.entries[0].clue,
      /dictionaries\/en\.json: \/entries\/0 must have required property 'clue'/,
    ],
  ];
  for (const [what, file, edit, message] of cases)
    it(`fails on ${what}`, () => {
      const dir = smallTree();
      mutate(dir, file, edit);
      const r = validateData(dir);
      expect(r.errors.length).toBeGreaterThan(0);
      expect(r.errors.join('\n')).toMatch(message);
    });

  it('fails on a JSON file that no manifest lists', () => {
    const dir = smallTree();
    cpSync(join(dir, C01_CHUNK), join(dir, 'mathematics/determinants-2x2/level-1/part-999.json'));
    expect(validateData(dir).errors).toEqual([
      'mathematics/determinants-2x2/level-1/part-999.json: not listed by any manifest, so no schema validates it',
    ]);
  });

  it('checks the files of the Learning Center against their index', () => {
    const dir = smallTree();
    cpSync(join(DATA, 'learn'), join(dir, 'learn'), { recursive: true });
    expect(validateData(dir).errors).toEqual([]);
    mutate(dir, 'learn/graph.json', (d) => (d.concepts as Json[]).pop());
    mutate(dir, 'learn/dom-cs/reference.json', (d) => (d.terms = []));
    writeFileSync(join(dir, 'learn/dom-cs/les-stray.json'), '{}');
    expect(validateData(dir).errors).toEqual([
      'learn/graph.json: size or digest differs from the index',
      'learn/dom-cs/reference.json: size or digest differs from the index',
      'learn/dom-cs/les-stray.json: not listed by any manifest, so no schema validates it',
    ]);
    mutate(dir, 'learn/manifest.json', (d) => (d.schemaVersion = 2));
    expect(validateData(dir).errors[0]).toMatch(/learn\/manifest\.json: not an index of the Learning Center/);
  });

  it('fails on a file that is not JSON', () => {
    const dir = smallTree();
    writeFileSync(join(dir, C12_CHUNK), '{ "exercises": [');
    expect(validateData(dir).errors.join('\n')).toMatch(
      /gauss-seidel\/level-1\/part-001\.json: cannot be read as JSON/,
    );
  });

  it('the schema knows exactly the worked-solution step kinds that have labels', () => {
    const schema = readJson(join(FRONT, 'schemas/exercise.schema.json'));
    const strings = readFileSync(join(FRONT, 'src/i18n/strings.ts'), 'utf8');
    const labelled = [...new Set([...strings.matchAll(/'step\.([A-Za-z0-9_.]+)':/g)].map((m) => m[1]))].sort();
    expect([...schema.$defs.step.properties.k.enum].sort()).toEqual(labelled);
  });
});
