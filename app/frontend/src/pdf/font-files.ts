// Files of the PDF fonts (Fontsource, self-hosted). Kept apart from workbook.ts, so that a page can have them stored for
// printing offline without loading the PDF library (Release Y, D-88).
import type { PackState, Step } from '../data/packs.ts';
import { PDF_ARABIC_FONTS, PDF_LATIN_FONTS, pdfOutlineFont } from './fonts.ts';

const FONT_FILES = import.meta.glob(
  [
    '/node_modules/@fontsource/{aref-ruqaa,baloo-bhaijaan-2,noto-sans-arabic,noto-naskh-arabic,ibm-plex-sans-arabic,cairo,tajawal,amiri,almarai,readex-pro,vazirmatn,noto-kufi-arabic,lateef,scheherazade-new}/files/*-arabic-400-normal.woff',
    '/node_modules/@fontsource/{noto-sans,inter,roboto,source-serif-4}/files/*-latin-{400,700}-normal.woff',
  ],
  { query: '?url', import: 'default' },
) as Record<string, () => Promise<string>>;

/** A print font is not on the device yet and could not be fetched. */
export class PdfFontError extends Error {
  override name = 'PdfFontError';
}
export async function fontFile(id: string, subset: 'arabic' | 'latin', weight = 400): Promise<ArrayBuffer> {
  const load = FONT_FILES[`/node_modules/@fontsource/${id}/files/${id}-${subset}-${weight}-normal.woff`];
  if (!load) throw new Error(`PDF font not available: ${id} ${subset} ${weight}`);
  const res = await fetch(await load()).catch(() => null);
  if (!res?.ok) throw new PdfFontError(id);
  return res.arrayBuffer();
}

// ------------------------------------------------------------------ all of them on the device (Release Z, G07)
const FONT_CACHE = 'algevia-fonts'; // shared with the service worker (public/sw.js)
/** size of all print fonts together; tests/unit/packs.test.ts compares it with the files */
export const PRINT_FONT_BYTES = 951_000;
const fontUrls = async () =>
  (await Promise.all(Object.values(FONT_FILES).map((f) => f())))
    .map((u) => new URL(u, location.href).href)
    .filter((u) => !u.startsWith('data:'));

export async function printFontState(): Promise<PackState> {
  const cache = typeof caches === 'undefined' ? null : await caches.open(FONT_CACHE).catch(() => null);
  const urls = await fontUrls();
  const keys = new Set(((await cache?.keys()) ?? []).map((k) => k.url));
  const stored = urls.filter((u) => keys.has(u)).length;
  return {
    status: !stored ? 'none' : stored === urls.length ? 'current' : 'part',
    stored,
    files: urls.length,
    bytes: Math.round((PRINT_FONT_BYTES * stored) / urls.length),
  };
}
export async function storePrintFonts(step: Step, signal: AbortSignal) {
  const cache = await caches.open(FONT_CACHE);
  const urls = await fontUrls();
  for (const [i, u] of urls.entries()) {
    signal.throwIfAborted();
    if (!(await cache.match(u))) {
      const res = await fetch(u, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await cache.put(u, res);
    }
    step(i + 1, urls.length);
  }
}
export async function removePrintFonts() {
  const cache = await caches.open(FONT_CACHE);
  for (const u of await fontUrls()) await cache.delete(u);
}

export interface PrintFonts {
  arabicFont: string;
  latinFont: string;
  gridFont: string;
}
/** The fonts of the settings, as far as a PDF can use them. */
export function printFonts(pdf: { arabicFont: string; englishFont: string; gridFont: string }): PrintFonts {
  const latinFont = PDF_LATIN_FONTS.includes(pdf.englishFont) ? pdf.englishFont : 'noto-sans';
  return {
    arabicFont: PDF_ARABIC_FONTS.includes(pdf.arabicFont) ? pdf.arabicFont : 'noto-naskh-arabic',
    latinFont,
    gridFont: PDF_LATIN_FONTS.includes(pdf.gridFont) ? pdf.gridFont : latinFont,
  };
}
/** Fetches the files that a PDF with these fonts needs. The service worker keeps every font file it has served once, so
 *  printing works offline after a page that prints has been open online. On the very first visit the worker is still
 *  being installed: the files are asked for as soon as it answers for the page. */
export async function keepPrintFonts(f: PrintFonts): Promise<void> {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  if (!sw.controller)
    await new Promise<void>((done) => sw.addEventListener('controllerchange', () => done(), { once: true }));
  const latin = [...new Set([f.latinFont, f.gridFont])];
  await Promise.all([
    fontFile(pdfOutlineFont(f.arabicFont), 'arabic'),
    ...latin.flatMap((id) => [fontFile(id, 'latin', 400), fontFile(id, 'latin', 700)]),
  ]).catch(() => undefined); // offline: printing says so when it is asked for
}
