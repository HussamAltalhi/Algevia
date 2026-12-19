// AUD-014 (Algevia 3.0 Release C, D-65): generation options — subcategory, answer range, signs, zero, matrix size and
// number of unknowns — for every category, baseline and extension alike.
//
// Options never change how an engine draws an exercise: they decide which verified exercises a batch accepts. An
// accepted exercise therefore regenerates exactly from its stored seed (favourites, results, sync references), and
// nothing is relaxed: when the options are too narrow the batch stops short and says so (BatchResult.exhausted).
import type { Exercise } from '../../core/types.ts';
import type { Form } from '../../learning/forms.ts';

// Algevia 3.5 Release O (D-77, O6): the options are of two kinds and the panel shows them apart —
//   input constraints describe the question (subcategory, matrix size, number of unknowns);
//   answer filters describe the final answer (range, negatives, zero) and apply to its real numbers only.
// Options that cannot all hold are reported before anything is generated (optionProblem), and generateBatch returns
// at once when the filters contradict each other; otherwise its attempt budget stays bounded as before.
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

/** The real numbers an answer form stands for: a rational or real a + b√d (as a number, for range filters only),
 * the items of a set, multiset or tuple; nothing for a complex number, a choice (its index is not an answer value),
 * an expression or an approximation. Never the form's internal fields (D-77). */
export function formNumbers(f: Form): number[] {
  if (f.t === 'set' || f.t === 'multiset' || f.t === 'tuple') return f.items.flatMap(formNumbers);
  if (f.t !== 'num') return [];
  const [a, b, c, e] = f.c.map((x) => {
    const [n, d = '1'] = x.split('/');
    return Number(n) / Number(d);
  });
  if (c !== 0 || e !== 0) return [];
  return [b === 0 ? a : a + b * Math.sqrt(f.d)];
}

/** The real entries of the final answer (Gauss–Seidel: the exact solution; a determinant's `singular` flag is not an
 * entry; an answer form: formNumbers). */
export function answerEntries(ex: Exercise): number[] {
  const v = ex.answer.value as Record<string, unknown>;
  if (v && typeof v === 'object' && 'form' in v) return formNumbers(v.form as Form);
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

export const hasAnswerFilter = (c: GenConstraints) =>
  c.answerMin !== undefined || c.answerMax !== undefined || c.allowNegative === false || c.allowZero === false;

export type OptionProblem = 'range' | 'outside' | 'sign' | 'zero' | 'noNumbers';

/** Filters that no answer can meet whatever the category (checked by generateBatch before it draws anything). */
export function contradictoryFilters(c: GenConstraints): OptionProblem | null {
  const lo = c.answerMin;
  const hi = c.answerMax;
  if (lo !== undefined && hi !== undefined && lo > hi) return 'range';
  if (c.allowNegative === false && hi !== undefined && hi < 0) return 'sign';
  if (c.allowZero === false && lo === 0 && hi === 0) return 'zero';
  return null;
}

/** Why the options cannot be met by the category and level whose option space is given — or null. Input constraints
 * the space does not offer are dropped by the panel (applicable); this covers the answer filters. */
export function optionProblem(c: GenConstraints, space: OptionSpace): OptionProblem | null {
  const own = contradictoryFilters(c);
  if (own) return own;
  if (!hasAnswerFilter(c)) return null;
  if (!space.answer) return 'noNumbers';
  const [lo, hi] = space.answer;
  if ((c.answerMin !== undefined && c.answerMin > hi) || (c.answerMax !== undefined && c.answerMax < lo))
    return 'outside';
  if (c.allowNegative === false && hi < 0) return 'sign';
  if (c.allowZero === false && lo === 0 && hi === 0) return 'zero';
  return null;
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
  // an answer filter cannot be judged on an answer without real numbers (a choice, a complex number): not met
  if (hasAnswerFilter(c) && v.length === 0) return false;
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
  // the bounds are shown and typed as integers: round outwards so every seen answer lies inside them
  lo = Math.floor(lo);
  hi = Math.ceil(hi);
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
