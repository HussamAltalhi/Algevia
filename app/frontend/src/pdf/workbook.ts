// Sudoku, crossword and word-search PDF workbooks (the ONLY PDF output in Algevia; word search added by FB-03/D-62).
// Text is shaped by fontkit (Arabic joining via GSUB, mark/cursive positions via GPOS, RTL visual order) and
// drawn as vector outlines with pdf-lib. Reason (measured, see reports/pdf-validation-report.md): pdf-lib's text
// embedding ignores GPOS offsets, which misplaces the dots of fonts such as Aref Ruqaa / Noto Naskh Arabic.
// Consequence: PDF text is not selectable; printing quality is exact.
import { LineCapStyle, PDFDocument, rgb, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import type { SudokuPuzzle } from '../engines/puzzles/sudoku.ts';
import { BOX } from '../engines/puzzles/sudoku.ts';
import type { Crossword } from '../engines/puzzles/crossword.ts';
import type { WordSearch } from '../engines/puzzles/wordsearch.ts';
import { visualRuns } from './bidi.ts';
import { guardNullAnchors } from './fontkitFix.ts';
import { fontFile } from './font-files.ts';
import { pdfOutlineFont } from './fonts.ts';
import { translate } from '../i18n/strings.ts';

// ---------------------------------------------------------------- fonts
type FKFont = {
  unitsPerEm: number;
  layout: (s: string) => {
    glyphs: { path: FKPath; advanceWidth: number }[];
    positions: { xAdvance: number; xOffset: number; yOffset: number }[];
  };
  hasGlyphForCodePoint: (c: number) => boolean;
};
type FKPath = {
  translate: (x: number, y: number) => FKPath;
  scale: (sx: number, sy: number) => FKPath;
  toSVG: () => string;
};

export { PDF_ARABIC_FONTS, PDF_LATIN_FONTS } from './fonts.ts';

const fontCache = new Map<string, Promise<FKFont>>();
async function loadFk(id: string, subset: 'arabic' | 'latin', weight = 400): Promise<FKFont> {
  const key = `${id}-${subset}-${weight}`;
  let font = fontCache.get(key);
  if (!font) {
    font = fontFile(id, subset, weight).then((b) => {
      const f = fontkit.create(new Uint8Array(b));
      guardNullAnchors(f); // R-015: Aref Ruqaa Ink's final "ج" crashed fontkit
      return f as unknown as FKFont;
    });
    fontCache.set(key, font);
    // a font that could not be loaded is asked for again the next time
    font.catch(() => fontCache.delete(key));
  }
  return font;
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
  draw(
    page: PDFPage,
    token: string,
    x: number,
    y: number,
    size: number,
    bold = false,
    rtl = AR.test(token),
    color = rgb(0, 0, 0),
  ) {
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
    if (d.trim()) page.drawSvgPath(d, { x, y, color, borderWidth: 0 });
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
    color = rgb(0, 0, 0),
  ) {
    const space = this.width(' ', size) || size * 0.3;
    if (rtl) {
      let x = xEnd;
      for (const w of words) {
        const ww = this.width(w, size, bold, true);
        x -= ww;
        this.draw(page, w, x, y, size, bold, true, color);
        x -= space;
      }
    } else {
      let x = xStart;
      for (const w of words) {
        x += this.draw(page, w, x, y, size, bold, undefined, color) + space;
      }
    }
  }
  /** `rtl` defaults to the text's own direction; pass the page's when a label mixes languages (3.5.1). */
  centered(page: PDFPage, text: string, cx: number, y: number, size: number, bold = false, rtl = AR.test(text)) {
    const words = text.split(/\s+/).filter(Boolean);
    const space = this.width(' ', size) || size * 0.3;
    const total = words.reduce((s, w) => s + this.width(w, size, bold, rtl), 0) + space * (words.length - 1);
    this.line(page, words, cx - total / 2, cx + total / 2, y, size, rtl, bold);
  }
  /** Width of a text drawn by `line`. */
  textWidth(text: string, size: number, bold = false, rtl = AR.test(text)): number {
    const words = text.split(/\s+/).filter(Boolean);
    const space = this.width(' ', size) || size * 0.3;
    return words.reduce((s, w) => s + this.width(w, size, bold, rtl), 0) + space * (words.length - 1);
  }
  wrap(text: string, maxWidth: number, size: number, rtl = AR.test(text)): string[][] {
    return wrapWords(text, maxWidth, (s) => this.width(s, size, false, rtl), this.width(' ', size) || size * 0.3);
  }
}

import type { PrintableLogic as LogicPuzzle } from '../engines/logic/index.ts';
import {
  drawLogic,
  flow,
  LOGIC_PER_PAGE,
  logicArrangement,
  logicDims,
  logicKeyMinUnit,
  type LogicDrawOptions,
} from './logic.ts';
import {
  GAP_PT,
  KEY_CELL,
  LABEL_PT,
  MIN_CELL_PT,
  MIN_KEY_CELL_PT,
  PDF_CREATOR,
  PDF_PRODUCER,
  RULES_LINE,
  RULES_PT,
  belowRules,
  contentBox,
  flowKeys,
  gridArrangement,
  mm,
  packShelves,
  pageDims,
  placeCrosswords,
  rulesLines,
  sudokuLayoutFits,
  wordSearchArrangement,
  type Placement,
  wrapWords,
  wsListLayout,
  WS_PW_BOX,
  type Box,
  type KeyLayout,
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

interface Ctx {
  doc: PDFDocument;
  ink: Ink;
  gridInk: Ink;
  o: WorkbookOptions;
  W: number;
  H: number;
  box: Box;
  /** pages that carry no page number (the cover) */
  unnumbered: Set<PDFPage>;
}

const GREY = rgb(0.35, 0.35, 0.35); // secondary text: identifiers and page numbers (7:1 on white)
const RULE = rgb(0.6, 0.6, 0.6);
/** Page design 2 (Algevia 4.0, H11): same geometry as design 1, so every layout that fitted still fits. */
const refined = (o: WorkbookOptions) => (o.design ?? 1) >= 2;
const textWidth = (ink: Ink, text: string, size: number, rtl: boolean, bold = false) =>
  text
    .split(/\s+/)
    .reduce((s, w, i) => s + (i ? ink.width(' ', size) || size * 0.3 : 0) + ink.width(w, size, bold, rtl), 0);

function addPage(cx: Ctx, title: string): PDFPage {
  const page = cx.doc.addPage([cx.W, cx.H]);
  const m = mm(cx.o.marginMm);
  if (refined(cx.o)) {
    // title at the reading start with a rule under it, inside the title band that contentBox reserves
    const { x0, x1, y1 } = cx.box;
    const rtl = cx.o.language === 'ar';
    // the title of an own puzzle can be longer than the line
    const wide = cx.ink.textWidth(title, cx.o.titleSize, true, rtl);
    const size = cx.o.titleSize * Math.min(1, (x1 - x0) / wide);
    cx.ink.line(page, title.split(/\s+/), x0, x1, cx.H - m - size * 0.8, size, rtl, true);
    page.drawLine({ start: { x: x0, y: y1 + 7 }, end: { x: x1, y: y1 + 7 }, thickness: 0.8, color: RULE });
    return page;
  }
  cx.ink.centered(page, title, cx.W / 2, cx.H - m - cx.o.titleSize, cx.o.titleSize, true);
  return page;
}

/** Page numbers are drawn last, so a cover can be left out and the count is final. */
function numberPages(cx: Ctx) {
  if (!cx.o.pageNumbers) return;
  const m = mm(cx.o.marginMm);
  const pages = cx.doc.getPages();
  pages.forEach((p, i) => {
    if (cx.unnumbered.has(p)) return;
    if (refined(cx.o)) {
      const text = `${i + 1} / ${pages.length}`;
      const w = textWidth(cx.ink, text, 9, false);
      cx.ink.line(p, text.split(' '), (cx.W - w) / 2, (cx.W + w) / 2, m + 3, 9, false, false, GREY);
    } else cx.ink.centered(p, `${cx.o.labels.page} ${i + 1}`, cx.W / 2, m + 3, 9);
  });
}

const yieldUi = () => new Promise((r) => setTimeout(r, 0));

/** "No. 3 · S9-… · L2": the number is always printed (FB-02: it links a puzzle to its answer key). */
function itemLabel(o: WorkbookOptions, n: number, id: string, level: string) {
  return `${o.labels.number ?? '#'} ${n}${o.showIds ? ` · ${id} · ${level}` : ''}`;
}
interface Label {
  n: number;
  /** identifier and level; left out on the small keys */
  id?: string;
  level?: string;
  /** printed after the number (the password on a key) */
  extra?: string;
}
/**
 * The line under a puzzle, `w` points wide around `mid`. Design 1 centres one string; design 2 puts the number (bold)
 * at the reading start and the identifier and level, in grey, at the end, and falls back to the centred string where
 * the grid is too narrow for both.
 */
function drawLabel(cx: Ctx, page: PDFPage, l: Label, mid: number, w: number, y: number, size: number, rtl?: boolean) {
  const { ink, o } = cx;
  const base = l.id === undefined ? `${o.labels.number ?? '#'} ${l.n}` : itemLabel(o, l.n, l.id, l.level ?? '');
  const text = l.extra ? `${base} — ${l.extra}` : base;
  if (!refined(o)) return ink.centered(page, text, mid, y, size, false, rtl);
  const ar = o.language === 'ar';
  const num = `${o.labels.number ?? '#'} ${l.n}${l.extra ? ` — ${l.extra}` : ''}`;
  const info = l.id !== undefined && o.showIds ? `${l.id} · ${l.level}` : '';
  const numW = textWidth(ink, num, size + 1, ar, true);
  const infoW = info ? textWidth(ink, info, size - 1, false) : 0;
  if (numW + (info ? infoW + 8 : 0) > w) return ink.centered(page, text, mid, y, size, false, ar);
  const x0 = mid - w / 2;
  if (!info) {
    ink.line(page, num.split(' '), mid - numW / 2, mid + numW / 2, y, size + 1, ar, true);
    return;
  }
  ink.line(page, num.split(' '), x0, x0 + w, y, size + 1, ar, true);
  const ix = ar ? x0 : x0 + w - infoW;
  ink.line(page, info.split(' '), ix, ix + infoW, y, size - 1, false, false, GREY);
}

// ---------------------------------------------------------------- sudoku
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
}

async function sudokuSection(cx: Ctx, title: string, puzzles: SudokuPuzzle[], perPage: number, tick: () => void) {
  const { o, box } = cx;
  const N = puzzles[0].size;
  const gap = o.gapPt ?? GAP_PT;
  const a = gridArrangement(perPage, box, N, gap);
  if (a.cell < MIN_CELL_PT) throw new Error(`layout not legible (cell ${a.cell.toFixed(1)}pt < ${MIN_CELL_PT}pt)`);
  const slotW = (box.x1 - box.x0 - (a.cols - 1) * gap) / a.cols;
  const slotH = (box.y1 - box.y0 - (a.rows - 1) * gap) / a.rows;
  const gridW = N * a.cell;
  for (let i = 0; i < puzzles.length; i += perPage) {
    const page = addPage(cx, title);
    puzzles.slice(i, i + perPage).forEach((p, j) => {
      const cr = j % a.cols;
      const rr = Math.floor(j / a.cols);
      const col = o.language === 'ar' ? a.cols - 1 - cr : cr; // RTL page flow for Arabic workbooks
      const x = box.x0 + col * (slotW + gap) + (slotW - gridW) / 2;
      const yTop = box.y1 - rr * (slotH + gap) - (slotH - gridW - LABEL_PT) / 2;
      drawSudoku(page, cx.gridInk, p, x, yTop, a.cell, o, false);
      drawLabel(
        cx,
        page,
        { n: i + j + 1, id: p.id, level: `L${p.difficulty}` },
        x + gridW / 2,
        gridW,
        yTop - gridW - 10,
        8,
      );
      tick();
    });
    await yieldUi();
  }
}

type SmallLayout = Exclude<KeyLayout, 'full'>;
const thinner = <O extends { gridLine: number }>(o: O): O => ({ ...o, gridLine: Math.min(o.gridLine, 0.5) });
/** Answer-key cell size for a grid of `units` cells: the layout's target, shrunk only to fit the box width. */
function keyCell(layout: SmallLayout, units: number, box: Box, arabic: boolean) {
  const target = layout === 'compact' && arabic ? KEY_CELL.compact + 1 : KEY_CELL[layout];
  return Math.max(MIN_KEY_CELL_PT * 0.75, Math.min(target, (box.x1 - box.x0) / units));
}

/** The answers of one section drawn small: their sizes, and how one of them is drawn at its place. */
interface SmallKeys {
  sizes: { w: number; h: number }[];
  draw: (page: PDFPage, i: number, at: Placement) => void;
}
/** Designs 1 and 2: every section has key pages of its own. */
async function keyPages(cx: Ctx, title: string, k: SmallKeys) {
  const pages: PDFPage[] = [];
  packShelves(k.sizes, cx.box, cx.o.language === 'ar').forEach((at, i) =>
    k.draw((pages[at.page] ??= addPage(cx, title)), i, at),
  );
  await yieldUi();
}
/** Design 3: the keys of all sections one after another. */
async function sharedKeyPages(cx: Ctx, title: string, sections: { title: string; keys: SmallKeys }[]) {
  const rtl = cx.o.language === 'ar';
  const { heads, places } = flowKeys(
    sections.map((s) => s.keys.sizes),
    cx.box,
    rtl,
  );
  const pages: PDFPage[] = [];
  const on = (n: number) => (pages[n] ??= addPage(cx, title));
  for (const [i, s] of sections.entries()) {
    for (const h of heads)
      if (h.section === i)
        cx.ink.line(on(h.page), s.title.split(/\s+/), cx.box.x0, cx.box.x1, h.yTop - 11, 11, rtl, true);
    places[i].forEach((at, j) => s.keys.draw(on(at.page), j, at));
    await yieldUi();
  }
}

function sudokuSmallKeys(cx: Ctx, puzzles: SudokuPuzzle[], layout: SmallLayout): SmallKeys {
  const cell = keyCell(layout, puzzles[0].size, cx.box, false);
  const w = puzzles[0].size * cell;
  return {
    sizes: puzzles.map(() => ({ w, h: w + LABEL_PT })),
    draw: (page, i, { x, yTop }) => {
      drawSudoku(page, cx.gridInk, puzzles[i], x, yTop, cell, thinner(cx.o), true);
      drawLabel(cx, page, { n: i + 1 }, x + w / 2, w, yTop - w - 9, 7);
    },
  };
}
async function sudokuFullKeys(cx: Ctx, title: string, puzzles: SudokuPuzzle[], perPage: number) {
  const { o, box } = cx;
  const N = puzzles[0].size;
  const gap = o.gapPt ?? GAP_PT;
  const a = gridArrangement(perPage, box, N, gap);
  const slotW = (box.x1 - box.x0 - (a.cols - 1) * gap) / a.cols;
  const slotH = (box.y1 - box.y0 - (a.rows - 1) * gap) / a.rows;
  const gridW = N * a.cell;
  for (let i = 0; i < puzzles.length; i += perPage) {
    const page = addPage(cx, title);
    puzzles.slice(i, i + perPage).forEach((p, j) => {
      const cr = j % a.cols;
      const rr = Math.floor(j / a.cols);
      const col = o.language === 'ar' ? a.cols - 1 - cr : cr;
      const x = box.x0 + col * (slotW + gap) + (slotW - gridW) / 2;
      const yTop = box.y1 - rr * (slotH + gap) - (slotH - gridW - LABEL_PT) / 2;
      drawSudoku(page, cx.gridInk, p, x, yTop, a.cell, o, true);
      const label = { n: i + j + 1, id: p.id, level: `L${p.difficulty}` };
      drawLabel(cx, page, label, x + gridW / 2, gridW, yTop - gridW - 10, 8);
    });
    await yieldUi();
  }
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
  numbers = true,
) {
  const rtl = cw.language === 'ar';
  const black = rgb(0, 0, 0);
  for (let r = 0; r < cw.rows; r++)
    for (let c = 0; c < cw.cols; c++) {
      const vc = rtl ? cw.cols - 1 - c : c; // logical column 0 is on the right for Arabic
      const cx = x + vc * cell;
      const cy = yTop - (r + 1) * cell;
      const ch = cw.grid[r][c];
      if (ch === null)
        page.drawRectangle({
          x: cx,
          y: cy,
          width: cell,
          height: cell,
          color: o.inkSaving ? rgb(0.82, 0.82, 0.82) : black,
          borderColor: o.inkSaving ? black : undefined,
          borderWidth: o.inkSaving ? o.gridLine : 0,
        });
      else {
        page.drawRectangle({ x: cx, y: cy, width: cell, height: cell, borderColor: black, borderWidth: o.gridLine });
        const n = cw.numbers[r][c];
        if (numbers && n !== null) {
          const ns = cell * 0.28;
          const nx = rtl ? cx + cell - ink.width(String(n), ns) - 1.5 : cx + 1.5;
          ink.draw(page, String(n), nx, cy + cell - ns - 1, ns);
        }
        if (solution) {
          const s = cell * (numbers ? 0.55 : 0.62);
          const w = ink.width(ch, s);
          ink.draw(page, ch, cx + (cell - w) / 2, cy + cell * (numbers ? 0.25 : 0.24), s);
        }
      }
    }
}

async function crosswordSection(
  cx: Ctx,
  title: string,
  list: Crossword[],
  perPage: number,
  solutions: boolean,
  tick: () => void,
) {
  const { o, box, ink, W } = cx;
  const top = box.y1;
  const bottom = box.y0 + 6; // lowest clue baseline
  const halfGap = 18;
  const halfH = (top - bottom - halfGap) / 2;
  const maxGridW = box.x1 - box.x0;
  const colW = (box.x1 - box.x0 - 20) / 2;
  const sz = o.clueSize;
  const lh = sz * 1.45;
  const idH = 16;
  const midX = (box.x0 + box.x1) / 2;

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
  const halfCell = (cw: Crossword) => {
    const below = 14 + idH + (solutions ? 0 : clueHeight(clueColumns(cw)));
    const cell = Math.min(maxGridW / cw.cols, (halfH - below) / cw.rows, 30);
    return cell >= MIN_CELL_PT ? cell : null;
  };
  const cells = list.map((cw) => (perPage === 2 ? halfCell(cw) : null));
  const placements = placeCrosswords(
    cells.map((c) => c !== null),
    perPage,
  );
  let page: PDFPage | null = null;
  for (let i = 0; i < list.length; i++) {
    const cw = list[i];
    const rtl = cw.language === 'ar';
    const { newPage: fresh, slot } = placements[i];
    if (fresh || !page) page = addPage(cx, title);
    const full = slot === 'full';
    const gTop = slot === 1 ? top - halfH - halfGap : top;
    if (slot === 1) {
      const yRule = top - halfH - halfGap / 2;
      page.drawLine({
        start: { x: box.x0, y: yRule },
        end: { x: box.x1, y: yRule },
        thickness: 0.4,
        color: rgb(0.7, 0.7, 0.7),
      });
    }
    const cell = full
      ? Math.min(maxGridW / cw.cols, ((top - bottom) * (solutions ? 0.8 : 0.55)) / cw.rows, 30)
      : cells[i]!;
    if (cell < MIN_CELL_PT) throw new Error(`crossword grid not legible (${cell.toFixed(1)}pt)`);
    drawCrosswordGrid(page, cx.gridInk, cw, midX - (cw.cols * cell) / 2, gTop, cell, o, solutions);
    let y = gTop - cw.rows * cell - 14;
    drawLabel(cx, page, { n: i + 1, id: cw.id, level: `L${cw.difficulty}` }, W / 2, cw.cols * cell, y, 8);
    y -= idH;
    if (!solutions) {
      // RTL pages put "Across" on the right; on a full page the clues may continue on further pages
      // (both columns share the continuation pages, so "Down" never draws over continued "Across" clues)
      const cluePages: PDFPage[] = [page];
      clueColumns(cw).forEach((col, ci) => {
        const left = rtl ? (ci === 0 ? box.x1 - colW : box.x0) : ci === 0 ? box.x0 : box.x0 + colW + 20;
        let k = 0;
        let yy = y;
        const headW = ink.width(col.head, sz + 1, true);
        ink.draw(cluePages[0], col.head, rtl ? left + colW - headW : left, yy, sz + 1, true);
        yy -= lh * 1.2;
        for (const ln of col.lines) {
          if (full && yy < bottom) {
            k++;
            cluePages[k] ??= addPage(cx, title);
            yy = top;
          }
          ink.line(cluePages[k], ln, left, left + colW, yy, sz, rtl);
          yy -= lh;
        }
      });
      page = cluePages[cluePages.length - 1];
    }
    tick();
    await yieldUi();
  }
}

/** FB-02: compact/standard crossword answer keys — solution grids only (no clue text), many per page, each with its
 * puzzle number; the puzzle pages keep their full size. "full" keeps the previous full-size key pages. */
function crosswordSmallKeys(cx: Ctx, list: Crossword[], layout: SmallLayout): SmallKeys {
  const cells = list.map((cw) => keyCell(layout, cw.cols, cx.box, cw.language === 'ar'));
  return {
    sizes: list.map((cw, i) => ({ w: cw.cols * cells[i], h: cw.rows * cells[i] + LABEL_PT })),
    draw: (page, i, { x, yTop }) => {
      const w = list[i].cols * cells[i];
      drawCrosswordGrid(page, cx.gridInk, list[i], x, yTop, cells[i], thinner(cx.o), true, false);
      drawLabel(cx, page, { n: i + 1 }, x + w / 2, w, yTop - list[i].rows * cells[i] - 9, 7);
    },
  };
}

// ---------------------------------------------------------------- word search
function drawWordSearchGrid(
  page: PDFPage,
  ink: Ink,
  ws: WordSearch,
  x: number,
  yTop: number,
  cell: number,
  o: WorkbookOptions,
  solution: boolean,
) {
  const N = ws.size;
  const rtl = ws.language === 'ar';
  const vx = (c: number) => x + (rtl ? N - 1 - c : c) * cell; // left edge of logical column c
  if (solution)
    for (const w of ws.words) {
      const n = [...w.norm].length;
      const a = { x: vx(w.c) + cell / 2, y: yTop - (w.r + 0.5) * cell };
      const b = { x: vx(w.c + w.dc * (n - 1)) + cell / 2, y: yTop - (w.r + w.dr * (n - 1) + 0.5) * cell };
      page.drawLine({
        start: a,
        end: b,
        thickness: cell * 0.78,
        color: rgb(0.62, 0.62, 0.62),
        opacity: 0.45,
        lineCap: LineCapStyle.Round,
      });
    }
  // answer key of a Hidden Password puzzle: its password cells are circled (3.5.1, D-80)
  if (solution && ws.password)
    for (const [r, c] of ws.password.cells)
      page.drawCircle({
        x: vx(c) + cell / 2,
        y: yTop - (r + 0.5) * cell,
        size: cell * 0.42,
        borderColor: rgb(0, 0, 0),
        borderWidth: Math.max(0.6, cell * 0.06),
      });
  const size = cell * Math.min(0.62, Math.max(0.42, o.fontSize));
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      const ch = ws.grid[r][c];
      const w = ink.width(ch, size);
      const baseline = yTop - (r + 1) * cell + (cell - size * (rtl ? 0.62 : 0.72)) / 2 + (rtl ? size * 0.12 : 0);
      ink.draw(page, ch, vx(c) + (cell - w) / 2, baseline, size);
    }
  page.drawRectangle({
    x,
    y: yTop - N * cell,
    width: N * cell,
    height: N * cell,
    borderColor: rgb(0, 0, 0),
    borderWidth: o.gridLine,
  });
}

