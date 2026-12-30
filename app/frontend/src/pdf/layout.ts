// Page geometry and legibility rules (no pdf-lib dependency).
// FB-01/FB-02 (owner feedback, D-62): orientation, margins from exactly 0 mm, 1–9 Sudoku per page, compact answer keys.
// ---------------------------------------------------------------- options
export type Orientation = 'portrait' | 'landscape';
/** Answer-key size: compact (recommended, many small grids per page), standard (medium) or full (puzzle size). */
export type KeyLayout = 'compact' | 'standard' | 'full';

export type PrintDesign = 1 | 2 | 3;
export const PRINT_DESIGN: PrintDesign = 3;

export interface WorkbookOptions {
  pageSize: 'A4' | 'Letter';
  orientation?: Orientation; // default portrait
  /** Outer page margin, 0–30 mm. 0 means the content may reach the paper edge (printers may still clip). */
  marginMm: number;
  /** Puzzles per page for the section being drawn (Sudoku 1–9, crosswords 1–2, word search 1–4). */
  perPage: number;
  gridLine: number; // pt, thick lines = 2.5×
  fontSize: number; // grid digits/letters (relative scale, 0.45–0.7 of cell)
  titleSize: number;
  clueSize: number;
  pageNumbers: boolean;
  showIds: boolean;
  answerKey: 'none' | 'appended' | 'separate';
  keyLayout?: KeyLayout; // default compact
  language: 'ar' | 'en';
  arabicFont: string;
  latinFont: string;
  /** Font for grid digits/letters (Latin); Arabic grid letters use the Arabic font. */
  gridFont?: string;
  /** Release G (D-69): print block cells and shaded answers in light grey instead of black */
  inkSaving?: boolean;
  /** Release G (D-69): space between puzzles on a page, pt (Sudoku and logic sections); default GAP_PT */
  gapPt?: number;
  /** Page design (H11): 1 = up to version 3.5.1, 2 = refined header, labels and cover, 3 (D-90) = 2 with the small answer
   * keys of all sections one after another, clues left out of a key where they would be too small to read, and the rules of
   * logic puzzles. Absent = 1. A stored workbook keeps its design, so that it rebuilds exactly. */
  design?: PrintDesign;
  /** Design 3: the rules of a logic section above its puzzles, on every page */
  rules?: boolean;
  labels: {
    title: string;
    answers: string;
    across: string;
    down: string;
    page: string;
    /** "No." label put before every puzzle number, on the puzzle and on its answer key */
    number?: string;
    /** word-search word list heading */
    words?: string;
    /** magic-square header, with {m} for the magic sum */
    magic?: string;
    /** Hidden Password word search (3.5.1, D-80): instructions and the clue label, in the PUZZLE's language (its
     * reading direction is part of the instruction) */
    password?: Record<'ar' | 'en', { instructions: string; clue: string }>;
  };
}
export const PAGE = { A4: [595.28, 841.89], Letter: [612, 792] } as const;
export const mm = (v: number) => (v * 72) / 25.4;
export const MIN_CELL_PT = 14;
/** Smallest answer-key cell: digits and letters are drawn at ~55% of the cell, so ≥ 6.6 pt text. */
export const MIN_KEY_CELL_PT = 12;
export const MARGIN_RANGE = { min: 0, max: 30, step: 0.5 } as const;
export const SUDOKU_PER_PAGE = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
/** Target answer-key cell per key layout (full = the puzzle's own size). */
export const KEY_CELL: Record<Exclude<KeyLayout, 'full'>, number> = { compact: MIN_KEY_CELL_PT, standard: 18 };

/** Same Creator/Producer in the combined and the separate-key PDFs (AUD-020). */
export const PDF_CREATOR = 'Algevia';
export const PDF_PRODUCER = 'Algevia (pdf-lib, fontkit)';

/** Crossword layouts offered by the workbook: one per page, or two per page (top and bottom halves). */
export const CROSSWORD_LAYOUTS = [1, 2] as const;

export const clampMargin = (v: number) =>
  Number.isFinite(v) ? Math.min(MARGIN_RANGE.max, Math.max(MARGIN_RANGE.min, Math.round(v * 2) / 2)) : 15;

/** Page width and height in points for the size and orientation. */
export function pageDims(o: Pick<WorkbookOptions, 'pageSize' | 'orientation'>): [number, number] {
  const [w, h] = PAGE[o.pageSize];
  return o.orientation === 'landscape' ? [h, w] : [w, h];
}

export interface Box {
  x0: number;
  y0: number; // bottom
  x1: number;
  y1: number; // top
}
/**
 * The drawable area below the title and above the page number. The only space reserved besides the chosen margin is
 * the title band and the page-number band (both inside the margin) and half of the thickest grid line, so a grid
 * drawn at the box edge is never cut in half by the paper edge when the margin is 0.
 */
