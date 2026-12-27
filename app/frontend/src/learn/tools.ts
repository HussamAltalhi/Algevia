// The interactive examples a lesson can hold (block `tool` with `preset`), read strictly: the validator refuses a preset
// that this module cannot read, so a lesson never opens with an empty example. Drawing: src/ui/learn/LessonTool.tsx.
import { ExprError, parse, type Node } from '../viz/expr.ts';
import { BoolError, parseBool, type BExpr } from '../viz/models.ts';

export const TOOL_NAMES = ['matrix2', 'plot', 'truth'] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

export interface PlotPreset {
  src: string;
  node: Node;
  params: { name: string; value: number; min: number; max: number }[];
  x: [number, number];
  y: [number, number];
}
export type ToolPreset =
  | { tool: 'matrix2'; m: [number, number, number, number] }
  | ({ tool: 'plot' } & PlotPreset)
  | { tool: 'truth'; exprs: { src: string; e: BExpr }[] };

const num = (s: string): number | null => (/^\s*-?\d+(\.\d+)?\s*$/.test(s) ? Number(s) : null);
const range = (s: string): [number, number] | null => {
  const m = /^([^:]+):([^:]+)$/.exec(s);
  const a = m && num(m[1]);
  const b = m && num(m[2]);
  return typeof a === 'number' && typeof b === 'number' && a < b ? [a, b] : null;
};

/**
 * matrix2: "2, 1, 1, 3" (the rows a, b, c, d)
 * plot:    "a*x^2 + b*x + c; a=1 -3:3; b=0 -5:5; c=-4 -5:5; x -5:5; y -6:6" (up to three sliders a, b, c)
 * truth:   "A & B; !(!A | !B)" (one to four formulas over A, B, C, D, compared in one table)
 */
export function readTool(tool: string, preset: string): ToolPreset | null {
  if (preset.length > 200) return null;
  if (tool === 'matrix2') {
    const v = preset.split(',').map(num);
    return v.length === 4 && v.every((x) => x !== null && Math.abs(x) <= 9)
      ? { tool, m: v as [number, number, number, number] }
      : null;
  }
  const parts = preset.split(';').map((s) => s.trim());
  if (tool === 'truth') {
    if (parts.length > 4) return null;
    try {
      return { tool, exprs: parts.map((src) => ({ src, e: parseBool(src) })) };
    } catch (e) {
      if (e instanceof BoolError) return null;
      throw e;
    }
  }
  if (tool !== 'plot') return null;
  const [src, ...rest] = parts;
  const params: PlotPreset['params'] = [];
  let x: [number, number] = [-5, 5];
  let y: [number, number] = [-5, 5];
  for (const r of rest) {
    const p = /^([abc])\s*=\s*(\S+)\s+(\S+)$/.exec(r);
    const axis = /^([xy])\s+(\S+)$/.exec(r);
    if (p) {
      const value = num(p[2]);
      const lim = range(p[3]);
      if (value === null || !lim || value < lim[0] || value > lim[1] || params.some((q) => q.name === p[1]))
        return null;
      params.push({ name: p[1], value, min: lim[0], max: lim[1] });
    } else if (axis) {
      const lim = range(axis[2]);
      if (!lim) return null;
      if (axis[1] === 'x') x = lim;
      else y = lim;
    } else return null;
  }
  try {
    return { tool, src, node: parse(src, ['x', ...params.map((p) => p.name)]), params, x, y };
  } catch (e) {
    if (e instanceof ExprError) return null;
    throw e;
  }
}
