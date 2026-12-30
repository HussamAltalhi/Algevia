// Every exercise category with the code that makes and checks its exercises. Names, targets and datasets come from the
// catalogue (src/engines/catalog.ts); a page that needs only those imports the catalogue instead (D-90).
import { Rng } from '../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions } from '../../core/types.ts';
import { finalize, type CategoryEngine } from './common.ts';
import { det2Engine, det3Engine } from './determinants.ts';
import { cramerEngine, systemsEngine, gaussJordanEngine, gaussianEngine } from './linsys.ts';
import { firstDegreeEngine, fractionsEngine, nestedEngine } from './lineq.ts';
import {
  matrixPolyEngine,
  cofactorEngine,
  tripleEngine,
  seidelEngine,
  matrixEquationEngine,
  matrixEqualityEngine,
} from './matrices.ts';
import { baseEngine, gcdEngine, modEngine } from './numbers.ts';
import { combEngine, eigEngine, setsEngine } from './discrete.ts';
import { cxEngine, quadEngine } from './algebra.ts';
import { probEngine } from './probability.ts';
import { M32_ENGINES } from './m32/index.ts';
import { CS12_ENGINES } from '../cs/p/index.ts';
import { bitsEngine, logicEngine, netEngine } from '../cs/systems.ts';
import { sqlEngine } from '../cs/sql.ts';
import { algoEngine, dsEngine, schedEngine } from '../cs/algorithms.ts';
import { dfaEngine, traceEngine } from '../cs/theory.ts';
import { advSqlEngine } from '../cs/advsql.ts';
import { complexityEngine } from '../cs/complexity.ts';
import { dbDesignEngine } from '../cs/dbdesign.ts';
import { memoryEngine } from '../cs/memory.ts';
import { cryptoEngine } from '../cs/crypto.ts';
import { networkEngine } from '../cs/network.ts';
import { softwareEngineeringEngine } from '../cs/software.ts';
import { contradictoryFilters, hasConstraints, satisfies, type GenConstraints } from './options.ts';
import * as catalog from '../catalog.ts';

export * from '../catalog.ts';

export interface CategoryInfo extends catalog.CatalogEntry {
  engine: CategoryEngine;
}

const ENGINES = new Map(
  [
    det2Engine,
    det3Engine,
    cramerEngine,
    systemsEngine,
    firstDegreeEngine,
    fractionsEngine,
    nestedEngine,
    gaussJordanEngine,
    gaussianEngine,
    matrixPolyEngine,
    cofactorEngine,
    tripleEngine,
    seidelEngine,
    matrixEquationEngine,
    matrixEqualityEngine,
    baseEngine,
    modEngine,
    gcdEngine,
    combEngine,
    eigEngine,
    setsEngine,
    quadEngine,
    cxEngine,
    probEngine,
    bitsEngine,
    logicEngine,
    sqlEngine,
    algoEngine,
    dsEngine,
    schedEngine,
    netEngine,
    dfaEngine,
    traceEngine,
    advSqlEngine,
    complexityEngine,
    dbDesignEngine,
    memoryEngine,
    cryptoEngine,
    networkEngine,
    softwareEngineeringEngine,
    ...M32_ENGINES,
    ...CS12_ENGINES,
  ].map((e): [string, CategoryEngine] => [e.id, e]),
);
const withEngines = (list: catalog.CatalogEntry[]): CategoryInfo[] =>
  list.map((c) => {
    const engine = ENGINES.get(c.id);
    if (!engine) throw new Error(`No generator for category ${c.id}`);
    return { ...c, engine };
  });

export const CATEGORIES = withEngines(catalog.CATEGORIES);
export const EXT_CATEGORIES = withEngines(catalog.EXT_CATEGORIES);
export const M31_CATEGORIES = withEngines(catalog.M31_CATEGORIES);
export const M32_CATEGORIES = withEngines(catalog.M32_CATEGORIES);
export const MATH_CATEGORIES: CategoryInfo[] = [...CATEGORIES, ...EXT_CATEGORIES, ...M31_CATEGORIES, ...M32_CATEGORIES];
export const CS_CATEGORIES = withEngines(catalog.CS_CATEGORIES);
export const CS11_CATEGORIES = withEngines(catalog.CS11_CATEGORIES);
export const CS12_CATEGORIES = withEngines(catalog.CS12_CATEGORIES);
export const CS_DOMAIN_CATEGORIES: CategoryInfo[] = [...CS_CATEGORIES, ...CS11_CATEGORIES, ...CS12_CATEGORIES];
export const ALL_CATEGORIES: CategoryInfo[] = [...MATH_CATEGORIES, ...CS_DOMAIN_CATEGORIES];

