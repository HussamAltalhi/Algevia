// Algevia 4.0 Release Z (G06, D-89): unfinished puzzles on several devices. This module applies the rules of puzzle-rules.ts to
// the two databases: "algevia-results" holds the puzzles the pages play, "algevia-personal" what is known of the account's
// versions. Everything that decides runs under the lock of the sync cycle (docs/cloud/OFFLINE_SYNC.md §18).
import * as store from '../learning/store.ts';
import type { AwayTime, StoredPuzzle } from '../learning/store.ts';
import {
  dropPuzzle,
  openElsewhere,
  openHere,
  openPuzzles,
  puzzleSync,
  setPuzzleSync,
  type PuzzleSync,
} from '../learning/puzzlesync.ts';
import { isOpenPuzzle, type LearningSession } from '../learning/types.ts';
import {
  commitPuzzle,
  deviceId,
  dismissAttention,
  forgetPuzzle,
  keepVersion,
  keptVersions,
  puzzleRows,
  queuePuzzle,
  sessionsKnown,
} from './local.ts';
import { asStorageError, hasDatabase, StorageError } from './idb.ts';
import { withData } from './lock.ts';
import {
  applyStep,
  asCopyOf,
  asNewAttempt,
  chooseVersion,
  detached,
  factsOf,
  infoOf,
  isHollow,
  lineOf,
  newPuzzleRecord,
  planPuzzle,
  settlePuzzle,
  snapshotOf,
  type CopyReason,
  type PuzzleInfo,
  type PuzzleRecord,
  type Step,
} from './puzzle-rules.ts';
import type { EndDoc, SnapshotDoc } from './protocol.ts';
import { ulid } from './ulid.ts';

/** A page may save a puzzle between reading and writing it; then the step is decided again. */
const TRIES = 5;

// The results database is asked here in the terms of the sync cycle, which reports what the storage refuses.
const tell = <T>(p: Promise<T>): Promise<T> =>
  p.catch((e: unknown) => {
    throw asStorageError(e);
  });
const listPuzzles = () => tell(store.listPuzzles());
const getPuzzle = (id: string) => tell(store.getPuzzle(id));
const replacePuzzle = (id: string, was: StoredPuzzle | null, next: StoredPuzzle | null) =>
  tell(store.replacePuzzle(id, was, next));
const addAwayTime = (id: string, was: LearningSession, away: AwayTime) => tell(store.addAwayTime(id, was, away));

/** The puzzles of this device, and the sessions the account has for those that are unfinished here, each with the device
 *  that sent it. */
class Stored {
  readonly puzzles: Map<string, StoredPuzzle>;
  readonly theirs: Map<string, { session: LearningSession; device: string }>;
  constructor(puzzles: StoredPuzzle[], theirs: Map<string, { session: LearningSession; device: string }>) {
    this.puzzles = new Map(puzzles.map((p) => [p.session.id, p]));
    this.theirs = theirs;
  }
  static async read(key?: string): Promise<Stored> {
    const one = key === undefined ? null : await getPuzzle(key);
    const puzzles = key === undefined ? await listPuzzles() : one ? [one] : [];
    const active = puzzles.filter((p) => isOpenPuzzle(p.session)).map((p) => p.session.id);
    const theirs: unknown = await sessionsKnown(active);
    return new Stored(puzzles, theirs as Map<string, { session: LearningSession; device: string }>);
  }
  get(id: string): StoredPuzzle | null {
    return this.puzzles.get(id) ?? null;
  }
  async again(id: string): Promise<void> {
    const p = await getPuzzle(id);
    if (p) this.puzzles.set(id, p);
    else this.puzzles.delete(id);
  }
  /** How this unfinished puzzle ended elsewhere, if that came with the learning results. */
  over(id: string): LearningSession | null {
    const s = this.theirs.get(id)?.session;
    return s && !isOpenPuzzle(s) ? s : null;
  }
}

/** Decides and does one step for one puzzle. Returns the record as it is afterwards. */
async function doStep(
  rec: PuzzleRecord,
  stored: Stored,
  decide: (rec: PuzzleRecord, local: StoredPuzzle | null) => Step,
): Promise<PuzzleRecord> {
  for (let i = 0; i < TRIES; i++) {
    const seen = stored.get(rec.key);
    const step = decide(rec, seen);
    const io = {
      commit: commitPuzzle,
      keep: keepVersion,
      addTime: addAwayTime,
      // an unfinished puzzle that is over makes place for its result
      replace: (id: string, was: StoredPuzzle | null, next: StoredPuzzle | null) => {
        const over = next ? null : stored.over(id);
        return replacePuzzle(id, was, over ? { session: over, play: null } : next);
      },
    };
    const done = await applyStep(io, rec.key, seen, step);
    if (step.do === 'time' || step.do === 'take' || step.do === 'remove') await stored.again(rec.key);
    if (done) return step.do === 'nothing' || step.do === 'wait' ? rec : step.rec;
  }
  return rec; // the next cycle tries again
}

