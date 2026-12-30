// Algevia 4.0 Release Z (G06, D-89): the rules for one unfinished puzzle on several devices, without storage, network or
// clock. Design of record: docs/cloud/OFFLINE_SYNC.md §18. src/cloud/puzzles.ts applies them to the two databases;
// tests/unit/puzzle-sync.test.ts runs them with several simulated devices, lost answers and crashes.
//
// Words used here
//   row        the account's version of a puzzle; every write gives it a new revision (rev)
//   confirmed  the state the account had at the revision this device knows
//   line       the revision a local state was taken over from (0: the puzzle began on this device)
//   parked     a newer row that arrived and is not settled with the local puzzle yet
//   times      the active time of a state by device. A device adds only what the other side does not contain yet, so no
//              minute is lost or counted twice, whatever answers were lost
// No rule compares clocks. A state follows another one only when it was made from it.
import { fnv1a64 } from '../core/rng.ts';
import { hasResult, puzzleUnfinished } from '../learning/continuity.ts';
import { isCustom } from '../learning/custom.ts';
import { checkPlay, isPlayKind } from '../learning/puzzleplay.ts';
import type { AwayTime, PlayRecord } from '../learning/store.ts';
import { PUZZLE_KINDS, SESSION_SCHEMA, type LearningSession, type PuzzleItem } from '../learning/types.ts';
import {
  canonical,
  MAX_SNAPSHOT_BYTES,
  recordId,
  type Change,
  type EndDoc,
  type PushResult,
  type PuzzleEnd,
  type SnapshotDoc,
} from './protocol.ts';
import { ULID_RE } from './ulid.ts';

/** Version of the snapshot document this app writes and can continue. */
export const SNAPSHOT_FORMAT = 1;
/** While a puzzle is being played, its state is sent at most this often. */
export const PLAY_INTERVAL_MS = 2 * 60_000;
/** Time alone (no progress) is sent when the puzzle is left, and only from this much on. */
export const MIN_TIME_MS = 5_000;
/** Sent states whose answer is still unknown; more never happen in a row without a stop. */
const MAX_UNANSWERED = 5;

/** A puzzle as this device stores it: the session and, for the kinds that have one, the play record. */
export interface LocalPuzzle {
  session: LearningSession;
  play: PlayRecord | null;
}

/** What this device knows about the account's version of a puzzle (store "records" of algevia-personal). */
export interface PuzzleRecord {
  id: string;
  entity: 'puzzle_snapshot';
  key: string;
  /** the puzzle type ('' until it is known) */
  activity: string;
  /** the confirmed state of `rev`, or how the puzzle ended once `deleted`; null: not known */
  data: { snapshot: SnapshotDoc | EndDoc | null };
  rev: number;
  changed_at: number;
  device_id: string;
  deleted: boolean;
  /** the line of the local state that `rev` belongs to */
  base: number;
  /** the parked row */
  incoming?: Change;
  /** the puzzle ended here and its session cannot tell it: it was deleted in the history, or the server was restored */
  ending?: PuzzleEnd;
  /** the account had confirmed that end before it was restored: it is final whatever the restored row says */
  sure?: true;
  queuedAt?: number;
  /** states that were sent without an answer: a row that holds one of them is this device's own */
  unanswered?: string[];
  /** send the state again although it is confirmed: a complete listing of the account did not contain it */
  resend?: true;
  /** the account was restored from a backup, and this device had gone past its states up to this revision */
  past?: number;
  /** why the account does not take it */
  refused?: string;
}

export const newPuzzleRecord = (key: string, device: string, activity = '', base = 0): PuzzleRecord => ({
  id: recordId('puzzle_snapshot', key),
  entity: 'puzzle_snapshot',
  key,
  activity,
  data: { snapshot: null },
  rev: 0,
  changed_at: 0,
  device_id: device,
  deleted: false,
  base,
});

const itemOf = (s: LearningSession) => s.items[0] as PuzzleItem;
/** An unfinished puzzle without the play record that its kind needs: Algevia up to 3.5.1 sent the sessions of unfinished
 *  puzzles with the results, and other devices stored them like this. There is nothing in it to go on with. */
export const isHollow = (p: LocalPuzzle | null): boolean =>
  p !== null && p.session.status === 'active' && p.play === null && isPlayKind(itemOf(p.session).kind);
