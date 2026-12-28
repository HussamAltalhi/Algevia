// B07: functional dependencies on at most eight attributes A–H, as bit masks (A = 1, B = 2, …). Closure, BCNF test and
// preservation are the functions of the exercises (CS18); keys, cover, normal form and decompositions follow the same
// rules with their steps, for eight attributes instead of six.
import { closure, isBcnf, preservedZ, type Fd } from '../engines/cs/p/fd.ts';
import { latinDigits, ok, say, type Reader } from './read.ts';

export { closure, isBcnf, type Fd };
export const NAMES = 'ABCDEFGH';
export const MAX_ATTRS = 8;
const MAX_FDS = 12;
export const names = (m: number) => [...NAMES].filter((_, i) => m & (1 << i)).join('');
export const maskOf = (s: string) => [...s].reduce((m, c) => m | (1 << NAMES.indexOf(c)), 0);
export const count = (m: number) => names(m).length;
const bits = (m: number) => [...NAMES].map((_, i) => 1 << i).filter((b) => m & b);
export const setTex = (m: number) => (m ? `\\{${[...names(m)].join(', ')}\\}` : '\\varnothing');
export const fdTex = (f: Fd) => `${names(f.l)} \\to ${names(f.r)}`;
export const fdText = (f: Fd) => `${names(f.l)} -> ${names(f.r)}`;
const bySize = (a: number, b: number) => count(a) - count(b) || a - b;
/** The nonempty subsets of s, the smallest first. */
const within = (s: number) =>
  Array.from({ length: s }, (_, i) => i + 1)
    .filter((x) => (x & s) === x)
    .sort(bySize);

/** "AB -> C, C -> DE" (also → or >), the letters being the first `n` ones. */
export const fdsReader =
  (n: number): Reader<Fd[]> =>
  (text) => {
    if (text.length > 400)
      return say('The input is too long (at most 400 characters).', 'المدخل أطول من المسموح (الحد 400 حرف).');
    const allowed = NAMES.slice(0, n);
    const items = latinDigits(text)
      .split(/[,;\n،؛]/)
      .map((s) => s.replace(/\s+/g, '').toUpperCase())
      .filter(Boolean);
    if (items.length > MAX_FDS)
      return say(
        `At most ${MAX_FDS} dependencies are allowed; there are ${items.length}.`,
        `المسموح ${MAX_FDS} اعتمادية على الأكثر، والموجود ${items.length}.`,
      );
    const out: Fd[] = [];
    for (const [i, it] of items.entries()) {
      if (/^(?:-?>|→|⟶)|(?:>|→|⟶)$/.test(it))
        return say(
          `Dependency ${i + 1} needs an attribute on both sides.`,
          `تحتاج الاعتمادية رقم ${i + 1} إلى سمة في كل طرف.`,
        );
      const m = /^([A-Z]{1,8})(?:-?>|→|⟶)([A-Z]{1,8})$/.exec(it);
      if (!m)
        return say(
          `Dependency ${i + 1} cannot be read. Write it like AB -> C.`,
          `تعذّرت قراءة الاعتمادية رقم ${i + 1}. اكتبها هكذا: \u2066AB -> C\u2069.`,
        );
      const wrong = [...(m[1] + m[2])].find((c) => !allowed.includes(c));
      if (wrong)
        return say(
          `Dependency ${i + 1} uses ${wrong}, but the attributes are ${allowed[0]} to ${allowed[n - 1]}.`,
          `تستعمل الاعتمادية رقم ${i + 1} السمة ${wrong}، والسمات هي من ${allowed[0]} إلى ${allowed[n - 1]}.`,
        );
      out.push({ l: maskOf(m[1]), r: maskOf(m[2]) });
    }
    return ok(out);
  };
/** A set of attributes such as "AC". */
export const attrsReader =
  (n: number): Reader<number> =>
  (text) => {
    const s = text
      .slice(0, 200)
      .replace(/[\s,،]+/g, '')
      .toUpperCase();
    const allowed = NAMES.slice(0, n);
    return s && s.length <= 20 && [...s].every((c) => allowed.includes(c))
      ? ok(maskOf(s))
      : say(
          `Enter letters from ${allowed[0]} to ${allowed[n - 1]}.`,
          `أدخل حروفًا من ${allowed[0]} إلى ${allowed[n - 1]}.`,
        );
  };
