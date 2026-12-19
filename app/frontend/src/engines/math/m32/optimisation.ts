// Algevia 3.5 Release O (D-77): C30 optimisation and linear programming — extreme values of quadratics and cubics,
// two-variable linear programmes solved at the vertices, and optimisation word problems; exact rational answers
// (answer form "num").
// Purpose: find the best value of a quantity by calculus (critical points, second-derivative test, endpoints) or by
// the corner-point principle of linear programming. Prerequisites: derivatives (C27), linear equations and
// inequalities, fractions. Levels: 1 maximum/minimum of ax² + bx + c, 2 absolute maximum/minimum of a cubic with
// integer critical points on [p, q], 3 maximise z = px + qy under two ≤ constraints, 4 minimise z under two ≥
// constraints, 5 word problems (fenced pens against a wall or all around, divided into n plots; the open box from an
// a × b sheet with a² − ab + b² a perfect square, so that the best cut is rational).
// Independent check (TypeScript): completing the square and a dense grid for the quadratic; a scan of every integer
// and of a 1/8 grid of [p, q] for the cubic; enumeration of every intersection of the four boundary lines and a
// half-integer grid of the feasible region for the programmes; for the word problems an AM–GM bound (pens) or the
// factorisation V(x) − V_max = 4(x − x₁)²(x − r) with r ≥ b/2 (box), and a grid. SymPy
// re-derives the answer again (sympy.calculus maximum/minimum, sympy.solvers.simplex lpmax/lpmin; chk in
// scripts/verify/m32/c30.py), which also re-derives every step.
import { Rat } from '../../../core/rational.ts';
import { QN } from '../../../core/qfield.ts';
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../common.ts';
import type { Form } from '../../../learning/forms.ts';
import { numForm } from '../algebra.ts';
import { divLinear, factoredTex, linTex, padd, pb, pderiv, peval, poly, polyTex, substTex, type Poly } from './poly.ts';

export interface OptData {
  kind: 'vertex' | 'interval' | 'lpMax' | 'lpMin' | 'fencing' | 'box';
  /** the polynomial (vertex: degree 2, interval: degree 3), ascending coefficients */
  f?: number[];
  /** interval level: [p, q] and whether the maximum or the minimum is asked */
  p?: number;
  q?: number;
  goal?: 'max' | 'min';
  /** linear programmes: z = obj[0]·x + obj[1]·y; constraints a·x + b·y (≤ or ≥) c as [a, b, c] */
  obj?: number[];
  cons?: number[][];
  /** fencing: total fence L, n equal plots, with or without a wall */
  wall?: boolean;
  n?: number;
  L?: number;
  /** box: the sides a ≥ b of the sheet */
  a?: number;
  b?: number;
}
const SUB: Record<Difficulty, OptData['kind'][]> = {
  1: ['vertex'],
  2: ['interval'],
  3: ['lpMax'],
  4: ['lpMin'],
  5: ['fencing', 'box'],
};

type Pt = [Rat, Rat];
const ptTex = ([x, y]: Pt) => `\\left(${x.tex()}, ${y.tex()}\\right)`;
const lpVal = (d: OptData, [x, y]: Pt) => x.mul(d.obj![0]).add(y.mul(d.obj![1]));
/** vertices of the feasible region in boundary order, built from the construction: intercepts and the crossing */
function lpCorners(d: OptData): { X: Pt; corners: Pt[] } {
  const [[a1, b1, c1], [a2, b2, c2]] = d.cons!;
  const det = a1 * b2 - a2 * b1;
  const X: Pt = [Rat.of(c1 * b2 - c2 * b1, det), Rat.of(a1 * c2 - a2 * c1, det)];
  const xs = [Rat.of(c1, a1), Rat.of(c2, a2)];
  const ys = [Rat.of(c1, b1), Rat.of(c2, b2)];
  const pick = (r: Rat[], max: boolean) => (r[0].cmp(r[1]) * (max ? 1 : -1) >= 0 ? r[0] : r[1]);
  if (d.kind === 'lpMax')
    return { X, corners: [[Rat.ZERO, Rat.ZERO], [pick(xs, false), Rat.ZERO], X, [Rat.ZERO, pick(ys, false)]] };
  return { X, corners: [[Rat.ZERO, pick(ys, true)], X, [pick(xs, true), Rat.ZERO]] };
}