async function wordSearchSection(cx: Ctx, title: string, list: WordSearch[], perPage: number, tick: () => void) {
  const { o, box, ink } = cx;
  const maxWords = Math.max(...list.map((w) => w.words.length));
  const hasPw = list.some((w) => !!w.password);
  const a = wordSearchArrangement(perPage, box, list[0].size, maxWords, o.clueSize, hasPw);
  if (!a) throw new Error('word search layout not legible');
  const slotW = (box.x1 - box.x0 - (a.cols - 1) * GAP_PT) / a.cols;
  const slotH = (box.y1 - box.y0 - (a.rows - 1) * GAP_PT) / a.rows;
  const sz = o.clueSize;
  for (let i = 0; i < list.length; i += perPage) {
    const page = addPage(cx, title);
    list.slice(i, i + perPage).forEach((ws, j) => {
      const rtl = ws.language === 'ar';
      const cr = j % a.cols;
      const rr = Math.floor(j / a.cols);
      const col = o.language === 'ar' ? a.cols - 1 - cr : cr;
      const sx = box.x0 + col * (slotW + GAP_PT);
      const gridW = ws.size * a.cell;
      const x = sx + (slotW - gridW) / 2;
      const yTop = box.y1 - rr * (slotH + GAP_PT);
      drawWordSearchGrid(page, cx.gridInk, ws, x, yTop, a.cell, o, false);
      let y = yTop - gridW - 10;
      drawLabel(cx, page, { n: i + j + 1, id: ws.id, level: ws.difficulty }, sx + slotW / 2, gridW, y, 8);
      y -= LABEL_PT + 2;
      const L = wsListLayout(ws, slotW, sz);
      const colWidth = slotW / L.cols;
      ws.words.forEach((w, k) => {
        const lc = Math.floor(k / L.rows);
        const lr = k % L.rows;
        const left = rtl ? sx + slotW - (lc + 1) * colWidth : sx + lc * colWidth;
        ink.line(page, [w.word], left + 4, left + colWidth - 4, y - lr * sz * 1.5, sz, rtl);
      });
      if (ws.password) drawPasswordBlock(cx, page, ws, sx, slotW, y - L.rows * sz * 1.5 + sz * 0.3);
      tick();
    });
    await yieldUi();
  }
}

