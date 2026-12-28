// Algevia 3.0 Release E (D-67): the numerical methods behind the graphing tools. Every approximation here is named
// and bounded (fixed sample counts, iteration caps), and the interface says which method produced a number.

export type F = (x: number) => number;
export interface Pt {
  x: number;
  y: number;
}

/**
 * Sample f on [x0, x1] at n + 1 evenly spaced points, split into connected pieces. A piece ends where f is undefined
 * or not finite, or where it jumps by more than `jump` between neighbours and the midpoint does not lie between them
 * (a pole such as tan or 1/x, or a jump), so no false vertical line is drawn across an asymptote.
 */
export function samplePieces(f: F, x0: number, x1: number, n = 600, jump = Infinity): Pt[][] {
  const pieces: Pt[][] = [];
  let cur: Pt[] = [];
  let prev: Pt | null = null;
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const y = f(x);
    if (!Number.isFinite(y)) {
      if (cur.length) pieces.push(cur);
      cur = [];
      prev = null;
      continue;
    }
    const p = { x, y };
    if (prev && Math.abs(y - prev.y) > jump) {
      // a steep but continuous stretch has its midpoint between its neighbours; a pole or jump does not
      const ym = f((prev.x + x) / 2);
      if (!(Number.isFinite(ym) && ym >= Math.min(y, prev.y) && ym <= Math.max(y, prev.y))) {
        if (cur.length) pieces.push(cur);
        cur = [];
      }
    }
    cur.push(p);
    prev = p;
  }
  if (cur.length) pieces.push(cur);
  return pieces;
}

/** Bisection on [a, b] where f(a) and f(b) have opposite signs: at most 200 halvings, stops below 1e-13·(1+|x|). */
export function bisect(f: F, a: number, b: number): number {
  let fa = f(a);
  for (let k = 0; k < 200; k++) {
    const m = (a + b) / 2;
    if (b - a <= 1e-13 * (1 + Math.abs(m))) return m;
    const fm = f(m);
    if (fm === 0) return m;
    if (Math.sign(fm) === Math.sign(fa)) {
      a = m;
      fa = fm;
    } else b = m;
  }
  return (a + b) / 2;
}

/**
 * Roots of f on [x0, x1]: a scan at `n` steps finds every sign change, refined by bisection; a sign change across a
 * pole (|f| large at the refined point) is discarded. Exact zeros of the scan are kept. A root where f touches zero
 * without crossing (x² at 0) is a local minimum of |f| whose refined value is zero within what floating point can
 * tell apart there (`touchesZero`) — stated in the interface.
 */
export function roots(f: F, x0: number, x1: number, n = 4000): number[] {
  const out: number[] = [];
  const xs = Array.from({ length: n + 1 }, (_, i) => x0 + ((x1 - x0) * i) / n);
  const ys = xs.map(f);
  const push = (r: number) => {
    if (!out.some((q) => Math.abs(q - r) <= 1e-9 * (1 + Math.abs(r)))) out.push(r);
  };
  for (let i = 0; i <= n; i++) {
    const y = ys[i];
    if (!Number.isFinite(y)) continue;
    if (y === 0) {
      push(xs[i]);
      continue;
    }
    if (i < n && Number.isFinite(ys[i + 1]) && ys[i + 1] !== 0 && Math.sign(y) !== Math.sign(ys[i + 1])) {
      const r = bisect(f, xs[i], xs[i + 1]);
      const fr = f(r);
      const scale = Math.max(Math.abs(y), Math.abs(ys[i + 1]));
      if (Number.isFinite(fr) && Math.abs(fr) <= Math.max(1e-6, 1e-3 * scale)) push(r);
    }
    if (i > 0 && i < n) {
      const a = Math.abs(ys[i - 1]);
      const c = Math.abs(ys[i + 1]);
      const crossing = Math.sign(ys[i - 1]) !== Math.sign(y) || Math.sign(ys[i + 1]) !== Math.sign(y);
      if (!crossing && Number.isFinite(a) && Number.isFinite(c) && Math.abs(y) <= a && Math.abs(y) <= c) {
        // golden-section refinement of a local minimum of |f| (a possible touching root)
        const m = minimize((x) => Math.abs(f(x)), xs[i - 1], xs[i + 1]);
        if (touchesZero(f, m, Math.max(a, c), xs[i + 1] - xs[i])) push(m);
      }
    }
  }
  return out.sort((a, b) => a - b);
}

