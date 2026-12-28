// B12: gradient descent on a function of one or two variables, and the level curves it is drawn on. Decimal arithmetic.
import { derivative, evaluate, type Node } from '../viz/expr.ts';
import type { Pt } from '../viz/numeric.ts';

export interface DescentRow {
  p: number[];
  f: number;
  g: number[];
}
export interface Descent {
  rows: DescentRow[];
  /** steps: all steps done · flat: every part of the gradient is 0 to ten decimal places · circle: an earlier point has
   *  come again · far: a coordinate passed 10⁶ or the value 10¹² and the first one · gap: the function or its gradient is not defined at
   *  the last point */
  end: 'steps' | 'flat' | 'circle' | 'far' | 'gap';
  /** the first step after which the value was larger than before */
  rise: number | null;
  gradient: Node[];
}
export const MAX_STEPS = 100;

export function descend(f: Node, vars: readonly string[], start: number[], rate: number, steps: number): Descent {
  const gradient = vars.map((v) => derivative(f, v));
  const rows: DescentRow[] = [];
  let p = start;
  let rise: number | null = null;
  const done = (end: Descent['end']): Descent => ({ rows, end, rise, gradient });
  for (let k = 0; ; k++) {
    const env = Object.fromEntries(vars.map((v, i) => [v, p[i]]));
    const row = { p, f: evaluate(f, env), g: gradient.map((d) => evaluate(d, env)) };
    rows.push(row);
    if (![row.f, ...row.g].every(Number.isFinite)) return done('gap');
    if (rise === null && k > 0 && row.f > rows[k - 1].f + 1e-12 * Math.abs(row.f)) rise = k;
    if (row.g.every((x) => Math.abs(x) < 5e-11)) return done('flat');
    const large = Math.max(1e12, Math.abs(rows[0].f)); // a high start is no divergence
    if (p.some((x) => Math.abs(x) > 1e6) || Math.abs(row.f) > large) return done('far');
    const apart = (q: number[], rel: number) => p.some((x, i) => Math.abs(x - q[i]) > rel * (1 + Math.abs(x)));
    if (k > 1 && apart(rows[k - 1].p, 1e-6) && rows.slice(0, k - 1).some((r) => !apart(r.p, 1e-13)))
      return done('circle');
    if (k >= Math.min(steps, MAX_STEPS)) return done('steps');
    p = p.map((x, i) => x - rate * row.g[i]);
  }
}

/** The curves f = level in a rectangle, by marching squares on an n × n grid: joined pieces for each level. */
export function levelCurves(
  f: (x: number, y: number) => number,
  box: { x0: number; x1: number; y0: number; y1: number },
  levels: number[],
  n = 64,
): Pt[][][] {
  const X = (i: number) => box.x0 + ((box.x1 - box.x0) * i) / n;
  const Y = (j: number) => box.y0 + ((box.y1 - box.y0) * j) / n;
  const v = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => f(X(i), Y(j))));
  return levels.map((c) => {
    const pts = new Map<string, Pt>();
    const next = new Map<string, string[]>();
    const cross = (i: number, j: number, k: number, l: number) => {
      const id = `${i},${j},${k},${l}`;
      const s = (c - v[i][j]) / (v[k][l] - v[i][j]);
      const p = { x: X(i) + s * (X(k) - X(i)), y: Y(j) + s * (Y(l) - Y(j)) };
      // between the two sides of a pole f is not near the level
      if (!(Math.abs(f(p.x, p.y) - c) <= Math.max(Math.abs(v[i][j] - c), Math.abs(v[k][l] - c)))) return [];
      pts.set(id, p);
      return [id];
    };
    const join = (a: string, b: string) => {
      next.set(a, [...(next.get(a) ?? []), b]);
      next.set(b, [...(next.get(b) ?? []), a]);
    };
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const q = [v[i][j], v[i + 1][j], v[i + 1][j + 1], v[i][j + 1]];
        if (!q.every(Number.isFinite)) continue;
        const up = q.map((x) => x > c);
        const hit: string[] = [];
        if (up[0] !== up[1]) hit.push(...cross(i, j, i + 1, j));
        if (up[1] !== up[2]) hit.push(...cross(i + 1, j, i + 1, j + 1));
        if (up[2] !== up[3]) hit.push(...cross(i, j + 1, i + 1, j + 1));
        if (up[3] !== up[0]) hit.push(...cross(i, j, i, j + 1));
        if (hit.length === 2) join(hit[0], hit[1]);
        if (hit.length === 4) {
          // two pieces cross this cell: the value in its middle says which corners belong together
          const first = q.reduce((x, y) => x + y) / 4 > c === up[0] ? [0, 1, 2, 3] : [0, 3, 1, 2];
          join(hit[first[0]], hit[first[1]]);
          join(hit[first[2]], hit[first[3]]);
        }
      }
    const pieces: Pt[][] = [];
    const used = new Set<string>();
    const walk = (from: string) => {
      const line: Pt[] = [];
      for (let id: string | undefined = from; id; id = next.get(id)!.find((x) => !used.has(x))) {
        used.add(id);
        line.push(pts.get(id)!);
      }
      return line;
    };
    for (const [id, to] of next) if (to.length === 1 && !used.has(id)) pieces.push(walk(id));
    for (const id of next.keys())
      if (!used.has(id)) {
        const loop = walk(id);
        pieces.push([...loop, loop[0]]);
      }
    return pieces;
  });
}
