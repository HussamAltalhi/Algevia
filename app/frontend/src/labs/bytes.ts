// Text as bytes (E09): UTF-8 with its bit patterns, Base64 and Base64url (RFC 4648), hexadecimal and percent-encoding
// (RFC 3986). Decoding is strict and says where the input is wrong.
import type { Bi } from '../learn/types.ts';
import { bad, latinDigits, ok, say, type Read, type Reader } from './read.ts';

export const MAX_TEXT = 300;
/** Any text of at most MAX_TEXT characters without half of a surrogate pair. */
export const readText: Reader<number[]> = (text) => {
  if (text.length > 2 * MAX_TEXT) return bad('labs.err.long', { n: MAX_TEXT });
  if (!text) return bad('labs.err.empty');
  const cps = [...text].map((c) => c.codePointAt(0)!);
  if (cps.length > MAX_TEXT) return bad('labs.err.long', { n: MAX_TEXT });
  const half = cps.findIndex((c) => c >= 0xd800 && c <= 0xdfff);
  return half >= 0
    ? say(
        `Character ${half + 1} is half of a surrogate pair; alone it is not a character and has no UTF-8 form.`,
        `الرمز رقم ${half + 1} نصف زوج بديل (surrogate)، وهو وحده ليس رمزًا ولا صورة له في UTF-8.`,
      )
    : ok(cps);
};

/** How many characters a reader sees, as the browser divides the text; null when the browser cannot tell. */
export const visibleCount = (text: string): number | null =>
  typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter().segment(text)].length : null;

