// Algevia 3.5 Release N (D-76): session continuity — which unfinished sessions can be resumed, and the rules that keep
// a resumed session one session.
//
// Semantics (docs/ASSESSMENT.md §19):
//  - A practice session (mathematics or Computer Science) stores its batch (at most MAX_RESUME exercise references) when
//    it starts. Left before every exercise of the batch was tried, it stays `active`: it is *paused*, never completed
//    silently. Left with every exercise tried, or with a larger batch, it is completed as before.
//  - A logic puzzle on a board (the twelve grid kinds) stores its board in `progress`; left unsolved it stays `active`.
//  - A test was already resumable (Release A): `active` until submitted.
//  - Resuming reuses the same session id, items, answers and active time; the clock continues from the stored
//    `activeMs`. A session is therefore counted once, wherever it is finished, and a synced copy has the same id.
//  - Algevia 3.5.1 (D-80): Sudoku, crosswords, word search, number search, sliding tiles and memory pairs are
//    resumable too. Their exact puzzle and detailed state are kept on this device in a play record
//    (learning/puzzleplay.ts); such a session is listed as unfinished only when its play record is on this device.
//    Sessions of these kinds recorded before 3.5.1 have none and are left exactly as they were.
//  - Time counts only while the page is used (ActiveClock: idle and hidden time are not counted); a pause adds nothing.
//  - "End" completes a paused session with what it holds (its unanswered questions stay unanswered, never correct).
//    Nothing is finalised automatically.
import type { Exercise } from '../core/types.ts';
import { resolveRef } from './record.ts';
import { isPlayKind } from './puzzleplay.ts';
import { PUZZLE_KINDS, type LearningSession, type MathItem, type MathRef, type PuzzleItem } from './types.ts';

/** The largest practice batch that is kept for resuming (bounds the stored and synced session). */
export const MAX_RESUME = 50;
/** Every puzzle type is resumable since 3.5.1: the twelve logic boards from `progress` (Release N), the other six
 *  from their play record on this device. */
export const RESUMABLE_PUZZLES: readonly string[] = PUZZLE_KINDS;
/** How many unfinished sessions Home and My Workspace list. */
export const MAX_CONTINUE = 6;

export type Unfinished =
  | { kind: 'test'; session: LearningSession; answered: number; total: number }
  | { kind: 'practice'; session: LearningSession; tried: number; total: number }
  | { kind: 'puzzle'; session: LearningSession; item: PuzzleItem };

const tried = (s: LearningSession) =>
  new Set(s.items.filter((i): i is MathItem => i.kind === 'math').map((i) => `${i.ref.id}|${i.ref.fingerprint}`));

/** Practice: some exercise of the stored batch has not been tried yet. */
export function practiceUnfinished(s: LearningSession): boolean {
  if (s.mode !== 'practice' || !s.batch?.length) return false;
  const t = tried(s);
  return s.batch.some((r) => !t.has(`${r.id}|${r.fingerprint}`));
}

/** A logic board puzzle that was played but neither solved nor revealed. */
export function puzzleUnfinished(s: LearningSession): boolean {
  const it = s.items[0];
  return (
    s.mode === 'play' &&
    !!it &&
    it.kind !== 'math' &&
    RESUMABLE_PUZZLES.includes(it.kind) &&
    !it.completed &&
    !it.revealed &&
    typeof it.progress === 'string'
  );
}

/** The status a session gets when its page is left: paused (still active) when it can be resumed. */
export function leaveStatus(s: LearningSession): 'active' | 'completed' {
  return practiceUnfinished(s) || puzzleUnfinished(s) ? 'active' : 'completed';
}

function unfinished(s: LearningSession, play: ReadonlySet<string>): Unfinished | null {
  if (s.mode === 'test' && s.activity === 'math')
    return {
      kind: 'test',
      session: s,
      answered: s.items.filter((i) => i.kind === 'math' && i.final).length,
      total: s.items.length,
    };
  if (practiceUnfinished(s)) return { kind: 'practice', session: s, tried: tried(s).size, total: s.batch!.length };
  if (puzzleUnfinished(s) && (!isPlayKind(s.items[0].kind) || play.has(s.id)))
    return { kind: 'puzzle', session: s, item: s.items[0] as PuzzleItem };
  return null;
}
/** Every session that can be continued, newest activity first (at most `max`). `play`: the ids of the sessions with a
 *  play record on this device (a paused Sudoku, crossword, word search, number search, sliding or memory puzzle is
 *  listed only with one). */
export function unfinishedSessions(
  sessions: LearningSession[],
  max = MAX_CONTINUE,
  play: ReadonlySet<string> = new Set(),
  kinds: readonly Unfinished['kind'][] = ['test', 'practice', 'puzzle'],
): Unfinished[] {
  const seen = new Set<string>();
  const out: Unfinished[] = [];
  for (const s of [...sessions].sort((a, b) => b.updatedAt - a.updatedAt)) {
    if (s.status !== 'active' || seen.has(s.id)) continue;
    seen.add(s.id);
    const u = unfinished(s, play);
    if (u && kinds.includes(u.kind)) out.push(u);
    if (out.length >= max) break;
  }
  return out;
}

/** The exercises of a paused practice batch, in order; `missing` counts references that no longer resolve. */
export async function resolveBatch(
  refs: MathRef[],
): Promise<{ exercises: Exercise[]; missing: number; offline: boolean }> {
  const exercises: Exercise[] = [];
  let missing = 0;
  let offline = false;
  for (const r of refs) {
    const x = await resolveRef(r);
    if (x.ex) exercises.push(x.ex);
    else {
      missing++;
      if (x.reason === 'offline') offline = true;
    }
  }
  return { exercises, missing, offline };
}

/** The last answer given to each exercise of a resumed practice (to show it again). */
export function lastAnswers(s: LearningSession): Map<string, MathItem> {
  const m = new Map<string, MathItem>();
  for (const it of s.items) if (it.kind === 'math') m.set(it.ref.id, it);
  return m;
}

/** Release Y: an attempt with a result: solved, given up by showing the solution, or a round of mental arithmetic that the
 *  player stopped or whose time ran out. An attempt that was only ended ("End", "Restart") stands in the history without. */
export const hasResult = (it: PuzzleItem): boolean => it.completed || it.revealed || !!it.stopped;

/** "Discard" (3.5.1): an unfinished puzzle set aside — kept in the history as abandoned, never counted. */
export const discarded = (s: LearningSession, now = Date.now()): LearningSession => ({
  ...s,
  status: 'abandoned',
  endedAt: now,
  updatedAt: now,
});

/** "End": the paused session, completed with what it holds. */
export const ended = (s: LearningSession, now = Date.now()): LearningSession => ({
  ...s,
  status: 'completed',
  endedAt: now,
  updatedAt: now,
});