/** "ABC, CD, DE": two to six parts that together hold every attribute. */
export const partsReader =
  (n: number): Reader<number[]> =>
  (text) => {
    const allowed = NAMES.slice(0, n);
    if (text.length > 400)
      return say('The input is too long (at most 400 characters).', 'المدخل أطول من المسموح (الحد 400 حرف).');
    const items = text
      .split(/[,;\n،؛]/)
      .map((s) => s.replace(/\s+/g, '').toUpperCase())
      .filter(Boolean);
    if (items.length < 2 || items.length > 6)
      return say('Enter 2 to 6 parts, separated by commas.', 'أدخل من جزأين إلى 6 أجزاء تفصل بينها فواصل.');
    if (!items.every((s) => s.length <= 8 && [...s].every((c) => allowed.includes(c))))
      return say(
        `Every part consists of letters from ${allowed[0]} to ${allowed[n - 1]}.`,
        `يتكوّن كل جزء من حروف من ${allowed[0]} إلى ${allowed[n - 1]}.`,
      );
    const parts = items.map(maskOf);
    const missing = ((1 << n) - 1) & ~parts.reduce((x, y) => x | y, 0);
    if (missing) return say(`No part contains ${names(missing)}.`, `لا يحوي أي جزء ${names(missing)}.`);
    return ok(parts);
  };

export interface ClosureStep {
  f: Fd;
  /** the closure after this dependency was used */
  c: number;
}
/** The closure with every dependency that added something, in the order in which the exercises use them. */
export function closureSteps(x: number, fds: Fd[]): ClosureStep[] {
  const steps: ClosureStep[] = [];
  let c = x;
  for (let grown = true; grown;) {
    grown = false;
    for (const f of fds)
      if ((f.l & c) === f.l && (c | f.r) !== c) {
        c |= f.r;
        steps.push({ f, c });
        grown = true;
      }
  }
  return steps;
}
/** All candidate keys, smallest first. At most 255 sets are tried. */
export function candidateKeys(n: number, fds: Fd[]): number[] {
  const all = (1 << n) - 1;
  const keys: number[] = [];
  for (const s of within(all)) if (!keys.some((k) => (k & s) === k) && closure(s, fds) === all) keys.push(s);
  return keys;
}
/** One attribute on every right side; what stands on both sides is left out. */
const single = (fds: Fd[]): Fd[] => fds.flatMap((f) => bits(f.r & ~f.l).map((b) => ({ l: f.l, r: b })));

export type CoverStep =
  | { k: 'split'; fds: Fd[] }
  | { k: 'reduce'; before: Fd; after: Fd; c: number }
  | { k: 'same'; f: Fd }
  | { k: 'drop'; f: Fd; c: number }
  | { k: 'cover'; fds: Fd[] };
/** Split the right sides, shorten the left sides, drop what follows from the rest: the order of the exercises. */
export function minimalCover(fds: Fd[]): { cover: Fd[]; steps: CoverStep[] } {
  const cur = single(fds);
  const steps: CoverStep[] = [{ k: 'split', fds: cur.map((f) => ({ ...f })) }];
  for (const f of cur)
    for (const b of bits(f.l)) {
      if (count(f.l) < 2) continue;
      const c = closure(f.l & ~b, cur);
      if (!(c & f.r)) continue;
      const before = { ...f };
      f.l &= ~b;
      steps.push({ k: 'reduce', before, after: { ...f }, c });
    }
  const keep = cur.map((f, i) => !cur.some((g, j) => j < i && g.l === f.l && g.r === f.r));
  cur.forEach((f, i) => {
    if (!keep[i]) steps.push({ k: 'same', f });
  });
  cur.forEach((f, i) => {
    if (!keep[i]) return;
    const c = closure(
      f.l,
      cur.filter((_, j) => j !== i && keep[j]),
    );
    if (!(c & f.r)) return;
    keep[i] = false;
    steps.push({ k: 'drop', f, c });
  });
  const cover = cur.filter((_, i) => keep[i]);
  steps.push({ k: 'cover', fds: cover });
  return { cover, steps };
}

export interface FormResult {
  /** 1, 2, 3 or 4 for BCNF; the first normal form is taken for granted */
  nf: 1 | 2 | 3 | 4;
  /** a dependency that keeps the relation out of the next form; for 2NF its left side is a part of `key` */
  why?: Fd;
  key?: number;
}
export function normalForm(n: number, fds: Fd[], keys = candidateKeys(n, fds)): FormResult {
  const all = (1 << n) - 1;
  const prime = keys.reduce((m, k) => m | k, 0);
  // the smallest part first: with A → D it names A, not AB
  for (const k of keys)
    for (const s of within(k)) {
      const extra = closure(s, fds) & ~s & ~prime;
      if (s !== k && extra) return { nf: 1, why: { l: s, r: extra & -extra }, key: k };
    }
  const parts = single(fds);
  const not3 = parts.find((f) => closure(f.l, fds) !== all && !(f.r & prime));
  if (not3) return { nf: 2, why: not3 };
  const notB = parts.find((f) => closure(f.l, fds) !== all);
  return notB ? { nf: 3, why: notB } : { nf: 4 };
}

// ---------------------------------------------------------------- decompositions
export type SplitStep =
  | { k: 'cover'; fds: Fd[] }
  | { k: 'relation'; from: Fd[]; set: number }
  | { k: 'inside'; set: number; other: number }
  | { k: 'key'; set: number }
  | { k: 'hasKey'; set: number; key: number }
  | { k: 'violates'; set: number; f: Fd; c: number; s1: number; s2: number }
  | { k: 'bcnf'; set: number };
