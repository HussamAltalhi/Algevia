// B12: a linear programme solved in the corners of its region, the simplex method, and gradient descent.
import { useMemo, useState } from 'react';
import type { Rat } from '../../../core/rational.ts';
import { texLinear, texNum } from '../../../core/tex.ts';
import { descend, levelCurves, MAX_STEPS, type Descent } from '../../../labs/descent.ts';
import { constant, dec, decTex, formula } from '../../../labs/formula.ts';
import {
  across,
  clipTo,
  constraints,
  MAX_CONSTRAINTS,
  objective,
  simplex,
  solveTwo,
  standardRows,
  type Constraint,
  type PivotRule,
  type Solved,
  type Tableau,
} from '../../../labs/linear-programme.ts';
import { evaluate, toTex, type Node } from '../../../viz/expr.ts';
import { samplePieces } from '../../../viz/numeric.ts';
import { Field } from '../../kit.tsx';
import { MathTex } from '../../math.tsx';
import { DASHES, Legend, Plot, SERIES, type Curve, type Dot, type View } from '../../viz/Plot.tsx';
import {
  bi,
  Choice,
  DataTable,
  FixInput,
  IntField,
  Note,
  panel,
  Result,
  StepPlayer,
  Text,
  TextField,
  useBi,
  useField,
} from '../kit.tsx';
import { Tall, viewOf } from '../math1.tsx';

// ---------------------------------------------------------------- linear programme
const XY = ['x', 'y'] as const;
const OBJECTIVE = objective(XY);
const LINES = constraints(XY);
const REL_TEX = { '<=': '\\le', '>=': '\\ge', '=': '=' } as const;
const conTex = (k: Constraint, vars: readonly string[]) =>
  `${texLinear(k.a, [...vars])} ${REL_TEX[k.rel]} ${texNum(k.c)}`;
type Goal = 'max' | 'min';
const GOALS = [
  { id: 'max' as const, title: bi('Largest value', 'أكبر قيمة') },
  { id: 'min' as const, title: bi('Smallest value', 'أصغر قيمة') },
];
interface LpStart {
  goal: Goal;
  z: string;
  lines: string;
}
const NAME = (i: number) => String.fromCharCode(65 + i);
const pointTex = (p: [Rat, Rat]) => `\\left(${texNum(p[0])}, ${texNum(p[1])}\\right)`;

const SAID = {
  empty: bi(
    'The region is empty: no point satisfies all constraints at once. So there is no solution.',
    'منطقة الحلول الممكنة خالية: لا توجد نقطة تحقق كل القيود معًا، فلا حل إطلاقًا.',
  ),
  unbounded: bi(
    'There is no best value: in the direction ${d}$ the region goes on without end, and $z$ keeps improving.',
    'لا توجد قيمة مثلى: تمتد المنطقة بلا نهاية في الاتجاه ${d}$، ويظل $z$ يتحسن.',
  ),
  one: bi('The best value lies in exactly one corner: ${p}$.', 'تقع القيمة المثلى في رأس واحد فقط: ${p}$.'),
  edge: bi(
    'Two corners share the best value: ${p}$. Every point of the edge between them is just as good.',
    'يشترك رأسان في القيمة المثلى: ${p}$. وكل نقطة على الحافة بينهما مثلى أيضًا.',
  ),
  ray: bi(
    'The corner ${p}$ has the best value, and so has every point of the border that leaves it in the direction ${d}$.',
    'للرأس ${p}$ القيمة المثلى، ولكل نقطة على الحافة الممتدة منه بلا نهاية في الاتجاه ${d}$ القيمة نفسها.',
  ),
  all: bi(
    'The objective is $0$ everywhere, so every point of the region is optimal.',
    'دالة الهدف تساوي $0$ في كل مكان، فكل نقطة في المنطقة مثلى.',
  ),
};

