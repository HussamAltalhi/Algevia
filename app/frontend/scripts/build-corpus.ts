// Build the verified V2 mathematics corpus (51,000 target) as chunked JSON + manifests.
// 1) Import legacy (V01–V07, V12, V13) exercises that satisfy V2 rules (unique exact integer answers),
//    re-solving them with V2 engines and re-verifying independently. Legacy ids/hashes kept in provenance.
// 2) Generate the remainder deterministically (seed "corpus-v2|<cat>|L<n>") with global duplicate detection,
//    including cross-category detection of the same underlying linear system.
// Usage: node scripts/build-corpus.ts [--only C04,C05] [--out public/data]
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CATEGORIES, levelQuotas, exerciseId, generateBatch, byId } from '../src/engines/math/registry.ts';
import { finalize, type Draft } from '../src/engines/math/common.ts';
import { det3FromLegacy } from '../src/engines/math/determinants.ts';
import { systemDraftFromLegacy } from '../src/engines/math/linsys.ts';
import { eqDraft, classifyLegacy, type Eq } from '../src/engines/math/lineq.ts';
import type { Difficulty, Exercise } from '../src/core/types.ts';
import { SCHEMA_VERSION } from '../src/core/types.ts';
import { outputPath, refreshingEvidence, shown } from './evidence.ts';

const ROOT = resolve(import.meta.dirname, '..', '..', '..');
const LEGACY = join(ROOT, 'archive', 'legacy-9999', '14_Databases', 'exercises');
const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
const OUT = resolve(
  import.meta.dirname,
  '..',
  args.includes('--out') ? args[args.indexOf('--out') + 1] : 'public/data',
);
const CHUNK = 250;
const DATASET_VERSION = '2.1.0'; // 2.1.0: determinant equations show their expansion (R-008)
const created = new Date().toISOString();

/** A record of the legacy library (archive/legacy-9999), as far as this builder reads it. */
type LegacyEx = {
  id: string;
  data: { A: number[][]; b: number[]; eq: unknown };
  answer: { kind?: string; solution?: unknown[]; x?: unknown };
  section: string;
  level: number | null;
  special: boolean;
  hash: string;
  gen: string;
};
interface ChunkEntry {
  path: string;
  difficulty: Difficulty;
  count: number;
  bytes: number;
  sha256: string;
  firstId: string;
  lastId: string;
}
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
const loadLegacy = (v: string): LegacyEx[] => JSON.parse(readFileSync(join(LEGACY, `V${v}.json`), 'utf8')).exercises;
const isInt = (x: unknown) => typeof x === 'number' && Number.isInteger(x);

interface Candidate {
  cat: string;
  level: Difficulty;
  draft: Draft;
  legacy: LegacyEx;
}
const log: Record<string, unknown> = { created, legacy: {} as Record<string, unknown> };

