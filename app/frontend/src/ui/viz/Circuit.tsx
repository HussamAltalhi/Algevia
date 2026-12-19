// Algevia 3.5 Release Q: the logic circuit of a Boolean expression, drawn from the gate netlist of src/viz/circuit.ts
// with the standard distinctive gate shapes (AND D-shape, OR curved, XOR with the extra back curve, NOT triangle with
// a bubble). The inputs are switched with buttons; every wire is coloured by the value it carries and the output equals
// evalBool(expr, env). The diagram is always left to right (inputs left, F right), also on the Arabic page.
import { useMemo, useState } from 'react';
import { Btn, useT } from '../kit.tsx';
import { boolVars, type BExpr } from '../../viz/models.ts';
import {
  GATE_W,
  MAX_GATES,
  XOR_SHIFT,
  evalNetlist,
  gateCounts,
  layoutCircuit,
  outX,
  toNetlist,
  wirePath,
  type GateKind,
  type Placed,
} from '../../viz/circuit.ts';
import { SERIES } from './Plot.tsx';

const ON = SERIES[0];
const OFF = 'rgb(var(--control))';
const KINDS: GateKind[] = ['and', 'or', 'xor', 'not'];
const wireColor = (v: number) => (v ? ON : OFF);
const wireWidth = (v: number) => (v ? 3 : 2);

function gatePath(p: Placed): string {
  const W = GATE_W;
  const x = p.x;
  const top = p.y - p.h / 2;
  const bot = p.y + p.h / 2;
  const y = p.y;
  switch (p.kind) {
    case 'and':
      return `M${x} ${top}H${x + W / 2}A${W / 2} ${p.h / 2} 0 0 1 ${x + W / 2} ${bot}H${x}Z`;
    case 'or':
    case 'xor': {
      const b = p.kind === 'xor' ? x + XOR_SHIFT : x;
      const w = x + W - b;
      return (
        `M${b} ${top}Q${b + 0.55 * w} ${top} ${x + W} ${y}Q${b + 0.55 * w} ${bot} ${b} ${bot}` +
        `Q${b + 0.3 * W} ${y} ${b} ${top}Z`
      );
    }
    default:
      return `M${x} ${y - 13}L${x + W - 8} ${y}L${x} ${y + 13}Z`;
  }
}