function lpView(r: Solved, cons: Constraint[]): View {
  const far = [
    ...r.corners.flatMap((c) => c.p.map((x) => x.toNumber())),
    ...(r.corners.length > 1 && !r.rays.length
      ? []
      : cons.flatMap((k) => k.a.flatMap((a) => (a.isZero() || k.c.div(a).sign() < 0 ? [] : [k.c.div(a).toNumber()])))),
  ];
  const top = Math.max(...far, 0) || 1;
  const xs = r.corners.map((c) => c.p[0].toNumber());
  const ys = r.corners.map((c) => c.p[1].toNumber());
  const open = r.rays.length > 0 || !r.corners.length;
  const X = open ? top * 1.6 : Math.max(...xs) || top;
  const Y = open ? top * 1.6 : Math.max(...ys) || top;
  return { x0: -0.1 * X, x1: 1.2 * X, y0: -0.12 * Y, y1: 1.2 * Y };
}
function Programme({ start }: { start: LpStart }) {
  const w = useBi();
  const [goal, setGoal] = useState<Goal>(start.goal);
  const z = useField(start.z, OBJECTIVE);
  const lines = useField(start.lines, LINES);
  const [level, setLevel] = useState<number | null>(null);
  const r = useMemo(() => {
    const [o, k] = [OBJECTIVE(z.text), LINES(lines.text)];
    return o.ok && k.ok ? { obj: o.value, cons: k.value, s: solveTwo(o.value, goal, k.value) } : null;
  }, [z.text, lines.text, goal]);

  let view = <FixInput />;
  if (r) {
    const { obj, cons, s } = r;
    const v = lpView(s, cons);
    const [p, q] = obj.map((x) => x.toNumber());
    const flat = p === 0 && q === 0;
    const curves: Curve[] = cons
      .filter((k) => !k.a.every((x) => x.isZero()))
      .map((k) => ({
        pieces: [across(v, k.a[0].toNumber(), k.a[1].toNumber(), k.c.toNumber())],
        color: SERIES[0],
        width: 1.5,
      }));
    // the values z takes in the window, for the line that the learner moves
    const range = [v.x0, v.x1].flatMap((x) => [v.y0, v.y1].map((y) => p * x + q * y));
    const [zLo, zHi] = [Math.min(...range), Math.max(...range)];
    const shown = level === null ? (s.best?.toNumber() ?? (zLo + zHi) / 2) : zLo + ((zHi - zLo) * level) / 200;
    if (!flat) curves.push({ pieces: [across(v, p, q, shown)], color: SERIES[1], dash: DASHES[1], width: 2.5 });
    const region = s.corners.length ? clipTo(v, cons) : [];
    // a region without area is drawn as a thick line
    const area = region.reduce((sum, p, i) => {
      const q = region[(i + 1) % region.length];
      return sum + (p.x * q.y - q.x * p.y) / 2;
    }, 0);
    const thin = region.length > 1 && Math.abs(area) < 1e-6 * (v.x1 - v.x0) * (v.y1 - v.y0);
    if (thin) curves.push({ pieces: [region], color: SERIES[2], width: 5 });
    const dots: Dot[] = s.corners.map((c, i) => ({
      p: { x: c.p[0].toNumber(), y: c.p[1].toNumber() },
      color: s.at.includes(i) ? SERIES[1] : SERIES[0],
      hollow: !s.at.includes(i),
      label: NAME(i),
    }));
    const best = s.at.map((i) => `${NAME(i)} = ${pointTex(s.corners[i].p)}`).join(',\\; ');
    const line = (i: number) => (i === -1 ? 'x = 0' : i === -2 ? 'y = 0' : `(${i + 1})`);
    view = (
      <>
        <ol className="flex flex-wrap gap-x-6 gap-y-1 text-sm" data-testid="lp-lines">
          {cons.map((k, i) => (
            <li key={i}>
              <MathTex tex={`(${i + 1})\\;\\; ${conTex(k, XY)}`} />
            </li>
          ))}
          <li>
            <MathTex tex="x \ge 0,\; y \ge 0" />
          </li>
        </ol>
        <Plot
          view={v}
          curves={curves}
          regions={region.length > 2 ? [{ pts: region, color: SERIES[0] }] : []}
          dots={dots}
          label={w(
            bi(
              'Feasible region with {n} corners; the table below lists them.',
              'منطقة الحلول الممكنة، عدد رؤوسها {n}، والجدول أدناه يسردها.',
            ),
            { n: s.corners.length },
          )}
        />
        <Legend
          items={[
            { label: w(bi('constraints', 'القيود')), color: SERIES[0] },
            ...(thin ? [{ label: w(bi('region of solutions', 'منطقة الحلول الممكنة')), color: SERIES[2] }] : []),
            ...(flat
              ? []
              : [{ label: <span dir="ltr">{`z ≈ ${dec(shown, 4)}`}</span>, color: SERIES[1], dash: DASHES[1] }]),
          ]}
        />
        {!flat && (
          <Field label={w(bi('Move the line of equal z', 'حرّك مستقيم القيم المتساوية لـ z'))} className="max-w-sm">
            <input
              type="range"
              dir="ltr"
              min={0}
              max={200}
              value={level ?? Math.round((200 * (shown - zLo)) / (zHi - zLo || 1))}
              onChange={(e) => setLevel(Number(e.target.value))}
              data-testid="lp-level"
            />
          </Field>
        )}
        <Result label={w(bi('Optimum', 'الحل الأمثل'))} kind="exact" testId="lp-result">
          <span className="flex max-w-prose flex-col items-start gap-1 text-sm">
            {s.best && <MathTex tex={`z_{\\${goal}} = ${texNum(s.best)}`} />}
            <Text b={SAID[s.status]} p={{ p: best, d: s.dir ? pointTex(s.dir) : '' }} />
          </span>
        </Result>
        {s.corners.length > 0 && (
          <DataTable
            label={w(bi('Corners of the region', 'رؤوس المنطقة'))}
            testId="lp-corners"
            head={[
              w(bi('Corner', 'الرأس')),
              <MathTex key="p" tex="(x, y)" />,
              { title: <MathTex tex="z" />, num: true },
              w(bi('Lines through it', 'المستقيمات المارة به')),
            ].map((h) => (typeof h === 'string' || 'title' in h ? h : { title: h }))}
            rows={s.corners.map((c, i) => [
              NAME(i),
              <MathTex key="p" tex={pointTex(c.p)} />,
              <MathTex key="z" tex={texNum(c.z)} />,
              c.on.map(line).join(', '),
            ])}
            mark={(i) => s.at.includes(i)}
          />
        )}
      </>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Choice label={w(bi('Wanted', 'المطلوب'))} value={goal} onChange={setGoal} options={GOALS} testId="lp-goal" />
          <TextField label={w(bi('Objective z =', 'دالة الهدف z ='))} f={z} testId="lp-objective" />
        </div>
        <TextField
          label={w(bi('Constraints, one per line', 'القيود، كل قيد في سطر'))}
          f={lines}
          testId="lp-constraints"
          multiline
        />
      </div>
      {view}
    </div>
  );
}

// ---------------------------------------------------------------- simplex
const XS = ['x1', 'x2', 'x3', 'x4'] as const;
const OBJECTIVE_4 = objective(XS);
const LINES_4 = constraints(XS);
const RULES = [
  { id: 'bland' as const, title: bi('First improving variable (Bland)', 'أول متغير يحسّن z (بلاند)') },
  { id: 'largest' as const, title: bi('Fastest improving variable', 'المتغير الأسرع تحسينًا') },
];
interface SimplexStart {
  rule: PivotRule;
  z: string;
  lines: string;
}
const varTex = (v: number, n: number) => (v < n ? `x_{${v + 1}}` : `s_{${v - n + 1}}`);

function TableauView({ s, n }: { s: Tableau; n: number }) {
  const w = useBi();
  const cols = s.t[0].length - 1;
  const cell = (x: Rat, i: number, j: number) => {
    const tex = <MathTex tex={texNum(x)} />;
    return i === s.leave && j === s.enter ? (
      <span className="inline-block rounded border-2 border-accent px-1" title={w(bi('pivot', 'المحور'))}>
        {tex}
      </span>
    ) : (
      tex
    );
  };
  return (
    <DataTable
      label={w(bi('Simplex tableau', 'جدول السمبلكس'))}
      testId="tableau"
      head={[
        w(bi('Basis', 'القاعدة')),
        ...Array.from({ length: cols }, (_, j) => ({
          num: true,
          title: (
            <span className="whitespace-nowrap">
              <MathTex tex={varTex(j, n)} />
              {j === s.enter && ' ↓'}
            </span>
          ),
        })),
        { num: true, title: w(bi('Right side', 'الطرف الأيمن')) },
        { num: true, title: w(bi('Ratio', 'النسبة')) },
      ]}
      rows={s.t.map((r, i) => [
        <MathTex key="b" tex={i < s.basis.length ? varTex(s.basis[i], n) : 'z'} />,
        ...r.map((x, j) => <span key={j}>{cell(x, i, j)}</span>),
        s.ratios[i] ? <MathTex key="q" tex={texNum(s.ratios[i])} /> : '',
      ])}
      mark={(i) => i === s.leave}
    />
  );
}
const OTHER = {
  no: bi(
    'No entry of the $z$ row outside the basis is $0$, so this is the only best point.',
    'لا يوجد $0$ في صف $z$ خارج أعمدة القاعدة، فهذه هي النقطة المثلى الوحيدة.',
  ),
  yes: bi(
    'A variable outside the basis has the entry $0$ in the $z$ row: moving along it keeps $z$, so there are infinitely many best points.',
    'لأحد المتغيرات خارج القاعدة العنصر $0$ في صف $z$: يمكن التحرك معه دون أن يتغير $z$، فعدد النقاط المثلى لا نهائي.',
  ),
  maybe: bi(
    'A variable outside the basis has the entry $0$ in the $z$ row, but its step has length $0$. This tableau does not decide whether other best points exist.',
    'لأحد المتغيرات خارج القاعدة العنصر $0$ في صف $z$، لكن طول خطوته $0$. ولا يحسم هذا الجدول هل توجد نقاط مثلى أخرى.',
  ),
};

function SimplexPanel({ start }: { start: SimplexStart }) {
  const w = useBi();
  const [rule, setRule] = useState<PivotRule>(start.rule);
  const z = useField(start.z, OBJECTIVE_4);
  const lines = useField(start.lines, LINES_4);
  const r = useMemo(() => {
    const [o, k] = [OBJECTIVE_4(z.text), LINES_4(lines.text)];
    if (!o.ok || !k.ok) return null;
    // as many variables as are used
    const used = [o.value, ...k.value.map((q) => q.a)].map((a) => a.reduce((m, x, i) => (x.isZero() ? m : i + 1), 1));
    const n = Math.max(...used);
    const rows = standardRows(k.value.map((q) => ({ ...q, a: q.a.slice(0, n) })));
    return rows.ok ? { n, s: simplex(o.value.slice(0, n), rows.a, rows.b, rule) } : { line: rows.line };
  }, [z.text, lines.text, rule]);
  let view = <FixInput />;
  if (r && 'line' in r)
    view = (
      <p className="max-w-prose text-sm" role="status" data-testid="simplex-start-problem">
        <Text
          b={bi(
            'The method starts in the origin, and constraint {i} excludes it or is an equation. Use constraints of the form $a \\cdot x \\le b$ with $b \\ge 0$.',
            'تبدأ الطريقة من نقطة الأصل، والقيد {i} يستبعدها أو هو معادلة. استعمل قيودًا على الصورة $a \\cdot x \\le b$ حيث $b \\ge 0$.',
          )}
          p={{ i: r.line! }}
        />
      </p>
    );
  else if (r?.s) {
    const { n, s } = r;
    const last = s.steps.length - 1;
    const point = `\\left(${s.x.map(texNum).join(', ')}\\right)`;
    view = (
      <>
        <StepPlayer key={`${rule}|${z.text}|${lines.text}`} count={s.steps.length}>
          {(i) => {
            const t = s.steps[i];
            const still = t.leave !== null && t.ratios[t.leave]!.isZero();
            const p = {
              e: t.enter === null ? '' : varTex(t.enter, n),
              c: t.enter === null ? '' : texNum(t.t[t.t.length - 1][t.enter]),
              l: t.leave === null ? '' : varTex(t.basis[t.leave], n),
              q: t.leave === null ? '' : texNum(t.ratios[t.leave]!),
            };
            return (
              <>
                <p className="max-w-prose text-sm" data-testid="simplex-said">
                  {t.leave !== null ? (
                    <Text
                      b={bi(
                        '${e}$ enters: its entry ${c}$ in the $z$ row is negative, so $z$ grows with it. ${l}$ leaves: its row has the smallest ratio ${q}$, and beyond that a variable would become negative.',
                        'يدخل ${e}$: عنصره ${c}$ في صف $z$ سالب، فيزداد $z$ معه. ويخرج ${l}$: لصفه أصغر نسبة ${q}$، وما بعدها يجعل أحد المتغيرات سالبًا.',
                      )}
                      p={p}
                    />
                  ) : t.enter !== null ? (
                    <Text
                      b={bi(
                        '${e}$ would enter, but its column has no positive entry. Nothing limits it.',
                        'ينبغي أن يدخل ${e}$، لكن عموده لا يحتوي على أي عنصر موجب، فلا شيء يحدّه.',
                      )}
                      p={p}
                    />
                  ) : s.end.k === 'cycle' && i === last ? (
                    <Text
                      b={bi(
                        'This basis has appeared before, in step {i}. The method goes in a circle.',
                        'ظهرت هذه القاعدة من قبل في الخطوة {i}، فالطريقة تدور في حلقة مغلقة.',
                      )}
                      p={{ i: s.end.back + 1 }}
                    />
                  ) : (
                    <Text
                      b={bi(
                        'No entry of the $z$ row is negative, so no variable can improve $z$.',
                        'لا يوجد عنصر سالب في صف $z$، فلا متغير يستطيع تحسين $z$.',
                      )}
                    />
                  )}
                  {still && (
                    <>
                      {' '}
                      <Text
                        b={bi(
                          'The ratio is $0$: only the basis changes, the point and $z$ stay.',
                          'النسبة $0$: تتغير القاعدة وحدها، وتبقى النقطة و$z$ كما هما.',
                        )}
                      />
                    </>
                  )}
                </p>
                <TableauView s={t} n={n} />
              </>
            );
          }}
        </StepPlayer>
        <Result label={w(bi('Result', 'النتيجة'))} kind="exact" testId="simplex-result">
          <span className="flex max-w-prose flex-col items-start gap-1 text-sm">
            {s.end.k === 'optimal' && (
              <>
                <MathTex
                  tex={`z_{\\max} = ${texNum(s.z)},\\quad \\left(${s.x.map((_, i) => varTex(i, n)).join(', ')}\\right) = ${point}`}
                />
                <Text b={OTHER[s.end.other]} />
              </>
            )}
            {s.end.k === 'unbounded' && (
              <Text
                b={bi(
                  'There is no largest value: $z$ grows without end together with ${e}$.',
                  'لا توجد أكبر قيمة: يزداد $z$ بلا نهاية مع ${e}$.',
                )}
                p={{ e: varTex(s.end.col, n) }}
              />
            )}
            {s.end.k === 'cycle' && (
              <Text
                b={bi(
                  'No result with this rule: the same bases repeat for ever. Choose the rule of Bland, which never repeats a basis.',
                  'لا نتيجة بهذه القاعدة: تتكرر الجداول نفسها إلى ما لا نهاية. اختر قاعدة بلاند، فهي لا تكرر جدولًا أبدًا.',
                )}
              />
            )}
          </span>
        </Result>
      </>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-4">
          <TextField label={w(bi('Maximise z =', 'أكبر قيمة لـ z ='))} f={z} testId="simplex-objective" />
          <Choice
            label={w(bi('Choice of the entering variable', 'اختيار المتغير الداخل'))}
            value={rule}
            onChange={setRule}
            options={RULES}
            testId="simplex-rule"
          />
        </div>
        <TextField
          label={w(bi('Constraints, one per line', 'القيود، كل قيد في سطر'))}
          f={lines}
          testId="simplex-constraints"
          multiline
        />
      </div>
      {view}
    </div>
  );
}

// ---------------------------------------------------------------- gradient descent
const F_XY = formula(XY);
const COORDINATE = constant(-1000, 1000);
const RATE = constant(1e-6, 100);
interface DescentStart {
  src: string;
  x: string;
  y?: string;
  rate: string;
  steps: number;
}
const uses = (n: Node, v: string): boolean =>
  n.t === 'var' ? n.n === v : n.t !== 'num' && (uses(n.a, v) || (n.t === 'bin' && uses(n.b, v)));
const FIRST = 8;

/** The part of the path that fits into one picture: all of it, or the first steps when it runs away. */
const drawn = (d: Descent) =>
  d.end === 'far' || d.rise !== null ? d.rows.slice(0, Math.max(FIRST, (d.rise ?? 0) + 3)) : d.rows;
function pathView(d: Descent): View {
  const xs = drawn(d).map((r) => r.p[0]);
  const ys = drawn(d).map((r) => r.p[1]);
  const mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;
  const half = (v: number[]) => (Math.max(...v) - Math.min(...v)) / 2;
  // one unit has the same length on both axes (the frame of Plot is 632 × 392)
  const h = Math.max(half(ys) * 1.3, (half(xs) * 1.3 * 392) / 632, 0.5);
  const wx = (h * 632) / 392;
  return { x0: mid(xs) - wx, x1: mid(xs) + wx, y0: mid(ys) - h, y1: mid(ys) + h };
}

function DescentPlot({ f, d, two, at }: { f: Node; d: Descent; two: boolean; at: number }) {
  const w = useBi();
  const base = useMemo(() => {
    if (two) {
      const v = pathView(d);
      const g = (x: number, y: number) => evaluate(f, { x, y });
      const grid = Array.from({ length: 900 }, (_, i) =>
        g(v.x0 + ((v.x1 - v.x0) * ((i % 30) + 0.5)) / 30, v.y0 + ((v.y1 - v.y0) * (Math.floor(i / 30) + 0.5)) / 30),
      )
        .filter(Number.isFinite)
        .sort((p, q) => p - q);
      const levels = [0.01, 0.05, 0.12, 0.23, 0.38, 0.56, 0.78].map((q) => grid[Math.floor(q * grid.length)]);
      const lines = grid.length ? levelCurves(g, v, [...new Set(levels)]) : [];
      return { v, curves: lines.map((pieces): Curve => ({ pieces, color: SERIES[0], width: 1.25 })) };
    }
    const g = (x: number) => evaluate(f, { x });
    const xs = drawn(d).map((r) => r.p[0]);
    const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
    const half = Math.max(1, (Math.max(...xs) - Math.min(...xs)) * 0.65);
    const v = viewOf(
      [g],
      mid - half,
      mid + half,
      drawn(d).map((r) => r.f),
    );
    const pieces = samplePieces(g, v.x0, v.x1, 600, (v.y1 - v.y0) * 2);
    return { v, curves: [{ pieces, color: SERIES[0] }] as Curve[] };
  }, [f, d, two]);
  const pts = drawn(d)
    .map((r) => (two ? { x: r.p[0], y: r.p[1] } : { x: r.p[0], y: r.f }))
    .filter((p) => Number.isFinite(p.y));
  const now = pts[Math.min(at, pts.length - 1)];
  return (
    <>
      <Plot
        view={base.v}
        equal={two}
        curves={[...base.curves, { pieces: [pts.slice(0, at + 1)], color: SERIES[1], dash: DASHES[1], width: 1.5 }]}
        dots={[
          ...pts.slice(0, at).map((p): Dot => ({ p, color: SERIES[1], hollow: true })),
          ...(now ? [{ p: now, color: SERIES[1] }] : []),
        ]}
        label={w(
          bi('Path of the descent; the table below lists every point.', 'مسار الانحدار، والجدول أدناه يسرد كل نقطة.'),
        )}
      />
      <Legend
        items={[
          { label: two ? w(bi('points of equal value', 'نقاط متساوية القيمة')) : 'f', color: SERIES[0] },
          { label: w(bi('path', 'المسار')), color: SERIES[1], dash: DASHES[1] },
        ]}
      />
      {pts.length < d.rows.length && (
        <Note testId="descent-cut">
          <Text
            b={bi(
              'The picture shows the first {n} points, because the path moves away or jumps; the table has all of them.',
              'يعرض الرسم أوائل النقاط فقط (عددها {n}) لأن المسار يبتعد أو يقفز، وفي الجدول كل النقاط.',
            )}
            p={{ n: pts.length }}
          />
        </Note>
      )}
    </>
  );
}
const ENDS = {
  steps: bi(
    'The value after the last step ({n}) is $f \\approx {f}$. The gradient is not $0$ yet, so the point would move on.',
    'القيمة بعد الخطوة الأخيرة ({n}) هي $f \\approx {f}$. لم يبلغ التدرج $0$ بعد، فالنقطة تتحرك لو استمرت الخطوات.',
  ),
  flat: bi(
    'At step {n} the gradient is $0$ to ten decimal places, so the point hardly moves any more. The value $f \\approx {f}$ can be the smallest one nearby, but also a largest one, or the point is a saddle point.',
    'عند الخطوة {n} يساوي التدرج $0$ حتى عشر منازل عشرية، فلا تكاد النقطة تتحرك بعد ذلك. قد تكون القيمة $f \\approx {f}$ صغرى محلية، وقد تكون عظمى محلية، وقد تكون النقطة نقطة سرج.',
  ),
  circle: bi(
    'Step {n} returns to an earlier point, so the path repeats for ever and never arrives. The step size is too large; try a smaller one.',
    'تعود الخطوة {n} إلى نقطة سابقة، فيتكرر المسار إلى ما لا نهاية ولا يصل أبدًا. حجم الخطوة أكبر مما ينبغي، فجرّب حجمًا أصغر.',
  ),
  far: bi(
    'Stopped at step {n}: a coordinate is beyond $10^6$ or the value beyond $10^{12}$. Usually the step size is too large, or $f$ has no smallest value.',
    'توقف الحساب عند الخطوة {n}: تجاوز أحد الإحداثيات $10^6$ أو تجاوزت القيمة $10^{12}$. والسبب غالبًا أن حجم الخطوة أكبر مما ينبغي، أو أن الدالة $f$ ليس لها أصغر قيمة.',
  ),
  gap: bi(
    'At step {n} the path is at a place where $f$ or its gradient is not defined, so it ends there.',
    'عند الخطوة {n} يقع المسار في موضع لا تكون فيه الدالة $f$ معرّفة أو لا يكون تدرجها معرّفًا، فينتهي هناك.',
  ),
};

function DescentPanel({ start }: { start: DescentStart }) {
  const w = useBi();
  const src = useField(start.src, F_XY);
  const x = useField(start.x, COORDINATE);
  const y = useField(start.y ?? '1', COORDINATE);
  const rate = useField(start.rate, RATE);
  const [steps, setSteps] = useState(start.steps);
  const f = useMemo(() => {
    const r = F_XY(src.text);
    return r.ok ? r.value : null;
  }, [src.text]);
  const two = !!f && uses(f, 'y');
  const d = useMemo(() => {
    if (!f || x.value === null || rate.value === null || (two && y.value === null)) return null;
    return descend(f, two ? XY : ['x'], two ? [x.value, y.value!] : [x.value], rate.value, steps);
  }, [f, two, x.value, y.value, rate.value, steps]);
  const vars = two ? ['x', 'y'] : ['x'];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        <TextField label={`f(${vars.join(', ')}) =`} f={src} testId="descent-f" className="w-72" />
        <TextField label="x₀" f={x} testId="descent-x" className="w-24" />
        {two && <TextField label="y₀" f={y} testId="descent-y" className="w-24" />}
        <TextField label={w(bi('Step size η', 'حجم الخطوة η'))} f={rate} testId="descent-rate" className="w-28" />
        <IntField
          label={w(bi('Steps', 'عدد الخطوات'))}
          value={steps}
          onChange={setSteps}
          lo={1}
          hi={MAX_STEPS}
          testId="descent-steps"
        />
      </div>
      {!f || !d ? (
        <FixInput />
      ) : (
        <>
          <p className="flex flex-wrap gap-x-6 gap-y-1">
            {vars.map((v, i) => (
              <MathTex
                key={v}
                tex={`${two ? `\\frac{\\partial f}{\\partial ${v}}` : "f'(x)"} = ${toTex(d.gradient[i])}`}
              />
            ))}
          </p>
          <StepPlayer key={JSON.stringify([src.text, d.rows[0], rate.text, steps])} count={d.rows.length}>
            {(i) => {
              const r = d.rows[i];
              const on = d.rows[i + 1];
              return (
                <>
                  <DescentPlot f={f} d={d} two={two} at={i} />
                  <div className="flex flex-wrap gap-x-6 gap-y-1" data-testid="descent-step">
                    {on ? (
                      vars.map((v, k) => (
                        <MathTex
                          key={v}
                          tex={`${v}_{${i + 1}} \\approx ${decTex(r.p[k], 6)} - ${decTex(rate.value!, 6)} \\cdot \\left(${decTex(r.g[k], 6)}\\right) \\approx ${decTex(on.p[k], 6)}`}
                        />
                      ))
                    ) : (
                      <MathTex tex={vars.map((v, k) => `${v}_{${i}} \\approx ${decTex(r.p[k], 6)}`).join(',\\; ')} />
                    )}
                  </div>
                  <Tall at={i}>
                    <DataTable
                      label={w(bi('Points of the path', 'نقاط المسار'))}
                      testId="descent-table"
                      head={['k', ...vars, 'f', ...vars.map((v) => (two ? `∂f/∂${v}` : "f'"))].map((title, j) => ({
                        title,
                        num: j > 0,
                      }))}
                      rows={d.rows.map((q, k) => [k, ...[...q.p, q.f, ...q.g].map((v) => dec(v, 7))])}
                      mark={(k) => k === i}
                    />
                  </Tall>
                </>
              );
            }}
          </StepPlayer>
          <Result label={w(bi('Outcome', 'الحصيلة'))} kind="approx" testId="descent-result">
            <span className="flex max-w-prose flex-col items-start gap-1 text-sm">
              <Text b={ENDS[d.end]} p={{ n: d.rows.length - 1, f: decTex(d.rows[d.rows.length - 1].f, 7) }} />
              {d.rise !== null && (
                <Text
                  b={bi(
                    'In step {k} the value became larger: that step was too long and jumped over the valley.',
                    'في الخطوة {k} ازدادت القيمة: كانت تلك الخطوة أطول مما ينبغي فقفزت فوق الوادي.',
                  )}
                  p={{ k: d.rise }}
                />
              )}
            </span>
          </Result>
        </>
      )}
    </div>
  );
}

export default [
  panel<LpStart>({
    id: 'linear-programme',
    title: bi('Linear programme', 'البرنامج الخطي'),
    how: [
      bi(
        'Write the objective and up to {n} constraints such as `2x + y <= 8`; `>=` and `=` are allowed. $x \\ge 0$ and $y \\ge 0$ always hold.'.replace(
          '{n}',
          String(MAX_CONSTRAINTS),
        ),
        'اكتب دالة الهدف وقيودًا لا يزيد عددها على {n} مثل `2x + y <= 8`، ويجوز `>=` و`=`. والقيدان $x \\ge 0$ و$y \\ge 0$ قائمان دائمًا.'.replace(
          '{n}',
          String(MAX_CONSTRAINTS),
        ),
      ),
      bi(
        'Move the dashed line: all its points have the same $z$. Where does it touch the region last?',
        'حرّك المستقيم المتقطع: لكل نقاطه قيمة $z$ نفسها. أين يلامس المنطقة آخر مرة؟',
      ),
      bi(
        'Change the objective slowly and watch the best corner jump.',
        'غيّر دالة الهدف قليلًا قليلًا وراقب متى يقفز الرأس الأمثل.',
      ),
    ],
    exact: bi(
      'Corners and values are exact fractions. Only the drawing and the moving line are rounded.',
      'الرؤوس والقيم كسور تامة. والتقريب في الرسم والمستقيم المتحرك فقط.',
    ),
    presets: [
      {
        title: bi('One best corner', 'رأس أمثل واحد'),
        start: { goal: 'max', z: '3x + 5y', lines: 'x + 2y <= 10\n3x + 2y <= 18\ny <= 4' },
      },
      {
        title: bi('A whole edge', 'حافة كاملة'),
        start: { goal: 'max', z: '2x + 2y', lines: 'x + y <= 6\nx <= 4\ny <= 5' },
      },
      {
        title: bi('Smallest cost', 'أصغر تكلفة'),
        start: { goal: 'min', z: '4x + 3y', lines: '2x + y >= 8\nx + 3y >= 9' },
      },
      {
        title: bi('No largest value', 'بلا أكبر قيمة'),
        start: { goal: 'max', z: 'x + y', lines: 'x - y <= 2\ny - 2x <= 3' },
      },
      {
        title: bi('Empty region', 'منطقة خالية'),
        start: { goal: 'max', z: 'x + y', lines: 'x + y <= 3\n2x + y >= 9' },
      },
    ],
    View: Programme,
  }),
  panel<SimplexStart>({
    id: 'simplex',
    title: bi('Simplex method', 'طريقة السمبلكس'),
    how: [
      bi(
        'Use the variables `x1` to `x4`, all at least $0$. Every constraint must allow the origin, for example `x1 + 2x2 <= 10`.',
        'استعمل المتغيرات من `x1` إلى `x4`، وكلها لا تقل عن $0$. ويجب أن يسمح كل قيد بنقطة الأصل، مثل `x1 + 2x2 <= 10`.',
      ),
      bi(
        'Each constraint gets a slack variable $s$: what is left of its right-hand side.',
        'لكل قيد متغير راكد (slack) $s$: وهو ما يبقى من طرفه الأيمن.',
      ),
      bi(
        'Every step exchanges one variable of the basis; the framed entry is the pivot.',
        'في كل خطوة يُستبدل متغير واحد من القاعدة، والعنصر المؤطَّر هو المحور.',
      ),
    ],
    exact: bi(
      'All tableaux use fractions. The first improving variable is the one with the smallest number; ties of the ratio are decided the same way.',
      'كل الجداول بالكسور التامة. وأول متغير هو صاحب أصغر رقم، وبالطريقة نفسها يُحسم تساوي النسب.',
    ),
    presets: [
      {
        title: bi('Two variables', 'متغيران'),
        start: { rule: 'bland', z: '3x1 + 5x2', lines: 'x1 + 2x2 <= 10\n3x1 + 2x2 <= 18\nx2 <= 4' },
      },
      {
        title: bi('Three variables', 'ثلاثة متغيرات'),
        start: {
          rule: 'largest',
          z: '5x1 + 4x2 + 3x3',
          lines: '2x1 + 3x2 + x3 <= 5\n4x1 + x2 + 2x3 <= 11\n3x1 + 4x2 + 2x3 <= 8',
        },
      },
      {
        title: bi('Going in a circle', 'الدوران في حلقة'),
        start: {
          rule: 'largest',
          z: '3/4x1 - 150x2 + 1/50x3 - 6x4',
          lines: '1/4x1 - 60x2 - 1/25x3 + 9x4 <= 0\n1/2x1 - 90x2 - 1/50x3 + 3x4 <= 0\nx3 <= 1',
        },
      },
      {
        title: bi('Several best points', 'عدة نقاط مثلى'),
        start: { rule: 'bland', z: '2x1 + 2x2', lines: 'x1 + x2 <= 6\nx1 <= 4' },
      },
      {
        title: bi('No largest value', 'بلا أكبر قيمة'),
        start: { rule: 'bland', z: 'x1 + x2', lines: 'x1 - x2 <= 2\nx2 - 2x1 <= 3' },
      },
    ],
    View: SimplexPanel,
  }),
  panel<DescentStart>({
    id: 'descent',
    title: bi('Gradient descent', 'الانحدار التدريجي'),
    how: [
      bi(
        'Write a function of $x$, or of $x$ and $y$. Every step goes against the gradient: new point = point − η · gradient.',
        'اكتب دالة في $x$، أو في $x$ و$y$. كل خطوة تسير عكس اتجاه التدرج: النقطة الجديدة = النقطة − η · التدرج.',
      ),
      bi(
        'Double the step size again and again. When does the path begin to jump, and when does it run away?',
        'ضاعف حجم الخطوة مرة بعد مرة. متى يبدأ المسار بالقفز، ومتى يبتعد؟',
      ),
      bi('Change the starting point: do you reach the same valley?', 'غيّر نقطة البداية: هل تصل إلى الوادي نفسه؟'),
    ],
    exact: bi(
      'The gradient is found by the rules of differentiation; all points and values are rounded decimals. Arriving somewhere is no proof of a smallest value.',
      'يُحسب التدرج بقواعد الاشتقاق، وكل النقاط والقيم أعداد عشرية مقرّبة. والوصول إلى موضع ما ليس برهانًا على أنه أصغر قيمة.',
    ),
    presets: [
      { title: bi('One valley', 'وادٍ واحد'), start: { src: 'x^2 - 4x + 5', x: '-1', rate: '0.2', steps: 15 } },
      {
        title: bi('Step too large', 'خطوة أكبر مما ينبغي'),
        start: { src: 'x^2 - 4x + 5', x: '1', rate: '1.1', steps: 20 },
      },
      { title: bi('Two valleys', 'واديان'), start: { src: 'x^4 - 2x^2 + x/4', x: '0.2', rate: '0.05', steps: 40 } },
      {
        title: bi('Two variables', 'متغيران'),
        start: { src: '(x - 1)^2 + 2(y + 2)^2', x: '4', y: '1', rate: '0.1', steps: 25 },
      },
      {
        title: bi('Zigzag', 'مسار متعرج'),
        start: { src: '(x^2 + 9y^2)/2', x: '6', y: '2', rate: '0.2', steps: 25 },
      },
    ],
    View: DescentPanel,
  }),
];
