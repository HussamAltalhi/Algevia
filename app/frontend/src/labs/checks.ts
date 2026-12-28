// Parity, Hamming code and CRC (B11): codes and remainders come from the engine of CS15; here is the receiver's side.
import { checkPositions, crcRemainder, hammingEncode, isPow2, parityCount } from '../engines/cs/network.ts';
import { bad, latinDigits, ok, say, type Reader } from './read.ts';

export { checkPositions, crcRemainder, hammingEncode, isPow2, parityCount };
export const bitReader =
  (lo: number, hi: number): Reader<number[]> =>
  (text) => {
    if (text.length > 200) return bad('labs.err.long', { n: 200 });
    const s = latinDigits(text).replace(/\s+/g, '');
    if (!s) return bad('labs.err.empty');
    if (!/^[01]+$/.test(s)) return say('Use only the digits 0 and 1.', 'استعمل الرقمين 0 و1 فقط.');
    return s.length < lo || s.length > hi
      ? say(
          `Enter ${lo} to ${hi} bits; there are ${s.length}.`,
          `أدخل من ${lo} إلى ${hi} من البتات، والموجود ${s.length}.`,
        )
      : ok([...s].map(Number));
  };
/** A generator: its first and last bit are 1, so that every single wrong bit is noticed. */
export const generatorReader: Reader<number[]> = (text) => {
  const r = bitReader(2, 17)(text);
  return r.ok && !(r.value[0] && r.value[r.value.length - 1])
    ? say('A generator begins and ends with 1.', 'يبدأ المولّد بالرقم 1 وينتهي به.')
    : r;
};

export const parityBit = (bits: number[]) => bits.reduce((x, b) => x ^ b, 0);

export interface HammingCheck {
  /** s1, s2, …: the parity of the positions that each check covers */
  s: number[];
  /** the syndrome as a number; 0: every check holds */
  position: number;
  /** the word after flipping that position; null when no such position exists */
  fixed: number[] | null;
}
export function hammingCheck(word: number[], checks: number): HammingCheck {
  const s = Array.from({ length: checks }, (_, j) =>
    checkPositions(word.length, j).reduce((x, p) => x ^ word[p - 1], 0),
  );
  const position = s.reduce((v, b, j) => v + (b << j), 0);
  if (position > word.length) return { s, position, fixed: null };
  return { s, position, fixed: word.map((b, i) => (i === position - 1 ? b ^ 1 : b)) };
}
export const hammingData = (word: number[]) => word.filter((_, i) => !isPow2(i + 1));

export interface DivisionRow {
  /** where the generator is written below the row before */
  at: number;
  after: number[];
}
export interface CrcDivision {
  start: number[];
  rows: DivisionRow[];
  rem: number[];
}
/** The division of a word by the generator. Its last r places are taken as they are: zeros at the sender, the received
 *  check bits at the receiver. */
export function crcDivide(word: number[], gen: number[]): CrcDivision {
  const r = gen.length - 1;
  const tail = word.length - r;
  const plus = (row: number[]) => row.map((b, i) => (i < tail ? b : b ^ word[i]));
  const { rows } = crcRemainder(word.slice(0, tail), gen);
  let before = word;
  const steps = rows.map((x) => {
    const after = plus(x);
    const at = before.indexOf(1);
    before = after;
    return { at, after };
  });
  return { start: word, rows: steps, rem: before.slice(tail) };
}