export default function Circuit({ expr }: { expr: BExpr }) {
  const t = useT();
  const [env, setEnv] = useState<Record<string, number>>({ A: 0, B: 0, C: 0, D: 0 });
  const vars = useMemo(() => boolVars(expr), [expr]);
  const lay = useMemo(() => layoutCircuit(toNetlist(expr)), [expr]);
  const net = lay.net;
  const val = evalNetlist(net, env);
  const f = val[net.out];
  const counts = gateCounts(net);
  const drawn = net.gates <= MAX_GATES;
  return (
    <section className="flex flex-col gap-2" data-testid="circuit">
      <h3 className="text-sm font-semibold">{t('viz.circuit.title')}</h3>
      {vars.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('viz.circuit.inputs')}>
          <span className="text-sm text-sub">{t('viz.circuit.inputs')}</span>
          {vars.map((v) => (
            <Btn
              key={v}
              variant={env[v] ? 'primary' : 'default'}
              aria-pressed={!!env[v]}
              aria-label={t('viz.circuit.toggle', { v, val: env[v] ?? 0 })}
              onClick={() => setEnv((e) => ({ ...e, [v]: e[v] ? 0 : 1 }))}
              data-testid={`circuit-in-${v}`}
            >
              <span dir="ltr" className="font-mono tabular-nums">
                {v} = {env[v] ?? 0}
              </span>
            </Btn>
          ))}
        </div>
      )}
      <p className="text-sm">
        {t('viz.circuit.output')}{' '}
        <span dir="ltr" className="font-mono font-semibold tabular-nums">
          F = <span data-testid="circuit-out">{f}</span>
        </span>
        <span className="mx-2 text-sub">·</span>
        {t('viz.circuit.gates')}{' '}
        <span dir="ltr" className="tabular-nums" data-testid="circuit-gates">
          {net.gates}
        </span>
        {net.gates > 0 && (
          <span className="text-sub">
            {' ('}
            {KINDS.filter((k) => counts[k])
              .map((k) => `${t(`viz.circuit.kind.${k}`)} ×${counts[k]}`)
              .join(t.lang === 'ar' ? '، ' : ', ')}
            {')'}
          </span>
        )}
      </p>
      {drawn ? (
        <div className="overflow-x-auto" dir="ltr">
          <svg
            viewBox={`0 0 ${lay.width} ${lay.height}`}
            className="h-auto rounded-md border border-line bg-surface"
            style={{ direction: 'ltr', width: lay.width, maxWidth: lay.width <= 560 ? '100%' : undefined }}
            role="img"
            aria-label={t('viz.circuit.aria')}
            data-testid="circuit-svg"
          >
            {lay.wires.map((w, i) => {
              const v = val[w.from];
              return (
                <path
                  key={i}
                  d={wirePath(w)}
                  fill="none"
                  stroke={wireColor(v)}
                  strokeWidth={wireWidth(v)}
                  strokeLinejoin="round"
                  data-v={v}
                />
              );
            })}
            <path
              d={`M${lay.out.sx} ${lay.out.y}H${lay.out.x}`}
              stroke={wireColor(f)}
              strokeWidth={wireWidth(f)}
              data-v={f}
            />
            {lay.junctions.map((j, i) => (
              <circle key={i} cx={j.x} cy={j.y} r={3.5} fill={wireColor(val[j.from])} />
            ))}
            {lay.place.map((p) => {
              const n = net.nodes[p.id];
              if (n.kind === 'input')
                return (
                  <g key={p.id}>
                    <text
                      x={p.x - 12}
                      y={p.y + 5}
                      fontSize={15}
                      fontWeight={600}
                      textAnchor="end"
                      fill="rgb(var(--ink))"
                    >
                      {n.name}
                    </text>
                    <circle cx={p.x} cy={p.y} r={4} fill={wireColor(val[p.id])} />
                  </g>
                );
              if (n.kind === 'const')
                return (
                  <g key={p.id}>
                    <rect
                      x={p.x - 22}
                      y={p.y - 10}
                      width={18}
                      height={20}
                      rx={3}
                      fill="rgb(var(--surface))"
                      stroke={wireColor(val[p.id])}
                      strokeWidth={2}
                    />
                    <text x={p.x - 13} y={p.y + 5} fontSize={13} textAnchor="middle" fill="rgb(var(--ink))">
                      {n.value}
                    </text>
                    <path d={`M${p.x - 4} ${p.y}H${p.x}`} stroke={wireColor(val[p.id])} strokeWidth={2} />
                  </g>
                );
              return (
                <g key={p.id} data-testid="circuit-gate" data-kind={n.kind}>
                  <title>{t(`viz.circuit.kind.${n.kind}`)}</title>
                  {n.kind === 'xor' && (
                    <path
                      d={`M${p.x} ${p.y - p.h / 2}Q${p.x + 0.3 * GATE_W} ${p.y} ${p.x} ${p.y + p.h / 2}`}
                      fill="none"
                      stroke="rgb(var(--ink))"
                      strokeWidth={1.75}
                    />
                  )}
                  <path d={gatePath(p)} fill="rgb(var(--surface))" stroke="rgb(var(--ink))" strokeWidth={1.75} />
                  {n.kind === 'not' && (
                    <circle
                      cx={p.x + GATE_W - 4}
                      cy={p.y}
                      r={4}
                      fill="rgb(var(--surface))"
                      stroke="rgb(var(--ink))"
                      strokeWidth={1.75}
                    />
                  )}
                  <circle cx={outX(p)} cy={p.y} r={2.5} fill={wireColor(val[p.id])} />
                </g>
              );
            })}
            <circle cx={lay.out.x} cy={lay.out.y} r={4} fill={wireColor(f)} />
            <text x={lay.out.x + 8} y={lay.out.y + 5} fontSize={15} fontWeight={600} fill="rgb(var(--ink))">
              F
            </text>
          </svg>
        </div>
      ) : (
        <p className="text-sm text-sub" data-testid="circuit-too-many">
          {t('viz.circuit.tooMany', { n: net.gates, max: MAX_GATES })}
        </p>
      )}
      <p className="text-xs text-sub">{t('viz.circuit.note')}</p>
    </section>
  );
}
