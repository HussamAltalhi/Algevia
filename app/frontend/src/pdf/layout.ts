// Page geometry and legibility rules (no pdf-lib dependency).
// ---------------------------------------------------------------- options
export interface WorkbookOptions {
  pageSize: 'A4' | 'Letter';
  marginMm: number;
  perPage: 1 | 2 | 4 | 6;
  gridLine: number; // pt, thick lines = 2.5×
  fontSize: number; // grid digits/letters (relative scale, 0.45–0.7 of cell)
  titleSize: number;
  clueSize: number;
  pageNumbers: boolean;
  showIds: boolean;
  answerKey: 'none' | 'appended' | 'separate';
  language: 'ar' | 'en';
  arabicFont: string;
  latinFont: string;
  /** Font for grid digits/letters (Latin); Arabic grid letters use the Arabic font. */
  gridFont?: string;
  labels: { title: string; answers: string; across: string; down: string; page: string };
}
export const PAGE = { A4: [595.28, 841.89], Letter: [612, 792] } as const;
export const mm = (v: number) => (v * 72) / 25.4;
export const MIN_CELL_PT = 14;

/** Same Creator/Producer in the combined and the separate-key PDFs (AUD-020). */
export const PDF_CREATOR = 'Algevia';
export const PDF_PRODUCER = 'Algevia (pdf-lib, fontkit)';

/** Crossword layouts offered by the workbook: one per page, or two per page (top and bottom halves). */
export const CROSSWORD_LAYOUTS = [1, 2] as const;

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

export function sudokuLayoutFits(
  size: number,
  perPage: number,
  o: Pick<WorkbookOptions, 'pageSize' | 'marginMm'>,
): { fits: boolean; cell: number } {
  const [W, H] = PAGE[o.pageSize];
  const m = mm(o.marginMm);
  const [cols, rows] = perPage === 1 ? [1, 1] : perPage === 2 ? [1, 2] : perPage === 4 ? [2, 2] : [2, 3];
  const cw = (W - 2 * m - (cols - 1) * 24) / cols;
  const ch = (H - 2 * m - 60 - rows * 22 - (rows - 1) * 12) / rows;
  const cell = Math.min(cw, ch) / size;
  return { fits: cell >= MIN_CELL_PT, cell };
}