const isEnd = (d: SnapshotDoc | EndDoc): d is EndDoc => 'ended' in d;
export const lineOf = (s: LearningSession): number => s.cloud?.line ?? 0;
const timeOf = (d: SnapshotDoc) => d.session.activeMs;
const total = (times: Record<string, number>) => Object.values(times).reduce((a, b) => a + b, 0);
/** Active time of device `d` in `a` that `b` does not contain and that is newer than the state both know. */
const beyond = (a: SnapshotDoc, b: SnapshotDoc, known: SnapshotDoc | null, d: string) =>
  Math.max(0, (a.times[d] ?? 0) - Math.max(b.times[d] ?? 0, known?.times[d] ?? 0));
const without = (times: Record<string, number>, device: string) => {
  const t = { ...times };
  delete t[device];
  return t;
};
/** The time of other devices once `theirs` is known, for a local state `mine` that stays. */
function awayTime(mine: SnapshotDoc, theirs: SnapshotDoc, last: SnapshotDoc | null, me: string): AwayTime {
  const times = without(mine.times, me);
  let add = 0;
  for (const d of Object.keys(theirs.times)) {
    const ms = d === me ? 0 : beyond(theirs, mine, last, d);
    if (ms > 0) times[d] = (times[d] ?? 0) + ms;
    add += ms;
  }
  return { add, times };
}
/** The confirmed state, if it is known and the puzzle is alive. */
const confirmedOf = (r: PuzzleRecord): SnapshotDoc | null =>
  r.deleted || !r.data.snapshot || isEnd(r.data.snapshot) ? null : r.data.snapshot;

// ---------- documents

/** The document that this device sends: plain JSON, with its bookkeeping reduced to the time of each device. */
export function snapshotOf(p: LocalPuzzle, device: string): SnapshotDoc {
  const { cloud, ...session } = p.session;
  const { id, activity } = session;
  const others = cloud?.times ?? {};
  const times = { ...others, [device]: Math.max(0, Math.round(session.activeMs) - total(others)) };
  const doc = { id, activity, format: SNAPSHOT_FORMAT, session: timed(session, total(times)), play: p.play, times };
  return JSON.parse(JSON.stringify(doc)) as SnapshotDoc;
}
const timed = (s: LearningSession, activeMs: number): LearningSession => ({
  ...s,
  activeMs,
  items: s.items.map((i) => ({ ...i, activeMs })),
});

export const docBytes = (d: unknown) => new TextEncoder().encode(JSON.stringify(d)).byteLength;

/** A row's state if this version of the app can continue it exactly (null: newer format, unknown puzzle type or damaged). */
export function readRow(c: Change): SnapshotDoc | null {
  if (c.deleted || !c.data || !('snapshot_json' in c.data)) return null;
  try {
    const d = JSON.parse(c.data.snapshot_json) as SnapshotDoc;
    const s = d.session;
    if (d.format !== SNAPSHOT_FORMAT || d.id !== c.key || s.id !== c.key || s.schema !== SESSION_SCHEMA) return null;
    const it = itemOf(s);
    if (s.status !== 'active' || s.items.length !== 1 || !(PUZZLE_KINDS as readonly string[]).includes(it.kind))
      return null;
    if (!puzzleUnfinished(s) || 'cloud' in s) return null;
    const times = Object.entries(d.times);
    if (!times.every(([k, ms]) => ULID_RE.test(k) && Number.isSafeInteger(ms) && ms >= 0)) return null;
    if (total(d.times) !== s.activeMs) return null;
    return (isPlayKind(it.kind) ? checkPlay(s, d.play).ok : d.play === null) ? d : null;
  } catch {
    return null;
  }
}

/** Everything that counts as progress: answers, hints, what was shown, and the board. The time, the selected cell and
 *  whether wrong entries are marked at the moment do not. */
export function progressKey(d: Pick<SnapshotDoc, 'session' | 'play'>): string {
  const item: Partial<PuzzleItem> = { ...itemOf(d.session) };
  delete item.activeMs;
  delete item.ref;
  delete item.filled; // follows from the board, and older versions of the app do not record it
  const state = d.play ? { ...(d.play.state as Record<string, unknown>) } : null;
  delete state?.sel;
  delete state?.checked;
  return canonical(JSON.parse(JSON.stringify([item, state])));
}
const sameProgress = (a: SnapshotDoc, b: SnapshotDoc) => progressKey(a) === progressKey(b);
/** A short name for a state, to recognise it again. */
export const stateName = (d: SnapshotDoc) => fnv1a64(progressKey(d));

