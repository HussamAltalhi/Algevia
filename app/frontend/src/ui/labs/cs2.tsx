// Parts shared by the laboratories on logic, automata and patterns (Release W, batch cs2).
import type { ReactNode } from 'react';
import type { BExpr } from '../../viz/models.ts';
import { EPS, fsmOf, isDeterministic, MAX_DRAWN, stateSet, type Nfa } from '../../labs/automata.ts';
import { writeBool } from '../../labs/boolean.ts';
import type { Diagram } from '../../core/diagram.ts';
import { DiagramView } from '../Diagram.tsx';
import { Btn } from '../kit.tsx';
import { MathTex } from '../math.tsx';
import { bi, DataTable, Note, Text, useBi } from './kit.tsx';

/** "F = …" in pieces, so that a long sum or product continues on the next line. */
export function BoolTex({ name = 'F', e, testId }: { name?: string; e: BExpr; testId?: string }) {
  const op = e.t === 'or' || e.t === 'and' ? e.t : null;
  const parts: BExpr[] = [];
  const split = (x: BExpr) => {
    if (op && x.t === op) {
      split(x.a);
      split(x.b);
    } else parts.push(x);
  };
  split(e);
  return (
    <span
      dir="ltr"
      className="flex w-fit max-w-full flex-wrap items-baseline gap-y-1"
      data-testid={testId}
      data-expr={writeBool(e, true)}
    >
      <MathTex tex={`${name} = {}`} />
      {parts.map((p, i) => {
        const s = writeBool(p, false, op === 'and' ? 3 : 0);
        return <MathTex key={i} tex={i === parts.length - 1 ? s : op === 'or' ? `${s} + {}` : `${s}\\,`} />;
      })}
    </span>
  );
}

/** Labels such as _/_L start with a neutral sign and would be reordered on an Arabic page. */
export const Drawing = ({ d }: { d: Diagram }) => (
  <div dir="ltr">
    <DiagramView d={d} />
  </div>
);

/** Long tables stay in a box of their own height. */
export const Tall = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="focus-ring max-h-96 min-w-0 overflow-y-auto rounded" tabIndex={0} role="region" aria-label={label}>
    {children}
  </div>
);

/** One bit as a button: pressed means 1. */
export function BitBtn({
  v,
  onClick,
  label,
  testId,
}: {
  v: number;
  onClick: () => void;
  label: string;
  testId: string;
}) {
  return (
    <Btn
      variant={v ? 'primary' : 'default'}
      aria-pressed={!!v}
      aria-label={label}
      onClick={onClick}
      data-testid={testId}
      className="h-9 w-9 justify-center !px-0 font-mono tabular-nums"
    >
      {v}
    </Btn>
  );
}

const STATE = bi('State', 'الحالة');
/** The transition table, and the drawing while it stays readable. */
export function AutomatonView({
  a,
  label,
  names,
  extra,
  mark,
  testId,
}: {
  a: Nfa;
  label: string;
  /** what each state stands for, in a column of its own */
  extra?: { title: string; cells: string[] };
  names?: string[];
  mark?: (q: number) => boolean;
  testId: string;
}) {
  const w = useBi();
  const eps = a.trans.some((t) => t[1] === EPS);
  const det = isDeterministic(a);
  const to = (q: number, s: string) => {
    const xs = a.trans.filter((t) => t[0] === q && t[1] === s).map((t) => t[2]);
    return det ? `q${xs[0]}` : stateSet(xs);
  };
  const table = (
    <DataTable
      label={label}
      testId={testId}
      head={[w(STATE), ...(extra ? [extra.title] : []), ...a.syms, ...(eps ? ['ε'] : [])]}
      rows={Array.from({ length: a.n }, (_, q): ReactNode[] => [
        <span key="q" className="whitespace-nowrap font-mono">
          {q === a.start ? '→' : ''}q{q}
          {a.accept.includes(q) ? '*' : ''}
        </span>,
        ...(extra ? [extra.cells[q]] : []),
        ...a.syms.map((_, s) => to(q, String(s))),
        ...(eps ? [to(q, EPS)] : []),
      ])}
      mark={mark}
    />
  );
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {a.n > 16 ? <Tall label={label}>{table}</Tall> : table}
      <Note>
        <Text b={bi('→ marks the start state, * an accepting state.', 'تدل → على حالة البداية، و* على حالة قبول.')} />
      </Note>
      {a.n <= MAX_DRAWN ? (
        <Drawing d={fsmOf(a, names)} />
      ) : (
        <Note>
          <Text
            b={bi('More than {n} states: only the table is shown.', 'عدد الحالات أكبر من {n}، فلا يظهر إلا الجدول.')}
            p={{ n: MAX_DRAWN }}
          />
        </Note>
      )}
    </div>
  );
}