/**
 * Question-page block of a Hidden Password puzzle (FB-10): the reading instruction in the puzzle's language, its
 * optional clue and one empty box per password letter, laid out in reading order. The password itself is never
 * printed here — only in the answer key.
 */
function drawPasswordBlock(cx: Ctx, page: PDFPage, ws: WordSearch, sx: number, slotW: number, yTop: number) {
  const { ink, o } = cx;
  const pw = ws.password!;
  const rtl = ws.language === 'ar';
  const text = o.labels.password?.[ws.language];
  const sz = o.clueSize * 0.9;
  let y = yTop - sz * 1.35;
  if (text) {
    for (const words of ink.wrap(text.instructions, slotW - 8, sz, rtl).slice(0, 3)) {
      ink.line(page, words, sx + 4, sx + slotW - 4, y, sz, rtl);
      y -= sz * 1.35;
    }
    if (pw.clue) {
      const words = `${text.clue}: ${pw.clue}`.split(/\s+/);
      ink.line(page, words, sx + 4, sx + slotW - 4, y, sz, rtl);
      y -= sz * 1.35;
    }
  }
  const n = [...pw.norm].length;
  const b = Math.min(WS_PW_BOX, (slotW - 8) / n);
  const x0 = sx + (slotW - n * b) / 2;
  const top = y + sz * 0.6;
  for (let k = 0; k < n; k++)
    page.drawRectangle({
      x: x0 + k * b,
      y: top - b,
      width: b,
      height: b,
      borderColor: rgb(0, 0, 0),
      borderWidth: Math.min(o.gridLine, 0.8),
    });
}

