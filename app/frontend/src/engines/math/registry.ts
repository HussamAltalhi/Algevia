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

export interface CategoryInfo {
  id: string;
  slug: string;
  group:
    | 'determinants'
    | 'systems'
    | 'equations'
    | 'matrices'
    | 'number-theory'
    | 'discrete'
    | 'eigen'
    | 'algebra'
    | 'probability'
    | 'statistics'
    | 'logic'
    | 'graphs'
    | 'analysis'
    | 'numerical'
    | 'trigonometry'
    | 'cs-systems'
    | 'cs-data'
    | 'cs-algorithms'
    | 'cs-theory';
  nameEn: string;
  nameAr: string;
  target: number;
  /** Percentage per difficulty level L1..L5 (sum 100). */
  distribution: [number, number, number, number, number];
  engine: CategoryEngine;
  /** set for categories of an extension dataset (Release C) or the Computer Science dataset (Release D); absent for
   * the baseline dataset 2.1.0 */
  dataset?: 'ext' | 'cs' | 'm31' | 'cs11' | 'm32' | 'cs12';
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

/** Algevia 3.0 Release C (D-65): the extension dataset — new verified categories published apart from dataset 2.1.0,
 * whose 220 chunks, ids and fingerprints stay byte-identical. */
export const EXT_DATASET = {
  id: 'algevia-math-ext',
  version: '3.0.0',
  /** root manifest of the extension, relative to data/ */
  root: 'mathematics-ext/manifest.json',
  dir: 'mathematics-ext',
} as const;

export const EXT_CATEGORIES: CategoryInfo[] = [
  {
    id: 'C15',
    slug: 'number-bases',
    group: 'number-theory',
    nameEn: 'Number Bases',
    nameAr: 'أنظمة العد',
    target: 2000,
    distribution: EVEN,
    engine: baseEngine,
    dataset: 'ext',
  },
  {
    id: 'C16',
    slug: 'modular-arithmetic',
    group: 'number-theory',
    nameEn: 'Modular Arithmetic',
    nameAr: 'الحساب المعياري',
    target: 2000,
    distribution: EVEN,
    engine: modEngine,
    dataset: 'ext',
  },
  {
    id: 'C17',
    slug: 'gcd-lcm',
    group: 'number-theory',
    nameEn: 'GCD and LCM (Euclid)',
    nameAr: 'القاسم المشترك الأكبر والمضاعف المشترك الأصغر',
    target: 2000,
    distribution: EVEN,
    engine: gcdEngine,
    dataset: 'ext',
  },
  {
    id: 'C18',
    slug: 'combinatorics',
    group: 'discrete',
    nameEn: 'Combinatorics',
    nameAr: 'التوافيق والتباديل',
    target: 500,
    distribution: EVEN,
    engine: combEngine,
    dataset: 'ext',
  },
  {
    id: 'C19',
    slug: 'eigenvalues',
    group: 'eigen',
    nameEn: 'Eigenvalues',
    nameAr: 'القيم الذاتية',
    target: 2000,
    distribution: EVEN,
    engine: eigEngine,
    dataset: 'ext',
  },
  {
    id: 'C20',
    slug: 'inclusion-exclusion',
    group: 'discrete',
    nameEn: 'Inclusion–Exclusion',
    nameAr: 'مبدأ الاحتواء والاستبعاد',
    target: 2000,
    distribution: EVEN,
    engine: setsEngine,
    dataset: 'ext',
  },
];
export const EXT_TOTAL_TARGET = EXT_CATEGORIES.reduce((s, c) => s + c.target, 0); // 10,500
export const isExtCategory = (id: string) => EXT_CATEGORIES.some((c) => c.id === id);

/** Algevia 3.1 Release J (D-72): the second mathematics extension — categories whose answers are exact numbers in
 * Q(i, √d) (answer forms, docs/ANSWER_FORMS.md). Datasets 2.1.0 and 3.0.0 are never touched. */
export const M31_DATASET = {
  id: 'algevia-math-31',
  version: '3.1.0',
  root: 'mathematics-31/manifest.json',
  dir: 'mathematics-31',
} as const;
const m31 = (
  id: string,
  slug: string,
  group: CategoryInfo['group'],
  nameEn: string,
  nameAr: string,
  engine: CategoryEngine,
): CategoryInfo => ({ id, slug, group, nameEn, nameAr, target: 2000, distribution: EVEN, engine, dataset: 'm31' });
export const M31_CATEGORIES: CategoryInfo[] = [
  m31('C21', 'quadratic-equations', 'algebra', 'Quadratic Equations', 'المعادلات التربيعية', quadEngine),
  m31('C22', 'complex-numbers', 'algebra', 'Complex Numbers', 'الأعداد المركبة', cxEngine),
  m31('C23', 'probability', 'probability', 'Probability', 'الاحتمالات', probEngine),
];
export const M31_TOTAL_TARGET = M31_CATEGORIES.reduce((s, c) => s + c.target, 0); // 6,000
export const isM31Category = (id: string) => M31_CATEGORIES.some((c) => c.id === id);

/** Algevia 3.5 Release O (D-77): the third mathematics extension 3.2.0 — subjects the library lacked (statistics, logic,
 * graphs, calculus, …), answers as answer forms. Datasets 2.1.0, 3.0.0 and 3.1.0 are never touched. */
export const M32_DATASET = {
  id: 'algevia-math-32',
  version: '3.2.0',
  root: 'mathematics-32/manifest.json',
  dir: 'mathematics-32',
} as const;
export const M32_CATEGORIES: CategoryInfo[] = M32_ENGINES.map((e) => ({
  id: e.engine.id,
  slug: e.slug,
  group: e.group,
  nameEn: e.nameEn,
  nameAr: e.nameAr,
  target: e.target,
  distribution: EVEN,
  engine: e.engine,
  dataset: 'm32' as const,
}));
export const M32_TOTAL_TARGET = M32_CATEGORIES.reduce((s, c) => s + c.target, 0);
export const isM32Category = (id: string) => M32_CATEGORIES.some((c) => c.id === id);

/** Mathematics: the baseline 15, then the extensions 3.0.0, 3.1.0 and 3.2.0. */
export const MATH_CATEGORIES: CategoryInfo[] = [...CATEGORIES, ...EXT_CATEGORIES, ...M31_CATEGORIES, ...M32_CATEGORIES];

/** Algevia 3.0 Release D (D-66): the Computer Science domain — its own dataset, never counted as mathematics. */
export const CS_DATASET = {
  id: 'algevia-cs',
  version: '1.0.0',
  root: 'cs/manifest.json',
  dir: 'cs',
} as const;
const cs = (
  id: string,
  slug: string,
  group: CategoryInfo['group'],
  nameEn: string,
  nameAr: string,
  engine: CategoryEngine,
): CategoryInfo => ({ id, slug, group, nameEn, nameAr, target: 1000, distribution: EVEN, engine, dataset: 'cs' });
export const CS_CATEGORIES: CategoryInfo[] = [
  cs('CS01', 'binary-arithmetic', 'cs-systems', 'Binary Arithmetic', 'الحساب الثنائي', bitsEngine),
  cs('CS02', 'logic-circuits', 'cs-systems', 'Logic Circuits', 'الدوائر المنطقية', logicEngine),
  cs('CS03', 'sql-queries', 'cs-data', 'SQL Queries', 'استعلامات SQL', sqlEngine),
  cs('CS04', 'sorting-searching', 'cs-algorithms', 'Sorting and Searching', 'الفرز والبحث', algoEngine),
  cs('CS05', 'data-structures', 'cs-data', 'Data Structures', 'هياكل البيانات', dsEngine),
  cs('CS06', 'cpu-scheduling', 'cs-systems', 'CPU Scheduling', 'جدولة المعالج', schedEngine),
  cs('CS07', 'ip-subnetting', 'cs-systems', 'IP Subnetting', 'تقسيم الشبكات الفرعية', netEngine),
  cs('CS08', 'finite-automata', 'cs-theory', 'Finite Automata', 'الآلات المنتهية', dfaEngine),
  cs('CS09', 'code-tracing', 'cs-algorithms', 'Code Tracing', 'تتبع الشيفرة', traceEngine),
];
export const CS_TOTAL_TARGET = CS_CATEGORIES.reduce((s, c) => s + c.target, 0); // 9,000

/** Algevia 3.1 Release K (D-73): the second Computer Science dataset — complexity, normalisation, memory, cryptographic
 * mathematics, error detection, software engineering and advanced SQL, with multiple-choice answers (answer form
 * `choice`). Dataset 1.0.0 (CS01–CS09) is never touched. */
export const CS11_DATASET = {
  id: 'algevia-cs-11',
  version: '1.1.0',
  root: 'cs-11/manifest.json',
  dir: 'cs-11',
} as const;
const cs11 = (
  id: string,
  slug: string,
  group: CategoryInfo['group'],
  nameEn: string,
  nameAr: string,
  engine: CategoryEngine,
): CategoryInfo => ({ ...cs(id, slug, group, nameEn, nameAr, engine), dataset: 'cs11' });
export const CS11_CATEGORIES: CategoryInfo[] = [
  cs11('CS10', 'advanced-sql', 'cs-data', 'Advanced SQL', 'SQL المتقدم', advSqlEngine),
  cs11('CS11', 'complexity', 'cs-algorithms', 'Complexity and Big-O', 'التعقيد ورمز O الكبير', complexityEngine),
  cs11('CS12', 'normalisation', 'cs-data', 'Normalisation and Keys', 'التطبيع والمفاتيح', dbDesignEngine),
  cs11('CS13', 'memory-management', 'cs-systems', 'Memory Management', 'إدارة الذاكرة', memoryEngine),
  cs11('CS14', 'cryptographic-mathematics', 'cs-theory', 'Cryptographic Mathematics', 'رياضيات التشفير', cryptoEngine),
  cs11(
    'CS15',
    'error-detection',
    'cs-systems',
    'Networking and Error Detection',
    'الشبكات واكتشاف الأخطاء',
    networkEngine,
  ),
  cs11(
    'CS16',
    'software-engineering',
    'cs-algorithms',
    'Software Engineering and Debugging',
    'هندسة البرمجيات وتصحيح الأخطاء',
    softwareEngineeringEngine,
  ),
];
export const CS11_TOTAL_TARGET = CS11_CATEGORIES.reduce((s, c) => s + c.target, 0); // 7,000

/** Algevia 3.5 Release P (D-78): the third Computer Science dataset — CS17 onwards (src/engines/cs/p/index.ts), with
 * the formats of Release P (multiple selection, matching, ordering, tables, query results). 1.0.0 and 1.1.0 are never
 * touched. */
export const CS12_DATASET = {
  id: 'algevia-cs-12',
  version: '1.2.0',
  root: 'cs-12/manifest.json',
  dir: 'cs-12',
} as const;
export const CS12_CATEGORIES: CategoryInfo[] = CS12_ENGINES.map((e) => ({
  id: e.engine.id,
  slug: e.slug,
  group: e.group,
  nameEn: e.nameEn,
  nameAr: e.nameAr,
  target: e.target,
  distribution: EVEN,
  engine: e.engine,
  dataset: 'cs12' as const,
}));
export const CS12_TOTAL_TARGET = CS12_CATEGORIES.reduce((s, c) => s + c.target, 0);
const isCs12Category = (id: string) => CS12_CATEGORIES.some((c) => c.id === id);
/** The Computer Science domain: datasets 1.0.0, 1.1.0 and 1.2.0 (never counted as mathematics). */
export const CS_DOMAIN_CATEGORIES: CategoryInfo[] = [...CS_CATEGORIES, ...CS11_CATEGORIES, ...CS12_CATEGORIES];
export const isCsCategory = (id: string) => CS_DOMAIN_CATEGORIES.some((c) => c.id === id);
const isCs11Category = (id: string) => CS11_CATEGORIES.some((c) => c.id === id);
/** Every category the app knows: mathematics first, then Computer Science. */
export const ALL_CATEGORIES: CategoryInfo[] = [...MATH_CATEGORIES, ...CS_DOMAIN_CATEGORIES];
/** The published dataset a category belongs to, when it is not the baseline 2.1.0. */
export const extraDatasetOf = (id: string) =>
  isExtCategory(id)
    ? EXT_DATASET
    : isM31Category(id)
      ? M31_DATASET
      : isM32Category(id)
        ? M32_DATASET
        : isCs11Category(id)
          ? CS11_DATASET
          : isCs12Category(id)
            ? CS12_DATASET
            : isCsCategory(id)
              ? CS_DATASET
              : undefined;

export const byId = (id: string) => {
  const c = ALL_CATEGORIES.find((x) => x.id === id);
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