/**
 * Release M (D-75): is the local minimum of |f| at m a root that touches zero? The value there is compared with what
 * a true touching root would leave after refinement, measured at m itself instead of a fixed 10⁻⁹ (which missed the
 * touching root of 10⁸x² − 0.6·10⁸x + 0.09·10⁸, whose rounding noise is about 10⁻⁸, and called the minimum 10⁻¹² of
 * x² + 10⁻¹² a root):
 * - the rounding noise of f near m: the spread of f over 49 points 4 units in the last place apart;
 * - the curvature k ≈ (largest neighbour of the scan) / h², times the squared position error of the refinement,
 *   (16 ulp)², the most a flat minimum can be located by comparing values.
 * A minimum above 64 times their sum is a positive minimum, not a root.
 */
export function touchesZero(f: F, m: number, neighbour: number, h: number): boolean {
  const fm = Math.abs(f(m));
  if (fm === 0) return true;
  if (!Number.isFinite(fm)) return false;
  const ulp = Number.EPSILON * Math.max(1, Math.abs(m));
  let noise = 0;
  for (let j = -24; j <= 24; j++) {
    const v = f(m + j * 4 * ulp);
    if (Number.isFinite(v)) noise = Math.max(noise, Math.abs(v - f(m)));
  }
  const k = neighbour / (h * h);
  return fm <= 64 * (noise + k * (16 * ulp) ** 2);
}

/** Golden-section search for a minimum of g on [a, b] (100 steps). */
export function minimize(g: F, a: number, b: number): number {
  const r = (Math.sqrt(5) - 1) / 2;
  let c = b - r * (b - a);
  let d = a + r * (b - a);
  for (let k = 0; k < 100; k++) {
    if (g(c) < g(d)) b = d;
    else a = c;
    c = b - r * (b - a);
    d = a + r * (b - a);
  }
  return (a + b) / 2;
}

export type Rule = 'left' | 'right' | 'mid' | 'trapezoid' | 'simpson';
/** Composite rule with n subintervals (Simpson needs an even n; an odd n is raised by one). */
export function integrate(f: F, a: number, b: number, n: number, rule: Rule): number {
  if (rule === 'simpson' && n % 2) n++;
  const h = (b - a) / n;
  let s = 0;
  switch (rule) {
    case 'left':
      for (let i = 0; i < n; i++) s += f(a + i * h);
      return s * h;
    case 'right':
      for (let i = 1; i <= n; i++) s += f(a + i * h);
      return s * h;
    case 'mid':
      for (let i = 0; i < n; i++) s += f(a + (i + 0.5) * h);
      return s * h;
    case 'trapezoid':
      s = (f(a) + f(b)) / 2;
      for (let i = 1; i < n; i++) s += f(a + i * h);
      return s * h;
    case 'simpson':
      s = f(a) + f(b);
      for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * f(a + i * h);
      return (s * h) / 3;
  }
}

/**
 * Reference value of ∫ₐᵇ f by adaptive Simpson (tolerance 1e-10, depth ≤ 40, at most 200,000 evaluations). Returns
 * NaN when f is undefined somewhere it is evaluated or the budget runs out — the interface then says so.
 */
export function adaptiveSimpson(f: F, a: number, b: number, tol = 1e-10): number {
  let budget = 200_000;
  const simpson = (x0: number, x1: number, f0: number, fm: number, f1: number) => ((x1 - x0) / 6) * (f0 + 4 * fm + f1);
  const rec = (
    x0: number,
    x1: number,
    f0: number,
    fm: number,
    f1: number,
    whole: number,
    eps: number,
    d: number,
  ): number => {
    const m = (x0 + x1) / 2;
    const lm = (x0 + m) / 2;
    const rm = (m + x1) / 2;
    budget -= 2;
    if (budget < 0) return NaN;
    const flm = f(lm);
    const frm = f(rm);
    const left = simpson(x0, m, f0, flm, fm);
    const right = simpson(m, x1, fm, frm, f1);
    if (d <= 0 || Math.abs(left + right - whole) <= 15 * eps) return left + right + (left + right - whole) / 15;
    return rec(x0, m, f0, flm, fm, left, eps / 2, d - 1) + rec(m, x1, fm, frm, f1, right, eps / 2, d - 1);
  };
  const f0 = f(a);
  const f1 = f(b);
  const fm = f((a + b) / 2);
  const v = rec(a, b, f0, fm, f1, simpson(a, b, f0, fm, f1), tol, 40);
  return Number.isFinite(v) ? v : NaN;
}

