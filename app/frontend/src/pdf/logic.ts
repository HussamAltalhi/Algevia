// Algevia 3.0 Release G (D-63, D-69): printing the Release F logic puzzles — Kakuro-style sums, nonograms, arithmetic
// cages, Futoshiki, magic squares and cryptarithms — as workbook sections with answer keys. Every board is measured
// in "units" (one cell = one unit), so the same drawing serves a full-size puzzle, a full answer key and a compact
// key; text is drawn as glyph outlines through the workbook's Ink (Arabic letters in the Arabic font), inequality
// signs as vector chevrons. Ink-saving mode prints block cells and shaded answers in light grey instead of black.
import { rgb, type PDFPage } from 'pdf-lib';
import type { PrintableLogic as LogicPuzzle } from '../engines/logic/index.ts';
import { LETTERS } from '../engines/logic/cryptarithm.ts';
import type { Box } from './layout.ts';

/** The part of the workbook's Ink this module needs. */
export interface TextInk {
  width(text: string, size: number, bold?: boolean): number;
  draw(
    page: PDFPage,
    text: string,
    x: number,
    y: number,
    size: number,
    bold?: boolean,
    rtl?: boolean,
    color?: ReturnType<typeof rgb>,
  ): number;
  /** a line of words centred on cx, in the text's own direction */
  centered(page: PDFPage, text: string, cx: number, y: number, size: number, bold?: boolean): void;
}

export interface LogicDrawOptions {
  gridLine: number;
  inkSaving: boolean;
  language: 'ar' | 'en';
  /** "Magic sum {m}" in the workbook's language */
  magicLabel: (m: number) => string;
}

const BLACK = rgb(0, 0, 0);
const blockFill = (o: LogicDrawOptions) => (o.inkSaving ? rgb(0.82, 0.82, 0.82) : rgb(0.2, 0.2, 0.2));
const shadeFill = (o: LogicDrawOptions) => (o.inkSaving ? rgb(0.6, 0.6, 0.6) : rgb(0.1, 0.1, 0.1));
const blockText = (o: LogicDrawOptions) => (o.inkSaving ? BLACK : rgb(1, 1, 1));

const NONO_CLUE = 0.62; // units per nonogram clue number
const ceilTo = (v: number) => Math.ceil(v * 100) / 100;

/** Size of a board in units (width, height), including clues and captions drawn with it. */
export function logicDims(p: LogicPuzzle): { w: number; h: number } {
  switch (p.kind) {
    case 'kakuro':
      return { w: p.size, h: p.size };
    case 'nonogram': {
      const mr = Math.max(1, ...p.rowClues.map((c) => c.length));
      const mc = Math.max(1, ...p.colClues.map((c) => c.length));
      return { w: ceilTo(p.n + mr * NONO_CLUE), h: ceilTo(p.n + mc * NONO_CLUE) };
    }
    case 'cages':
      return { w: p.n, h: p.n };
    case 'futoshiki':
      return { w: p.n + (p.n - 1) * 0.5, h: p.n + (p.n - 1) * 0.5 };
    case 'magic':
      return { w: p.n, h: p.n + 1.6 };
    case 'cryptarithm': {
      const width = Math.max(...p.terms.map((t) => t.length)) + 1;
      return { w: Math.max(width, 6), h: p.terms.length + 1.6 };
    }
  }
}

/** Puzzle-per-page choices offered for logic sections. */
export const LOGIC_PER_PAGE = [1, 2, 4, 6] as const;

/** The best grid of `n` boards of `w`×`h` units in the box: the arrangement with the largest unit. */
export function logicArrangement(n: number, box: Box, w: number, h: number, gap: number, label: number) {
  let best = { cols: 1, rows: n, unit: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const slotW = (box.x1 - box.x0 - (cols - 1) * gap) / cols;
    const slotH = (box.y1 - box.y0 - (rows - 1) * gap) / rows - label;
    const unit = Math.min(slotW / w, slotH / h);
    if (unit > best.unit) best = { cols, rows, unit };
  }
  return best;
}

function rect(
  page: PDFPage,
  x: number,
  yTop: number,
  w: number,
  h: number,
  fill: ReturnType<typeof rgb> | null,
  line = 0,
) {
  page.drawRectangle({
    x,
    y: yTop - h,
    width: w,
    height: h,
    color: fill ?? undefined,
    borderColor: line > 0 ? BLACK : undefined,
    borderWidth: line,
  });
}
function line(page: PDFPage, x1: number, y1: number, x2: number, y2: number, t: number) {
  page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: t, color: BLACK });
}
function centeredIn(page: PDFPage, ink: TextInk, s: string, cx: number, cy: number, size: number, bold = false) {
  ink.draw(page, s, cx - ink.width(s, size, bold) / 2, cy - size * 0.36, size, bold);
}