/** fencing: A(x) for x the length of each fence perpendicular to the wall / to the long sides */
const fenceArea = (d: OptData): Poly =>
  d.wall ? poly([0, d.L!, -(d.n! + 1)]) : poly([0, Rat.of(d.L!, 2), Rat.of(-(d.n! + 1), 2)]);
/** box: V(x) = x(a − 2x)(b − 2x) = 4x³ − 2(a + b)x² + ab·x */
const boxVolume = (d: OptData): Poly => poly([0, d.a! * d.b!, -2 * (d.a! + d.b!), 4]);
/** the roots x1 ≤ x2 of V'(x) = 12x² − 4(a + b)x + ab: ((a + b) ∓ √(a² − ab + b²))/6, rational by construction */
function boxRoots(d: OptData): [Rat, Rat] {
  const [a, b] = [d.a!, d.b!];
  const r = Math.round(Math.sqrt(a * a - a * b + b * b));
  return [Rat.of(a + b - r, 6), Rat.of(a + b + r, 6)];
}
/** sheets a ≥ b (2 ≤ b ≤ a ≤ 60) with a² − ab + b² a perfect square (every square a = b among them) */
const SHEETS: [number, number][] = [];
for (let a = 2; a <= 60; a++)
  for (let b = 2; b <= a; b++) {
    const D = a * a - a * b + b * b;
    const r = Math.round(Math.sqrt(D));
    if (r * r === D) SHEETS.push([a, b]);
  }

/** The answer by the method the steps show. */
export function optValue(d: OptData): Rat {
  if (d.kind === 'vertex') {
    const f = poly(d.f!);
    return peval(f, Rat.of(-d.f![1], 2 * d.f![2]));
  }
  if (d.kind === 'interval') {
    const f = poly(d.f!);
    const vals = intervalCandidates(d).map((x) => peval(f, x));
    return vals.reduce((m, v) => ((d.goal === 'max' ? v.cmp(m) > 0 : v.cmp(m) < 0) ? v : m));
  }
  if (d.kind === 'lpMax' || d.kind === 'lpMin') {
    const vals = lpCorners(d).corners.map((p) => lpVal(d, p));
    return vals.reduce((m, v) => ((d.kind === 'lpMax' ? v.cmp(m) > 0 : v.cmp(m) < 0) ? v : m));
  }
  if (d.kind === 'fencing') return peval(fenceArea(d), Rat.of(d.L!, 2 * (d.n! + 1)));
  return peval(boxVolume(d), boxRoots(d)[0]);
}
/** the roots of f' = 3a(x − r1)(x − r2), found among the integers (they are integers by construction) */
function criticalPoints(d: OptData): number[] {
  const df = pderiv(poly(d.f!));
  const out: number[] = [];
  for (let x = -20; x <= 20; x++) if (peval(df, x).isZero()) out.push(x);
  return out;
}
function intervalCandidates(d: OptData): number[] {
  return [d.p!, ...criticalPoints(d).filter((r) => r > d.p! && r < d.q!), d.q!];
}

