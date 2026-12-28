// B12: linear programmes in exact fractions. Two variables: every corner of the region, whether an optimum exists and
// where. Up to 4 variables: the simplex method, tableau by tableau.
import { Rat } from '../core/rational.ts';
import type { Mat } from '../core/matrix.ts';
import type { Pt } from '../viz/numeric.ts';
import { bad, latinDigits, ok, ratOf, say, type Read, type Reader } from './read.ts';

// ---------------------------------------------------------------- reading
export type Rel = '<=' | '>=' | '=';
/** a · x rel c */
export interface Constraint {
  a: Rat[];
  rel: Rel;
  c: Rat;
}
interface Linear {
  a: Rat[];
  c: Rat;
}
export const MAX_CONSTRAINTS = 6;
const MAX_LINE = 200;

/** "3x - 1/2 y + 4": numbers with at most 6 digits above and below the fraction line. Null if it is not linear. */
export function linear(text: string, vars: readonly string[]): Linear | null {
  if (text.length > MAX_LINE) return null;
  const raw = latinDigits(text);
  if (/[\d.]\s+[\d.]/.test(raw)) return null; // "2 3" is not 23
  const s = raw.replace(/\s+/g, '');
  const term = /([+-]?)(\d{1,6}(?:\/\d{1,6}|\.\d{1,6})?)?(\*?)(?:(x[1-4]|[a-z])(?:\/(\d{1,6}))?)?/y;
  const out: Linear = { a: vars.map(() => Rat.ZERO), c: Rat.ZERO };
  for (let first = true; first || term.lastIndex < s.length; first = false) {
    const m = term.exec(s);
    if (!m || (!m[2] && !m[4]) || (m[3] && !(m[2] && m[4])) || (!first && !m[1])) return null;
    let v = m[2] ? ratOf(m[2]) : Rat.ONE;
    if (m[5] && v) v = Number(m[5]) === 0 ? null : v.div(Number(m[5]));
    if (!v) return null;
    if (m[1] === '-') v = v.neg();
    if (m[4]) {
      const i = vars.indexOf(m[4]);
      if (i < 0) return null;
      out.a[i] = out.a[i].add(v);
    } else out.c = out.c.add(v);
  }
  return out;
}

/** The function to optimise: linear, without a constant. */
export const objective =
  (vars: readonly string[]): Reader<Rat[]> =>
  (text) => {
    if (!text.trim()) return bad('labs.err.empty');
    const r = linear(text, vars);
    if (!r)
      return say(
        `Write a sum such as 3${vars[0]} + 2${vars[1]}, with at most 6 digits in a number.`,
        `اكتب مجموعًا مثل \u20663${vars[0]} + 2${vars[1]}\u2069، ولا تزد أرقام العدد على 6.`,
      );
    return r.c.isZero()
      ? ok(r.a)
      : say(
          'Leave out the constant; it does not change where the optimum lies.',
          'احذف الحد الثابت، فهو لا يغيّر موضع الحل الأمثل.',
        );
  };

const REL: Record<string, Rel> = { '<=': '<=', '=<': '<=', '≤': '<=', '>=': '>=', '=>': '>=', '≥': '>=', '=': '=' };
/** One constraint per line; terms may stand on both sides. */
export const constraints =
  (vars: readonly string[]): Reader<Constraint[]> =>
  (text): Read<Constraint[]> => {
    if (text.length > 1000) return bad('labs.err.long', { n: 1000 });
    const lines = text
      .split(/[\n;؛]/)
      .map((l, i) => ({ l: l.trim(), i: i + 1 }))
      .filter((x) => x.l);
    if (!lines.length) return bad('labs.err.empty');
    if (lines.length > MAX_CONSTRAINTS)
      return say(
        `At most ${MAX_CONSTRAINTS} constraints; there are ${lines.length}.`,
        `الحد الأقصى ${MAX_CONSTRAINTS} قيود، والموجود ${lines.length}.`,
      );
    const out: Constraint[] = [];
    for (const { l, i } of lines) {
      const parts = l.split(/(<=|>=|=<|=>|≤|≥|<|>|=)/);
      if (parts.length === 3 && !(parts[1] in REL))
        return say(
          `Line ${i}: use <= or >=. Without its border the region may have no best point.`,
          `السطر ${i}: استعمل \u2066<=\u2069 أو \u2066>=\u2069. فدون الحافة قد لا توجد نقطة مثلى في المنطقة.`,
        );
      const [L, R] = parts.length === 3 ? [linear(parts[0], vars), linear(parts[2], vars)] : [null, null];
      if (!L || !R)
        return say(
          `Line ${i} is not a linear constraint such as 2${vars[0]} + ${vars[1]} <= 8 (at most 6 digits in a number).`,
          `السطر ${i} ليس قيدًا خطيًا مثل \u20662${vars[0]} + ${vars[1]} <= 8\u2069 (لا تزد أرقام العدد على 6).`,
        );
      out.push({ a: L.a.map((x, k) => x.sub(R.a[k])), rel: REL[parts[1]], c: R.c.sub(L.c) });
    }
    return ok(out);
  };