/** Rectangles / trapezoids of a rule, for drawing exactly what is summed. */
export function ruleShapes(f: F, a: number, b: number, n: number, rule: Rule): Pt[][] {
  const h = (b - a) / n;
  const shapes: Pt[][] = [];
  for (let i = 0; i < n; i++) {
    const x0 = a + i * h;
    const x1 = x0 + h;
    if (rule === 'trapezoid' || rule === 'simpson') {
      shapes.push([
        { x: x0, y: 0 },
        { x: x0, y: f(x0) },
        { x: x1, y: f(x1) },
        { x: x1, y: 0 },
      ]);
    } else {
      const y = f(rule === 'left' ? x0 : rule === 'right' ? x1 : x0 + h / 2);
      shapes.push([
        { x: x0, y: 0 },
        { x: x0, y },
        { x: x1, y },
        { x: x1, y: 0 },
      ]);
    }
  }
  return shapes;
}

/** f(x₀ ± h) for h = 10⁻¹ … 10⁻ᵏ: the table a limit is read from (the value at x₀ itself may be undefined). */
export function limitTable(f: F, x0: number, k = 6): { h: number; left: number; right: number }[] {
  return Array.from({ length: k }, (_, i) => {
    const h = 10 ** -(i + 1);
    return { h, left: f(x0 - h), right: f(x0 + h) };
  });
}

/** Keeps a line drawable whose values are huge: outside lo…hi it runs along the border. The points where it crosses the
 *  border are added, so that the part inside keeps its slope (moving only the end points would bend a steep line). */
export function withinBand(pts: readonly Pt[], lo: number, hi: number): Pt[] {
  const out: Pt[] = [];
  pts.forEach((q, i) => {
    const p = pts[i - 1];
    if (p && Number.isFinite(q.y - p.y))
      for (const b of q.y > p.y ? [lo, hi] : [hi, lo])
        if (Math.min(p.y, q.y) < b && b < Math.max(p.y, q.y))
          out.push({ x: p.x + ((b - p.y) / (q.y - p.y)) * (q.x - p.x), y: b });
    out.push({ x: q.x, y: Math.max(lo, Math.min(hi, q.y)) });
  });
  return out;
}

/** "Nice" tick positions covering [lo, hi] (about `target` ticks, steps of 1, 2 or 5 × 10ᵏ). */
export function ticks(lo: number, hi: number, target = 8): number[] {
  if (!(hi > lo)) return [];
  const raw = (hi - lo) / target;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(+v.toPrecision(12));
  return out;
}

/** A number for display: up to `sig` significant digits, no trailing zeros, −0 shown as 0. */
export function fmt(v: number, sig = 6): string {
  if (!Number.isFinite(v)) return Number.isNaN(v) ? '—' : v > 0 ? '∞' : '−∞';
  if (Object.is(v, -0) || Math.abs(v) < 1e-12) return '0';
  const s =
    Math.abs(v) >= 1e6 || Math.abs(v) < 1e-4
      ? v.toExponential(sig - 1).replace(/\.?0+e/, 'e')
      : String(+v.toPrecision(sig));
  return s.replace(/-/g, '−');
}
/** The sign before a value shown with `fmt`: "=" only when no digit is lost. */
export const eqTex = (v: number, sig = 6): '=' | '\\approx' =>
  v === 0 || (Math.abs(v) >= 1e-12 && Math.abs(+v.toPrecision(sig) - v) <= 1e-12 * Math.abs(v)) ? '=' : '\\approx';

// ------------------------------------------------------------------ domain over the view (Release Q, D-79)
/** One interval of the domain: `closedLo`/`closedHi` say whether the end belongs to it; `edgeLo`/`edgeHi` say that the
 * interval is only cut by the edge of the view (the domain may continue beyond it). */
export interface DomainPiece {
  lo: number;
  hi: number;
  closedLo: boolean;
  closedHi: boolean;
  edgeLo: boolean;
  edgeHi: boolean;
}
export interface Domain {
  pieces: DomainPiece[];
  /** Vertical asymptotes inside the view (|f| grows without bound on both sides; not in the domain). */
  poles: number[];
  /** Finite jumps inside the view (the function stays defined). */
  jumps: number[];
}