export function optQuestion(d: OptData): string {
  if (d.kind === 'vertex')
    return `f(x) = ${polyTex(poly(d.f!))};\\quad \\${d.f![2] > 0 ? 'min' : 'max'}_{x \\in \\mathbb{R}} f(x)`;
  if (d.kind === 'interval')
    return `f(x) = ${polyTex(poly(d.f!))};\\quad \\${d.goal}_{x \\in \\left[${d.p}, ${d.q}\\right]} f(x)`;
  if (d.kind === 'lpMax' || d.kind === 'lpMin') {
    const rel = d.kind === 'lpMax' ? '\\le' : '\\ge';
    const cons = d.cons!.map(([a, b, c]) => `${linTex(a, b)} ${rel} ${c}`).join(',\\; ');
    return `\\${d.kind === 'lpMax' ? 'max' : 'min'}\\; z = ${linTex(d.obj![0], d.obj![1])};\\quad ${cons},\\; x \\ge 0,\\; y \\ge 0`;
  }
  if (d.kind === 'fencing') return `L = ${d.L},\\quad n = ${d.n}`;
  return `a = ${d.a},\\quad b = ${d.b}`;
}
function instruction(d: OptData): string {
  if (d.kind === 'fencing') return d.wall ? 'q.opt.fencingWall' : 'q.opt.fencingField';
  return `q.opt.${d.kind}`;
}

function optSteps(d: OptData, v: Rat): Step[] {
  if (d.kind === 'vertex') {
    const f = poly(d.f!);
    const xv = Rat.of(-d.f![1], 2 * d.f![2]);
    const a2 = 2 * d.f![2];
    const goal = a2 > 0 ? 'min' : 'max';
    return [
      { k: 'opt.derivative', tex: `f'(x) = ${polyTex(pderiv(f))}` },
      { k: 'opt.critical', tex: `f'(x) = 0 \\;\\Rightarrow\\; x = ${xv.tex()}` },
      a2 > 0 ? { k: 'opt.minTest', tex: `f''(x) = ${a2} > 0` } : { k: 'opt.maxTest', tex: `f''(x) = ${a2} < 0` },
      { k: 'opt.valueAt', tex: `f(${xv.tex()}) = ${substTex(f, xv)} = ${v.tex()}` },
      { k: 'result', tex: `\\${goal}_{x \\in \\mathbb{R}} f(x) = ${v.tex()}` },
    ];
  }
  if (d.kind === 'interval') {
    const f = poly(d.f!);
    const df = pderiv(f);
    const crit = criticalPoints(d);
    const cand = intervalCandidates(d);
    return [
      { k: 'opt.derivative', tex: `f'(x) = ${polyTex(df)} = ${factoredTex(df[2], crit)}` },
      { k: 'opt.criticalPoints', tex: `f'(x) = 0 \\;\\Rightarrow\\; ${crit.map((r) => `x = ${r}`).join(',\\; ')}` },
      {
        k: 'opt.candidates',
        p: { a: d.p!, b: d.q! },
        tex: cand.map((x) => `f(${x}) = ${peval(f, x).tex()}`).join(',\\quad '),
      },
      { k: 'result', tex: `\\${d.goal}_{x \\in \\left[${d.p}, ${d.q}\\right]} f(x) = ${v.tex()}` },
    ];
  }
  if (d.kind === 'lpMax' || d.kind === 'lpMin') {
    const { X, corners } = lpCorners(d);
    const rows = d.cons!.map(([a, b, c]) => `${linTex(a, b)} = ${c}`).join(' \\\\ ');
    return [
      {
        k: 'opt.intersection',
        tex: `\\begin{cases} ${rows} \\end{cases} \\;\\Rightarrow\\; \\left(x, y\\right) = ${ptTex(X)}`,
      },
      { k: 'opt.corners', tex: corners.map(ptTex).join(',\\; ') },
      {
        k: 'opt.objectiveValues',
        tex: corners.map((p) => `z${ptTex(p)} = ${lpVal(d, p).tex()}`).join(',\\quad '),
      },
      { k: 'result', tex: `z_{\\${d.kind === 'lpMax' ? 'max' : 'min'}} = ${v.tex()}` },
    ];
  }
  if (d.kind === 'fencing') {
    const [L, m] = [d.L!, d.n! + 1];
    const A = fenceArea(d);
    const dA = pderiv(A);
    const xs = Rat.of(L, 2 * m);
    const model: Step = d.wall
      ? {
          k: 'opt.modelWall',
          tex: `${m}x + y = ${L} \\;\\Rightarrow\\; A(x) = x\\left(${L} - ${m}x\\right) = ${polyTex(A)}`,
        }
      : {
          k: 'opt.modelField',
          tex: `${m}x + 2y = ${L} \\;\\Rightarrow\\; A(x) = \\frac{1}{2}x\\left(${L} - ${m}x\\right) = ${polyTex(A)}`,
        };
    return [
      model,
      { k: 'opt.derivative', tex: `A'(x) = ${polyTex(dA)}` },
      { k: 'opt.critical', tex: `A'(x) = 0 \\;\\Rightarrow\\; x = ${xs.tex()}` },
      { k: 'opt.maxTest', tex: `A''(x) = ${pderiv(dA)[0].tex()} < 0` },
      { k: 'opt.valueAt', tex: `A(${xs.tex()}) = ${substTex(A, xs)} = ${v.tex()}` },
      { k: 'result', tex: `A_{\\max} = ${v.tex()}` },
    ];
  }
  const [a, b] = [d.a!, d.b!];
  const V = boxVolume(d);
  const [x1, x2] = boxRoots(d);
  const half = Rat.of(b, 2);
  return [
    {
      k: 'opt.modelBox',
      tex: `V(x) = x\\left(${a} - 2x\\right)\\left(${b} - 2x\\right) = ${polyTex(V)},\\quad 0 < x < ${half.tex()}`,
    },
    { k: 'opt.derivative', tex: `V'(x) = ${polyTex(pderiv(V))}` },
    {
      k: 'opt.critical',
      tex: `V'(x) = 0 \\;\\Rightarrow\\; x \\in \\left\\{${x1.tex()}, ${x2.tex()}\\right\\};\\quad 0 < x < ${half.tex()} \\;\\Rightarrow\\; x = ${x1.tex()}`,
    },
    { k: 'opt.maxTest', tex: `V''(${x1.tex()}) = ${peval(pderiv(pderiv(V)), x1).tex()} < 0` },
    {
      k: 'opt.valueAt',
      tex: `V(${x1.tex()}) = ${x1.tex()}\\cdot ${pb(x1.mul(-2).add(a))}\\cdot ${pb(x1.mul(-2).add(b))} = ${v.tex()}`,
    },
    { k: 'result', tex: `V_{\\max} = ${v.tex()}` },
  ];
}

function optDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const sign = () => (rng.bool() ? 1 : -1);
  let d: OptData;
  if (L === 1) {
    d = { kind: 'vertex', f: [rng.int(-12, 12), rng.int(-12, 12), sign() * rng.int(1, 5)] };
  } else if (L === 2) {
    const r1 = rng.int(-3, 3);
    const r2 = rng.int(r1 + 1, 4);
    // f'(x) = 3a(x − r1)(x − r2): f = ax³ − (3a/2)(r1 + r2)x² + 3a·r1·r2·x + d needs an integer x² coefficient,
    // so |a| = 2 when r1 + r2 is odd
    const a = sign() * ((r1 + r2) % 2 !== 0 ? 2 : rng.int(1, 2));
    // [p, q] around one of the critical points, inside [−4, 5]
    const r = rng.bool() ? r1 : r2;
    const p = rng.int(Math.max(r - 3, -4), r - 1);
    const q = rng.int(r + 1, Math.min(r + 3, 5));
    d = {
      kind: 'interval',
      f: [rng.int(-9, 9), 3 * a * r1 * r2, (-3 * a * (r1 + r2)) / 2, a],
      p,
      q,
      goal: rng.bool() ? 'max' : 'min',
    };
    const f = poly(d.f!);
    if (intervalCandidates(d).some((x) => peval(f, x).abs().cmp(400) > 0)) return null;
  } else if (L === 3 || L === 4) {
    const X = rng.int(1, 6);
    const Y = rng.int(1, 6);
    const [a1, b1, a2, b2] = [rng.int(1, 6), rng.int(1, 6), rng.int(1, 6), rng.int(1, 6)];
    if (a1 * b2 === a2 * b1) return null;
    d = {
      kind: L === 3 ? 'lpMax' : 'lpMin',
      obj: [rng.int(1, 9), rng.int(1, 9)],
      cons: [
        [a1, b1, a1 * X + b1 * Y],
        [a2, b2, a2 * X + b2 * Y],
      ],
    };
  } else if (rng.int(1, 5) === 1) {
    const [a, b] = rng.pick(SHEETS);
    d = { kind: 'box', a, b };
  } else {
    d = { kind: 'fencing', wall: rng.bool(), n: rng.int(1, 4), L: rng.int(6, 200) };
  }
  const v = optValue(d);
  const latex = optQuestion(d);
  return {
    subcategory: d.kind,
    difficulty: L,
    question: { latex, plainText: latex, instructionKey: instruction(d) },
    data: d,
    answer: { latex: v.tex(), plainText: v.toString(), value: { form: numForm(QN.rat(v)) } },
    solutionSteps: optSteps(d, v),
    canonical: JSON.stringify(d),
  };
}

