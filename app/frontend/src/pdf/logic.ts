// Algevia 3.0 Release G (D-63, D-69): printing the Release F logic puzzles — Kakuro-style sums, nonograms, arithmetic
// cages, Futoshiki, magic squares and cryptarithms — as workbook sections with answer keys. Every board is measured
// in "units" (one cell = one unit), so the same drawing serves a full-size puzzle, a full answer key and a compact
// key; text is drawn as glyph outlines through the workbook's Ink (Arabic letters in the Arabic font), inequality
// signs as vector chevrons. Ink-saving mode prints block cells and shaded answers in light grey instead of black.
// Release M (D-75) adds the board puzzles of Release L: number paths (both kinds), number search, logic grid, number
// patterns and mine detection. The sliding puzzle and the memory game are played by moving and turning tiles, so they
// have no paper form and stay screen-only.
import { LineCapStyle, rgb, type PDFPage } from 'pdf-lib';
import type { PrintableLogic as LogicPuzzle } from '../engines/logic/index.ts';
import { letterOf } from '../engines/logic/cryptarithm.ts';
import { clueText, itemLabel, type Translate } from '../engines/logic/logicgrid-text.ts';
import type { Box } from './layout.ts';
import { drawNew, newDims, newKeyMinUnit } from './logic-y.ts';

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
  /** the interface strings in the workbook's language (logic-grid clues, mine count) */
  t: Translate;
  /** Design 3 (D-90): a clue or caption too small to read is left out of an answer key, which does not need it */
  readable?: boolean;
}
export const MIN_CLUE_PT = 5;

const BLACK = rgb(0, 0, 0);
const blockFill = (o: LogicDrawOptions) => (o.inkSaving ? rgb(0.82, 0.82, 0.82) : rgb(0.2, 0.2, 0.2));
const shadeFill = (o: LogicDrawOptions) => (o.inkSaving ? rgb(0.6, 0.6, 0.6) : rgb(0.1, 0.1, 0.1));
const blockText = (o: LogicDrawOptions) => (o.inkSaving ? BLACK : rgb(1, 1, 1));

const NONO_CLUE = 0.62; // units per nonogram clue number
const ceilTo = (v: number) => Math.ceil(v * 100) / 100;

// Release M layout constants (units)
const LG_LABEL = 2.6; // logic grid: category column
const LG_CELL = 1.7; // logic grid: one seat
const LG_HEAD = 0.6;
const LG_ROW = 0.85;
const LG_MIN_W = 11;
const LG_LINE = 0.55; // one line of clue text
const LG_FONT = 0.34;
const NS_SLOT = 3; // number search: one entry of the list
const NS_LINE = 0.6;
const PAT_NUM = 0.9; // number patterns: the row number
const PAT_TERM = 1.25;
const PAT_ROW = 1;
const MINES_HEAD = 0.8;

const lgWidth = (m: number) => Math.max(LG_MIN_W, LG_LABEL + LG_CELL * m);
const lgTableH = (k: number) => LG_HEAD + LG_ROW * k;
/** Lines kept for the item lists and clues: one per category, about one and a half per clue (text shrinks to fit). */
const lgLines = (k: number, clues: number) => k + Math.ceil(clues * 1.5) + 1;
const nsCols = (n: number) => Math.max(1, Math.floor(n / NS_SLOT));

/**
 * Size of a board in units (width, height), including clues and captions drawn with it. An answer key (`key`) leaves
 * out what only the solver needs: the clues of a logic grid and the list of a number search.
 */
export function logicDims(p: LogicPuzzle, key = false): { w: number; h: number } {
  switch (p.kind) {
    case 'numberpath':
    case 'consecutive':
      return { w: p.n, h: p.n };
    case 'mines':
      return { w: p.n, h: p.n + MINES_HEAD };
    case 'pattern':
      return {
        w: ceilTo(PAT_NUM + PAT_TERM * Math.max(...p.rows.map((r) => r.shown.length))),
        h: PAT_ROW * p.rows.length,
      };
    case 'numsearch':
      return { w: p.n, h: key ? p.n : ceilTo(p.n + 0.4 + Math.ceil(p.targets.length / nsCols(p.n)) * NS_LINE) };
    case 'logicgrid': {
      const k = p.cats.length;
      return {
        w: lgWidth(p.m),
        h: key ? lgTableH(k) : ceilTo(lgTableH(k) + 0.3 + lgLines(k, p.clues.length) * LG_LINE),
      };
    }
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
    default:
      return newDims(p, key);
  }
}

