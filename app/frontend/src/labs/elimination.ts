// Row reduction step by step over the rational numbers: the matrix after every elementary row operation (B01, E02).
import { clone, type Mat } from '../core/matrix.ts';
import { Rat } from '../core/rational.ts';

export type RowOp =
  | { k: 'start' }
  | { k: 'swap'; i: number; j: number }
  /** row i times f */
  | { k: 'scale'; i: number; f: Rat }
  /** row i plus f times row j */
  | { k: 'add'; i: number; j: number; f: Rat };
export interface ElimStep {
  op: RowOp;
  m: Mat;
  /** the pivot being worked on, if any */
  pivot: [number, number] | null;
}
export interface Elimination {
  steps: ElimStep[];
  pivots: [number, number][];
}

/** `echelon`: zeros below the pivots (Gauss). `reduced`: pivots 1 and zeros above as well (Gauss–Jordan). Pivots are
 *  looked for in the first `cols` columns; the first non-zero entry is taken, so no number is ever rounded. */
export function eliminate(a: Mat, form: 'echelon' | 'reduced', cols = a[0].length): Elimination {
  const m = clone(a);
  const steps: ElimStep[] = [{ op: { k: 'start' }, m: clone(m), pivot: null }];
  const pivots: [number, number][] = [];
  const put = (op: RowOp, pivot: [number, number]) => steps.push({ op, m: clone(m), pivot });
  for (let c = 0, r = 0; c < cols && r < m.length; c++) {
    const p = m.findIndex((row, i) => i >= r && !row[c].isZero());
    if (p < 0) continue;
    if (p !== r) {
      [m[p], m[r]] = [m[r], m[p]];
      put({ k: 'swap', i: r, j: p }, [r, c]);
    }
    if (form === 'reduced' && !m[r][c].eq(1)) {
      const f = Rat.ONE.div(m[r][c]);
      m[r] = m[r].map((x) => x.mul(f));
      put({ k: 'scale', i: r, f }, [r, c]);
    }
    for (let i = form === 'reduced' ? 0 : r + 1; i < m.length; i++) {
      if (i === r || m[i][c].isZero()) continue;
      const f = m[i][c].div(m[r][c]).neg();
      m[i] = m[i].map((x, j) => x.add(f.mul(m[r][j])));
      put({ k: 'add', i, j: r, f }, [r, c]);
    }
    pivots.push([r, c]);
    r++;
  }
  return { steps, pivots };
}

/** What the reduced form of [A | b] says about the system. */
export type Solution =
  { k: 'none'; row: number } | { k: 'one'; x: Rat[] } | { k: 'many'; free: number[]; x: Rat[]; dirs: Rat[][] };
export function solutionOf(e: Elimination, unknowns: number): Solution {
  const m = e.steps[e.steps.length - 1].m;
  const row = m.findIndex((r) => r.slice(0, unknowns).every((x) => x.isZero()) && !r[unknowns].isZero());
  if (row >= 0) return { k: 'none', row };
  const x = Array.from({ length: unknowns }, () => Rat.ZERO);
  for (const [r, c] of e.pivots) x[c] = m[r][unknowns];
  const bound = new Set(e.pivots.map(([, c]) => c));
  const free = x.map((_, c) => c).filter((c) => !bound.has(c));
  if (!free.length) return { k: 'one', x };
  const dirs = free.map((f) => {
    const d = Array.from({ length: unknowns }, (_, c) => (c === f ? Rat.ONE : Rat.ZERO));
    for (const [r, c] of e.pivots) d[c] = m[r][f].neg();
    return d;
  });
  return { k: 'many', free, x, dirs };
}

/** The determinant read from an echelon form: product of the diagonal, sign changed by every swap. */
export function detFrom(e: Elimination): { swaps: number; diagonal: Rat[]; det: Rat } {
  const m = e.steps[e.steps.length - 1].m;
  const swaps = e.steps.filter((s) => s.op.k === 'swap').length;
  const diagonal = m.map((r, i) => r[i]);
  const p = diagonal.reduce((x, y) => x.mul(y), Rat.ONE);
  return { swaps, diagonal, det: swaps % 2 ? p.neg() : p };
}

const rowName = (i: number) => `R_{${i + 1}}`;
export function opTex(op: RowOp): string {
  switch (op.k) {
    case 'start':
      return '';
    case 'swap':
      return `${rowName(op.i)} \\leftrightarrow ${rowName(op.j)}`;
    case 'scale':
      return `${rowName(op.i)} \\to ${op.f.eq(-1) ? '-' : op.f.isInt() ? op.f.tex() : `\\left(${op.f.tex()}\\right)`}${rowName(op.i)}`;
    case 'add': {
      const [neg, size] = [op.f.n < 0n, op.f.n < 0n ? op.f.neg() : op.f];
      return `${rowName(op.i)} \\to ${rowName(op.i)} ${neg ? '-' : '+'} ${size.eq(1) ? '' : size.tex()}${rowName(op.j)}`;
    }
  }
}