// ---------------------------------------------------------------- two variables
export type P2 = [Rat, Rat];
const at = (a: Rat[], p: P2) => a[0].mul(p[0]).add(a[1].mul(p[1]));
const holds = (k: Constraint, p: P2) => {
  const s = at(k.a, p).cmp(k.c);
  return k.rel === '<=' ? s <= 0 : k.rel === '>=' ? s >= 0 : s === 0;
};
export interface Corner {
  p: P2;
  z: Rat;
  /** the lines that meet here: number of the constraint, −1 for x = 0, −2 for y = 0 */
  on: number[];
}
export interface Solved {
  /** along the border, anticlockwise */
  corners: Corner[];
  /** the outermost directions in which the region goes on without end */
  rays: P2[];
  /** all: the objective is 0 everywhere · edge: two best corners · ray: one best corner and a border without end */
  status: 'empty' | 'unbounded' | 'one' | 'edge' | 'ray' | 'all';
  best: Rat | null;
  /** indices of the best corners */
  at: number[];
  /** the direction in which the objective improves for ever (unbounded) or stays the best (ray) */
  dir: P2 | null;
}
const AXES: Constraint[] = [
  { a: [Rat.ONE, Rat.ZERO], rel: '>=', c: Rat.ZERO },
  { a: [Rat.ZERO, Rat.ONE], rel: '>=', c: Rat.ZERO },
];

/** Best value of obj over { x ≥ 0, y ≥ 0, constraints }. No straight line fits into that region, so it has a corner
 *  unless it is empty, and an objective that cannot improve for ever takes its best value in a corner. */