/** Smallest unit of a compact answer key: boards that print words or long numbers need room to stay legible. */
export function logicKeyMinUnit(p: LogicPuzzle): number {
  switch (p.kind) {
    case 'logicgrid':
      return 24;
    case 'pattern':
      return 20;
    case 'chess':
    case 'cryptogram':
    case 'anagram':
    case 'arithcross':
      return newKeyMinUnit(p);
    default:
      return 0;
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
/** Like centeredIn, shrunk so the text stays within `maxW`. */
function fittedIn(
  page: PDFPage,
  ink: TextInk,
  s: string,
  cx: number,
  cy: number,
  size: number,
  maxW: number,
  bold = false,
) {
  const w = ink.width(s, size, bold);
  centeredIn(page, ink, s, cx, cy, w > maxW ? (size * maxW) / w : size, bold);
}
/** A plain square grid of n×n cells of `u` points, with a thicker outline. */
function squareGrid(page: PDFPage, x: number, yTop: number, n: number, u: number, t: number) {
  for (let k = 1; k < n; k++) {
    line(page, x + k * u, yTop, x + k * u, yTop - n * u, t);
    line(page, x, yTop - k * u, x + n * u, yTop - k * u, t);
  }
  rect(page, x, yTop, n * u, n * u, null, t * 2);
}
const minus = (v: number) => (v < 0 ? `−${-v}` : String(v));

/**
 * Flowing text in a box: paragraphs wrapped at word boundaries in the text's own direction (Arabic right to left),
 * each opened by its label (a clue number). The size shrinks until everything fits in `lines` lines, so the text never
 * leaves the box that logicDims reserved for it.
 */
export function flow(
  page: PDFPage,
  ink: TextInk,
  paras: { label: string; text: string }[],
  x: number,
  yTop: number,
  w: number,
  lines: number,
  lineH: number,
  size: number,
) {
  const rtl = paras.some((q) => /[\u0600-\u06FF]/.test(q.text));
  const layout = (sz: number) => {
    const space = ink.width(' ', sz) || sz * 0.3;
    const labels = Math.max(...paras.map((q) => ink.width(q.label, sz)));
    const indent = labels && labels + space;
    const out: { label: string; words: string[] }[] = [];
    for (const q of paras) {
      let cur: string[] = [];
      let used = 0;
      let first = true;
      for (const word of q.text.split(/\s+/).filter(Boolean)) {
        const ww = ink.width(word, sz);
        if (cur.length && used + space + ww > w - indent) {
          out.push({ label: first ? q.label : '', words: cur });
          first = false;
          cur = [];
          used = 0;
        }
        used += (cur.length ? space : 0) + ww;
        cur.push(word);
      }
      out.push({ label: first ? q.label : '', words: cur });
    }
    return { out, space, indent };
  };
  let sz = size;
  let lay = layout(sz);
  for (let i = 0; i < 40 && lay.out.length * (lineH * (sz / size)) > lines * lineH; i++) lay = layout((sz *= 0.92));
  const step = lineH * (sz / size);
  lay.out.forEach((ln, r) => {
    const y = yTop - (r + 0.75) * step;
    if (rtl) {
      if (ln.label) ink.draw(page, ln.label, x + w - ink.width(ln.label, sz), y, sz, true, false);
      let px = x + w - lay.indent;
      for (const word of ln.words) {
        const ww = ink.width(word, sz);
        px -= ww;
        ink.draw(page, word, px, y, sz, false, true);
        px -= lay.space;
      }
    } else {
      if (ln.label) ink.draw(page, ln.label, x, y, sz, true, false);
      let px = x + lay.indent;
      for (const word of ln.words) px += ink.draw(page, word, px, y, sz, false, false) + lay.space;
    }
  });
}

/** A number-search entry from its TeX (a number, a × b, a ± b, a^{e} ± b), with a raised exponent. */
function drawCalc(page: PDFPage, ink: TextInk, tex: string, x: number, y: number, size: number, maxW: number) {
  const parts: { s: string; sup: boolean }[] = [];
  const re = /\^\{([0-9]+)\}/g;
  let last = 0;
  for (let m = re.exec(tex); m; m = re.exec(tex)) {
    parts.push({ s: tex.slice(last, m.index), sup: false }, { s: m[1], sup: true });
    last = m.index + m[0].length;
  }
  parts.push({ s: tex.slice(last), sup: false });
  const plain = parts.map((q) => ({ ...q, s: q.sup ? q.s : q.s.replace(/\\times/g, '×').replace(/-/g, '−') }));
  const widthAt = (sz: number) => plain.reduce((a, q) => a + ink.width(q.s, q.sup ? sz * 0.62 : sz), 0);
  const sz = widthAt(size) > maxW ? (size * maxW) / widthAt(size) : size;
  let px = x;
  for (const q of plain) px += ink.draw(page, q.s, px, q.sup ? y + sz * 0.42 : y, q.sup ? sz * 0.62 : sz, false, false);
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
  const shown = (size: number) => !(solution && o.readable) || size >= MIN_CLUE_PT;
  switch (p.kind) {
    case 'chess':
    case 'cryptogram':
    case 'anagram':
    case 'arithcross':
      drawNew(page, ink, p, x, yTop, u, o, solution);
      return;
    case 'numberpath':
    case 'consecutive': {
      const n = p.n;
      for (let i = 0; i < n * n; i++) {
        const v = p.givens[i] || (solution ? p.solution[i] : 0);
        if (v) digit(v, x + ((i % n) + 0.5) * u, yTop - (Math.floor(i / n) + 0.5) * u, !!p.givens[i], 0.45);
      }
      squareGrid(page, x, yTop, n, u, t);
      return;
    }
    case 'mines': {
      const n = p.n;
      const head = Math.min(u * 0.34, 14);
      if (shown(head)) ink.centered(page, o.t('wb.mines', { n: p.total }), x + (n * u) / 2, yTop - u * 0.5, head, true);
      const gy = yTop - MINES_HEAD * u;
      for (let i = 0; i < n * n; i++) {
        const X = x + (i % n) * u;
        const Y = gy - Math.floor(i / n) * u;
        if (p.clues[i] >= 0) {
          rect(page, X, Y, u, u, rgb(0.9, 0.9, 0.9));
          digit(p.clues[i], X + u / 2, Y - u / 2, true, 0.5);
        } else if (solution && p.solution[i] === 1)
          page.drawCircle({ x: X + u / 2, y: Y - u / 2, size: u * 0.26, color: shadeFill(o) });
      }
      squareGrid(page, x, gy, n, u, t);
      return;
    }
    case 'pattern': {
      const size = u * 0.4;
      p.rows.forEach((row, r) => {
        const cy = yTop - (r + 0.5) * PAT_ROW * u;
        centeredIn(page, ink, `${r + 1}.`, x + (PAT_NUM / 2) * u, cy, size * 0.9, true);
        row.shown.forEach((v, k) => {
          const cx = x + (PAT_NUM + (k + 0.5) * PAT_TERM) * u;
          if (v === null) {
            rect(page, cx - PAT_TERM * 0.45 * u, cy + 0.32 * u, PAT_TERM * 0.9 * u, 0.64 * u, null, t * 1.5);
            if (solution) fittedIn(page, ink, minus(row.answer), cx, cy, size, PAT_TERM * 0.8 * u, true);
          } else fittedIn(page, ink, minus(v), cx, cy, size, PAT_TERM * 0.9 * u);
        });
      });
      return;
    }
    case 'numsearch': {
      const n = p.n;
      if (solution)
        for (const tg of p.targets) {
          const len = tg.digits.length - 1;
          page.drawLine({
            start: { x: x + (tg.c + 0.5) * u, y: yTop - (tg.r + 0.5) * u },
            end: { x: x + (tg.c + tg.dc * len + 0.5) * u, y: yTop - (tg.r + tg.dr * len + 0.5) * u },
            thickness: u * 0.55,
            color: o.inkSaving ? rgb(0.85, 0.85, 0.85) : rgb(0.75, 0.75, 0.75),
            lineCap: LineCapStyle.Round,
          });
        }
      p.grid.forEach((row, r) =>
        [...row].forEach((d, c) => centeredIn(page, ink, d, x + (c + 0.5) * u, yTop - (r + 0.5) * u, u * 0.5)),
      );
      squareGrid(page, x, yTop, n, u, t);
      if (!solution) {
        const cols = nsCols(n);
        const slot = (n * u) / cols;
        p.targets.forEach((tg, k) => {
          const y = yTop - (n + 0.4 + (Math.floor(k / cols) + 0.7) * NS_LINE) * u;
          drawCalc(page, ink, tg.tex, x + (k % cols) * slot + u * 0.1, y, u * 0.4, slot - u * 0.3);
        });
      }
      return;
    }
    case 'logicgrid': {
      const { m } = p;
      const k = p.cats.length;
      const W = lgWidth(m) * u;
      const tableW = (LG_LABEL + LG_CELL * m) * u;
      const x0 = x + (W - tableW) / 2;
      const rtl = o.language === 'ar';
      // in Arabic the category column is on the right and seat 1 next to it, as on screen
      const colX = (q: number) => (rtl ? x0 + (m - 1 - q) * LG_CELL * u : x0 + (LG_LABEL + q * LG_CELL) * u);
      const labelX = rtl ? x0 + m * LG_CELL * u : x0;
      const head = LG_HEAD * u;
      const fs = u * 0.32;
      fittedIn(
        page,
        ink,
        o.t('logic.lg.seatHead'),
        labelX + (LG_LABEL * u) / 2,
        yTop - head / 2,
        fs * 0.9,
        LG_LABEL * u * 0.9,
      );
      for (let q = 0; q < m; q++)
        centeredIn(page, ink, String(q + 1), colX(q) + (LG_CELL * u) / 2, yTop - head / 2, fs, true);
      p.cats.forEach((cat, c) => {
        const Y = yTop - head - c * LG_ROW * u;
        const cy = Y - (LG_ROW * u) / 2;
        fittedIn(
          page,
          ink,
          o.t(`logic.lg.cat.${cat.id}`),
          labelX + (LG_LABEL * u) / 2,
          cy,
          fs,
          LG_LABEL * u * 0.9,
          true,
        );
        for (let q = 0; q < m; q++) {
          rect(page, colX(q), Y, LG_CELL * u, LG_ROW * u, null, t);
          const v = solution ? p.solution[c * m + q] : 0;
          if (v)
            fittedIn(page, ink, itemLabel(o.t, p, [c, v - 1]), colX(q) + (LG_CELL * u) / 2, cy, fs, LG_CELL * u * 0.9);
        }
      });
      if (solution) return;
      const paras = [
        ...p.cats.map((cat, c) => ({
          label: '',
          text: `${o.t(`logic.lg.cat.${cat.id}`)}: ${cat.items.map((_, j) => itemLabel(o.t, p, [c, j])).join(rtl ? '، ' : ', ')}`,
        })),
        ...p.clues.map((cl, j) => ({ label: `${j + 1}.`, text: clueText(o.t, p, cl) })),
      ];
      flow(
        page,
        ink,
        paras,
        x,
        yTop - lgTableH(k) * u - 0.3 * u,
        W,
        lgLines(k, p.clues.length),
        LG_LINE * u,
        LG_FONT * u,
      );
      return;
    }
    case 'kakuro': {
      const S = p.size;
      for (let i = 0; i < S * S; i++) {
        const r = Math.floor(i / S);
        const c = i % S;
        const cx = x + c * u;
        const cy = yTop - r * u;
        if (p.block[i]) {
          rect(page, cx, cy, u, u, blockFill(o));
          const sz = u * 0.3;
          if ((p.across[i] || p.down[i]) && shown(sz)) {
            line(page, cx, cy, cx + u, cy - u, t * 0.8);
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
        if (!shown(u * 0.24)) return;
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
      if (shown(sz)) ink.centered(page, o.magicLabel(p.magic), x + (n * u) / 2, yTop - u * 0.45, sz, true);
      const ns = Math.min(sz, (sz * n * u) / Math.max(1, ink.width(nums, sz)));
      if (shown(ns)) ink.draw(page, nums, x + (n * u - ink.width(nums, ns)) / 2, yTop - u * 1.05, ns);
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
      const width = Math.max(...p.terms.map((tm) => tm.length));
      const sz = u * 0.5;
      const ops = p.terms.slice(0, -1);
      const result = p.terms[p.terms.length - 1];
      const rowY = (r: number) => yTop - (r + 0.5) * u;
      const drawTerm = (term: number[], r: number) =>
        term.forEach((id, k) => {
          const col = width - term.length + k + 1;
          const s = solution ? String(p.solution[id]) : letterOf(p, id, o.language);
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
        .map((d, id) => (solution || p.givens[id] >= 0 ? `${letterOf(p, id, o.language)}=${d}` : null))
        .filter((s): s is string => s !== null);
      if (parts.length) {
        const s = parts.join('  ');
        const fs = Math.min(u * 0.32, (u * 0.32 * (width + 1) * u) / Math.max(1, ink.width(s, u * 0.32)));
        if (shown(fs)) ink.draw(page, s, x, yTop - (p.terms.length + 1.1) * u, fs);
      }
      return;
    }
  }
}