export interface VersionFacts {
  /** filled in, or solved where every step is judged at once; whether the entries are right is not told here */
  done: number;
  total: number;
  hints: number;
  activeMs: number;
  updatedAt: number;
}
/** What the owner sees of a version when two of them stand side by side. */
export const factsOf = (s: LearningSession): VersionFacts => {
  const it = itemOf(s);
  return {
    done: it.filled ?? it.correct,
    total: it.total,
    hints: it.hints,
    activeMs: s.activeMs,
    updatedAt: s.updatedAt,
  };
};

/** A kept version, opened as a new and separate attempt at the same puzzle (its place in a daily pack stays with the
 *  attempt it was kept from). */
export function asNewAttempt(d: SnapshotDoc, id: string, now: number): LocalPuzzle {
  const session: LearningSession = {
    ...d.session,
    id,
    startedAt: now,
    updatedAt: now,
    repeatOf: d.session.id,
    items: [{ ...itemOf(d.session), again: true }],
  };
  delete session.origin;
  return { session, play: d.play && { ...d.play, id, updatedAt: now } };
}

/** A copy of another device's puzzle that Algevia up to 3.5.1 stored as this device's own (null: it is not one). The time in it
 *  was spent on `from`, the device that sent `sent`; counted here as well, it would be there twice. */
export function asCopyOf(p: LocalPuzzle, sent: LearningSession, from: string, device: string): LocalPuzzle | null {
  if (p.session.cloud || from === device || !ULID_RE.test(from) || sent.status !== 'active') return null;
  const ms = Math.round(Math.min(sent.activeMs, p.session.activeMs));
  if (!Number.isSafeInteger(ms) || ms < 0) return null;
  return { ...p, session: { ...p.session, cloud: { line: 0, added: 0, times: { [from]: ms } } } };
}

/** The puzzle just before this device's sync data is deleted. What the account knows of it stays with the puzzle, because the
 *  device will have another name then: the revision it goes on from (unless a page shows it) and the time spent until now. */
export function detached(p: LocalPuzzle, rec: PuzzleRecord, device: string, open: boolean): LocalPuzzle {
  const line = lineOf(p.session);
  const known = !open && rec.rev > 0 && rec.base === line && !rec.deleted && !rec.incoming;
  const cloud = {
    line: known ? rec.rev : line,
    added: p.session.cloud?.added ?? 0,
    times: snapshotOf(p, device).times,
  };
  return { ...p, session: { ...p.session, cloud } };
}

// ---------- which side progressed

/** same: nobody, or both alike · mine, theirs: only that side · choose: both, differently (or it cannot be known) */
export type Verdict = 'same' | 'mine' | 'theirs' | 'choose';
/** `base`: the state both sides were made from; null when it is not known. */
export function decide(mine: SnapshotDoc, theirs: SnapshotDoc, base: SnapshotDoc | null): Verdict {
  if (sameProgress(mine, theirs)) return 'same';
  if (base && sameProgress(theirs, base)) return 'mine';
  if (base && sameProgress(mine, base)) return 'theirs';
  return 'choose';
}

// ---------- what to send

/** An unfinished puzzle that can be continued elsewhere. A puzzle of the owner's own never leaves its device (D-88). */
export function sendable(p: LocalPuzzle): boolean {
  const s = p.session;
  if (s.status !== 'active' || !puzzleUnfinished(s) || isCustom(s)) return false;
  return isPlayKind(itemOf(s).kind) ? checkPlay(s, p.play).ok : true;
}

/** Finished with a result. This end is accepted whatever the account holds, so it needs no settling and names the revision
 *  it really continued: a device that went on from another one learns that its progress was not known, and keeps it. */
const finished = (local: LocalPuzzle | null, rec: PuzzleRecord | undefined): boolean =>
  local
    ? local.session.status === 'completed' && hasResult(itemOf(local.session))
    : !!rec?.sure && rec.ending === 'completed';

/** Would this state be sent over that one? While the puzzle is played, only for progress. */
export const differs = (d: SnapshotDoc, known: SnapshotDoc, playing: boolean): boolean =>
  !sameProgress(d, known) || (!playing && timeOf(d) - timeOf(known) >= MIN_TIME_MS);

