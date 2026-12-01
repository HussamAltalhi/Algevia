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

export interface CategoryInfo {
  id: string;
  slug: string;
  group: 'determinants' | 'systems' | 'equations' | 'matrices';
  nameEn: string;
  nameAr: string;
  target: number;
  /** Percentage per difficulty level L1..L5 (sum 100). */
  distribution: [number, number, number, number, number];
  engine: CategoryEngine;
}

const EVEN: CategoryInfo['distribution'] = [20, 20, 20, 20, 20];
const MATRIX_EQ: CategoryInfo['distribution'] = [5, 15, 30, 35, 15];

export const CATEGORIES: CategoryInfo[] = [
  {
    id: 'C01-A',
    slug: 'determinants-2x2',
    group: 'determinants',
    nameEn: '2×2 Determinants',
    nameAr: 'محددات 2×2',
    target: 5000,
    distribution: EVEN,
    engine: det2Engine,
  },
  {
    id: 'C01-B',
    slug: 'determinants-3x3',
    group: 'determinants',
    nameEn: '3×3 Determinants',
    nameAr: 'محددات 3×3',
    target: 5000,
    distribution: EVEN,
    engine: det3Engine,
  },
  {
    id: 'C02',
    slug: 'cramers-rule',
    group: 'systems',
    nameEn: "Cramer's Rule",
    nameAr: 'قاعدة كرامر',
    target: 5000,
    distribution: EVEN,
    engine: cramerEngine,
  },
  {
    id: 'C03',
    slug: 'linear-systems',
    group: 'systems',
    nameEn: 'Systems of Linear Equations',
    nameAr: 'أنظمة المعادلات الخطية',
    target: 5000,
    distribution: EVEN,
    engine: systemsEngine,
  },
  {
    id: 'C04',
    slug: 'first-degree-equations',
    group: 'equations',
    nameEn: 'First-Degree Equations',
    nameAr: 'معادلات الدرجة الأولى',
    target: 5000,
    distribution: EVEN,
    engine: firstDegreeEngine,
  },
  {
    id: 'C05',
    slug: 'fraction-equations',
    group: 'equations',
    nameEn: 'Linear Equations with Fractions',
    nameAr: 'معادلات خطية بالكسور',
    target: 2000,
    distribution: EVEN,
    engine: fractionsEngine,
  },
  {
    id: 'C06',
    slug: 'nested-parentheses',
    group: 'equations',
    nameEn: 'Nested Parentheses Equations',
    nameAr: 'معادلات الأقواس المتداخلة',
    target: 2000,
    distribution: EVEN,
    engine: nestedEngine,
  },
  {
    id: 'C07',
    slug: 'gauss-jordan',
    group: 'systems',
    nameEn: 'Gauss-Jordan Elimination',
    nameAr: 'حذف غاوس-جوردان',
    target: 2000,
    distribution: EVEN,
    engine: gaussJordanEngine,
  },
  {
    id: 'C08',
    slug: 'gaussian-elimination',
    group: 'systems',
    nameEn: 'Gaussian Elimination',
    nameAr: 'حذف غاوس',
    target: 2000,
    distribution: EVEN,
    engine: gaussianEngine,
  },
  {
    id: 'C09',
    slug: 'matrix-polynomials',
    group: 'matrices',
    nameEn: 'Matrix Polynomials',
    nameAr: 'كثيرات حدود المصفوفات',
    target: 2000,
    distribution: EVEN,
    engine: matrixPolyEngine,
  },
  {
    id: 'C10',
    slug: 'cofactor-matrix',
    group: 'matrices',
    nameEn: 'Cofactor Matrix',
    nameAr: 'مصفوفة العوامل المرافقة',
    target: 2000,
    distribution: EVEN,
    engine: cofactorEngine,
  },
  {
    id: 'C11',
    slug: 'vector-triple-product',
    group: 'matrices',
    nameEn: 'Vector Triple Product',
    nameAr: 'الضرب الثلاثي الاتجاهي',
    target: 2000,
    distribution: EVEN,
    engine: tripleEngine,
  },
  {
    id: 'C12',
    slug: 'gauss-seidel',
    group: 'systems',
    nameEn: 'Gauss-Seidel Method',
    nameAr: 'طريقة غاوس-سايدل',
    target: 2000,
    distribution: EVEN,
    engine: seidelEngine,
  },
  {
    id: 'C13',
    slug: 'matrix-equations',
    group: 'matrices',
    nameEn: 'Matrix Equations',
    nameAr: 'معادلات المصفوفات',
    target: 5000,
    distribution: MATRIX_EQ,
    engine: matrixEquationEngine,
  },
  {
    id: 'C14',
    slug: 'matrix-equality',
    group: 'matrices',
    nameEn: 'Matrix Equality',
    nameAr: 'تساوي المصفوفات',
    target: 5000,
    distribution: MATRIX_EQ,
    engine: matrixEqualityEngine,
  },
];

export const TOTAL_TARGET = CATEGORIES.reduce((s, c) => s + c.target, 0); // 51,000
export const byId = (id: string) => {
  const c = CATEGORIES.find((x) => x.id === id);
  if (!c) throw new Error(`Unknown category ${id}`);
  return c;
};

export function levelQuotas(c: CategoryInfo): number[] {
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
  exhausted: boolean;
}

/** Deterministic batch generation: same request ⇒ same exercises. Never relaxes constraints or emits duplicates. */
export function generateBatch(req: BatchRequest, onProgress?: (done: number) => void): BatchResult {
  const info = byId(req.categoryId);
  const rng = new Rng(`${req.seed}|${req.categoryId}|${req.difficulty}`);
  const seen = new Set<string>(req.avoid ?? []);
  const out: Exercise[] = [];
  const maxAttempts = req.quantity * (req.maxAttemptsPerItem ?? 40) + 200;
  let attempts = 0;
  let dup = 0;
  let invalid = 0;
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