/** Answer-key label: the puzzle number, and for a Hidden Password puzzle its password. */
function wordSearchSmallKeys(cx: Ctx, list: WordSearch[], layout: SmallLayout): SmallKeys {
  const cells = list.map((ws) => keyCell(layout, ws.size, cx.box, ws.language === 'ar'));
  return {
    sizes: list.map((ws, i) => ({ w: ws.size * cells[i], h: ws.size * cells[i] + LABEL_PT })),
    draw: (page, i, { x, yTop }) => {
      const w = list[i].size * cells[i];
      drawWordSearchGrid(page, cx.gridInk, list[i], x, yTop, cells[i], thinner(cx.o), true);
      const label = { n: i + 1, extra: list[i].password?.word };
      drawLabel(cx, page, label, x + w / 2, w, yTop - w - 9, 7, cx.o.language === 'ar');
    },
  };
}
async function wordSearchFullKeys(cx: Ctx, title: string, list: WordSearch[], perPage: number) {
  const { o, box } = cx;
  const a = gridArrangement(perPage, box, list[0].size);
  const slotW = (box.x1 - box.x0 - (a.cols - 1) * GAP_PT) / a.cols;
  const slotH = (box.y1 - box.y0 - (a.rows - 1) * GAP_PT) / a.rows;
  for (let i = 0; i < list.length; i += perPage) {
    const page = addPage(cx, title);
    list.slice(i, i + perPage).forEach((ws, j) => {
      const cr = j % a.cols;
      const rr = Math.floor(j / a.cols);
      const col = o.language === 'ar' ? a.cols - 1 - cr : cr;
      const cell = Math.min(a.cell, 30);
      const gridW = ws.size * cell;
      const x = box.x0 + col * (slotW + GAP_PT) + (slotW - gridW) / 2;
      const yTop = box.y1 - rr * (slotH + GAP_PT) - (slotH - gridW - LABEL_PT) / 2;
      drawWordSearchGrid(page, cx.gridInk, ws, x, yTop, cell, o, true);
      const label = { n: i + j + 1, id: ws.id, level: ws.difficulty, extra: ws.password?.word };
      drawLabel(cx, page, label, x + gridW / 2, gridW, yTop - gridW - 10, 8, o.language === 'ar');
    });
    await yieldUi();
  }
}

