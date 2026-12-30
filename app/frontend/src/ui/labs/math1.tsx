// Parts shared by the laboratories of matrices, optimisation and numerical analysis.
import { useEffect, useRef, type ReactNode } from 'react';
import type { Rat } from '../../core/rational.ts';
import { texNum } from '../../core/tex.ts';
import { opTex, type ElimStep } from '../../labs/elimination.ts';
import type { F } from '../../viz/numeric.ts';
import type { View } from '../viz/Plot.tsx';
import { MathTex } from '../math.tsx';
import { bi, StepPlayer, Text } from './kit.tsx';

/** The matrix with the pivot framed and, when given, a line before column `split`. */
function stepTex(s: ElimStep, split?: number): string {
  const spec = s.m[0].map((_, j) => (j === split ? '|r' : 'r')).join('');
  const rows = s.m.map((r, i) =>
    r.map((x, j) => (s.pivot?.[0] === i && s.pivot[1] === j ? `\\boxed{${texNum(x)}}` : texNum(x))).join('&'),
  );
  return `\\left[\\begin{array}{${spec}}${rows.join('\\\\[3pt]')}\\end{array}\\right]`;
}
const OPS = {
  start: bi('The matrix before the first operation.', 'المصفوفة قبل العملية الأولى.'),
  swap: bi('Swap two rows, because the pivot place holds 0.', 'بدّل صفين لأن موضع المحور فيه 0.'),
  scale: bi('Divide the row by its pivot, so that the pivot becomes 1.', 'اقسم الصف على محوره ليصير المحور 1.'),
  add: bi('Add a multiple of the pivot row to make a zero.', 'أضف مضاعفًا لصف المحور لتحصل على صفر.'),
};
export function RowSteps({ steps, split }: { steps: ElimStep[]; split?: number }) {
  return (
    <StepPlayer key={JSON.stringify(steps[0].m)} count={steps.length}>
      {(i) => (
        <>
          <p className="text-sm" data-testid="row-op">
            <Text b={OPS[steps[i].op.k]} /> {steps[i].op.k !== 'start' && <MathTex tex={opTex(steps[i].op)} />}
          </p>
          <MathTex tex={stepTex(steps[i], split)} display />
        </>
      )}
    </StepPlayer>
  );
}

export const digits = (r: Rat) => Math.max((r.n < 0n ? -r.n : r.n).toString().length, r.d.toString().length);

/** A long table scrolls in its own frame. When `at` changes, the marked row is brought into sight inside the frame; the
 *  page itself does not move. */
export function Tall({ children, at }: { children: ReactNode; at?: number }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const frame = box.current;
    const row = frame?.querySelector('tr[aria-current]')?.getBoundingClientRect();
    if (frame && row)
      frame.scrollTop += row.top - frame.getBoundingClientRect().top - (frame.clientHeight - row.height) / 2;
  }, [at]);
  return (
    <div ref={box} className="max-h-80 w-fit min-w-0 max-w-full overflow-y-auto">
      {children}
    </div>
  );
}

/** A window over [x0, x1] that shows the middle 96 % of the values, so that a pole does not flatten the rest. */
export function viewOf(fs: F[], x0: number, x1: number, keep: number[] = []): View {
  const pad = (x1 - x0) * 0.08 || 1;
  const [a, b] = [x0 - pad, x1 + pad];
  const ys = fs
    .flatMap((f) => Array.from({ length: 201 }, (_, i) => f(a + ((b - a) * i) / 200)))
    .filter(Number.isFinite)
    .sort((p, q) => p - q);
  const cut = Math.floor(ys.length * 0.02);
  const near = [...ys.slice(cut, ys.length - cut), ...keep.filter(Number.isFinite), 0];
  const lo = near.reduce((p, q) => Math.min(p, q), 0);
  const hi = near.reduce((p, q) => Math.max(p, q), 0);
  const gap = (hi - lo) * 0.1 || 1;
  return { x0: a, x1: b, y0: lo - gap, y1: hi + gap };
}