export type Plan =
  | { do: 'nothing' }
  /** it ended before any of it was sent: the record and the queued change are not needed */
  | { do: 'forget' }
  /** it changed, but it is being played: later */
  | { do: 'wait'; until: number }
  | { do: 'refuse'; reason: 'too_large' }
  | { do: 'send'; doc: SnapshotDoc | EndDoc };
const NOTHING: Plan = { do: 'nothing' };

export function planPuzzle(x: {
  local: LocalPuzzle | null;
  device: string;
  rec: PuzzleRecord | undefined;
  /** the change of this puzzle that already waits to be sent */
  queued: SnapshotDoc | EndDoc | null;
  now: number;
  /** open on a page that is visible */
  playing: boolean;
}): Plan {
  const { local, rec, queued } = x;
  if (rec?.deleted || (rec?.incoming && (rec.incoming.deleted || !finished(local, rec)))) return NOTHING;
  if (queued && isEnd(queued)) return NOTHING;
  const s = local?.session;
  if (!local || s?.status !== 'active') {
    // ended here, or deleted in the history. A puzzle that is merely not on this device has not ended.
    const ended = local ? (finished(local, rec) ? 'completed' : 'abandoned') : rec?.ending;
    const activity = s?.activity ?? rec?.activity;
    if (!rec || !ended || !activity) return NOTHING;
    const sent = rec.rev > 0 || rec.past || rec.sure || rec.incoming || rec.unanswered?.length;
    if (!sent) return { do: 'forget' };
    return { do: 'send', doc: { id: rec.key, activity, ended } };
  }
  if (rec?.refused || !sendable(local)) return NOTHING;
  if (rec && lineOf(s) !== rec.base) return NOTHING; // settled first
  const doc = snapshotOf(local, x.device);
  const last = queued ?? (rec && !rec.resend ? confirmedOf(rec) : null);
  if (last && !differs(doc, last as SnapshotDoc, x.playing)) return NOTHING;
  if (x.playing) {
    // (a time in the future is from before the clock was set back)
    const past = (t = 0) => (t <= x.now ? t : 0);
    const until = Math.max(past(rec?.queuedAt), past(s.startedAt)) + PLAY_INTERVAL_MS;
    if (x.now < until) return { do: 'wait', until };
  }
  return docBytes(doc) > MAX_SNAPSHOT_BYTES ? { do: 'refuse', reason: 'too_large' } : { do: 'send', doc };
}

// ---------- answers and rows of the server

/** The record before a state is sent: remembered first, so that a lost answer can be recognised later. */
export const sending = (rec: PuzzleRecord, doc: SnapshotDoc | EndDoc): PuzzleRecord =>
  isEnd(doc)
    ? rec
    : {
        ...rec,
        unanswered: [...new Set([...(rec.unanswered ?? []), stateName(doc)])].slice(-MAX_UNANSWERED),
      };

const settled = (rec: PuzzleRecord, over: Partial<PuzzleRecord>): PuzzleRecord => {
  const r = { ...rec };
  delete r.incoming;
  delete r.unanswered;
  delete r.resend;
  delete r.past;
  return { ...r, ...over };
};
/** The account's state `d` of `row` is the confirmed one now. A puzzle that is active here has no wanted end any more. */
const confirmed = (rec: PuzzleRecord, row: Change, d: SnapshotDoc, base: number, alive: boolean): PuzzleRecord => {
  const r = settled(rec, { rev: row.rev, base, deleted: false, activity: d.activity, data: { snapshot: d } });
  if (alive) {
    delete r.ending;
    delete r.sure;
  }
  return r;
};
/** The account and this device agree that the puzzle is over. */
const over = (rec: PuzzleRecord, rev: number, ended: PuzzleEnd): PuzzleRecord => {
  const r = settled(rec, { rev, deleted: true, data: { snapshot: { id: rec.key, activity: rec.activity, ended } } });
  delete r.ending;
  delete r.sure;
  delete r.refused;
  return r;
};

/** The state of a row this device wrote itself without hearing the answer, or null. */
function ownWrite(rec: PuzzleRecord, c: Change): SnapshotDoc | null {
  if (c.deleted || c.device_id !== rec.device_id || !rec.unanswered?.length) return null;
  const d = readRow(c);
  return d && rec.unanswered.includes(stateName(d)) ? d : null;
}