export function solveTwo(obj: Rat[], goal: 'max' | 'min', given: Constraint[]): Solved {
  const all = [...given, ...AXES];
  const name = (i: number) => (i < given.length ? i : given.length - i - 1);
  const corners: Corner[] = [];
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) {
      const [s, t] = [all[i], all[j]];
      const d = s.a[0].mul(t.a[1]).sub(s.a[1].mul(t.a[0]));
      if (d.isZero()) continue;
      const p: P2 = [s.c.mul(t.a[1]).sub(s.a[1].mul(t.c)).div(d), s.a[0].mul(t.c).sub(s.c.mul(t.a[0])).div(d)];
      if (corners.some((q) => q.p[0].eq(p[0]) && q.p[1].eq(p[1])) || !all.every((k) => holds(k, p))) continue;
      const on = all.flatMap((k, n) => (!k.a.every((x) => x.isZero()) && at(k.a, p).eq(k.c) ? [name(n)] : []));
      corners.push({ p, z: at(obj, p), on });
    }
  if (!corners.length) return { corners, rays: [], status: 'empty', best: null, at: [], dir: null };
  corners.sort((q, r) => q.p[0].cmp(r.p[0]) || q.p[1].cmp(r.p[1]));
  const [f, l] = [corners[0].p, corners[corners.length - 1].p];
  const above = (p: P2) =>
    l[0]
      .sub(f[0])
      .mul(p[1].sub(f[1]))
      .cmp(l[1].sub(f[1]).mul(p[0].sub(f[0]))) > 0;
  const ordered = [...corners.filter((q) => !above(q.p)), ...corners.filter((q) => above(q.p)).reverse()];

  // directions d with p + t·d in the region for every t ≥ 0; the outermost ones run along a border line
  const cone = all.map((k) => ({ ...k, c: Rat.ZERO }));
  const rays: P2[] = [];
  for (const k of cone)
    for (const d of [
      [k.a[1], k.a[0].neg()],
      [k.a[1].neg(), k.a[0]],
    ] as P2[]) {
      const size = d[0].abs().add(d[1].abs());
      if (size.isZero() || !cone.every((q) => holds(q, d))) continue;
      const [p, q] = [d[0].div(size), d[1].div(size)];
      const whole = Rat.of(p.d > q.d ? p.d : q.d); // |p| + |q| = 1, so this makes the smallest whole numbers
      const u: P2 = [p.mul(whole), q.mul(whole)];
      if (!rays.some((r) => r[0].eq(u[0]) && r[1].eq(u[1]))) rays.push(u);
    }
  const s = goal === 'max' ? 1 : -1;
  const up = rays.find((r) => at(obj, r).sign() * s > 0);
  if (up) return { corners: ordered, rays, status: 'unbounded', best: null, at: [], dir: up };
  const best = ordered.map((q) => q.z).reduce((x, y) => (y.cmp(x) * s > 0 ? y : x));
  const where = ordered.flatMap((q, i) => (q.z.eq(best) ? [i] : []));
  const flat = rays.find((r) => at(obj, r).isZero()) ?? null;
  const status = obj.every((x) => x.isZero()) ? 'all' : where.length > 1 ? 'edge' : flat ? 'ray' : 'one';
  return { corners: ordered, rays, status, best, at: where, dir: status === 'ray' ? flat : null };
}

export interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
/** Two points of the line a·x + b·y = c at opposite borders of a rectangle, for drawing only. */
export const across = (box: Box, a: number, b: number, c: number): Pt[] =>
  b === 0 ? [box.y0, box.y1].map((y) => ({ x: c / a, y })) : [box.x0, box.x1].map((x) => ({ x, y: (c - a * x) / b }));

/** The part of a rectangle that satisfies the constraints, for drawing only. */
export function clipTo(box: Box, given: Constraint[]): Pt[] {
  let pts: Pt[] = [
    { x: box.x0, y: box.y0 },
    { x: box.x1, y: box.y0 },
    { x: box.x1, y: box.y1 },
    { x: box.x0, y: box.y1 },
  ];
  const cut = (a: number, b: number, c: number) => {
    const g = (p: Pt) => a * p.x + b * p.y - c;
    const eps = 1e-9 * (Math.abs(a) + Math.abs(b) + Math.abs(c));
    pts = pts.flatMap((p, i) => {
      const q = pts[(i + 1) % pts.length];
      const [u, v] = [g(p), g(q)];
      const out = u <= eps ? [p] : [];
      if ((u < -eps && v > eps) || (u > eps && v < -eps))
        out.push({ x: p.x + ((q.x - p.x) * u) / (u - v), y: p.y + ((q.y - p.y) * u) / (u - v) });
      return out;
    });
  };
  for (const k of [...given, ...AXES]) {
    const [a, b, c] = [k.a[0].toNumber(), k.a[1].toNumber(), k.c.toNumber()];
    if (k.rel !== '>=') cut(a, b, c);
    if (k.rel !== '<=') cut(-a, -b, -c);
  }
  return pts;
}

// ---------------------------------------------------------------- simplex
export type PivotRule = 'bland' | 'largest';
export interface Tableau {
  /** one row per constraint, then the row of z; columns: variables, slack variables, right-hand side */
  t: Mat;
  /** the variable of each row, counted from 0; slack variables follow the variables */
  basis: number[];
  enter: number | null;
  leave: number | null;
  /** right-hand side divided by the entry of the entering column; null where that entry is not positive */
  ratios: (Rat | null)[];
}
export interface Simplex {
  steps: Tableau[];
  /** optimal, with a statement about further best points · cycle: the basis of step `back` has come again */
  end: { k: 'optimal'; other: 'no' | 'yes' | 'maybe' } | { k: 'unbounded'; col: number } | { k: 'cycle'; back: number };
  x: Rat[];
  z: Rat;
}