// ---------------------------------------------------------------- workbook
// ---------------------------------------------------------------- logic puzzles (Release G, D-69)
const logicOpts = (o: WorkbookOptions): LogicDrawOptions => ({
  gridLine: o.gridLine,
  inkSaving: !!o.inkSaving,
  language: o.language,
  magicLabel: (m) => (o.labels.magic ?? 'Magic sum {m}').replace('{m}', String(m)),
  t: (key, params) => translate(o.language, key, params),
  readable: (o.design ?? 1) >= 3,
});
/** What is printed above the puzzles of a section (design 3); empty for none. */
const rulesOf = (o: WorkbookOptions, list: LogicPuzzle[]) =>
  o.rules && (o.design ?? 1) >= 3 && list.length ? translate(o.language, `logic.rules.${list[0].kind}`) : '';
const logicUnits = (list: LogicPuzzle[], key = false) =>
  list.reduce(
    (a, p) => {
      const d = logicDims(p, key);
      return { w: Math.max(a.w, d.w), h: Math.max(a.h, d.h) };
    },
    { w: 1, h: 1 },
  );

/** Whether `perPage` boards of this section stay legible (cell >= MIN_CELL_PT) on the page geometry, below their `rules`;
 *  with `key`, the same for the answers at full size, which are printed without rules. */