/** The answer to a sent change. `keep`: the change stays queued and is sent again. */
export function onPushed(
  rec: PuzzleRecord,
  sent: SnapshotDoc | EndDoc,
  r: PushResult,
): { rec: PuzzleRecord; keep: boolean } {
  if (r.status === 'rejected') {
    // the account no longer has the row (it was restored or purged): the same state starts it again
    if (r.reason === 'unknown_base' && rec.rev > 0) return { rec: { ...rec, rev: 0 }, keep: true };
    const unanswered = isEnd(sent) ? rec.unanswered : rec.unanswered?.filter((n) => n !== stateName(sent));
    return { rec: { ...rec, unanswered, refused: r.reason }, keep: false };
  }
  if ('current' in r) {
    const own = ownWrite(rec, r.current);
    if (own) return { rec: settled(rec, { rev: r.rev, data: { snapshot: own } }), keep: true };
    if (isEnd(sent) && r.current.data && 'ended' in r.current.data)
      return { rec: over(rec, r.rev, r.current.data.ended), keep: false };
    return { rec: { ...rec, incoming: r.current }, keep: false };
  }
  return {
    rec: isEnd(sent) ? over(rec, r.rev, sent.ended) : settled(rec, { rev: r.rev, data: { snapshot: sent } }),
    keep: false,
  };
}

/** A row of the change feed: parked, unless it is known or this device's own. */
export function onRow(rec: PuzzleRecord, c: Change): PuzzleRecord {
  if (c.rev <= rec.rev || c.rev <= (rec.incoming?.rev ?? 0)) return rec;
  const own = rec.incoming ? null : ownWrite(rec, c);
  if (own) return settled(rec, { rev: c.rev, data: { snapshot: own } });
  return { ...rec, incoming: c };
}

/** A complete listing of the account's living puzzles did not contain this one: it ended meanwhile, or its row is gone. A
 *  parked state is out of date then; sending the local one again brings the answer. */
export function onMissing(rec: PuzzleRecord): PuzzleRecord {
  if (rec.deleted || rec.incoming?.deleted) return rec;
  const r: PuzzleRecord = { ...rec, ...(rec.rev > 0 ? { resend: true } : {}) };
  delete r.incoming;
  return r;
}

/** The server was restored from a backup: its revisions no longer mean what they did. */
export function onRestored(rec: PuzzleRecord): PuzzleRecord {
  const ended = rec.deleted && rec.data.snapshot && isEnd(rec.data.snapshot) ? rec.data.snapshot : null;
  const past = Math.max(rec.rev, rec.past ?? 0);
  const r = settled(rec, { rev: 0, deleted: false, data: { snapshot: ended }, past });
  delete r.refused;
  return ended ? { ...r, ending: ended.ended, sure: true } : r;
}

// ---------- settling a parked row with the local puzzle

export type CopyReason = 'choice' | 'ended' | 'restart';
/** A version that was not continued, kept for 30 days. The id is the same when a step is repeated after a crash. */
export interface KeptVersion {
  id: string;
  snapshot: SnapshotDoc;
  why: CopyReason;
}
const kept = (row: Change, side: 'mine' | 'theirs', snapshot: SnapshotDoc, why: CopyReason): KeptVersion => ({
  id: `copy:${row.key}:${row.rev}:${side}`,
  snapshot,
  why,
});

export type Parked = 'newer' | 'conflict' | 'ended' | 'unreadable';
/** `rec` is the record once the step is done. */
export type Step =
  | { do: 'nothing' }
  | { do: 'wait'; why: Parked; rec: PuzzleRecord }
  | { do: 'record'; rec: PuzzleRecord; copy?: KeptVersion }
  /** add active time of other devices to the local puzzle */
  | { do: 'time'; away: AwayTime; rec: PuzzleRecord }
  /** write the account's state into the local puzzle */
  | { do: 'take'; next: LocalPuzzle; rec: PuzzleRecord; copy?: KeptVersion }
  /** the puzzle is over: remove the unfinished one here */
  | { do: 'remove'; rec: PuzzleRecord; copy?: KeptVersion };

