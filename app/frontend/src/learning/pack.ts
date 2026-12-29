// Algevia 4.0 Release Y (F07, D-88): the daily puzzle pack — a few puzzles of different types, chosen by the date alone.
// Rules (docs/ASSESSMENT.md §34):
//   - The plan is a pure function of date, pack version and options (number of puzzles, level band, language of the words).
//     The 22 types stand in five groups; a pack takes one type from each group (three of the five in a pack of three), and
//     a group moves on by one type each time it is taken, so all 22 types come up: within five days in packs of five,
//     within nine in packs of three.
//   - A puzzle of the pack is an ordinary puzzle with a seed made from the date, generated on the device: no download and
//     no request. Its session carries the origin {kind: 'pack', date, pack}; done and paused are read from the sessions.
//   - One result per puzzle: a paused puzzle continues as the same session, and a finished one is not offered again. A
//     place is finished when its puzzle was solved or its solution shown, or when a round of mental arithmetic was
//     stopped or ran out of time; an attempt that was only ended or started again leaves the place open.
//   - The options may change until the first puzzle of the day is started; from then on the pack of that day is fixed.
//   - Reading the pack is no evidence. The practice suggestion names its reason and can be ignored.
import type { Difficulty } from '../core/types.ts';
import { hasResult } from './continuity.ts';
import { dateKey, dayNumber } from './daily.ts';
import { addDays } from './metrics.ts';
import { isPlayKind } from './puzzleplay.ts';
import type { LearningSession, PuzzleItem, SessionOrigin } from './types.ts';

export const PACK_VERSION = 1;
/** Never change or reorder a group: that would change the packs of past dates. A new plan is a new PACK_VERSION. */
export const PACK_GROUPS = [
  ['sudoku', 'kakuro', 'futoshiki', 'cages', 'magic'],
  ['crossword', 'cryptogram', 'wordsearch', 'anagram'],
  ['nonogram', 'logicgrid', 'mines', 'pattern'],
  ['arithcross', 'numberpath', 'mental', 'cryptarithm', 'consecutive'],
  ['chess', 'numsearch', 'sliding', 'memory'],
] as const satisfies readonly (readonly PuzzleItem['kind'][])[];
export const PACK_SIZES = [3, 5] as const;
export const PACK_BANDS = ['easy', 'medium', 'hard'] as const;
export type PackBand = (typeof PACK_BANDS)[number];
/** The level of each place in the pack. */
const LEVELS: Record<PackBand, readonly Difficulty[]> = {
  easy: [1, 2, 1, 2, 1],
  medium: [2, 3, 3, 2, 3],
  hard: [4, 4, 5, 4, 5],
};

export interface PackOptions {
  size: (typeof PACK_SIZES)[number];
  band: PackBand;
  /** the language of crosswords, word searches, cryptograms and anagrams */
  language: 'ar' | 'en';
}
export interface PackSlot {
  n: number;
  kind: PuzzleItem['kind'];
  level: Difficulty;
  seed: string;
}
export const PACK_ITEM = 'pack';

export function normalizePack(o: Partial<PackOptions> | undefined, language: 'ar' | 'en'): PackOptions {
  return {
    size: PACK_SIZES.find((x) => x === o?.size) ?? 5,
    band: PACK_BANDS.find((x) => x === o?.band) ?? 'medium',
    language: o?.language === 'ar' || o?.language === 'en' ? o.language : language,
  };
}
/** The options as recorded with a session: "1/5/medium/ar". */
export const packCode = (o: PackOptions) => `${PACK_VERSION}/${o.size}/${o.band}/${o.language}`;
export function parsePack(code: string | undefined): PackOptions | null {
  const [v, size, band, language] = (code ?? '').split('/');
  if (Number(v) !== PACK_VERSION) return null;
  const o = normalizePack({ size: Number(size) as 3, band: band as PackBand, language: language as 'ar' }, 'en');
  return packCode(o) === code ? o : null;
}
export const packOrigin = (date: string, o: PackOptions): SessionOrigin => ({ kind: 'pack', date, pack: packCode(o) });

const mod = (a: number, b: number) => ((a % b) + b) % b;
/** The groups of a day, and how often each was taken before: every day in a pack of five; a pack of three takes three
 *  neighbouring groups and starts one group later every day, so a group is taken on three days out of five. */
