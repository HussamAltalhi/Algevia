// Arabic normalization policy for crossword grids (ported from the legacy studio/puzzles/arabic.py policy).
// Grid form of an answer:
//  1. Diacritics (harakat, tanween, shadda, sukun, dagger alif, Quranic marks) are removed.
//  2. Tatweel (U+0640) is removed.
//  3. Alif variants أ إ آ ٱ → ا (bare alif) — the usual crossword convention.
//  4. ء ؤ ئ ة ى are KEPT as distinct letters (different spellings; crossings must match exactly).
//  5. Spaces, hyphens, ZWNJ and RLM inside multi-word answers are removed; the clue states the word count.
//  6. Persian/Urdu look-alikes are mapped: ی→ي  ک→ك  ە→ه  ۀ→ه.
//  7. Digits and Latin letters are not allowed in Arabic answers.
// The displayed spelling (clues, answer list) is never altered; only the grid letters are normalized.

export const ARABIC_LETTERS = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي' + 'ءؤئةى';
const DIACRITICS = /[ؐ-ًؚ-ٰٟۖ-ۭ]/g;
const ALIF: Record<string, string> = { 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا' };
const LOOKALIKE: Record<string, string> = { 'ی': 'ي', 'ک': 'ك', 'ە': 'ه', 'ۀ': 'ه' };

export function stripDiacritics(s: string): string {
  return s.replace(DIACRITICS, '').replace(/ـ/g, '');
}

export function normalizeArabic(word: string): string {
  let s = word.normalize('NFC');
  s = stripDiacritics(s);
  s = [...s].map((ch) => ALIF[ch] ?? LOOKALIKE[ch] ?? ch).join('');
  return s.replace(/[\s\-‌‏‎]/g, '');
}

export function isValidArabicAnswer(norm: string): boolean {
  return norm.length >= 2 && [...norm].every((ch) => ARABIC_LETTERS.includes(ch));
}

export function normalizeEnglish(word: string): string {
  return word
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[\s\-']/g, '');
}
export const isValidEnglishAnswer = (norm: string) => norm.length >= 2 && /^[A-Z]+$/.test(norm);

export function wordCount(display: string): number {
  return display
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean).length;
}