/** The local puzzle of `device` after the state of a row was taken over, with time of its own that the row lacks. */
const taken = (d: SnapshotDoc, rev: number, device: string, extraMs = 0): LocalPuzzle => ({
  session: {
    ...timed(d.session, timeOf(d) + extraMs),
    cloud: { line: rev, added: 0, times: without(d.times, device) },
  },
  play: d.play,
});
const rowOf = (rec: PuzzleRecord, d: SnapshotDoc): Change => ({
  rev: rec.rev,
  entity: 'puzzle_snapshot',
  key: rec.key,
  deleted: false,
  changed_at: rec.changed_at,
  device_id: rec.device_id,
  data: { snapshot_json: JSON.stringify(d) },
});

/** A page that did not know of a take-over wrote its older line back. Then the confirmed state is another version, and what
 *  the two have in common is not known. */
function onItsLine(rec: PuzzleRecord, local: LocalPuzzle | null): PuzzleRecord {
  if (rec.deleted || local?.session.status !== 'active') return rec;
  const line = lineOf(local.session);
  if (line === rec.base || line === rec.incoming?.rev) return rec;
  const other = confirmedOf(rec);
  return {
    ...rec,
    base: line,
    data: { snapshot: null },
    ...(rec.incoming || !other ? {} : { incoming: rowOf(rec, other) }),
  };
}

/** What has to happen to a parked row (or a line that does not fit). `open`: a page shows the puzzle at the moment, so its
 *  board is not replaced under the player's hands. */
export function settlePuzzle(before: PuzzleRecord, stored: LocalPuzzle | null, open: boolean): Step {
  const hollow = !open && isHollow(stored);
  const local = hollow ? null : stored; // like a puzzle that is not here: the account's version takes its place
  const rec = onItsLine(before, local);
  const row = rec.incoming;
  if (!row) return rec === before ? { do: 'nothing' } : { do: 'record', rec };
  const active = local?.session.status === 'active' ? local : null;
  const me = rec.device_id;

  if (row.deleted) {
    const end = row.data && 'ended' in row.data ? row.data : { ended: 'deleted' as const, base_rev: 0 };
    const done = over(rec, row.rev, end.ended);
    if (!active) return { do: hollow ? 'remove' : 'record', rec: done };
    if (open) return { do: 'wait', why: 'ended', rec };
    const mine = snapshotOf(active, me);
    const last = confirmedOf(rec);
    const knew = rec.rev > 0 && end.base_rev >= rec.rev && !!last && sameProgress(mine, last);
    return { do: 'remove', rec: done, ...(knew ? {} : { copy: kept(row, 'mine', mine, 'ended') }) };
  }

  const theirs = readRow(row);
  if (!theirs) return { do: 'wait', why: 'unreadable', rec };
  const last = confirmedOf(rec);
  const older = row.rev <= (rec.past ?? 0);
  const on = (base: number) => confirmed(rec, row, theirs, base, !!active);
  const takeOver = (extraMs = 0): Step => ({
    do: 'take',
    next: taken(theirs, row.rev, me, extraMs),
    rec: confirmed(rec, row, theirs, row.rev, true),
  });

  if (!active) {
    if (finished(local, rec)) return { do: 'nothing' }; // its end is sent, or on its way
    // it ended here in another way. An end the account had already confirmed, or nothing new on the other side: the end is
    // sent again on this revision. Newer progress is never lost with it.
    const news = !older && (!last || !sameProgress(theirs, last));
    if (rec.sure || ((local || rec.ending) && !news)) return { do: 'record', rec: on(rec.base) };
    // an attempt closed with "Restart" or "End" stays closed: the newer state is kept as a version
    if (local?.session.status === 'completed')
      return { do: 'record', rec: on(rec.base), copy: kept(row, 'theirs', theirs, 'restart') };
    return takeOver(); // never here, discarded or deleted: it (comes) back with the newer progress
  }

  const line = lineOf(active.session);
  const mine = snapshotOf(active, me);
  // a line that begins at this very row was made from it: a take-over that a crash interrupted, or this device's sync data
  // was deleted since
  switch (line === row.rev || older ? 'mine' : decide(mine, theirs, last)) {
    case 'same':
    case 'mine': {
      const away = awayTime(mine, theirs, last, me);
      const news = away.add > 0 || canonical(away.times) !== canonical(active.session.cloud?.times ?? {});
      return news ? { do: 'time', away, rec: on(line) } : { do: 'record', rec: on(line) };
    }
    case 'theirs':
      return open ? { do: 'wait', why: 'newer', rec } : takeOver(beyond(mine, theirs, last, me));
    case 'choose':
      return { do: 'wait', why: 'conflict', rec };
  }
}