/** Leaves out relations whose attributes all stand in another one. */
function withoutContained(parts: number[], steps: SplitStep[]): number[] {
  for (let i = parts.length - 1; i >= 0; i--) {
    const other = parts.find((q, j) => j !== i && (parts[i] & q) === parts[i]);
    if (other === undefined) continue;
    steps.push({ k: 'inside', set: parts[i], other });
    parts = parts.filter((_, j) => j !== i);
  }
  return parts;
}
/** 3NF synthesis: one relation for every left side of the minimal cover, and one with a key if none holds a key. */
export function synthesis(n: number, fds: Fd[]): { parts: number[]; steps: SplitStep[] } {
  const { cover } = minimalCover(fds);
  const steps: SplitStep[] = [{ k: 'cover', fds: cover }];
  const parts: number[] = [];
  for (const l of new Set(cover.map((f) => f.l))) {
    const from = cover.filter((f) => f.l === l);
    const set = from.reduce((m, f) => m | f.r, l);
    parts.push(set);
    steps.push({ k: 'relation', from, set });
  }
  const keys = candidateKeys(n, fds);
  const holder = parts.map((p) => ({ p, key: keys.find((k) => (k & p) === k) })).find((x) => x.key !== undefined);
  if (holder) steps.push({ k: 'hasKey', set: holder.p, key: holder.key! });
  else {
    parts.push(keys[0]);
    steps.push({ k: 'key', set: keys[0] });
  }
  return { parts: withoutContained(parts, steps), steps };
}
/** The dependency that takes S out of BCNF: a listed one if possible, otherwise the smallest left side inside S. */
function violation(s: number, fds: Fd[]): Fd | null {
  const bad = (x: number) => {
    const c = closure(x, fds) & s;
    return c !== x && c !== s;
  };
  const of = (x: number): Fd => ({ l: x, r: closure(x, fds) & s & ~x });
  const listed = fds.find((f) => (f.l & s) === f.l && bad(f.l));
  if (listed) return of(listed.l);
  const x = within(s).find(bad);
  return x === undefined ? null : of(x);
}
/** Splits by X → X⁺ until every relation is in BCNF. Every split makes the parts smaller, so it ends. */
export function bcnf(n: number, fds: Fd[]): { parts: number[]; steps: SplitStep[] } {
  let parts = [(1 << n) - 1];
  const steps: SplitStep[] = [];
  for (let i = 0; i < parts.length;) {
    const set = parts[i];
    const f = violation(set, fds);
    if (!f) {
      steps.push({ k: 'bcnf', set });
      i++;
      continue;
    }
    const s1 = f.l | f.r;
    const s2 = f.l | (set & ~s1);
    steps.push({ k: 'violates', set, f, c: closure(f.l, fds), s1, s2 });
    parts = [...parts.slice(0, i), s1, s2, ...parts.slice(i + 1)];
  }
  return { parts: withoutContained(parts, steps), steps };
}

export interface ChaseStep {
  /** null for the table at the start */
  f: Fd | null;
  /** one row per part; 0 stands for a, k > 0 for the symbol b of row k */
  rows: number[][];
  /** the two rows that agreed */
  pair?: [number, number];
}
/** The chase: equal left sides force equal right sides. Lossless when a row consists of a only. */
export function chase(n: number, fds: Fd[], parts: number[]): { steps: ChaseStep[]; lossless: boolean; row: number } {
  const rows = parts.map((p, i) => Array.from({ length: n }, (_, j) => (p & (1 << j) ? 0 : i + 1)));
  const steps: ChaseStep[] = [{ f: null, rows: rows.map((r) => [...r]) }];
  const cols = (m: number) => Array.from({ length: n }, (_, j) => j).filter((j) => m & (1 << j));
  const full = () => rows.findIndex((r) => r.every((x) => x === 0));
  for (let changed = true; changed && full() < 0;) {
    changed = false;
    for (const f of fds)
      for (let x = 0; x < rows.length; x++)
        for (let y = x + 1; y < rows.length; y++) {
          if (full() >= 0 || !cols(f.l).every((j) => rows[x][j] === rows[y][j])) continue;
          let hit = false;
          for (const j of cols(f.r)) {
            const [lo, hi] = [Math.min(rows[x][j], rows[y][j]), Math.max(rows[x][j], rows[y][j])];
            if (lo === hi) continue;
            for (const r of rows) if (r[j] === hi) r[j] = lo;
            hit = true;
          }
          if (!hit) continue;
          changed = true;
          steps.push({ f, rows: rows.map((r) => [...r]), pair: [x, y] });
        }
  }
  return { steps, lossless: full() >= 0, row: full() };
}
/** For every dependency: what its left side reaches when only the parts may be looked at. */
export const preservation = (fds: Fd[], parts: number[]) => fds.map((f) => ({ f, ...preservedZ(f, parts, fds) }));