/** The account has the result of a puzzle that is unfinished here, and nothing else says how the two belong together: the
 *  result takes its place, and what was done here is kept as a version. */
async function takeResult(id: string, stored: Stored, device: string): Promise<void> {
  for (let i = 0; i < TRIES; i++) {
    const p = stored.get(id);
    const over = stored.over(id);
    if (!p || !isOpenPuzzle(p.session) || over?.status !== 'completed') return;
    if (!isHollow(p))
      await keepVersion({ id: `copy:${id}:result:mine`, snapshot: snapshotOf(p, device), why: 'ended' });
    const done = await replacePuzzle(id, p, { session: over, play: null });
    await stored.again(id);
    if (done) return;
  }
}

/** The time in a copy that an earlier version of the app stored belongs to the device it came from. */
async function ownTime(id: string, stored: Stored, device: string): Promise<void> {
  const [p, theirs] = [stored.get(id), stored.theirs.get(id)];
  const copy = p && theirs && asCopyOf(p, theirs.session, theirs.device, device);
  if (!copy || !isOpenPuzzle(p.session)) return;
  await replacePuzzle(id, p, copy);
  await stored.again(id);
}

/** Settles what arrived with the puzzles of this device and, with the owner's consent (`on`), queues what the account does
 *  not have yet. The result is the time at which a puzzle that is being played should be looked at again. A puzzle that
 *  cannot be processed does not stop the others: it is left as it is until the next cycle, and `refused` hears when the
 *  storage is the reason. Runs under the lock of the cycle. */
export async function workPuzzles(
  device: string,
  on: boolean,
  refused: (e: StorageError) => void,
): Promise<number | null> {
  const left = new Set<string>();
  const each = async (id: string, work: () => Promise<void>) => {
    if (left.has(id)) return;
    try {
      await work();
    } catch (e) {
      left.add(id);
      if (e instanceof StorageError) refused(e);
    }
  };
  const [stored, open] = await Promise.all([Stored.read(), openPuzzles()]);
  const { recs, queued } = on ? await puzzleRows() : { recs: [], queued: new Map<string, SnapshotDoc | EndDoc>() };
  const known = new Map<string, PuzzleRecord>();
  if (on) for (const id of stored.theirs.keys()) await each(id, () => ownTime(id, stored, device));
  for (const rec of recs)
    await each(rec.key, async () => {
      const after = await doStep(rec, stored, (r, local) => settlePuzzle(r, local, open.has(r.key)));
      if (after !== rec) queued.delete(rec.key); // a settled record has no queued change
      known.set(rec.key, after);
    });
  for (const id of stored.theirs.keys()) if (!open.has(id)) await each(id, () => takeResult(id, stored, device));
  if (!on) return null;
  // a puzzle on a page that is hidden is not being played; one in another tab is that tab's business
  const away = typeof document !== 'undefined' && document.visibilityState === 'hidden' ? new Set(openHere()) : null;
  const now = Date.now();
  let next: number | null = null;
  const active = [...stored.puzzles.values()].filter((p) => isOpenPuzzle(p.session)).map((p) => p.session.id);
  for (const key of new Set([...active, ...known.keys()]))
    await each(key, async () => {
      const local = stored.get(key);
      const rec = known.get(key);
      const plan = planPuzzle({
        local,
        device,
        rec,
        queued: queued.get(key) ?? null,
        now,
        playing: open.has(key) && !away?.has(key),
      });
      if (plan.do === 'forget') await forgetPuzzle(key);
      else if (plan.do === 'wait') next = Math.min(next ?? plan.until, plan.until);
      else if (plan.do === 'send')
        await queuePuzzle(
          rec ?? newPuzzleRecord(key, device, plan.doc.activity, local ? lineOf(local.session) : 0),
          plan.doc,
          now,
        );
    });
  return next;
}

// ---------- what the pages see

