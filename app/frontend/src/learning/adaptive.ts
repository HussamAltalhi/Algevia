// Release A (D-63): Smart Practice (CL-009, adaptive part). Selection is deterministic — the same history, settings,
// seed and day give the same plan — and every exercise carries the reason it was chosen. Rules (docs/ASSESSMENT.md §13):
//   1. Reviews: due mistake-bank entries in the chosen categories and levels, most overdue first, up to
//      "review share" × count. Fewer due reviews → the rest are new questions.
//   2. New questions, adaptive: each chosen category gets a weight from its mastery — no evidence 3, developing 3,
//      insufficient evidence 2, proficient 1.5, strong 1 (a retention check) — and the new questions are split by
//      weight (largest remainders, ties in seeded order). Within a category the level is the lowest level of the range
//      that is not yet proficient; when every level is proficient or strong, the highest level (retention).
//      With fewer than 10 independent outcomes in the chosen categories there is not enough history to adapt: the
//      selection is balanced instead, and the page says so.
//   3. New questions, balanced (adaptive off, or not enough history): categories in turn (seeded order), levels drawn
//      evenly from the range.
//   4. Exercises answered in the last 7 days are not chosen as new questions, and no exercise appears twice.
import type { Difficulty, Exercise } from '../core/types.ts';
import { Rng } from '../core/rng.ts';
import { loadFromCorpus } from '../data/corpus.ts';
import { generators } from '../engines/load.ts';
import { masteryOf, type MasteryLevel, type MasteryMap } from './mastery.ts';
import type { PracticeSpec } from './nextsteps.ts';
import { resolveRef } from './record.ts';
import { DAY, daysOverdue, dueEntries, dueState, type ReviewEntry, type ReviewEvent } from './review.ts';
import type { Reason } from './types.ts';

export interface SmartConfig {
  count: number;
  /** empty = every category */
  categories: string[];
  minLevel: number;
  maxLevel: number;
  /** percentage of the session given to due reviews (0–100) */
  reviewShare: number;
  adaptive: boolean;
  /** Release N (D-76): mathematics, Computer Science or both */
  domain: 'all' | 'math' | 'cs';
  /** Release N: planned length in active minutes (0 = no plan); shown as a guide, never ends the session */
  minutes: number;
}
export const SMART_MINUTES = [0, 5, 10, 15, 20, 30, 45, 60] as const;
/** The categories of a domain ("CS…" ids are Computer Science). */
export const inSmartDomain = (domain: SmartConfig['domain'], id: string) =>
  domain === 'all' || /^CS\d/.test(id) === (domain === 'cs');
export const DEFAULT_SMART: SmartConfig = {
  count: 10,
  categories: [],
  minLevel: 1,
  maxLevel: 5,
  reviewShare: 30,
  adaptive: true,
  domain: 'all',
  minutes: 0,
};
export const MAX_SMART = 50;
export const MIN_ADAPTIVE_EVIDENCE = 10;
export const RECENT_DAYS = 7;

/** Clamp a stored or typed configuration to valid values (never throws). */
export function normalizeConfig(c: Partial<SmartConfig>, known: string[]): SmartConfig {
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : d);
  const lo = Math.min(5, Math.max(1, num(c.minLevel, 1)));
  const hi = Math.min(5, Math.max(1, num(c.maxLevel, 5)));
  const domain = c.domain === 'math' || c.domain === 'cs' ? c.domain : 'all';
  return {
    count: Math.min(MAX_SMART, Math.max(1, num(c.count, DEFAULT_SMART.count))),
    categories: Array.isArray(c.categories)
      ? c.categories.filter((x) => known.includes(x) && inSmartDomain(domain, x))
      : [],
    minLevel: Math.min(lo, hi),
    maxLevel: Math.max(lo, hi),
    reviewShare: Math.min(100, Math.max(0, num(c.reviewShare, DEFAULT_SMART.reviewShare))),
    adaptive: c.adaptive !== false,
    domain,
    minutes: (SMART_MINUTES as readonly number[]).includes(num(c.minutes, 0)) ? num(c.minutes, 0) : 0,
  };
}

export type Slot =
  | { kind: 'review'; entry: ReviewEntry; reason: Reason }
  | { kind: 'new'; category: string; level: number; reason: Reason };
export interface Plan {
  slots: Slot[];
  /** adaptive was asked for but the history is too short: the new questions are balanced */
  balancedFallback: boolean;
  /** due reviews available in the chosen categories and levels */
  dueAvailable: number;
  /** independent outcomes in the chosen categories */
  evidence: number;
}

const WEIGHT: Record<MasteryLevel, number> = { none: 3, developing: 3, insufficient: 2, proficient: 1.5, strong: 1 };

