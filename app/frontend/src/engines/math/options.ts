// AUD-014 (Algevia 3.0 Release C, D-65): generation options — subcategory, answer range, signs, zero, matrix size and
// number of unknowns — for every category, baseline and extension alike.
//
// Options never change how an engine draws an exercise: they decide which verified exercises a batch accepts. An
// accepted exercise therefore regenerates exactly from its stored seed (favourites, results, sync references), and
// nothing is relaxed: when the options are too narrow the batch stops short and says so (BatchResult.exhausted).
import type { Exercise } from '../../core/types.ts';

export interface GenConstraints {
  subcategory?: string;
  /** inclusive bounds for every integer entry of the final answer */
  answerMin?: number;
  answerMax?: number;
  /** false: no negative entry in the final answer */
  allowNegative?: boolean;
  /** false: no zero entry in the final answer */
  allowZero?: boolean;
  /** size of the square matrix the exercise is about (2, 3 or 4) */
  dimension?: number;
  /** number of unknowns of a system or matrix equality */
  unknowns?: number;
}

/** The integer entries of the final answer (Gauss–Seidel: the exact solution; a determinant's `singular` flag is
 * not an entry). */
export function answerEntries(ex: Exercise): number[] {
  const v = ex.answer.value as Record<string, unknown>;
  const out: number[] = [];
  const walk = (x: unknown) => {
    if (typeof x === 'number') out.push(x);
    else if (Array.isArray(x)) x.forEach(walk);
    else if (x && typeof x === 'object') Object.values(x).forEach(walk);
  };
  walk(ex.category === 'C12' ? v.exact : v);
  return out;
}

/** Matrix size, when the exercise is about one square matrix (null otherwise). */
export function dimensionOf(ex: Exercise): number | null {
  const d = ex.data as { A?: unknown; n?: unknown };
  const A = d.A;
  if (Array.isArray(A) && A.length > 0 && A.every((r) => Array.isArray(r) && r.length === A.length)) return A.length;
  if ((ex.category === 'C13' || ex.category === 'C14') && typeof d.n === 'number') return d.n;
  return null;
}

/** Number of unknowns of a linear system or matrix equality (null when the exercise has no named unknowns). */
export function unknownsOf(ex: Exercise): number | null {
  const vars = (ex.data as { vars?: unknown }).vars;
  return Array.isArray(vars) ? vars.length : null;
}

export const hasConstraints = (c?: GenConstraints): c is GenConstraints =>
  !!c &&
  (!!c.subcategory ||
    c.answerMin !== undefined ||
    c.answerMax !== undefined ||
    c.allowNegative === false ||
    c.allowZero === false ||
    c.dimension !== undefined ||
    c.unknowns !== undefined);

/** Does a verified exercise meet every option? An option the exercise has no notion of (a size for a linear
 * equation) is not met, so choosing it never lets unrelated exercises through. */
export function satisfies(ex: Exercise, c: GenConstraints): boolean {
  if (c.subcategory && ex.subcategory !== c.subcategory) return false;
  if (c.dimension !== undefined && dimensionOf(ex) !== c.dimension) return false;
  if (c.unknowns !== undefined && unknownsOf(ex) !== c.unknowns) return false;
  const v = answerEntries(ex);
  if (c.answerMin !== undefined && v.some((x) => x < c.answerMin!)) return false;
  if (c.answerMax !== undefined && v.some((x) => x > c.answerMax!)) return false;
  if (c.allowNegative === false && v.some((x) => x < 0)) return false;
  if (c.allowZero === false && v.some((x) => x === 0)) return false;
  return true;
}

export interface OptionSpace {
  subcategories: string[];
  /** subcategories that occur in fewer than 2 % of the drawn exercises (offered, and marked as rare) */
  rare: string[];
  dimensions: number[];
  unknowns: number[];
  /** smallest and largest answer entry seen */
  answer: [number, number] | null;
  negatives: boolean;
  zeros: boolean;
}

/** What the options can choose from, measured on a sample of exercises (the UI offers only what can occur). */
export function optionSpace(sample: Exercise[]): OptionSpace {
  const subs = new Set<string>();
  const dims = new Set<number>();
  const unk = new Set<number>();
  let lo = Infinity;
  let hi = -Infinity;
  for (const e of sample) {
    subs.add(e.subcategory);
    const d = dimensionOf(e);
    if (d !== null) dims.add(d);
    const u = unknownsOf(e);
    if (u !== null) unk.add(u);
    for (const x of answerEntries(e)) {
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
  }
  const asc = (a: number, b: number) => a - b;
  return {
    subcategories: [...subs].sort(),
    rare: [],
    dimensions: [...dims].sort(asc),
    unknowns: [...unk].sort(asc),
    answer: lo <= hi ? [lo, hi] : null,
    negatives: lo < 0,
    zeros: lo <= 0 && hi >= 0,
  };
}

// Release M (D-75): what each category and level can produce, measured once on many draws by
// scripts/build-option-table.ts instead of on 60 exercises when the page opens, so rare subcategories are offered.
export interface TableLevel {
  /** exercises drawn for this level */
  draws: number;
  /** subcategory -> how many of the drawn exercises had it */
  subs: Record<string, number>;
  dims: number[];
  unknowns: number[];
  answer: [number, number] | null;
}
export type OptionTable = Record<string, { version: string; levels: Record<string, TableLevel> }>;

/** a subcategory is rare below this share of the drawn exercises */
export const RARE_SHARE = 0.02;

/** The option space of a table entry for one level, or for all five ("mixed"). */
export function tableSpace(entry: OptionTable[string], level: number | 'mixed'): OptionSpace {
  const rows = level === 'mixed' ? Object.values(entry.levels) : [entry.levels[level]].filter(Boolean);
  const draws = rows.reduce((s, r) => s + r.draws, 0);
  const count = new Map<string, number>();
  for (const r of rows) for (const [k, n] of Object.entries(r.subs)) count.set(k, (count.get(k) ?? 0) + n);
  const asc = (a: number, b: number) => a - b;
  const answers = rows.map((r) => r.answer).filter((a): a is [number, number] => a !== null);
  const lo = Math.min(...answers.map((a) => a[0]));
  const hi = Math.max(...answers.map((a) => a[1]));
  const subcategories = [...count.keys()].sort();
  return {
    subcategories,
    rare: subcategories.filter((k) => count.get(k)! < RARE_SHARE * draws),
    dimensions: [...new Set(rows.flatMap((r) => r.dims))].sort(asc),
    unknowns: [...new Set(rows.flatMap((r) => r.unknowns))].sort(asc),
    answer: answers.length ? [lo, hi] : null,
    negatives: answers.length > 0 && lo < 0,
    zeros: answers.length > 0 && lo <= 0 && hi >= 0,
  };
}