function legacyCandidates(): Candidate[] {
  const out: Candidate[] = [];
  const stat = (v: string, k: string) => {
    const s =
      (log.legacy as Record<string, Record<string, number>>)[v] ??
      ((log.legacy as Record<string, Record<string, number>>)[v] = {});
    s[k] = (s[k] ?? 0) + 1;
  };
  // V01 → C01-B (integer-entry sections A–D only)
  for (const e of loadLegacy('01')) {
    const A = e.data.A as unknown[][];
    if (!A.flat().every(isInt) || !e.level) {
      stat('V01', 'excluded_fractional_entries');
      continue;
    }
    out.push({
      cat: 'C01-B',
      level: e.level as Difficulty,
      draft: det3FromLegacy(A as number[][], e.level as Difficulty),
      legacy: e,
    });
    stat('V01', 'candidate');
  }
  // systems: V02 → C03, V03 → C02, V12 → C08, V13 → C07
  const sysMap: [string, 'C02' | 'C03' | 'C07' | 'C08', Record<string, Difficulty>][] = [
    ['02', 'C03', { A: 2, B: 3, C: 4 }],
    ['03', 'C02', { A: 3, B: 5, C: 4 }],
    ['12', 'C08', { A: 1, B: 2, C: 3, E: 5 }],
    ['13', 'C07', { A: 2, B: 3, D: 5 }],
  ];
  for (const [v, cat, lv] of sysMap)
    for (const e of loadLegacy(v)) {
      const L = lv[e.section];
      const sol = e.answer.solution as unknown[] | undefined;
      if (!L || !sol || !sol.every(isInt) || (e.answer.kind && e.answer.kind !== 'unique')) {
        stat(`V${v}`, 'excluded_not_unique_integer_or_unmapped');
        continue;
      }
      const d = systemDraftFromLegacy(cat, e.data.A, e.data.b, L);
      if (!d) {
        stat(`V${v}`, 'excluded_singular');
        continue;
      }
      out.push({ cat, level: L, draft: d, legacy: e });
      stat(`V${v}`, 'candidate');
    }
  // linear equations: V04–V07 → C04/C05/C06 by structure
  for (const v of ['04', '05', '06', '07'])
    for (const e of loadLegacy(v)) {
      if (e.special || !e.level || e.answer.kind !== 'unique' || !isInt(e.answer.x)) {
        stat(`V${v}`, 'excluded_special_or_noninteger');
        continue;
      }
      const eq = e.data.eq as Eq;
      const hasRationalCoef = JSON.stringify(eq).match(/"c":"-?\d+\/\d+"|"k":"-?\d+\/\d+"/);
      const cat = hasRationalCoef ? 'C05' : classifyLegacy(eq);
      const d = eqDraft(cat, eq, e.level as Difficulty, `legacy_v${v}_${e.section}`);
      if (!d) {
        stat(`V${v}`, 'excluded_resolve_failed');
        continue;
      }
      out.push({ cat, level: e.level as Difficulty, draft: d, legacy: e });
      stat(`V${v}`, `candidate_${cat}`);
    }
  return out;
}

function sha256(buf: Buffer | string) {
  return createHash('sha256').update(buf).digest('hex');
}

