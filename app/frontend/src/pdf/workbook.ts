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
import { visualRuns } from './bidi.ts';
import { guardNullAnchors } from './fontkitFix.ts';
import { pdfOutlineFont } from './fonts.ts';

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
    '/node_modules/@fontsource/{aref-ruqaa,baloo-bhaijaan-2,noto-sans-arabic,noto-naskh-arabic,ibm-plex-sans-arabic,cairo,tajawal,amiri,almarai,readex-pro,vazirmatn,noto-kufi-arabic,lateef,scheherazade-new}/files/*-arabic-400-normal.woff',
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
        .then((b) => {
          const font = fontkit.create(new Uint8Array(b));
          guardNullAnchors(font); // R-015: Aref Ruqaa Ink's final "ج" crashed fontkit
          return font as unknown as FKFont;
        }),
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
  private font(arabic: boolean, bold: boolean) {
    return arabic ? this.ar : bold ? this.enBold : this.en;
  }
  private runWidth(text: string, f: FKFont, size: number) {
    return (f.layout(text).positions.reduce((s, p) => s + p.xAdvance, 0) * size) / f.unitsPerEm;
  }
  /** Width of one word; `rtl` is the line's direction (a word with Arabic letters is right-to-left by default). */
  width(token: string, size: number, bold = false, rtl = AR.test(token)): number {
    return visualRuns(token, rtl).reduce((s, r) => s + this.runWidth(r.text, this.font(r.arabic, bold), size), 0);
  }
  /** Draw one word with its left edge at x and baseline y. On a right-to-left line its pieces are ordered and given
   * fonts by `visualRuns` (R-014): Arabic letters in the Arabic font, brackets, punctuation and digits in the Latin
   * font, mirrored where they run right to left. */
  draw(page: PDFPage, token: string, x: number, y: number, size: number, bold = false, rtl = AR.test(token)) {
    let pen = 0; // in points
    const parts: string[] = [];
    for (const r of visualRuns(token, rtl)) {
      const f = this.font(r.arabic, bold);
      const run = f.layout(r.text);
      const k = size / f.unitsPerEm;
      let p0 = 0;
      run.glyphs.forEach((g, i) => {
        const p = run.positions[i];
        parts.push(
          g.path
            .translate(p0 + p.xOffset, p.yOffset)
            .scale(k, -k)
            .translate(pen, 0)
            .toSVG(),
        );
        p0 += p.xAdvance;
      });
      pen += p0 * k;
    }
    const d = parts.join(' ');
    if (d.trim()) page.drawSvgPath(d, { x, y, color: rgb(0, 0, 0), borderWidth: 0 });
    return pen;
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
        const ww = this.width(w, size, bold, true);
        x -= ww;
        this.draw(page, w, x, y, size, bold, true);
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
    const total = words.reduce((s, w) => s + this.width(w, size, bold, rtl), 0) + space * (words.length - 1);
    this.line(page, words, cx - total / 2, cx + total / 2, y, size, rtl, bold);
  }
  /** Greedy word wrap; returns lines of words. */
  wrap(text: string, maxWidth: number, size: number, rtl = AR.test(text)): string[][] {
    const words = text.split(/\s+/).filter(Boolean);
    const space = this.width(' ', size) || size * 0.3;
    const lines: string[][] = [];
    let cur: string[] = [];
    let w = 0;
    for (const word of words) {
      const ww = this.width(word, size, false, rtl);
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

import {
  PAGE,
  PDF_CREATOR,
  PDF_PRODUCER,
  mm,
  MIN_CELL_PT,
  placeCrosswords,
  sudokuLayoutFits,
  type WorkbookOptions,
} from './layout.ts';
export { sudokuLayoutFits, MIN_CELL_PT, type WorkbookOptions };

async function makeInk(o: WorkbookOptions) {
  const [ar, en, enBold] = await Promise.all([
    loadFk(pdfOutlineFont(o.arabicFont), 'arabic'), // R-016: Aref Ruqaa Ink is drawn with Aref Ruqaa
    loadFk(o.latinFont, 'latin', 400),
    loadFk(o.latinFont, 'latin', 700),
  ]);
  return new Ink(ar, en, enBold);
}
async function makeGridInk(o: WorkbookOptions) {
  const g = o.gridFont ?? o.latinFont;
  const [ar, en, enBold] = await Promise.all([
    loadFk(pdfOutlineFont(o.arabicFont), 'arabic'), // R-016: Aref Ruqaa Ink is drawn with Aref Ruqaa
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

/** A new workbook document. The answer key is drawn into the same document when appended, so page numbers run
 * 1..n across puzzles and key, and both variants carry the same metadata (AUD-020). */
async function newDoc(title: string, o: WorkbookOptions) {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setCreator(PDF_CREATOR);
  doc.setProducer(PDF_PRODUCER);
  doc.setLanguage(o.language);
  return doc;
}

export async function buildSudokuPdf(
  puzzles: SudokuPuzzle[],
  o: WorkbookOptions,
  onProgress?: (n: number) => void,
): Promise<{ main: Uint8Array; key?: Uint8Array }> {
  if (!puzzles.length) throw new Error('no puzzles to print');
  const ink = await makeInk(o);
  const gridInk = await makeGridInk(o);
  const make = async (doc: PDFDocument, solutions: boolean, perPage: number, title: string) => {
    const [W, H] = PAGE[o.pageSize];
    const m = mm(o.marginMm);
    const [cols, rows] = perPage === 1 ? [1, 1] : perPage === 2 ? [1, 2] : perPage === 4 ? [2, 2] : [2, 3];
    const fit = sudokuLayoutFits(puzzles[0].size, perPage, o);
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
  };
  const main = await newDoc(o.labels.title, o);
  await make(main, false, o.perPage, o.labels.title);
  if (o.answerKey === 'appended') {
    // the solutions follow the puzzles in the same document (page numbers continue)
    const keyPerPage = Math.max(o.perPage, sudokuLayoutFits(puzzles[0].size, 6, o).fits ? 6 : 4);
    await make(main, true, keyPerPage, o.labels.answers);
  }
  if (o.answerKey === 'separate') {
    const key = await newDoc(o.labels.answers, o);
    await make(key, true, o.perPage, o.labels.answers);
    return { main: await main.save(), key: await key.save() };
  }
  return { main: await main.save() };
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
  if (!list.length) throw new Error('no crosswords to print');
  const ink = await makeInk(o);
  const gridInk = await makeGridInk(o);
  const [W, H] = PAGE[o.pageSize];
  const m = mm(o.marginMm);
  const top = H - m - 50; // first content line below the title
  const bottom = m + 20; // lowest clue baseline above the page number
  const halfGap = 18;
  const halfH = (top - bottom - halfGap) / 2;
  const maxGridW = W - 2 * m;
  const colW = (W - 2 * m - 20) / 2;
  const sz = o.clueSize;
  const lh = sz * 1.45;
  const idH = o.showIds ? 16 : 0;

  // clues in two columns (Across | Down), wrapped to the column width
  const clueColumns = (cw: Crossword) =>
    [
      { head: o.labels.across, items: cw.across },
      { head: o.labels.down, items: cw.down },
    ].map((col) => ({
      head: col.head,
      lines: col.items.flatMap((c) =>
        ink.wrap(`${c.number}. ${c.clue} (${c.length}${c.words > 1 ? ` - ${c.words}` : ''})`, colW, sz),
      ),
    }));
  const clueHeight = (cols: ReturnType<typeof clueColumns>) =>
    lh * 1.2 + Math.max(...cols.map((c) => c.lines.length)) * lh;
  /** Cell size for a crossword in half a page, or null when grid and clues do not fit legibly there. */
  const halfCell = (cw: Crossword, solutions: boolean) => {
    const below = 14 + idH + (solutions ? 0 : clueHeight(clueColumns(cw)));
    const cell = Math.min(maxGridW / cw.cols, (halfH - below) / cw.rows, 30);
    return cell >= MIN_CELL_PT ? cell : null;
  };

  const make = async (doc: PDFDocument, solutions: boolean, title: string) => {
    const newPage = () => {
      const p = doc.addPage([W, H]);
      frame(p, ink, o, title, doc.getPageCount());
      return p;
    };
    const cells = list.map((cw) => (o.perPage === 2 ? halfCell(cw, solutions) : null));
    const placements = placeCrosswords(
      cells.map((c) => c !== null),
      o.perPage,
    );
    let page: PDFPage | null = null;
    for (let i = 0; i < list.length; i++) {
      const cw = list[i];
      const rtl = cw.language === 'ar';
      const { newPage: fresh, slot } = placements[i];
      if (fresh || !page) page = newPage();
      const full = slot === 'full';
      const gTop = slot === 1 ? top - halfH - halfGap : top;
      if (slot === 1) {
        // a light rule between the two halves
        const yRule = top - halfH - halfGap / 2;
        page.drawLine({
          start: { x: m, y: yRule },
          end: { x: W - m, y: yRule },
          thickness: 0.4,
          color: rgb(0.7, 0.7, 0.7),
        });
      }
      const cell = full
        ? Math.min(maxGridW / cw.cols, ((H - 2 * m) * (solutions ? 0.75 : 0.5)) / cw.rows, 30)
        : cells[i]!;
      if (cell < MIN_CELL_PT) throw new Error(`crossword grid not legible (${cell.toFixed(1)}pt)`);
      drawCrosswordGrid(page, gridInk, cw, (W - cw.cols * cell) / 2, gTop, cell, o, solutions);
      let y = gTop - cw.rows * cell - 14;
      if (o.showIds) {
        ink.centered(page, `${cw.id} · L${cw.difficulty}`, W / 2, y, 8);
        y -= idH;
      }
      if (!solutions) {
        // RTL pages put "Across" on the right; on a full page the clues may continue on further pages
        // (both columns share the continuation pages, so "Down" never draws over continued "Across" clues)
        const cluePages: PDFPage[] = [page];
        clueColumns(cw).forEach((col, ci) => {
          const left = rtl ? (ci === 0 ? W - m - colW : m) : ci === 0 ? m : m + colW + 20;
          let k = 0;
          let yy = y;
          const headW = ink.width(col.head, sz + 1, true);
          ink.draw(cluePages[0], col.head, rtl ? left + colW - headW : left, yy, sz + 1, true);
          yy -= lh * 1.2;
          for (const ln of col.lines) {
            if (full && yy < bottom) {
              k++;
              cluePages[k] ??= newPage();
              yy = top;
            }
            ink.line(cluePages[k], ln, left, left + colW, yy, sz, rtl);
            yy -= lh;
          }
        });
        page = cluePages[cluePages.length - 1];
      }
      onProgress?.(i + 1);
      await new Promise((r) => setTimeout(r, 0));
    }
  };
  const main = await newDoc(o.labels.title, o);
  await make(main, false, o.labels.title);
  if (o.answerKey === 'appended') await make(main, true, o.labels.answers);
  if (o.answerKey === 'separate') {
    const key = await newDoc(o.labels.answers, o);
    await make(key, true, o.labels.answers);
    return { main: await main.save(), key: await key.save() };
  }
  return { main: await main.save() };
}