export function logicLayoutFits(
  list: LogicPuzzle[],
  perPage: number,
  o: Parameters<typeof contentBox>[0] & { gapPt?: number },
  key = false,
  rules = '',
) {
  const { w, h } = logicUnits(list, key);
  const box = belowRules(contentBox(o), key ? '' : rules);
  return logicArrangement(perPage, box, w, h, o.gapPt ?? GAP_PT, LABEL_PT).unit >= MIN_CELL_PT;
}
/** Boards per page for these very puzzles: the number asked for, or the largest smaller choice at which every one of them
 *  is legible (Release Y). The choices are offered from the size of one sample board, and another board of the same level
 *  can be larger. */
export function logicPerPage(list: LogicPuzzle[], wanted: number, o: WorkbookOptions): number {
  const full = o.answerKey !== 'none' && o.keyLayout === 'full';
  const rules = rulesOf(o, list);
  return (
    LOGIC_PER_PAGE.filter(
      (n) => n <= wanted && logicLayoutFits(list, n, o, false, rules) && (!full || logicLayoutFits(list, n, o, true)),
    ).pop() ?? wanted
  );
}
/** Characters of the texts that the print fonts do not contain; a PDF shows an empty box for each. */
export async function missingGlyphs(texts: string[], arabicFont: string, latinFont: string): Promise<string[]> {
  const [ar, en] = await Promise.all([loadFk(pdfOutlineFont(arabicFont), 'arabic'), loadFk(latinFont, 'latin')]);
  const out = new Set<string>();
  for (const { segment } of new Intl.Segmenter().segment(texts.join(' ')))
    if (!/^\s+$/.test(segment)) {
      const f = AR.test(segment) ? ar : en;
      if (![...segment].every((c) => f.hasGlyphForCodePoint(c.codePointAt(0)!))) out.add(segment);
    }
  return [...out];
}