function turnsOf(day: number, size: PackOptions['size']): { group: number; turn: number }[] {
  if (size === 5) return PACK_GROUPS.map((_, group) => ({ group, turn: day }));
  return [0, 1, 2].map((k) => {
    const group = mod(day + k, 5);
    // on days 5q + group − 2, − 1 and − 0 the group stands in places 3, 2 and 1
    return { group, turn: 3 * ((day + k - group) / 5) + 2 - k };
  });
}
export function packPlan(date: string, o: PackOptions): PackSlot[] {
  return turnsOf(dayNumber(date), o.size).map(({ group, turn }, n) => {
    const kinds = PACK_GROUPS[group];
    return {
      n,
      kind: kinds[mod(turn, kinds.length)],
      level: LEVELS[o.band][n],
      seed: `pack${PACK_VERSION}-${date.replaceAll('-', '')}-${n + 1}`,
    };
  });
}

/** The dates of the last `n` days, today at the end. */
export const packDays = (now: number, n: number) =>
  Array.from({ length: n }, (_, k) => dateKey(addDays(now, k + 1 - n)));

export interface PackPlace {
  slot: PackSlot;
  /** away: begun on another device, whose board is not on this one */
  state: 'open' | 'paused' | 'away' | 'done';
  /** done: the first finished session; paused: the one to continue */
  session?: LearningSession;
  item?: PuzzleItem;
}
const ofDate = (s: LearningSession, date: string) => s.origin?.kind === 'pack' && s.origin.date === date;
/** The options the pack of a day was started with, or null when nothing of it was played. */
export function packOptionsOf(sessions: readonly LearningSession[], date: string): PackOptions | null {
  let first: LearningSession | null = null;
  for (const s of sessions)
    if (ofDate(s, date) && s.status !== 'abandoned' && parsePack(s.origin?.pack))
      if (!first || s.startedAt < first.startedAt) first = s;
  return first ? parsePack(first.origin?.pack) : null;
}
/** An attempt without a result ("End" or "Restart" before the end) stays in the history and leaves the place open. */
const finished = (s: LearningSession) => s.status === 'completed' && hasResult(s.items[0] as PuzzleItem);
/** `play`: the sessions whose board is stored on this device; without it nothing is said about that. */
export function packStatus(
  sessions: readonly LearningSession[],
  date: string,
  plan: readonly PackSlot[],
  play?: ReadonlySet<string>,
): PackPlace[] {
  const mine = sessions.filter((s) => ofDate(s, date) && s.status !== 'abandoned');
  return plan.map((slot) => {
    const all = mine
      .filter((s) => {
        const it = s.items[0] as PuzzleItem | undefined;
        // a Sudoku comes from a batch of one, whose puzzles are named "<seed>/<number>"
        return it?.kind === slot.kind && (it.ref.seed === slot.seed || it.ref.seed.startsWith(`${slot.seed}/`));
      })
      .sort((a, b) => a.startedAt - b.startedAt);
    const place = (state: PackPlace['state'], session: LearningSession) => ({
      slot,
      state,
      session,
      item: session.items[0] as PuzzleItem,
    });
    const done = all.find(finished);
    if (done) return place('done', done);
    const paused = all.filter((s) => s.status === 'active');
    const here = paused.filter((s) => !play || !isPlayKind(slot.kind) || play.has(s.id)).at(-1);
    if (here) return place('paused', here);
    return paused.length ? place('away', paused.at(-1)!) : { slot, state: 'open' };
  });
}

export type PackReason = 'unsolved' | 'assisted' | 'stepUp';
export interface PackAdvice {
  kind: PuzzleItem['kind'];
  level: Difficulty;
  reason: PackReason;
  /** the puzzle already had the lowest or the highest level, so the suggestion stays there */
  limit?: true;
}
/** After the whole pack: the type that went least well, one level lower; or, when every puzzle was solved without help,
 *  the type of the highest level, one level up. Null while the pack is not finished. */
export function packAdvice(places: readonly PackPlace[]): PackAdvice | null {
  if (!places.length || places.some((p) => p.state !== 'done')) return null;
  const share = (p: PackPlace) => (p.item!.total ? p.item!.correct / p.item!.total : 0);
  const open = places.filter((p) => p.item!.revealed || !p.item!.completed || share(p) < 1);
  const step = (p: PackPlace, by: 1 | -1, reason: PackReason): PackAdvice => {
    const level = p.slot.level + by;
    return level < 1 || level > 5
      ? { kind: p.slot.kind, level: p.slot.level, reason, limit: true }
      : { kind: p.slot.kind, level: level as Difficulty, reason };
  };
  if (open.length)
    return step(open.slice().sort((a, b) => share(a) - share(b) || a.slot.n - b.slot.n)[0], -1, 'unsolved');
  const helped = places.filter((p) => p.item!.hints > 0);
  if (helped.length)
    return step(helped.slice().sort((a, b) => b.item!.hints - a.item!.hints || a.slot.n - b.slot.n)[0], -1, 'assisted');
  return step(places.slice().sort((a, b) => b.slot.level - a.slot.level || a.slot.n - b.slot.n)[0], 1, 'stepUp');
}