/** The rows a · x ≤ b with b ≥ 0, or the first constraint that does not allow a start in the origin. */
export function standardRows(given: Constraint[]): { ok: true; a: Rat[][]; b: Rat[] } | { ok: false; line: number } {
  const a: Rat[][] = [];
  const b: Rat[] = [];
  for (const [i, k] of given.entries()) {
    const flip = k.rel === '>=';
    const c = flip ? k.c.neg() : k.c;
    if (k.rel === '=' || c.sign() < 0) return { ok: false, line: i + 1 };
    a.push(flip ? k.a.map((x) => x.neg()) : k.a);
    b.push(c);
  }
  return { ok: true, a, b };
}

/** Maximises c · x under a · x ≤ b, x ≥ 0 with b ≥ 0. `bland` takes the first variable that improves z and never meets
 *  a basis twice; `largest` takes the one that improves z fastest and may go in a circle, which is noticed. So no basis
 *  is left twice: with 4 variables and 6 constraints there are at most 210 of them. */
export function simplex(c: Rat[], a: Rat[][], b: Rat[], rule: PivotRule): Simplex {
  const [m, n] = [a.length, c.length];
  const rhs = n + m;
  const t: Mat = a.map((r, i) => [...r, ...a.map((_, j) => (i === j ? Rat.ONE : Rat.ZERO)), b[i]]);
  t.push([...c.map((x) => x.neg()), ...a.map(() => Rat.ZERO), Rat.ZERO]);
  const basis = a.map((_, i) => n + i);
  const steps: Tableau[] = [];
  const seen = new Map<string, number>();
  const done = (end: Simplex['end']): Simplex => {
    const x = c.map(() => Rat.ZERO);
    basis.forEach((v, i) => {
      if (v < n) x[v] = t[i][rhs];
    });
    return { steps, end, x, z: t[m][rhs] };
  };
  const ratiosOf = (col: number) => basis.map((_, i) => (t[i][col].sign() > 0 ? t[i][rhs].div(t[i][col]) : null));
  const columns = Array.from({ length: rhs }, (_, j) => j);
  for (;;) {
    const key = [...basis].sort((p, q) => p - q).join();
    const back = seen.get(key);
    let enter: number | null = null;
    let leave: number | null = null;
    let ratios: (Rat | null)[] = basis.map(() => null);
    if (back === undefined) {
      const better = columns.filter((j) => t[m][j].sign() < 0);
      if (better.length)
        enter = rule === 'bland' ? better[0] : better.reduce((p, q) => (t[m][q].cmp(t[m][p]) < 0 ? q : p));
      if (enter !== null) ratios = ratiosOf(enter);
      for (const [i, r] of ratios.entries()) {
        if (!r) continue;
        const s = leave === null ? -1 : r.cmp(ratios[leave]!);
        if (s < 0 || (s === 0 && basis[i] < basis[leave!])) leave = i;
      }
    }
    steps.push({ t: t.map((r) => r.slice()), basis: basis.slice(), enter, leave, ratios });
    if (back !== undefined) return done({ k: 'cycle', back });
    seen.set(key, steps.length - 1);
    if (enter === null) {
      const free = columns.filter((j) => !basis.includes(j) && t[m][j].isZero());
      // moving along such a column keeps z; it leads to another point unless its length is 0
      const moves = free.some((j) => !ratiosOf(j).some((r) => r?.isZero()));
      return done({ k: 'optimal', other: !free.length ? 'no' : moves ? 'yes' : 'maybe' });
    }
    if (leave === null) return done({ k: 'unbounded', col: enter });
    const pivot = t[leave][enter];
    const row = t[leave].map((x) => x.div(pivot));
    for (let i = 0; i <= m; i++) {
      const g = t[i][enter];
      t[i] = i === leave ? row : g.isZero() ? t[i] : t[i].map((x, j) => x.sub(g.mul(row[j])));
    }
    basis[leave] = enter;
  }
}