async function logicPages(
  cx: Ctx,
  title: string,
  list: LogicPuzzle[],
  perPage: number,
  solution: boolean,
  tick?: () => void,
) {
  const { o } = cx;
  const rules = solution ? '' : rulesOf(o, list);
  const box = belowRules(cx.box, rules);
  const gap = o.gapPt ?? GAP_PT;
  const { w, h } = logicUnits(list, solution);
  const a = logicArrangement(perPage, box, w, h, gap, LABEL_PT);
  if (a.unit < MIN_CELL_PT) throw new Error(`layout not legible (cell ${a.unit.toFixed(1)}pt < ${MIN_CELL_PT}pt)`);
  const u = Math.min(a.unit, 40);
  const slotW = (box.x1 - box.x0 - (a.cols - 1) * gap) / a.cols;
  const slotH = (box.y1 - box.y0 - (a.rows - 1) * gap) / a.rows;
  const lo = logicOpts(o);
  for (let i = 0; i < list.length; i += perPage) {
    const page = addPage(cx, title);
    if (rules) {
      const { x0, x1, y1 } = cx.box;
      flow(
        page,
        cx.ink,
        [{ label: '', text: rules }],
        x0,
        y1,
        x1 - x0,
        rulesLines(rules, cx.box),
        RULES_LINE,
        RULES_PT,
      );
    }
    list.slice(i, i + perPage).forEach((p, j) => {
      const d = logicDims(p, solution);
      const cr = j % a.cols;
      const rr = Math.floor(j / a.cols);
      const col = o.language === 'ar' ? a.cols - 1 - cr : cr;
      const x = box.x0 + col * (slotW + gap) + (slotW - d.w * u) / 2;
      const yTop = box.y1 - rr * (slotH + gap) - (slotH - d.h * u - LABEL_PT) / 2;
      drawLogic(page, cx.gridInk, p, x, yTop, u, lo, solution);
      drawLabel(
        cx,
        page,
        { n: i + j + 1, id: p.id, level: `L${p.level}` },
        x + (d.w * u) / 2,
        d.w * u,
        yTop - d.h * u - 10,
        8,
      );
      tick?.();
    });
    await yieldUi();
  }
}

function logicSmallKeys(cx: Ctx, list: LogicPuzzle[], layout: SmallLayout): SmallKeys {
  const { box } = cx;
  const lo = thinner(logicOpts(cx.o));
  const boards = list.map((p) => {
    const d = logicDims(p, true);
    const fit = (box.x1 - box.x0) / d.w;
    const u = Math.min(fit, Math.max(MIN_KEY_CELL_PT * 0.75, logicKeyMinUnit(p), Math.min(KEY_CELL[layout], fit)));
    return { p, u, w: d.w * u, h: d.h * u };
  });
  return {
    sizes: boards.map(({ w, h }) => ({ w, h: h + LABEL_PT })),
    draw: (page, i, { x, yTop }) => {
      const { p, u, w, h } = boards[i];
      drawLogic(page, cx.gridInk, p, x, yTop, u, lo, true);
      drawLabel(cx, page, { n: i + 1 }, x + w / 2, w, yTop - h - 9, 7);
    },
  };
}

export type WorkbookSection =
  | { type: 'sudoku'; title: string; perPage: number; puzzles: SudokuPuzzle[] }
  | { type: 'crossword'; title: string; perPage: number; puzzles: Crossword[] }
  | { type: 'wordsearch'; title: string; perPage: number; puzzles: WordSearch[] }
  | { type: 'logic'; title: string; perPage: number; puzzles: LogicPuzzle[] };

function smallKeys(cx: Ctx, s: WorkbookSection, layout: SmallLayout): SmallKeys {
  if (s.type === 'sudoku') return sudokuSmallKeys(cx, s.puzzles, layout);
  if (s.type === 'crossword') return crosswordSmallKeys(cx, s.puzzles, layout);
  if (s.type === 'logic') return logicSmallKeys(cx, s.puzzles, layout);
  return wordSearchSmallKeys(cx, s.puzzles, layout);
}

