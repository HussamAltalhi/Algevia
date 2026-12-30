// Algevia 3.0 Release C (D-65): build the extension dataset (EXT_DATASET, 3.0.0) as chunked JSON + manifests under
// public/data/mathematics-ext/. It never reads or writes dataset 2.1.0 (public/data/manifest.json and
// public/data/mathematics/ stay byte-identical). Deterministic: seed "corpus-ext|<cat>|L<n>"; only records whose
// independent TypeScript verification passed are written; duplicates (by fingerprint) are never written.
// After building: python -I scripts/verify/verify_corpus_sympy.py --root mathematics-ext/manifest.json --stamp
//                 python -I scripts/verify/verify_steps.py --root mathematics-ext/manifest.json
// Usage: node scripts/build-ext.ts [--only C15,C16] [--out public/data]
// Release D (D-66): `--dataset cs` builds the Computer Science dataset (CS_DATASET, 1.0.0) under public/data/cs/ the
// same way (seed "corpus-cs|<cat>|L<n>", root kind "domain"); verify it with --root cs/manifest.json.
// Algevia 3.1 Release J (D-72): `--dataset m31` builds the second mathematics extension (M31_DATASET, 3.1.0) under
// public/data/mathematics-31/ (seed "corpus-31|<cat>|L<n>"); verify it with --root mathematics-31/manifest.json.
// Datasets 2.1.0 and 3.0.0 are never read or written by it.
// Algevia 3.5 Release O (D-77): `--dataset m32` builds the third mathematics extension (M32_DATASET, 3.2.0) under
// public/data/mathematics-32/ (seed "corpus-32|<cat>|L<n>"); verify it with --root mathematics-32/manifest.json.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  CS_CATEGORIES,
  CS11_CATEGORIES,
  CS11_DATASET,
  CS12_CATEGORIES,
  CS12_DATASET,
  CS_DATASET,
  EXT_CATEGORIES,
  EXT_DATASET,
  M31_CATEGORIES,
  M31_DATASET,
  M32_CATEGORIES,
  M32_DATASET,
  exerciseId,
  generateBatch,
  levelQuotas,
} from '../src/engines/math/registry.ts';
import type { Difficulty, Exercise } from '../src/core/types.ts';
import { SCHEMA_VERSION } from '../src/core/types.ts';
import { outputPath, refreshingEvidence, shown } from './evidence.ts';

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
const OUT = resolve(
  import.meta.dirname,
  '..',
  args.includes('--out') ? args[args.indexOf('--out') + 1] : 'public/data',
);
const WHICH = args.includes('--dataset') ? args[args.indexOf('--dataset') + 1] : 'ext';
if (!['ext', 'cs', 'm31', 'm32', 'cs11', 'cs12'].includes(WHICH))
  throw new Error(`--dataset ${WHICH}: expected ext, cs, m31, m32, cs11 or cs12`);
const CS12 = WHICH === 'cs12';
const CS11 = WHICH === 'cs11';
const CS = WHICH === 'cs' || CS11 || CS12;
const M31 = WHICH === 'm31';
const M32 = WHICH === 'm32';
const DATASET = CS12
  ? CS12_DATASET
  : CS11
    ? CS11_DATASET
    : CS
      ? CS_DATASET
      : M32
        ? M32_DATASET
        : M31
          ? M31_DATASET
          : EXT_DATASET;
const CATS = CS12
  ? CS12_CATEGORIES
  : CS11
    ? CS11_CATEGORIES
    : CS
      ? CS_CATEGORIES
      : M32
        ? M32_CATEGORIES
        : M31
          ? M31_CATEGORIES
          : EXT_CATEGORIES;
const SEED = CS12
  ? 'corpus-cs-12'
  : CS11
    ? 'corpus-cs-11'
    : CS
      ? 'corpus-cs'
      : M32
        ? 'corpus-32'
        : M31
          ? 'corpus-31'
          : 'corpus-ext';
const LOG = CS12
  ? 'cs12-build-log'
  : CS11
    ? 'cs11-build-log'
    : CS
      ? 'cs-build-log'
      : M32
        ? 'm32-build-log'
        : M31
          ? 'm31-build-log'
          : 'ext-build-log';
const CHUNK = 250;
const created = new Date().toISOString();
const sha256 = (b: Buffer) => createHash('sha256').update(b).digest('hex');

interface CategoryEntry {
  id: string;
  slug: string;
  nameEn: string;
  nameAr: string;
  target: number;
  count: number;
  manifest: string;
  bytes: number;
}