export function contentBox(
  o: Pick<WorkbookOptions, 'pageSize' | 'orientation' | 'marginMm' | 'titleSize' | 'pageNumbers' | 'gridLine'>,
): Box {
  const [W, H] = pageDims(o);
  const m = mm(o.marginMm);
  const edge = Math.max(o.gridLine * 2.5, 1) / 2;
  return {
    x0: m + edge,
    x1: W - m - edge,
    y1: H - m - (o.titleSize + 12),
    y0: m + (o.pageNumbers ? 14 : 0) + edge,
  };
}

/** Space under each grid for its number/identifier label. */
export const LABEL_PT = 12;
export const GAP_PT = 14;

/**
 * Best columns × rows for n equal square grids of `units` cells per side in a box: the arrangement with the largest
 * cell. Each slot keeps LABEL_PT under its grid and GAP_PT between neighbours.
 */
export function gridArrangement(
  n: number,
  box: Box,
  units: number,
  gap = GAP_PT,
): { cols: number; rows: number; cell: number } {
  const bw = box.x1 - box.x0;
  const bh = box.y1 - box.y0;
  let best = { cols: 1, rows: n, cell: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const cw = (bw - (cols - 1) * gap) / cols / units;
    const ch = (bh - rows * LABEL_PT - (rows - 1) * gap) / rows / units;
    const cell = Math.min(cw, ch);
    if (cell > best.cell + 1e-9) best = { cols, rows, cell };
  }
  return best;
}

export function sudokuLayoutFits(
  size: number,
  perPage: number,
  o: Pick<WorkbookOptions, 'pageSize' | 'marginMm'> &
    Partial<Pick<WorkbookOptions, 'orientation' | 'titleSize' | 'pageNumbers' | 'gridLine' | 'gapPt'>>,
): { fits: boolean; cell: number; cols: number; rows: number } {
  const box = contentBox({ titleSize: 16, pageNumbers: true, gridLine: 0.6, ...o });
  const a = gridArrangement(perPage, box, size, o.gapPt ?? GAP_PT);
  return { fits: a.cell >= MIN_CELL_PT, ...a };
}

export interface Placement {
  page: number; // 0-based page index within the packed run
  x: number; // left edge of the item
  yTop: number; // top edge of the item
}
/**
 * Shelf packing for answer keys (FB-02): items keep their order and fill rows in reading direction (right to left for
 * Arabic workbooks), a row wraps when the next item does not fit, and a page breaks when the next row does not fit.
 * An item larger than the box still gets a row (and a page) of its own; callers scale items to the box first.
 */
export function packShelves(items: { w: number; h: number }[], box: Box, rtl: boolean, gap = GAP_PT): Placement[] {
  const out: Placement[] = [];
  let page = 0;
  let rowTop = box.y1;
  let rowH = 0;
  let used = 0; // width used in the current row
  for (const it of items) {
    if (used > 0 && used + gap + it.w > box.x1 - box.x0 + 1e-6) {
      rowTop -= rowH + gap;
      used = 0;
      rowH = 0;
    }
    if (used === 0 && rowTop - it.h < box.y0 - 1e-6 && rowTop < box.y1) {
      page++;
      rowTop = box.y1;
    }
    const offset = used === 0 ? 0 : used + gap;
    const x = rtl ? box.x1 - offset - it.w : box.x0 + offset;
    out.push({ page, x, yTop: rowTop });
    used = offset + it.w;
    rowH = Math.max(rowH, it.h);
  }
  return out;
}

/** Height of a section's name above its answer keys (design 3). */
export const KEY_HEAD_PT = 20;
/**
 * Design 3 (D-90): the small answer keys of all sections one after another, so that a short section does not take a page of
 * its own. A row goes to the next page as a whole. With several sections, a section's name stands above its first row,
 * never alone at the foot of a page, and again on every page on which the section goes on.
 */
export function flowKeys(sections: readonly { w: number; h: number }[][], box: Box, rtl: boolean, gap = GAP_PT) {
  const width = box.x1 - box.x0 + 1e-6;
  const heads: { section: number; page: number; yTop: number }[] = [];
  let page = 0;
  let y = box.y1;
  const places = sections.map((items, section) => {
    const out: Placement[] = [];
    let named = sections.length < 2;
    for (let i = 0; i < items.length;) {
      const row = [items[i]];
      for (let used = items[i].w; i + row.length < items.length;) {
        const next = items[i + row.length];
        used += gap + next.w;
        if (used > width) break;
        row.push(next);
      }
      const h = Math.max(...row.map((it) => it.h));
      if (y < box.y1 && y - h - (named ? 0 : KEY_HEAD_PT) < box.y0 - 1e-6) {
        page++;
        y = box.y1;
        named = sections.length < 2;
      }
      if (!named) {
        heads.push({ section, page, yTop: y });
        y -= KEY_HEAD_PT;
        named = true;
      }
      let offset = 0;
      for (const it of row) {
        out.push({ page, x: rtl ? box.x1 - offset - it.w : box.x0 + offset, yTop: y });
        offset += it.w + gap;
      }
      y -= h + gap;
      i += row.length;
    }
    return out;
  });
  return { heads, places };
}