export const byId = (id: string) => {
  const c = ALL_CATEGORIES.find((x) => x.id === id);
  if (!c) throw new Error(`Unknown category ${id}`);
  return c;
};

export function levelQuotas(c: catalog.CatalogEntry): number[] {
  const q = c.distribution.map((p) => Math.floor((c.target * p) / 100));
  q[q.length - 1] += c.target - q.reduce((s, v) => s + v, 0);
  return q;
}

export function exerciseId(catId: string, level: number, index: number, prefix = ''): string {
  return `${prefix}${catId}-L${level}-${String(index).padStart(6, '0')}`;
}

export interface BatchRequest {
  categoryId: string;
  difficulty: Difficulty | 'mixed';
  quantity: number;
  seed: string;
  options?: Partial<GenOptions>;
  /** AUD-014: which verified exercises to accept (never passed to the engine, so every exercise regenerates from its
   * seed alone); a batch that cannot be filled within the attempt budget stops short (`exhausted`). */
  constraints?: GenConstraints;
  /** Fingerprints/cross keys to avoid (e.g. the published corpus or the current batch). */
  avoid?: Set<string>;
  maxAttemptsPerItem?: number;
  idPrefix?: string;
}
export interface BatchResult {
  exercises: Exercise[];
  requested: number;
  produced: number;
  attempts: number;
  rejectedDuplicates: number;
  rejectedInvalid: number;
  /** verified exercises the options did not accept */
  rejectedByOptions?: number;
  exhausted: boolean;
}

/** Deterministic batch generation: same request ⇒ same exercises. Never relaxes constraints or emits duplicates. */
export function generateBatch(req: BatchRequest, onProgress?: (done: number) => void): BatchResult {
  const info = byId(req.categoryId);
  const rng = new Rng(`${req.seed}|${req.categoryId}|${req.difficulty}`);
  const seen = new Set<string>(req.avoid ?? []);
  const out: Exercise[] = [];
  const constrained = hasConstraints(req.constraints);
  // D-77 (O6): filters that contradict each other are refused before any drawing, not after the attempt budget
  if (constrained && contradictoryFilters(req.constraints!))
    return {
      exercises: [],
      requested: req.quantity,
      produced: 0,
      attempts: 0,
      rejectedDuplicates: 0,
      rejectedInvalid: 0,
      rejectedByOptions: 0,
      exhausted: true,
    };
  // options reject drafts after verification, so a constrained batch gets a larger (still bounded) budget
  const maxAttempts = req.quantity * (req.maxAttemptsPerItem ?? (constrained ? 250 : 40)) + (constrained ? 2000 : 200);
  let attempts = 0;
  let dup = 0;
  let invalid = 0;
  let byOptions = 0;
  while (out.length < req.quantity && attempts < maxAttempts) {
    attempts++;
    const L: Difficulty = req.difficulty === 'mixed' ? (rng.int(1, 5) as Difficulty) : req.difficulty;
    const itemSeed = `${rng.seed}#${attempts}`;
    const r = new Rng(itemSeed);
    let draft;
    try {
      draft = info.engine.generate(r, { difficulty: L, ...req.options });
    } catch {
      draft = null;
    }
    if (!draft) {
      invalid++;
      continue;
    }
    const ex = finalize(info.engine, draft, exerciseId(info.id, L, out.length + 1), itemSeed);
    // On-demand exercises get content-derived stable ids (same exercise ⇒ same id, independent of batch position).
    if (req.idPrefix) ex.id = `${req.idPrefix}${info.id}-L${L}-${ex.fingerprint.slice(0, 10).toUpperCase()}`;
    const keys = [ex.fingerprint, ...(ex.crossFingerprint ? [ex.crossFingerprint] : [])];
    if (keys.some((k) => seen.has(k))) {
      dup++;
      continue;
    }
    if (!ex.verification.passed) {
      invalid++;
      continue;
    }
    if (constrained && !satisfies(ex, req.constraints!)) {
      byOptions++;
      continue;
    }
    keys.forEach((k) => seen.add(k));
    out.push(ex);
    if (onProgress && out.length % 25 === 0) onProgress(out.length);
  }
  return {
    exercises: out,
    requested: req.quantity,
    produced: out.length,
    attempts,
    rejectedDuplicates: dup,
    rejectedInvalid: invalid,
    ...(constrained ? { rejectedByOptions: byOptions } : {}),
    exhausted: out.length < req.quantity,
  };
}

/** Regenerate a single exercise from its stored seed (reproducibility check). */
export function regenerate(
  categoryId: string,
  seed: string,
  difficulty: Difficulty,
  options: Partial<GenOptions> = {},
) {
  const info = byId(categoryId);
  const d = info.engine.generate(new Rng(seed), { difficulty, ...options });
  return d ? finalize(info.engine, d, 'regen', seed) : null;
}