const defined = (f: F, x: number) => Number.isFinite(f(x));
/** A located boundary, rounded to 10 significant digits (exact boundaries such as 2 or 0 come out exactly). */
const snap = (x: number) => (Math.abs(x) < 1e-9 ? 0 : +x.toPrecision(10));

/** Boundary between a defined point `d` and an undefined point `u`: 80 halvings on "is f defined here". */
function definedEdge(f: F, d: number, u: number): { at: number; closed: boolean } {
  for (let i = 0; i < 80; i++) {
    const m = (d + u) / 2;
    if (m === d || m === u) break;
    if (defined(f, m)) d = m;
    else u = m;
  }
  const s = snap(d);
  return defined(f, s) ? { at: s, closed: true } : { at: snap(u), closed: false };
}

/**
 * The domain of f within [x0, x1], read from n + 1 samples (Release Q, D-79): maximal runs of samples where f is a
 * finite number, each end located by bisection on definedness; inside a run, a jump that the sampling sees (the same
 * test as samplePieces) is located by bisection on the larger half-jump and called a pole when |f| exceeds 1e8 next
 * to it (tan x at π/2, 1/x at 0), else a finite jump. A sampling method: features narrower than (x1 − x0)/n can be
 * missed, so the interface calls the result "over the view".
 */
export function domainOver(f: F, x0: number, x1: number, n = 800, jump = Infinity): Domain {
  const xs = Array.from({ length: n + 1 }, (_, i) => x0 + ((x1 - x0) * i) / n);
  const ys = xs.map((x) => f(x));
  const ok = ys.map((y) => Number.isFinite(y));
  const pieces: DomainPiece[] = [];
  const poles: number[] = [];
  const jumps: number[] = [];
  let i = 0;
  while (i <= n) {
    if (!ok[i]) {
      i++;
      continue;
    }
    const start = i;
    while (i < n && ok[i + 1]) i++;
    const end = i;
    const lo = start === 0 ? { at: x0, closed: true } : definedEdge(f, xs[start], xs[start - 1]);
    const hi = end === n ? { at: x1, closed: true } : definedEdge(f, xs[end], xs[end + 1]);
    // split the run at poles
    let cur = { lo: lo.at, closedLo: lo.closed, edgeLo: start === 0 };
    for (let k = start; k < end; k++) {
      const ya = ys[k];
      const yb = ys[k + 1];
      if (!(Math.abs(yb - ya) > jump)) continue;
      const ym = f((xs[k] + xs[k + 1]) / 2);
      if (Number.isFinite(ym) && ym >= Math.min(ya, yb) && ym <= Math.max(ya, yb)) continue;
      let a = xs[k];
      let b = xs[k + 1];
      let undef: number | null = null;
      for (let it = 0; it < 80; it++) {
        const m = (a + b) / 2;
        if (m === a || m === b) break;
        const fm = f(m);
        if (!Number.isFinite(fm)) {
          undef = m;
          break;
        }
        if (Math.abs(fm - f(a)) >= Math.abs(f(b) - fm)) b = m;
        else a = m;
      }
      const at = snap(undef ?? (a + b) / 2);
      const big = Math.max(Math.abs(f(a)), Math.abs(f(b)));
      if (undef !== null || !defined(f, at) || big > 1e8) {
        poles.push(at);
        pieces.push({ ...cur, hi: at, closedHi: false, edgeHi: false });
        cur = { lo: at, closedLo: false, edgeLo: false };
      } else jumps.push(at);
    }
    pieces.push({ ...cur, hi: hi.at, closedHi: hi.closed, edgeHi: end === n });
    i = end + 1;
  }
  // a single excluded point between two runs (1/x when 0 is a sample) is a pole when |f| grows without bound next to it
  for (let k = 0; k + 1 < pieces.length; k++) {
    const at = pieces[k].hi;
    if (at !== pieces[k + 1].lo || poles.includes(at)) continue;
    const h = 1e-9 * (1 + Math.abs(at));
    if (Math.max(Math.abs(f(at - h)), Math.abs(f(at + h))) > 1e6) poles.push(at);
  }
  poles.sort((a, b) => a - b);
  return { pieces: pieces.filter((p) => p.hi > p.lo || (p.closedLo && p.closedHi)), poles, jumps };
}