/** every intersection of two of the four boundary lines that is feasible; the best objective value there */
function lpByEnumeration(d: OptData): Rat | null {
  const ge = d.kind === 'lpMin';
  const lines: number[][] = [[1, 0, 0], [0, 1, 0], ...d.cons!];
  const feasible = ([x, y]: Pt) =>
    x.sign() >= 0 &&
    y.sign() >= 0 &&
    d.cons!.every(([a, b, c]) => {
      const t = x.mul(a).add(y.mul(b)).cmp(c);
      return ge ? t >= 0 : t <= 0;
    });
  let best: Rat | null = null;
  for (let i = 0; i < 4; i++)
    for (let j = i + 1; j < 4; j++) {
      const [a1, b1, c1] = lines[i];
      const [a2, b2, c2] = lines[j];
      const det = a1 * b2 - a2 * b1;
      if (det === 0) continue;
      const p: Pt = [Rat.of(c1 * b2 - c2 * b1, det), Rat.of(a1 * c2 - a2 * c1, det)];
      if (!feasible(p)) continue;
      const z = lpVal(d, p);
      if (best === null || (ge ? z.cmp(best) < 0 : z.cmp(best) > 0)) best = z;
    }
  return best;
}
/** no feasible point of the half-integer grid beats v (for a minimum: within the box where z ≤ v is possible) */
function lpGrid(d: OptData, v: Rat): boolean {
  const ge = d.kind === 'lpMin';
  const [p, q] = d.obj!;
  const [vn, vd] = [Number(v.n), Number(v.d)];
  const B = ge
    ? Math.ceil(v.toNumber() / Math.min(p, q)) + 1
    : Math.max(...d.cons!.flatMap(([a, b, c]) => [c / a, c / b]));
  for (let X = 0; X <= 2 * B; X++)
    for (let Y = 0; Y <= 2 * B; Y++) {
      // the point (X/2, Y/2)
      const ok = d.cons!.every(([a, b, c]) => (ge ? a * X + b * Y >= 2 * c : a * X + b * Y <= 2 * c));
      if (!ok) continue;
      const lhs = (p * X + q * Y) * vd; // 2·z·vd compared with 2·vn
      if (ge ? lhs < 2 * vn : lhs > 2 * vn) return false;
    }
  return true;
}