/** The owner's choice between two versions. The other one is kept; each keeps its own time and hints. When the other device
 *  only went on from this state, taking it over loses nothing, so nothing is kept. */
export function chooseVersion(before: PuzzleRecord, local: LocalPuzzle, which: 'mine' | 'theirs'): Step {
  const rec = onItsLine(before, local);
  const row = rec.incoming;
  const theirs = row && readRow(row);
  if (!theirs || local.session.status !== 'active') return { do: 'nothing' };
  const step = settlePuzzle(before, local, false);
  if (step.do !== 'wait' && (which === 'theirs' || step.do !== 'take')) return step;
  const r = confirmed(rec, row, theirs, which === 'mine' ? lineOf(local.session) : row.rev, true);
  return which === 'mine'
    ? { do: 'record', rec: r, copy: kept(row, 'theirs', theirs, 'choice') }
    : {
        do: 'take',
        next: taken(theirs, row.rev, rec.device_id),
        rec: r,
        copy: kept(row, 'mine', snapshotOf(local, rec.device_id), 'choice'),
      };
}

// ---------- the steps in an order that survives a crash

export interface PuzzleIo {
  /** One transaction: the kept version (if any), the record, and no queued change of this puzzle. */
  commit(rec: PuzzleRecord, copy: KeptVersion | undefined): Promise<void>;
  keep(copy: KeptVersion): Promise<void>;
  /** Compare and swap on the stored puzzle; false when it is no longer the one that was read. */
  replace(id: string, seen: LocalPuzzle | null, next: LocalPuzzle | null): Promise<boolean>;
  /** Adds time while the stored bookkeeping is still that of `seen`; false otherwise. */
  addTime(id: string, seen: LearningSession, away: AwayTime): Promise<boolean>;
}

/** False: the puzzle changed meanwhile, and the step has to be decided again. */
export async function applyStep(io: PuzzleIo, id: string, seen: LocalPuzzle | null, step: Step): Promise<boolean> {
  switch (step.do) {
    case 'nothing':
      return true;
    case 'wait':
      return true;
    case 'record':
      await io.commit(step.rec, step.copy);
      return true;
    case 'time':
      if (!(await io.addTime(id, seen!.session, step.away))) return false;
      await io.commit(step.rec, undefined);
      return true;
    case 'take':
    case 'remove':
      // the version that is replaced is kept before it is touched
      if (step.copy) await io.keep(step.copy);
      if (!(await io.replace(id, seen, step.do === 'take' ? step.next : null))) return false;
      await io.commit(step.rec, undefined);
      return true;
  }
}

// ---------- what the pages show

/** pending: saved here, not confirmed by the account · synced: the account confirmed this very state */
export type PuzzleState = 'pending' | 'synced' | 'newer' | 'conflict' | 'ended' | 'failed';
export interface PuzzleInfo {
  state: PuzzleState;
  reason?: string;
  mine?: VersionFacts;
  theirs?: VersionFacts;
}
/** The state of an unfinished puzzle of this device (null: it is not one that is sent). */
export function infoOf(
  local: LocalPuzzle,
  device: string,
  rec: PuzzleRecord | undefined,
  queued: SnapshotDoc | EndDoc | null,
): PuzzleInfo | null {
  if (!sendable(local)) return null;
  if (rec) {
    const step = settlePuzzle(rec, local, true);
    if (step.do === 'wait' && step.why !== 'unreadable') {
      const theirs = step.rec.incoming && readRow(step.rec.incoming);
      return {
        state: step.why,
        mine: factsOf(local.session),
        ...(theirs ? { theirs: factsOf(theirs.session) } : {}),
      };
    }
  }
  if (rec?.refused) return { state: 'failed', reason: rec.refused };
  const doc = snapshotOf(local, device);
  if (docBytes(doc) > MAX_SNAPSHOT_BYTES) return { state: 'failed', reason: 'too_large' };
  const last = rec && !rec.incoming && !rec.resend && lineOf(local.session) === rec.base ? confirmedOf(rec) : null;
  return { state: last && !queued && !differs(doc, last, false) ? 'synced' : 'pending' };
}
