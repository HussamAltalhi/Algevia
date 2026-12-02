// PDF font choices (kept separate so pages can list them without loading pdf-lib).
export const PDF_ARABIC_FONTS = [
  'noto-naskh-arabic',
  'noto-sans-arabic',
  'amiri',
  'aref-ruqaa',
  'aref-ruqaa-ink',
  'baloo-bhaijaan-2',
  'ibm-plex-sans-arabic',
  'cairo',
  'tajawal',
  'almarai',
  'readex-pro',
  'vazirmatn',
  'noto-kufi-arabic',
  'lateef',
  'scheherazade-new',
];
export const PDF_LATIN_FONTS = ['noto-sans', 'inter', 'roboto', 'source-serif-4'];

/** PDF fonts drawn with another font's outlines (R-016, D-43). Aref Ruqaa Ink is a colour font: its letters are colour
 * layers the PDF builder cannot draw (they came out invisible), so PDFs use Aref Ruqaa — the same letterforms, in
 * black. The interface still shows Aref Ruqaa Ink in colour. */
const PDF_OUTLINES: Record<string, string> = { 'aref-ruqaa-ink': 'aref-ruqaa' };
export const pdfOutlineFont = (id: string) => PDF_OUTLINES[id] ?? id;
/** True when the chosen PDF font is printed with another font's letterforms (the page explains it). */
export const pdfFontSubstituted = (id: string) => pdfOutlineFont(id) !== id;