export const optEngine: CategoryEngine = {
  id: 'C30',
  version: '1.0.0',
  subcategories: Object.values(SUB).flat(),
  generate: (rng, opts) => optDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as OptData;
    const form = (ex.answer.value as { form: Form }).form;
    const q = form.t === 'num' ? QN.fromJSON(form) : null;
    const v = q && q.isRational() ? q.a : Rat.ZERO;
    const rational: [string, () => boolean] = ['rationalNumber', () => q !== null && q.isRational()];
    if (d.kind === 'vertex') {
      const [c, b, a] = d.f!;
      const f = poly(d.f!);
      const xv = Rat.of(-b, 2 * a);
      return runChecks('completing-the-square@1', [
        rational,
        // a(x + b/2a)² + (4ac − b²)/4a: the extreme value is (4ac − b²)/4a
        ['completingSquare', () => Rat.of(4 * a * c - b * b, 4 * a).eq(v)],
        [
          'gridBound',
          () => {
            for (let k = -160; k <= 160; k++) {
              const fx = peval(f, Rat.of(k, 8));
              if (fx.sub(v).sign() * Math.sign(a) < 0) return false;
            }
            return peval(f, xv).eq(v);
          },
        ],
      ]);
    }
    if (d.kind === 'interval') {
      const f = poly(d.f!);
      const better = (x: Rat, y: Rat) => (d.goal === 'max' ? x.cmp(y) > 0 : x.cmp(y) < 0);
      return runChecks('integer-scan-and-grid@1', [
        rational,
        [
          'integerScan',
          () => {
            // f' = 3a(x − r1)(x − r2) has integer roots, so the extreme value over [p, q] is taken at an integer
            let best = peval(f, d.p!);
            for (let x = d.p! + 1; x <= d.q!; x++) if (better(peval(f, x), best)) best = peval(f, x);
            return best.eq(v);
          },
        ],
        [
          'fineGrid',
          () => {
            for (let k = 8 * d.p!; k <= 8 * d.q!; k++) if (better(peval(f, Rat.of(k, 8)), v)) return false;
            return true;
          },
        ],
      ]);
    }
    if (d.kind === 'lpMax' || d.kind === 'lpMin')
      return runChecks('vertex-enumeration@1', [
        rational,
        ['vertexEnumeration', () => lpByEnumeration(d)?.eq(v) ?? false],
        ['gridBound', () => lpGrid(d, v)],
      ]);
    const fencing = d.kind === 'fencing';
    const A = fencing ? fenceArea(d) : boxVolume(d);
    const top = fencing ? Rat.of(d.L!, d.n! + 1) : Rat.of(d.b!, 2);
    return runChecks(fencing ? 'am-gm@1' : 'double-root-certificate@1', [
      rational,
      fencing
        ? [
            'amGm',
            () => {
              // wall: (n + 1)x·y ≤ ((n + 1)x + y)²/4 = L²/4, so xy ≤ L²/(4(n + 1)); field: 2y·(n + 1)x ≤ L²/4
              const L2 = Rat.of(d.L! * d.L!);
              return L2.div(4 * (d.n! + 1) * (d.wall ? 1 : 2)).eq(v);
            },
          ]
        : [
            'doubleRootCertificate',
            () => {
              // V(x) − v = 4(x − x1)²(x − r) with 0 < x1 < b/2 ≤ r: then V ≤ v on (0, b/2), with equality at x1
              const x1 = boxRoots(d)[0];
              const [q1, r1] = divLinear(padd(A, [v.neg()]), x1);
              const [q2, r2] = divLinear(q1, x1);
              if (!r1.isZero() || !r2.isZero() || q2.length !== 2 || !q2[1].eq(4)) return false;
              const r = q2[0].div(-4);
              return x1.sign() > 0 && x1.cmp(top) < 0 && r.cmp(top) >= 0;
            },
          ],
      [
        'gridBound',
        () => {
          let attained = !fencing;
          for (let k = 1; k < 240; k++) {
            const y = peval(A, top.mul(Rat.of(k, 240)));
            if (y.cmp(v) > 0) return false;
            if (y.eq(v)) attained = true;
          }
          return attained;
        },
      ],
    ]);
  },
};