/** The reason a category (and level range) needs practice — also used for the Home recommendation. */
export function categoryNeed(
  m: MasteryMap,
  category: string,
  minLevel = 1,
  maxLevel = 5,
): { weight: number; level: number; reason: Reason } {
  const overall = masteryOf(m, category);
  const weight = WEIGHT[overall.level];
  for (let l = minLevel; l <= maxLevel; l++) {
    const c = masteryOf(m, category, l);
    if (c.level === 'proficient' || c.level === 'strong') continue;
    if (overall.level === 'none') return { weight, level: l, reason: { code: 'unpractised', level: l } };
    if (c.level === 'developing') return { weight, level: l, reason: { code: 'weak', n: c.accuracy ?? 0, level: l } };
    if (c.level === 'insufficient') return { weight, level: l, reason: { code: 'littleEvidence', n: c.n, level: l } };
    return { weight, level: l, reason: { code: 'frontier', level: l } };
  }
  return { weight, level: maxLevel, reason: { code: 'retention', level: maxLevel } };
}

/** The category that needs practice most: by weight, then the lower accuracy, then the order given (Home). */
export const mostNeeded = (m: MasteryMap, categories: readonly string[]): { category: string; reason: Reason } =>
  categories
    .map((category, i) => ({
      category,
      i,
      ...categoryNeed(m, category),
      accuracy: masteryOf(m, category).accuracy ?? 101,
    }))
    .sort((a, b) => b.weight - a.weight || a.accuracy - b.accuracy || a.i - b.i)[0];

