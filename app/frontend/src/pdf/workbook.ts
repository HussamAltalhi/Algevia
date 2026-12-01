// Sudoku and crossword PDF workbooks (the ONLY PDF output in Algevia V2).
// Text is shaped by fontkit (Arabic joining via GSUB, mark/cursive positions via GPOS, RTL visual order) and
// drawn as vector outlines with pdf-lib. Reason (measured, see reports/pdf-validation-report.md): pdf-lib's text
// embedding ignores GPOS offsets, which misplaces the dots of fonts such as Aref Ruqaa / Noto Naskh Arabic.
// Consequence: PDF text is not selectable; printing quality is exact.
import { PDFDocument, rgb, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import type { SudokuPuzzle } from '../engines/puzzles/sudoku.ts';
import { BOX } from '../engines/puzzles/sudoku.ts';
import type { Crossword } from '../engines/puzzles/crossword.ts';

// ---------------------------------------------------------------- fonts
type FKFont = {
  unitsPerEm: number;
  layout: (s: string) => {
    glyphs: { path: FKPath; advanceWidth: number }[];
    positions: { xAdvance: number; xOffset: number; yOffset: number }[];
  };
};
type FKPath = {
  translate: (x: number, y: number) => FKPath;
  scale: (sx: number, sy: number) => FKPath;
  toSVG: () => string;
};

const FONT_FILES = import.meta.glob(
  [
    '/node_modules/@fontsource/{aref-ruqaa,aref-ruqaa-ink,baloo-bhaijaan-2,noto-sans-arabic,noto-naskh-arabic,ibm-plex-sans-arabic,cairo,tajawal,amiri,almarai,readex-pro,vazirmatn,noto-kufi-arabic,lateef,scheherazade-new}/files/*-arabic-400-normal.woff',
    '/node_modules/@fontsource/{noto-sans,inter,roboto,source-serif-4}/files/*-latin-{400,700}-normal.woff',
  ],
  { query: '?url', import: 'default' },
) as Record<string, () => Promise<string>>;

export { PDF_ARABIC_FONTS, PDF_LATIN_FONTS } from './fonts.ts';

const fontCache = new Map<string, Promise<FKFont>>();
async function loadFk(id: string, subset: 'arabic' | 'latin', weight = 400): Promise<FKFont> {
  const key = `/node_modules/@fontsource/${id}/files/${id}-${subset}-${weight}-normal.woff`;
  if (!fontCache.has(key)) {
    const loader = FONT_FILES[key];
    if (!loader) throw new Error(`PDF font not available: ${id} ${subset} ${weight}`);
    fontCache.set(
      key,
      loader()
        .then((url) => fetch(url))
        .then((r) => r.arrayBuffer())
        .then((b) => fontkit.create(new Uint8Array(b)) as unknown as FKFont),
    );
  }
  return fontCache.get(key)!;
}

const AR = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;

class Ink {
  ar: FKFont;
  en: FKFont;
  enBold: FKFont;
  constructor(ar: FKFont, en: FKFont, enBold: FKFont) {
    this.ar = ar;
    this.en = en;
    this.enBold = enBold;
  }
  private fontFor(token: string, bold = false) {
    return AR.test(token) ? this.ar : bold ? this.enBold : this.en;
  }
  width(token: string, size: number, bold = false): number {
    const f = this.fontFor(token, bold);
    const run = f.layout(token);
    return (run.positions.reduce((s, p) => s + p.xAdvance, 0) * size) / f.unitsPerEm;
  }
  /** Draw one direction-homogeneous token with its left edge at x and baseline y. */
  draw(page: PDFPage, token: string, x: number, y: number, size: number, bold = false) {
    const f = this.fontFor(token, bold);
    const run = f.layout(token);
    const k = size / f.unitsPerEm;
    let pen = 0;
    const parts: string[] = [];
    run.glyphs.forEach((g, i) => {
      const p = run.positions[i];
      const path = g.path.translate(pen + p.xOffset, p.yOffset).scale(k, -k);
      parts.push(path.toSVG());
      pen += p.xAdvance;
    });
    const d = parts.join(' ');
    if (d.trim()) page.drawSvgPath(d, { x, y, color: rgb(0, 0, 0), borderWidth: 0 });
    return pen * k;
  }
  /** Lay out a line of words in reading order; RTL lines place the first word at the right edge. */
  line(
    page: PDFPage,
    words: string[],
    xStart: number,
    xEnd: number,
    y: number,
    size: number,
    rtl: boolean,
    bold = false,
  ) {
    const space = this.width(' ', size) || size * 0.3;
    if (rtl) {
      let x = xEnd;
      for (const w of words) {
        const ww = this.width(w, size, bold);
        x -= ww;
        this.draw(page, w, x, y, size, bold);
        x -= space;
      }
    } else {
      let x = xStart;
      for (const w of words) {
        x += this.draw(page, w, x, y, size, bold) + space;
      }
    }
  }
  centered(page: PDFPage, text: string, cx: number, y: number, size: number, bold = false) {
    const words = text.split(/\s+/).filter(Boolean);
    const rtl = AR.test(text);
    const space = this.width(' ', size) || size * 0.3;
    const total = words.reduce((s, w) => s + this.width(w, size, bold), 0) + space * (words.length - 1);
    this.line(page, words, cx - total / 2, cx + total / 2, y, size, rtl, bold);
  }
  /** Greedy word wrap; returns lines of words. */
  wrap(text: string, maxWidth: number, size: number): string[][] {
    const words = text.split(/\s+/).filter(Boolean);
    const space = this.width(' ', size) || size * 0.3;
    const lines: string[][] = [];
    let cur: string[] = [];
    let w = 0;
    for (const word of words) {
      const ww = this.width(word, size);
      if (cur.length && w + space + ww > maxWidth) {
        lines.push(cur);
        cur = [];
        w = 0;
      }
      w += (cur.length ? space : 0) + ww;
      cur.push(word);
    }
    if (cur.length) lines.push(cur);
    return lines;
  }
}

import { PAGE, mm, MIN_CELL_PT, sudokuLayoutFits, type WorkbookOptions } from './layout.ts';
export { sudokuLayoutFits, MIN_CELL_PT, type WorkbookOptions };

async function makeInk(o: WorkbookOptions) {
  const [ar, en, enBold] = await Promise.all([
    loadFk(o.arabicFont, 'arabic'),
    loadFk(o.latinFont, 'latin', 400),
    loadFk(o.latinFont, 'latin', 700),
  ]);
  return new Ink(ar, en, enBold);
}
async function makeGridInk(o: WorkbookOptions) {
  const g = o.gridFont ?? o.latinFont;
  const [ar, en, enBold] = await Promise.all([
    loadFk(o.arabicFont, 'arabic'),
    loadFk(g, 'latin', 400),
    loadFk(g, 'latin', 700),
  ]);
  return new Ink(ar, en, enBold);
}

function frame(page: PDFPage, ink: Ink, o: WorkbookOptions, title: string, pageNo: number) {
  const { width: W, height: H } = page.getSize();
  const m = mm(o.marginMm);
  ink.centered(page, title, W / 2, H - m - o.titleSize, o.titleSize, true);
  if (o.pageNumbers) ink.centered(page, `${o.labels.page} ${pageNo}`, W / 2, m * 0.5, 9);
}

function drawSudoku(
  page: PDFPage,
  ink: Ink,
  p: SudokuPuzzle,
  x: number,
  yTop: number,
  cell: number,
  o: WorkbookOptions,
  solution: boolean,
) {
  const N = p.size;
  const [br, bc] = BOX[N];
  const black = rgb(0, 0, 0);
  const size = cell * Math.min(0.7, Math.max(0.4, o.fontSize));
  for (let i = 0; i < N * N; i++) {
    const r = Math.floor(i / N);
    const c = i % N;
    const v = p.puzzle[i] || (solution ? p.solution[i] : 0);
    if (!v) continue;
    const s = String(v);
    const w = ink.width(s, size, !!p.puzzle[i]);
    ink.draw(
      page,
      s,
      x + c * cell + (cell - w) / 2,
      yTop - (r + 1) * cell + (cell - size * 0.72) / 2,
      size,
      !!p.puzzle[i],
    );
  }
  for (let k = 0; k <= N; k++) {
    const thickV = k % bc === 0;
    const thickH = k % br === 0;
    page.drawLine({
      start: { x: x + k * cell, y: yTop },
      end: { x: x + k * cell, y: yTop - N * cell },
      thickness: thickV ? o.gridLine * 2.5 : o.gridLine,
      color: black,
    });
    page.drawLine({
      start: { x, y: yTop - k * cell },
      end: { x: x + N * cell, y: yTop - k * cell },
      thickness: thickH ? o.gridLine * 2.5 : o.gridLine,
      color: black,
    });
  }
  if (o.showIds) ink.draw(page, `${p.id} · L${p.difficulty}`, x, yTop - N * cell - 12, 8);
}

export async function buildSudokuPdf(
  puzzles: SudokuPuzzle[],
  o: WorkbookOptions,
  onProgress?: (n: number) => void,
): Promise<{ main: Uint8Array; key?: Uint8Array }> {
  const ink = await makeInk(o);
  const gridInk = await makeGridInk(o);
  const make = async (solutions: boolean, perPage: number, title: string) => {
    const doc = await PDFDocument.create();
    doc.setTitle(title);
    doc.setCreator('Algevia');
    doc.setProducer('Algevia (pdf-lib, fontkit)');
    const [W, H] = PAGE[o.pageSize];
    const m = mm(o.marginMm);
    const [cols, rows] = perPage === 1 ? [1, 1] : perPage === 2 ? [1, 2] : perPage === 4 ? [2, 2] : [2, 3];
    const fit = sudokuLayoutFits(puzzles[0]?.size ?? 9, perPage, o);
    if (!fit.fits) throw new Error(`layout not legible (cell ${fit.cell.toFixed(1)}pt < ${MIN_CELL_PT}pt)`);
    for (let i = 0; i < puzzles.length; i += perPage) {
      const page = doc.addPage([W, H]);
      frame(page, ink, o, title, doc.getPageCount());
      const slotW = (W - 2 * m) / cols;
      const slotH = (H - 2 * m - 60) / rows;
      puzzles.slice(i, i + perPage).forEach((p, j) => {
        const cr = j % cols;
        const rr = Math.floor(j / cols);
        const gridW = p.size * fit.cell;
        const col = o.language === 'ar' ? cols - 1 - cr : cr; // RTL page flow for Arabic workbooks
        const x = m + col * slotW + (slotW - gridW) / 2;
        const yTop = H - m - 50 - rr * slotH - (slotH - gridW - 16) / 2;
        drawSudoku(page, gridInk, p, x, yTop, fit.cell, o, solutions);
      });
      onProgress?.(Math.min(puzzles.length, i + perPage));
      await new Promise((r) => setTimeout(r, 0));
    }
    return doc.save();
  };
  const main = await make(false, o.perPage, o.labels.title);
  if (o.answerKey === 'appended') {
    // append the solutions after the puzzles
    const puzzlesDoc = await PDFDocument.load(main);
    const keyDoc = await PDFDocument.load(
      await make(
        true,
        Math.max(o.perPage, sudokuLayoutFits(puzzles[0].size, 6, o).fits ? 6 : 4) as 1 | 2 | 4 | 6,
        o.labels.answers,
      ),
    );
    const pages = await puzzlesDoc.copyPages(keyDoc, keyDoc.getPageIndices());
    pages.forEach((p) => puzzlesDoc.addPage(p));
    return { main: await puzzlesDoc.save() };
  }
  if (o.answerKey === 'separate') return { main, key: await make(true, o.perPage, o.labels.answers) };
  return { main };
}

// ---------------------------------------------------------------- crosswords
function drawCrosswordGrid(
  page: PDFPage,
  ink: Ink,
  cw: Crossword,
  x: number,
  yTop: number,
  cell: number,
  o: WorkbookOptions,
  solution: boolean,
) {
  const rtl = cw.language === 'ar';
  const black = rgb(0, 0, 0);
  for (let r = 0; r < cw.rows; r++)
    for (let c = 0; c < cw.cols; c++) {
      const vc = rtl ? cw.cols - 1 - c : c; // logical column 0 is on the right for Arabic
      const cx = x + vc * cell;
      const cy = yTop - (r + 1) * cell;
      const ch = cw.grid[r][c];
      if (ch === null) page.drawRectangle({ x: cx, y: cy, width: cell, height: cell, color: black });
      else {
        page.drawRectangle({ x: cx, y: cy, width: cell, height: cell, borderColor: black, borderWidth: o.gridLine });
        const n = cw.numbers[r][c];
        if (n !== null) {
          const ns = cell * 0.28;
          const nx = rtl ? cx + cell - ink.width(String(n), ns) - 1.5 : cx + 1.5;
          ink.draw(page, String(n), nx, cy + cell - ns - 1, ns);
        }
        if (solution) {
          const s = cell * 0.55;
          const w = ink.width(ch, s);
          ink.draw(page, ch, cx + (cell - w) / 2, cy + cell * 0.25, s);
        }
      }
    }
}

export async function buildCrosswordPdf(
  list: Crossword[],
  o: WorkbookOptions,
  onProgress?: (n: number) => void,
): Promise<{ main: Uint8Array; key?: Uint8Array }> {
  const ink = await makeInk(o);
  const gridInk = await makeGridInk(o);
  const [W, H] = PAGE[o.pageSize];
  const m = mm(o.marginMm);
  const make = async (solutions: boolean, title: string) => {
    const doc = await PDFDocument.create();
    doc.setTitle(title);
    doc.setCreator('Algevia');
    for (let i = 0; i < list.length; i++) {
      const cw = list[i];
      const rtl = cw.language === 'ar';
      let page = doc.addPage([W, H]);
      frame(page, ink, o, title, doc.getPageCount());
      const maxGridW = W - 2 * m;
      const maxGridH = (H - 2 * m) * (solutions ? 0.75 : 0.5);
      const cell = Math.min(maxGridW / cw.cols, maxGridH / cw.rows, 30);
      if (cell < MIN_CELL_PT) throw new Error(`crossword grid not legible (${cell.toFixed(1)}pt)`);
      const gx = (W - cw.cols * cell) / 2;
      const gTop = H - m - 50;
      drawCrosswordGrid(page, gridInk, cw, gx, gTop, cell, o, solutions);
      let y = gTop - cw.rows * cell - 14;
      if (o.showIds) {
        ink.centered(page, `${cw.id} · L${cw.difficulty}`, W / 2, y, 8);
        y -= 16;
      }
      if (!solutions) {
        // clues in two columns (Across | Down); RTL pages put "Across" on the right
        const colW = (W - 2 * m - 20) / 2;
        const sz = o.clueSize;
        const lh = sz * 1.45;
        const cols = [
          { head: o.labels.across, items: cw.across },
          { head: o.labels.down, items: cw.down },
        ];
        const yStart = y;
        cols.forEach((col, ci) => {
          const left = rtl ? (ci === 0 ? W - m - colW : m) : ci === 0 ? m : m + colW + 20;
          let yy = yStart;
          const headW = ink.width(col.head, sz + 1, true);
          ink.draw(page, col.head, rtl ? left + colW - headW : left, yy, sz + 1, true);
          yy -= lh * 1.2;
          for (const c of col.items) {
            const text = `${c.number}. ${c.clue} (${c.length}${c.words > 1 ? ` - ${c.words}` : ''})`;
            const lines = ink.wrap(text, colW, sz);
            for (const ln of lines) {
              if (yy < m + 20) {
                page = doc.addPage([W, H]);
                frame(page, ink, o, title, doc.getPageCount());
                yy = H - m - 50;
              }
              ink.line(page, ln, left, left + colW, yy, sz, rtl);
              yy -= lh;
            }
          }
        });
      }
      onProgress?.(i + 1);
      await new Promise((r) => setTimeout(r, 0));
    }
    return doc.save();
  };
  const main = await make(false, o.labels.title);
  if (o.answerKey === 'none') return { main };
  const key = await make(true, o.labels.answers);
  if (o.answerKey === 'separate') return { main, key };
  const a = await PDFDocument.load(main);
  const b = await PDFDocument.load(key);
  (await a.copyPages(b, b.getPageIndices())).forEach((p) => a.addPage(p));
  return { main: await a.save() };
}