/** The rules above logic puzzles (design 3): their size, and the lines they need at most on this width. A text that is
 *  wider in the chosen font is set a little smaller. */
export const RULES_PT = 9;
export const RULES_LINE = 12;
export const rulesLines = (text: string, box: Box) =>
  Math.ceil((text.length * RULES_PT * (/[\u0600-\u06FF]/.test(text) ? 0.46 : 0.54)) / (box.x1 - box.x0));
export const belowRules = (box: Box, text: string): Box =>
  text ? { ...box, y1: box.y1 - rulesLines(text, box) * RULES_LINE - 8 } : box;

export const WS_LIST_COL = 104; // pt per word-list column
export function wsListLayout(ws: { words: unknown[] }, width: number, sz: number) {
  const cols = Math.max(1, Math.min(4, Math.floor(width / WS_LIST_COL)));
  const rows = Math.ceil(ws.words.length / cols);
  return { cols, rows, height: sz * 1.5 * (rows + 1) };
}

/** Height under a Hidden Password puzzle's word list: up to three lines of instructions, a clue line and the row of
 * empty password boxes (3.5.1, D-80). */
export const wsPasswordExtra = (clueSize: number) => clueSize * 1.35 * 4 + WS_PW_BOX + 8;
/** Side of one empty password box, pt (smaller when the slot is narrow). */
export const WS_PW_BOX = 18;

/** Best arrangement of n word-search puzzles (grid + word list [+ password block]) per page; null when not legible. */
export function wordSearchArrangement(
  n: number,
  box: Box,
  size: number,
  words: number,
  clueSize: number,
  password = false,
) {
  let best: { cols: number; rows: number; cell: number } | null = null;
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const slotW = (box.x1 - box.x0 - (cols - 1) * GAP_PT) / cols;
    const slotH = (box.y1 - box.y0 - (rows - 1) * GAP_PT) / rows;
    const listCols = Math.max(1, Math.min(4, Math.floor(slotW / WS_LIST_COL)));
    const listH = clueSize * 1.5 * (Math.ceil(words / listCols) + 1);
    const extra = password ? wsPasswordExtra(clueSize) : 0;
    const cell = Math.min(slotW / size, (slotH - listH - extra - LABEL_PT - 6) / size, 30);
    if (!best || cell > best.cell) best = { cols, rows, cell };
  }
  return best && best.cell >= MIN_CELL_PT ? best : null;
}

export type CrosswordPlacement = { newPage: boolean; slot: 0 | 1 | 'full' };

/**
 * Where each crossword goes, in order (AUD-020). With two per page, a crossword that fits half a page takes the next
 * free half; one that does not fit gets a page of its own (its clues may continue on further pages), and the crossword
 * after it starts a new page. With one per page every crossword gets its own page.
 */
export function placeCrosswords(fitsHalf: readonly boolean[], perPage: number): CrosswordPlacement[] {
  let free: 0 | 1 | null = null; // the next free half on the current page, or null when a new page is needed
  return fitsHalf.map((fits) => {
    if (perPage !== 2 || !fits) {
      free = null;
      return { newPage: true, slot: 'full' };
    }
    if (free === 1) {
      free = null;
      return { newPage: false, slot: 1 };
    }
    free = 1;
    return { newPage: true, slot: 0 };
  });
}

/** A word that is wider than the line, cut into pieces that fit (a long address in the clue of an own puzzle). */
function pieces(word: string, max: number, width: (s: string) => number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const { segment } of new Intl.Segmenter().segment(word)) {
    if (cur && width(cur + segment) > max) {
      out.push(cur);
      cur = '';
    }
    cur += segment;
  }
  return cur ? [...out, cur] : out;
}
/** Greedy word wrap; returns lines of words. */
export function wrapWords(text: string, max: number, width: (s: string) => number, space: number): string[][] {
  const lines: string[][] = [];
  let cur: string[] = [];
  let w = 0;
  for (const whole of text.split(/\s+/).filter(Boolean)) {
    const full = width(whole);
    const parts = full > max ? pieces(whole, max, width) : [whole];
    for (const word of parts) {
      const ww = parts.length > 1 ? width(word) : full;
      if (cur.length && w + space + ww > max) {
        lines.push(cur);
        cur = [];
        w = 0;
      }
      w += (cur.length ? space : 0) + ww;
      cur.push(word);
    }
  }
  if (cur.length) lines.push(cur);
  return lines;
}