/** Split n by weights: floor shares, then one each to the largest remainders (ties: earlier in `order`). */
export function allocate(weights: number[], n: number): number[] {
  const total = weights.reduce((a, b) => a + b, 0);
  if (n <= 0 || total <= 0) return weights.map(() => 0);
  const exact = weights.map((w) => (n * w) / total);
  const out = exact.map(Math.floor);
  let left = n - out.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => ({ i, r: x - Math.floor(x) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    out[i]++;
    left--;
  }
  return out;
}

const reviewReason = (e: ReviewEntry, now: number): Reason =>
  dueState(e, now) === 'overdue'
    ? { code: 'overdue', n: daysOverdue(e, now) }
    : e.flagged
      ? { code: 'flagged' }
      : { code: 'dueToday' };

/** Interleave reviews and new questions evenly (reviews first on ties). */
function interleave<A, B>(a: A[], b: B[]): (A | B)[] {
  const pos = [
    ...a.map((x, j) => ({ x: x as A | B, p: (j + 0.5) / a.length, k: 0 })),
    ...b.map((x, j) => ({ x: x as A | B, p: (j + 0.5) / b.length, k: 1 })),
  ];
  return pos.sort((u, v) => u.p - v.p || u.k - v.k).map((u) => u.x);
}

export function planSmart(
  cfg: SmartConfig,
  bank: ReviewEntry[],
  mastery: MasteryMap,
  allCategories: string[],
  seed: string,
  now = Date.now(),
): Plan {
  const cats = (cfg.categories.length ? allCategories.filter((c) => cfg.categories.includes(c)) : allCategories).filter(
    (c) => inSmartDomain(cfg.domain, c),
  );
  const inRange = (l: number) => l >= cfg.minLevel && l <= cfg.maxLevel;
  const due = dueEntries(bank, now).filter((e) => cats.includes(e.ref.category) && inRange(e.ref.difficulty));
  const nReview = Math.min(due.length, Math.round((cfg.count * cfg.reviewShare) / 100));
  const reviews: Slot[] = due
    .slice(0, nReview)
    .map((entry) => ({ kind: 'review', entry, reason: reviewReason(entry, now) }));
  const nNew = cfg.count - reviews.length;
  const evidence = cats.reduce((n, c) => n + masteryOf(mastery, c).n, 0);
  const rng = new Rng(`smart|${seed}`);
  const order = rng.shuffle(cats.slice());
  const levels: number[] = [];
  for (let l = cfg.minLevel; l <= cfg.maxLevel; l++) levels.push(l);
  const balancedFallback = cfg.adaptive && evidence < MIN_ADAPTIVE_EVIDENCE;
  const news: Slot[] = [];
  if (!cfg.adaptive || balancedFallback) {
    for (let i = 0; i < nNew && order.length; i++)
      news.push({
        kind: 'new',
        category: order[i % order.length],
        level: rng.pick(levels),
        reason: { code: 'balanced' },
      });
  } else {
    const needs = order.map((c) => categoryNeed(mastery, c, cfg.minLevel, cfg.maxLevel));
    const counts = allocate(
      needs.map((n) => n.weight),
      nNew,
    );
    // round-robin over the categories so a short session still spreads across them
    const left = counts.slice();
    while (news.length < nNew && left.some((x) => x > 0))
      order.forEach((c, i) => {
        if (left[i] > 0 && news.length < nNew) {
          left[i]--;
          news.push({ kind: 'new', category: c, level: needs[i].level, reason: needs[i].reason });
        }
      });
  }
  return { slots: interleave(reviews, news), balancedFallback, dueAvailable: due.length, evidence };
}

/** Exercise ids answered in the last RECENT_DAYS days (not offered again as new questions). */
export function recentIds(events: ReviewEvent[], now = Date.now()): Set<string> {
  return new Set(events.filter((e) => e.at >= now - RECENT_DAYS * DAY).map((e) => e.ref.id));
}

/** Load `n` exercises of a category and level: the published corpus first, generated in the browser when the corpus
 * cannot be read (offline and not downloaded). Never returns an id in `avoid`. */
export async function pickExercises(
  category: string,
  level: number,
  n: number,
  seed: string,
  avoid: Set<string>,
  /** Release X: only these exercise types */
  types: readonly string[] | null = null,
): Promise<Exercise[]> {
  if (n <= 0) return [];
  try {
    const got = await loadFromCorpus(category, level, n * 3 + 10, seed, types);
    const out = got.filter((e) => !avoid.has(e.id)).slice(0, n);
    if (out.length >= n) return out;
  } catch {
    /* offline and not downloaded: generate */
  }
  // before the app is stored on the device a lost connection can take the generators too: then there is no exercise
  const made = await generators().catch(() => null);
  if (!made) return [];
  return made
    .generateBatch({
      categoryId: category,
      difficulty: level as Difficulty,
      // one type among several: make enough to choose from
      quantity: types ? Math.min(100, n * 12) : n,
      seed: `${seed}|gen`,
      idPrefix: 'G-',
    })
    .exercises.filter((e) => !avoid.has(e.id) && (!types || types.includes(e.subcategory)))
    .slice(0, n);
}

export interface Materialized {
  exercises: Exercise[];
  reasons: Record<string, Reason>;
  /** planned exercises that could not be loaded (offline review of an exercise not downloaded, or changed) */
  missing: number;
}

/** Turn a plan into exercises, in plan order. */
export async function materialize(plan: Plan, seed: string, avoid: Set<string>): Promise<Materialized> {
  const used = new Set(avoid);
  const reasons: Record<string, Reason> = {};
  const exercises: (Exercise | null)[] = [];
  let missing = 0;
  // new questions grouped by category and level, so each group is one corpus read
  const groups = new Map<string, Slot[]>();
  for (const s of plan.slots)
    if (s.kind === 'new') {
      const k = `${s.category}|${s.level}`;
      groups.set(k, [...(groups.get(k) ?? []), s]);
    }
  // reviews are never in `avoid` (they are due on purpose)
  for (const s of plan.slots) if (s.kind === 'review') used.delete(s.entry.ref.id);
  const loaded = new Map<string, Exercise[]>();
  for (const [k, slots] of groups) {
    const [cat, lvl] = k.split('|');
    loaded.set(k, await pickExercises(cat, Number(lvl), slots.length, `${seed}|${k}`, used));
  }
  for (const s of plan.slots) {
    if (s.kind === 'review') {
      const r = await resolveRef(s.entry.ref);
      if (!r.ex || r.changed || used.has(r.ex.id)) {
        missing++;
        continue;
      }
      used.add(r.ex.id);
      reasons[r.ex.id] = s.reason;
      exercises.push(r.ex);
    } else {
      const list = loaded.get(`${s.category}|${s.level}`)!;
      let ex = list.shift();
      while (ex && used.has(ex.id)) ex = list.shift();
      if (!ex) {
        missing++;
        continue;
      }
      used.add(ex.id);
      reasons[ex.id] = s.reason;
      exercises.push(ex);
    }
  }
  return { exercises: exercises.filter((e): e is Exercise => !!e), reasons, missing };
}

/** Exercises for a set of bank entries (review selected / all due / a category), in the given order. */
export async function reviewExercises(entries: ReviewEntry[], now = Date.now()): Promise<Materialized> {
  const reasons: Record<string, Reason> = {};
  const exercises: Exercise[] = [];
  let missing = 0;
  for (const e of entries) {
    const r = await resolveRef(e.ref);
    if (!r.ex || r.changed || reasons[r.ex.id]) {
      missing++;
      continue;
    }
    reasons[r.ex.id] = dueState(e, now) === 'upcoming' ? { code: 'selected' } : reviewReason(e, now);
    exercises.push(r.ex);
  }
  return { exercises, reasons, missing };
}

/** Release X (D-87): the exercises of planned practice steps (category, level and types), each with its reason. */
export async function practiceExercises(
  specs: readonly (PracticeSpec & { reason: Reason })[],
  seed: string,
  avoid: Set<string>,
): Promise<Materialized> {
  const used = new Set(avoid);
  const reasons: Record<string, Reason> = {};
  const exercises: Exercise[] = [];
  let missing = 0;
  for (const s of specs) {
    const key = `${seed}|${s.category}|${s.level}|${s.types?.join('+') ?? '*'}`;
    let got = await pickExercises(s.category, s.level, s.n, key, used, s.types);
    // everything of this type was answered lately: a repetition is better than no exercise
    if (got.length < s.n) {
      const own = new Set([...exercises, ...got].map((e) => e.id));
      got = [...got, ...(await pickExercises(s.category, s.level, s.n - got.length, `${key}|2`, own, s.types))];
    }
    missing += s.n - got.length;
    for (const ex of got) {
      used.add(ex.id);
      reasons[ex.id] = s.reason;
      exercises.push(ex);
    }
  }
  return { exercises, reasons, missing };
}