function main() {
  const t0 = Date.now();
  const legacy = legacyCandidates();
  const seen = new Set<string>();
  const rootManifest = {
    schemaVersion: SCHEMA_VERSION,
    datasetVersion: DATASET_VERSION,
    created,
    categories: [] as CategoryEntry[],
    totals: {} as Record<string, number>,
  };
  const summary: Record<string, unknown>[] = [];
  const mathDir = join(OUT, 'mathematics');
  for (const info of CATEGORIES) {
    if (only && !only.includes(info.id)) continue;
    const catDir = join(mathDir, info.slug);
    if (existsSync(catDir)) rmSync(catDir, { recursive: true });
    const quotas = levelQuotas(info);
    const files: ChunkEntry[] = [];
    const levelStats: Record<string, unknown>[] = [];
    // R-006: the manifest lists the subcategories its records use (legacy imports included), in order of appearance
    const subcategories = new Set<string>();
    let total = 0;
    for (let L = 1 as Difficulty; L <= 5; L = (L + 1) as Difficulty) {
      const quota = quotas[L - 1];
      const items: Exercise[] = [];
      let imported = 0,
        legacyDup = 0,
        legacyFailed = 0;
      for (const c of legacy.filter((x) => x.cat === info.id && x.level === L)) {
        if (items.length >= quota) break;
        const ex = finalize(info.engine, c.draft, exerciseId(info.id, L, items.length + 1), `legacy:${c.legacy.id}`, {
          source: 'legacy-import',
          legacyId: c.legacy.id,
          legacyHash: c.legacy.hash,
        });
        const keys = [ex.fingerprint, ...(ex.crossFingerprint ? [ex.crossFingerprint] : [])];
        if (keys.some((k) => seen.has(k))) {
          legacyDup++;
          continue;
        }
        if (!ex.verification.passed) {
          legacyFailed++;
          continue;
        }
        keys.forEach((k) => seen.add(k));
        items.push(ex);
        imported++;
      }
      const need = quota - items.length;
      let gen = { produced: 0, attempts: 0, rejectedDuplicates: 0, rejectedInvalid: 0, exhausted: false };
      if (need > 0) {
        const r = generateBatch({
          categoryId: info.id,
          difficulty: L,
          quantity: need,
          seed: `corpus-v2|${info.id}|L${L}`,
          avoid: seen,
          maxAttemptsPerItem: 60,
        });
        r.exercises.forEach((ex, i) => {
          ex.id = exerciseId(info.id, L, items.length + 1 + 0 * i);
          items.push(ex);
          seen.add(ex.fingerprint);
          if (ex.crossFingerprint) seen.add(ex.crossFingerprint);
        });
        gen = r;
      }
      // write chunks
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
      for (const e of items) subcategories.add(e.subcategory);
      levelStats.push({
        level: L,
        quota,
        count: items.length,
        imported,
        legacyDuplicates: legacyDup,
        legacyFailedVerification: legacyFailed,
        generated: gen.produced,
        attempts: gen.attempts,
        rejectedDuplicates: gen.rejectedDuplicates,
        rejectedInvalid: gen.rejectedInvalid,
        exhausted: gen.exhausted,
      });
      process.stdout.write(
        `${info.id} L${L}: ${items.length}/${quota} (legacy ${imported}, generated ${gen.produced})\n`,
      );
    }
    const catManifest = {
      datasetId: `algevia-math-${info.slug}`,
      categoryId: info.id,
      slug: info.slug,
      nameEn: info.nameEn,
      nameAr: info.nameAr,
      schemaVersion: SCHEMA_VERSION,
      version: DATASET_VERSION,
      generatorVersion: `${info.engine.id}@${info.engine.version}`,
      created,
      target: info.target,
      exerciseCount: total,
      subcategories: [...subcategories],
      levels: levelStats,
      validation: {
        typescriptIndependent: 'passed (every record; failing records are never written)',
        sympy: 'pending',
      },
      files,
    };
    writeFileSync(join(catDir, 'manifest.json'), JSON.stringify(catManifest, null, 1));
    rootManifest.categories.push({
      id: info.id,
      slug: info.slug,
      nameEn: info.nameEn,
      nameAr: info.nameAr,
      target: info.target,
      count: total,
      manifest: `mathematics/${info.slug}/manifest.json`,
      bytes: files.reduce((s, f) => s + f.bytes, 0),
    });
    summary.push({ id: info.id, target: info.target, count: total, levels: levelStats });
  }
  rootManifest.totals = {
    target: rootManifest.categories.reduce((s, c) => s + c.target, 0),
    count: rootManifest.categories.reduce((s, c) => s + c.count, 0),
    bytes: rootManifest.categories.reduce((s, c) => s + c.bytes, 0),
  };
  if (!only) {
    writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(rootManifest, null, 1));
    writeFileSync(
      join(OUT, 'difficulty-levels.json'),
      JSON.stringify(
        [
          { level: 1, en: 'Beginner', ar: 'مبتدئ' },
          { level: 2, en: 'Easy', ar: 'سهل' },
          { level: 3, en: 'Intermediate', ar: 'متوسط' },
          { level: 4, en: 'Advanced', ar: 'متقدم' },
          { level: 5, en: 'Expert', ar: 'خبير' },
        ],
        null,
        1,
      ),
    );
  }
  log.summary = summary;
  log.seconds = (Date.now() - t0) / 1000;
  // A full build into public/data replaces the published corpus, so its log is tracked evidence written with it.
  // Partial (--only) and out-of-tree (--out) builds log to the git-ignored reports/local/latest/ (AUD-018).
  const publishes = !only && OUT === resolve(import.meta.dirname, '..', 'public/data');
  const logFile = outputPath(
    only ? `data/corpus-build-log-${only.join('_')}.json` : 'data/corpus-build-log.json',
    publishes || refreshingEvidence(),
  );
  writeFileSync(logFile, JSON.stringify(log, null, 1));
  console.log('total', rootManifest.totals, 'seconds', log.seconds, 'log', shown(logFile));
  void byId;
}
main();