/**
 * Draw one board with its top-left corner at (x, yTop), `u` points per unit. `solution` fills every answer (the key);
 * otherwise only what the solver is given is printed.
 */
export function drawLogic(
  page: PDFPage,
  ink: TextInk,
  p: LogicPuzzle,
  x: number,
  yTop: number,
  u: number,
  o: LogicDrawOptions,
  solution: boolean,
) {
  const t = o.gridLine;
  const digit = (v: number, cx: number, cy: number, given: boolean, scale = 0.55) =>
    centeredIn(page, ink, String(v), cx, cy, u * scale, given);
  switch (p.kind) {
    case 'kakuro': {
      const S = p.size;
      for (let i = 0; i < S * S; i++) {
        const r = Math.floor(i / S);
        const c = i % S;
        const cx = x + c * u;
        const cy = yTop - r * u;
        if (p.block[i]) {
          rect(page, cx, cy, u, u, blockFill(o));
          if (p.across[i] || p.down[i]) {
            line(page, cx, cy, cx + u, cy - u, t * 0.8);
            const sz = u * 0.3;
            const drawC = (s: string, tx: number, ty: number) =>
              ink.draw(page, s, tx - ink.width(s, sz, true) / 2, ty, sz, true, false, blockText(o));
            if (p.across[i]) drawC(String(p.across[i]), cx + u * 0.72, cy - u * 0.38);
            if (p.down[i]) drawC(String(p.down[i]), cx + u * 0.28, cy - u * 0.88);
          }
        } else {
          const v = p.givens[i] || (solution ? p.solution[i] : 0);
          if (v) digit(v, cx + u / 2, cy - u / 2, !!p.givens[i]);
        }
      }
      for (let k = 0; k <= S; k++) {
        line(page, x + k * u, yTop, x + k * u, yTop - S * u, t);
        line(page, x, yTop - k * u, x + S * u, yTop - k * u, t);
      }
      rect(page, x, yTop, S * u, S * u, null, t * 2);
      return;
    }
    case 'nonogram': {
      const n = p.n;
      const mr = Math.max(1, ...p.rowClues.map((c) => c.length));
      const mc = Math.max(1, ...p.colClues.map((c) => c.length));
      const gx = x + mr * NONO_CLUE * u;
      const gy = yTop - mc * NONO_CLUE * u;
      const sz = u * 0.42;
      const cu = NONO_CLUE * u;
      p.rowClues.forEach((clue, r) => {
        const cl = clue.length ? clue : [0];
        cl.forEach((v, k) => centeredIn(page, ink, String(v), gx - (cl.length - k - 0.5) * cu, gy - (r + 0.5) * u, sz));
      });
      p.colClues.forEach((clue, c) => {
        const cl = clue.length ? clue : [0];
        cl.forEach((v, k) => centeredIn(page, ink, String(v), gx + (c + 0.5) * u, gy + (cl.length - k - 0.5) * cu, sz));
      });
      if (solution)
        for (let i = 0; i < n * n; i++)
          if (p.solution[i] === 1) rect(page, gx + (i % n) * u, gy - Math.floor(i / n) * u, u, u, shadeFill(o));
      for (let k = 0; k <= n; k++) {
        const thick = k % 5 === 0 || k === n ? t * 2 : t;
        line(page, gx + k * u, gy, gx + k * u, gy - n * u, thick);
        line(page, gx, gy - k * u, gx + n * u, gy - k * u, thick);
      }
      return;
    }
    case 'cages': {
      const n = p.n;
      const owner = new Array<number>(n * n);
      p.cages.forEach((cg, k) => cg.cells.forEach((i) => (owner[i] = k)));
      for (let i = 0; i < n * n; i++) {
        const r = Math.floor(i / n);
        const c = i % n;
        if (solution) digit(p.solution[i], x + (c + 0.5) * u, yTop - (r + 0.6) * u, false);
      }
      p.cages.forEach((cg) => {
        const i = Math.min(...cg.cells);
        const s = `${cg.target}${cg.op === '=' ? '' : cg.op === '-' ? '−' : cg.op}`;
        ink.draw(page, s, x + (i % n) * u + u * 0.06, yTop - Math.floor(i / n) * u - u * 0.28, u * 0.24, true);
      });
      // thin grid, thick cage borders
      for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++) {
          const i = r * n + c;
          const X = x + c * u;
          const Y = yTop - r * u;
          if (c < n - 1) line(page, X + u, Y, X + u, Y - u, owner[i] === owner[i + 1] ? t * 0.5 : t * 2.5);
          if (r < n - 1) line(page, X, Y - u, X + u, Y - u, owner[i] === owner[i + n] ? t * 0.5 : t * 2.5);
        }
      rect(page, x, yTop, n * u, n * u, null, t * 2.5);
      return;
    }
    case 'futoshiki': {
      const n = p.n;
      const step = 1.5 * u;
      const lt = new Set(p.rel.map(([a, b]) => `${a}<${b}`));
      for (let i = 0; i < n * n; i++) {
        const r = Math.floor(i / n);
        const c = i % n;
        const X = x + c * step;
        const Y = yTop - r * step;
        rect(page, X, Y, u, u, null, t * 1.5);
        const v = p.givens[i] || (solution ? p.solution[i] : 0);
        if (v) digit(v, X + u / 2, Y - u / 2, !!p.givens[i]);
        // chevron between this cell and its right / lower neighbour; it opens towards the larger value
        const h = u * 0.16;
        const chev = (cx: number, cy: number, dx: number, dy: number) => {
          // tip at (cx + dx·h, cy + dy·h): the smaller side
          const px = -dy;
          const py = dx;
          line(page, cx - dx * h + px * h, cy - dy * h + py * h, cx + dx * h, cy + dy * h, t * 1.4);
          line(page, cx - dx * h - px * h, cy - dy * h - py * h, cx + dx * h, cy + dy * h, t * 1.4);
        };
        if (c < n - 1) {
          const cx = X + u * 1.25;
          const cy = Y - u / 2;
          if (lt.has(`${i}<${i + 1}`)) chev(cx, cy, -1, 0);
          else if (lt.has(`${i + 1}<${i}`)) chev(cx, cy, 1, 0);
        }
        if (r < n - 1) {
          const cx = X + u / 2;
          const cy = Y - u * 1.25;
          if (lt.has(`${i}<${i + n}`)) chev(cx, cy, 0, 1);
          else if (lt.has(`${i + n}<${i}`)) chev(cx, cy, 0, -1);
        }
      }
      return;
    }
    case 'magic': {
      const n = p.n;
      // header: the magic sum, then the numbers to place (shrunk to the board width if needed)
      const sz = u * 0.26;
      const nums = p.values.join(' ');
      ink.centered(page, o.magicLabel(p.magic), x + (n * u) / 2, yTop - u * 0.45, sz, true);
      const ns = Math.min(sz, (sz * n * u) / Math.max(1, ink.width(nums, sz)));
      ink.draw(page, nums, x + (n * u - ink.width(nums, ns)) / 2, yTop - u * 1.05, ns);
      const gy = yTop - u * 1.6;
      for (let i = 0; i < n * n; i++) {
        const r = Math.floor(i / n);
        const c = i % n;
        const v = p.givens[i] || (solution ? p.solution[i] : 0);
        if (v) digit(v, x + (c + 0.5) * u, gy - (r + 0.5) * u, !!p.givens[i], 0.45);
      }
      for (let k = 0; k <= n; k++) {
        line(page, x + k * u, gy, x + k * u, gy - n * u, k % n === 0 ? t * 2 : t);
        line(page, x, gy - k * u, x + n * u, gy - k * u, k % n === 0 ? t * 2 : t);
      }
      return;
    }
    case 'cryptarithm': {
      const L = LETTERS[o.language];
      const width = Math.max(...p.terms.map((tm) => tm.length));
      const sz = u * 0.5;
      const ops = p.terms.slice(0, -1);
      const result = p.terms[p.terms.length - 1];
      const rowY = (r: number) => yTop - (r + 0.5) * u;
      const drawTerm = (term: number[], r: number) =>
        term.forEach((id, k) => {
          const col = width - term.length + k + 1;
          const s = solution ? String(p.solution[id]) : L[p.pool[id]];
          centeredIn(page, ink, s, x + (col + 0.5) * u, rowY(r), sz, solution);
        });
      ops.forEach((term, r) => {
        drawTerm(term, r);
        if (r === ops.length - 1) centeredIn(page, ink, p.op === '+' ? '+' : '−', x + u * 0.5, rowY(r), sz);
      });
      line(page, x, yTop - ops.length * u - u * 0.05, x + (width + 1) * u, yTop - ops.length * u - u * 0.05, t * 2);
      drawTerm(result, ops.length + 0.1);
      // the letters' digits: givens on the puzzle, every letter on the key
      const parts = p.solution
        .map((d, id) => (solution || p.givens[id] >= 0 ? `${L[p.pool[id]]}=${d}` : null))
        .filter((s): s is string => s !== null);
      if (parts.length) {
        const s = parts.join('  ');
        const fs = Math.min(u * 0.32, (u * 0.32 * (width + 1) * u) / Math.max(1, ink.width(s, u * 0.32)));
        ink.draw(page, s, x, yTop - (p.terms.length + 1.1) * u, fs);
      }
      return;
    }
  }
}