export interface Utf8Byte {
  byte: number;
  /** the fixed bits that say what kind of byte this is, and the bits taken from the code point */
  mark: string;
  data: string;
}
/** 1 byte below U+0080, 2 below U+0800, 3 below U+10000, otherwise 4. */
export function utf8Of(cp: number): Utf8Byte[] {
  const n = cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
  const width = [7, 11, 16, 21][n - 1];
  const bits = cp.toString(2).padStart(width, '0');
  const make = (mark: string, data: string): Utf8Byte => ({ byte: parseInt(mark + data, 2), mark, data });
  if (n === 1) return [make('0', bits)];
  const lead = width - 6 * (n - 1);
  return [
    make('1'.repeat(n) + '0', bits.slice(0, lead)),
    ...Array.from({ length: n - 1 }, (_, i) => make('10', bits.slice(lead + 6 * i, lead + 6 * i + 6))),
  ];
}
export const utf8 = (cps: number[]) => cps.flatMap((c) => utf8Of(c).map((b) => b.byte));
export const hex2 = (b: number) => b.toString(16).toUpperCase().padStart(2, '0');
export const codeName = (cp: number) => `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;

export type Utf8Fault = 'start' | 'cut' | 'overlong' | 'surrogate' | 'large';
export type Decoded = { ok: true; cps: number[] } | { ok: false; at: number; why: Utf8Fault };
/** Strict: no shorter form exists, no surrogates, nothing above U+10FFFF. `at` is the index of the first byte of the
 *  sequence that is wrong. */
export function fromUtf8(bytes: number[]): Decoded {
  const cps: number[] = [];
  for (let i = 0; i < bytes.length;) {
    const b = bytes[i];
    const n = b < 0x80 ? 1 : b >= 0xc0 && b < 0xe0 ? 2 : b >= 0xe0 && b < 0xf0 ? 3 : b >= 0xf0 && b < 0xf8 ? 4 : 0;
    if (!n) return { ok: false, at: i, why: 'start' };
    let cp = n === 1 ? b : b & (0xff >> (n + 1));
    for (let k = 1; k < n; k++) {
      const c = bytes[i + k];
      if (c === undefined || c < 0x80 || c > 0xbf) return { ok: false, at: i, why: 'cut' };
      cp = cp * 64 + (c & 63);
    }
    if (cp < [0, 0x80, 0x800, 0x10000][n - 1]) return { ok: false, at: i, why: 'overlong' };
    if (cp >= 0xd800 && cp <= 0xdfff) return { ok: false, at: i, why: 'surrogate' };
    if (cp > 0x10ffff) return { ok: false, at: i, why: 'large' };
    cps.push(cp);
    i += n;
  }
  return { ok: true, cps };
}
export const textOf = (cps: number[]) => cps.map((c) => String.fromCodePoint(c)).join('');
export const UTF8_FAULT: Record<Utf8Fault, Bi> = {
  start: {
    en: 'this byte cannot begin a character',
    ar: 'لا يمكن أن يبدأ رمز بهذا البايت',
  },
  cut: { en: 'a following byte (10xxxxxx) is missing', ar: 'ينقصه بايت تابع يبدأ بالبتين 10' },
  overlong: { en: 'a shorter form of the same character exists', ar: 'للرمز نفسه صورة أقصر، وهي وحدها المسموحة' },
  surrogate: { en: 'it stands for half of a surrogate pair', ar: 'يمثّل نصف زوج بديل (surrogate)' },
  large: { en: 'it lies above the last code point U+10FFFF', ar: 'يقع بعد آخر نقطة ترميز، وهي U+10FFFF' },
};

// ---------------------------------------------------------------- Base64
const STD = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const URL64 = `${STD.slice(0, 62)}-_`;
export interface Group {
  bytes: number[];
  /** 24 bits, or fewer in the last group: filled with zeros up to a multiple of 6 */
  bits: string;
  /** how many of the last bits are filling */
  fill: number;
  values: number[];
  text: string;
}
export function base64Groups(bytes: number[], url: boolean, pad: boolean): Group[] {
  const out: Group[] = [];
  for (let i = 0; i < bytes.length; i += 3) {
    const part = bytes.slice(i, i + 3);
    const raw = part.map((b) => b.toString(2).padStart(8, '0')).join('');
    const fill = (6 - (raw.length % 6)) % 6;
    const bits = raw + '0'.repeat(fill);
    const values = bits.match(/.{6}/g)!.map((x) => parseInt(x, 2));
    const text = values.map((v) => (url ? URL64 : STD)[v]).join('');
    out.push({ bytes: part, bits, fill, values, text: pad ? text.padEnd(4, '=') : text });
  }
  return out;
}
export const base64 = (bytes: number[], url = false, pad = true) =>
  base64Groups(bytes, url, pad)
    .map((g) => g.text)
    .join('');
const MAX_CODED = 2000;
/** Both alphabets, but not mixed. Spaces and line breaks are skipped; "=" may be missing, but not wrong. */
export const readBase64: Reader<number[]> = (text): Read<number[]> => {
  if (text.length > MAX_CODED) return bad('labs.err.long', { n: MAX_CODED });
  const s = text.replace(/[ \t\r\n]+/g, '');
  if (!s) return bad('labs.err.empty');
  const body = s.replace(/=+$/, '');
  const pads = s.length - body.length;
  const at = [...body].findIndex((c) => !STD.includes(c) && !URL64.includes(c));
  if (at >= 0)
    return body[at] === '='
      ? say(
          `“=” stands at place ${at + 1} (spaces not counted); it is allowed only at the end.`,
          `تظهر العلامة «=» في الموضع ${at + 1} (دون عدّ المسافات)، ولا يُسمح بها إلا في النهاية.`,
        )
      : say(
          `The character at place ${at + 1} (spaces not counted) does not belong to the Base64 alphabet.`,
          `الرمز في الموضع ${at + 1} (دون عدّ المسافات) ليس من أبجدية Base64.`,
        );
  if (/[+/]/.test(body) && /[-_]/.test(body))
    return say(
      'The two alphabets are mixed: + and / belong to the standard one, - and _ to the URL-safe one.',
      'اختلطت الأبجديتان: ينتمي الرمزان + و/ إلى الأبجدية القياسية، والرمزان - و_ إلى الأبجدية الآمنة في العناوين.',
    );
  if (body.length % 4 === 1)
    return say(
      'One character is left over. A single character carries only 6 bits, too few for a byte.',
      'بقي رمز واحد زائد. والرمز الواحد يحمل 6 بتات فقط، وهي لا تكفي لبايت.',
    );
  const fits = (4 - (body.length % 4)) % 4;
  if (pads && pads !== fits)
    return say(
      `The number of “=” is wrong: there are ${pads}, but ${fits} fill the last group of 4 characters.`,
      `عدد علامات «=» غير صحيح: الموجود ${pads}، والعدد الذي يُكمل آخر مجموعة من 4 رموز هو ${fits}.`,
    );
  const bits = [...body].map((c) => (STD.includes(c) ? STD : URL64).indexOf(c).toString(2).padStart(6, '0')).join('');
  const whole = bits.length - (bits.length % 8);
  if (bits.slice(whole).includes('1'))
    return say(
      'The unused bits of the last character are not 0. An encoder never writes this, so the text was changed or cut.',
      'البتات غير المستعملة في الرمز الأخير ليست أصفارًا. ولا يكتب أي مرمِّز ذلك، إذن غُيّر النص أو قُطع.',
    );
  return ok((bits.slice(0, whole).match(/.{8}/g) ?? []).map((x) => parseInt(x, 2)));
};

// ---------------------------------------------------------------- hexadecimal and percent-encoding
export const hexText = (bytes: number[]) => bytes.map(hex2).join(' ');
export const readHex: Reader<number[]> = (text) => {
  if (text.length > MAX_CODED) return bad('labs.err.long', { n: MAX_CODED });
  const s = latinDigits(text).replace(/\s+/g, '');
  if (!s) return bad('labs.err.empty');
  const at = [...s].findIndex((c) => !/^[0-9a-f]$/i.test(c));
  if (at >= 0)
    return say(
      `The character at place ${at + 1} (spaces not counted) is not a hexadecimal digit.`,
      `الرمز في الموضع ${at + 1} (دون عدّ المسافات) ليس رقمًا ست عشريًا.`,
    );
  if (s.length % 2)
    return say('The number of digits is odd; every byte needs two.', 'عدد الأرقام فردي، ويحتاج كل بايت إلى رقمين.');
  return ok(s.match(/../g)!.map((x) => parseInt(x, 16)));
};
/** The characters that RFC 3986 never encodes (unreserved). */
export const unreserved = (byte: number) => /[A-Za-z0-9\-._~]/.test(String.fromCharCode(byte));
export const percentText = (bytes: number[]) =>
  bytes.map((b) => (unreserved(b) ? String.fromCharCode(b) : `%${hex2(b)}`)).join('');
export const readPercent: Reader<number[]> = (text) => {
  if (text.length > MAX_CODED) return bad('labs.err.long', { n: MAX_CODED });
  if (!text) return bad('labs.err.empty');
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c <= 32 || c > 126)
      return say(
        `The character at place ${i + 1} may not stand in a web address; it would have to be encoded.`,
        `لا يجوز أن يظهر الرمز الذي في الموضع ${i + 1} في عنوان ويب، بل يجب ترميزه.`,
      );
    if (text[i] !== '%') {
      out.push(c);
      continue;
    }
    const h = text.slice(i + 1, i + 3);
    if (!/^[0-9a-f]{2}$/i.test(h))
      return say(
        `The percent sign at place ${i + 1} is not followed by two hexadecimal digits.`,
        `لا يلي علامةَ النسبة المئوية في الموضع ${i + 1} رقمان ست عشريان.`,
      );
    out.push(parseInt(h, 16));
    i += 2;
  }
  return ok(out);
};
