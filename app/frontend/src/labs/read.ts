// Reads what is typed into a laboratory: bounded, by a strict grammar, never as code. A reader returns the value or the
// message (key and parameters of i18n/labs.strings.ts, or the laboratory's own words) that says what to correct.
import { Rat } from '../core/rational.ts';
import type { Bi } from '../learn/types.ts';

export type Problem = { key: string; p?: Record<string, string | number> } | { say: Bi };
export type Read<T> = { ok: true; value: T } | { ok: false; problem: Problem };
export type Reader<T> = (text: string) => Read<T>;

export const ok = <T>(value: T): Read<T> => ({ ok: true, value });
export const bad = (key: string, p?: Record<string, string | number>): Read<never> => ({
  ok: false,
  problem: { key, p },
});
/** A problem in the laboratory's own words. */
export const say = (en: string, ar: string): Read<never> => ({ ok: false, problem: { say: { en, ar } } });

/** Digits and signs typed with an Arabic keyboard become 0–9, "-" and "."; other characters stay. */
export const latinDigits = (s: string) =>
  s
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/[−–]/g, '-')
    .replace(/٫/g, '.')
    .replace(/[\u200e\u200f\u061c]/g, '');

const MAX_DIGITS = 15;
/** "3", "-3/4", "0.25": the exact fraction, or null. At most 15 digits on either side. */
export function ratOf(text: string): Rat | null {
  const m = /^([+-]?)(\d{1,15})(?:\/(\d{1,15})|\.(\d{1,15}))?$/.exec(latinDigits(text).trim());
  if (!m) return null;
  const sign = m[1] === '-' ? -1n : 1n;
  if (m[3] !== undefined) return BigInt(m[3]) === 0n ? null : Rat.of(sign * BigInt(m[2]), BigInt(m[3]));
  const frac = m[4] ?? '';
  if (m[2].length + frac.length > MAX_DIGITS) return null;
  return Rat.of(sign * BigInt(m[2] + frac), 10n ** BigInt(frac.length));
}

const inRange = (r: Rat, lo: number, hi: number) => r.toNumber() >= lo && r.toNumber() <= hi;

export const int =
  (lo: number, hi: number): Reader<number> =>
  (text) => {
    const s = latinDigits(text).trim();
    if (!s) return bad('labs.err.empty');
    if (!/^[+-]?\d{1,15}$/.test(s)) return bad('labs.err.int');
    const v = Number(s);
    return v >= lo && v <= hi ? ok(v) : bad('labs.err.range', { lo, hi });
  };

export const rat =
  (lo = -1e6, hi = 1e6): Reader<Rat> =>
  (text) => {
    if (!text.trim()) return bad('labs.err.empty');
    const v = ratOf(text);
    if (!v) return bad('labs.err.rat');
    return inRange(v, lo, hi) ? ok(v) : bad('labs.err.range', { lo, hi });
  };

const MAX_TEXT = 1000;
/** Numbers separated by spaces, commas, semicolons or line breaks. */
export const ratList =
  (min: number, max: number, lo = -1e6, hi = 1e6): Reader<Rat[]> =>
  (text) => {
    if (text.length > MAX_TEXT) return bad('labs.err.long', { n: MAX_TEXT });
    const parts = latinDigits(text)
      .split(/[\s,;،؛]+/)
      .filter(Boolean);
    if (!parts.length) return bad('labs.err.empty');
    const out: Rat[] = [];
    for (const x of parts) {
      const v = ratOf(x);
      if (!v) return bad('labs.err.item', { x: x.slice(0, 20) });
      if (!inRange(v, lo, hi)) return bad('labs.err.range', { lo, hi });
      out.push(v);
    }
    return parts.length < min || parts.length > max
      ? bad(min === max ? 'labs.err.countIs' : 'labs.err.count', { lo: min, hi: max, n: parts.length })
      : ok(out);
  };
export const intList =
  (min: number, max: number, lo: number, hi: number): Reader<number[]> =>
  (text) => {
    const r = ratList(min, max, lo, hi)(text);
    if (!r.ok) return r;
    return r.value.every((x) => x.isInt()) ? ok(r.value.map((x) => x.toInt())) : bad('labs.err.int');
  };