function info(
  stored: Stored,
  p: StoredPuzzle,
  device: string,
  rec: PuzzleRecord | undefined,
  queued: SnapshotDoc | EndDoc | undefined,
): PuzzleInfo | null {
  const now = infoOf(p, device, rec, queued ?? null);
  return now && now.state !== 'ended' && stored.over(p.session.id)?.status === 'completed'
    ? { state: 'ended', mine: factsOf(p.session) }
    : now;
}

/** Tells the pages the state of the puzzles of this device (or of one of them) and the kept versions. `on`: the owner's
 *  choice to continue puzzles on other devices. */
export async function showPuzzles(on: boolean, key?: string): Promise<void> {
  if (key !== undefined && !(on && puzzleSync()?.on)) return;
  if (!(await hasDatabase())) return setPuzzleSync(null);
  const [device, kept, { recs, queued }, stored] = await Promise.all([
    deviceId(),
    keptVersions(),
    puzzleRows(key),
    Stored.read(key),
  ]);
  const byKey = new Map(recs.map((r) => [r.key, r]));
  const before = puzzleSync();
  const all = new Map(key === undefined ? [] : before?.info);
  if (key !== undefined) all.delete(key);
  if (on)
    for (const [id, p] of stored.puzzles)
      try {
        const i = info(stored, p, device, byKey.get(id), queued.get(id));
        if (i) all.set(id, i);
      } catch {
        if (isOpenPuzzle(p.session)) all.set(id, { state: 'failed' }); // damaged: the others are shown all the same
      }
  const unreadable = (r: PuzzleRecord) => {
    try {
      const step = settlePuzzle(r, stored.get(r.key), true);
      return step.do === 'wait' && step.why === 'unreadable';
    } catch {
      return false;
    }
  };
  setPuzzleSync({
    on,
    info: all,
    unreadable: !on ? 0 : key === undefined ? recs.filter(unreadable).length : (before?.unreadable ?? 0),
    kept: kept.map((k) => ({ id: k.id, session: k.snapshot.session, why: k.why as CopyReason, at: k.at })),
    ...actions,
  });
}

/** Set by the service: runs a sync cycle soon. */
let ask: () => void = () => undefined;
export const onPuzzleWork = (f: () => void) => void (ask = f);

const actions: Pick<PuzzleSync, 'choose' | 'openKept' | 'deleteKept' | 'left'> = {
  async choose(id, which) {
    const mine = which === 'mine';
    if (!mine && (await openElsewhere(id))) return 'open';
    // its page stores the time and lets go of the puzzle before another version takes its place
    if (!mine) await dropPuzzle(id);
    const session = await withData(async (): Promise<LearningSession | null> => {
      const [device, { recs }, stored] = await Promise.all([deviceId(), puzzleRows(id), Stored.read(id)]);
      if (recs[0])
        await doStep(recs[0], stored, (r, local) =>
          r.incoming?.deleted
            ? settlePuzzle(r, local, mine)
            : local
              ? chooseVersion(r, local, which)
              : { do: 'nothing' },
        );
      if (!mine) await takeResult(id, stored, device);
      const now = stored.get(id)?.session;
      return now && isOpenPuzzle(now) ? now : null;
    }, null);
    await showPuzzles(true).catch(() => undefined);
    ask();
    return session;
  },
  async openKept(id) {
    const version = (await keptVersions()).find((k) => k.id === id);
    if (!version) return null;
    const p = asNewAttempt(version.snapshot, ulid(), Date.now());
    // the kept version goes only when the new attempt is stored
    const session = await tell(store.saveSession(p.session, { ...(p.play ? { play: p.play } : {}), strict: true }));
    await actions.deleteKept(id).catch(() => undefined);
    ask();
    return session;
  },
  async deleteKept(id) {
    await dismissAttention(id);
    await showPuzzles(puzzleSync()?.on === true);
  },
  left: () => ask(),
};

/** Before this device's sync data is deleted: what the account knows of the puzzles stays with them (their time, and the
 *  revision they go on from), so that turning sync on again neither counts time twice nor asks without need. Runs under the
 *  lock of the cycle. */
export async function detachPuzzles(): Promise<void> {
  const [{ recs }, device, open] = await Promise.all([puzzleRows(), deviceId(), openPuzzles()]);
  for (const rec of recs)
    try {
      for (let i = 0; i < TRIES; i++) {
        const p = await getPuzzle(rec.key);
        if (!p || !isOpenPuzzle(p.session)) break;
        if (await replacePuzzle(rec.key, p, detached(p, rec, device, open.has(rec.key)))) break;
      }
    } catch {
      /* it stays as it is; the others go on */
    }
  setPuzzleSync(null);
}