export interface WorkbookCover {
  title: string;
  subtitle?: string;
  /** contents list of the sections with their first page */
  contents: boolean;
  contentsLabel: string;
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

/**
 * One PDF with any number of sections in order (FB-04). Each section starts on a new page, numbers its puzzles from 1,
 * and — when an answer key is requested — gets its own key pages (appended after all sections, or in a separate PDF),
 * headed with the section title so every key maps to its puzzle by section and number.
 */
export async function buildWorkbookPdf(
  sections: WorkbookSection[],
  o: WorkbookOptions,
  opts: { cover?: WorkbookCover; onProgress?: (n: number) => void } = {},
): Promise<{ main: Uint8Array; key?: Uint8Array }> {
  const used = sections.filter((s) => s.puzzles.length > 0);
  if (!used.length) throw new Error('no puzzles to print');
  const [ink, gridInk] = await Promise.all([makeInk(o), makeGridInk(o)]);
  const [W, H] = pageDims(o);
  const box = contentBox(o);
  const ctx = async (title: string): Promise<Ctx> => ({
    doc: await newDoc(title, o),
    ink,
    gridInk,
    o,
    W,
    H,
    box,
    unnumbered: new Set(),
  });
  const main = await ctx(opts.cover?.title ?? o.labels.title);
  let done = 0;
  const tick = () => opts.onProgress?.(++done);
  const cover = opts.cover ? main.doc.addPage([W, H]) : null;
  if (cover) main.unnumbered.add(cover);
  const starts: number[] = [];
  for (const s of used) {
    starts.push(main.doc.getPageCount() + 1);
    const per = { ...o, perPage: s.perPage };
    const c = { ...main, o: per };
    if (s.type === 'sudoku') await sudokuSection(c, s.title, s.puzzles, s.perPage, tick);
    else if (s.type === 'crossword') await crosswordSection(c, s.title, s.puzzles, s.perPage, false, tick);
    else if (s.type === 'logic') await logicPages(c, s.title, s.puzzles, s.perPage, false, tick);
    else await wordSearchSection(c, s.title, s.puzzles, s.perPage, tick);
  }
  const layout = o.keyLayout ?? 'compact';
  const drawKeys = async (k: Ctx) => {
    const keys = o.labels.answers;
    if (layout !== 'full' && (o.design ?? 1) >= 3 && used.length > 1)
      return sharedKeyPages(
        k,
        keys,
        used.map((s) => ({ title: s.title, keys: smallKeys(k, s, layout) })),
      );
    for (const s of used) {
      const c = { ...k, o: { ...o, perPage: s.perPage } };
      const title = used.length > 1 || opts.cover ? `${keys} — ${s.title}` : keys;
      if (layout !== 'full') await keyPages(c, title, smallKeys(c, s, layout));
      else if (s.type === 'sudoku') await sudokuFullKeys(c, title, s.puzzles, s.perPage);
      else if (s.type === 'crossword') await crosswordSection(c, title, s.puzzles, s.perPage, true, () => {});
      else if (s.type === 'logic') await logicPages(c, title, s.puzzles, s.perPage, true);
      else await wordSearchFullKeys(c, title, s.puzzles, s.perPage);
    }
  };
  let keyCtx: Ctx | null = null;
  if (o.answerKey === 'appended') {
    starts.push(main.doc.getPageCount() + 1);
    await drawKeys(main);
  } else if (o.answerKey === 'separate') {
    keyCtx = await ctx(o.labels.answers);
    await drawKeys(keyCtx);
  }
  if (cover && opts.cover) {
    const m = mm(o.marginMm);
    const rtl = o.language === 'ar';
    const fine = refined(o);
    ink.centered(cover, opts.cover.title, W / 2, H * 0.62, Math.max(24, o.titleSize * 1.8), true);
    if (fine)
      cover.drawLine({
        start: { x: W * 0.4, y: H * 0.62 - 18 },
        end: { x: W * 0.6, y: H * 0.62 - 18 },
        thickness: 1.2,
        color: RULE,
      });
    if (opts.cover.subtitle) ink.centered(cover, opts.cover.subtitle, W / 2, H * 0.62 - 40, o.titleSize);
    if (opts.cover.contents) {
      let y = H * 0.45;
      const left = Math.max(m, W * 0.25);
      const right = W - left;
      if (fine) ink.line(cover, opts.cover.contentsLabel.split(/\s+/), left, right, y, o.clueSize + 2, rtl, true);
      else ink.centered(cover, opts.cover.contentsLabel, W / 2, y, o.clueSize + 2, true);
      y -= 24;
      const rows = used.map((s, i) => [`${s.title} (${s.puzzles.length})`, String(starts[i])]);
      if (o.answerKey === 'appended') rows.push([o.labels.answers, String(starts[used.length])]);
      for (const [label, pg] of rows) {
        const lw = ink.width(label, o.clueSize, false, rtl);
        const pw = ink.width(pg, o.clueSize);
        if (fine) {
          // dotted leader between the section and its page
          const tw = textWidth(ink, label, o.clueSize, rtl) + 6;
          const from = rtl ? left + pw + 6 : left + tw;
          const to = rtl ? right - tw : right - pw - 6;
          if (to > from)
            cover.drawLine({
              start: { x: from, y: y + 1 },
              end: { x: to, y: y + 1 },
              thickness: 0.8,
              color: RULE,
              dashArray: [0.8, 3],
            });
        }
        if (rtl) {
          ink.line(cover, label.split(/\s+/), right - lw, right, y, o.clueSize, true);
          ink.draw(cover, pg, left, y, o.clueSize);
        } else {
          ink.line(cover, label.split(/\s+/), left, left + lw, y, o.clueSize, false);
          ink.draw(cover, pg, right - pw, y, o.clueSize);
        }
        y -= o.clueSize * 1.8;
      }
    }
  }
  numberPages(main);
  if (keyCtx) {
    numberPages(keyCtx);
    return { main: await main.doc.save(), key: await keyCtx.doc.save() };
  }
  return { main: await main.doc.save() };
}
