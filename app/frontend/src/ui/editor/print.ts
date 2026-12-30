// One puzzle as a PDF with its answer page (F08), with the owner's PDF fonts and sizes from the settings.
import type { CustomKind, CustomPuzzle } from '../../engines/custom.ts';
import type { PrintableLogic } from '../../engines/logic/index.ts';
import type { Crossword } from '../../engines/puzzles/crossword.ts';
import type { SudokuPuzzle } from '../../engines/puzzles/sudoku.ts';
import type { WordSearch } from '../../engines/puzzles/wordsearch.ts';
import { translate } from '../../i18n/strings.ts';
import type { AnagramPuzzle } from '../../engines/logic/anagram.ts';
import { printFonts } from '../../pdf/font-files.ts';
import { GAP_PT, PRINT_DESIGN } from '../../pdf/layout.ts';
import { buildWorkbookPdf, missingGlyphs, type WorkbookSection } from '../../pdf/workbook.ts';
import type { Settings } from '../../settings/store.ts';

export async function printCustom(
  kind: CustomKind,
  puzzle: CustomPuzzle,
  title: string,
  language: 'ar' | 'en',
  pdf: Settings['pdf'],
): Promise<{ blob: Blob; missing: string[] }> {
  const L = (k: string) => translate(language, k);
  const fonts = printFonts(pdf);
  const cw = puzzle as Crossword;
  // what was typed freely can hold characters that no print font has
  const free =
    kind === 'crossword'
      ? [...cw.across, ...cw.down].map((c) => c.clue)
      : kind === 'anagram'
        ? (puzzle as AnagramPuzzle).words.map((w) => w.clue)
        : [];
  const missing = await missingGlyphs([title, ...free], fonts.arabicFont, fonts.latinFont);
  const section: WorkbookSection =
    kind === 'sudoku'
      ? { type: 'sudoku', title, perPage: 1, puzzles: [puzzle as SudokuPuzzle] }
      : kind === 'crossword'
        ? { type: 'crossword', title, perPage: 1, puzzles: [puzzle as Crossword] }
        : kind === 'wordsearch'
          ? { type: 'wordsearch', title, perPage: 1, puzzles: [puzzle as WordSearch] }
          : { type: 'logic', title, perPage: 1, puzzles: [puzzle as PrintableLogic] };
  const res = await buildWorkbookPdf([section], {
    pageSize: 'A4',
    orientation: 'portrait',
    marginMm: 15,
    perPage: 1,
    gridLine: 0.6,
    fontSize: 0.55,
    titleSize: pdf.titleSize,
    clueSize: pdf.clueSize,
    pageNumbers: true,
    showIds: false,
    answerKey: 'appended',
    keyLayout: 'compact',
    language,
    ...fonts,
    gapPt: GAP_PT,
    design: PRINT_DESIGN,
    rules: true,
    labels: {
      title,
      answers: L('wb.title.answers'),
      across: L('cw.across'),
      down: L('cw.down'),
      page: L('common.page'),
      number: L('wb.no'),
      words: L('ws.words'),
      magic: L('wb.magicSum'),
    },
  });
  return { blob: new Blob([res.main as BlobPart], { type: 'application/pdf' }), missing };
}