function main() {
  const t0 = Date.now();
  const extDir = join(OUT, DATASET.dir);
  const rootPath = join(OUT, DATASET.root);
  // with --only, keep the other categories' entries of an existing extension root manifest
  const previous: CategoryEntry[] =
    only && existsSync(rootPath)
      ? (JSON.parse(readFileSync(rootPath, 'utf8')) as { categories: CategoryEntry[] }).categories
      : [];
  const entries = new Map(previous.map((c) => [c.id, c]));
  const seen = new Set<string>();
  const summary: Record<string, unknown>[] = [];
  for (const info of CATS) {
    if (only && !only.includes(info.id)) continue;
    const catDir = join(extDir, info.slug);
    if (existsSync(catDir)) rmSync(catDir, { recursive: true });
    const quotas = levelQuotas(info);
    const files: Record<string, unknown>[] = [];
    const levels: Record<string, unknown>[] = [];
    const subcategories = new Set<string>();
    let total = 0;
    let bytes = 0;
    for (let L = 1 as Difficulty; L <= 5; L = (L + 1) as Difficulty) {
      const quota = quotas[L - 1];
      const r = generateBatch({
        categoryId: info.id,
        difficulty: L,
        quantity: quota,
        seed: `${SEED}|${info.id}|L${L}`,
        avoid: seen,
        maxAttemptsPerItem: 60,
      });
      const items: Exercise[] = r.exercises.map((ex, i) => ({ ...ex, id: exerciseId(info.id, L, i + 1) }));
      items.forEach((ex) => seen.add(ex.fingerprint));
      if (r.exhausted) throw new Error(`${info.id} L${L}: only ${items.length}/${quota} distinct verified exercises`);
      const lvDir = join(catDir, `level-${L}`);
      mkdirSync(lvDir, { recursive: true });
      for (let p = 0; p * CHUNK < items.length; p++) {
        const part = items.slice(p * CHUNK, (p + 1) * CHUNK);
        const name = `part-${String(p + 1).padStart(3, '0')}.json`;
        const buf = Buffer.from(
          JSON.stringify({
            schemaVersion: SCHEMA_VERSION,
            category: info.id,
            difficulty: L,
            part: p + 1,
            exercises: part,
          }),
        );
        writeFileSync(join(lvDir, name), buf);
        bytes += buf.length;
        files.push({
          path: `level-${L}/${name}`,
          difficulty: L,
          count: part.length,
          bytes: buf.length,
          sha256: sha256(buf),
          firstId: part[0].id,
          lastId: part[part.length - 1].id,
        });
      }
      total += items.length;
      items.forEach((e) => subcategories.add(e.subcategory));
      levels.push({
        level: L,
        quota,
        count: items.length,
        imported: 0,
        legacyDuplicates: 0,
        legacyFailedVerification: 0,
        generated: r.produced,
        attempts: r.attempts,
        rejectedDuplicates: r.rejectedDuplicates,
        rejectedInvalid: r.rejectedInvalid,
        exhausted: r.exhausted,
      });
      process.stdout.write(`${info.id} L${L}: ${items.length}/${quota}\n`);
    }
    const catManifest = {
      datasetId: `${DATASET.id}-${info.slug}`,
      categoryId: info.id,
      slug: info.slug,
      nameEn: info.nameEn,
      nameAr: info.publishedAr ?? info.nameAr,
      schemaVersion: SCHEMA_VERSION,
      version: DATASET.version,
      generatorVersion: `${info.engine.id}@${info.engine.version}`,
      created,
      target: info.target,
      exerciseCount: total,
      subcategories: [...subcategories],
      levels,
      validation: {
        typescriptIndependent: 'passed (every record; failing records are never written)',
        sympy: 'pending',
      },
      files,
    };
    writeFileSync(join(catDir, 'manifest.json'), JSON.stringify(catManifest, null, 1));
    entries.set(info.id, {
      id: info.id,
      slug: info.slug,
      nameEn: info.nameEn,
      nameAr: info.publishedAr ?? info.nameAr,
      target: info.target,
      count: total,
      manifest: `${DATASET.dir}/${info.slug}/manifest.json`,
      bytes,
    });
    summary.push({ id: info.id, target: info.target, count: total, levels });
  }
  const categories = CATS.map((c) => entries.get(c.id)).filter((c): c is CategoryEntry => !!c);
  const root = {
    schemaVersion: SCHEMA_VERSION,
    datasetId: DATASET.id,
    datasetVersion: DATASET.version,
    // V3-C4: tells the extension apart from the baseline dataset (whose root manifest has no "kind"); the Computer
    // Science dataset is a domain of its own, never counted as mathematics (D-66)
    // D-72: 3.1.0 is a second extension next to 3.0.0; its answers are answer forms (docs/ANSWER_FORMS.md)
    // D-73: CS 1.1.0 is a second Computer Science dataset; its multiple-choice answers are answer forms
    ...(CS11 || CS12
      ? { kind: 'domain', domain: 'cs', answerForms: true }
      : CS
        ? { kind: 'domain', domain: 'cs' }
        : M31 || M32
          ? { kind: 'extension', baseline: '2.1.0', answerForms: true }
          : { kind: 'extension', baseline: '2.1.0' }),
    created,
    categories,
    totals: {
      target: categories.reduce((s, c) => s + c.target, 0),
      count: categories.reduce((s, c) => s + c.count, 0),
      bytes: categories.reduce((s, c) => s + c.bytes, 0),
    },
  };
  mkdirSync(extDir, { recursive: true });
  writeFileSync(rootPath, JSON.stringify(root, null, 1));
  const publishes = !only && OUT === resolve(import.meta.dirname, '..', 'public/data');
  const logFile = outputPath(
    only ? `data/${LOG}-${only.join('_')}.json` : `data/${LOG}.json`,
    publishes || refreshingEvidence(),
  );
  writeFileSync(
    logFile,
    JSON.stringify({ created, dataset: DATASET, summary, seconds: (Date.now() - t0) / 1000 }, null, 1),
  );
  console.log('extension total', root.totals, 'log', shown(logFile));
}
main();
